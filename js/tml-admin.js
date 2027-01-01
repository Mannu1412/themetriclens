/* The Metric Lens: "Learners and answers", the admin page (/review.html).
   Loaded by tml-auth.js only for admins. Firestore access comes in through ctx, so this file has no imports.
   Source: first-pm-job-build/auth/tml-admin.js. gen.py copies it to js/tml-admin.js.
   Class names must never start with ad-: ad blockers hide .ad-card, .ad-tabs, .ad-grid and the like. */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const parse = s => { try { return JSON.parse(s || '{}') || {}; } catch (e) { return {}; } };
const num = v => (typeof v === 'number' && isFinite(v) ? v : 0);
const DAY = 864e5;
const CAT = (() => { try { return JSON.parse(document.getElementById('tml-cat').textContent) || {}; } catch (e) { return {}; } })();
const CIDS = Object.keys(CAT);
const COL = { fpj: '#c0245e', aip: '#3a5ba8', tsk: '#4a6572' };
const BASE = { fpj: '/first-pm-job-', aip: '/guide-ai-pm-', tsk: '/tech-skills-' };
const PATHS = { pm: 'PM or analyst', ops: "Operations or founder's office", mkt: 'Marketing or growth', sales: 'Sales or support', all: 'Everything' };
/* someone who started a course is "quiet" after this many days away. Nudges: the first at QUIET days, one more a week later, then no more */
const QUIET = 3, NUDGES = 2, GAP = 7;
const LABELS = ['Promising', 'Needs help', 'Interested in 1:1', 'Do not email'];
/* learners write some of these names themselves, so only our own count (not "constructor") */
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined;
const lessonUrl = (cid, n) => { const [m, l] = n.split('.'); return `${BASE[cid] || '/'}${m}/#${cid}${m}-${l}`; };
const lessonName = (cid, n) => `${n} ${(CAT[cid].titles || {})[n] || ''}`.trim();

/* ---------- dates ---------- */
const ms = v => !v ? 0 : typeof v.toMillis === 'function' ? v.toMillis() : (Date.parse(v) || 0);
const z2 = n => String(n).padStart(2, '0');
const key = t => { const d = new Date(t); return `${d.getFullYear()}-${z2(d.getMonth() + 1)}-${z2(d.getDate())}`; };
const midnight = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const back = n => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return d.getTime(); };
const fmt = (t, o = { day: 'numeric', month: 'short', year: 'numeric' }) => t ? new Date(t).toLocaleDateString('en-IN', o) : '';
const short = t => fmt(t, { day: 'numeric', month: 'short' });
const ago = t => { if (!t) return ''; const d = Math.round((midnight(Date.now()) - midnight(t)) / DAY); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 30 ? `${d} days ago` : fmt(t); };
const many = (n, one, more) => `${n} ${n === 1 ? one : more || one + 's'}`;
const mins = m => { m = Math.round(m); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };

/* ---------- one learner, from users/{uid} ---------- */
/* the technical skills course leaves out modules that the learner's path skips (same rule as tskNeed on the course page) */
export function needed(cid, p) {
  const ids = CAT[cid].ids;
  if (cid !== 'tsk') return ids;
  const o = parse(p['tml-tsk-port']), by = own({ pm: [6], ops: [6], mkt: [5, 6], sales: [5, 6] }, o.path) || [];
  const sk = [4, 5, 6].filter(m => o['skip' + m] === '1' || (o['skip' + m] !== '0' && by.includes(m)));
  return ids.filter(i => !sk.includes(+i.split('.')[0]) || /^(4\.[15]|[56]\.1)$/.test(i));
}
function learner(d) {
  const p = d.progress || {}, rec = parse(p['tml-courses']), st = d.stats || {}, days = st.days || {};
  const cs = CIDS.map(cid => {
    const done = parse(p[`tml-${cid}-done`]), need = needed(cid, p), n = need.filter(i => done[i]).length, r = rec[cid] || {}, last = p[`tml-${cid}-last`];
    const started = n > 0 || !!last || !!r.since, finished = n > 0 && n === need.length;
    let next = need.find(i => !done[i]);
    if (next && last && CAT[cid].ids.includes(last)) next = done[last] ? need.find(i => CAT[cid].ids.indexOf(i) > CAT[cid].ids.indexOf(last) && !done[i]) || next : last;
    return { cid, title: CAT[cid].title, done, need, n, total: need.length, started, finished, next: started && !finished ? next : '', since: ms(r.since), seen: ms(r.seen || r.since), end: ms(p[`tml-${cid}-date`]) };
  });
  const email = String(d.email || ''), cur = cs.filter(c => c.started && !c.finished), fin = cs.filter(c => c.finished);
  const last = Math.max(ms(d.updatedAt), ...cs.map(c => c.seen), 0);
  const status = !cur.length && !fin.length ? 'new' : !cur.length ? 'done' : last > back(QUIET) ? 'on' : 'quiet';
  const total = k => Object.values(days).reduce((t, x) => t + num(x && x[k]), 0);
  const dev = Object.entries(st.dev || {}).filter(x => num(x[1])).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  /* accounts from before the join date was saved, and not back since: the first day we know of */
  const known = [...Object.keys(days).map(k => ms(k + 'T00:00')), ...cs.map(c => c.since), ms(d.updatedAt)].filter(Boolean);
  const joined = ms(d.joined) || (known.length ? Math.min(...known) : 0);
  return { id: d.id, name: String(d.name || email.split('@')[0] || '(no name)'), email, joined, guess: !ms(d.joined) && !!joined, noMail: !!(d.mail && d.mail.nudge === false), last, cs, cur, fin, status, days, dev,
    at: st.at || {}, min: st.min || {}, miss: st.miss || {}, src: source(st.src), landed: st.src && st.src.p, lessons: cs.reduce((t, c) => t + c.n, 0),
    minutes: total('m'), nDays: Object.keys(days).length, path: own(PATHS, parse(p['tml-tsk-port']).path) || '' };
}
const STATUS = { on: 'Learning', quiet: 'Gone quiet', new: 'Not started', done: 'Finished' };
function source(s) {
  if (!s || !s.d) return '';
  const r = String(s.us || s.r || '').toLowerCase();
  const hit = [[/linkedin|lnkd/, 'LinkedIn'], [/instagram|^ig$/, 'Instagram'], [/whatsapp|^wa$/, 'WhatsApp'], [/substack/, 'Substack'], [/youtu/, 'YouTube'], [/google/, 'Google search'], [/bing|duckduckgo|yahoo/, 'Other search'], [/chatgpt|openai|perplexity|claude|gemini/, 'AI assistant'], [/^t\.co$|twitter|^x\.com/, 'X'], [/facebook|^fb/, 'Facebook'], [/topmate/, 'Topmate'], [/reddit/, 'Reddit'], [/telegram|^t\.me/, 'Telegram']].find(x => x[0].test(r));
  return hit ? hit[1] : r ? r.slice(0, 40) : 'Direct, or not known';
}

/* ---------- small helpers for the page ---------- */
let toastT;
function toast(t) {
  let e = $('.aip-toast'); if (!e) { e = document.createElement('div'); e.className = 'aip-toast'; e.setAttribute('role', 'status'); document.body.append(e); }
  const dlg = $('dialog[open]'); (dlg || document.body).append(e);
  e.textContent = t; requestAnimationFrame(() => e.classList.add('show')); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('show'), 4200);
}
async function copy(t, ok) {
  try { await navigator.clipboard.writeText(t); }
  catch (e) { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; ($('dialog[open]') || document.body).append(a); a.select(); document.execCommand('copy'); a.parentNode.removeChild(a); }
  toast(ok);
}
const bars = (rows, max, unit = '') => `<ul class="lr-bars">${rows.map(r => `<li><span class="t">${r.t}</span><span class="b"><i style="width:${max ? Math.max(r.n / max * 100, r.n ? 1.5 : 0) : 0}%"></i></span><span class="n">${r.v != null ? r.v : r.n + unit}</span></li>`).join('')}</ul>`;

