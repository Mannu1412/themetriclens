/* The private board: who gets in, reading feeds, and emails, with the local Firebase emulators. All data here is made up. How to run: see rules.mjs */
import http from 'node:http'; import { gzipSync } from 'node:zlib'; import { generateKeyPairSync, createSign, createHmac } from 'node:crypto';
import { fit, amount, span, facts } from '../netlify/lib/fit.mjs';
import { fromHtml, fromXml, fromJson, sift, join, when, keyOf } from '../netlify/lib/feeds.mjs';
let n = 0, bad = 0; const ok = (t, v, x = '') => { n++; if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', t, v ? '' : typeof x === 'string' ? x : JSON.stringify(x)); };
const DAY = 864e5, NOW = Date.now();

/* reading a page of links */
const page = `<style>a{}</style><a href="/recipes/123-plum-cake?ref=1"><img><h3>Plum cake</h3></a><span>Delhi, India</span><a href="/recipes/123-plum-cake">Learn more</a>
  <a href='/recipes/rye-bread-acme-bakery/9f8e7d6c5b'><b>Rye bread</b><i>Acme Bakery</i><u>Pune</u><s>Posted 30 Dec</s></a><a href="/about">Cake shop</a><a href="javascript:hit()">Cake</a>`;
const html = fromHtml({ url: 'https://x.test/all', link: '/recipes/', date: 'Posted (\\d+ \\w+)' }, page, /cake|bread/i, NOW);
ok('page: one item for each address', html.length === 2, html);
ok('page: title from the text that fits the address', html[0].t === 'Plum cake' && html[0].u === 'https://x.test/recipes/123-plum-cake', html[0]);
ok('page: the rest of the address is the name', html[1].t === 'Rye bread' && html[1].c === 'Acme Bakery' && html[1].d > NOW - 367 * DAY && html[1].d <= NOW + DAY, html[1]);
ok('dates', when('1798632787') === 1798632787000 && when('') === 0 && when('soon') === 0 && new Date(when('December 26, 2026')).getDate() === 26);

/* what is kept, and where it goes */
const set = { title: 'Recipes', days: 45, want: 'cake|bread', not: 'frozen', hide: '^Bad Bakery', near: 'pune|delhi', places: [{ n: 'Pune', m: 'pune' }, { n: 'Delhi', m: 'delhi' }], groups: [{ n: 'Acme' }], groupList: 'best', lists: [{ id: 'best', label: 'Best', kind: 'groups', tell: true }, { id: 'rest', label: 'Rest', kind: 'queue' }], mail: [{ id: 'news', name: 'News', from: 'news.test', list: 'rest', link: '/recipes/' }] };
const it = (t, c, p, u) => ({ t, c, p, u, d: NOW - DAY });
const kept = sift(set, { id: 'a', list: 'rest' }, [it('Plum cake', 'Acme Foods', 'Pune', 'https://x.test/1'), it('Plum cake', 'Acme', 'Oslo', 'https://x.test/2'), it('Frozen cake', 'B', 'Pune', 'https://x.test/3'), it('Soup', 'B', 'Pune', 'https://x.test/4'), it('Cake', 'Bad Bakery', 'Pune', 'https://x.test/5'), it('Cake', 'B', 'Oslo', 'https://x.test/6'), { ...it('Old bread', 'B', 'Pune', 'https://x.test/7'), d: NOW - 60 * DAY }], NOW);
ok('kept: only what the settings ask for', kept.map(i => i.u.slice(-1)).join('') === '16', kept); ok('a named group goes to its own list', kept[0].x === 'best' && kept[0].g === 'Acme' && kept[1].x === 'rest', kept);
{ const two = join([{ k: 'k1', f: 'a', t: 'Cake', c: 'Mill', p: 'Pune region' }, { k: 'k2', f: 'b', t: 'Cake', c: 'Mill', p: 'Baner' }], { places: [{ n: 'Pune', m: 'pune|baner' }] }); ok('the place each feed gives is kept', two.length === 1 && two[0].e.join() === 'Baner', two); }
const points = i => fit({ rank: [{ on: 't', m: 'cake', w: 5 }, { on: 'c', m: 'bad', w: -9 }, { on: 'c', m: '(', w: 99 }] })(i).r; ok('points add up, a broken pattern is left out', points({ t: 'Plum cake', c: 'Bad' }) === -4 && points({ t: 'x' }) === 0);
/* how well an item fits its owner */
const am = s => { const a = amount(s); return a && [a.lo, a.hi, a.cur].join(' '); };
for (const [s, want] of [['30-45 Lakhs PA', '3000000 4500000 INR'], ['₹24L to ₹27L per year', '2400000 2700000 INR'], ['up to ₹45L per year', '0 4500000 INR'], ['GBP 120,000–168,000 per year', '120000 168000 GBP'], ['60,000 - 90,000 INR per month', '720000 1080000 INR'], ['1.2-1.5 Cr', '12000000 15000000 INR'], ['Not disclosed', null], ['4 cakes in 2026', null], [' -', null]]) ok('amount: ' + s, am(s) === want, am(s));
const mine = { ask: [{ k: 'bake', d: '2020-01' }, { k: 'work', d: '2018-07' }, { k: 'least', d: '40' }], fit: { years: { core: 'bake', all: 'work', card: ['(?<lo>\\d+)\\s*(?:\\+|-\\s*(?<hi>\\d+))?\\s*(?:years|yrs)(?! ago)'], deep: ['(?<lo>\\d+)\\+? years (?=of baking)'], levels: [{ m: 'chief', lo: 8, hi: 14 }, { m: 'baker', lo: 3, hi: 8 }] },
  least: { key: 'least', unit: 1e5, home: 'India', part: 'part', l: 'Less', fx: { INR: 90, EUR: .9 }, countries: [{ n: 'India', m: 'pune', cur: 'INR', ppp: 20 }, { n: 'Germany', m: 'berlin', cur: 'EUR', ppp: .7 }] }, flags: [{ k: 'rye', m: 'rye only', l: 'Rye', w: -40, unless: 'ryeok' }] } };
const T27 = Date.parse('2027-01-02'), look = (i, keys, at = T27) => fit(mine, keys, at)({ t: 'Cake', ...i }), pts = (...a) => look(...a).r;
ok('years asked for: in reach, a stretch, too many, too few', pts({ y: [5, 10] }) === 15 && pts({ y: [8, 12] }) === 4 && pts({ y: [10, 15] }) === -15 && pts({ y: [14, 0] }) === -35 && pts({ y: [1, 4] }) === -30, [[5, 10], [8, 12], [10, 15], [14, 0], [1, 4]].map(y => pts({ y })));
ok('the same title means something else a few years on', pts({ t: 'Baker' }) > 0 && pts({ t: 'Baker' }, {}, T27 + 5 * 365 * DAY) < 0 && pts({ t: 'Chief baker' }, {}, T27 + 2 * 365 * DAY) > pts({ t: 'Chief baker' }, {}, T27 - 3 * 365 * DAY)); ok('and the owner can change the start', pts({ y: [5, 10] }, { bake: '2025-01', work: '2025-01' }) < 0);
ok('the least, at home', pts({ p: 'Pune', s: '20-30 lakh' }) === -30 && pts({ p: 'Pune', s: '30-45 lakh' }) === 8 && pts({ p: 'Pune', s: '45-60 lakh' }) === 14);
let got = look({ p: 'Berlin', a: 'EUR 90,000 - 100,000' }); ok('somewhere else it is worth as much there', got.r === -30 && got.say[0][0] === 'Less (€140k)' && pts({ p: 'Berlin', a: 'EUR 145,000' }) === 14, got); ok('or a part of it', pts({ p: 'Berlin', a: 'EUR 90,000 - 100,000' }, { part: '60' }) === 14);
ok('paid from abroad, at home: the exchange rate', pts({ p: 'Remote', a: 'USD 60000' }) === 14 && pts({ p: 'Remote', a: 'USD 30000' }) === -30); ok('nothing said: nothing taken off', pts({ p: 'Pune', s: 'Not disclosed' }) === 0);
got = facts(mine, { t: 'Cake', p: '', s: '' }, ['Cake', 'Berlin, Germany', 'EUR 90,000', '5-10 yrs', 'baked 3 years ago'], '<p>An oven 90 years old. 7 years of baking. Rye only.'); ok('read from a card', got.y.join() === '5,10' && got.a === 'EUR 90,000' && got.p === 'Berlin, Germany' && got.q[0] === 'rye', got);
ok('or from a long text', facts(mine, { t: 'x' }, [], 'An oven 90 years old. 7 years of baking.').y.join() === '7,0'); ok('a flag can be switched off', pts({ q: ['rye'] }) === -40 && pts({ q: ['rye'] }, { ryeok: 'Yes' }) === 0);
got = fromJson({ url: 'https://x.test/', map: { t: 't', u: 'u', w: 'n.text', x: '{d} {l.c}' } }, [{ t: 'a', u: '/1', n: { text: '5-10 yrs' }, d: 'x', l: [{ c: 'y' }, { c: 'z' }] }], NOW); got = sift({ lists: [], fit: mine.fit }, { id: 'a', list: 'l' }, got, NOW)[0]; ok('the long text is read, not kept', got.y.join() === '5,10' && !('more' in got) && !('words' in got), got);
/* the ways sites put the name into an address */
let j; const town = [/pune|delhi/i], one = (f, h) => fromHtml({ url: 'https://x.test/', link: '/(item|cook)', places: town, ...f }, h, /cake/i, NOW)[0];
j = one({}, '<a href="/item-77-plum-cake-at-klimb-pune-delhi/"><b>Plum cake</b><i>Pune, Delhi</i><u>Klimb.io</u></a>'); ok('name, then place', j.t === 'Plum cake' && j.c === 'Klimb', j);
j = one({ tail: true }, '<a href="/cook/Plum-cake-Pune-Oven-House-Qx3ua2P9"><b>Plum cake</b><i>Pune</i><u>Oven House</u></a>'); ok('place, then name', j.t === 'Plum cake' && j.c === 'Oven House', j);
j = one({ link: '/jobs/', head: '/company/' }, '<a href="/company/save-eight">Save8</a><a href="/jobs/77-plum-cake">Plum cake</a>'); ok('the name comes before its items', j.t === 'Plum cake' && j.c === 'Save Eight', j);
const xml = '<urlset><url><loc>https://x.test/j/acme-plum-cake-12</loc><lastmod>2026-12-30</lastmod></url><url><loc>https://x.test/j/rye-cake-9</loc></url><url><loc>https://x.test/c/all</loc></url></urlset>';
j = sift(set, { id: 'a', list: 'rest', top: 1 }, fromXml({ url: 'https://x.test/', link: '/j/' }, xml, NOW), NOW); ok('a sitemap: the newest, in the right list', j.length === 1 && j[0].t === 'Acme Plum Cake' && j[0].g === 'Acme', j);
j = sift(set, { id: 'a', list: 'rest', split: true }, [it('Oven - Rye cake - Large', '', 'Pune', 'https://x.test/9')], NOW); ok('name in front of the title', j[0].c === 'Oven' && j[0].t === 'Rye cake - Large', j);
const A = { ...it('Cake', 'Bun Pvt Ltd', 'Pune', 'https://a.test/1'), k: 'ka', f: 'a' }, B = { ...it('Cake', 'Bun', 'Pune, India', 'https://b.test/1'), k: 'kb', f: 'b', own: 1 }, C = { ...B, k: 'kc', u: 'https://b.test/2' };
j = join([A, B, C].map(x => ({ ...x })), set); ok('the same thing from two feeds is one, with the better address', j.length === 2 && j[0].k === 'ka' && j[0].u === B.u && j[1].k === 'kc', j);
j = join([...j, { ...B }], set); ok('and stays one on the next run', j.length === 2, j);

const P = 'demo-tml', AU = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com', F = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, H = { 'content-type': 'application/json', authorization: 'Bearer owner' };
const pair = () => generateKeyPairSync('rsa', { modulusLength: 2048 }), google = pair(), other = pair(), pem = k => k.privateKey.export({ type: 'pkcs8', format: 'pem' });
let hits = 0, busy = 1, feed = { items: [{ name: 'Plum cake', at: 'Pune', link: '/r/1' }] }, down = false, sent = [], post = {}, mailDown = false;
const srv = http.createServer((q, r) => {
  let b = ''; q.on('data', d => { b += d; }).on('end', () => {
    const u = q.url, j = o => r.end(JSON.stringify(o));
    if (u === '/keys') return j({ keys: [{ ...google.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' }] });
    if (u === '/emails') { if (mailDown) { r.statusCode = 500; return r.end('{}'); } sent.push(JSON.parse(b)); return j({ id: 'x' }); }
    if (u.startsWith('/emails/receiving/')) return j(post);
    if (u === '/feed') { if (down) { r.statusCode = 503; return r.end(); } return j(feed); }
    if (u.startsWith('/paid')) { hits++; if (/bad/.test(u)) { r.statusCode = 500; return r.end(); } return j({ items: [{ name: 'Oat cake ' + u.slice(-1), at: 'Pune', link: '/p/' + u.slice(-1) + '?track=' + hits }] }); }
    if (u === '/busy') { if (busy-- > 0) { r.statusCode = 429; return r.end(); } return j({ items: [] }); }
    if (u === '/map.gz') return r.end(gzipSync(xml.replaceAll('cake', 'pie')));
    if (u === '/page') return r.end(page);
    return j({ access_token: 'owner' });
  });
}).listen(8198);
const S = 'http://127.0.0.1:8198', secret = Buffer.from('a secret for tests').toString('base64');
const load = async f => (await import(new URL(`../netlify/functions/${f}.mjs`, import.meta.url))).default, run = await load('board'), { handle } = await import('../netlify/functions/board.mjs'), mailIn = await load('board-mail'), hourly = await load('board-check');
const b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url'), sec = () => Math.floor(Date.now() / 1000);
const token = (uid, o = {}, k = google) => { const b = b64({ alg: 'RS256', kid: 'k1' }) + '.' + b64({ iss: 'https://securetoken.google.com/' + P, aud: P, sub: uid, iat: sec(), auth_time: sec(), exp: sec() + 3600, ...o }); return b + '.' + createSign('RSA-SHA256').update(b).sign(pem(k), 'base64url'); };
const ask = async (t, method = 'GET', body) => { const r = await run(new Request('http://x/api/board', { method, headers: { ...(t && { authorization: 'Bearer ' + t }) }, ...(body && { body: JSON.stringify(body) }) })); return { s: r.status, o: await r.json(), h: r.headers }; };
const shelf = new Map(), store = () => ({ get: async k => shelf.get(k) || null, set: async (k, v) => { shelf.set(k, v); }, delete: async k => { shelf.delete(k); } });
const file = (t, id, body, name = '') => handle(new Request('http://x/api/board?file=' + id, { method: body ? 'POST' : 'GET', headers: { ...(t && { authorization: 'Bearer ' + t }), ...(name && { 'x-name': encodeURIComponent(name) }) }, ...(body && { body }) }), store);
ok('without the key: closed', (await ask('x')).s === 503);
Object.assign(process.env, { TEST_FEEDS: '1', TEST_RESEND: S, RESEND_API_KEY: 'r', MAIL_FROM: 'a@b.test', BOARD_MAIL_SECRET: 'whsec_' + secret, TEST_TOKEN_URL: S + '/token', TEST_JWKS: S + '/keys', TEST_FIRESTORE: 'http://127.0.0.1:8080', TEST_AUTH: AU, FIREBASE_KEY: JSON.stringify({ private_key: pem(other), client_email: 's@x', project_id: P }) });
await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${P}/accounts`, { method: 'DELETE', headers: H }); await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${P}/databases/(default)/documents`, { method: 'DELETE' });
const mk = async email => { const u = await (await fetch(`${AU}/v1/accounts:signUp?key=x`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'secret1' }) })).json(); await fetch(`${AU}/v1/projects/${P}/accounts:update`, { method: 'POST', headers: H, body: JSON.stringify({ localId: u.localId, emailVerified: true }) }); return u; };
const boss = await mk('boss@example.com'), second = await mk('second@example.com'), out = await mk('out@example.com');
for (const u of [boss, second]) await fetch(F + '/admins/' + u.localId, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { a: { integerValue: '1' } } }) });
const T = token(boss.localId), feeds = [{ id: 'a', name: 'A', url: S + '/feed', kind: 'json', path: 'items', full: true, map: { t: 'name', c: '=Acme', p: 'at', u: 'link' } }, { id: 'p', name: 'P', url: S + '/page', kind: 'html', link: '/recipes/', list: 'rest' }, { id: 'b', name: 'B', url: S + '/busy', kind: 'json', path: 'items', map: {} }, { id: 'z', name: 'Z', url: S + '/map.gz', kind: 'xml', link: '/j/', list: 'none' }, { id: 'k', name: 'K', url: S + '/feed?k={code}', kind: 'json', path: 'items', list: 'rest', map: {} }];

