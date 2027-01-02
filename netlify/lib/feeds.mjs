/* Reads the feeds of the private board (board.html). What the feeds are, and what is worth keeping, is in the board's settings in the
   database, never here: this repo is public. A feed is a web address that answers with JSON or with a page of links.
     { id, name, url, pages: [url, ...], every: hours, kind: 'json' | 'html' | 'xml' (a sitemap), list, full: true when it always holds everything,
       any: true to keep old dates too,
       json: path: 'where.the.list.is', map: { t, c, p, u, d, s }   'a.b' a field, '=text' fixed text, 'x/{a.b}' both
       html: link: 'part of the links to keep', c: fixed name, next: true when the line after the title is "name · place",
             head: 'part of the link to the name's own page, which comes before its items', tail: true when the address ends with the name,
             split: true when a title reads "name - title", date: 'text around (the date)', keepQuery: true when the address needs its ?part }
     top: keep only this many, the highest number in the address first
     cost: true when each page read counts against a monthly budget (settings.budget names the key that holds it), of: the groups it looks for,
     keepQuery: false to drop the ?part of addresses in json
   An item: k key, t title, c name, p place, u address, d date on the feed, n first seen, l last seen, f feed, x list, g group, s note,
   and what fit.mjs finds in the rest of a card, or in map.w (a few words) and map.x (a long text that isn't kept) */
import { createHash } from 'node:crypto'; import { gunzipSync } from 'node:zlib';

import { re, facts } from './fit.mjs';

export const keyOf = u => 'k' + BigInt('0x' + createHash('sha256').update(u).digest('hex').slice(0, 15)).toString(36);
const slug = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const names = s => s.split('-').filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', middot: '·', ndash: '–', mdash: '—', bull: '•' };
const plain = s => String(s).replace(/&(#x?[\da-f]+|\w+);/gi, (m, e) => { if (e[0] !== '#') return ENT[e.toLowerCase()] ?? m; const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }).replace(/\s+/g, ' ').trim();
const dig = (o, p) => String(p).split('.').reduce((x, k) => x == null ? x : Array.isArray(x) && !/^\d+$/.test(k) ? x.map(y => y?.[k]) : x[k], o);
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
  return l.map(x => ({ t: text(fill(feed.map.t, x)), c: text(fill(feed.map.c, x)), p: text(fill(feed.map.p, x)), s: text(fill(feed.map.s, x)), ...((feed.map.x || feed.map.w) && { more: text(fill(feed.map.x, x)), words: [text(fill(feed.map.w, x))] }), u: address(text(fill(feed.map.u, x)), feed.url, feed.keepQuery !== false), d: when(text(fill(feed.map.d, x)), now) }));
}
/* A page of links, or an email. Every site writes its cards differently, so the title is the piece of text that matches the address
   (/senior-pastry-cook-acme/), and what is left of the address is the name. Without words in the address: the first text that fits `want`. */
export function fromHtml(feed, html, want, now) {
  const link = re(feed.link), head = re(feed.head), heads = [], date = re(feed.date), all = new Map(), over = new Map(), marks = [];
  html = html.replace(/<(script|style|svg|head)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  for (const m of html.matchAll(/<a\b([^>]*)>/gi)) {
    const h = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[1]); if (!h) continue;
    const u = address(h[1] ?? h[2], feed.url, feed.keepQuery); if (u && head && head.test(u)) heads.push([m.index, names(slug(new URL(u).pathname.split('/').filter(Boolean).pop()))]); else if (u && (!link || link.test(u))) marks.push([m.index, u, m[1]]);
  }
  marks.forEach(([at, u, attrs], i) => {
    const piece = html.slice(at, Math.min(marks[i + 1]?.[0] ?? Infinity, at + 6000)), label = /\baria-label\s*=\s*"([^"]*)"/i.exec(attrs);
    const words = [...(label ? [plain(label[1]).replace(/^learn more about\s+/i, '')] : []), ...piece.split(/<[^>]*>/).map(plain).filter(w => w.length > 1 && w.length < 200)];
    all.set(u, [...(all.get(u) || []), ...words]); if (!over.has(u)) over.set(u, heads.filter(h => h[0] < at).pop()?.[1] || '');
  });
  const places = (feed.places || []).filter(Boolean);
  return [...all].map(([u, words]) => {
    const parts = new URL(u).pathname.split('/').filter(x => /[a-z]{2,}-[a-z]/i.test(x)), sl = slug(decodeURIComponent(parts.pop() || '')).replace(/^([a-z]+-)?\d{2,}-/, '').replace(/-[a-z]*\d[a-z\d]{4,}$/, '');
    let t = sl && words.filter(w => { const s = slug(w); return s.length > 3 && (sl === s || sl.startsWith(s + '-')); }).sort((a, b) => b.length - a.length)[0], c = '', p = '';
    if (t) c = company(sl.slice(slug(t).length).replace(/^-(at-)?/, ''), words, t, feed.tail, places); else { t = words.find(w => !want || want.test(w)) || ''; if (!t && sl) t = names(sl); }
    const i = words.indexOf(t), after = i < 0 ? '' : words.slice(i + 1).find(w => w !== t) || '';
    if (!c) c = over.get(u);
    if (feed.next && after) [c, p] = after.split(/\s+[·•|]\s+/); else if (!c && !sl) c = after;
    const d = date && date.exec(words.join(' | '));
    return { t, c: feed.c || c || '', p: p || '', s: feed.s || '', u, d: d ? when(d[1], now) : 0, words };
  });
}

