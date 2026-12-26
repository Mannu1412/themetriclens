/* The database rules, against the local Firebase emulators:
     npx firebase emulators:exec --only auth,firestore --project demo-tml "node tests/rules.mjs"
   (run it in tests/emulators/, which holds the emulator settings) */
const P = 'demo-tml', AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1', DB = `projects/${P}/databases/(default)/documents`, URL_ = `http://127.0.0.1:8080/v1/${DB}`;
const J = { 'content-type': 'application/json' }, OWNER = { ...J, authorization: 'Bearer owner' };
let n = 0, bad = 0;
const ok = (what, pass, extra = '') => { n++; if (!pass) bad++; console.log(pass ? 'ok  ' : 'FAIL', what, pass ? '' : extra); };
const post = async (u, b, h = J, method = 'POST') => { const r = await fetch(u, { method, headers: h, body: JSON.stringify(b) }); return { ok: r.ok, status: r.status, ...(await r.json()) }; };

await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${P}/accounts`, { method: 'DELETE', headers: OWNER });
await fetch(`http://127.0.0.1:8080/emulator/v1/${DB}`, { method: 'DELETE' });
async function person(name, confirmed = true) {
  const email = name + '@example.com', a = await post(AUTH + '/accounts:signUp?key=x', { email, password: 'secret1' });
  if (confirmed) await post(`${AUTH}/projects/${P}/accounts:update`, { localId: a.localId, emailVerified: true }, OWNER);
  const t = await post(AUTH + '/accounts:signInWithPassword?key=x', { email, password: 'secret1', returnSecureToken: true });
  return { uid: a.localId, h: { ...J, authorization: 'Bearer ' + t.idToken } };
}
const str = v => ({ stringValue: v }), int = v => ({ integerValue: String(v) }), time = t => ({ timestampValue: new Date(t).toISOString() });
const now = f => ({ fieldPath: f, setToServerValue: 'REQUEST_TIME' });
const commit = (who, writes) => post(URL_ + ':commit', { writes }, who.h).then(r => r.ok);
const read = async (who, path) => (await fetch(`${URL_}/${path}`, { headers: who ? who.h : J })).status;
const seed = (path, fields) => post(`${URL_}/${path}`, { fields }, OWNER, 'PATCH');
const question = (who, id, more = {}) => ({ update: { name: `${DB}/questions/${id}`, fields: { uid: str(who.uid), name: str('N'), email: str('e'), l: str('fpj_0.1'), t: str('T'), q: str('What is this?'), status: str('open'), ...more } }, updateTransforms: [now('askedAt')] });
const count = (who, id, k, from) => ({ update: { name: `${DB}/limits/${who.uid}`, fields: { n: int(k), q: str(id), ...(from && { from }) } }, updateTransforms: [now('at'), ...(from ? [] : [now('from')])] });
const from = async who => (await (await fetch(`${URL_}/limits/${who.uid}`, { headers: who.h })).json()).fields.from;

const a = await person('a'), b = await person('b'), un = await person('un', false), boss = await person('boss');
await seed('admins/' + boss.uid, { a: int(1) });
await seed('users/' + a.uid, { name: str('A') });

ok('a learner reads their own profile', await read(a, 'users/' + a.uid) === 200);
ok('nobody else does', await read(b, 'users/' + a.uid) === 403 && await read(null, 'users/' + a.uid) === 403);
ok('an admin does', await read(boss, 'users/' + a.uid) === 200);
ok('nobody makes themselves an admin', !await commit(a, [{ update: { name: `${DB}/admins/${a.uid}`, fields: { a: int(1) } } }]));
ok('nobody writes what the site shows to everyone', !await commit(a, [{ update: { name: `${DB}/public/reviews`, fields: { j: str('x') } } }]));
ok('the email log is closed to everyone', await read(boss, 'mail/x') === 403);

ok('a question without counting it is refused', !await commit(a, [question(a, 'q0')]));
ok('a counted question goes through', await commit(a, [question(a, 'q1'), count(a, 'q1', 1)]));
ok('two questions counted as one are refused', !await commit(a, [question(a, 'q2'), question(a, 'q3'), count(a, 'q2', 2, await from(a))]));
ok('a question in someone else\'s name is refused', !await commit(b, [question(a, 'q4'), count(b, 'q4', 1)]));
ok('an unconfirmed email is refused', !await commit(un, [question(un, 'q5'), count(un, 'q5', 1)]));
const f = await from(a);
ok('the count can\'t skip or restart early', !await commit(a, [question(a, 'q6'), count(a, 'q6', 1)]) && !await commit(a, [question(a, 'q6'), count(a, 'q6', 1, f)]));
let sent = 1;
for (let k = 2; k <= 11; k++) if (await commit(a, [question(a, 'n' + k), count(a, 'n' + k, k, f)])) sent++;
ok('10 in a day, not 11', sent === 10, sent);
ok('the count can\'t be deleted', !await commit(a, [{ delete: `${DB}/limits/${a.uid}` }]));
ok('others can still ask', await commit(b, [question(b, 'b1'), count(b, 'b1', 1)]));
await seed('limits/' + a.uid, { from: time(Date.now() - 25 * 36e5), n: int(10), q: str('n10'), at: time(Date.now() - 25 * 36e5) });
ok('a day later they can ask again', await commit(a, [question(a, 'd1'), count(a, 'd1', 1)]));
ok('only the person who asked and admins read a question', await read(a, 'questions/q1') === 200 && await read(boss, 'questions/q1') === 200 && await read(b, 'questions/q1') === 403);

console.log(`${n - bad}/${n}`);
process.exit(bad ? 1 : 0);