/* who gets in */
ok('nothing in it yet', (await ask(T)).o.set === null); ok('not a settings file', (await ask(T, 'PUT', { settings: { title: 'x' } })).o.error === 'settings');
ok('no settings yet: the hourly check does nothing', (await hourly(), sent.length === 0));
ok('settings saved', (await ask(T, 'PUT', { settings: { ...set, feeds } })).s === 200);
for (const [t, k, s] of [['no login', '', 401], ['signed by someone else', token(boss.localId, {}, other), 401], ['expired', token(boss.localId, { exp: sec() - 1 }), 401], ['a login from before a password reset', token(boss.localId, { auth_time: sec() - 9999 }), 401], ['not an admin', token(out.localId), 403], ['another admin', token(second.localId), 403]])
  for (const [m, b] of [['GET'], ['PUT', { settings: { ...set, feeds } }], ['POST', { op: 'check' }]]) { const r = await ask(k, m, b); ok(`closed, ${t}: ${m}`, r.s === s && !/Recipes|Best/.test(JSON.stringify(r.o)), r.o); }
for (const [t, k] of [['its owner', boss.idToken], ['no login', null]]) for (const d of ['board/settings', 'board/marks', 'board']) ok(`database closed to browsers, ${t}: ${d}`, (await fetch(F + '/' + d, { headers: k ? { authorization: 'Bearer ' + k } : {} })).status === 403);

