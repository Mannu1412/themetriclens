"""Build one real page per view, for search engines and link previews.

index.html stays the single source: every thread and scheduled run keeps editing it.
This script reads it and writes a publish folder (default: dist/) holding:

  /index.html             home view only
  /<route>/index.html     one view each (blinkit, guide-resume, guide-ai-pm-3, ...)
  sitemap.xml, plus the static files (shots/, favicons, robots.txt, _headers, 404.html)

Each page keeps the shared head, masthead, styles and scripts, but only its own view
(plus the small "not found" view). Its <title>, description, canonical, Open Graph,
Twitter and JSON-LD tags describe that page. Links to other views become real URLs
(/blinkit/, /guide-ai-pm-3/#aip3-2). A hash that points to another page, such as an
old /#blinkit link, is forwarded by window.TML_GO, which the router calls.

Netlify runs it on every deploy (see netlify.toml). Locally:
    python3 tools/build_pages.py dist && python3 -m http.server -d dist 8000
Standard library only, so it runs on Netlify's build image without installs.
"""
import hashlib
import html
import json
import os
import re
import shutil
import struct
import sys

SITE = 'https://themetriclens.com'
NAME = 'The Metric Lens'
AUTHOR = 'Mayank Tripathi'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATIC = ['shots', 'favicon.ico', 'favicon.svg', 'apple-touch-icon.png', 'robots.txt', '_headers', '404.html', 'js', 'review.html', 'signin-return.html',
          'manifest.webmanifest', 'sw.js', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png']
# Link-preview cards, made by /mnt/project-files/share-image/make.py (1200x630).
# Give a changed card a new file name: chat apps cache previews by image URL.
OG_SITE = ('shots/og-site.jpg', 'The Metric Lens: product teardowns and free PM courses by Mayank Tripathi')
OG_COURSES = ('shots/og-courses.jpg', 'Free, self-paced PM courses on The Metric Lens, by Mayank Tripathi')
NOT_ARTICLES = {'home', 'about', 'sessions', 'break-into-pm', 'toolkit-all', 'courses', 'privacy', 'notfound', 'profile', 'practise', 'done'}
# pages that make sense only for one person: kept out of Google and the sitemap
NOINDEX = {'privacy', 'profile', 'practise', 'done'}
VIEW_RE = re.compile(r'<(section|article) class="(view[^"]*)" id="v-([a-z0-9-]+)"([^>]*)>')


def text(h):
    return html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', h))).strip()


def clip(t, n=158):
    if len(t) <= n:
        return t
    cut = t[:n].rsplit(' ', 1)[0].rstrip(',;:·-')
    return cut + '…'


def img_size(path):
    """Width and height of a PNG or JPEG, or None."""
    try:
        with open(path, 'rb') as f:
            data = f.read(65536 * 4)
    except OSError:
        return None
    if data[:8] == b'\x89PNG\r\n\x1a\n':
        return struct.unpack('>II', data[16:24])
    if data[:2] == b'\xff\xd8':
        i = 2
        while i < len(data) - 9:
            if data[i] != 0xFF:
                i += 1
                continue
            marker = data[i + 1]
            if marker in (0xC0, 0xC1, 0xC2):
                h, w = struct.unpack('>HH', data[i + 5:i + 9])
                return w, h
            seg = struct.unpack('>H', data[i + 2:i + 4])[0]
            i += 2 + seg
    return None


# Speed: the big style and script blocks every page shares (~250 KB) become files under /assets/,
# named by a hash of their content, so a browser downloads them once and reuses them on every page
# (_headers caches /assets/* for a year; a changed block gets a new name). Blocks are moved out after
# each page's links were rewritten, so a block that differs between pages becomes one file per variant.
SHARED_BLOCK = re.compile(r'<(style|script)((?: id="[^"]*")?)>(.*?)</\1>', re.S)
MIN_SHARED = 2000
# Hover or touch on a link to another page of the site starts loading that page, so the click feels instant.
PREFETCH = ('<script>(function(){var d={};function go(e){var a=e.target.closest&&e.target.closest("a[href]");'
            'if(!a||a.origin!==location.origin||a.pathname===location.pathname||d[a.pathname]||a.target||/\\.[a-z]+$/.test(a.pathname))return;'
            'd[a.pathname]=1;var l=document.createElement("link");l.rel="prefetch";l.href=a.pathname;document.head.appendChild(l)}'
            'addEventListener("mouseover",go,{passive:true});addEventListener("touchstart",go,{passive:true});'
            'addEventListener("focusin",go)})()</script>')


def asset_name(body, ext):
    return 'assets/%s.%s' % (hashlib.sha1(body.encode('utf-8')).hexdigest()[:12], ext)


def write_pages(out, built):
    # the sign-in bundle gets a content-hashed name too, so it can be cached for good
    auth = os.path.join(ROOT, 'js', 'tml-auth.js')
    auth_url = None
    if os.path.exists(auth):
        body = open(auth, encoding='utf-8').read()
        auth_url = '/' + asset_name(body, 'js').replace('assets/', 'assets/tml-auth.')
        os.makedirs(os.path.join(out, 'assets'), exist_ok=True)
        with open(os.path.join(out, auth_url.lstrip('/')), 'w', encoding='utf-8') as f:
            f.write(body)
        rv = os.path.join(out, 'review.html')
        if os.path.exists(rv):
            t = open(rv, encoding='utf-8').read().replace("'/js/tml-auth.js'", "'%s'" % auth_url)
            with open(rv, 'w', encoding='utf-8') as f:
                f.write(t)
    if auth_url:
        built = [(path, page.replace("'/js/tml-auth.js'", "'%s'" % auth_url).replace('"/js/tml-auth.js"', '"%s"' % auth_url))
                 for path, page in built]
    count = {}
    for _, page in built:
        for m in SHARED_BLOCK.finditer(page):
            if len(m.group(3)) >= MIN_SHARED:
                count[m.group(3)] = count.get(m.group(3), 0) + 1
    names = {}

    def ext_block(m):
        kind, attrs, body = m.group(1), m.group(2), m.group(3)
        if len(body) < MIN_SHARED or count.get(body, 0) < 2:
            return m.group(0)
        if body not in names:
            names[body] = asset_name(body, 'css' if kind == 'style' else 'js')
            with open(os.path.join(out, names[body]), 'w', encoding='utf-8') as f:
                f.write(body)
        if kind == 'style':
            return '<link rel="stylesheet"%s href="/%s">' % (attrs, names[body])
        return '<script%s src="/%s"></script>' % (attrs, names[body])

    os.makedirs(os.path.join(out, 'assets'), exist_ok=True)
    for path, page in built:
        page = SHARED_BLOCK.sub(ext_block, page)
        page = page.replace('</body>', PREFETCH + '\n</body>', 1)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'w', encoding='utf-8') as f:
            f.write(page)


