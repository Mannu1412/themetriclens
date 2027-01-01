/* The private board's page (board.html) in a browser, with a made-up login and made-up data.
     node tests/board-page.mjs */
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
let n = 0, bad = 0;
const ok = (what, pass, extra = '') => { n++; if (!pass) bad++; console.log(pass ? 'ok  ' : 'FAIL', what, pass ? '' : extra); };
const file = f => readFile(new URL('../' + f, import.meta.url), 'utf8'), SITE = 'https://site.test', NOW = Date.now(), X = '"><img src=x onerror="window.hit=1"><b class=evil>';
const item = (k, x, o) => ({ k: 'k' + k.padEnd(8, '0'), x, t: 'Cake ' + k, c: 'Mill', p: 'Pune', u: 'https://m.test/' + k, d: 0, n: NOW - 36e5, l: NOW, f: 'a', ...o });
const fresh = () => ({
  set: { title: 'Recipes', lists: [{ id: 'best', label: 'Best', kind: 'groups' }, { id: 'rest', label: 'Rest', kind: 'queue' }], groupList: 'best', groups: [{ n: 'Acme', limit: 3, days: 30 }, { n: 'Bun' }], places: [{ n: 'Pune', m: 'pune' }, { n: 'Delhi', m: 'delhi' }], steps: ['Asked', 'Done'], closed: ['Done'], hold: 48, snips: [{ k: 'hi', l: 'Hello', d: 'About {title}' }], feeds: [{ id: 'a', name: 'A', of: ['Acme'] }] },
  keys: {}, status: { a: { err: X, ok: 1 } }, mail: { at: 0, note: X }, seen: NOW - 9e7, marks: {}, notes: { t1234567: { c: 'Acme', name: X, step: 'Asked', on: '2020-01-01', txt: X, u: 'javascript:hit=1' } },
  items: [item('a', 'best', { c: 'Acme', g: 'Acme', t: 'Plum ' + X }), item('b', 'rest', { n: NOW - 1e6 }), item('c', 'rest', { p: 'Delhi' }), item('d', 'rest', { t: X, c: X, p: X, n: NOW - 7e6, u: 'javascript:window.hit=1' })]
});
let data, calls, fail = false;
const html = await file('board.html'), js = await file('js/board.js');
const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
await ctx.route(() => true, (r, q) => {
  const u = new URL(q.url());
  if (u.origin !== SITE) return r.fulfill({ contentType: 'text/html', body: '<title>elsewhere</title>' });
  if (u.pathname === '/api/board') {
    if (q.method() === 'GET') return r.fulfill({ status: data.status0 || 200, json: data.status0 ? { error: 'closed' } : data });
    calls.push(q.postDataJSON()); return fail ? r.fulfill({ status: 500, json: { error: 'server' } }) : r.fulfill({ json: { ok: true } });
  }
  if (u.pathname === '/js/board.js') return r.fulfill({ contentType: 'text/javascript', body: js });
  if (u.pathname === '/js/tml-auth.js') return r.fulfill({ contentType: 'text/javascript', body: 'window.tmlAuth={token:async()=>"t",toast:t=>{window.said=t}};dispatchEvent(new CustomEvent("tml-auth-change",{detail:new URLSearchParams(location.search).has("out")?null:{uid:"u",name:"N",email:"e@x.test"}}))' });
  return u.pathname === '/board.html' ? r.fulfill({ contentType: 'text/html', body: html }) : r.fulfill({ status: 404, body: '' });
});
const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
const open = async (at = '', d = fresh()) => { data = d; calls = []; fail = false; await page.goto('about:blank'); await page.goto(SITE + '/board.html' + at); await page.waitForFunction(() => !/Checking/.test(document.body.innerText)); await page.waitForTimeout(60); };
const text = () => page.evaluate(() => document.getElementById('app').innerText), go = async h => { await page.evaluate(x => { location.hash = x; }, h); await page.waitForTimeout(40); };