/* feeds */
let r = await ask(T, 'POST', { op: 'check' }); ok('first check brings everything in', r.o.fresh === 3, r.o); ok('and sends nothing', sent.length === 0);
r = await ask(T); ok('items come back in their lists', r.o.items.length === 3 && r.o.items.filter(i => i.x === 'best').length === 2, r.o.items); ok('never cached, never indexed', /no-store/.test(r.h.get('cache-control')) && r.h.get('x-robots-tag') === 'noindex');
ok('a feed without its key says so', r.o.status.k.needs === 'code', r.o.status); ok('too fast: tried again', r.o.status.b.ok > 0 && !r.o.status.b.err, r.o.status.b); ok('a packed sitemap is read', r.o.status.z.all === 2, r.o.status.z); ok('feed addresses stay on the server', !/8198\/feed/.test(JSON.stringify(r.o.set)));
feed.items.push({ name: 'Nut bread', at: 'Delhi', link: '/r/2' }); mailDown = true; r = await ask(T, 'POST', { op: 'check' }); ok('a new one, and the email fails', r.o.fresh === 1 && r.o.sent === 0, r.o);
mailDown = false; r = await ask(T, 'POST', { op: 'check' }); ok('it is sent on the next run', r.o.fresh === 0 && r.o.sent === 1 && sent[0].to[0] === 'boss@example.com' && /Nut bread/.test(sent[0].subject), { r: r.o, sent });
r = await ask(T, 'POST', { op: 'check' }); ok('only once', r.o.sent === 0 && sent.length === 1);
down = true; await ask(T, 'POST', { op: 'check' }); r = await ask(T); ok('a feed that fails keeps its items and says so', r.o.items.length === 4 && /503/.test(r.o.status.a.err), r.o.status);
down = false; feed.items.shift(); await ask(T, 'POST', { op: 'check' }); r = await ask(T); ok('gone from a complete feed: gone here', r.o.items.length === 3 && !r.o.items.some(i => i.c === 'Acme' && i.t === 'Plum cake'), r.o.items);