def url_of(route):
    return '/' if route == 'home' else '/' + route + '/'


def lessons_in(chunk):
    """Put a technical skills module's lessons into its page. They live in courses/tech-skills/mNN.json,
    written by that course's generator, so index.html stays small enough to edit."""
    def one(m):
        body = open(os.path.join(ROOT, 'courses', 'tech-skills', 'm%02d.json' % int(m.group(1))), encoding='utf-8').read()
        return '<script type="application/json" class="tsk-data">' + body.replace('</', '<\\/') + '</script>'
    return re.sub(r'<!--TSK-DATA:(\d+)-->', one, chunk)


# ---------- search.json and practice.json, read by plus.js (search box, /practise/) ----------
COURSES = {'fpj': ('Break into product management', 'first-pm-job'), 'aip': ('AI product management', 'guide-ai-pm'),
           'tsk': ('Technical skills for non-tech people', 'tech-skills')}
# technical skills questions that only make sense next to the film, chart or exercise they come after
PRACTICE_SKIP = set("""0.1_1.1 1.7_0.2 3.1_1.3 3.5_0.1 4.1_0.2 4.2_0.2 4.6_1.0 4.6_1.1 5.1_2.1 5.5_1.3 5.5_3.3 5.6_2.2 5.11_3.1 7.2_0.2
7.2_0.5 7.2_1.1 7.5_0.4 8.1_2.1 8.2_0.1 9.1_2.2 9.6_0.1 9.7_0.1 10.1_0.2 10.4_1.1 10.5_1.1 12.3_1.2 14.2_1.1 14.3_0.2 14.7_0.1""".split())
SECTION_RE = re.compile(r'<section class="phase aip-mod[^"]*" id="(fpj|aip)(\d+)-(\d+)" data-n="([\d.]+)"(.*?)</section>', re.S)
QUIZ_RE = re.compile(r'<div class="aip-q"><p class="q">(.*?)</p><div class="opts">(.*?)</div><p class="why" hidden>(.*?)</p></div>', re.S)


