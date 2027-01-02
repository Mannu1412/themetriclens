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
  set: { title: 'Recipes', lists: [{ id: 'best', label: 'Best', kind: 'groups', daily: 1 }, { id: 'rest', label: 'Rest', kind: 'queue', daily: 3, each: 9 }], groupList: 'best', groups: [{ n: 'Acme', limit: 3, days: 30 }, { n: 'Bun' }], places: [{ n: 'Pune', m: 'pune' }, { n: 'Delhi', m: 'delhi' }], steps: ['Asked', 'Done'], closed: ['Done'], hold: 48, snips: [{ k: 'hi', l: 'Hello', d: 'About {title}' }], feeds: [{ id: 'a', name: 'A', of: ['Acme'] }] },
  keys: {}, status: { a: { err: X, ok: 1 } }, mail: { at: 0, note: X }, seen: NOW - 9e7, mute: {}, plan: null, marks: {}, files: [{ id: 'f1', name: X + '.pdf', kind: 'pdf', size: 2e5, at: NOW }], notes: { t1234567: { c: 'Acme', name: X, step: 'Asked', on: '2020-01-01', txt: X, u: 'javascript:hit=1' } },
  items: [item('a', 'best', { c: 'Acme', g: 'Acme', t: 'Plum ' + X }), item('b', 'rest', { n: NOW - 1e6 }), item('c', 'rest', { p: 'Delhi' }), item('d', 'rest', { t: X, c: X, p: X, n: NOW - 7e6, u: 'javascript:window.hit=1' })]
});
let data, calls, fail = false;
const html = await file('board.html'), js = await file('js/board.js');
const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
await ctx.route(() => true, (r, q) => {
  const u = new URL(q.url());
  if (u.origin !== SITE) return r.fulfill({ contentType: 'text/html', body: '<title>elsewhere</title>' });
  if (u.pathname === '/api/board') {
    if (u.search === '?file=new') { calls.push({ op: 'file', name: decodeURIComponent(q.headers()['x-name']) }); return r.fulfill({ json: { file: { id: 'f2', name: 'Rye.pdf', kind: 'pdf', size: 9e5, at: NOW } } }); }
    if (u.search) return r.fulfill({ contentType: 'application/pdf', body: '%PDF' });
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
await open(); ok('its owner gets a link to it in the account menu', await page.evaluate(() => JSON.parse(localStorage.getItem('tml-acct')).a === 1));
ok('today: what is due, and a list that is saved', /0 of 4 done[\s\S]*Due[\s\S]*Best[\s\S]*Plum[\s\S]*Rest/.test(await text()) && calls.some(c => c.op === 'plan' && c.list.split(',').length === 4), await text());
for (const h of ['', 'l-best', 'all', 'g-Acme', 'g-Mill', 'g-' + encodeURIComponent(X), 'kd0000000', 'ka0000000', 'talks', 'files', 't1234567', 'note?c=%22%3E%3Cimg', 'add', 'setup']) {
  await go(h); const s = await page.evaluate(() => ({ hit: window.hit, evil: document.querySelectorAll('.evil,#app img').length, js: document.querySelectorAll('#app a[href^="javascript:"]').length, h1: !!document.querySelector('#app h1'), wide: document.documentElement.scrollWidth - innerWidth }));
  ok(`#${h}: markup stays text, fits the phone`, !s.hit && !s.evil && !s.js && s.h1 && s.wide <= 0, JSON.stringify(s));
}
/* far more than anyone can go through */
const many = fresh(); many.set.lists[0].daily = 2; many.set.lists[1].daily = 8; many.set.lists[1].each = 1;
many.items.push(...Array.from({ length: 1500 }, (_, i) => item('z' + i, 'rest', { t: 'Cake number ' + i, c: 'Oven ' + (i % 300), d: NOW - (i % 30) * 864e5, r: i === 777 ? 99 : 0 })), ...['Pune', 'Delhi', 'Oslo'].map((p, n) => item('same' + n, 'rest', { t: 'Fig cake', c: n ? 'Twin Pvt Ltd' : 'Twin', p, d: NOW, r: 40 })));
const h1 = () => page.innerText('#app h1'), list = () => calls.filter(c => c.op === 'plan').at(-1).list.split(',');
await open('', many); ok('1,500 come in, today stays short', /0 of 9 done/.test(await text()) && list().length === 9, (await text()).slice(0, 200));
ok('the best ranked is in it', list().includes('kz7770000'), list().join());
const names = (await page.$$eval('.rows a small', e => e.map(x => x.textContent.split(' · ')[0]))).filter(x => /^Oven/.test(x)); ok('one from each name', names.length > 4 && new Set(names).size === names.length, names.join());
await page.click('.start'); await page.waitForTimeout(40); ok('start opens the first', /Plum/.test(await h1()) && /1 of 9/.test(await text()));
await page.click('[data-skip]'); await page.waitForTimeout(40); ok('skip brings the next one', /Cake number 777/.test(await h1()) && /2 of 9/.test(await text()) && calls.at(-1).v === 'x', await h1());
await page.click('[data-undo]'); await page.waitForTimeout(40); ok('undo brings it back', /Plum/.test(await h1()) && calls.at(-1).v === '');
await page.click('[data-skip]'); await page.waitForTimeout(40);
const [tab] = await Promise.all([ctx.waitForEvent('page'), page.click('[data-go]')]); await page.waitForTimeout(150); ok('the main button opens the link and marks it', tab.url() === 'https://m.test/z777' && calls.at(-1).v === 'a' && /Fig cake/.test(await h1()), tab.url()); await tab.close();
ok('the same thing in three cities is one', /Pune, Delhi and 1 more/.test(await text()));
fail = true; await page.click('[data-skip]'); await page.waitForTimeout(80); ok('not saved: it stays and says so', /wasn/.test(await page.evaluate(() => window.said))); fail = false; await go(''); ok('and is not counted', /2 of 9/.test(await text()));
for (let i = 0; i < 7; i++) { await go(''); await page.click('.start'); await page.waitForTimeout(40); await page.click('[data-skip]'); await page.waitForTimeout(40); }
await go(''); ok('all its addresses are marked together', calls.some(c => c.op === 'mark' && c.k.length === 3)); ok('the day ends', /All done/.test(await text()), (await text()).slice(0, 99));
await page.click('[data-more]'); await page.waitForTimeout(60); ok('and more comes only when asked', list().length > 9 && /9 of 1\d done/.test(await text()), (await text()).slice(0, 99));
await go('all'); ok('the rest: one line for each name, 30 at a time', (await page.$$('#found li')).length === 30 && /4 more/.test(await text()));
await page.click('[data-next]'); ok('show more', (await page.$$('#found li')).length === 60);
await page.fill('#q', 'number 299 oven'); ok('search', (await page.$$eval('#found li', l => l.every(x => x.textContent.includes('299') && /oven/i.test(x.textContent)))) && (await page.$$('#found li')).length > 1);
await page.selectOption('#at', { index: 1 }); ok('by place', await page.evaluate(() => { const n = document.querySelector('#at').value; return !!n && [...document.querySelectorAll('#found li')].every(x => x.textContent.includes(n)); })); await page.click('[data-clear]'); ok('and cleared', await page.inputValue('#q') === '' && await page.inputValue('#at') === '');
await page.fill('#q', 'oven 299'); const n12 = (await page.$$('#found li')).length; await page.click('#found a'); await page.waitForTimeout(40); await page.click('[data-mute]'); await page.waitForTimeout(40);
ok('a name can be hidden', calls.some(c => c.op === 'mute' && /^coven\d*99$/.test(c.k)) && (await page.$$('#found li')).length === n12 - 1);
await go('setup'); await page.click('[data-mute]'); ok('and shown again', calls.at(-1).op === 'mute' && calls.at(-1).c === '');
await open('#ka0000000'); ok('the limit is counted', /3 of 3/.test(await text())); await Promise.all([ctx.waitForEvent('page').then(p => p.close()), page.click('[data-go]')]); await page.waitForTimeout(150); await go('g-Acme'); ok('and goes down', /2 of 3/.test(await text()), await text());
await open('#g-Acme'); ok('a group says where it is watched', /Watched on: A/.test(await text())); await go('g-Bun'); ok('or that it is not', /nothing yet/.test(await text()));
await open('#note?c=Acme'); await page.fill('[name=name]', 'Baker'); await page.click('#note .btn:not([type=button])'); await page.waitForTimeout(80); ok('a person is saved', calls.some(c => c.op === 'note' && c.note.name === 'Baker' && c.note.c === 'Acme'));
await open('?text=' + encodeURIComponent('Seed cake https://m.test/9?id=1')); ok('shared from another app: filled in', await page.inputValue('[name=u]') === 'https://m.test/9?id=1' && await page.inputValue('[name=t]') === 'Seed cake');
data = fresh(); await open('#setup', { ...data, set: { ...data.set, feeds: [1, 2, 3].map(i => ({ id: 'f' + i, name: 'Mill', of: [] })) }, status: { f1: { ok: 1, n: 2, all: 5 }, f2: { ok: 1, n: 1, all: 4 } } }); ok('a site read in parts is one line', /Mill\s+3 kept of 9, 1 of 3 parts still to read/.test(await text()), await text());
await open('#files'); await page.setInputFiles('#up', { name: 'Rye.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') }); await page.waitForTimeout(80); ok('a file is saved', calls.some(c => c.op === 'file' && c.name === 'Rye.pdf') && /Rye\s+900 KB/.test(await text()), await text());
await go('ka0000000'); const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-get=f2]')]); ok('and used from an item', dl.suggestedFilename() === 'Rye.pdf');
await go('files'); await page.click('[data-unfile=f2]'); ok('deleting asks once more', !calls.some(c => c.op === 'unfile')); await page.click('[data-unfile=f2]'); await page.waitForTimeout(40); ok('then deletes', calls.some(c => c.op === 'unfile') && !/Rye/.test(await text()));
data = fresh(); data.items[0].w = [['5 to 10 ' + X, 1], ['Less', -1]]; await open('#ka0000000', data); ok('says how well it fits', await page.innerText('.facts .no') === 'Less' && /5 to 10/.test(await page.innerText('.facts .yes')) && !await page.evaluate(() => window.hit));
data = fresh(); data.set.ask = [{ k: 'from', l: 'From', type: 'month', d: '2020-01' }, { k: 'ok', l: 'Ok', opts: ['No', 'Yes'], d: 'No' }]; await open('#setup', data); await page.fill('[name=from]', '2019-05'); await page.selectOption('[name=ok]', 'Yes'); const before = calls.length; await page.click('#keys .btn'); await page.waitForTimeout(120);
ok('a month and a choice are saved, and today is picked again', calls.slice(before).some(c => c.keys && c.keys.from === '2019-05' && c.keys.ok === 'Yes') && calls.slice(before).some(c => c.op === 'plan'), JSON.stringify(calls.slice(before)));
data = fresh(); data.set.spots = [{ n: 'Pune region', m: 'pune|baner', wide: 1, g: 'Near' }, { n: 'Baner', m: 'baner', or: '^pune region$', g: 'Near' }, { n: 'Delhi', m: 'delhi|dilli', g: 'Far' }, { n: 'Goa', m: 'goa', g: 'Far' }];
data.items = [item('e', 'rest', { t: 'Rye', c: 'One', p: 'Baner, Pune' }), item('f', 'rest', { t: 'Bun', c: 'Two', p: 'Pune region' }), item('g', 'rest', { t: 'Pie', c: 'Three', p: 'Delhi', e: ['Agra ' + X] }), item('h', 'best', { t: 'Tart', c: 'Acme', g: 'Acme', p: 'Pune' })];
await open('', data); const shownNow = () => page.$$eval('#found li b', l => l.map(x => x.textContent).sort().join()), seek = async q => { await page.fill('#q', q); return shownNow(); };
ok('only places with something in them can be picked', await page.$$eval('#at option', l => l.map(x => x.textContent).join()) === 'Any place,Pune region,Baner,Delhi'); await page.click('[data-seek]'); ok('search from today opens the results, ready to type', await page.evaluate(() => location.hash === '#all' && document.activeElement.id === 'q'));
ok('a city is found under each of its shownNow, and the first list too', await seek('dilli') === 'Pie' && await seek('baner') === 'Bun,Rye' && await seek('agra') === 'Pie' && await seek('acme') === 'Tart' && await seek('pune, rye') === 'Rye' && await seek('goa') === '', await shownNow()); ok('what others wrote does not run there', !await page.evaluate(() => window.hit));
await go(''); await page.selectOption('#at', 'Baner'); await page.waitForTimeout(40); ok('a place picked on today opens the results', await page.evaluate(() => location.hash) === '#all'); await page.click('[data-clear]'); await page.selectOption('#at', 'Baner'); ok('with the ones that name only the region', await shownNow() === 'Bun,Rye', await shownNow());
await page.goBack(); await page.waitForTimeout(40); ok('and back goes to today', await page.evaluate(() => location.hash) === ''); await go('l-best'); await page.selectOption('#at', 'Pune region'); ok('from the first list only its own show', await shownNow() === 'Tart', await shownNow());
/* with room for it: the list and what is open, side by side */
for (const w of [820, 1440]) {
  await page.setViewportSize({ width: w, height: 900 }); const d = fresh(); d.items.push(...Array.from({ length: 60 }, (_, i) => item('w' + i, 'rest', { c: 'Oven ' + i, t: 'Loaf ' + i, r: 60 - i }))); await open('', d);
  const side = () => page.innerText('.side'), on = () => page.$$eval('.list [aria-current]', l => l.map(x => x.innerText).join());
  ok(`${w}: today and the first one`, /Plum/.test(await side()) && /Plum/.test(await on()) && /Loaf 0/.test(await page.innerText('.list')));
  await page.click('.side [data-skip]'); await page.waitForTimeout(40); ok(`${w}: skip moves on beside the list`, /Loaf 0/.test(await side()) && /Loaf 0/.test(await on()) && /1 of 4 done/.test(await text()));
  await go('all'); await page.evaluate(() => { document.querySelector('.list').scrollTop = 200; }); await page.click('.list a:has-text("Loaf 7")'); await page.waitForTimeout(60); ok(`${w}: opening one keeps the list where it was`, /Loaf 7/.test(await side()) && await page.evaluate(() => document.querySelector('.list').scrollTop) >= 190);
  await page.click('.side [data-skip]'); await page.waitForTimeout(40); ok(`${w}: then comes the next one in it`, /Loaf 8/.test(await side()), await side());
  await page.fill('#q', 'loaf 31'); ok(`${w}: search shows its first result`, /Loaf 31/.test(await side()) && await page.evaluate(() => document.activeElement.id === 'q'));
  await open('#l-best'); await page.click('.side .rows a'); await page.waitForTimeout(40); ok(`${w}: names, then one of theirs`, /← Acme/.test(await side()) && /Acme/.test(await on()), await side());
  for (const h of ['', 'all', 'l-best', 'g-Acme', 'g-Mill', 'g-' + encodeURIComponent(X), 'kd0000000', 'talks', 'files', 't1234567', 'note?c=%22%3E%3Cimg', 'add', 'setup']) { await go(h); const r = await page.evaluate(() => [window.hit, document.querySelectorAll('.evil,#app img,#app a[href^="javascript:"]').length, document.documentElement.scrollWidth - innerWidth, document.querySelectorAll('#app h1').length]); ok(`${w} #${h}: markup stays text, nothing sticks out`, !r[0] && !r[1] && r[2] <= 0 && r[3] > 0, r.join()); }
}
ok('no script errors', !errors.length, errors.join(' | '));
console.log(n - bad + '/' + n); await browser.close(); process.exit(bad ? 1 : 0);
