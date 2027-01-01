/* The invite-only course (/invite.html). This repo is public, so nothing of the course is in it: the lessons and the list of
   people who may open them are in the database, in invites/*, which the database rules close to every browser.
   This function is the only way in. It checks the login on the server and answers only to a confirmed email on the list, or an admin.
     GET  ?part=card   the card on Courses and in the profile, or {card: null} for everyone who isn't invited
     GET  ?part=home   the course page: modules, lesson names, this person's progress
     GET  ?part=m3     one module          GET ?part=bank  practice questions and flashcards
     POST {state}      save this person's progress          DELETE  forget it
     PUT  {emails} or {course}   admins only: who may open it, or a new course file
   It uses the same FIREBASE_KEY as the emails and the backup, which also copies invites/* every week. */
import { createPublicKey, createVerify } from 'node:crypto';
import { readKey, connect } from '../lib/google.mjs';

const KEYS = () => process.env.TEST_JWKS || 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const say = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
const parse = (s, or) => { try { return JSON.parse(s) ?? or; } catch { return or; } };

let keys = [], got = 0;
async function googleKey(kid) {
  /* Google changes these keys every few days. Ask again for one we don't know, but at most once a minute */
  if (!keys.some(k => k.kid === kid) && Date.now() - got > 6e4 || Date.now() - got > 36e5) {
    const r = await fetch(KEYS());
    if (!r.ok) throw new Error('no keys from Google');
    keys = (await r.json()).keys || []; got = Date.now();
  }
  return keys.find(k => k.kid === kid);
}
/* the user id in a Firebase login token and when they logged in, or null if anything about it is wrong */
export async function whoIs(req, project) {
  const t = (req.headers.get('authorization') || '').replace(/^Bearer /, '').split('.');
  if (t.length !== 3) return null;
  const open = s => parse(Buffer.from(s, 'base64url').toString(), {}), head = open(t[0]), b = open(t[1]), now = Date.now() / 1000;
  if (head.alg !== 'RS256' || !head.kid) return null;
  const jwk = await googleKey(head.kid);
  if (!jwk || !createVerify('RSA-SHA256').update(t[0] + '.' + t[1]).verify(createPublicKey({ key: jwk, format: 'jwk' }), t[2], 'base64url')) return null;
  if (b.aud !== project || b.iss !== 'https://securetoken.google.com/' + project || !(b.exp > now) || !(b.iat <= now + 300)) return null;
  return typeof b.sub === 'string' && /^[\w-]{1,128}$/.test(b.sub) ? { uid: b.sub, at: +b.auth_time || 0 } : null;
}

const clean = l => [...new Set(l.map(e => String(e).trim().toLowerCase()).filter(Boolean))];
const MOD = /^m\d{1,2}$/;

export async function handle(req) {
  const key = readKey();
  if (!key) return say({ error: 'setup' }, 503);
  const who = await whoIs(req, key.project_id), uid = who && who.uid;
  if (!uid) return say({ error: 'login' }, 401);
  const db = await connect(key), read = async (id, or) => { const d = await db.get('invites/' + id); return d ? parse(d.j, or) : or; };
  const write = (id, o) => db.set('invites/' + id, { j: JSON.stringify(o) }, ['j']);
  /* their own progress, whatever the list says today */
  if (req.method === 'DELETE') { await db.drop('inviteProgress/' + uid); return say({ ok: true }); }

  const [admin, access, acc] = await Promise.all([db.get('admins/' + uid), read('access', { emails: [] }), db.account(uid)]);
  /* a token lives for up to an hour, so ask Firebase too: the account may be deleted or switched off, or its password changed since */
  if (!acc || acc.disabled || who.at < (+acc.validSince || 0)) return say({ error: 'login' }, 401);
  const mail = (acc.emailVerified && acc.email || '').toLowerCase();
  const inside = !!admin || !!mail && access.emails.includes(mail), part = new URL(req.url).searchParams.get('part') || 'home';
  if (req.method === 'GET' && part === 'card') {
    const [c, p] = inside ? await Promise.all([read('course', null), db.get('inviteProgress/' + uid)]) : [];
    if (!c && !admin) return say({ card: null });
    const ids = c ? c.modules.flatMap(m => m.lessons.map(l => l.id)) : [], done = (p && parse(p.j, {}).done) || {};
    return say({ card: { title: c ? c.title : 'Invite-only course', dek: c ? c.dek || '' : 'There are no lessons here yet.', total: ids.length, done: ids.filter(i => done[i]).length, ...(admin && { admin: true }) } });
  }
  /* the same answer for everyone who isn't on the list, so it gives nothing away */
  if (!inside) return say({ error: mail ? 'closed' : 'confirm' }, 403);

  if (req.method === 'GET') {
    if (part === 'home') {
      const [course, p] = await Promise.all([read('course', null), db.get('inviteProgress/' + uid)]);
      return say({ course, state: p ? parse(p.j, {}) : {}, ...(admin && { admin: true, emails: access.emails }) });
    }
    if (part !== 'bank' && !MOD.test(part)) return say({ error: 'part' }, 400);
    const o = await read(part, null);
    return o ? say(o) : say({ error: 'part' }, 404);
  }
  const text = await req.text(), body = text.length < 5e6 ? parse(text, null) : null;
  if (!body || typeof body !== 'object') return say({ error: 'body' }, 400);
  if (req.method === 'POST') {
    const j = JSON.stringify(body.state || {});
    if (j.length > 1e5) return say({ error: 'body' }, 400);
    await db.set('inviteProgress/' + uid, { j }, ['j']);
    return say({ ok: true });
  }
  if (!admin) return say({ error: 'admin' }, 403);
  if (body.emails) {
    const emails = Array.isArray(body.emails) ? clean(body.emails) : [];
    if (emails.length > 20 || emails.some(e => !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(e))) return say({ error: 'emails' }, 400);
    await write('access', { emails });
    return say({ emails });
  }
  const c = body.course;
  if (!c || !c.title || !Array.isArray(c.modules) || !c.modules.length || c.modules.some((m, i) => m.id !== 'm' + i || !Array.isArray(m.lessons))) return say({ error: 'course' }, 400);
  const { modules, bank, cards, ...top } = c;
  /* one document can hold 1 MB, so every module has its own */
  for (const m of modules) if (Buffer.byteLength(JSON.stringify(m)) > 9e5) return say({ error: 'course' }, 400);
  for (const m of modules) await write(m.id, m);
  await write('bank', { bank: bank || [], cards: cards || [] });
  /* the course page last: it is what makes the new lessons show */
  await write('course', { ...top, modules: modules.map(({ lessons, ...m }) => ({ ...m, lessons: lessons.map(l => ({ id: l.id, t: l.t, min: l.min })) })) });
  for (const id of await db.ids('invites')) if (MOD.test(id) && !modules.some(m => m.id === id)) await db.drop('invites/' + id);
  return say({ ok: true });
}
export default async req => {
  try { return await handle(req); }
  catch (e) { console.error('invite:', e.message); return say({ error: 'server' }, 500); }
};
export const config = { path: '/api/invite', method: ['GET', 'POST', 'PUT', 'DELETE'] };
