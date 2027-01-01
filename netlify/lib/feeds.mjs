/* Reads the feeds of the private board (board.html). What the feeds are, and what is worth keeping, is in the board's settings in the
   database, never here: this repo is public. A feed is a web address that answers with JSON or with a page of links.
     { id, name, url, pages: [url, ...], every: hours, kind: 'json' | 'html', list, full: true when it always holds everything,
       any: true to keep old dates too,
       json: path: 'where.the.list.is', map: { t, c, p, u, d, s }   'a.b' a field, '=text' fixed text, 'x/{a.b}' both
       html: link: 'part of the links to keep', c: fixed name, next: true when the line after the title is "name · place",
             date: 'text around (the date)', keepQuery: true when the address needs its ?part }
   An item: k key, t title, c name, p place, u address, d date on the feed, n first seen, l last seen, f feed, x list, g group, s note */
import { createHash } from 'node:crypto';

export const re = s => { try { return s ? new RegExp(s, 'i') : null; } catch { return null; } };
export const keyOf = u => 'k' + BigInt('0x' + createHash('sha256').update(u).digest('hex').slice(0, 15)).toString(36);
const slug = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const names = s => s.split('-').filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', middot: '·', ndash: '–', mdash: '—', bull: '•' };
const plain = s => String(s).replace(/&(#x?[\da-f]+|\w+);/gi, (m, e) => { if (e[0] !== '#') return ENT[e.toLowerCase()] ?? m; const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }).replace(/\s+/g, ' ').trim();
const dig = (o, p) => String(p).split('.').reduce((x, k) => x == null ? x : x[k], o);
const text = v => Array.isArray(v) ? v.map(text).filter(Boolean).join('; ') : v == null || typeof v === 'object' ? '' : String(v);
const fill = (spec, o) => !spec ? '' : spec[0] === '=' ? spec.slice(1) : spec.includes('{') ? spec.replace(/\{([\w.]+)\}/g, (_, p) => text(dig(o, p))) : dig(o, spec);

/* 1798632787, 1798632787000, an ISO date, "December 26, 2026" or "30 Dec" (then the latest one that has passed) */
export function when(v, now = Date.now()) {
  if (v == null || v === '') return 0;
  if (/^\d{9,13}$/.test(v)) return +v < 1e11 ? +v * 1000 : +v;
  const m = /^(\d{1,2}) ([a-z]{3})[a-z]*$/i.exec(String(v).trim());
  let t = Date.parse(m ? `${m[1]} ${m[2]} ${new Date(now).getUTCFullYear()} UTC` : v);
  if (m && t > now + 864e5) t = Date.parse(`${m[1]} ${m[2]} ${new Date(now).getUTCFullYear() - 1} UTC`);
  return t > 0 ? t : 0;
}
export function address(u, base, keepQuery) {
  try { const x = new URL(plain(u), base); if (!/^https?:$/.test(x.protocol)) return ''; x.hash = ''; if (!keepQuery) x.search = ''; return x.href.length < 1500 ? x.href : ''; } catch { return ''; }
}

export function fromJson(feed, o, now) {
  const l = feed.path ? dig(o, feed.path) : o; if (!Array.isArray(l)) throw new Error('no list in the answer');
  return l.map(x => ({ t: text(fill(feed.map.t, x)), c: text(fill(feed.map.c, x)), p: text(fill(feed.map.p, x)), s: text(fill(feed.map.s, x)), u: address(text(fill(feed.map.u, x)), feed.url, true), d: when(text(fill(feed.map.d, x)), now) }));
}
/* A page of links, or an email. Every site writes its cards differently, so the title is the piece of text that matches the address
   (/senior-pastry-cook-acme/), and what is left of the address is the name. Without words in the address: the first text that fits `want`. */
export function fromHtml(feed, html, want, now) {
  const link = re(feed.link), date = re(feed.date), all = new Map(), marks = [];
  html = html.replace(/<(script|style|svg|head)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  for (const m of html.matchAll(/<a\b([^>]*)>/gi)) {
    const h = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[1]); if (!h) continue;
    const u = address(h[1] ?? h[2], feed.url, feed.keepQuery); if (u && (!link || link.test(u))) marks.push([m.index, u, m[1]]);
  }
  marks.forEach(([at, u, attrs], i) => {
    const piece = html.slice(at, Math.min(marks[i + 1]?.[0] ?? Infinity, at + 6000)), label = /\baria-label\s*=\s*"([^"]*)"/i.exec(attrs);
    const words = [...(label ? [plain(label[1]).replace(/^learn more about\s+/i, '')] : []), ...piece.split(/<[^>]*>/).map(plain).filter(w => w.length > 1 && w.length < 200)];
    all.set(u, [...(all.get(u) || []), ...words]);
  });
  return [...all].map(([u, words]) => {
    const parts = new URL(u).pathname.split('/').filter(x => /[a-z]{2,}-[a-z]/i.test(x)), sl = slug(decodeURIComponent(parts.pop() || '')).replace(/^\d+-/, '').replace(/-[a-z]*\d[a-z\d]{4,}$/, '');
    let t = sl && words.filter(w => { const s = slug(w); return s.length > 3 && (sl === s || sl.startsWith(s + '-')); }).sort((a, b) => b.length - a.length)[0], c = '', p = '';
    if (t) c = names(sl.slice(slug(t).length)); else { t = words.find(w => !want || want.test(w)) || ''; if (!t && sl) t = names(sl); }
    const i = words.indexOf(t), after = i < 0 ? '' : words.slice(i + 1).find(w => w !== t) || '';
    /* the same name as it is written on the page, when it is there */
    if (c) c = words.find(w => slug(w) === slug(c)) || c;
    if (feed.next && after) [c, p] = after.split(/\s+[·•|]\s+/); else if (!c && !sl) c = after;
    const d = date && date.exec(words.join(' | '));
    return { t, c: feed.c || c || '', p: p || '', s: feed.s || '', u, d: d ? when(d[1], now) : 0, words };
  });
}

