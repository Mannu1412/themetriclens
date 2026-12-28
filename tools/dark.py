"""Night mode. Nobody writes night colours by hand: at build time every CSS rule that sets a colour gets a twin right after
it that applies only on <html data-theme="dark">. :where() keeps the twin as strong as the rule it follows, so
whatever won in the light look wins at night too.

A colour is changed by the job it does: text becomes light, surfaces become dark navy, lines become dim. Pink buttons stay
pink. Drawings and charts (ISLAND) keep their light look, on a light card.
The switch is the THEME script in build_pages.py. To see one colour's night version: python3 tools/dark.py '#ffe3ee'
"""
import colorsys
import functools
import re
import sys

ISLAND = 'svg.fv-svg,svg.zc,svg[role=img],.tf-stage,.phone'
ON = "[data-theme=dark]"
SUBJECT = ':where(%s,%s *):not(:where(%s,:where(%s) *))' % (ON, ON, ISLAND, ISLAND)

# the named colours of the site, by the job they do
LIGHT = {'bg': '#dbf2fc', 'ink': '#072d59', 'ink2': '#0b3b70', 'deep': '#04203f', 'mute': '#3e5677', 'muted': '#4a6585', 'line': '#b3d8ee',
         'soft': '#ecf8fe', 'blue': '#072d59', 'red': '#e0156a', 'pink': '#ff2e7e', 'hl': '#ffc2d8', 'paper': '#f5fbff', 'white': '#fff',
         'sky': '#7cc4ec', 'sky2': '#bfe6fa', 'blush': '#ffe3ee', 'pinkf': '#e0156a', 'pinkt': '#c40f5b', 'pink-fill': '#e0156a', 'pink-text': '#c8105c'}
PINKS = {'red', 'pink', 'pinkf', 'pinkt', 'pink-fill', 'pink-text'}
TEXT = {'color', 'fill', 'stroke', 'caret-color', '-webkit-text-stroke', '-webkit-text-fill-color', 'text-decoration-color', 'text-decoration', 'outline', 'outline-color'}
LINE = re.compile(r'^(border|column-rule|accent)')
COLOUR = re.compile(r'#[0-9a-fA-F]{3,8}\b|rgba?\([^()]*\)|var\(--([\w-]+)\)|\b(?:white|black)\b')


def parse(c):
    if c in ('white', 'black'):
        return (255, 255, 255, 1) if c == 'white' else (0, 0, 0, 1)
    if c[0] == '#':
        h = c[1:]
        if len(h) in (3, 4):
            h = ''.join(x * 2 for x in h)
        return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + ((int(h[6:8], 16) / 255) if len(h) == 8 else 1,)
    n = [float(x.rstrip('%')) / (100 if x.endswith('%') and i == 3 else 1) for i, x in enumerate(re.findall(r'[\d.]+%?', c))]
    return tuple(n[:3]) + (n[3] if len(n) > 3 else 1,)


def out(r, g, b, a=1):
    r, g, b = (max(0, min(255, round(x))) for x in (r, g, b))
    return '#%02x%02x%02x' % (r, g, b) if a == 1 else 'rgba(%d,%d,%d,%s)' % (r, g, b, ('%.3f' % a).rstrip('0').rstrip('.'))


def shade(c, job):
    """The night version of one colour for one job: 'text', 'surface' or 'line'."""
    r, g, b, a = parse(c)
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    lum = (.2126 * r + .7152 * g + .0722 * b) / 255
    if job == 'text':
        if l > .72:
            return c
        l2 = .8 if s > .45 and not .5 < h < .7 else .9 - lum * .35
        return out(*(x * 255 for x in colorsys.hls_to_rgb(h, l2, min(s, .95))), a)
    if job == 'line':
        if s > .6 and (h > .85 or h < .03) and l < .75:
            return c
        if l > .6:
            return out(38, 74, 112, a) if a > .5 else c
        return out(219, 242, 252, a if a == 1 else min(1, a + .06))
    if a < .4:  # a light wash over whatever is behind it
        return c if l > .5 else out(219, 242, 252, a)
    if l < .3 and a < 1:  # the dimmer behind a window
        return c
    if l <= .3:
        return out(*{True: (4, 22, 44), False: (18, 62, 110)}[l < .135], a)
    if l > .62:  # white cards, tints, pale highlights
        if s < .12 or l > .985:
            return out(13, 42, 77, a)
        if .45 < h < .72:
            return out(*(x * 255 for x in colorsys.hls_to_rgb(.585, .125 + (1 - l) * .28, .7)), a)
        return out(*(x * 255 for x in colorsys.hls_to_rgb(h, .19, min(s, .42))), a)
    return c


