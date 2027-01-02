/* A private page (/shelf.html) for one person. This repo is public, so nothing that is on the page is in it: the owner uploads one packed file,
   and it is kept in this project's private storage (Netlify Blobs). The first admin who uploads one owns it. Nobody else gets in, admin or not.
     GET  ?part=card   the card for Courses and the profile, or {card: null}
     GET  ?part=home   title, version, and what was saved       GET ?file=name&v=version   one file of the pack, gzipped
     PUT  the pack: gzipped JSON {title, dek, ids: [lesson ids], files: {name: text}}
     POST {state: {id: text}, done: {id: text}, misc: {key: text}}   saves these, and "" forgets one. Each is its own document, so a phone and a tablet don't undo each other */
import { gunzipSync, gzipSync } from 'node:zlib';
import { getStore } from '@netlify/blobs';
import { readKey, connect } from '../lib/google.mjs';
import { whoIs } from './invite.mjs';

const say = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
const parse = (s, or) => { try { return JSON.parse(s) ?? or; } catch { return or; } };
const COL = { state: 'shelfState', done: 'shelfDone', misc: 'shelfMisc' }, ID = /^\w[\w.-]{0,59}$/, NAME = /^[\w-]+(\/[\w-]+)?\.(html|json)$/;

export async function handle(req, files = () => getStore({ name: 'shelf', consistency: 'strong' })) {
  const key = readKey(); if (!key) return say({ error: 'setup' }, 503);
  const who = await whoIs(req, key.project_id); if (!who) return say({ error: 'login' }, 401);
  const q = new URL(req.url).searchParams, card = q.get('part') === 'card';
  const db = await connect(key), [admin, own, acc] = await Promise.all([db.get('admins/' + who.uid), db.get('shelf/main'), db.account(who.uid)]);
  if (!acc || acc.disabled || who.at < (+acc.validSince || 0)) return say({ error: 'login' }, 401);
  /* the same answer for everyone else, so it gives nothing away */
  if (!admin || own && own.owner !== who.uid) return card ? say({ card: null }) : say({ error: 'closed' }, 403);
  const main = own ? parse(own.j, null) : null;

  if (req.method === 'GET') {
    if (card) {
      if (!main) return say({ card: null });
      const done = new Set(await db.ids(COL.done));
      return say({ card: { title: main.title, dek: main.dek, total: main.ids.length, done: main.ids.filter(i => done.has(i)).length } });
    }
    if (!main) return say({ empty: true });
    const file = q.get('file');
    if (file) {
      if (!main.names.includes(file) || q.get('v') !== main.v) return say({ error: 'gone' }, 404);
      const d = await files().get(`${main.v}/${file}`, { type: 'arrayBuffer' }); if (!d) return say({ error: 'gone' }, 404);
      return new Response(d, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' } });
    }
    const got = await Promise.all(Object.entries(COL).map(async ([k, c]) => [k, Object.fromEntries(Object.entries(await db.all(c)).map(([id, f]) => [id, f.j?.stringValue || '']))]));
    return say({ title: main.title, v: main.v, saved: Object.fromEntries(got) });
  }
  if (req.method === 'PUT') {
    if (+req.headers.get('content-length') > 5e6) return say({ error: 'big' }, 413);
    let p = null; try { p = JSON.parse(gunzipSync(Buffer.from(await req.arrayBuffer()), { maxOutputLength: 3e7 }).toString()); } catch {}
    const names = Object.keys(p?.files || {});
    if (!p || typeof p.title !== 'string' || !p.title || !Array.isArray(p.ids) || p.ids.length > 300 || p.ids.some(i => !ID.test(i)) || !names.includes('index.html') || names.length > 100 || names.some(n => !NAME.test(n) || typeof p.files[n] !== 'string')) return say({ error: 'pack' }, 400);
    const v = Date.now().toString(36), s = files();
    for (let i = 0; i < names.length; i += 8) await Promise.all(names.slice(i, i + 8).map(n => s.set(`${v}/${n}`, new Uint8Array(gzipSync(p.files[n])).buffer)));
    /* this last: until now the old version is what opens */
    await db.set('shelf/main', { j: JSON.stringify({ title: p.title.slice(0, 80), dek: String(p.dek || '').slice(0, 200), ids: p.ids, names, v }), owner: who.uid }, ['j', 'owner']);
    if (main) await Promise.all(main.names.map(n => s.delete(`${main.v}/${n}`))).catch(() => {});
    return say({ ok: true });
  }
  if (!main) return say({ error: 'empty' }, 400);
  const text = await req.text(), b = text.length < 2e6 ? parse(text, null) : null;
  const jobs = b && typeof b === 'object' ? Object.keys(COL).flatMap(k => Object.entries(b[k] || {}).map(([id, j]) => [COL[k], id, j])) : [];
  if (!jobs.length || jobs.length > 60 || jobs.some(([, id, j]) => !ID.test(id) || typeof j !== 'string' || j.length > 3e5)) return say({ error: 'body' }, 400);
  await Promise.all(jobs.map(([c, id, j]) => j ? db.set(`${c}/${id}`, { j }, ['j']) : db.drop(`${c}/${id}`)));
  return say({ ok: true });
}
export default async req => { try { return await handle(req); } catch (e) { console.error('shelf:', e.message); return say({ error: 'server' }, 500); } };
export const config = { path: '/api/shelf', method: ['GET', 'POST', 'PUT'] };
