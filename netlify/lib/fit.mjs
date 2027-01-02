/* How well an item on the private board fits its owner. What is looked for, and what the owner typed in, come from the board's settings.
     settings.rank: [{ on: 't' | 'c' | 'p' | 's', m: pattern, w: points }]. Everything that matches is added up
     settings.fit: {
       years: { core: key, all: key   months ("2020-01") the owner started, so the numbers grow by themselves
                card: [patterns], deep: [patterns]   with (?<lo>) and maybe (?<hi>): in the few words of a card, and in a long text
                levels: [{ m, lo, hi }]   what a title means when nothing is said, first match },
       least: { key, unit, home: country name, part: key for a percentage elsewhere, l: what to say when it's less, fx: { code: per dollar },
                countries: [{ n, m: pattern, cur, ppp }] },
       flags: [{ k, m, l: what to say, w, unless: key that switches it off when it says Yes }] }
   Kept on an item: y [from, to] in years, a the words with an amount, q flags found in a text that isn't kept */
export const re = s => { try { return s ? new RegExp(s, 'i') : null; } catch { return null; } };
const YEAR = 365.25 * 864e5;
const typed = (set, keys, k) => String((keys || {})[k] || (set.ask || []).find(x => x.k === k)?.d || '');

/* the highest number asked for. Above 20 it's the age of something, not a demand */
export function span(text, rules) {
  let best = null;
  for (const r of rules) for (const m of text.matchAll(new RegExp(r.source, 'gi'))) { const lo = +m.groups?.lo, hi = +(m.groups?.hi || 0); if (lo <= 20 && hi <= 40 && (!best || lo > best[0])) best = [lo, hi > lo ? hi : 0]; }
  return best;
}
const CUR = { '₹': 'INR', rs: 'INR', 'rs.': 'INR', '£': 'GBP', '€': 'EUR', $: 'USD', us$: 'USD', s$: 'SGD', ca$: 'CAD', c$: 'CAD', a$: 'AUD' }, CODE = 'INR|GBP|EUR|USD|SGD|AED|CHF|CAD|AUD|SEK|PLN|DKK|NOK|CZK|HUF|RON|NZD|HKD|JPY|QAR|SAR|MYR|ILS';
const SIGN = `(?:₹|Rs\\.?|£|€|(?:US|S|CA|C|A)?\\$|${CODE})`, NUM = '(\\d[\\d,]*(?:\\.\\d+)?)\\s*(k|l(?:a(?:c|kh)s?|pa)?|cr|crores?)?(?![\\w.])';
const AMOUNT = new RegExp(`(up to\\s*)?(${SIGN})?\\s*${NUM}(?:\\s*(?:-|–|—|to)\\s*${SIGN}?\\s*${NUM})?(?:\\s*(${CODE})\\b)?`, 'gi'), TIMES = { k: 1e3, l: 1e5, c: 1e7 };
/* "30-45 lakh", "GBP 120,000–168,000 per year", "up to ₹45L": what it is for a year, or null */
export function amount(s) {
  for (const m of String(s || '').matchAll(AMOUNT)) {
    const u2 = m[6]?.[0].toLowerCase(), u1 = m[4]?.[0].toLowerCase() || u2, india = /^[lc]/.test(u1 || ''), sign = (m[2] || m[7] || '').toLowerCase(), cur = CUR[sign] || sign.toUpperCase() || (india ? 'INR' : ''); if (!cur) continue;
    const n = (v, u) => +v.replace(/,/g, '') * (TIMES[u] || 1), by = /^[^|]{0,12}\b(per|a|\/)?\s*(month|mo|pm)\b/i.test(s.slice(m.index + m[0].length)) ? 12 : 1;
    const a = n(m[3], u1) * by, b = m[5] ? n(m[5], u2 || u1) * by : a; if (b < (cur === 'INR' ? 1e5 : 8e3) || b < a) continue;
    return { lo: m[1] ? 0 : a, hi: b, cur };
  }
  return null;
}
const money = (n, cur) => cur === 'INR' ? `₹${+(n / 1e5).toFixed(1)} lakh` : `${{ GBP: '£', EUR: '€', USD: '$' }[cur] || cur + ' '}${Math.round(n / 1e3).toLocaleString('en-GB')}k`;