export async function start(el, ctx) {
  let U = [], S = [], N = {}, Q = [], R = [], P = [], notesOn = true, moreOn = true, mail = null, saved = 0, done = null, loadedAt = 0;
  const TABS = [['overview', 'Overview'], ['learners', 'Learners'], ['answers', 'Project answers'], ['questions', 'Questions'], ['reviews', 'Reviews']], HASH = Object.fromEntries(TABS.slice(1).map(t => ['#' + t[0], t[0]]));
  const ui = { tab: HASH[location.hash] || 'overview', range: 30, metric: 'signups', course: '', lf: { q: '', st: 'all', c: 'all', so: 'last', ids: null, why: '' }, more: 40, af: { f: 'wait', k: 'all', q: '' }, qf: 'wait' };

  async function load() {
    const [u, s, n, x, mr, bk] = await Promise.all([ctx.users(), ctx.subs(), ctx.notes().catch(() => null), ctx.extra().catch(() => null), ctx.getPublic('mail').catch(() => null), ctx.getPublic('backup').catch(() => null)]);
    moreOn = !!x; Q = x ? x.questions : []; R = x ? x.reviews : []; P = x ? x.certs : []; mail = mr ? parse(mr) : null; saved = bk ? ms(parse(bk).at) : 0;
    U = u.filter(x => x.id !== ctx.me.uid).map(learner); /* the admin's own account isn't a learner */ S = s; notesOn = !!n;
    const began = c => U.filter(l => l.cs.find(k => k.cid === c).started).length;
    if (!ui.course) ui.course = CIDS.slice().sort((a, b) => began(b) - began(a))[0]; N = {}; (n || []).forEach(x => { N[x.id] = x; });
    if (!n) { const o = parse(localStorage.getItem('tml-adm-mailed')); Object.keys(o).forEach(id => { N[id] = { id, ...o[id] }; }); } loadedAt = Date.now();
    done = x ? x.reviewed : null;
  }
  el.innerHTML = '<p>Loading…</p>';
  try { await load(); } catch (x) { el.innerHTML = `<p>${esc(ctx.msg(x))}</p>`; return; }

  el.innerHTML = `<div class="lr-top"><div class="lr-tabs" role="tablist" aria-label="Sections">${TABS.map(t => `<button type="button" role="tab" id="lrt-${t[0]}" aria-controls="lr-${t[0]}" data-t="${t[0]}">${t[1]}${['answers', 'questions', 'reviews'].includes(t[0]) ? ` <b data-pend="${t[0]}" hidden></b>` : ''}</button>`).join('')}</div>
    <button type="button" class="lr-link" data-refresh></button></div>
    ${TABS.map(t => t[0]).map(t => `<section role="tabpanel" id="lr-${t}" aria-labelledby="lrt-${t}" hidden></section>`).join('')}<dialog class="lr-dlg" aria-label="Learner"></dialog>`;
  const box = t => $('#lr-' + t, el), dlg = $('dialog', el);
  const tab = (t, push = true) => {
    ui.tab = t;
    $$('.lr-tabs button', el).forEach(b => { const on = b.dataset.t === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    TABS.forEach(x => { box(x[0]).hidden = x[0] !== t; });
    const at = $('#lrt-' + t, el); if (at) at.parentNode.scrollLeft = at.offsetLeft - 40;
    if (push) history.replaceState(null, '', location.pathname + (t === 'overview' ? '' : '#' + t));
    ({ overview, learners, answers, questions, reviews })[t]();
  };
  $('.lr-tabs', el).addEventListener('click', e => { const b = e.target.closest('button'); if (b) tab(b.dataset.t); });
  $('.lr-tabs', el).addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const b = $$('.lr-tabs button', el), i = (b.indexOf(document.activeElement) + d + b.length) % b.length; tab(b[i].dataset.t); b[i].focus(); });
  const stamp = () => {
    $('[data-refresh]', el).textContent = `Updated ${new Date(loadedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}. Refresh`;
    Object.entries({ answers: waiting().length, questions: openQ().length, reviews: newR().length }).forEach(([k, w]) => { const b = $(`[data-pend="${k}"]`, el); b.hidden = !w; b.textContent = w; });
  };
  $('[data-refresh]', el).addEventListener('click', async e => {
    e.target.disabled = true;
    try { await load(); stamp(); tab(ui.tab); tidy().catch(() => {}); toast('Numbers are up to date.'); } catch (x) { toast(ctx.msg(x)); }
    e.target.disabled = false;
  });
  const waiting = () => S.filter(r => r.status !== 'reviewed' && r.status !== 'again').sort((a, b) => ms(a.submittedAt) - ms(b.submittedAt));
  const openQ = () => Q.filter(q => q.status !== 'answered').sort((a, b) => ms(a.askedAt) - ms(b.askedAt));
  const newR = () => R.filter(r => r.shown === undefined || (r.shown && r.ok && ms(r.at) > r.shown));
  /* the site's emails run on their own once they're set up (netlify/functions/mail.mjs notes each run in public/mail) */
  const autoMail = () => !!(mail && Date.now() - ms(mail.at) < 3 * DAY);
  /* a jump to the learners list with one filter set */
  const showLearners = f => { ui.lf = { q: '', st: 'all', c: 'all', so: 'last', ids: null, why: '', ...f }; ui.more = 40; tab('learners'); window.scrollTo(0, 0); };
  const trackedFrom = () => { const d = U.flatMap(l => Object.keys(l.days)).sort()[0]; return d ? ms(d + 'T00:00') : 0; };
  /* who is due a nudge: away for QUIET days (or signed up that long ago and never started), not marked "Do not email", didn't switch reminders off, not nudged NUDGES times or in the last GAP days */
  const nudgeList = () => U.filter(l => {
    const n = N[l.id] || {};
    return l.email && !l.noMail && n.label !== 'Do not email' && (l.status === 'quiet' || (l.status === 'new' && l.joined && l.joined < back(QUIET) && l.last <= back(QUIET))) && num(n.nudges) < NUDGES && !(n.mailed && ms(n.mailed) > back(GAP));
  }).sort((a, b) => b.last - a.last);
  const due = () => U.filter(l => N[l.id] && N[l.id].follow && N[l.id].follow <= key(Date.now()));

  /* ================= overview ================= */
  const METRIC = {
    signups: { t: 'New sign-ups', all: true, of: (l, a, b) => (l.joined >= a && l.joined < b ? 1 : 0) },
    active: { t: 'Active learners', of: (l, a, b) => (Object.keys(l.days).some(d => ms(d + 'T00:00') >= a && ms(d + 'T00:00') < b) ? 1 : 0) },
    lessons: { t: 'Lessons done', of: (l, a, b) => inDays(l, a, b, 'l') },
    minutes: { t: 'Time learning', of: (l, a, b) => inDays(l, a, b, 'm'), f: mins }
  };
  const inDays = (l, a, b, k) => Object.entries(l.days).reduce((t, [d, x]) => { const s = ms(d + 'T00:00'); return t + (s >= a && s < b ? num(x && x[k]) : 0); }, 0);
  const sum = (m, a, b) => U.reduce((t, l) => t + METRIC[m].of(l, a, b), 0);

  function todo() {
    const w = waiting(), late = w.filter(r => Date.now() - ms(r.submittedAt) > 3 * DAY).length, q = U.filter(l => l.status === 'quiet'), nd = nudgeList(), nw = U.filter(l => l.status === 'new' && l.joined && l.joined < back(QUIET)), d = due();
    const it = [];
    if (w.length) it.push(['answers', `<b>${many(w.length, 'project answer')}</b> waiting for feedback${late ? `, ${late} for more than 3 days` : ''}`, 'Reply', late]);
    if (openQ().length) it.push(['questions', `<b>${many(openQ().length, 'question')}</b> waiting for your answer`, 'Answer']);
    if (newR().length) it.push(['reviews', `<b>${many(newR().length, 'new review')}</b> to read`, 'Read']);
    if (d.length) it.push(['due', `<b>${many(d.length, 'follow-up')}</b> due`, 'See who']);
    if (nd.length && !autoMail()) it.push(['nudge', `<b>${many(nd.length, 'learner')}</b> due a nudge by email`, 'Nudge']);
    if (q.length) it.push(['quiet', `<b>${many(q.length, 'learner')}</b> started a course and went quiet for 3 days or more`, 'See who']);
    if (nw.length) it.push(['new', `<b>${many(nw.length, 'person', 'people')}</b> signed up more than 3 days ago and never opened a lesson`, 'See who']);
    /* netlify/functions/backup.mjs notes each good backup in public/backup */
    const old = saved && Date.now() - saved > 9 * DAY, bk = saved ? `<p class="${old ? 'lr-warn' : 'lr-mute'}">${old ? `The weekly backup has stopped. The last one is from ${esc(fmt(saved))}.` : `Learner data was last backed up on ${esc(fmt(saved))}.`}</p>` : '';
    return `<h2>What needs you</h2>${it.length ? `<ul class="lr-todo">${it.map(x => `<li class="${x[3] ? 'late' : ''}"><span>${x[1]}</span><button type="button" class="btn ghost sm" data-todo="${x[0]}">${x[2]}</button></li>`).join('')}</ul>` : '<p class="lr-mute">Nothing right now. No answers waiting and no one has gone quiet.</p>'}${bk}`;
  }
  function overview() {
    const b = box('overview'), from = trackedFrom();
    const first = Math.min(...U.map(l => l.joined || Infinity), from || Infinity), span = ui.range || Math.max(7, Math.ceil((Date.now() - (isFinite(first) ? first : Date.now())) / DAY) + 1);
    const a = back(span - 1), end = Date.now() + 1, pa = back(2 * span - 1);
    const kpi = m => {
      const M = METRIC[m], v = sum(m, a, end), can = ui.range && (M.all || (from && from <= pa)), pv = can ? sum(m, pa, a) : 0, f = M.f || String;
      const note = !M.all && !from ? 'Starts counting with the next visit' : can ? (v === pv ? 'Same as the time before' : `${v > pv ? '▲' : '▼'} ${f(Math.abs(v - pv))} ${v > pv ? 'more' : 'fewer'} than the ${span} days before`.replace('fewer than', m === 'minutes' ? 'less than' : 'fewer than')) : M.all ? 'Since the first sign-up' : from > a ? `Counted since ${short(from)}` : 'In this period';
      return `<button type="button" class="ln-stat" data-metric="${m}" aria-pressed="${ui.metric === m}"><span>${M.t}</span><b>${f(v)}</b><small>${note}</small></button>`;
    };
    b.innerHTML = `${todo()}
      <div class="lr-h"><h2>How it's going</h2><div class="lr-seg" role="group" aria-label="Period">${[[7, '7 days'], [30, '30 days'], [90, '90 days'], [0, 'All time']].map(r => `<button type="button" data-range="${r[0]}" aria-pressed="${ui.range === r[0]}">${r[1]}</button>`).join('')}</div></div>
      <div class="ln-stats">${Object.keys(METRIC).map(kpi).join('')}</div>
      <div class="lr-card" data-chart></div>
      <p class="lr-mute">${many(U.length, 'account')} in total. ${U.filter(l => l.cs.some(c => c.started)).length} started a course and ${U.filter(l => l.fin.length).length} finished one.</p>
      <div class="lr-h"><h2>Inside a course</h2><select data-course aria-label="Course">${CIDS.map(c => `<option value="${c}" ${c === ui.course ? 'selected' : ''}>${esc(CAT[c].title)}</option>`).join('')}</select></div>
      <div data-inside></div>
      <h2>Who they are</h2><div class="lr-grid" data-who></div>`;
    chart($('[data-chart]', b), a, span); inside($('[data-inside]', b)); who($('[data-who]', b));
  }
  function chart(b, a, span) {
    const M = METRIC[ui.metric], from = trackedFrom(), f = M.f || String, weekly = span > 45;
    if (!M.all && !from) { b.innerHTML = `<h3>${M.t}</h3><p class="lr-mute">There's nothing to show yet. This is counted from the first visit after the update, so older activity isn't in it.</p>`; return; }
    const pts = [];
    for (let i = 0; i < span; i += weekly ? 7 : 1) { const s = new Date(a); s.setDate(s.getDate() + i); const e = new Date(s); e.setDate(e.getDate() + (weekly ? 7 : 1)); pts.push({ s: s.getTime(), e: Math.min(e.getTime(), Date.now() + 1), v: sum(ui.metric, s.getTime(), e.getTime()) }); }
    const top = Math.max(...pts.map(p => p.v), 1), step = [1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 1200, 3000, 6000].find(s => top / s <= 4) || Math.ceil(top / 4), max = Math.ceil(top / step) * step;
    const lab = p => weekly ? `${short(p.s)} to ${short(p.e - 1)}` : fmt(p.s, { weekday: 'short', day: 'numeric', month: 'short' });
    const every = Math.ceil(pts.length / (innerWidth < 640 ? 4 : 8));
    b.innerHTML = `<h3>${M.t} ${weekly ? 'per week' : 'per day'}</h3><div class="ch" role="img" aria-label="${esc(M.t)}: ${esc(f(pts.reduce((t, p) => t + p.v, 0)))} in this period, the most in one ${weekly ? 'week' : 'day'} is ${esc(f(top))}. The numbers are in the table below.">
      <div class="ch-y">${Array.from({ length: Math.round(max / step) + 1 }, (_, i) => `<span style="bottom:${i * step / max * 100}%">${f(i * step)}</span>`).join('')}</div>
      <div class="ch-p">${Array.from({ length: Math.round(max / step) }, (_, i) => `<i class="g" style="bottom:${(i + 1) * step / max * 100}%"></i>`).join('')}${pts.map((p, i) => `<div class="c" data-tip="${esc(lab(p))}: ${esc(f(p.v))}"><i style="height:${p.v / max * 100}%"></i>${i % every ? '' : `<span>${short(p.s)}</span>`}</div>`).join('')}<div class="ch-t" hidden></div></div></div>
      <details class="lr-tab"><summary>Show as a table</summary><table><thead><tr><th>${weekly ? 'Week' : 'Day'}</th><th>${M.t}</th></tr></thead><tbody>${pts.slice().reverse().map(p => `<tr><td>${lab(p)}</td><td>${f(p.v)}</td></tr>`).join('')}</tbody></table></details>`;
    const tip = $('.ch-t', b), pl = $('.ch-p', b);
    const show = c => { if (!c) { tip.hidden = true; return; } tip.textContent = c.dataset.tip; tip.hidden = false; const w = pl.clientWidth, x = c.offsetLeft + c.offsetWidth / 2, t = tip.offsetWidth / 2; tip.style.left = Math.max(t, Math.min(w - t, x)) + 'px'; $$('.c', pl).forEach(x => x.classList.toggle('on', x === c)); };
    pl.addEventListener('pointermove', e => show(e.target.closest('.c'))); pl.addEventListener('pointerdown', e => show(e.target.closest('.c')));
    pl.addEventListener('pointerleave', () => { show(null); $$('.c.on', pl).forEach(x => x.classList.remove('on')); });
  }
  function inside(b) {
    const cid = ui.course, C = CAT[cid], on = U.map(l => ({ l, c: l.cs.find(c => c.cid === cid) })).filter(x => x.c.started);
    if (!on.length) { b.innerHTML = '<p class="lr-mute">No one has started this course yet.</p>'; return; }
    const at = f => on.filter(x => x.c.n / x.c.total >= f && x.c.n).length, pc = n => `${n} <small>${Math.round(n / on.length * 100)}%</small>`;
    const steps = [['Started', on.length], ['Did one lesson', at(0)], ['A quarter', at(.25)], ['Half', at(.5)], ['Three quarters', at(.75)], ['Finished', on.filter(x => x.c.finished).length]];
    const mods = [...new Set(C.ids.map(i => i.split('.')[0]))].map(m => ({ m, n: on.filter(x => C.ids.some(i => i.startsWith(m + '.') && x.c.done[i])).length }));
    const stop = {}; on.filter(x => x.c.next && x.l.status !== 'on').forEach(x => { (stop[x.c.next] = stop[x.c.next] || []).push(x.l.id); });
    const stops = Object.entries(stop).sort((a, z) => z[1].length - a[1].length || C.ids.indexOf(a[0]) - C.ids.indexOf(z[0])).slice(0, 5);
    const per = k => { const o = {}; U.forEach(l => Object.entries(l[k]).forEach(([i, v]) => { const n = i.slice(4); if (i.startsWith(cid + '_') && C.ids.includes(n) && num(v) > 0) (o[n] = o[n] || []).push(num(v)); })); return Object.entries(o).map(([n, v]) => ({ n, who: v.length, avg: v.reduce((t, x) => t + x, 0) / v.length })).sort((x, y) => y.avg - x.avg).slice(0, 5); };
    const link = n => `<a href="${lessonUrl(cid, n)}" target="_blank" rel="noopener">${esc(lessonName(cid, n))}</a>`;
    const hard = per('miss'), long = per('min').filter(x => x.avg >= 1);
    ui.stops = stop;
    b.innerHTML = `<div class="lr-grid two">
      <div class="lr-card"><h3>How far they get</h3>${bars(steps.map(s => ({ t: s[0], n: s[1], v: pc(s[1]) })), on.length)}</div>
      <div class="lr-card"><h3>Did at least one lesson, by module</h3>${bars(mods.map(m => ({ t: 'Module ' + m.m, n: m.n })), on.length)}</div>
      <div class="lr-card"><h3>Where people stop</h3><p class="lr-mute">The next lesson for people who have been away for 3 days or more.</p>${stops.length ? `<ul class="lr-rows">${stops.map(s => `<li><span>${link(s[0])}</span><button type="button" class="lr-link" data-stop="${s[0]}">${many(s[1].length, 'person', 'people')}</button></li>`).join('')}</ul>` : '<p>No one has stopped in this course.</p>'}</div>
      <div class="lr-card"><h3>${cid === 'tsk' ? 'Hardest and longest lessons' : 'Longest lessons'}</h3>${cid === 'tsk' ? `<p class="lr-mute">Wrong tries per person.</p>${hard.length ? `<ul class="lr-rows">${hard.map(h => `<li><span>${link(h.n)}</span><b>${h.avg.toFixed(1)} <small>${many(h.who, 'person', 'people')}</small></b></li>`).join('')}</ul>` : '<p>Nothing counted yet.</p>'}` : ''}<p class="lr-mute">Average time spent per person.</p>${long.length ? `<ul class="lr-rows">${long.map(h => `<li><span>${link(h.n)}</span><b>${mins(h.avg)} <small>${many(h.who, 'person', 'people')}</small></b></li>`).join('')}</ul>` : '<p>Nothing counted yet.</p>'}</div></div>`;
  }
  function who(b) {
    const count = f => { const o = {}; U.forEach(l => { const k = f(l); if (k) o[k] = (o[k] || 0) + 1; }); return Object.entries(o).sort((a, z) => z[1] - a[1]).slice(0, 8).map(x => ({ t: esc(x[0]), n: x[1] })); };
    const card = (h, rows, empty) => `<div class="lr-card"><h3>${h}</h3>${rows.length ? bars(rows, Math.max(...rows.map(r => r.n))) : `<p class="lr-mute">${empty}</p>`}</div>`;
    b.innerHTML = card('Where they first came from', count(l => l.src), 'Counted from each person\'s next visit.') + card('What they learn on most', count(l => l.dev[0] && l.dev[0][0].toUpperCase() + l.dev[0].slice(1)), 'Counted from each person\'s next visit.') + card('Path picked in Technical skills', count(l => l.path), 'No one has picked a path yet.');
  }
  box('overview').addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.range) { ui.range = +t.dataset.range; overview(); $(`[data-range="${ui.range}"]`, el).focus(); }
    else if (t.dataset.metric) { ui.metric = t.dataset.metric; overview(); $(`[data-metric="${ui.metric}"]`, el).focus({ preventScroll: true }); }
    else if (t.dataset.stop) showLearners({ ids: ui.stops[t.dataset.stop], why: `Stopped before ${lessonName(ui.course, t.dataset.stop)}` });
    else if (t.dataset.todo === 'answers') { ui.af = { f: 'wait', k: 'all', q: '' }; tab('answers'); window.scrollTo(0, 0); }
    else if (t.dataset.todo === 'nudge') startNudges();
    else if (t.dataset.todo === 'questions' || t.dataset.todo === 'reviews') { ui.qf = 'wait'; tab(t.dataset.todo); window.scrollTo(0, 0); }
    else if (t.dataset.todo === 'due') showLearners({ ids: due().map(l => l.id), why: 'Follow-ups that are due' });
    else if (t.dataset.todo === 'new') showLearners({ ids: U.filter(l => l.status === 'new' && l.joined && l.joined < back(QUIET)).map(l => l.id), why: 'Signed up more than 3 days ago, never opened a lesson' });
    else if (t.dataset.todo) showLearners({ st: t.dataset.todo });
  });
  box('overview').addEventListener('change', e => { if (e.target.matches('[data-course]')) { ui.course = e.target.value; inside($('[data-inside]', el)); } });

  /* ================= learners ================= */
  const shown = () => {
    const f = ui.lf, t = f.q.trim().toLowerCase();
    const k = { new: l => l.joined, done: l => l.lessons, time: l => l.minutes, last: l => l.last }[f.so];
    return U.filter(l => (!f.ids || f.ids.includes(l.id)) && (f.st === 'all' || l.status === f.st) && (f.c === 'all' || l.cs.some(c => c.cid === f.c && c.started))
      && (!t || `${l.name} ${l.email} ${(N[l.id] || {}).label || ''}`.toLowerCase().includes(t))).sort((a, b) => k(b) - k(a) || b.last - a.last);
  };
  const row = l => {
    const n = N[l.id] || {}, on = l.cs.filter(c => c.started);
    return `<li><button type="button" class="ln-row" data-open="${esc(l.id)}"><span class="ln-who"><b>${esc(l.name)}</b><span>${esc(l.email)}</span><span class="ln-tags"><i class="st ${l.status}">${STATUS[l.status]}</i>${n.label ? `<i>${esc(n.label)}</i>` : ''}${l.noMail ? '<i>Reminders off</i>' : ''}${n.follow ? `<i>Follow up ${esc(short(ms(n.follow + 'T00:00')))}</i>` : ''}</span></span>
      <span class="ln-cs">${on.map(c => `<span class="ln-c ${c.finished ? 'fin' : ''}" style="--cc:${COL[c.cid] || '#e0156a'}"><span class="t">${esc(c.title)}</span><span class="bar"><i style="width:${c.n / c.total * 100}%"></i></span><span class="n">${c.finished ? '✓ Finished' : `${c.n} of ${c.total}`}</span></span>`).join('') || '<span class="ln-none">Hasn\'t started a course yet</span>'}</span>
      <span class="ln-when"><span>Last here <b>${esc(ago(l.last) || 'not yet')}</b></span>${l.joined ? `<span>Joined ${l.guess ? 'around ' : ''}${esc(fmt(l.joined))}</span>` : ''}</span></button></li>`;
  };
  function learners() {
    const b = box('learners'), f = ui.lf, c = s => U.filter(l => l.status === s).length;
    b.innerHTML = `<div class="lr-seg wrap" role="group" aria-label="Show">${[['all', 'Everyone', U.length], ['on', 'Learning', c('on')], ['quiet', 'Gone quiet', c('quiet')], ['new', 'Not started', c('new')], ['done', 'Finished', c('done')]].map(s => `<button type="button" data-st="${s[0]}" aria-pressed="${f.st === s[0]}">${s[1]} <b>${s[2]}</b></button>`).join('')}</div>
      <div class="ln-tools"><input type="search" placeholder="Search name, email or label" aria-label="Search learners" value="${esc(f.q)}">
        <select aria-label="Course" data-c><option value="all">All courses</option>${CIDS.map(x => `<option value="${x}" ${f.c === x ? 'selected' : ''}>${esc(CAT[x].title)}</option>`).join('')}</select>
        <select aria-label="Sort" data-so>${[['last', 'Last here first'], ['new', 'Newest sign-ups first'], ['done', 'Most lessons done'], ['time', 'Most time spent']].map(o => `<option value="${o[0]}" ${f.so === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div>
      <div class="ln-bar"><p class="ln-count" aria-live="polite"></p><button type="button" class="btn ghost sm" data-mails>Copy these emails</button><button type="button" class="btn ghost sm" data-csv>Download as CSV</button></div>
      <ul class="ln-list"></ul><button type="button" class="btn ghost" data-more hidden>Show more</button>
      <p class="ln-note">Tap a learner to see every lesson, write a private note or email them. "Gone quiet" means they started a course and haven't been here for 3 days.</p>`;
    list();
  }
  function list() {
    const b = box('learners'), s = shown(), f = ui.lf;
    $('.ln-count', b).innerHTML = (f.ids ? `<b>${esc(f.why)}</b> (${s.length}) <button type="button" class="lr-link" data-clear>Show everyone</button>` : s.length === U.length ? `Everyone (${s.length})` : `${s.length} of ${U.length}`);
    $('.ln-list', b).innerHTML = s.slice(0, ui.more).map(row).join('') || '<li class="lr-mute">No one matches.</li>';
    $('[data-more]', b).hidden = s.length <= ui.more;
  }
  box('learners').addEventListener('input', e => { const t = e.target; if (t.type === 'search') ui.lf.q = t.value; else if (t.matches('[data-c]')) ui.lf.c = t.value; else if (t.matches('[data-so]')) ui.lf.so = t.value; ui.more = 40; list(); });
  box('learners').addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.st) { ui.lf.st = t.dataset.st; ui.lf.ids = null; $$('[data-st]', el).forEach(x => x.setAttribute('aria-pressed', x === t)); ui.more = 40; list(); }
    else if ('clear' in t.dataset) { ui.lf.ids = null; list(); }
    else if ('more' in t.dataset) { ui.more += 40; list(); }
    else if (t.dataset.open) person(t.dataset.open);
    else if ('mails' in t.dataset) {
      const all = shown(), ok = all.filter(l => l.email && !l.noMail && (N[l.id] || {}).label !== 'Do not email'), left = all.length - ok.length;
      if (ok.length) copy(ok.map(l => l.email).join(', '), `${many(ok.length, 'email')} copied.${left ? ` Left out ${left} who turned reminders off, are marked "Do not email" or have no email.` : ''} Paste them in BCC, so no one sees the others.`); else toast('There\'s no email to copy here.');
    } else if ('csv' in t.dataset) csv();
  });
  function csv() {
    /* a name that starts with = + - or @ would run as a formula in Excel, so it gets a quote in front */
    const cell = v => { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    const head = ['Name', 'Email', 'Status', 'Joined', 'Last here', 'Came from', 'Learns on', 'Days active', 'Minutes', ...CIDS.flatMap(c => [CAT[c].title + ' (done)', CAT[c].title + ' (next lesson)']), 'Label', 'Follow up', 'Note'];
    const rows = shown().map(l => { const n = N[l.id] || {}; return [l.name, l.email, STATUS[l.status], fmt(l.joined), fmt(l.last), l.src, l.dev[0] || '', l.nDays || '', Math.round(l.minutes) || '', ...l.cs.flatMap(c => [c.started ? `${c.n} of ${c.total}` : '', c.next ? lessonName(c.cid, c.next) : '']), n.label, n.follow, n.note]; });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
    a.download = `metric-lens-learners-${key(Date.now())}.csv`; document.body.append(a); a.click(); setTimeout(() => { a.parentNode.removeChild(a); URL.revokeObjectURL(a.href); }, 500);
  }

  /* ---------- one learner ---------- */
  const me = (ctx.me.name || 'Mayank').split(' ')[0];
  const mailTexts = l => {
    const hi = `Hi ${l.name.split(' ')[0]},\n\n`, bye = `\n\n${me}`, out = '\n\nIf you\'d rather not get emails like this, tell me and I\'ll stop.', c = l.cur.slice().sort((a, b) => b.seen - a.seen)[0], f = l.fin[0], u = p => 'https://themetriclens.com' + p;
    const r = S.filter(s => s.uid === l.id && (s.status === 'reviewed' || s.status === 'again')).sort((a, b) => ms(b.feedbackAt) - ms(a.feedbackAt))[0];
    return {
      start: ['Not started yet', 'Need a hand getting started?', `${hi}You signed up on The Metric Lens but haven't opened a lesson yet. Pick a course and start here:\n${u('/courses/')}\n\nIf something stopped you, just reply and tell me. I read every email.${out}${bye}`],
      ...(c && { stuck: ['Stopped midway', 'Where did you get stuck?', `${hi}${c.n ? `You've done ${many(c.n, 'lesson')} of "${c.title}", and` : `You opened "${c.title}" but haven't finished a lesson yet, and`} the next one is "${(CAT[c.cid].titles || {})[c.next] || c.next}".\n\nWas something unclear, or was it just a busy week? If a lesson confused you, tell me which one and I'll help.\n\nYou can pick up here:\n${u(lessonUrl(c.cid, c.next))}${out}${bye}`] }),
      ...(f && { done: ['Finished a course', `You finished "${f.title}"`, `${hi}You finished the whole of "${f.title}". Not many people do that.\n\nTwo quick questions. What helped you the most, and what would you change?${bye}`] }),
      ...(r && { fb: ['Feedback is ready', `My feedback on your project ${r.lesson || ''}`.trim(), `${hi}I've read your answer for "${r.title || 'the project'}" and written my feedback${r.status === 'again' ? '. Have another go with it and send it again' : ''}. You'll find it under the project here:\n${u(lessonUrl('fpj', String(r.lesson || '0.6')))}${bye}`] }),
      blank: ['Write my own', '', `${hi}${bye}`]
    };
  };
  /* go through everyone who is due, one email at a time */
  let run = null;
  function startNudges() { const ids = nudgeList().map(l => l.id); if (!ids.length) { toast('No one is due a nudge.'); return; } run = { ids, i: 0, sent: 0 }; person(ids[0]); }
  function nextNudge() { run.i++; if (run.i < run.ids.length) person(run.ids[run.i]); else { const n = run.sent; closeDlg(); toast(n ? `That's everyone. You opened ${many(n, 'email')}.` : 'That\'s everyone.'); } }
  function person(id, pick) {
    const l = U.find(x => x.id === id); if (!l) { toast('This account has been deleted.'); return; }
    const n = N[id] || {}, T = mailTexts(l), def = pick && T[pick] ? pick : l.status === 'new' ? 'start' : T.stuck ? 'stuck' : T.done ? 'done' : 'blank', subs = S.filter(s => s.uid === id);
    const week = Array.from({ length: 28 }, (_, i) => { const t = back(27 - i), d = l.days[key(t)]; return { t, l: num(d && d.l), m: num(d && d.m), on: !!d }; });
    const fact = (t, v) => v ? `<div><dt>${t}</dt><dd>${v}</dd></div>` : '';
    dlg.innerHTML = `<div class="lr-in">${run ? `<div class="lr-run"><span><b>Nudge ${run.i + 1} of ${run.ids.length}</b>${num(n.nudges) ? ' (their second and last)' : ''}</span><button type="button" class="btn ghost sm" data-next>${run.i + 1 < run.ids.length ? 'Skip' : 'Finish'}</button></div>` : ''}<header><div><h2 tabindex="-1">${esc(l.name)}</h2><p>${esc(l.email)}</p></div><button type="button" class="lr-x" data-x aria-label="Close">×</button></header>
      <dl class="lr-facts">${fact('Status', STATUS[l.status])}${fact('Joined', l.guess ? 'Around ' + esc(fmt(l.joined)) : esc(fmt(l.joined)))}${fact('Emails', l.noMail ? 'Turned reminders off' : '')}${fact('Last here', esc(ago(l.last)))}${fact('Came from', esc(l.src))}${fact('Learns on', esc(l.dev.join(', ')))}${fact('Path', esc(l.path))}${fact('Days active', l.nDays)}${fact('Time learning', l.minutes ? mins(l.minutes) : '')}</dl>
      <div class="lr-quick"><button type="button" class="btn sm" data-jump="mail">Email them</button><button type="button" class="btn ghost sm" data-jump="note">Write a note</button></div>
      <h3>Last 4 weeks</h3>${l.nDays ? `<div class="lr-days">${week.map(d => `<i class="${d.l ? 'l' : d.on ? 'v' : ''}" title="${esc(short(d.t))}: ${d.on ? `${many(d.l, 'lesson')} done, ${mins(d.m)}` : 'not here'}"></i>`).join('')}</div><p class="lr-mute">Dark: finished a lesson. Light: was here. Empty: not here.</p>` : '<p class="lr-mute">Counted from their next visit.</p>'}
      <h3>Courses</h3>${l.cs.filter(c => c.started).map(c => {
        const mods = [...new Set(c.need.map(i => i.split('.')[0]))];
        return `<details class="lr-co"><summary><b>${esc(c.title)}</b><span>${c.finished ? `✓ Finished${c.end ? ' ' + esc(fmt(c.end)) : ''}` : `${c.n} of ${c.total}`}</span></summary>${c.next ? `<p>Next: <a href="${lessonUrl(c.cid, c.next)}" target="_blank" rel="noopener">${esc(lessonName(c.cid, c.next))}</a></p>` : ''}${mods.map(m => `<div class="lr-mod"><b>Module ${m}</b><ul>${c.need.filter(i => i.startsWith(m + '.')).map(i => `<li class="${c.done[i] ? 'ok' : ''}">${c.done[i] ? '✓' : '○'} ${esc(lessonName(c.cid, i))}${l.at[c.cid + '_' + i] ? ` <small>${esc(short(ms(l.at[c.cid + '_' + i])))}</small>` : ''}</li>`).join('')}</ul></div>`).join('')}</details>`;
      }).join('') || '<p class="lr-mute">Hasn\'t started a course yet.</p>'}
      ${P.filter(x => x.uid === id).map(x => `<h3>Completion page</h3><p class="lr-rowp"><a href="/done/?p=${esc(x.id)}" target="_blank" rel="noopener">${esc(CAT[x.c] ? CAT[x.c].title : x.c)}</a> <button type="button" class="lr-link" data-drop="${esc(x.id)}">Take it down</button></p>`).join('')}
      ${Q.some(q => q.uid === id) ? `<h3>Questions</h3><ul class="lr-rows">${Q.filter(q => q.uid === id).map(q => `<li><span>${esc(q.q)}</span><button type="button" class="lr-link" data-q>${q.status === 'answered' ? 'Answered' : 'Waiting for you'}</button></li>`).join('')}</ul>` : ''}
      ${subs.length ? `<h3>Project answers</h3><ul class="lr-rows">${subs.map(s => `<li><span>${esc(s.lesson)} ${esc(s.title || '')}</span><button type="button" class="lr-link" data-sub="${esc(s.id)}">${s.status === 'reviewed' ? 'Feedback sent' : s.status === 'again' ? 'Asked for another try' : 'Waiting for you'}</button></li>`).join('')}</ul>` : ''}
      <h3 data-at="note">Private notes</h3>${notesOn ? `<form class="lr-form" data-notes><label>Label<select name="label"><option value="">None</option>${LABELS.map(x => `<option ${n.label === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>Follow up on<input type="date" name="follow" value="${esc(n.follow || '')}"></label><label class="w">Note<textarea name="note" rows="3" maxlength="4000" placeholder="Only you can see this">${esc(n.note || '')}</textarea></label><div class="rv-act w"><button class="btn sm">Save</button><span class="rv-st">${n.mailed ? 'You last emailed them ' + esc(ago(ms(n.mailed))) : ''}</span></div></form>`
        : `<p class="lr-warn">Notes, labels and follow-up dates need one change in Firebase first: publish the new rules. <a href="https://console.firebase.google.com/project/${esc(ctx.project)}/firestore/rules" target="_blank" rel="noopener">Open the rules page</a></p>`}
      <h3 data-at="mail">Email them</h3>${!l.email ? '<p class="lr-mute">There\'s no email on this account.</p>' : `${n.label === 'Do not email' ? '<p class="lr-warn">You marked this learner "Do not email".</p>' : ''}${l.noMail ? '<p class="lr-warn">This learner turned reminder emails off. Write only if it\'s about something they asked.</p>' : ''}<form class="lr-form" data-mail><label class="w">What it's about<select name="k">${Object.entries(T).map(([k, t]) => `<option value="${k}" ${k === def ? 'selected' : ''}>${t[0]}</option>`).join('')}</select></label><label class="w">Subject<input name="s" type="text" maxlength="150"></label><label class="w">Message<textarea name="b" rows="9"></textarea></label><div class="rv-act w"><button class="btn sm">Open in my email app</button><button type="button" class="btn ghost sm" data-cp>Copy the message</button></div></form><p class="lr-mute">Nothing is sent from here. Your email app opens with the message filled in, and you press send.</p>`}</div>`;
    const mf = $('[data-mail]', dlg), fill = k => { mf.elements.s.value = T[k][1]; mf.elements.b.value = T[k][2]; };
    if (mf) {
      fill(def); mf.elements.k.addEventListener('change', () => fill(mf.elements.k.value));
      $('[data-cp]', mf).addEventListener('click', () => copy(mf.elements.b.value, 'Message copied.'));
      mf.addEventListener('submit', e => {
        e.preventDefault();
        location.href = `mailto:${encodeURIComponent(l.email).replace(/%40/g, '@')}?subject=${encodeURIComponent(mf.elements.s.value)}&body=${encodeURIComponent(mf.elements.b.value.replace(/\n/g, '\r\n'))}`;
        const k = mf.elements.k.value, d = { mailed: new Date().toISOString(), ...((k === 'start' || k === 'stuck') && { nudges: num((N[id] || {}).nudges) + 1 }) };
        saveNote(id, d).then(() => { const s = $('[data-notes] .rv-st', dlg); if (s) s.textContent = 'You last emailed them today'; }).catch(() => {});
        if (run) { run.sent++; const b = $('[data-next]', dlg); b.textContent = run.i + 1 < run.ids.length ? 'Next person' : 'Finish'; b.classList.remove('ghost'); }
      });
    }
    const nf = $('[data-notes]', dlg);
    if (nf) nf.addEventListener('submit', async e => {
      e.preventDefault(); const st = $('.rv-st', nf);
      try { await saveNote(id, { label: nf.elements.label.value, follow: nf.elements.follow.value, note: nf.elements.note.value.trim() }); st.textContent = 'Saved.'; if (ui.tab === 'learners') list(); }
      catch (x) { st.textContent = ctx.msg(x); }
    });
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0; $('h2', dlg).focus({ preventScroll: true }); if (pick || run) jump('mail');
  }
  /* until the rules for notes are published, who was emailed is remembered on this device only */
  const LM = 'tml-adm-mailed';
  const saveNote = async (id, d) => {
    if (notesOn) await ctx.saveNote(id, d);
    else { const o = parse(localStorage.getItem(LM)); o[id] = { ...(o[id] || {}), ...d }; localStorage.setItem(LM, JSON.stringify(o)); }
    N[id] = { ...(N[id] || {}), id, ...d };
  };
  const closeDlg = () => { dlg.close(); };
  const jump = k => { const h = $(`[data-at="${k}"]`, dlg); dlg.scrollTop += h.getBoundingClientRect().top - dlg.getBoundingClientRect().top - (run ? 160 : 100); const f = $(k === 'mail' ? '[data-mail] textarea' : '[data-notes] textarea', dlg); if (f && !(k === 'mail' && matchMedia('(pointer:coarse)').matches)) f.focus({ preventScroll: true }); }; /* on a phone, opening an email doesn't pop up the keyboard */
  dlg.addEventListener('click', e => {
    if (e.target === dlg || e.target.closest('[data-x]')) { closeDlg(); return; }
    if (e.target.closest('[data-next]')) { nextNudge(); return; }
    const j = e.target.closest('[data-jump]'); if (j) { jump(j.dataset.jump); return; }
    if (e.target.closest('[data-q]')) { closeDlg(); ui.qf = 'all'; tab('questions'); window.scrollTo(0, 0); return; }
    const dp = e.target.closest('[data-drop]');
    if (dp) { if (confirm('Take this completion page down? The link stops working. The learner can make a new one.')) ctx.dropPage(dp.dataset.drop).then(() => { P = P.filter(x => x.id !== dp.dataset.drop); dp.closest('p').textContent = 'Taken down.'; }).catch(x => toast(ctx.msg(x))); return; }
    const s = e.target.closest('[data-sub]'); if (s) { closeDlg(); ui.af = { f: 'all', k: 'all', q: '', only: s.dataset.sub }; tab('answers'); window.scrollTo(0, 0); }
  });
  dlg.addEventListener('close', () => { run = null; if (ui.tab === 'overview') overview(); });

  /* ================= project answers ================= */
  const isWait = r => r.status !== 'reviewed' && r.status !== 'again';
  const DR = 'tml-adm-draft-', draft = id => { try { return localStorage.getItem(DR + id); } catch (e) { return null; } };
  const TPL = 'What works: \n\n1. \nExample: \n\n2. \nExample: \n\n3. \nExample: ';
  function subCard(r) {
    const age = Math.floor((Date.now() - ms(r.submittedAt)) / DAY), w = isWait(r), link = /^https:\/\/\S+$/.test(r.link || '') ? r.link : '', d = draft(r.id), long = (r.answer || '').length > 1200;
    const st = r.status === 'again' ? 'Asked for another try' : w ? (age >= 1 ? `Waiting ${many(age, 'day')}` : 'Came in today') : 'Feedback sent';
    return `<article class="rv-card ${w ? (age > 3 ? 'late' : '') : 'done'}" data-id="${esc(r.id)}"><header><button type="button" class="lr-link nm" data-who>${esc(r.name || r.email || '(no name)')}</button><em>${esc(r.lesson)} ${esc(r.title || '')}</em><span class="rv-age">${st}</span><time>Sent ${esc(fmt(ms(r.submittedAt)))}</time></header>
      ${w && r.feedbackAt ? `<p class="lr-warn">This is a new version. You gave feedback on ${esc(fmt(ms(r.feedbackAt)))}, and it's in the box below.</p>` : ''}
      ${link ? `<p class="rv-link"><a href="${esc(link)}" target="_blank" rel="noopener nofollow">${esc(link)}</a></p>` : ''}
      ${r.answer ? `<div class="rv-ans ${long ? 'cut' : ''}">${esc(r.answer).replace(/\n/g, '<br>')}</div>${long ? '<button type="button" class="lr-link" data-all>Show the whole answer</button>' : ''}` : ''}
      <p class="rv-links"><a href="${esc(lessonUrl('fpj', String(r.lesson || '0.6')))}" target="_blank" rel="noopener">See what the project asks for</a><button type="button" class="lr-link" data-cpa>Copy the answer</button></p>
      <label>Your feedback<textarea rows="7">${esc(d != null ? d : r.feedback || '')}</textarea></label>
      <div class="rv-act"><button class="btn sm" type="button" data-go="reviewed">${r.status === 'reviewed' ? 'Update feedback' : 'Send feedback'}</button><button class="btn ghost sm" type="button" data-go="again">Ask for another try</button><button type="button" class="lr-link" data-tpl>Add my outline</button>${w ? '' : '<button type="button" class="lr-link" data-tell>Email them about it</button>'}<span class="rv-st" aria-live="polite">${d != null ? 'Draft kept on this device' : ''}</span></div></article>`;
  }
  function subsShown() {
    const f = ui.af, q = f.q.trim().toLowerCase();
    if (f.only) return S.filter(r => r.id === f.only);
    return S.filter(r => (f.f === 'all' || (f.f === 'wait' ? isWait(r) : r.status === f.f)) && (f.k === 'all' || r.k === f.k) && (!q || `${r.name} ${r.email} ${r.answer} ${r.title}`.toLowerCase().includes(q)))
      .sort((a, b) => (isWait(b) - isWait(a)) || (isWait(a) ? ms(a.submittedAt) - ms(b.submittedAt) : ms(b.submittedAt) - ms(a.submittedAt)));
  }
  function answers() {
    const b = box('answers'), f = ui.af, c = s => S.filter(r => s === 'wait' ? isWait(r) : r.status === s).length;
    const t = S.filter(r => !isWait(r) && ms(r.feedbackAt) > ms(r.submittedAt)).map(r => (ms(r.feedbackAt) - ms(r.submittedAt)) / DAY), avg = t.length ? t.reduce((x, y) => x + y, 0) / t.length : 0;
    const ks = [...new Map(S.map(r => [r.k, `${r.lesson || ''} ${r.title || ''}`])).entries()].sort((x, y) => String(x[0]).localeCompare(String(y[0]), 'en', { numeric: true }));
    b.innerHTML = `<div class="lr-seg wrap" role="group" aria-label="Show">${[['wait', 'Waiting', c('wait')], ['again', 'Another try', c('again')], ['reviewed', 'Feedback sent', c('reviewed')], ['all', 'All', S.length]].map(s => `<button type="button" data-f="${s[0]}" aria-pressed="${f.f === s[0] && !f.only}">${s[1]} <b>${s[2]}</b></button>`).join('')}</div>
      <div class="ln-tools"><input type="search" placeholder="Search name, email or answer" aria-label="Search answers" value="${esc(f.q)}"><select aria-label="Project" data-k><option value="all">All projects</option>${ks.map(k => `<option value="${esc(k[0])}" ${f.k === k[0] ? 'selected' : ''}>${esc(k[1])}</option>`).join('')}</select></div>
      <p class="lr-mute">${t.length ? `You usually reply in ${avg < 1 ? 'less than a day' : many(Math.round(avg * 10) / 10, 'day')}. ` : ''}The site promises 2 to 3 working days. The oldest waiting answer comes first.</p><div class="rv-list"></div>`;
    subList();
  }
  function subList() { const s = subsShown(); $('.rv-list', box('answers')).innerHTML = s.map(subCard).join('') || `<p class="lr-mute">${ui.af.f === 'wait' && !ui.af.q ? 'Nothing is waiting for feedback.' : 'Nothing matches.'}</p>`; }
  box('answers').addEventListener('input', e => {
    const t = e.target, c = t.closest('.rv-card');
    if (c) { try { localStorage.setItem(DR + c.dataset.id, t.value); } catch (x) {} $('.rv-st', c).textContent = 'Draft kept on this device'; return; }
    if (t.type === 'search') ui.af.q = t.value; else ui.af.k = t.value;
    ui.af.only = null; subList();
  });
  box('answers').addEventListener('click', async e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.f) { ui.af.f = t.dataset.f; ui.af.only = null; $$('[data-f]', el).forEach(x => x.setAttribute('aria-pressed', x === t)); subList(); return; }
    const c = t.closest('.rv-card'), r = c && S.find(x => x.id === c.dataset.id); if (!r) return;
    const ta = $('textarea', c), st = $('.rv-st', c);
    if ('who' in t.dataset) person(r.uid);
    else if ('tell' in t.dataset) person(r.uid, 'fb');
    else if ('all' in t.dataset) { const a = $('.rv-ans', c), cut = a.classList.toggle('cut'); t.textContent = cut ? 'Show the whole answer' : 'Show less'; }
    else if ('cpa' in t.dataset) copy([`Project ${r.lesson} ${r.title || ''}`, r.link, r.answer].filter(Boolean).join('\n\n'), 'Answer copied.');
    else if ('tpl' in t.dataset) { ta.value = (ta.value.trim() ? ta.value.trimEnd() + '\n\n' : '') + TPL; ta.dispatchEvent(new Event('input', { bubbles: true })); ta.focus(); }
    else if (t.dataset.go) {
      const text = ta.value.trim(); if (!text) { st.textContent = 'Write your feedback first.'; ta.focus(); return; }
      const bs = $$('[data-go]', c); bs.forEach(x => { x.disabled = true; });
      try {
        const d = { feedback: text.slice(0, 15000), status: t.dataset.go };
        await ctx.saveSub(r.id, d); Object.assign(r, d, { feedbackAt: new Date().toISOString() });
        try { localStorage.removeItem(DR + r.id); } catch (x) {}
        if (moreOn) ctx.saveReviewed(r.uid, { [r.k]: true }).catch(() => {});
        stamp(); const n = document.createElement('div'); n.innerHTML = subCard(r); c.replaceWith(n.firstElementChild);
        $$('[data-f]', el).forEach(x => { const k = x.dataset.f; $('b', x).textContent = k === 'all' ? S.length : S.filter(y => k === 'wait' ? isWait(y) : y.status === k).length; });
        toast(autoMail() ? 'Sent. They\'ll see it under the project, and an email about it goes out on its own.' : 'Sent. They\'ll see it under the project. You can email them about it too.');
      } catch (x) { st.textContent = ctx.msg(x); bs.forEach(y => { y.disabled = false; }); }
    }
  });

  /* ================= questions ================= */
  const off = () => `<p class="lr-warn">This needs one change in Firebase first: publish the new rules. <a href="https://console.firebase.google.com/project/${esc(ctx.project)}/firestore/rules" target="_blank" rel="noopener">Open the rules page</a></p>`;
  const cidOf = q => String(q.l).split('_');
  /* what the site shows to everyone. Rebuilt from the questions and reviews, so nothing that was deleted or changed stays up */
  const pubQa = c => { const o = {}; Q.filter(q => q.pub && q.status === 'answered' && cidOf(q)[0] === c).sort((a, b) => ms(a.answeredAt) - ms(b.answeredAt)).forEach(q => { const n = cidOf(q)[1]; (o[n] = o[n] || []).push({ q: q.pq || q.q, a: q.answer }); }); return o; };
  const pubRev = () => R.filter(r => r.ok && r.shown && ms(r.at) <= r.shown && r.good).sort((a, b) => b.shown - a.shown).map(r => ({ c: r.c, s: r.stars, g: r.good, n: String(r.name || '').trim().split(/\s+/)[0] || 'A learner' }));
  async function publish(id, v) { const old = await ctx.getPublic(id).catch(() => null), t = JSON.stringify(v); if (old ? old !== t : t !== '{}' && t !== '[]') await ctx.setPublic(id, v); }
  /* on every load: fix what the site shows, and note which projects have feedback (for the completion pages) */
  async function tidy() {
    if (!done) return; /* the new rules aren't published yet */
    for (const c of CIDS) await publish('qa-' + c, pubQa(c));
    await publish('reviews', pubRev());
    const have = {}; done.forEach(d => { have[d.id] = d; });
    for (const s of S) if ((s.status === 'reviewed' || s.status === 'again') && !(have[s.uid] || {})[s.k]) await ctx.saveReviewed(s.uid, { [s.k]: true });
  }
  const QD = 'tml-adm-q-';
  function qCard(q) {
    const [c, n] = cidOf(q), w = q.status !== 'answered', d = localStorage.getItem(QD + q.id), age = Math.floor((Date.now() - ms(q.askedAt)) / DAY);
    return `<article class="rv-card ${w ? (age > 3 ? 'late' : '') : 'done'}" data-id="${esc(q.id)}"><header><button type="button" class="lr-link nm" data-who>${esc(q.name || q.email || '(no name)')}</button><em><a href="${esc(lessonUrl(c, n))}" target="_blank" rel="noopener">${esc(n)} ${esc(q.t || '')}</a></em><span class="rv-age">${w ? (age >= 1 ? `Waiting ${many(age, 'day')}` : 'Came in today') : q.pub ? 'Shown under the lesson' : 'Answered'}</span><time>Asked ${esc(fmt(ms(q.askedAt)))}</time></header>
      <div class="rv-ans">${esc(q.q).replace(/\n/g, '<br>')}</div>
      <label>Your answer<textarea rows="5" data-a maxlength="8000">${esc(d != null ? d : q.answer || '')}</textarea></label>
      <label class="lr-chk"><input type="checkbox" data-pub ${q.pub ? 'checked' : ''}><span>Show this question and answer under the lesson, without their name</span></label>
      <label data-pqw ${q.pub ? '' : 'hidden'}>The question, as everyone will see it<textarea rows="2" data-pq maxlength="500">${esc(q.pq || q.q)}</textarea></label>
      <div class="rv-act"><button class="btn sm" type="button" data-send>${w ? 'Send answer' : 'Update answer'}</button><button type="button" class="lr-link" data-del>Delete the question</button><span class="rv-st" aria-live="polite">${d != null ? 'Draft kept on this device' : ''}</span></div></article>`;
  }
  function questions() {
    const b = box('questions'); if (!moreOn) { b.innerHTML = off(); return; }
    b.innerHTML = `<div class="lr-seg wrap" role="group" aria-label="Show">${[['wait', 'Waiting', openQ().length], ['done', 'Answered', Q.length - openQ().length], ['all', 'All', Q.length]].map(s => `<button type="button" data-qf="${s[0]}" aria-pressed="${ui.qf === s[0]}">${s[1]} <b>${s[2]}</b></button>`).join('')}</div>
      <p class="lr-mute">Learners ask from the bottom of a lesson. Your answer shows there and on their profile page.</p><div class="rv-list"></div>`;
    const l = ui.qf === 'wait' ? openQ() : Q.filter(q => ui.qf === 'all' || q.status === 'answered').sort((x, y) => ms(y.askedAt) - ms(x.askedAt));
    $('.rv-list', b).innerHTML = l.map(qCard).join('') || `<p class="lr-mute">${ui.qf === 'wait' ? 'No questions are waiting.' : 'Nothing here yet.'}</p>`;
  }
  box('questions').addEventListener('input', e => { const c = e.target.closest('.rv-card'); if (!c || !('a' in e.target.dataset)) return; try { localStorage.setItem(QD + c.dataset.id, e.target.value); } catch (x) {} $('.rv-st', c).textContent = 'Draft kept on this device'; });
  box('questions').addEventListener('change', e => { if ('pub' in e.target.dataset) $('[data-pqw]', e.target.closest('.rv-card')).hidden = !e.target.checked; });
  box('questions').addEventListener('click', async e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.qf) { ui.qf = t.dataset.qf; questions(); $(`[data-qf="${ui.qf}"]`, el).focus(); return; }
    const c = t.closest('.rv-card'), q = c && Q.find(x => x.id === c.dataset.id); if (!q) return;
    const st = $('.rv-st', c);
    if ('who' in t.dataset) person(q.uid);
    else if ('del' in t.dataset) { if (!confirm('Delete this question? The learner won\'t see it any more either.')) return; try { await ctx.dropQuestion(q.id); Q = Q.filter(x => x !== q); await publish('qa-' + cidOf(q)[0], pubQa(cidOf(q)[0])); questions(); stamp(); } catch (x) { st.textContent = ctx.msg(x); } }
    else if ('send' in t.dataset) {
      const a = $('[data-a]', c).value.trim(), pub = $('[data-pub]', c).checked, pq = $('[data-pq]', c).value.trim(); if (!a) { st.textContent = 'Write your answer first.'; $('[data-a]', c).focus(); return; }
      t.disabled = true;
      try {
        const d = { answer: a, pub, pq: pub ? pq || q.q : '', status: 'answered' }; await ctx.answer(q.id, d); Object.assign(q, d, { answeredAt: new Date().toISOString() });
        try { localStorage.removeItem(QD + q.id); } catch (x) {}
        await publish('qa-' + cidOf(q)[0], pubQa(cidOf(q)[0])); stamp();
        const n = document.createElement('div'); n.innerHTML = qCard(q); c.replaceWith(n.firstElementChild);
        toast(`Sent.${pub ? ' It also shows under the lesson now.' : ''}`);
      } catch (x) { st.textContent = ctx.msg(x); t.disabled = false; }
    }
  });

  /* ================= reviews ================= */
  function reviews() {
    const b = box('reviews'); if (!moreOn) { b.innerHTML = off(); return; }
    const isNew = new Set(newR()), l = R.slice().sort((x, y) => isNew.has(y) - isNew.has(x) || ms(y.at) - ms(x.at));
    b.innerHTML = `<p class="lr-mute">Learners leave these when they finish a course. A review shows on the course page only if they said yes and you choose it.</p><div class="rv-list">${l.map(r => {
      const on = r.ok && r.shown && ms(r.at) <= r.shown;
      return `<article class="rv-card ${isNew.has(r) ? '' : 'done'}" data-id="${esc(r.id)}"><header><button type="button" class="lr-link nm" data-who>${esc(r.name || '(no name)')}</button><em>${esc(CAT[r.c] ? CAT[r.c].title : r.c)}</em><span class="rv-age">${on ? 'On the course page' : isNew.has(r) ? (r.shown ? 'Changed since you showed it' : 'New') : ''}</span><time>${esc(fmt(ms(r.at)))}</time></header>
      <p class="lr-stars" role="img" aria-label="${num(r.stars)} out of 5">${'★'.repeat(num(r.stars))}<i>${'★'.repeat(5 - num(r.stars))}</i></p>
      ${r.good ? `<p><b>What helped:</b> ${esc(r.good)}</p>` : ''}${r.bad ? `<p><b>Confusing or missing:</b> ${esc(r.bad)} <small>(only you see this)</small></p>` : ''}
      <div class="rv-act">${!r.ok ? '<span class="lr-mute">They didn\'t say you can show it.</span>' : !r.good ? '<span class="lr-mute">There are no words to show.</span>' : `<button type="button" class="btn ${on ? 'ghost ' : ''}sm" data-show="${on ? 0 : 1}">${on ? 'Take it off the course page' : 'Show it on the course page'}</button>`}${isNew.has(r) ? '<button type="button" class="lr-link" data-show="0">Mark as read</button>' : ''}<span class="rv-st" aria-live="polite"></span></div></article>`;
    }).join('') || '<p class="lr-mute">No reviews yet.</p>'}</div>`;
  }
  box('reviews').addEventListener('click', async e => {
    const t = e.target.closest('button'), c = t && t.closest('.rv-card'), r = c && R.find(x => x.id === c.dataset.id); if (!r) return;
    if ('who' in t.dataset) { person(r.uid); return; }
    if (!('show' in t.dataset)) return; t.disabled = true;
    try { const v = t.dataset.show === '1' ? Date.now() : 0; await ctx.showReview(r.id, v); r.shown = v; await publish('reviews', pubRev()); stamp(); reviews(); if (v) toast('It shows on the course page now.'); }
    catch (x) { $('.rv-st', c).textContent = ctx.msg(x); t.disabled = false; }
  });

  stamp(); tab(ui.tab, false); tidy().catch(() => {});
  addEventListener('hashchange', () => { const t = HASH[location.hash]; if (t && t !== ui.tab) tab(t); });
}