/* feeds that cost something */
const paid = (id, every, ...p) => ({ id, name: id, cost: true, every, url: S, pages: p.map(x => S + '/paid?k={code}&q=' + x), kind: 'json', path: 'items', keepQuery: false, list: 'rest', of: ['Acme'], map: { t: 'name', c: '=Oven', p: 'at', u: 'link' } });
await ask(T, 'PUT', { settings: { ...set, budget: 'max', feeds: [...feeds, paid('slow', 12, '1', '2', 'bad'), paid('often', 1, '3')] } }); await ask(T, 'POST', { op: 'check' }); ok('no key: nothing is spent', hits === 0);
await ask(T, 'PUT', { keys: { code: '7', max: '3' } }); await ask(T, 'POST', { op: 'check' }); r = await ask(T); ok('the budget holds, the most frequent goes first', hits === 1 && r.o.status._used.n === 1, { hits, s: r.o.status });
await ask(T, 'PUT', { keys: { code: '7', max: '9' } }); await ask(T, 'POST', { op: 'check' }); r = await ask(T); ok('more budget: the rest is read, failed pages are free and shown', hits === 4 && r.o.status._used.n === 3 && r.o.status.slow.lost === 1 && r.o.items.filter(i => /Oat/.test(i.t)).length === 3, { hits, s: r.o.status });
await ask(T, 'POST', { op: 'check' }); ok('check now does not spend again', hits === 4); ok('the changing part of an address is dropped', (await ask(T)).o.items.every(i => !/track/.test(i.u)));