def tsk_lessons():
    for i in range(100):
        p = os.path.join(ROOT, 'courses', 'tech-skills', 'm%02d.json' % i)
        if not os.path.exists(p):
            return
        d = json.load(open(p, encoding='utf-8'))
        yield from (dict(l, module=d['title']) for l in d['lessons'])


def plain(h):
    """Text people see: no scripts, drawings, model answers or quiz answers, so search doesn't give them away."""
    h = re.sub(r'<(script|svg|style|button|textarea|select)\b.*?</\1>', ' ', h, flags=re.S)
    h = re.sub(r'<details class="locked">.*?</details>|<p class="why".*?</p>|<label.*?</label>', ' ', h, flags=re.S)
    h = re.sub(r'<(p|span) class="(?:aip-lab|fpj-ivtry)".*?</\1>', ' ', h, flags=re.S)
    return re.sub(r'(\() | (?=[.,:;?!)])', r'\1', text(h))


# what people type when they mean a course. All lower case. A course also matches on its name and its modules' names
COURSE_TOPICS = {
    'fpj': ['pm', 'apm', 'product manager', 'product management', 'become a pm', 'break into pm', 'first pm job', 'fresher', 'product thinking', 'user research', 'interviews with users', 'market sizing', 'guesstimate', 'prd', 'user stories', 'roadmap', 'prioritisation', 'prioritization', 'wireframe', 'prototype', 'figma', 'metrics', 'north star', 'funnel', 'retention', 'ab testing', 'launch', 'case study', 'portfolio', 'resume', 'pm interview', 'pm job'],
    'aip': ['ai', 'ai pm', 'ai product manager', 'ai product management', 'llm', 'genai', 'generative ai', 'machine learning', 'evals', 'evaluation', 'rag', 'hallucination', 'prompting', 'tokens', 'ai pricing', 'ai cost', 'agents'],
    'tsk': ['sql', 'python', 'excel', 'google sheets', 'sheets', 'spreadsheet', 'coding', 'programming', 'code', 'database', 'data analysis', 'data analytics', 'api', 'apis', 'json', 'postman', 'dashboard', 'power bi', 'tableau', 'automation', 'no code', 'nocode', 'vibe coding', 'ai coding', 'build an app', 'build a website', 'github', 'technical skills', 'tech skills', 'non tech', 'agents'],
}


def search_index(views, out):
    items = []

    def add(kind, title, url, h, part='', heads='', cap=1500):
        b = plain(h)
        items.append({k: v for k, v in dict(k=kind, t=title, u=url, p=part, h=clip(heads, 300), b=clip(b, cap)).items() if v})

    heads = lambda c: ' · '.join(plain(x) for x in re.findall(r'<h[23][^>]*>(.*?)</h[23]>', c, re.S))
    for r, c in views.items():
        if r in NOINDEX or r == 'notfound':
            continue
        h1 = re.search(r'<h1[^>]*>(.*?)</h1>', c, re.S)
        t = 'About Mayank' if r == 'about' else plain(h1.group(1)) if h1 else NAME
        mod = re.fullmatch(r'(first-pm-job|guide-ai-pm|tech-skills)-(\d+)', r)
        course = next((n for n, v in COURSES.values() if mod and v == mod.group(1)), '')
        if mod:
            dek = re.search(r'<p class="dek">(.*?)</p>', c, re.S)
            add('Module', 'Module %s: %s' % (mod.group(2), t), url_of(r), dek.group(1) if dek else '', course)
            for m in SECTION_RE.finditer(c):
                cid, a, b, n, body = m.groups()
                h2 = re.search(r'<h2>(.*?)</h2>', body, re.S)
                add('Lesson', '%s %s' % (n, plain(h2.group(1))) if h2 else n, '%s#%s%s-%s' % (url_of(r), cid, a, b), re.sub(r'^.*?</h2>', '', body, count=1, flags=re.S), course, heads(body))
        elif r in [v for _, v in COURSES.values()]:
            add('Course', t, url_of(r), re.sub(r'^.*?</h1>', '', c, count=1, flags=re.S), '', '', 700)
            items[-1]['x'] = COURSE_TOPICS[next(k for k, v in COURSES.items() if v[1] == r)]
        elif r == 'toolkit-all':
            for i, body in re.findall(r'<details class="tpl" id="([^"]+)">(.*?)</details>', c, re.S):
                h3 = re.search(r'<h3[^>]*>(.*?)</h3>', body, re.S)
                add('Template', plain(h3.group(1)), url_of(r) + '#' + i, re.sub(r'^.*?</h3>', '', body, count=1, flags=re.S), '', '', 700)
        elif r != 'home':
            kind = 'Guide' if r.startswith('guide-') else 'Page' if r in NOT_ARTICLES or r == 'teardowns' else 'Teardown'
            add(kind, t, url_of(r), re.sub(r'^.*?</h1>', '', c, count=1, flags=re.S), '', heads(c), 2200)
    for l in tsk_lessons():
        said = ' '.join(re.sub(r'<pre.*?</pre>', ' ', str(b.get('h', '')), flags=re.S) for st in l['steps'] for b in st['b'] if b['k'] in ('p', 'note', 'big', 'c'))
        a, b = l['n'].split('.')
        add('Lesson', '%s %s' % (l['n'], plain(l['t'])), '/tech-skills-%s/#tsk%s-%s' % (a, a, b), '%s %s %s' % (l['goal'], ' '.join(l['card'][:2]), said), COURSES['tsk'][0], ' · '.join([plain(l['module'])] + [plain(st['t']) for st in l['steps']]))
    with open(os.path.join(out, 'search.json'), 'w', encoding='utf-8') as f:
        json.dump(items, f, ensure_ascii=False, separators=(',', ':'))


