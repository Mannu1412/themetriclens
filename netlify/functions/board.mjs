/* A private page (/board.html) for one person: lists of links from feeds, and short notes. This repo is public, so what it is used for,
   its words, feeds and contents are only in the database. The first admin who puts settings in owns it. Nobody else gets in, admin or not.
     GET   everything        PUT {settings} or {keys}        POST {op: mark | plan | mute | note | drop | add | seen | check | unfile, ...}
     files: GET ?file=id   POST ?file=new with the file as the body and its name in x-name. They are in this project's private storage (Netlify Blobs), never on the site */
import { randomUUID } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { readKey, connect } from '../lib/google.mjs';
import { whoIs } from './invite.mjs';
import { parse, read, write, check, together } from '../lib/board.mjs';
import { address, keyOf } from '../lib/feeds.mjs';
import { fit } from '../lib/fit.mjs';

const say = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
const str = (v, n) => String(v ?? '').slice(0, n);

/* what may be stored, by how the file begins, not by what it is called */
const KINDS = [['pdf', '25504446', 'application/pdf'], ['docx', '504b0304', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], ['doc', 'd0cf11e0', 'application/msword']], BIG = 4e6, MANY = 12;

export async function handle(req, files = () => getStore({ name: 'board', consistency: 'strong' })) {
  const key = readKey(); if (!key) return say({ error: 'setup' }, 503);
  const who = await whoIs(req, key.project_id); if (!who) return say({ error: 'login' }, 401);
  const db = await connect(key), [admin, own, acc] = await Promise.all([db.get('admins/' + who.uid), db.get('board/settings'), db.account(who.uid)]);
  if (!acc || acc.disabled || who.at < (+acc.validSince || 0)) return say({ error: 'login' }, 401);
  if (!admin || own && own.owner !== who.uid) return say({ error: 'closed' }, 403);
  const set = own ? parse(own.j, null) : null;

  const file = new URL(req.url).searchParams.get('file');
  if (file) {
    if (!set) return say({ error: 'settings' }, 400);
    const list = await read(db, 'files', []), f = list.find(x => x.id === file);
    if (req.method === 'GET') {
      const d = f && await files().get(f.id, { type: 'arrayBuffer' }); if (!d) return say({ error: 'gone' }, 404);
      return new Response(d, { headers: { 'content-type': KINDS.find(k => k[0] === f.kind)[2], 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' } });
    }
    if (req.method !== 'POST' || file !== 'new') return say({ error: 'body' }, 400);
    if (+req.headers.get('content-length') > BIG) return say({ error: 'big' }, 413);
    const d = await req.arrayBuffer(), head = Buffer.from(d.slice(0, 4)).toString('hex'), kind = KINDS.find(k => k[1] === head);
    if (d.byteLength > BIG) return say({ error: 'big' }, 413); if (!kind) return say({ error: 'kind' }, 400); if (list.length >= MANY) return say({ error: 'many' }, 400);
    let name = ''; try { name = decodeURIComponent(req.headers.get('x-name') || ''); } catch {}
    name = name.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069/\\:*?"<>|]/g, '').replace(/\.\w{1,5}$/, '').trim().slice(0, 100) || 'File';
    const one = { id: 'f' + randomUUID().replaceAll('-', '').slice(0, 16), name: `${name}.${kind[0]}`, kind: kind[0], size: d.byteLength, at: Date.now() };
    await files().set(one.id, d); await write(db, 'files', [one, ...list]); return say({ file: one });
  }
  if (req.method === 'GET') {
    if (!set) return say({ set: null });
    const [keys, feeds, mail, status, docs, marks] = await Promise.all([read(db, 'keys', {}), read(db, 'feeds', []), read(db, 'mail', { items: [] }), read(db, 'status', {}), read(db, 'files', []), db.get('board/marks')]);
    const { feeds: list = [], mail: senders = [], want, not, rank, fit: rules, ...show } = set, score = fit(set, keys);
    return say({ set: { ...show, feeds: [...list, ...senders].map(f => ({ id: f.id, name: f.name, of: f.of || (f.c ? [f.c] : []), cost: f.cost })) }, keys, status, files: docs, items: together(set, Object.values(marks?.i || {}), feeds, mail.items).map(i => { const { r, say: w } = score(i); return { ...i, r, ...(w.length && { w }) }; }), mute: marks?.h || {}, plan: marks?.plan || null, mail: { at: mail.at || 0, note: mail.note || '' }, marks: marks?.m || {}, notes: marks?.t || {}, seen: marks?.seen || 0 });
  }
  const raw = await req.text(), b = raw.length < 4e5 ? parse(raw, null) : null;
  if (!b || typeof b !== 'object') return say({ error: 'body' }, 400);
  if (req.method === 'PUT') {
    const s = b.settings;
    if (s) {
      if (!Array.isArray(s.lists) || !s.lists.length || !Array.isArray(s.feeds) || s.feeds.some(f => !/^[\w-]{1,40}$/.test(f.id || '') || !(f.url || f.pages))) return say({ error: 'settings' }, 400);
      await db.set('board/settings', { j: JSON.stringify(s), owner: who.uid }, ['j', 'owner']); return say({ ok: true });
    }
    if (!b.keys || typeof b.keys !== 'object') return say({ error: 'body' }, 400);
    await write(db, 'keys', Object.fromEntries(Object.entries(b.keys).filter(([k]) => /^\w{1,40}$/.test(k)).map(([k, v]) => [k, str(v, 4000).trim()]))); return say({ ok: true });
  }
  if (!set) return say({ error: 'settings' }, 400);
  /* each mark and note is its own field, so a phone and a laptop open at the same time don't undo each other */
  const put = (part, id, v) => db.set('board/marks', v ? { [part]: { [id]: v } } : {}, [`${part}.${id}`]), now = Date.now();
  if (b.op === 'mark') {
    const ks = [].concat(b.k).slice(0, 20); if (!ks.length || ks.some(k => !/^k[a-z0-9]{6,16}$/.test(k))) return say({ error: 'body' }, 400);
    /* one thing under several addresses counts once towards its group's limit */
    await db.set('board/marks', b.v ? { m: Object.fromEntries(ks.map((k, n) => [k, { v: str(b.v, 4), at: now, g: n ? '' : str(b.g, 80) }])) } : {}, ks.map(k => 'm.' + k)); return say({ ok: true });
  }
  if (b.op === 'plan' && /^\d{4}-\d\d-\d\d$/.test(b.d) && /^[a-z0-9,]{0,4000}$/.test(b.list)) { await db.set('board/marks', { plan: { d: b.d, k: b.list, at: now } }, ['plan']); return say({ ok: true }); }
  if (b.op === 'mute' && /^c[a-z0-9]{1,60}$/.test(b.k)) { await put('h', b.k, str(b.c, 80)); return say({ ok: true }); }
  if (b.op === 'note' && /^t[a-z0-9]{6,16}$/.test(b.id)) { const n = b.note || {}; await put('t', b.id, { c: str(n.c, 80), name: str(n.name, 80), u: address(str(n.u, 600), undefined, true), step: str(n.step, 60), on: str(n.on, 10), txt: str(n.txt, 4000), role: str(n.role, 160), at: now }); return say({ ok: true }); }
  if (b.op === 'drop' && /^t[a-z0-9]{6,16}$/.test(b.id)) { await put('t', b.id, null); return say({ ok: true }); }
  if (b.op === 'unfile') { const list = await read(db, 'files', []); if (!list.some(f => f.id === b.id)) return say({ error: 'gone' }, 404); await write(db, 'files', list.filter(f => f.id !== b.id)); await files().delete(b.id); return say({ ok: true }); }
  if (b.op === 'seen') { await db.set('board/marks', { seen: now }, ['seen']); return say({ ok: true }); }
  if (b.op === 'add') {
    const i = b.item || {}, u = address(str(i.u, 1400), undefined, true), t = str(i.t, 160).trim(); if (!t || !u) return say({ error: 'item' }, 400);
    const g = (set.groups || []).find(x => new RegExp(`\\b(${x.m || x.n})\\b`, 'i').test(i.c || '')), item = { k: keyOf(u), t, c: str(i.c, 80).trim(), p: str(i.p, 120).trim(), u, d: 0, n: now, l: now, f: 'me', x: g ? set.groupList : set.lists.some(l => l.id === i.x) ? i.x : set.lists[0].id, ...(g && { g: g.n }) };
    await put('i', item.k, item); return say({ item });
  }
  if (b.op === 'check') return say({ ok: true, ...(await check(db, now, true)) });
  return say({ error: 'body' }, 400);
}
export default async req => { try { return await handle(req); } catch (e) { console.error('board:', e.message); return say({ error: 'server' }, 500); } };
export const config = { path: '/api/board', method: ['GET', 'POST', 'PUT'] };
