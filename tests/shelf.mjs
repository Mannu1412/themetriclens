/* The private page: who gets in, the pack, and saving, with the local Firebase emulators. The pack here is made up. How to run: see rules.mjs */
import http from 'node:http'; import { gzipSync, gunzipSync } from 'node:zlib'; import { generateKeyPairSync, createSign } from 'node:crypto';
let n = 0, bad = 0; const ok = (t, v, x = '') => { n++; if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', t, v ? '' : typeof x === 'string' ? x : JSON.stringify(x)); };
const P = 'demo-tml', A = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com', F = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, H = { 'content-type': 'application/json', authorization: 'Bearer owner' };
const pair = () => generateKeyPairSync('rsa', { modulusLength: 2048 }), google = pair(), other = pair(), pem = k => k.privateKey.export({ type: 'pkcs8', format: 'pem' });
const srv = http.createServer((q, r) => r.end(q.url === '/keys' ? JSON.stringify({ keys: [{ ...google.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' }] }) : '{"access_token":"owner"}')).listen(8198);
const { handle } = await import('../netlify/functions/shelf.mjs');
const box = new Map(), store = () => ({ get: async k => box.get(k) || null, set: async (k, v) => { box.set(k, v); }, delete: async k => { box.delete(k); } });
const b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url'), now = () => Math.floor(Date.now() / 1000);
const token = (uid, o = {}, k = google) => { const b = b64({ alg: 'RS256', kid: 'k1' }) + '.' + b64({ iss: 'https://securetoken.google.com/' + P, aud: P, sub: uid, iat: now(), auth_time: now(), exp: now() + 3600, ...o }); return b + '.' + createSign('RSA-SHA256').update(b).sign(pem(k), 'base64url'); };
const raw = (t, q = '', method = 'GET', body) => handle(new Request('http://x/api/shelf' + q, { method, headers: { ...(t && { authorization: 'Bearer ' + t }) }, ...(body && { body }) }), store);
const ask = async (...a) => { const r = await raw(...a); return { s: r.status, o: await r.json(), h: r.headers }; }, save = (t, o) => ask(t, '', 'POST', JSON.stringify(o));
ok('without the key: closed', (await ask('x')).s === 503);
Object.assign(process.env, { TEST_TOKEN_URL: 'http://127.0.0.1:8198/token', TEST_JWKS: 'http://127.0.0.1:8198/keys', TEST_FIRESTORE: 'http://127.0.0.1:8080', TEST_AUTH: A, FIREBASE_KEY: JSON.stringify({ private_key: pem(other), client_email: 's@x', project_id: P }) });
await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${P}/accounts`, { method: 'DELETE', headers: H }); await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${P}/databases/(default)/documents`, { method: 'DELETE' });
const mk = async email => (await fetch(`${A}/v1/accounts:signUp?key=x`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'secret1' }) })).json();
const boss = await mk('boss@example.com'), second = await mk('second@example.com'), out = await mk('out@example.com');
for (const u of [boss, second]) await fetch(F + '/admins/' + u.localId, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { a: { integerValue: '1' } } }) });
const T = token(boss.localId), S = token(second.localId), O = token(out.localId);
const pack = (o = {}) => gzipSync(JSON.stringify({ title: 'Made up', dek: 'd', ids: ['1.1', '1.2'], files: { 'index.html': '<p>SECRET', 'parts/a.json': '{"x":"SECRET2"}' }, ...o }));