await open('?out'); ok('without a login: nothing, and no menu', /nothing here/i.test(await text()) && !await page.isVisible('#nav') && calls.length === 0);
await open('', { status0: 403 }); ok('another account: nothing', /nothing here/i.test(await text()));
await open('', { set: null }); await page.evaluate(() => localStorage.clear()); ok('empty board asks for its settings', /settings file/i.test(await text()));
ok('and no way in on the menu', !await page.evaluate(() => localStorage.getItem('tml-acct')));
await open(); ok('its owner gets a link to it in the account menu', await page.evaluate(() => JSON.parse(localStorage.getItem('tml-acct')).a === 1)); ok('new: what is due, the best, and the queue', /Due[\s\S]*Best[\s\S]*Plum[\s\S]*3 to go through/.test(await text()), await text());
for (const h of ['', 'l-best', 'l-rest', 'g-Acme', 'kd0000000', 'ka0000000', 'talks', 't1234567', 'note?c=%22%3E%3Cimg', 'add', 'setup']) {
  await go(h); const s = await page.evaluate(() => ({ hit: window.hit, evil: document.querySelectorAll('.evil,#app img').length, js: document.querySelectorAll('#app a[href^="javascript:"]').length, h1: !!document.querySelector('#app h1'), wide: document.documentElement.scrollWidth - innerWidth }));
  ok(`#${h}: markup stays text, fits the phone`, !s.hit && !s.evil && !s.js && s.h1 && s.wide <= 0, JSON.stringify(s));
}
await open('#l-rest'); ok('the newest is first', /Cake b/.test(await text()));
await page.click('[data-skip]'); await page.waitForTimeout(40); ok('skip brings the next one', /Cake c/.test(await page.innerText('#app h1')) && calls.some(c => c.op === 'mark' && c.v === 'x'));
await page.click('[data-undo]'); await page.waitForTimeout(40); ok('undo brings it back', /Cake b/.test(await page.innerText('#app h1')) && calls.at(-1).v === '');
await go('l-rest'); const [tab] = await Promise.all([ctx.waitForEvent('page'), page.click('[data-go]')]); await page.waitForTimeout(150); ok('the main button opens the link and marks it', tab.url() === 'https://m.test/b' && calls.at(-1).v === 'a' && /Cake c/.test(await page.innerText('#app h1')), tab.url()); await tab.close();
await page.click('[data-place="Delhi"]'); ok('by place', /1 to go/.test(await text()));
await page.click('[data-place=""]'); fail = true; await page.click('[data-skip]'); await page.waitForTimeout(80); ok('not saved: it comes back and says so', /Cake c/.test(await page.innerText('#app h1')) && /wasn/.test(await page.evaluate(() => window.said)));
await open('#ka0000000'); ok('the limit is counted', /3 of 3/.test(await text())); await Promise.all([ctx.waitForEvent('page').then(p => p.close()), page.click('[data-go]')]); await page.waitForTimeout(150); ok('and goes down', /2 of 3/.test(await text()), await text());
await open('#g-Acme'); ok('a group says where it is watched', /Watched on: A/.test(await text())); await go('g-Bun'); ok('or that it is not', /nothing yet/.test(await text()));
await open('#note?c=Acme'); await page.fill('[name=name]', 'Baker'); await page.click('#note .btn:not([type=button])'); await page.waitForTimeout(80); ok('a person is saved', calls.some(c => c.op === 'note' && c.note.name === 'Baker' && c.note.c === 'Acme'));
await open('?text=' + encodeURIComponent('Seed cake https://m.test/9?id=1')); ok('shared from another app: filled in', await page.inputValue('[name=u]') === 'https://m.test/9?id=1' && await page.inputValue('[name=t]') === 'Seed cake');
data = fresh(); await open('#setup', { ...data, set: { ...data.set, feeds: [1, 2, 3].map(i => ({ id: 'f' + i, name: 'Mill', of: [] })) }, status: { f1: { ok: 1, n: 2, all: 5 }, f2: { ok: 1, n: 1, all: 4 } } }); ok('a site read in parts is one line', /Mill\s+3 kept of 9, 1 of 3 parts still to read/.test(await text()), await text());
ok('no script errors', !errors.length, errors.join(' | '));
console.log(n - bad + '/' + n); await browser.close(); process.exit(bad ? 1 : 0);
