/* Emails for the private board. Resend receives them and calls this address; only calls signed with BOARD_MAIL_SECRET count, and only
   emails from the senders in the board's settings are read. The settings say which links in them to keep. */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { readKey, connect } from '../lib/google.mjs';
import { read, write, tell } from '../lib/board.mjs';
import { re } from '../lib/fit.mjs';
import { fromHtml, sift } from '../lib/feeds.mjs';

export function signed(h, body, secret, now = Date.now()) {
  const id = h.get('svix-id'), at = h.get('svix-timestamp'), want = createHmac('sha256', Buffer.from(String(secret).replace(/^whsec_/, ''), 'base64')).update(`${id}.${at}.${body}`).digest();
  if (!id || !(Math.abs(now / 1000 - at) < 300)) return false;
  return (h.get('svix-signature') || '').split(' ').some(s => { const b = Buffer.from(s.replace(/^v1,/, ''), 'base64'); return b.length === want.length && timingSafeEqual(b, want); });
}
const done = (t, status = 200) => new Response(t, { status });
export async function handle(req) {
  const e = process.env, key = readKey(); if (!key || !e.BOARD_MAIL_SECRET || !e.RESEND_API_KEY) return done('not set up', 503);
  const body = await req.text(); if (!signed(req.headers, body, e.BOARD_MAIL_SECRET)) return done('no', 401);
  const o = JSON.parse(body), id = o.data?.email_id; if (o.type !== 'email.received' || !/^[\w-]{8,64}$/.test(id || '')) return done('ok');
  const db = await connect(key), set = await read(db, 'settings', null); if (!set) return done('ok');
  const r = await fetch(`${e.TEST_RESEND || 'https://api.resend.com'}/emails/receiving/${id}`, { headers: { authorization: 'Bearer ' + e.RESEND_API_KEY }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) return done('later', 502);
  const m = await r.json(), from = (/<([^>]+)>\s*$/.exec(m.from || '') || [, m.from || ''])[1].trim().toLowerCase(), host = from.split('@').pop(), now = Date.now();
  const is = d => host === d || host.endsWith('.' + d), box = await read(db, 'mail', { items: [] }), auth = m.authentication || {};
  if (auth.dkim === 'fail' || auth.dmarc === 'fail') return done('ok');
  /* Gmail sends a code to the new address before it forwards anything. The owner reads it on the board */
  if (from === 'forwarding-noreply@google.com') { await write(db, 'mail', { ...box, note: `${m.subject || ''}\n${m.text || ''}`.slice(0, 3000) }); return done('ok'); }
  const feed = (set.mail || []).find(f => is(f.from)); if (!feed) return done('ok');
  const have = new Set(box.items.map(i => i.k)), fresh = sift(set, feed, fromHtml({ url: 'https://' + feed.from, ...feed }, m.html || '', re(set.want), now), now).filter(i => !have.has(i.k)).map(i => ({ ...i, n: now, l: now }));
  const since = now - (set.days || 45) * 864e5, status = await read(db, 'status', {});
  await write(db, 'mail', { at: now, items: [...fresh, ...box.items].filter(i => i.n > since).slice(0, 2400) });
  const known = new Set((await read(db, 'feeds', [])).map(i => i.g && i.t.toLowerCase() + i.g)); /* already told about it from a feed */
  const before = JSON.stringify(status._wait); await tell(db, set, status, fresh.filter(i => !known.has(i.t.toLowerCase() + i.g)), await read(db, 'keys', {}));
  if (JSON.stringify(status._wait) !== before) await write(db, 'status', status);
  return done('ok');
}
export default async req => { try { return await handle(req); } catch (x) { console.error('board mail:', x.message); return done('later', 500); } };
export const config = { path: '/api/board-mail', method: ['POST'] };