def practice_bank(views, out):
    """Every quiz question, by the same key plus.js uses when someone gets one wrong."""
    q = {}
    for r, c in views.items():
        for m in SECTION_RE.finditer(c):
            short = re.search(r'data-short="([^"]*)"', m.group(5))
            for i, (ask, opts, why) in enumerate(QUIZ_RE.findall(m.group(5))):
                o = re.findall(r'<button type="button" data-ok="(\d)">(.*?)</button>', opts, re.S)
                q['%s_%s_%d' % (m.group(1), m.group(4), i)] = {'t': html.unescape(short.group(1)) if short else '', 'q': ask, 'o': [x[1] for x in o], 'r': [x[0] for x in o].index('1'), 'w': why}
    show = {'p': lambda b: '<p>%s</p>' % b['h'], 'c': lambda b: '<p>%s</p>' % b['h'], 'code': lambda b: '<pre>%s</pre>' % b['h'], 'prompt': lambda b: '<pre>%s</pre>' % b['h'],
            'table': lambda b: '<div class="scroll"><table>%s</table></div>' % ''.join('<tr>%s</tr>' % ''.join('<%s>%s</%s>' % (('td', 'NULL' if x is None else x, 'td') if i else ('th', x, 'th')) for x in row) for i, row in enumerate(b['r']))}
    for l in tsk_lessons():
        for s, st in enumerate(l['steps']):
            for i, b in enumerate(st['b']):
                k = '%s_%d.%d' % (l['n'], s, i)
                if b['k'] != 'pick' or k in PRACTICE_SKIP:
                    continue
                q['tsk_' + k] = {'t': re.sub(r'<[^>]+>', '', html.unescape(l['t'])), 'q': b['q'], 'o': [x['t'] for x in b['o']], 'f': [x['f'] for x in b['o']],
                                 'r': [bool(x.get('ok')) for x in b['o']].index(True), 'c': ''.join(show[x['k']](x) for x in st['b'][:i] if x['k'] in show)}
    with open(os.path.join(out, 'practice.json'), 'w', encoding='utf-8') as f:
        json.dump(q, f, ensure_ascii=False, separators=(',', ':'))