const few = feed.items; feed.items = Array.from({ length: 4000 }, (_, i) => ({ name: 'Cake with a rather long name, number ' + i, at: 'Pune, Maharashtra, India', link: '/many/of/them/with/a/long/address/that/goes/on/and/on/and/on/' + i }));
await ask(T, 'POST', { op: 'check' }); r = await ask(T); ok('thousands of items fit', r.o.items.filter(i => /rather long/.test(i.t)).length === 4000, r.o.error || String(r.o.items.length)); feed.items = few; await ask(T, 'POST', { op: 'check' }); r = await ask(T);

/* marks, notes, links added by hand */
const k = r.o.items[0].k, id = 'tabc1234';
await Promise.all([ask(T, 'POST', { op: 'mark', k, v: 'a', g: 'Acme' }), ask(T, 'POST', { op: 'note', id, note: { c: 'Acme', name: 'Baker', u: 'javascript:hit()', on: '2027-01-05' } }), ask(T, 'POST', { op: 'seen' })]);
r = await ask(T); ok('saved at the same time, nothing lost', r.o.marks[k]?.v === 'a' && r.o.notes[id]?.name === 'Baker' && r.o.seen > 0, r.o.marks); ok('only web addresses are kept', r.o.notes[id].u === '');
await ask(T, 'POST', { op: 'mark', k, v: '' }); await ask(T, 'POST', { op: 'drop', id }); r = await ask(T); ok('undone and deleted', !r.o.marks[k] && !r.o.notes[id]);
await Promise.all([ask(T, 'POST', { op: 'mark', k: [k, 'kother123'], v: 'a', g: 'Acme' }), ask(T, 'POST', { op: 'plan', d: '2027-01-02', list: k + ',kother123' }), ask(T, 'POST', { op: 'mute', k: 'coven', c: 'Oven' })]); r = await ask(T);
ok('several addresses of one thing, the day and hidden names', r.o.marks[k].g === 'Acme' && r.o.marks.kother123.v === 'a' && !r.o.marks.kother123.g && r.o.plan.k.includes(k) && r.o.mute.coven === 'Oven', r.o);
await ask(T, 'POST', { op: 'mark', k: [k, 'kother123'], v: '' }); await ask(T, 'POST', { op: 'mute', k: 'coven', c: '' }); r = await ask(T); ok('and back', !r.o.marks[k] && !r.o.marks.kother123 && !r.o.mute.coven, r.o.marks);
ok('odd days and names refused', (await ask(T, 'POST', { op: 'plan', d: 'x', list: '' })).s === 400 && (await ask(T, 'POST', { op: 'mute', k: 'a.b', c: 'x' })).s === 400 && (await ask(T, 'POST', { op: 'mark', k: [k, 'a.b'], v: 'a' })).s === 400);
ok('odd names refused', (await ask(T, 'POST', { op: 'mark', k: 'a.b', v: 'a' })).s === 400 && (await ask(T, 'POST', { op: 'note', id: '../x' })).s === 400);
r = await ask(T, 'POST', { op: 'add', item: { t: 'Seed cake', c: 'Mill', u: 'https://m.test/1?id=4', x: 'rest' } }); ok('a link added by hand', r.o.item.u === 'https://m.test/1?id=4' && r.o.item.k === keyOf(r.o.item.u) && (await ask(T)).o.items.some(i => i.t === 'Seed cake'), r.o);
ok('without an address: refused', (await ask(T, 'POST', { op: 'add', item: { t: 'x', u: 'data:x' } })).o.error === 'item');
ok('codes saved', (await ask(T, 'PUT', { keys: { code: ' 7 ', 'a.b': 1 } })).s === 200 && JSON.stringify((await ask(T)).o.keys) === '{"code":"7"}');

