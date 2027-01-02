"""One command for the checks before a push. Changes nothing outside dist/ and the report folder.

    python3 tools/check.py              quick: syntax, slips in added lines, teardown wiring, build (seconds)
    python3 tools/check.py full         quick, then every page and the course and admin tests in a browser
    python3 tools/check.py --base REF   compare with REF instead of origin/main
    python3 tools/check.py --out DIR    where report.md and the logs go (default: a tml-check folder in the temp folder)

Exit codes: 0 all good, 1 a check failed, 2 a check could not run (bad option, unknown base, Playwright missing).
It never commits, pushes, merges or deploys.
"""
import argparse
import os
import re
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEXT = ('.html', '.js', '.mjs', '.css', '.py', '.json', '.md', '.toml', '.yml', '.txt')
# looked for only in lines this branch adds, so old text never fails a new change
SLIPS = [
    (r'(?i)\bmy (calc|calculation|maths|math|estimate)\b', 'a note on how a number was made. Say what the number is and its period', r'^(index\.html|js/lab/|courses/)'),
    (r'class="kick"', 'a small heading above a heading', r'^index\.html$'),
    (r'Space Grotesk', 'a font the site does not have. Headings use Bricolage Grotesque', r'\.(html|css|js)$'),
    (r'-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:ghp|gho|github_pat)_\w{20,}|\bre_[A-Za-z0-9]{8,}_\w{10,}|\b(?:sk|rk|rzp)_live_\w{10,}|\bsk-ant-[\w-]{20,}', 'looks like a secret key', r''),
]
# parts of the site written by a generator kept outside this repo: a change made only here is lost on its next run
SOURCES = [
    (r'/\* (AIP-CSS|AIP-JS) \*/', 'ai-pm-path-build/aip.css or aip.js'),
    (r'/\* (FPJ-CSS|FPJ-JS) \*/', 'first-pm-job-build/fpj.css or fpj.js'),
    (r'/\* (GX-CSS) \*/', 'guides-build/upgrade.py'),
    (r'/\* (PLUS-JS) \*/', 'first-pm-job-build/plus/plus.js'),
    (r'<!-- (GUIDE-GEN guide-ai-pm) -->', 'ai-pm-path-build/'),
    (r'<!-- (GUIDE-GEN first-pm-job) -->', 'first-pm-job-build/'),
    (r'<!-- (GUIDE-GEN tech-skills) -->', 'technical-skills-build/'),
    (r'<!-- (TD-GEN [a-z0-9-]+) -->', 'teardowns/generators/'),
]
SOURCE_FILES = [(r'^js/tml-auth\.js$', 'tools/firebase/tml-auth.src.js and first-pm-job-build/auth/'), (r'^js/tml-admin\.js$', 'first-pm-job-build/auth/'), (r'^(js/tsk/|courses/tech-skills/)', 'technical-skills-build/'), (r'^netlify/', 'first-pm-job-build/plus/netlify/')]
DATA = re.compile(r'^(netlify/|tools/(firebase/|restore\.mjs)|package(-lock)?\.json|tests/(rules|mail|backup|invite|board|shelf)\.mjs|tests/emulators/)')


class CannotRun(Exception):
    pass


def git(*args):
    r = subprocess.run(['git', '-c', 'core.quotepath=off', *args], cwd=ROOT, capture_output=True, text=True, errors='replace')
    if r.returncode:
        raise CannotRun('git %s: %s' % (args[0], r.stderr.strip()))
    return r.stdout


def changes(base):
    """{file: [(line number, text)] added since this branch left base}, committed or not. Binary files have no lines."""
    try:
        start = git('merge-base', base, 'HEAD').strip()
    except CannotRun:
        raise CannotRun('cannot compare with "%s". Run: git fetch origin main (a shallow clone also needs --unshallow)' % base)
    files = {f: [] for f in git('diff', '--no-renames', '--name-only', '--diff-filter=d', '-z', start).split('\0') if f}
    name, n = None, 0
    for line in git('diff', '--no-renames', '--no-color', '--no-ext-diff', '-U0', '--diff-filter=d', start).split('\n'):
        if line.startswith('+++ '):
            name = line[4:].rstrip('\t').strip('"')[2:]
        elif line.startswith('@@'):
            n = int(re.match(r'@@ -\S+ \+(\d+)', line).group(1))
        elif line.startswith('+') and name in files:
            files[name].append((n, line[1:]))
            n += 1
    for f in git('ls-files', '--others', '--exclude-standard', '-z').split('\0'):
        if f:
            files[f] = []
            if f.endswith(TEXT):
                with open(os.path.join(ROOT, f), encoding='utf-8', errors='replace') as h:
                    files[f] = list(enumerate(h.read().split('\n'), 1))
    return files


def slips(files):
    out = []
    for f, lines in files.items():
        if f.startswith('pr-shots/'):
            out.append('%s: pull request screenshots go out before the merge' % f)
        if f == 'tools/check.py' or not f.endswith(TEXT):
            continue
        for pat, why, where in SLIPS:
            # the text itself is not printed: a report must not repeat a key
            out += ['%s:%d: %s' % (f, n, why) for n, t in lines if re.search(where, f) and re.search(pat, t)]
    return out


