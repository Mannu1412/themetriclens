# themetriclens.com

Source for https://themetriclens.com. Every push to `main` auto-deploys via Netlify.

`index.html` is the single source, plus images in `shots/`. `tools/build_pages.py` turns it into one page per view (Netlify runs it on every deploy). Calculators, the game and the numbers page have their own files in `js/lab/`. A new teardown also needs an entry in `TEARDOWNS` in `tools/build_pages.py` (search title, dates, lessons) and a picture card `shots/og-td-<name>.jpg`. Night mode is made at build time by `tools/dark.py`: it adds a night version of every colour in the CSS, so new styles need no extra work. Drawings keep their light look on a light card (`ISLAND` in that file).

Before a push: `python3 tools/check.py` (seconds) or `python3 tools/check.py full` (with the browser tests). Skills for Claude Code, and how to turn any of this off: `.claude/skills/README.md`.