/* files */
let up = await file(T, 'new', Buffer.from('%PDF-1.7 cake'), '../Plum "cake".exe'), doc = (await up.json()).file; ok('a file is kept, with a clean name', up.status === 200 && doc.name === '..Plum cake.pdf' && shelf.size === 1, doc);
up = await file(T, doc.id); ok('and comes back the same, only as a download', await up.text() === '%PDF-1.7 cake' && /^attachment/.test(up.headers.get('content-disposition')) && up.headers.get('content-type') === 'application/pdf');
ok('the board lists it', (await ask(T)).o.files[0].id === doc.id); ok('other kinds and big ones refused', (await file(T, 'new', Buffer.from('<html>hi'), 'a.pdf')).status === 400 && (await file(T, 'new', Buffer.concat([Buffer.from('%PDF'), Buffer.alloc(4e6)]), 'a.pdf')).status === 413 && shelf.size === 1);
ok('nobody else can read or add one', (await file('', doc.id)).status === 401 && (await file(token(second.localId), doc.id)).status === 403 && (await file(token(second.localId), 'new', Buffer.from('%PDF'), 'a')).status === 403); ok('unknown id', (await file(T, 'f0')).status === 404);
await handle(new Request('http://x/api/board', { method: 'POST', headers: { authorization: 'Bearer ' + T }, body: JSON.stringify({ op: 'unfile', id: doc.id }) }), store); ok('deleted for good', shelf.size === 0 && !(await ask(T)).o.files.length);