/* what a feed's texts say: a card's words, or a long text that isn't kept */
export function facts(set, i, words, deep) {
  const f = set.fit; if (!f) return {};
  const list = l => (l || []).map(re).filter(Boolean), card = (words || []).filter(w => w !== i.t && w.length < 200), long = String(deep || '').replace(/<[^>]*>/g, ' ').slice(0, 30000), all = [i.t, ...card, long].join(' | ');
  const y = span(card.join(' | '), list(f.years?.card)) || span(long, list(f.years?.deep)), a = amount(i.s) ? '' : card.find(w => w.length < 90 && amount(w)) || '', q = (f.flags || []).filter(x => re(x.m)?.test(all)).map(x => x.k);
  const where = !i.p && card.find(w => w.length < 60 && (f.least?.countries || []).some(c => re(c.m)?.test(w)));
  return { ...(y && { y }), ...(a && { a: a.slice(0, 60) }), ...(q.length && { q }), ...(where && { p: where }) };
}
/* points for an item, and what to say about it: [[words, 1 good | 0 | -1 not good]] */
export function fit(set, keys = {}, now = Date.now()) {
  const rules = (set.rank || []).map(x => [x.on, re(x.m), +x.w || 0]).filter(x => x[1]), f = set.fit || {}, Y = f.years || {}, L = f.least;
  const since = k => { const t = Date.parse(typed(set, keys, k) + '-01'); return t ? (now - t) / YEAR : 0; }, core = since(Y.core), total = Math.max(core, since(Y.all));
  const card = (Y.card || []).map(re).filter(Boolean), levels = (Y.levels || []).map(l => [re(l.m), l]), flags = (f.flags || []).filter(x => !(x.unless && /^yes$/i.test(typed(set, keys, x.unless)))).map(x => [re(x.m), x]);
  const places = (L?.countries || []).map(c => [re(c.m), c]), home = L && L.countries.find(c => c.n === L.home), least = L ? (+typed(set, keys, L.key) || 0) * (L.unit || 1) : 0, part = L ? (+typed(set, keys, L.part) || 100) / 100 : 1;
  /* positive when there is room, negative when it asks for more, or is meant for someone newer */
  const match = (lo, hi) => { const top = hi || lo + 6; return lo > total + 2 ? -35 : lo > total + .25 ? -15 : lo > core + .25 ? 4 : top >= core - .25 ? 15 : top >= core - 2 ? -12 : -30; };
  return i => {
    let r = rules.reduce((n, [on, x, w]) => n + (x.test(i[on] || '') ? w : 0), 0); const say = [];
    if (core) {
      const y = i.y || span(i.t, card);
      if (y) { const n = match(...y); r += n; say.push([y[1] ? `${y[0]} to ${y[1]} years` : `${y[0]}+ years`, n > 0 ? 1 : -1]); }
      else { const l = levels.find(([x]) => x?.test(i.t)); if (l) r += Math.round(match(l[1].lo, l[1].hi) / 2); }
    }
    const a = least && home && (amount(i.s) || amount(i.a));
    if (a) {
      /* somewhere else, the same life costs something else, so the least is worth as much there as at home. Paid from abroad but at home: the plain exchange rate */
      const at = places.find(([x]) => x?.test(i.p || ''))?.[1] || (a.cur === home.cur || /^remote/i.test(i.p || '') ? home : places.find(x => x[1].cur === a.cur)?.[1]) || home, away = at !== home, need = away ? least / home.ppp * at.ppp * part : least, fx = { USD: 1, ...L.fx }, rate = a.cur === at.cur ? 1 : fx[a.cur] && fx[at.cur] ? fx[at.cur] / fx[a.cur] : 0;
      if (rate) { const low = a.hi * rate < need; r += low ? -30 : a.lo * rate >= need ? 14 : 8; say.push(low ? [`${L.l} (${money(need, at.cur)})`, -1] : [i.a || i.s, 1]); }
    }
    for (const [x, g] of flags) if ((i.q || []).includes(g.k) || x?.test(i.t)) { r += +g.w || 0; say.push([g.l, -1]); }
    return { r, say };
  };
}
