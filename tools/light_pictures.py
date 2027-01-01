"""Make the light copy of every big picture: shots/<name>.jpg -> shots/w/<name>.webp, about half the size.

Pages keep pointing at the .jpg in index.html. tools/build_pages.py swaps in the light copy, but only while
shots/w/from.json says it was made from that exact .jpg, so a replaced picture never shows its old version.
Run it after adding or changing a .jpg that a page shows, and commit what it writes:
    pip install pillow && python3 tools/light_pictures.py
"""
import hashlib
import io
import json
import os
import re

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'shots', 'w')
QUALITY = 86


def main():
    page = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
    at = os.path.join(OUT, 'from.json')
    old = json.load(open(at)) if os.path.exists(at) else {}
    os.makedirs(OUT, exist_ok=True)
    made, before, after = {}, 0, 0
    for name in sorted(set(re.findall(r'<img\b[^>]*\bsrc="/?shots/([\w-]+\.jpg)"', page))):
        data = open(os.path.join(ROOT, 'shots', name), 'rb').read()
        sha, out = hashlib.sha1(data).hexdigest(), os.path.join(OUT, name[:-4] + '.webp')
        if old.get(name) != sha or not os.path.exists(out):
            im = Image.open(io.BytesIO(data))
            im.convert('RGB').save(out, 'webp', quality=QUALITY, method=6, icc_profile=im.info.get('icc_profile'))
        if os.path.getsize(out) < len(data) * .9:  # not worth a second file otherwise
            made[name] = sha
            before, after = before + len(data), after + os.path.getsize(out)
        else:
            os.remove(out)
    for f in os.listdir(OUT):  # copies of pictures no page shows any more
        if f.endswith('.webp') and f[:-5] + '.jpg' not in made:
            os.remove(os.path.join(OUT, f))
    json.dump(made, open(at, 'w'), indent=0, sort_keys=True)
    print('%d pictures, %d KB as jpg, %d KB as webp' % (len(made), before // 1024, after // 1024))


main()