/* emails */
const arrive = async (o = {}, sign = secret, at = sec()) => { const body = JSON.stringify({ type: 'email.received', data: { email_id: 'abcdef12-3456' } }); post = { from: 'News <hi@mail.news.test>', subject: 's', html: '<a href="https://news.test/recipes/fig-cake-oven-co/77?t=1">Fig cake</a>', ...o }; return (await mailIn(new Request('http://x/api/board-mail', { method: 'POST', body, headers: { 'svix-id': 'm1', 'svix-timestamp': String(at), 'svix-signature': 'v1,' + createHmac('sha256', Buffer.from(sign, 'base64')).update(`m1.${at}.${body}`).digest('base64') } }))).status; };
const has = async t => (await ask(T)).o.items.some(i => i.t === t);
ok('email with a wrong signature refused', await arrive({}, Buffer.from('no').toString('base64')) === 401 && await arrive({}, secret, sec() - 999) === 401 && !await has('Fig cake'));
ok('an unknown sender is ignored', await arrive({ from: 'x@notnews.test' }) === 200 && !await has('Fig cake')); ok('a faked sender too', await arrive({ authentication: { dkim: 'fail' } }) === 200 && !await has('Fig cake'));
ok('links from a known sender come in', await arrive() === 200 && await has('Fig cake')); r = await ask(T); ok('without what follows the question mark', r.o.items.find(i => i.t === 'Fig cake').u === 'https://news.test/recipes/fig-cake-oven-co/77' && r.o.mail.at > 0);
await arrive({ from: 'forwarding-noreply@google.com', subject: 'Code 123' }); ok('the forwarding code shows on the board', /Code 123/.test((await ask(T)).o.mail.note));
console.log(n - bad + '/' + n); srv.close(); process.exit(bad ? 1 : 0);
