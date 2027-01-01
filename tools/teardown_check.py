"""Is a teardown wired into every place that needs it? Reads files only, changes nothing.

    python3 tools/teardown_check.py meesho     one teardown
    python3 tools/teardown_check.py --all      every teardown

Exit codes: 0 all good, 1 something is missing, 2 wrong use (no such teardown, or the site can't be read).
It can't tell whether the writing is good or the numbers are right.
"""
import datetime
import os
import re
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_pages as site  # noqa: E402


def block(src, start, end):
    """The part of the page from one marker to the next, or '' when the marker isn't there."""
    a = src.find(start)
    b = src.find(end, a)
    return src[a:b] if a > -1 and b > -1 else ''


def is_date(s):
    try:
        return bool(datetime.date.fromisoformat(s or ''))
    except ValueError:
        return False


def check(slug, src, views, lessons, lost):
    """(problems, notes) for one teardown."""
    bad, notes = [], []

    def need(ok, say):
        if not ok:
            bad.append(say)

    art, entry = views[slug], site.TEARDOWNS.get(slug, {})
    link = 'href="#%s"' % slug
    # the article
    need(re.search(r'<h1[^>]*>.+?</h1>', art, re.S), 'the article has no h1')
    need('class="dek"' in art, 'the article has no intro line (p.dek)')
    need('class="byline"' in art, 'the article has no byline, so the build has nowhere to put the date')
    need('<div class="share">' in art, 'no <div class="share">: the build puts the lesson links before it')
    need('<p class="srcs"' in art, 'no <p class="srcs"> with the sources: the build puts the share row before it')
    need('class="kick"' not in art, 'a small heading above the h1 (class="kick")')
    need(not re.match(r'<[^>]+>\s*<style', art), 'a <style> is the first thing in the article: the number cards then cover the byline')
    for tag in re.findall(r'<img\b[^>]*>', art):
        pic = re.search(r'src="/?(shots/[^"]+)"', tag)
        if pic:
            need(os.path.isfile(os.path.join(site.ROOT, pic.group(1))), 'missing picture ' + pic.group(1))
        need('alt="' in tag, 'a picture without alt text: ' + tag[:80])
    # tools/build_pages.py
    need(entry, 'no entry in TEARDOWNS (tools/build_pages.py)')
    if entry:
        need(entry.get('title'), 'TEARDOWNS has no search title')
        need(is_date(entry.get('published')), 'TEARDOWNS needs published as YYYY-MM-DD')
        need('updated' not in entry or is_date(entry['updated']), 'TEARDOWNS has an updated date that is not YYYY-MM-DD')
        need(len(entry.get('lessons', [])) == 3, 'TEARDOWNS needs 3 lessons')
        for i in entry.get('lessons', []):
            need(i in lessons, 'TEARDOWNS names a lesson that does not exist: ' + i)
    need(site.DESCS.get(slug), 'no description in DESCS (tools/build_pages.py)')
    # the places that link to it
    need(link in views['teardowns'], 'no card on the Teardowns page')
    deep, latest = block(src, 'id="deep"', '</section>'), block(src, 'id="latest"', '</section>')
    need(not (link in deep and link in latest), 'on the home page twice: in "deep dives" and in "More teardowns"')
    need(re.search(r"\bh:'%s'" % re.escape(slug), src), "no tile in the home card wall (the T list, h:'%s')" % slug)
    need('"%s"' % slug in lost, '404.html does not know the address')
    size = site.img_size(os.path.join(site.ROOT, 'shots/og-td-%s.jpg' % slug))
    need(size == (1200, 630), 'shots/og-td-%s.jpg should be 1200x630, got %s' % (slug, size))
    if link not in views.get('india-app-numbers', ''):
        notes.append('no row on India app numbers (fine if it has no number that belongs there)')
    return bad, notes


def main(args):
    if len(args) != 1 or (args[0].startswith('-') and args[0] != '--all'):
        print(__doc__.strip())
        return 2
    try:
        src = site.read_source()
        views = site.split_views(src)[2]
        with open(os.path.join(site.ROOT, '404.html'), encoding='utf-8') as f:
            lost = f.read()
    except (OSError, ValueError) as e:
        print('cannot read the site: %s' % e)
        return 2
    every = [r for r in views if site.is_teardown(r)]
    if args[0] != '--all' and args[0] not in every:
        print('no teardown called "%s". There are: %s' % (args[0], ', '.join(every)))
        return 2
    lessons, failed = site.lesson_names(views), 0
    for slug in every if args[0] == '--all' else args:
        bad, notes = check(slug, src, views, lessons, lost)
        failed += bool(bad)
        print('%s %s' % ('FAIL' if bad else 'ok  ', slug))
        for b in bad:
            print('     - ' + b)
        for n in notes if args[0] != '--all' else []:
            print('     note: ' + n)
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