def syntax(files):
    out = []
    for f in files:
        path = os.path.join(ROOT, f)
        if f.endswith('.py'):
            try:
                with open(path, encoding='utf-8') as h:
                    compile(h.read(), f, 'exec')
            except (SyntaxError, ValueError) as e:
                out.append('%s: %s' % (f, e))
        elif f.endswith(('.js', '.mjs')) and '/py/' not in f:
            r = subprocess.run(['node', '--check', path], capture_output=True, text=True)
            if r.returncode:
                out.append('%s: %s' % (f, next((x for x in r.stderr.split('\n') if 'Error' in x), 'does not parse')))
    return out


def generated(files):
    """Which generated parts this branch changed, and the folder their source is in."""
    hit = {}
    lines = files.get('index.html')
    if lines:
        with open(os.path.join(ROOT, 'index.html'), encoding='utf-8') as h:
            src = h.read()
        line_of = lambda i: src.count('\n', 0, i) + 1
        for pat, where in SOURCES:
            for m in re.finditer(pat, src):
                kind = m.group(1).split()[0]
                end = src.find('</script>' if kind.endswith('-JS') else '/* /%s */' % kind if kind.endswith('-CSS') else '<!-- /' + kind, m.end())
                a, b = line_of(m.start()), line_of(end if end > -1 else m.end())
                if any(a <= n <= b for n, _ in lines):
                    hit[m.group(1)] = where
    for f in files:
        for pat, where in SOURCE_FILES:
            if re.search(pat, f):
                hit[f] = where
    return ['%s also has a source in %s: change it there too, or the next run brings the old version back' % x for x in hit.items()]


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('level', nargs='?', choices=['quick', 'full'], default='quick')
    p.add_argument('--base', default='origin/main')
    p.add_argument('--out', default=os.path.join(tempfile.gettempdir(), 'tml-check'))
    a = p.parse_args()
    out = os.path.abspath(a.out)
    os.makedirs(out, exist_ok=True)
    rows, details, code = [], [], 0

    def done(name, state, secs, said=''):
        nonlocal code
        code = max(code, {'ok': 0, 'skipped': 0, 'FAIL': 1, 'could not run': 2}[state])
        rows.append('| %s | %s | %.1f s |' % (name, state, secs))
        print('%-13s %s (%.1f s)' % (state, name, secs), flush=True)
        if said and state != 'ok':
            details.append('### %s\n\n```\n%s\n```' % (name, said.strip()[-4000:]))
            print('  ' + '\n  '.join(said.strip().split('\n')[-20:]), flush=True)

    def own(name, fn, *args):
        t = time.time()
        found = fn(*args)
        done(name, 'FAIL' if found else 'ok', time.time() - t, '\n'.join(found))

    def command(log, *cmd):
        t = time.time()
        try:
            r = subprocess.run(cmd, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors='replace', timeout=900)
            said, state = r.stdout, 'ok' if r.returncode == 0 else 'FAIL'
        except subprocess.TimeoutExpired:
            said, state = 'no answer after 15 minutes', 'FAIL'
        except FileNotFoundError as e:
            said, state = str(e), 'could not run'
        with open(os.path.join(out, log), 'w', encoding='utf-8') as h:
            h.write(said)
        return state, time.time() - t, said

    def run(name, log, *cmd):
        got = command(log, *cmd)
        done(name, *got)
        return got[0] == 'ok'

    files, notes = {}, []
    try:
        files = changes(a.base)
        own('Syntax of changed scripts', syntax, files)
        own('Slips in added lines', slips, files)
        notes = generated(files)
    except (CannotRun, FileNotFoundError) as e:
        done('What changed', 'could not run', 0, str(e))
    run('Teardowns are wired in', 'teardowns.log', sys.executable, 'tools/teardown_check.py', '--all')
    built = run('The site builds', 'build.log', sys.executable, 'tools/build_pages.py', 'dist')
    if a.level == 'full':
        tests = [('Every page opens, three widths', 'pages'), ('Course progress', 'courses'), ('Admin page', 'admin')]
        ready = built and subprocess.run(['node', '-e', "require('playwright')"], cwd=ROOT, capture_output=True).returncode == 0
        if ready:  # side by side: each one serves the site on its own port
            with ThreadPoolExecutor(len(tests)) as pool:
                jobs = [(name, pool.submit(command, t + '.log', 'node', 'tests/%s.mjs' % t)) for name, t in tests]
                for name, job in jobs:
                    done(name, *job.result())
        for name, t in [] if ready else tests:
            if built:
                done(name, 'could not run', 0, 'Playwright is missing. Run: npm install --no-save playwright && npx playwright install chromium')
            else:
                done(name, 'skipped', 0, 'the site did not build')
    else:
        notes.append('The browser tests did not run. Use: python3 tools/check.py full')
    if any(DATA.search(f) for f in files):
        notes.append('Accounts, emails or backup changed. Those tests need the Firebase emulators and did not run here: GitHub runs them on the pull request')

    head = {0: 'All good', 1: 'Something failed', 2: 'A check could not run'}[code]
    report = '# %s\n\n%s, %d changed files against %s\n\n| Check | Result | Time |\n|---|---|---|\n%s\n' % (head, a.level, len(files), a.base, '\n'.join(rows))
    report += ''.join('\n%s\n' % d for d in details)
    if notes:
        report += '\n## To know\n\n' + '\n'.join('- ' + n for n in notes) + '\n'
        print('\nTo know:\n- ' + '\n- '.join(notes))
    with open(os.path.join(out, 'report.md'), 'w', encoding='utf-8') as h:
        h.write(report)
    print('\n%s. Report: %s' % (head, os.path.join(out, 'report.md')))
    return code


if __name__ == '__main__':
    sys.exit(main())
