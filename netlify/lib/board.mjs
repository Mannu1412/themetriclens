/* What the three functions of the private board share. Everything is in board/* in the database, which the rules close to every browser:
     settings {j, owner}  keys {j}  feeds {j}  mail {j}  status {j}  marks {m: {item: {v, at}}, plan: {d, k}, h: {hidden name}, t: {note: {...}}, i: {item: {...}}, seen} */
import { gzipSync, gunzipSync } from 'node:zlib';
import { readAll, join } from './feeds.mjs';
import { fit } from './fit.mjs';

export const parse = (s, or) => { try { return JSON.parse(s) ?? or; } catch { return or; } };
export const read = async (db, id, or) => { const d = await db.get('board/' + id); return d ? parse(d.j?.startsWith('gz:') ? gunzipSync(Buffer.from(d.j.slice(3), 'base64')).toString() : d.j, or) : or; };
/* one document holds at most 1 MB, so a long list is packed */
export const write = (db, id, o) => { const j = JSON.stringify(o); return db.set('board/' + id, { j: j.length < 3e5 ? j : 'gz:' + gzipSync(j).toString('base64') }, ['j']); };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export async function send(to, subject, lines, id) {
  const e = process.env; if (!e.RESEND_API_KEY || !e.MAIL_FROM || !to) return false;
  const text = lines.map(l => l.u ? `${l.t}\n${l.u}` : l.t).join('\n\n');
  const html = `<div style="font:16px/1.5 system-ui,sans-serif;color:#072d59">${lines.map(l => `<p style="margin:0 0 16px">${l.u ? `<a href="${esc(l.u)}" style="color:#072d59;font-weight:600">${esc(l.t)}</a>` : esc(l.t)}</p>`).join('')}</div>`;
  try {
    const r = await fetch((e.TEST_RESEND || 'https://api.resend.com') + '/emails', { method: 'POST', signal: AbortSignal.timeout(8000), headers: { authorization: 'Bearer ' + e.RESEND_API_KEY, 'content-type': 'application/json', 'idempotency-key': 'board-' + id }, body: JSON.stringify({ from: e.MAIL_FROM, to: [to], subject, text, html }) });
    return r.ok;
  } catch { return false; }
}
/* new items in the lists that ask for it. What couldn't be sent waits for the next run */
export async function tell(db, set, status, fresh, keys) {
  const score = fit(set, keys), loud = new Set((set.lists || []).filter(l => l.tell).map(l => l.id)), list = [...(status._wait || []), ...fresh.filter(i => loud.has(i.x) && score(i).r >= (set.tellFrom ?? -999))].slice(0, 30);
  delete status._wait; if (!list.length) return 0;
  const own = await db.get('board/settings'), to = own && own.owner && (await db.emails([own.owner]))[own.owner];
  const name = i => [i.t, i.c, i.p].filter(Boolean).join(' · '), n = list.length;
  const ok = await send(to, n === 1 ? name(list[0]).slice(0, 140) : `${n} new: ${[...new Set(list.map(i => i.c).filter(Boolean))].join(', ')}`.slice(0, 140),
    [...list.map(i => ({ t: name(i), u: i.u })), { t: 'Open the board', u: 'https://themetriclens.com/board.html' }], list.map(i => i.k).sort().join('').slice(0, 200));
  if (!ok) status._wait = list.map(({ k, t, c, p, u, x }) => ({ k, t, c, p, u, x }));
  return ok ? n : 0;
}
export async function check(db, now = Date.now(), force = false) {
  const set = await read(db, 'settings', null); if (!set) return null;
  const [keys, old, status] = await Promise.all([read(db, 'keys', {}), read(db, 'feeds', []), read(db, 'status', {})]), { _wait, _ran, ...feeds } = status;
  const r = await readAll(set, keys, old, feeds, now, force), st = { ...r.status, _ran: now, ...(_wait && { _wait }) };
  /* the first time a feed is read everything in it is new, and that's no news */
  const sent = await tell(db, set, st, r.fresh.filter(i => feeds[i.f]?.ok), keys);
  await write(db, 'feeds', r.items); await write(db, 'status', st);
  return { fresh: r.fresh.length, sent };
}
export const together = (set, ...lists) => join(lists.flat().sort((a, b) => a.n - b.n), set);