/* "acme-bakery-pune" or, with tail, "pune-acme-bakery": the name as it is written on the page, or what is left without the place */
function company(rest, words, t, tail, places) {
  if (!rest) return ''; const town = w => places.some(r => r.test(w)), fits = s => s.length > 1 && (rest === s || (tail ? rest.endsWith('-' + s) : rest.startsWith(s + '-')));
  const w = words.filter(x => x !== t && fits(slug(x)) && (slug(x) === rest || !town(x))).sort((a, b) => b.length - a.length)[0]; if (w) return w;
  for (const x of words) { const s = slug(x); if (s && town(x)) rest = tail ? rest.replace(new RegExp('^' + s + '-'), '') : rest.replace(new RegExp('-' + s + '$'), ''); }
  return names(rest);
}
/* A sitemap has addresses and dates only, so the words come from the address */
export function fromXml(feed, xml, now) {
  const link = re(feed.link);
  return [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].flatMap(([, x]) => {
    const u = address((/<loc>\s*(?:<!\[CDATA\[)?([^<\]]+)/.exec(x) || [])[1], feed.url); if (!u || link && !link.test(u)) return [];
    return [{ t: names(slug(u.split('/').pop()).replace(/-\d+$/, '')), c: feed.c || '', p: '', s: '', u, d: when((/<lastmod>([^<]+)/.exec(x) || [])[1], now) }];
  });
}

/* keeps what the settings ask for, and says which list each item belongs to */
export function sift(set, feed, got, now) {
  const want = re(set.want), not = re(set.not), hide = re(set.hide), only = re(feed.only), near = re(set.near), places = (set.places || []).map(x => [x.n, re(x.m)]), groups = (set.groups || []).map(g => [g.n, re(`\\b(${g.m || g.n})\\b`)]);
  const out = [], first = groups.map(([n, r]) => [n, r && re('^' + r.source)]);
  for (const { words, more, ...i } of got) {
    if (feed.split && / - /.test(i.t)) { const [a, ...b] = i.t.split(' - '); if (!want || !want.test(a) && want.test(b.join(' - '))) { i.c = a; i.t = b.join(' - '); } }
    i.t = plain(i.t).replace(/_+/g, ' ').slice(0, 160); i.c = plain(i.c).slice(0, 80); i.s = plain(i.s).slice(0, 80);
    if (!i.p && words) i.p = words.find(w => w !== i.t && w !== i.c && w.length < 60 && places.some(([, r]) => r && r.test(w))) || '';
    i.p = plain(i.p || feed.p || '').slice(0, 120);
    if (!i.t || !i.u || want && !want.test(i.t) || not && not.test(i.t) || hide && hide.test(i.c) || only && !only.test(i.p)) continue;
    if (!feed.full && !feed.any && i.d && i.d < now - (set.days || 45) * 864e5) continue;
    if (set.fit) Object.assign(i, facts(set, i, words, more && plain(more)));
    const g = (i.c ? groups : first).find(([, r]) => r && r.test(i.c || i.t));
    if (g && near && i.p && !near.test(i.p)) continue;
    out.push({ k: keyOf(i.u), ...i, f: feed.id, x: g ? set.groupList : feed.list, ...(g && { g: g[0] }) });
  }
  const num = i => +(/(\d+)\D*$/.exec(new URL(i.u).pathname) || [])[1] || 0;
  return feed.top ? out.sort((a, b) => num(b) - num(a)).slice(0, feed.top) : out;
}

const base = s => slug(s).replace(/-(pvt|private|ltd|limited|inc|llc|llp|gmbh|technologies|india|com)\b/g, '');
/* the same thing often comes from several feeds: one stays, and a feed of the name's own (full or fixed name) gives the address. e keeps what the others call the place */
export function join(items, set = {}) {
  const places = (set.places || []).map(x => re(x.m)), where = p => places.findIndex(r => r && p && r.test(p)), seen = new Map(), out = [];
  for (const i of items) {
    const sig = i.c ? base(i.c) + '|' + slug(i.t) : '', w = where(i.p), twin = sig && (seen.get(sig) || []).find(o => o.f !== i.f && ((o.also || {})[i.f] || i.k) === i.k && (where(o.p) === w || w < 0 || where(o.p) < 0));
    if (twin) { twin.also = { ...twin.also, [i.f]: i.k }; if (!twin.p) twin.p = i.p; else if (i.p && i.p !== twin.p && !(twin.e || []).includes(i.p)) twin.e = [...(twin.e || []), i.p].slice(0, 6); for (const k of ['y', 'a', 'q']) if (i[k] && !twin[k]) twin[k] = i[k]; if (!/\d/.test(twin.s || '') && /\d/.test(i.s || '')) twin.s = i.s; if (i.own && !twin.own) { twin.u = i.u; twin.own = 1; } continue; }
    if (sig) seen.set(sig, [...(seen.get(sig) || []), i]); out.push(i);
  }
  return out;
}

const WAIT = 8000, BIG = 8e6, PER_RUN = 40;
async function load(feed, keys) {
  let missing = ''; const put = u => u.replace(/\{(\w+)\}/g, (_, k) => { if (!keys[k]) missing = k; return encodeURIComponent(keys[k] || ''); });
  const urls = (feed.pages || [feed.url]).map(put); if (missing) return { needs: missing };
  const get = async u => {
    if (!/^https:\/\//.test(u) && !process.env.TEST_FEEDS) throw new Error('not an https address');
    const r = await fetch(u, { signal: AbortSignal.timeout(feed.cost ? 20000 : WAIT), headers: { 'user-agent': 'Mozilla/5.0 (compatible; personal feed reader)', accept: feed.kind !== 'json' ? 'text/html,application/xml' : 'application/json' } });
    if (!r.ok) throw Object.assign(new Error('answered ' + r.status), { again: r.status === 429 || r.status > 499 });
    let b = Buffer.from(await r.arrayBuffer()); if (b[0] === 31 && b[1] === 139) b = gunzipSync(b, { maxOutputLength: 4 * BIG }); if (b.length > (feed.kind === 'xml' ? 4 : 1) * BIG) throw new Error('too big'); return b.toString();
  };
  /* pages of one site are read one after the other, with a second try when it says that's too fast */
  const wait = ms => new Promise(k => setTimeout(k, ms)), end = Date.now() + 10000, done = [];
  if (feed.cost) done.push(...await Promise.allSettled(urls.map(get)));
  else for (const u of urls) {
    if (done.length) await wait(300);
    if (Date.now() > end) { done.push({ status: 'rejected', reason: new Error('too slow') }); continue; }
    const go = () => get(u).then(value => ({ status: 'fulfilled', value }), reason => ({ status: 'rejected', reason }));
    let x = await go(); if (x.reason?.again && Date.now() < end) { await wait(1500); x = await go(); } done.push(x);
  }
  const all = done.filter(x => x.status === 'fulfilled').map(x => x.value), lost = done.length - all.length;
  if (!all.length) throw done[0].reason; return { all, lost };
}
/* which feeds to read now. Those that cost something share a budget for the month; the most frequent and the longest waiting go first */
function due(set, keys, st, now, force) {
  const month = new Date(now).toISOString().slice(0, 7), used = st._used?.m === month ? st._used.n : 0; let room = Math.min(PER_RUN, (+keys[set.budget] || 100) - used), spent = 0;
  const ready = (set.feeds || []).filter(f => { const s = st[f.id] || {}; return force && !f.cost || !(s.at > now - (s.err ? 1 : f.every || 1) * 36e5 + 6e5); });
  const paid = ready.filter(f => f.cost).sort((a, b) => (a.every || 1) - (b.every || 1) || (st[a.id]?.at || 0) - (st[b.id]?.at || 0)).filter(f => { const n = (f.pages || [1]).length; if (n > room) return false; room -= n; return true; });
  return { now: [...ready.filter(f => !f.cost), ...paid], count: n => { spent += n; st._used = { m: month, n: used + spent }; } };
}
/* reads every feed that is due. One that fails keeps what it had and says so */
export async function readAll(set, keys, old, status, now = Date.now(), force = false) {
  const want = re(set.want), feeds = set.feeds || [], st = { ...status }, run = due(set, keys, st, now, force), have = new Map(old.map(i => [i.k, i])), fresh = [];
  await Promise.all(run.now.map(async f => {
    const s = st[f.id] || {};
    try {
      const r = await load(f, keys);
      if (r.needs) { st[f.id] = { needs: r.needs }; return; }
      if (f.cost) run.count(r.all.length);
      const got = r.all.flatMap(t => f.kind === 'xml' ? fromXml(f, t, now) : f.kind === 'html' ? fromHtml({ ...f, places: (set.places || []).map(x => re(x.m)) }, t, want, now) : fromJson(f, JSON.parse(t), now)), kept = sift(set, f, got, now), here = new Set();
      for (const i of kept) {
        here.add(i.k); const o = have.get(i.k);
        if (o) Object.assign(o, i, { n: o.n, l: now, d: i.d || o.d, c: i.c || o.c }); else { const x = { ...i, n: now, l: now, ...((f.full || f.c || f.own) && { own: 1 }) }; have.set(i.k, x); fresh.push(x); }
      }
      /* gone from a feed that always holds everything: it's closed. An empty answer is more likely a fault */
      if (f.full && got.length && !r.lost) for (const [k, o] of have) if (o.f === f.id && !here.has(k)) have.delete(k);
      st[f.id] = { at: now, ok: now, all: got.length, n: kept.length, ...(r.lost && { lost: r.lost }) };
    } catch (e) { st[f.id] = { ...s, at: now, err: String(e.name === 'TimeoutError' ? 'no answer' : e.message).slice(0, 80) }; }
  }));
  const ids = new Map(feeds.map(f => [f.id, f])), since = now - (set.days || 45) * 864e5;
  const items = join([...have.values()].filter(i => ids.has(i.f) && ((!ids.get(i.f).full && !ids.get(i.f).any && i.d) || i.l) > since).sort((a, b) => a.n - b.n), set).sort((a, b) => b.n - a.n).slice(0, 5000);
  const left = new Set(items.map(i => i.k));
  return { items, status: Object.fromEntries(Object.entries(st).filter(([k]) => ids.has(k) || k === '_used')), fresh: fresh.filter(i => left.has(i.k)) };
}
