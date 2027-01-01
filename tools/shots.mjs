/* Pictures of built pages at phone, tablet and laptop width, for a person to look at. Build the site first.
     node tools/shots.mjs /blinkit/ /courses/          the first screen of each page
     node tools/shots.mjs /blinkit/ --full --night     the whole page, in night mode
     node tools/shots.mjs / --out my-folder            default: tml-shots in the temp folder
   Exit codes: 0 done, 1 a page did not open, 2 wrong use. Outside services are blocked, so visits are never counted. */
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { serve } from '../tests/site.mjs';

const stop = m => { console.error(m); process.exit(2); };
let o;
try {
  o = parseArgs({ allowPositionals: true, options: { out: { type: 'string', default: join(tmpdir(), 'tml-shots') }, full: { type: 'boolean' }, night: { type: 'boolean' } } });
} catch (e) { stop(e.message); }
const pages = o.positionals, { full = false, night = false } = o.values, out = resolve(o.values.out);
if (!pages.length || pages.some(p => !p.startsWith('/'))) stop('Name one or more pages by address, like /blinkit/');
const dist = fileURLToPath(new URL('../dist', import.meta.url));
if (!existsSync(join(dist, 'index.html'))) stop('Nothing in dist/. Run: python3 tools/build_pages.py dist');
let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { stop('Playwright is missing. Run: npm install --no-save playwright && npx playwright install chromium'); }

mkdirSync(out, { recursive: true });
const { server, base } = await serve(dist), browser = await chromium.launch();
let bad = 0;
for (const [name, width, height] of [['phone', 390, 844], ['tablet', 820, 1180], ['laptop', 1440, 900]]) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: 'reduce', serviceWorkers: 'block' });
  await ctx.route(u => u.origin !== base, r => r.abort());
  if (night) await ctx.addInitScript(() => localStorage.setItem('tml-theme', 'dark'));
  for (const p of pages) {
    const page = await ctx.newPage(), to = join(out, `${p.replace(/^\/|\/$/g, '').replace(/[^\w-]+/g, '-') || 'home'}-${name}${night ? '-night' : ''}.png`);
    try {
      const r = await page.goto(base + p, { waitUntil: 'load', timeout: 45000 });
      if (!r.ok()) throw new Error(`${r.status()}`);
      if (full) { /* pictures further down load only when scrolled to */
        for (let y = 0, h = await page.evaluate(() => document.documentElement.scrollHeight); y < h; y += height) { await page.evaluate(v => scrollTo(0, v), y); await page.waitForTimeout(80); }
        await page.evaluate(() => scrollTo(0, 0));
      }
      await page.waitForTimeout(400);
      await page.screenshot({ path: to, fullPage: full });
      console.log(to);
    } catch (e) { bad++; console.error(`${p} at ${width}px: ${e.message.split('\n')[0]}`); }
    await page.close();
  }
  await ctx.close();
}
await browser.close(); server.close();
process.exit(bad ? 1 : 0);
