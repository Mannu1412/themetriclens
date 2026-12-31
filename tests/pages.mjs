/* Opens every page in the sitemap, plus the ones kept out of it, at phone, tablet and laptop width.
   Fails on: a script error, a page that isn't found, sideways scroll, no title or h1, a missing file, a broken link inside the site,
   and a class or id that starts with "ad-", because ad blockers hide those.
     node tests/pages.mjs                            the built site in dist/
     node tests/pages.mjs https://themetriclens.com  the live site (phone width only)
   Analytics and other outside services are blocked, so test visits are never counted. */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const live = process.argv[2], AT_ONCE = 4;
const SIZES = live ? [[390, 844]] : [[390, 844], [820, 1180], [1440, 900]];
const EXTRA = ['/privacy/', '/terms/', '/profile/', '/practise/', '/done/', '/review.html', '/invite.html'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };
const bad = [];
let base = (live || '').replace(/\/$/, ''), server;

if (!live) {
  const root = resolve('dist');
  server = http.createServer(async (q, r) => {
    let p = join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
    if (!p.startsWith(root)) { r.writeHead(403).end(); return; }
    if (p.endsWith('/')) p += 'index.html';
    try { const b = await readFile(p); r.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }).end(b); }
    catch { r.writeHead(404, { 'content-type': 'text/html' }).end(await readFile(join(root, '404.html'))); }
  }).listen(0, '127.0.0.1');
  await new Promise(ok => server.once('listening', ok));
  base = 'http://127.0.0.1:' + server.address().port;
}
/* the admin page is drawn only after an admin logs in, so its script is read instead */
if (/[\s"'`.#]ad-[a-z$]/.test(await (await fetch(base + '/js/tml-admin.js')).text().then(t => t.replace(/\/\*[\s\S]*?\*\//g, '')))) bad.push('js/tml-admin.js: ad blockers hide class names that start with ad-');
const map = await (await fetch(base + '/sitemap.xml')).text();
const paths = [...new Set([...map.matchAll(/<loc>https:\/\/themetriclens\.com([^<]*)<\/loc>/g)].map(m => m[1]).concat(EXTRA))];
if (paths.length < 50) bad.push(`the sitemap lists only ${paths.length} pages`);

const browser = await chromium.launch(), ids = new Map(), links = [];
for (const [width, height] of SIZES) {
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block' });
  await ctx.route(u => u.origin !== base, r => r.abort());
  const todo = [...paths];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let p; (p = todo.shift());) {
      const page = await ctx.newPage(), say = m => bad.push(`${p} at ${width}px: ${m}`);
      page.on('pageerror', e => say('script error: ' + e.message));
      page.on('response', r => { if (r.status() >= 400 && r.url().startsWith(base)) say(`${r.status()} for ${r.url().slice(base.length)}`); });
      try {
        await page.goto(base + p, { waitUntil: 'load', timeout: 45000 });
        await page.waitForTimeout(250);
        const s = await page.evaluate(() => {
          const lost = document.getElementById('v-notfound');
          return {
            wide: document.documentElement.scrollWidth - innerWidth, title: document.title, h1: !!document.querySelector('h1'), lost: !!(lost && lost.offsetParent),
            ids: [...document.querySelectorAll('[id]')].map(e => e.id),
            ads: [...new Set([...document.querySelectorAll('[class*="ad-"],[id^="ad-"]')].flatMap(e => [e.id, ...e.classList]).filter(n => /^ad-/.test(n)))],
            links: [...document.querySelectorAll('a[href]')].filter(a => a.origin === location.origin)
              /* old addresses like /#blinkit are sent on to the right page by TML_GO */
              .map(a => { const to = a.hash && window.TML_GO && !document.getElementById(a.hash.slice(1)) && window.TML_GO(a.hash.slice(1)); return to ? to : a.pathname + a.hash; })
          };
        });
        if (s.wide > 0) say(`scrolls sideways by ${s.wide}px`);
        if (!s.title) say('no title');
        if (!s.h1) say('no h1');
        if (s.ads.length) say(`ad blockers would hide ${s.ads.join(', ')}`);
        if (s.lost) say('shows "Page not found"');
        ids.set(p, new Set([...(ids.get(p) || []), ...s.ids]));
        for (const l of s.links) links.push([p, l]);
      } catch (e) { say(e.message.split('\n')[0]); }
      await page.close();
    }
  }));
  await ctx.close();
}
await browser.close();

/* links inside the site: the page must exist, and so must the place on it */
const seen = new Map();
for (const [from, l] of links) if (!seen.has(l)) seen.set(l, from);
for (const [l, from] of seen) {
  const [path, hash] = l.split('#');
  if (ids.has(path)) {
    /* these are made by a script after a click or a login */
    if (hash && !ids.get(path).has(decodeURIComponent(hash)) && !/^(tsk\d|pf-|answers|learners|questions|reviews)/.test(hash)) bad.push(`${from}: link to ${l}, but there is no #${hash} there`);
  } else {
    const r = await fetch(base + path, { method: 'HEAD' });
    if (r.status >= 400) bad.push(`${from}: link to ${path} gives ${r.status}`);
  }
}
if (server) server.close();
console.log(bad.length ? bad.join('\n') : 'all good');
console.log(`${paths.length} pages, ${SIZES.length} widths, ${seen.size} links, ${bad.length} problems`);
process.exit(bad.length ? 1 : 0);
