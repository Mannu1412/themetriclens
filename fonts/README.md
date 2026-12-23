# Fonts

The site serves its own copies, so pages don't wait for Google Fonts. All five files are cut down from the versions at
github.com/google/fonts: Latin letters, punctuation, the rupee sign and arrows. All are under the SIL Open Font License 1.1.

| File | Font | Weights |
|---|---|---|
| inter.woff2 | Inter | 400 to 700 |
| bricolage.woff2 | Bricolage Grotesque | 300 to 800 |
| instrument.woff2, instrument-italic.woff2 | Instrument Serif | 400 |
| jetbrains-mono.woff2 | JetBrains Mono | 400 to 700 |

The `@font-face` rules are in `index.html` (`<style id="fonts">`). `tools/build_pages.py` gives each file a name with a hash,
so browsers can keep it for a year. A character that isn't in these files (Hindi, for example) uses the reader's own font.