/* keeps what the settings ask for, and says which list each item belongs to */
export function sift(set, feed, got, now) {
  const want = re(set.want), not = re(set.not), hide = re(set.hide), only = re(feed.only), near = re(set.near), places = (set.places || []).map(x => [x.n, re(x.m)]), groups = (set.groups || []).map(g => [g.n, re(`\\b(${g.m || g.n})\\b`)]);
  const out = [];
  for (const { words, ...i } of got) {
    i.t = plain(i.t).slice(0, 160); i.c = plain(i.c).slice(0, 80); i.s = plain(i.s).slice(0, 80);
    if (!i.p && words) i.p = words.find(w => w !== i.t && w !== i.c && w.length < 60 && places.some(([, r]) => r && r.test(w))) || '';
    i.p = plain(i.p || feed.p || '').slice(0, 120);
    if (!i.t || !i.u || want && !want.test(i.t) || not && not.test(i.t) || hide && hide.test(i.c) || only && !only.test(i.p)) continue;
    if (!feed.full && !feed.any && i.d && i.d < now - (set.days || 45) * 864e5) continue;
    const g = groups.find(([, r]) => r && r.test(i.c));
    if (g && near && i.p && !near.test(i.p)) continue;
    out.push({ k: keyOf(i.u), ...i, f: feed.id, x: g ? set.groupList : feed.list, ...(g && { g: g[0] }) });
  }
  return out;
}

