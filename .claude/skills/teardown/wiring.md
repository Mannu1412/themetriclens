# Where a teardown has to appear

`<name>` is the address: small letters and hyphens, as in `zomato-fees`. Copy the newest entry in each place.

Required, checked by `tools/teardown_check.py`:

| Place | What goes there |
|---|---|
| `index.html`, between `<!-- TD-GEN <name> -->` and `<!-- /TD-GEN -->` | `<article class="view art" id="v-<name>" hidden>` with an h1, `p.dek`, `.byline`, `.share` and `p.srcs`. No small heading above the h1, and no `<style>` as the first thing inside |
| `index.html`, `#v-teardowns` | A card, newest first |
| `index.html`, home | A place in `#deep` (3 cards) or `#latest` (3 cards), never both. Move the oldest one out |
| `index.html`, the `T` list in the home script | A tile for the card wall, with `h:'<name>'` |
| `tools/build_pages.py`, `TEARDOWNS` | The search title in the words people type, `published`, and 3 lesson ids |
| `tools/build_pages.py`, `DESCS` | The description Google shows, up to about 155 characters |
| `404.html` | The name in the list of addresses |
| `shots/og-td-<name>.jpg` | The link-preview picture, 1200x630. A picture already shared needs a new file name when it changes, because chat apps keep the old one |

After adding or replacing a `.jpg` in `shots/` that an article shows, run `python3 tools/light_pictures.py` (needs `pip install pillow`) and commit `shots/w/`. Without it the page still works, but loads the heavier picture.

When it fits:

- A row on `/india-app-numbers/` (`#v-india-app-numbers`), copied from the article. Then change the date on that page and in `PAGE_DATES`.
- A calculator: `<div data-lab="<name>"></div>` in the article and an entry in `js/lab/lab.js`.
- The "Next teardown" link at the end of the article before it.

The build adds the date, the share buttons, the lesson links, the sitemap and night mode by itself.
