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
  return { uid: a.localId, email, h: { ...J, authorization: 'Bearer ' + t.idToken } };
}
const str = v => ({ stringValue: v }), int = v => ({ integerValue: String(v) }), time = t => ({ timestampValue: new Date(t).toISOString() });
const now = f => ({ fieldPath: f, setToServerValue: 'REQUEST_TIME' });
const commit = (who, writes) => post(URL_ + ':commit', { writes }, who ? who.h : J).then(r => r.ok);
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

/* project answers */
const answer = (who, k, more = {}, server = ['submittedAt']) => ({ update: { name: `${DB}/submissions/${who.uid}_${k}`, fields: { uid: str(who.uid), k: str(k), lesson: str('1.6'), title: str('Project: improvement note'), name: str('N'), email: str(who.email), answer: str('My answer'), link: str(''), status: str('submitted'), ...more } }, updateTransforms: server.map(now) });
const only = (path, fields, mask = Object.keys(fields)) => ({ update: { name: `${DB}/${path}`, fields }, updateMask: { fieldPaths: mask } });
ok('a learner sends an answer', await commit(a, [answer(a, 'm1')]));
ok('and sends it again', await commit(a, [answer(a, 'm1', { answer: str('Better') })]));
ok('an unconfirmed email can\'t send one', !await commit(un, [answer(un, 'm1')]));
ok('nor without a login', !await commit(null, [answer(a, 'm2')]));
ok('nor in someone else\'s name', !await commit(b, [answer(a, 'm2')]) && !await commit(b, [{ ...answer(a, 'm1'), updateMask: { fieldPaths: ['answer'] } }]));
ok('the learner and admins read it, others don\'t', await read(a, `submissions/${a.uid}_m1`) === 200 && await read(boss, `submissions/${a.uid}_m1`) === 200 && await read(b, `submissions/${a.uid}_m1`) === 403 && await read(null, `submissions/${a.uid}_m1`) === 403);
ok('only admins list them', await read(a, 'submissions') === 403 && await read(boss, 'submissions') === 200);
let k = 2; /* a new project each time, so each one is a first answer */
for (const [what, more] of Object.entries({ 'a lesson that isn\'t a number': { lesson: str('1"><b>') }, 'a lesson that isn\'t text': { lesson: int(1) }, 'an id of its own': { id: str(a.uid + '_m1') }, 'another email': { email: str(a.email) }, 'its own feedback': { feedback: str('Great') }, 'a feedback date': { feedbackAt: time(Date.now()) }, 'a very long name': { name: str('x'.repeat(5000)) }, 'a very long title': { title: str('x'.repeat(5000)) } }))
  ok('refused, an answer with ' + what, !await commit(b, [answer(b, 'm' + ++k, more)]));
ok('refused, an answer with a made-up date', !await commit(b, [answer(b, 'm' + ++k, { submittedAt: time(Date.now() + 9e9) }, [])]));
ok('an admin gives feedback', await commit(boss, [{ ...only(`submissions/${a.uid}_m1`, { feedback: str('F'), status: str('reviewed') }), updateTransforms: [now('feedbackAt')] }]));
ok('the learner can\'t change it', !await commit(a, [only(`submissions/${a.uid}_m1`, { feedback: str('Mine') })]) && !await commit(a, [only(`submissions/${a.uid}_m1`, { status: str('reviewed') })]));
ok('the learner can still send a new version', await commit(a, [{ ...answer(a, 'm1', { answer: str('Third') }), updateMask: { fieldPaths: ['uid', 'k', 'lesson', 'title', 'name', 'email', 'answer', 'link', 'status'] } }]));
ok('others can\'t delete it, the learner can', !await commit(b, [{ delete: `${DB}/submissions/${a.uid}_m1` }]) && await commit(a, [{ delete: `${DB}/submissions/${a.uid}_m1` }]));

/* profiles */
const me = (who, f, t = ['updatedAt']) => commit(who, [{ ...only('users/' + who.uid, f), updateTransforms: t.map(now) }]);
ok('a learner saves their profile and progress', await me(b, { email: str(b.email), name: str('B') }) && await me(b, { progress: { mapValue: { fields: { 'tml-fpj-last': str('0.1') } } } }));
ok('also before confirming the email', await me(un, { email: str(un.email), name: str('U') }));
ok('not someone else\'s', !await commit(b, [only('users/' + a.uid, { name: str('X') })]) && !await commit(null, [only('users/' + a.uid, { name: str('X') })]) && !await commit(b, [{ delete: `${DB}/users/${a.uid}` }]));
ok('not with someone else\'s id or email in it', !await me(b, { id: str(a.uid) }) && !await me(b, { email: str(a.email) }));
await seed('users/' + b.uid, { email: str('old@example.com'), name: str('B') });
ok('an old address in a profile doesn\'t stop progress', await me(b, { progress: { mapValue: { fields: {} } } }));
ok('only admins list profiles', await read(b, 'users') === 403 && await read(boss, 'users') === 200);

/* what only admins see or write */
await seed('learnerNotes/' + a.uid, { note: str('n') });
ok('private notes: admins only', await read(a, 'learnerNotes/' + a.uid) === 403 && await read(b, 'learnerNotes/' + a.uid) === 403 && await read(boss, 'learnerNotes/' + a.uid) === 200 && !await commit(a, [only('learnerNotes/' + a.uid, { note: str('x') })]));
ok('"read by Mayank": admins only', !await commit(a, [only('reviewed/' + a.uid, { m1: { booleanValue: true } })]) && await commit(boss, [only('reviewed/' + a.uid, { m1: { booleanValue: true } })]));
ok('the list of admins is closed', await read(a, 'admins') === 403 && await read(a, 'admins/' + boss.uid) === 403);

/* reviews and completion pages */
const review = (who, more = {}) => ({ update: { name: `${DB}/reviews/${who.uid}_fpj`, fields: { uid: str(who.uid), c: str('fpj'), stars: int(5), good: str('g'), bad: str('b'), name: str('N'), ok: { booleanValue: true }, ...more } }, updateTransforms: [now('at')] });
ok('a learner reviews a course once, as themselves', await commit(a, [review(a)]) && !await commit(b, [review(a)]));
ok('but can\'t put it on the site', !await commit(b, [review(b, { shown: int(1) })]) && !await commit(a, [only(`reviews/${a.uid}_fpj`, { shown: int(1) })]));
ok('others can\'t read it', await read(b, `reviews/${a.uid}_fpj`) === 403 && await read(null, `reviews/${a.uid}_fpj`) === 403);
const cert = (who, id, more = {}) => ({ update: { name: `${DB}/certs/${id}`, fields: { uid: str(who.uid), c: str('fpj'), name: str('N'), d: str('2027-01-01'), ...more } }, updateTransforms: [now('at')] });
ok('a learner makes a completion page, and anyone with the link opens it', await commit(a, [cert(a, 'abcdefghijk2')]) && await read(null, 'certs/abcdefghijk2') === 200);
ok('others can\'t list, take over or remove it', await read(null, 'certs') === 403 && await read(b, 'certs') === 403 && !await commit(b, [cert(b, 'abcdefghijk2')]) && !await commit(b, [{ delete: `${DB}/certs/abcdefghijk2` }]));
ok('a link that isn\'t https is refused', !await commit(a, [cert(a, 'abcdefghijk3', { u1: str('javascript:alert(1)') })]));

console.log(`${n - bad}/${n}`);
process.exit(bad ? 1 : 0);