NIGHT = {k: shade(v, 'text') for k, v in LIGHT.items()}
NIGHT.update({'bg': '#071d38', 'soft': '#0b2747', 'paper': '#0a2444', 'line': '#264a70', 'white': '#0d2a4d', 'sky2': '#123f6b', 'blush': '#3d1c35',
              'hl': '#6b1f45', 'deep': '#04162c', 'mute': '#a9c2da', 'muted': '#a9c2da', 'ink': '#e6f3fc', 'ink2': '#cfe6f7', 'blue': '#e6f3fc',
              'pink': '#ff6aa3', 'pinkf': '#ff5c9a', 'red': '#ff6fa6', 'pinkt': '#ff85b4', 'pink-text': '#ff85b4', 'pink-fill': '#e0156a'})
AS_SURFACE = {'ink': '#143f70', 'ink2': '#1b5596', 'blue': '#143f70', 'ok': '#14694f', 'deep': '#04162c', 'mute': '#4a6585', 'muted': '#4a6585', 'pink': '#ff2e7e', 'pinkf': '#e0156a', 'red': '#e0156a', 'pinkt': '#c40f5b', 'pink-text': '#c8105c', 'sky': '#1d5a8c'}
AS_TEXT = {'pale': '#f0f9fe', 'bg': '#dbf2fc', 'soft': '#ecf8fe', 'paper': '#f5fbff', 'white': '#ffffff', 'sky2': '#bfe6fa', 'blush': '#ffe3ee', 'hl': '#ffc2d8', 'sky': '#7cc4ec', 'line': '#b3d8ee', 'deep': '#e6f3fc'}
# the lesson room of the technical skills course (js/tsk/tsk.css) has its own names
ROOM = {'ink': '#072d59', 'mute': '#3e5677', 'sky': '#dbf2fc', 'pale': '#f0f9fe', 'line': '#b3d8ee', 'pink': '#e0156a', 'hot': '#ff2e7e', 'ok': '#14694f', 'okbg': '#e4f5ee', 'badbg': '#fdeef4'}
ROOM_NIGHT = {'ink': '#e6f3fc', 'mute': '#a9c2da', 'sky': '#123457', 'pale': '#0b2747', 'line': '#264a70', 'pink': '#ff6fa6', 'ok': '#7fd6b4', 'okbg': '#0f3b35', 'badbg': '#3d1c35'}
ROOM_SURFACE = {'sky': 'var(--sky)', 'pink': '#e0156a'}
COURSE = {'text': 'color-mix(in srgb,var(--pc) 38%,#fff)', 'line': 'color-mix(in srgb,var(--pc) 60%,#fff)', 'surface': 'var(--pc)'}


def job_of(prop):
    return 'text' if prop in TEXT else 'line' if LINE.match(prop) else 'surface' if prop.startswith('background') else None


def night_value(prop, val, room=False, lettering=False):
    job = job_of(prop)
    if (prop == 'border' and re.match(r'solid\b', val)) or (lettering and job == 'surface'):
        job = 'text'  # a tick or arrow drawn with borders (no width given), or a gradient that shows only through letters
    if prop == 'box-shadow':  # a white ring or a full-width white band
        return re.sub(r'#fff\b', '#0d2a4d', val)
    if job is None:
        return val

    def one(m):
        name = m.group(1)
        if name is None:
            return shade(m.group(0), job)
        if name == 'pc':
            return COURSE[job]
        table = AS_SURFACE if job == 'surface' else AS_TEXT if job == 'text' else {}
        if room and job == 'surface' and name in ROOM_SURFACE:
            return ROOM_SURFACE[name]
        return table.get(name, m.group(0))
    return re.sub(r'url\([^)]*\)|' + COLOUR.pattern, lambda m: m.group(0) if m.group(0).startswith('url') else one(m), val)


def subject(sel):
    """Add the night test to the element a selector points at, before any ::before."""
    m = re.search(r'::[\w-]+(?:\([^)]*\))?|:(?:before|after|first-line|first-letter)\b', sel)
    at = m.start() if m else len(sel.rstrip())
    head = sel[:at]
    return (head if head.strip() and not head.endswith((' ', '>', '+', '~')) else head + '*') + SUBJECT + sel[at:]