def main(out):
    src = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
    # <!-- NEEDS:view --> ... <!-- /NEEDS --> blocks link to a view that may not exist yet
    # (a course still in review); drop them when it doesn't, so nothing links to a missing page
    have = {m.group(3) for m in VIEW_RE.finditer(src)}
    src = re.sub(r'[ \t]*<!-- NEEDS:([a-z0-9-]+) -->.*?<!-- /NEEDS -->\n?',
                 lambda m: m.group(0) if m.group(1) in have else '', src, flags=re.S)
    m0, m1 = src.index('<main'), src.index('</main>')
    main_open = src[m0:src.index('>', m0) + 1]
    head_part, tail_part = src[:m0], src[m1:]
    inner = src[src.index('>', m0) + 1:m1]

    # split <main> into views
    starts = [m for m in VIEW_RE.finditer(inner)]
    views = {}
    order = []
    for k, m in enumerate(starts):
        end = starts[k + 1].start() if k + 1 < len(starts) else len(inner)
        chunk = inner[m.start():end]
        close = '</%s>' % m.group(1)
        chunk = chunk[:chunk.rindex(close) + len(close)]
        views[m.group(3)] = chunk
        order.append(m.group(3))

    # which view holds each id (for links to anchors on other pages)
    id_home = {}
    for r, chunk in views.items():
        for i in re.findall(r'\sid="([^"]+)"', chunk):
            id_home.setdefault(i, r)
    chrome_ids = set(re.findall(r'\sid="([^"]+)"', head_part + tail_part))

    # hashes linked anywhere that live in a view: used by TML_GO for old links
    linked = set(re.findall(r'href="#([^"]+)"', src))
    go_map = {}
    for h in sorted(linked):
        if h in views:
            go_map[h] = url_of(h)
        elif h in id_home and h not in chrome_ids:
            r = id_home[h]
            go_map[h] = url_of(r) + '#' + h
    for r in views:
        go_map.setdefault(r, url_of(r))
    go_map.pop('notfound', None)

    if os.path.isdir(out):
        shutil.rmtree(out)
    os.makedirs(out)
    for f in STATIC:
        p = os.path.join(ROOT, f)
        if os.path.isdir(p):
            shutil.copytree(p, os.path.join(out, f))
        elif os.path.exists(p):
            shutil.copy2(p, os.path.join(out, f))

    pages = []
    built = []
    for r in order:
        if r == 'notfound':
            continue
        chunk = lessons_in(views[r])
        own_ids = set(re.findall(r'\sid="([^"]+)"', chunk)) | set(re.findall(r'\sid="([^"]+)"', views['notfound'])) | chrome_ids

        # meta for this page
        h1 = re.search(r'<h1[^>]*>(.*?)</h1>', chunk, re.S)
        h1t = text(h1.group(1)) if h1 else NAME
        intro = re.search(r'<p class="(?:dek|lede)"[^>]*>(.*?)</p>', chunk, re.S) or \
            re.search(r'<div class="intro[^"]*">.*?<p(?![^>]*class="kick")(?: [^>]*)?>(.*?)</p>', chunk, re.S)
        desc = clip(text(intro.group(1))) if intro else ''
        if r == 'home':
            title = NAME + ': PM teardowns, guides and templates'
            desc = None  # keep the site description already in the head
        else:
            title = h1t + ' · ' + NAME
        # link-preview image: course pages get the course card, teardowns keep their
        # own first screen, every other page gets the site card (never a random shot)
        img = re.search(r'<img src="(shots/[^"]+\.(?:jpe?g|png))"', chunk)
        if r == 'courses' or re.fullmatch(r'(first-pm-job|guide-ai-pm|tech-skills)(-\d+)?', r):
            img_rel, img_alt = OG_COURSES
        elif img and r not in NOT_ARTICLES and r != 'teardowns' and not r.startswith('guide-'):
            img_rel, img_alt = img.group(1), h1t
        else:
            img_rel, img_alt = OG_SITE
        size = img_size(os.path.join(ROOT, img_rel))
        canon = SITE + url_of(r)

        page = head_part + main_open + '\n' + re.sub(r'^(<[^>]*?) hidden([ >])', r'\1\2', chunk, count=1) + '\n' + views['notfound'] + '\n' + tail_part

        # head tags
        def sub_meta(p, attr, key, val):
            pat = re.compile(r'(<meta %s="%s" content=")[^"]*(">)' % (attr, re.escape(key)))
            if pat.search(p):
                return pat.sub(lambda m: m.group(1) + html.escape(val, quote=True) + m.group(2), p, count=1)
            return p.replace('</title>', '</title>\n<meta %s="%s" content="%s">' % (attr, key, html.escape(val, quote=True)), 1)

        page = re.sub(r'<title>.*?</title>', '<title>' + html.escape(title, quote=False) + '</title>', page, count=1, flags=re.S)
        page = re.sub(r'<link rel="canonical" href="[^"]*">', '<link rel="canonical" href="%s">' % canon, page, count=1)
        page = sub_meta(page, 'property', 'og:url', canon)
        page = sub_meta(page, 'property', 'og:image', SITE + '/' + img_rel)
        page = re.sub(r'\n<meta property="og:image:(width|height)" content="[^"]*">', '', page)
        if size:
            page = page.replace('<meta property="og:image" content="%s">' % (SITE + '/' + img_rel),
                                '<meta property="og:image" content="%s">\n<meta property="og:image:width" content="%d">\n<meta property="og:image:height" content="%d">' % (SITE + '/' + img_rel, size[0], size[1]), 1)
        page = sub_meta(page, 'name', 'twitter:image', SITE + '/' + img_rel)
        page = sub_meta(page, 'property', 'og:image:alt', img_alt)
        page = sub_meta(page, 'name', 'twitter:image:alt', img_alt)
        page = sub_meta(page, 'property', 'og:image:type', 'image/png' if img_rel.endswith('.png') else 'image/jpeg')
        if r != 'home':
            page = sub_meta(page, 'property', 'og:title', h1t)
            page = sub_meta(page, 'name', 'twitter:title', h1t)
            page = sub_meta(page, 'property', 'og:type', 'article' if r not in NOT_ARTICLES else 'website')
            if desc:
                page = sub_meta(page, 'name', 'description', desc)
                page = sub_meta(page, 'property', 'og:description', desc)
                page = sub_meta(page, 'name', 'twitter:description', desc)
        if r in NOINDEX:
            page = page.replace('</title>', '</title>\n<meta name="robots" content="noindex">', 1)

        # structured data
        if r == 'home':
            ld = {'@context': 'https://schema.org', '@type': 'WebSite', 'name': NAME, 'url': SITE + '/',
                  'author': {'@type': 'Person', 'name': AUTHOR, 'url': SITE + '/about/'}}
        elif r not in NOT_ARTICLES:
            ld = {'@context': 'https://schema.org', '@type': 'Article', 'headline': h1t[:110], 'description': desc or '',
                  'image': SITE + '/' + img_rel, 'url': canon, 'mainEntityOfPage': canon,
                  'author': {'@type': 'Person', 'name': AUTHOR, 'url': SITE + '/about/'},
                  'publisher': {'@type': 'Organization', 'name': NAME, 'url': SITE + '/'}}
        else:
            ld = None
        # lesson ids (aipN-M, fpjN-M, tskN-M) go to their module page, only when that module exists
        mods = {'aip': sorted(int(v.rsplit('-', 1)[1]) for v in views if re.fullmatch(r'guide-ai-pm-\d+', v)),
                'fpj': sorted(int(v.rsplit('-', 1)[1]) for v in views if re.fullmatch(r'first-pm-job-\d+', v)),
                'tsk': sorted(int(v.rsplit('-', 1)[1]) for v in views if re.fullmatch(r'tech-skills-\d+', v))}
        boot = '<script>window.TML_HOME="v-%s";(function(m,n){window.TML_GO=function(h){if(m[h])return m[h];var x=/^(aip|fpj|tsk)(\\d+)-\\d+$/.exec(h);if(!x||n[x[1]].indexOf(+x[2])<0)return null;return {aip:"/guide-ai-pm-",fpj:"/first-pm-job-",tsk:"/tech-skills-"}[x[1]]+x[2]+"/#"+h}})(%s,%s);</script>' % (
            r, json.dumps(go_map, separators=(',', ':')), json.dumps(mods, separators=(',', ':')))
        extra = boot + ('\n<script type="application/ld+json">%s</script>' % json.dumps(ld, ensure_ascii=False) if ld else '')
        page = page.replace('</title>', '</title>\n' + extra, 1)

        # links: other views become real URLs, anchors on other pages get their page
        def fix_href(m):
            h = m.group(1)
            if h in own_ids:
                return m.group(0)
            if h in views and h != 'notfound':
                return 'href="%s"' % url_of(h)
            if h in id_home and id_home[h] != 'notfound':
                return 'href="%s#%s"' % (url_of(id_home[h]), h)
            return m.group(0)
        page = re.sub(r'href="#([^"]+)"', fix_href, page)
        page = page.replace('src="shots/', 'src="/shots/').replace('href="shots/', 'href="/shots/')

        path = os.path.join(out, 'index.html') if r == 'home' else os.path.join(out, r, 'index.html')
        built.append((path, page))
        if r not in NOINDEX:
            pages.append(canon)

    write_pages(out, built)
    search_index(views, out)
    practice_bank(views, out)

    with open(os.path.join(out, 'sitemap.xml'), 'w', encoding='utf-8') as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
        for u in pages:
            f.write('  <url><loc>%s</loc></url>\n' % u)
        f.write('</urlset>\n')
    print('built %d pages into %s' % (len(pages) + 1, out))


if __name__ == '__main__':
    main(os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'dist')))