const base = s => slug(s).replace(/-(pvt|private|ltd|limited|inc|llc|llp|gmbh|technologies|india|com)\b/g, '');
/* the same thing often comes from several feeds: one stays, and a feed of the name's own (full or fixed name) gives the address */
export function join(items, set = {}) {
  const places = (set.places || []).map(x => re(x.m)), where = p => places.findIndex(r => r && p && r.test(p)), seen = new Map(), out = [];
  for (const i of items) {
    const sig = i.c ? base(i.c) + '|' + slug(i.t) : '', w = where(i.p), twin = sig && (seen.get(sig) || []).find(o => o.f !== i.f && ((o.also || {})[i.f] || i.k) === i.k && (where(o.p) === w || w < 0 || where(o.p) < 0));
    if (twin) { twin.also = { ...twin.also, [i.f]: i.k }; if (!twin.p) twin.p = i.p; if (i.own && !twin.own) { twin.u = i.u; twin.own = 1; } continue; }
    if (sig) seen.set(sig, [...(seen.get(sig) || []), i]); out.push(i);
  }
  return out;
}

const WAIT = 12000, BIG = 8e6;
async function load(feed, keys) {
  let missing = ''; const put = u => u.replace(/\{(\w+)\}/g, (_, k) => { if (!keys[k]) missing = k; return encodeURIComponent(keys[k] || ''); });
  const urls = (feed.pages || [feed.url]).map(put); if (missing) return { needs: missing };
  const all = await Promise.all(urls.map(async u => {
    if (!/^https:\/\//.test(u) && !process.env.TEST_FEEDS) throw new Error('not an https address');
    const r = await fetch(u, { signal: AbortSignal.timeout(WAIT), headers: { 'user-agent': 'Mozilla/5.0 (compatible; personal feed reader)', accept: feed.kind === 'html' ? 'text/html' : 'application/json' } });
    if (!r.ok) throw new Error('answered ' + r.status);
    const t = await r.text(); if (t.length > BIG) throw new Error('too big'); return t;
  }));
  return { all };
}
/* reads every feed that is due. One that fails keeps what it had and says so */
export async function readAll(set, keys, old, status, now = Date.now(), force = false) {
  const want = re(set.want), feeds = set.feeds || [], st = { ...status }, have = new Map(old.map(i => [i.k, i])), fresh = [];
  await Promise.all(feeds.map(async f => {
    const s = st[f.id] || {};
    if (!force && s.at > now - (f.every || 1) * 36e5 + 6e5) return;
    try {
      const r = await load(f, keys);
      if (r.needs) { st[f.id] = { needs: r.needs }; return; }
      const got = r.all.flatMap(t => f.kind === 'html' ? fromHtml(f, t, want, now) : fromJson(f, JSON.parse(t), now)), kept = sift(set, f, got, now), here = new Set();
      for (const i of kept) {
        here.add(i.k); const o = have.get(i.k);
        if (o) Object.assign(o, i, { n: o.n, l: now, d: i.d || o.d, c: i.c || o.c }); else { const x = { ...i, n: now, l: now, ...((f.full || f.c || f.own) && { own: 1 }) }; have.set(i.k, x); fresh.push(x); }
      }
      /* gone from a feed that always holds everything: it's closed. An empty answer is more likely a fault */
      if (f.full && got.length) for (const [k, o] of have) if (o.f === f.id && !here.has(k)) have.delete(k);
      st[f.id] = { at: now, ok: now, all: got.length, n: kept.length };
    } catch (e) { st[f.id] = { ...s, at: now, err: String(e.name === 'TimeoutError' ? 'no answer' : e.message).slice(0, 80) }; }
  }));
  const ids = new Map(feeds.map(f => [f.id, f])), since = now - (set.days || 45) * 864e5;
  const items = join([...have.values()].filter(i => ids.has(i.f) && ((!ids.get(i.f).full && !ids.get(i.f).any && i.d) || i.l) > since).sort((a, b) => a.n - b.n), set).sort((a, b) => b.n - a.n).slice(0, 2400);
  const left = new Set(items.map(i => i.k));
  return { items, status: Object.fromEntries(Object.entries(st).filter(([k]) => ids.has(k))), fresh: fresh.filter(i => left.has(i.k)) };
}
