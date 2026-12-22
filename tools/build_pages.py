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
STATIC = ['shots', 'favicon.ico', 'favicon.svg', 'apple-touch-icon.png', 'robots.txt', '_headers', '404.html', 'js', 'review.html']
# Link-preview cards, made by /mnt/project-files/share-image/make.py (1200x630).
# Give a changed card a new file name: chat apps cache previews by image URL.
OG_SITE = ('shots/og-site.jpg', 'The Metric Lens: product teardowns and free PM courses by Mayank Tripathi')
OG_COURSES = ('shots/og-courses.jpg', 'Free, self-paced PM courses on The Metric Lens, by Mayank Tripathi')
NOT_ARTICLES = {'home', 'about', 'sessions', 'break-into-pm', 'toolkit-all', 'courses', 'privacy', 'notfound', 'profile'}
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
        if r in ('privacy', 'profile'):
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
        if r not in ('privacy', 'profile'):
            pages.append(canon)

    write_pages(out, built)

    with open(os.path.join(out, 'sitemap.xml'), 'w', encoding='utf-8') as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
        for u in pages:
            f.write('  <url><loc>%s</loc></url>\n' % u)
        f.write('</urlset>\n')
    print('built %d pages into %s' % (len(pages) + 1, out))


if __name__ == '__main__':
    main(os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'dist')))