def split(text, sep):
    """Split outside brackets and quotes."""
    parts, depth, start, q = [], 0, 0, ''
    for i, c in enumerate(text):
        if q:
            q = '' if c == q else q
        elif c in '"\'':
            q = c
        elif c in '([':
            depth += 1
        elif c in ')]':
            depth -= 1
        elif c == sep and not depth:
            parts.append(text[start:i])
            start = i + 1
    return parts + [text[start:]]


def twin(sel, body, room):
    decl, changed, on_pink = [], set(), re.search(r'background(?:-color)?:[^;]*var\(--(?:hot|pink)\)', body)
    lettering = re.search(r'background-clip:\s*text', body)
    for d in split(re.sub(r'/\*.*?\*/', '', body, flags=re.S), ';'):
        if ':' not in d or d.strip().startswith('--') or (on_pink and d.strip().startswith('color:')):
            continue
        prop, val = d.split(':', 1)
        prop, val = prop.strip().lower(), val.strip()
        new = night_value(prop, val, room, lettering)
        # border: and background: also reset their parts, so the parts set after them (border-width, background-clip) are said again
        part = prop != 'border-radius' and any(prop.replace('-webkit-', '').startswith(p + '-') for p in changed)
        if new != val or part:
            decl.append('%s:%s' % (prop, new))
        if new != val and prop in ('border', 'background'):
            changed.add(prop)
    if not decl:
        return ''
    clean = re.sub(r'/\*.*?\*/', '', sel, flags=re.S).strip()
    return '%s{%s}' % (','.join(subject(s.strip()) for s in split(clean, ',')), ';'.join(decl))


TOKEN = re.compile(r'/\*.*?\*/|"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|url\([^)]*\)|[{};]', re.S)


@functools.lru_cache(maxsize=None)
def dark(css, room=False):
    """The same CSS with a night twin after every rule that sets a colour."""
    res, stack, last, i = [], [], 0, 0
    for m in TOKEN.finditer(css):
        t = m.group(0)
        if t == '{':
            stack.append((css[last:m.start()], m.end()))
            last = m.end()
        elif t == '}':
            if not stack:
                continue
            sel, at = stack.pop()
            name = re.sub(r'/\*.*?\*/', '', sel, flags=re.S).strip()
            last = m.end()
            if name.startswith('@') or any('keyframes' in s or '@font-face' in s for s, _ in stack):
                continue
            extra = twin(sel, css[at:m.start()], room)
            if extra:
                res.append(css[i:m.end()] + '\n' + extra)
                i = m.end()
        elif t == ';':
            last = m.end() if not stack or stack[-1][0].strip().startswith('@') else last
    return ''.join(res) + css[i:]


def names(table):
    return ';'.join('--%s:%s' % kv for kv in table.items())


# --pc and --pt are a course's colour and its pale tint, set on the element itself
BASE = (':root[data-theme=dark]{color-scheme:dark;%s}\n'
        '[data-theme=dark] [style*="--pt:"]{--pt:color-mix(in srgb,var(--pc) 26%%,#0b2747)!important}\n'
        '[data-theme=dark] :is(%s){%s;color:#072d59;color-scheme:light;background:#f2f9fd;border-radius:14px}\n'
        '[data-theme=dark] .phone.phone{background:#fff;color:#16181c;border-radius:34px}\n'
        '[data-theme=dark] .tsk-room{%s}\n[data-theme=dark] .tsk-room :is(%s){%s}\n'
        '[data-theme=dark] :is(.btn-ink,.nav-cta,.btn:not(.ghost,.btn-ghost,[class*=sub])):not([data-dark] *,.contact *,.sc *,.news *){box-shadow:inset 0 0 0 1px rgba(219,242,252,.22)}\n'
        '[data-theme=dark] :is(.nav-menu i,.lk-dots .now,.pc-bar i,.aip-bar i,.aip-stepbar i){background:color-mix(in srgb,var(--pc,#7cc4ec) 38%%,#fff)!important}\n'
        '[data-theme=dark] .tk-tiers .done button::before{background:#bfe6fa!important}\n'
        '[data-theme=dark] .tsub{background:#04162c}\n'
        '[data-theme=dark] img{filter:brightness(.93)}\n' % (names(NIGHT), ISLAND, names(LIGHT), names(ROOM_NIGHT), ISLAND, names(ROOM)))

if __name__ == '__main__':
    for c in sys.argv[1:]:
        print(c, {j: shade(c, j) for j in ('text', 'surface', 'line')})
