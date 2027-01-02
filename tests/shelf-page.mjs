/* The private page (shelf.html) in a browser, with a made-up login and a made-up pack.
     node tests/shelf-page.mjs */
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
let n = 0, bad = 0;
const ok = (what, pass, extra = '') => { n++; if (!pass) bad++; console.log(pass ? 'ok  ' : 'FAIL', what, pass ? '' : extra); };
const file = f => readFile(new URL('../' + f, import.meta.url), 'utf8'), SITE = 'https://site.test';
const PAGE = '<!DOCTYPE html><html><head><style>h1{color:red}</style></head><body><h1>Made up</h1><script>const LS=TML_LS.open("s","d");let hits=0;addEventListener("shelf-sync",()=>{hits++});</script><script data-base="/x/">window.base=document.currentScript.dataset.base;TML_GET("a.json").then(r=>r.json()).then(o=>{window.got=o})</script></body></html>';
const start = () => ({ title: 'Made up', v: 'v1', saved: { state: { '1.1': '{"t":5,"x":"old"}' }, done: { '1.1': '1' }, misc: { last: '1.1' } } });
let home, posts, fail = false, status = 200;
const html = await file('shelf.html'), js = await file('js/shelf.js');
const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
await ctx.route(() => true, (r, q) => {
  const u = new URL(q.url());
  if (u.pathname === '/api/shelf') {
    if (status !== 200) return r.fulfill({ status, json: { error: 'closed' } });
    if (u.searchParams.has('file')) return r.fulfill({ contentType: 'application/octet-stream', body: gzipSync(u.searchParams.get('file') === 'index.html' ? PAGE : '{"a":1}') });
    if (q.method() === 'GET') return r.fulfill({ json: home });
    if (q.method() === 'PUT') { posts.push('file'); home = start(); return r.fulfill({ json: { ok: true } }); }
    if (fail) return r.abort(); posts.push(q.postDataJSON()); return r.fulfill({ json: { ok: true } });
  }
  if (u.pathname === '/js/shelf.js') return r.fulfill({ contentType: 'text/javascript', body: js });
  if (u.pathname === '/js/tml-auth.js') return r.fulfill({ contentType: 'text/javascript', body: 'window.tmlAuth={token:async()=>"t"};dispatchEvent(new CustomEvent("tml-auth-change",{detail:new URLSearchParams(location.search).has("out")?null:{uid:"u",name:"N",email:"e@x.test"}}))' });
  return u.pathname === '/shelf.html' ? r.fulfill({ contentType: 'text/html', body: html }) : r.fulfill({ status: 404, body: '' });
});
const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
const open = async (at = '', h = start()) => { home = h; posts = []; await page.goto('about:blank'); await page.goto(SITE + '/shelf.html' + at); await page.waitForFunction(() => !/Checking/.test(document.body.innerText)); await page.waitForTimeout(80); };
const text = () => page.evaluate(() => document.body.innerText), wait = () => page.waitForTimeout(1500);

await open('?out'); ok('without a login: nothing', /nothing here/i.test(await text()) && await page.isVisible('[data-fpj-auth=in]'));
status = 403; await open(); ok('another account: nothing', /nothing here/i.test(await text())); ok('and no trace on the device', !await page.evaluate(() => localStorage.getItem('tml-acct'))); status = 200;
await open('', { empty: true }); ok('empty: asks for the file', await page.isVisible('input[type=file]'));
await page.setInputFiles('input[type=file]', { name: 'x.pack', mimeType: 'application/gzip', buffer: Buffer.from('x') }); await page.click('#pack button'); await page.waitForFunction(() => window.got); ok('opens after the upload', posts[0] === 'file' && /Made up/.test(await text()));
await open(); await page.waitForFunction(() => window.got);
ok('the page opens, its scripts run in order, and it reads its files', await page.evaluate(() => got.a === 1 && base === '/x/' && getComputedStyle(document.querySelector('h1')).color === 'rgb(255, 0, 0)' && !document.getElementById('shell')));
ok('what was saved is there', await page.evaluate(() => LS.getItem('last') === '1.1' && JSON.parse(LS.getItem('s'))['1.1'].x === 'old' && JSON.parse(LS.getItem('d'))['1.1'] === 1 && LS.getItem('nope') === null));
await page.evaluate(() => { const s = JSON.parse(LS.getItem('s')); s['1.2'] = { t: 9 }; LS.setItem('s', JSON.stringify(s)); LS.setItem('last', '1.2'); }); await wait();
ok('only what changed is sent', JSON.stringify(posts) === '[{"state":{"1.2":"{\\"t\\":9}"},"misc":{"last":"1.2"}}]', JSON.stringify(posts));
ok('nothing of it stays on the device', !await page.evaluate(() => localStorage.getItem('tml-shelf-wait')));
fail = true; await page.evaluate(() => { const s = JSON.parse(LS.getItem('s')); s['1.1'] = { t: 20, x: 'new' }; LS.setItem('s', JSON.stringify(s)); }); await wait(); ok('no internet: it says so, and keeps it', /Not saved yet/.test(await text()) && /new/.test(await page.evaluate(() => localStorage.getItem('tml-shelf-wait'))));
fail = false; await open(); await wait(); ok('the next visit has it and sends it', await page.evaluate(() => JSON.parse(LS.getItem('s'))['1.1'].x === 'new') && /new/.test(JSON.stringify(posts)) && !await page.evaluate(() => localStorage.getItem('tml-shelf-wait')), JSON.stringify(posts));
await page.evaluate(() => localStorage.setItem('tml-shelf-wait', JSON.stringify({ u: 'u', w: { state: { '1.1': '{"t":1,"x":"stale"}' }, done: {}, misc: {} } }))); await open(); ok('an older version never replaces a newer one', await page.evaluate(() => JSON.parse(LS.getItem('s'))['1.1'].x === 'old'));
await page.evaluate(() => localStorage.setItem('tml-shelf-wait', JSON.stringify({ u: 'someone', w: { state: { '1.1': '{"t":99,"x":"theirs"}' }, done: {}, misc: {} } }))); await open(); await wait(); ok('another account\'s waiting work isn\'t used', await page.evaluate(() => JSON.parse(LS.getItem('s'))['1.1'].x === 'old') && posts.length === 0);
await page.evaluate(() => dispatchEvent(new CustomEvent('tml-auth-change', { detail: null }))); await page.waitForTimeout(300); ok('logging out closes the page', await page.evaluate(() => !!document.getElementById('shell') || !document.querySelector('h1') || window.performance.getEntriesByType('navigation')[0].type === 'reload'));
ok('no script errors', errors.length === 0, errors.join());
await browser.close(); console.log(`${n - bad} of ${n} passed`); process.exit(bad ? 1 : 0);