let r = await ask(T, '?part=home'); ok('nothing in it yet', r.o.empty === true); ok('and no card', (await ask(T, '?part=card')).o.card === null); ok('nothing to save into', (await save(T, { done: { '1.1': '1' } })).s === 400);
ok('someone who isn\'t an admin can\'t take it', (await ask(O, '', 'PUT', pack())).s === 403 && box.size === 0);
for (const [t, b] of [['not zipped', 'hello'], ['no title', pack({ title: '' })], ['no page', pack({ files: {} })], ['a file name that leaves the folder', pack({ files: { 'index.html': 'x', '../a.json': 'x' } })], ['a script file', pack({ files: { 'index.html': 'x', 'a.js': 'x' } })], ['ids that aren\'t names', pack({ ids: ['a/b'] })]]) ok('refused: ' + t, (await ask(T, '', 'PUT', b)).o.error === 'pack');
ok('the owner uploads it', (await ask(T, '', 'PUT', pack())).s === 200 && box.size === 2);
r = await ask(T, '?part=home'); const v = r.o.v; ok('home', r.o.title === 'Made up' && !!v && !/SECRET/.test(JSON.stringify(r.o))); ok('never cached, never indexed', /no-store/.test(r.h.get('cache-control')) && r.h.get('x-robots-tag') === 'noindex');
const get = async (t, name, ver = v) => { const x = await raw(t, `?file=${encodeURIComponent(name)}&v=${ver}`); return x.ok ? gunzipSync(Buffer.from(await x.arrayBuffer())).toString() : x.status; };
ok('its files', await get(T, 'index.html') === '<p>SECRET' && await get(T, 'parts/a.json') === '{"x":"SECRET2"}'); ok('no other file, no other version', await get(T, '../x') === 404 && await get(T, 'index.html', 'old') === 404);

/* everyone else */
for (const [t, k, s] of [['no login', '', 401], ['signed by someone else', token(boss.localId, {}, other), 401], ['expired', token(boss.localId, { exp: now() - 1 }), 401], ['a login from before a password reset', token(boss.localId, { auth_time: now() - 9999 }), 401], ['not an admin', O, 403], ['another admin', S, 403]]) {
  const all = [await ask(k, '?part=home'), await ask(k, `?file=index.html&v=${v}`), await ask(k, '', 'PUT', pack()), await save(k, { done: { '1.1': '1' } })];
  ok(t + ': closed', all.every(x => x.s === s && !/SECRET|Made up/.test(JSON.stringify(x.o))), all.map(x => x.s));
  const c = await ask(k, '?part=card'); ok(t + ': no card', s === 401 ? c.s === 401 : JSON.stringify(c.o) === '{"card":null}', c.o);
}
/* saving */
const s1 = JSON.stringify({ t: 1, txt: { a: 'नमस्ते "x"' } });
ok('saved', (await save(T, { state: { '1.1': s1 }, done: { '1.1': '1', _x: '1' }, misc: { 'up-last': '1.1' } })).s === 200);
r = (await ask(T, '?part=home')).o.saved; ok('and comes back as it was', r.state['1.1'] === s1 && r.done['1.1'] === '1' && r.misc['up-last'] === '1.1', r);
r = (await ask(T, '?part=card')).o.card; ok('the card counts lessons only', r.title === 'Made up' && r.done === 1 && r.total === 2, r);
await save(T, { state: { '1.2': '{"t":2}' } }); r = (await ask(T, '?part=home')).o.saved; ok('another device adds to it', r.state['1.1'] === s1 && r.state['1.2'] === '{"t":2}', r);
await save(T, { state: { '1.1': '' }, done: { '1.1': '' } }); r = (await ask(T, '?part=home')).o.saved; ok('starting a lesson over forgets it', !r.state['1.1'] && !r.done['1.1'] && !!r.state['1.2'], r);
for (const [t, b] of [['nothing', {}], ['a path', { state: { 'a/b': 'x' } }], ['not text', { state: { a: 1 } }], ['too long', { state: { a: 'x'.repeat(3e5 + 1) } }], ['too many', { done: Object.fromEntries(Array.from({ length: 61 }, (_, i) => ['i' + i, '1'])) }]]) ok('not saved: ' + t, (await save(T, b)).s === 400);
await new Promise(f => setTimeout(f, 5)); ok('a new version', (await ask(T, '', 'PUT', pack({ title: 'Two' }))).s === 200); r = await ask(T, '?part=home'); ok('replaces the old one, and what was saved stays', r.o.title === 'Two' && r.o.v !== v && !!r.o.saved.state['1.2'] && box.size === 2 && await get(T, 'index.html') === 404, [...box.keys()]);
/* the database itself is closed to browsers */
for (const [t, k] of [['its owner', boss.idToken], ['another login', out.idToken], ['no login', null]]) for (const d of ['shelf/main', 'shelfState', 'shelfDone/1.1', 'shelfMisc/x']) ok(`database closed, ${t}: ${d}`, (await fetch(F + '/' + d, { headers: { ...(k && { authorization: 'Bearer ' + k }) } })).status === 403);
srv.close(); console.log(`${n - bad} of ${n} passed`); process.exit(bad ? 1 : 0);
