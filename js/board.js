/* The private board (/board.html): links that come in from feeds, often more than anyone can go through, and short notes on people.
   So the first page is a short list for today, the best ranked first, and the rest stays searchable behind it.
   This repo is public, so what it is for and every word about it come from the board's own settings, after a login check.
   settings used here: title, lists [{id, label, kind: 'groups' | 'queue', daily: how many go into a day, each: how many from one name}], perday (the key
   that changes the day's total), words, groups [{n, limit, days}], places [{n, m}], spots [{n, m, or: what also counts when picked, wide: a region or country, where the place stays as written, g: heading}], rank (see feeds.mjs), steps, closed (steps that end a note),
   snips [{k, l, long, d: text to start with, lists}], ask [{k, l, help, d, type: 'month' | 'number', opts: [choices]}], hold, again (days), find (address with {name}), look [{l, u}], budget, logos {name: [colour, svg path]} */
(() => {
  const app = document.getElementById('app'), nav = document.getElementById('nav'), $ = (s, r = app) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const safe = u => /^https?:\/\//i.test(u || '') ? esc(u) : '#', DAY = 864e5;
  let who = null, B = null, set = {}, ITEMS = [], place = '', from = '', words = '', shown = 30, showAll = false, last = null, since = 0, shared = null;

  async function call(method, body) {
    const r = await fetch('/api/board', { method, headers: { authorization: 'Bearer ' + await tmlAuth.token(), ...(body && { 'content-type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }) });
    const o = await r.json().catch(() => ({ error: 'server' })); if (!r.ok) throw Object.assign(new Error(o.error), { code: o.error }); return o;
  }
  /* a file as it was uploaded. Kept for this visit, so sharing it opens right away */
  const kept = {};
  async function fetched(f) {
    if (!kept[f.id]) { const r = await fetch('/api/board?file=' + f.id, { headers: { authorization: 'Bearer ' + await tmlAuth.token() } }); if (!r.ok) throw new Error('file'); kept[f.id] = new File([await r.blob()], f.name, { type: r.headers.get('content-type') }); }
    return kept[f.id];
  }
  const W = (k, or) => (set.words || {})[k] || or, toast = t => tmlAuth.toast(t);
  const iso = (n = 0) => { const d = new Date(Date.now() + n * DAY); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  /* With room for it, a list and the thing opened from it are side by side; on a phone they are two pages */
  const roomy = matchMedia('(min-width:760px)');
  const show = (html, title, side = '', at = '') => {
    const old = $('.list'), y = old ? old.scrollTop : 0, name = html.slice(0, 40); app.className = side ? 'duo' : 'one';
    app.innerHTML = side ? `<div class="list" data-n="">${html}</div><section class="side">${side}</section>` : html; document.title = title || set.title || 'Private page';
    if (side) { const l = $('.list'); l.dataset.n = name; if (old && old.dataset.n === name) l.scrollTop = y; lit(at); }
  };
  const lit = at => app.querySelectorAll('.list .rows a').forEach(a => a.getAttribute('href') === '#' + at ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
  const ago = t => { const m = Math.max(0, Date.now() - t) / 6e4; return m < 60 ? `${Math.max(1, Math.round(m))} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : m < 2880 ? 'yesterday' : `${Math.floor(m / 1440)} days ago`; };
  const day = s => { const n = Math.round((Date.parse(s) - Date.parse(iso())) / DAY); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n < 0 ? `${-n} days late` : new Date(s + 'T12:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }); };

  const id4 = c => 'c' + String(c || '').toLowerCase().replace(/\b(pvt|private|ltd|limited|inc|llp|india)\b/g, '').replace(/[^a-z0-9]/g, '').slice(0, 60);
  const mark = i => { const k = i.ks.find(x => B.marks[x]); return k && B.marks[k].v; }, markedAt = i => B.marks[i.ks.find(x => B.marks[x])].at;
  const open = x => ITEMS.filter(i => i.x === x && !mark(i) && !B.mute[id4(i.c)]), list = id => set.lists.find(l => l.id === id), item = k => ITEMS.find(i => i.ks.includes(k));
  let spots = [];
  /* the place that was picked comes first */
  const towns = (t, first = '') => { const l = t.includes(first) ? [first, ...t.filter(x => x !== first)] : t; return l.slice(0, 2).join(', ') + (l.length > 2 ? ` and ${l.length - 2} more` : ''); };
  /* the same thing in five cities, or posted again, is one line */
  function tidy() {
    const by = new Map();
    for (const i of B.items) {
      const sig = i.c ? id4(i.c) + '|' + i.t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + '|' + i.x : i.k, o = by.get(sig);
      if (!o) { by.set(sig, { ...i, ks: [i.k], ps: [...new Set([i.p, ...(i.e || [])].filter(Boolean))] }); continue; }
      o.ks.push(i.k); o.also = { ...o.also, [i.f]: 1, ...i.also }; for (const p of [i.p, ...(i.e || [])]) if (p && !o.ps.includes(p)) o.ps.push(p); if (i.own && !o.own) { o.own = 1; o.u = i.u; } o.d = Math.max(o.d || 0, i.d || 0); o.n = Math.min(o.n, i.n); if ((i.w || []).length > (o.w || []).length) { o.w = i.w; o.r = i.r; } else if (!o.w) o.r = Math.max(o.r || 0, i.r || 0); if (!o.s) o.s = i.s;
    }
    spots = (set.spots || set.places || []).map(s => ({ ...s, re: new RegExp(s.m, 'i'), or: s.or && new RegExp(s.or, 'i') })); const known = spots.filter(s => !s.wide).map(s => [s.n, s.re]), town = p => { const l = known.filter(x => x[1].test(p)).map(x => x[0]); return l.length ? l : [p]; };
    ITEMS = [...by.values()]; for (const i of ITEMS) { const t = [...new Set(i.ps.flatMap(town))]; i.tn = t; i.p = towns(t); i.score = (i.r || 0) + age(i);
      i.at = spots.filter(s => i.ps.some(p => s.re.test(p) || s.or && s.or.test(p))).map(s => s.n); i.txt = `${i.t} ${i.c} ${i.g || ''} ${i.ps.join(' ')} ${i.p}`.toLowerCase(); }
  }
  /* new ones first: what has been up for weeks has hundreds ahead of you */
  const age = i => { const n = (Date.now() - (i.d || i.n)) / DAY; return !i.d && n < 3 ? 5 : n <= 1.5 ? 25 : n <= 3.5 ? 18 : n <= 7.5 ? 8 : n <= 14 ? 0 : n <= 30 ? -20 : -40; };
  const notes = () => Object.entries(B.notes).map(([id, n]) => ({ id, ...n })), live = n => !(set.closed || []).includes(n.step), due = n => live(n) && n.on && n.on <= iso();
  const fresh = i => i.n > since, best = (a, b) => b.score - a.score || (b.d || b.n) - (a.d || a.n);
  /* a typed word counts in the title, the name or the place, and a city goes by all its names */
  const hit = (i, w) => i.txt.includes(w) || w.length > 2 && spots.some(s => (s.wide ? s.n.toLowerCase().split(' ').includes(w) : s.re.test(w)) && i.at.includes(s.n));
  /* the same search on every tab; using it opens the results */
  function finder(all) {
    const has = new Set(ITEMS.filter(i => !mark(i)).flatMap(i => i.at)), l = spots.filter(s => has.has(s.n) || s.n === place), opt = x => `<option${all && x.n === place ? ' selected' : ''}>${esc(x.n)}</option>`, gs = [...new Set(l.map(x => x.g || ''))], hint = esc(W('search', 'Search'));
    return `<div class="seek">${all ? `<input type="search" id="q" value="${esc(words)}" placeholder="${hint}" aria-label="${hint}" autocomplete="off">` : `<a class="q" href="#all" data-seek>${icon('all')}${hint}</a>`}${l.length ? `<select id="at" aria-label="${esc(W('where', 'Place'))}"><option value="">${esc(W('where', 'Any place'))}</option>${gs.map(g => g ? `<optgroup label="${esc(g)}">${l.filter(x => x.g === g).map(opt).join('')}</optgroup>` : l.filter(x => !x.g).map(opt).join('')).join('')}</select>` : ''}</div>`;
  }
  const line = (...l) => l.filter(Boolean).map(esc).join(' · ');
  const feedName = id => (B.set.feeds.find(f => f.id === id) || {}).name;
  const watch = g => [...new Set(B.set.feeds.filter(f => f.of.includes(g) && B.status[f.id]?.ok).map(f => f.name))];
  /* some names take only so many in a number of days */
  const left = g => { const x = (set.groups || []).find(y => y.n === g); return x && x.limit ? x.limit - Object.values(B.marks).filter(m => m.v === 'a' && m.g === g && m.at > Date.now() - (x.days || 30) * DAY).length : null; };
  const limit = g => { const n = left(g), x = (set.groups || []).find(y => y.n === g); return n === null ? '' : `${Math.max(0, n)} of ${x.limit} ${W('left', 'left')}`; };
  const pay = i => (/\d/.test(i.s || '') ? i.s : i.a || '').replace(/ (P\.?A\.?|per year|\/ ?year)$/i, ''), when = i => i.d ? ago(i.d) : fresh(i) ? 'new' : '';
  /* ---------- looks ---------- */
  /* every list has its own colour; a name has its logo from the settings, or its first letters in a colour of its own */
  const hue = x => 'h' + Math.max(0, set.lists.findIndex(l => l.id === x)) % 4, seen = {};
  const logoOf = c => { const k = id4(c); if (!seen.all || seen.of !== set) { seen.of = set; seen.all = Object.fromEntries(Object.entries(set.logos || {}).map(([n, v]) => [id4(n), v])); } return seen.all[k]; };
  function logo(c, g = '') {
    const v = logoOf(g || c) || logoOf(c), name = String(g || c || '?').trim(), ok = v && /^[0-9a-f]{6}$/i.test(v[0]), dark = ok && [0, 2, 4].reduce((t, n, i) => t + parseInt(v[0].slice(n, n + 2), 16) * [.3, .59, .11][i], 0) > 185;
    if (ok && /^[\w\s.,-]+$/.test(v[1] || '')) return `<i class="logo" aria-hidden="true" style="background:#${v[0]};color:${dark ? '#072d59' : '#fff'}"><svg viewBox="0 0 24 24" fill="currentColor"><path d="${v[1]}"/></svg></i>`;
    const two = name.replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => [...w][0]).join('').toUpperCase() || '?', n = [...id4(name)].reduce((t, x) => (t * 31 + x.charCodeAt(0)) % 997, 7) % 8;
    return `<i class="logo m${n}" aria-hidden="true"${ok ? ` style="background:#${v[0]};color:${dark ? '#072d59' : '#fff'}"` : ''}>${esc(two)}</i>`;
  }
  const ICON = { home: 'M4 11l8-7 8 7v9h-6v-6h-4v6H4z', star: 'M12 3l2.7 5.8 6.3.8-4.600 4.400 1.200 6.300L12 17.200 6.400 20.300l1.200-6.300L3 9.600l6.300-.8z', all: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5', talk: 'M4 5h16v11H10l-5 4v-4H4z', file: 'M14 3H6v18h12V7zM14 3v4h4M9 12h6M9 16h6', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.500 2' };
  const icon = k => `<svg class="ic" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON[k]}"/></svg>`;
  const sec = (h, label, body) => `<section class="sec ${h}"><h2>${esc(label)}</h2>${rows(body)}</section>`;
  const row = (i, sub = line(i.c, i.p), end = when(i)) => `<li><a href="#${i.k}">${logo(i.c, i.g)}<span><b>${esc(i.t)}</b><small>${[sub, esc(pay(i))].filter(Boolean).join(' · ')}</small></span>${end && `<em>${esc(end)}</em>`}</a></li>`;
  const rows = h => `<ul class="rows">${h}</ul>`;
  const noteRow = n => `<li><a href="#${n.id}">${logo(n.c)}<span><b>${esc(n.name || n.c)}</b><small>${line(n.name && n.c, n.step, n.role)}</small></span>${live(n) && n.on ? `<em${due(n) ? ' class="late"' : ''}>${day(n.on)}</em>` : ''}</a></li>`;

  /* ---------- pages ---------- */
  /* The day's list: a few from each list, the best first, not all from one name. It is saved, so it is the same on every device and doesn't grow while you work */
  const plan = () => (B.plan && B.plan.d === iso() ? B.plan.k.split(',') : []).filter(Boolean).map(item).filter((i, n, a) => i && a.indexOf(i) === n && (mark(i) || !B.mute[id4(i.c)]));
  function pick(n, have) {
    const daily = set.lists.reduce((t, l) => t + (l.daily || 0), 0) || 1, out = [], count = {}; for (const i of have) count[id4(i.c)] = (count[id4(i.c)] || 0) + 1;
    for (const l of set.lists) {
      let room = Math.round((l.daily || 0) * n / daily);
      for (const i of open(l.id).sort(best)) { const c = id4(i.c); if (room < 1) break; if (have.includes(i) || i.c && (count[c] || 0) >= (l.each || 1) || i.g && left(i.g) !== null && left(i.g) <= (count[c] || 0)) continue; count[c] = (count[c] || 0) + 1; out.push(i); room--; }
    }
    return out;
  }
  async function grow(n) {
    const have = plan(), more = pick(n, have); if (!more.length) return 0;
    B.plan = { d: iso(), k: [...have, ...more].map(i => i.k).join(','), at: Date.now() }; call('POST', { op: 'plan', d: B.plan.d, list: B.plan.k }).catch(() => {}); return more.length;
  }
  /* what fits has changed: today keeps what is done and picks the rest again */
  async function repick() { const have = plan().filter(mark); B.plan = { d: iso(), k: have.map(i => i.k).join(','), at: Date.now() }; await grow(Math.max(0, total() - have.length)); }
  const total = () => Math.min(60, Math.max(3, +B.keys[set.perday] || set.lists.reduce((t, l) => t + (l.daily || 0), 0) || 15));
  const next = () => plan().filter(i => !mark(i)).sort((a, b) => order(a) - order(b) || best(a, b))[0];
  function today() {
    if (!plan().length) grow(total());
    const all = plan(), todo = all.filter(i => !mark(i)), done = all.length - todo.length, d = notes().filter(due).sort((a, b) => a.on.localeCompare(b.on)), to = next();
    const late = open(set.groupList).filter(i => i.n > ((B.plan || {}).at || Date.now()) && i.score > 0 && !all.includes(i)).sort(best).slice(0, 3);
    const parts = set.lists.map(l => { const t = todo.filter(i => i.x === l.id).sort(best); return t.length ? sec(hue(l.id), l.label, t.map(i => row(i)).join('')) : ''; });
    return `<div class="head"><h1>${esc(W('new', 'Today'))}</h1><span class="mute">${!all.length ? '' : to ? `${done} of ${all.length} done` : 'All done'}</span>${to ? `<a class="btn start" href="#${to.k}">${done ? 'Carry on' : 'Start'}</a>` : all.length ? '<button class="btn ghost" data-more>Give me more</button>' : ''}</div>${finder()}
      ${all.length ? `<div class="bar" aria-hidden="true">${all.slice().sort((a, b) => order(a) - order(b)).map(i => `<i class="${hue(i.x)}${mark(i) ? ' on' : ''}"></i>`).join('')}</div>` : '<p class="mute">Nothing to go through right now.</p>'}
      ${d.length ? sec('hd', W('due', 'Due'), d.map(noteRow).join('')) : ''}${late.length ? sec('hn', 'Just in', late.map(i => row(i)).join('')) : ''}${parts.join('')}<p class="foot"><a class="lnk" href="#add">Add a link</a><a class="lnk" href="#setup">Settings</a></p>`;
  }
  const order = i => set.lists.findIndex(l => l.id === i.x);
  const groupsOf = l => {
    const all = open(l.id).sort(best), by = g => all.filter(i => i.g === g);
    return (set.groups || []).map(g => ({ g, r: by(g.n) })).filter(x => showAll || x.r.length).sort((a, b) => (b.r[0]?.score ?? -99) - (a.r[0]?.score ?? -99) || a.g.n.localeCompare(b.g.n));
  };
  function groupList(l) {
    const names = groupsOf(l);
    return `<h1>${esc(l.label)}</h1>${finder()}<div class="chips"><button data-all="" aria-pressed="${!showAll}">Open now</button><button data-all="1" aria-pressed="${showAll}">${esc(W('groups', 'All names'))}</button></div>${names.length ? rows(names.map(({ g, r }) => { const p = notes().filter(n => n.c === g.n).length, nu = r.some(fresh); return `<li><a href="#g-${encodeURIComponent(g.n)}">${logo(g.n)}<span><b>${esc(g.n)}</b><small>${r.length ? line(r[0].t, r.length > 1 && `${r.length - 1} more`) : esc(watch(g.n).join(', ') || W('far', 'not watched'))}${p || limit(g.n) ? `<br>${line(p && `${p} ${p === 1 ? 'person' : 'people'}`, limit(g.n))}` : ''}</small></span>${nu ? `<em>new</em>` : ''}</a></li>`; }).join('')) : '<p class="mute">Nothing open right now.</p>'}`;
  }
  function group(name) {
    const g = (set.groups || []).some(x => x.n === name), c = id4(name), l = g && list(set.groupList), all = ITEMS.filter(i => g ? i.g === name : id4(i.c) === c).sort(best), p = notes().filter(n => n.c === name), todo = all.filter(i => !mark(i)), done = all.filter(mark);
    const back = g ? 'l-' + l.id : 'all';
    return `<a class="lnk up" href="#${back}">← ${esc(g ? l.label : W('browse', 'All'))}</a><div class="hero ${hue(g ? l.id : (all[0] || {}).x)}"><div class="top">${logo(name)}<div><h1>${esc(name)}</h1><p class="mute">${g ? line(`Watched on: ${watch(name).join(', ') || 'nothing yet'}`, limit(name)) : ''}</p></div></div></div>${todo.length ? rows(todo.slice(0, shown).map(i => row(i, line(i.p))).join('')) + (todo.length > shown ? '<button class="btn ghost big" data-next>Show more</button>' : '') : '<p class="mute">Nothing open right now.</p>'}${done.length ? `<h2>${esc(W('done', 'Done'))} or skipped</h2>${rows(done.slice(0, 20).map(i => row(i, line(i.p), mark(i) === 'a' ? W('done', 'Done') : 'skipped')).join(''))}` : ''}<div class="cols">${(set.look || []).length ? `<div class="box"><h2>${esc(W('look', 'Look yourself'))}</h2>${rows(set.look.map(x => `<li><a target="_blank" rel="noopener noreferrer" href="${safe(x.u.replace('{name}', encodeURIComponent(name)))}"><span><b>${esc(x.l)}</b></span><em>Open</em></a></li>`).join(''))}</div>` : ''}<div class="box">${people(name, p)}${g ? '' : hide(name)}</div></div>`;
  }
  const hide = c => !c ? '' : B.mute[id4(c)] ? `<p><button class="lnk" data-mute="" data-c="${esc(c)}">Show ${esc(c)} again</button></p>` : `<p><button class="lnk" data-mute="1" data-c="${esc(c)}">Hide everything from ${esc(c)}</button></p>`;
  /* ---------- everything else: search, and one line for each name ---------- */
  let which = '', firstFound = null;
  function found() {
    const q = words.toLowerCase().split(/[\s,]+/).filter(Boolean), ok = ITEMS.filter(i => (!which || i.x === which) && !mark(i) && !B.mute[id4(i.c)] && (!place || i.at.includes(place)) && q.every(w => hit(i, w))).sort(best), by = new Map();
    for (const i of ok) { const c = i.c && !q.length ? id4(i.c) : i.k; by.set(c, [...(by.get(c) || []), i]); }
    const l = [...by.values()]; firstFound = l[0] && l[0][0];
    return l.length ? `<ul class="rows">${l.slice(0, shown).map(r => `<li class="sw"><a href="#${r[0].k}">${logo(r[0].c, r[0].g)}<span><b>${esc(r[0].t)}</b><small>${line(r[0].c, towns(r[0].tn, place), pay(r[0]), when(r[0]), r.length > 1 && `${r.length - 1} more`)}</small></span></a><button class="lnk" data-skip="${r[0].k}" aria-label="${esc(W('skip', 'Skip') + ' ' + r[0].t)}">${esc(W('skip', 'Skip'))}</button></li>`).join('')}</ul>${l.length > shown ? '<button class="btn ghost big" data-next>Show more</button>' : ''}` : '<p class="mute">Nothing fits that.</p>';
  }
  function browse() {
    
    return `<h1>${esc(W('browse', 'All'))}</h1>${finder(1)}<div class="chips">${set.lists.map(l => `<button data-which="${which === l.id ? '' : esc(l.id)}" aria-pressed="${which === l.id}">${esc(l.label)}</button>`).join('')}<button class="clear" data-clear${which || place || words ? '' : ' hidden'}>Clear</button></div><div id="found">${found()}</div>`;
  }
  const people = (c, p, role = '') => `<h2>People</h2>${p.length ? rows(p.map(noteRow).join('')) : ''}<div class="two"><a class="btn ghost" href="#note?c=${encodeURIComponent(c)}&r=${encodeURIComponent(role)}">Add a person</a>${set.find ? `<a class="btn ghost" target="_blank" rel="noopener noreferrer" href="${safe(set.find.replace('{name}', encodeURIComponent(c)))}">Find people</a>` : ''}</div>`;
  const own = s => B.keys[s.k] ?? s.d ?? '';
  const filled = (s, i) => own(s).replace(/\{title\}/g, i.t || '').replace(/\{company\}/g, i.c || '').replace(/\{link\}/g, i.u || '');
  function card(i, l) {
    const v = mark(i), snips = (set.snips || []).filter(s => own(s) && (!s.lists || s.lists.includes(l.id))), lim = i.g ? limit(i.g) : '', says = i.w || [], told = says.some(w => w[0] === i.s || w[0] === i.a);
    const by = l.kind === 'groups' && set.hold && !v ? i.n + set.hold * 36e5 : 0;
    const chips = [i.p, told ? '' : pay(i) || i.s, i.d ? 'posted ' + ago(i.d) : 'found ' + ago(i.n), [i.f, ...Object.keys(i.also || {})].map(feedName).filter((x, n, a) => x && a.indexOf(x) === n).join(', '), lim].filter(Boolean);
    const empty = (set.snips || []).filter(s => !own(s) && (!s.lists || s.lists.includes(l.id))).length, more = l.kind === 'groups' ? ITEMS.filter(x => x !== i && x.g === i.g && !mark(x)).sort(best).slice(0, 4) : [];
    return `<div class="hero ${hue(l.id)}"><div class="top">${logo(i.c, i.g)}<div><h1 tabindex="-1">${esc(i.t)}</h1><p>${esc(i.c)}</p></div></div><div class="in"><ul class="facts">${says.map(w => `<li class="${w[1] < 0 ? 'no' : 'yes'}">${esc(w[0])}</li>`).join('')}${chips.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      ${by ? `<p class="ask">${icon('clock')}<span><b>${esc(W('ask', 'Ask someone first'))}</b> ${esc(W('by', 'Do it by'))} ${new Date(by).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}${by < Date.now() ? ' <span class="late">now</span>' : ''}</span></p>` : ''}
      <div class="two act">${v ? `<button class="btn ghost" data-undo="${i.k}">Undo</button>` : `<button class="btn ghost" data-skip="${i.k}">${esc(W('skip', 'Skip'))}</button>`}<a class="btn go" ${v ? '' : `data-go="${i.k}"`} href="${safe(i.u)}" target="_blank" rel="noopener noreferrer">${v ? 'Open again' : esc(W('go', 'Open'))}</a></div>
      ${v ? `<p class="mute">${v === 'a' ? esc(W('done', 'Done')) : 'Skipped'} ${ago(markedAt(i))}</p>` : `<button class="lnk" data-look="${i.k}">Just look</button>`}</div></div>
      <div class="cols">${snips.length || empty ? `<div class="box"><h2>Ready to paste</h2>${snips.map(s => `<div class="copy"><span>${esc(s.l)}</span><button class="lnk" data-copy="${esc(s.k)}" data-k="${i.k}">Copy</button></div>`).join('')}${empty ? '<a class="lnk" href="#setup">Add your answers</a>' : ''}</div>` : ''}<div class="box"><h2>${esc(W('files', 'Files'))}</h2>${B.files.length ? fileRows(B.files) : `<a class="lnk" href="#files">Add one</a>`}</div><div class="box">${l.kind === 'groups' ? people(i.c, notes().filter(n => n.c === i.c || n.c === i.g), i.t) : `${ITEMS.some(x => x !== i && i.c && !mark(x) && id4(x.c) === id4(i.c)) ? `<a class="lnk" style="margin-right:20px" href="#g-${encodeURIComponent(i.c)}">More from ${esc(i.c)}</a>` : ''}<a class="lnk" href="#note?c=${encodeURIComponent(i.c)}&r=${encodeURIComponent(i.t)}">${esc(W('talk', 'Add a note'))}</a>${hide(i.c)}`}</div></div>${more.length ? sec(hue(l.id), `More from ${i.g}`, more.map(x => row(x, line(x.p))).join('')) : ''}`;
  }
  const undo = i => last && last !== i && mark(last) ? `<p class="mute">The last one is ${mark(last) === 'a' ? `marked ${esc(W('done', 'Done').toLowerCase())}` : 'skipped'}. <button class="lnk" data-undo="${last.k}">Undo</button></p>` : '';
  const beside = i => i ? undo(i) + card(i, list(i.x) || set.lists[0]) : '';
  function one(i) {
    const l = list(i.x) || set.lists[0], day = from ? [] : plan(), at = day.indexOf(i), done = day.filter(mark).length;
    return `<div class="head up"><a class="lnk" href="#${from}">← ${esc(!from ? W('new', 'Today') : from === 'all' ? W('browse', 'All') : from.startsWith('g-') ? decodeURIComponent(from.slice(2)) : l.label)}</a>${at >= 0 ? `<span class="mute">${done + (mark(i) ? 0 : 1)} of ${day.length}</span>` : ''}</div>${beside(i)}`;
  }
  function talks() {
    const all = notes(), a = all.filter(live).sort((x, y) => (x.on || '9').localeCompare(y.on || '9')), z = all.filter(n => !live(n)).sort((x, y) => y.at - x.at);
    return `<div class="head"><h1>${esc(W('talks', 'Notes'))}</h1><a class="lnk" href="#note">Add</a></div>${a.length ? rows(a.map(noteRow).join('')) : `<p class="mute">${esc(W('notalks', 'Nothing here yet.'))}</p>`}${z.length ? `<h2>Closed</h2>${rows(z.map(noteRow).join(''))}` : ''}`;
  }
  function note(id, q) {
    const n = id ? B.notes[id] : { c: q.get('c') || '', role: q.get('r') || '', step: (set.steps || [])[0] || '', on: iso(set.again || 5) }; if (!n) return '';
    return `<button class="lnk up" data-back>← Back</button><h1>${id ? esc(n.name || n.c) : 'Add a person'}</h1>${id && n.u ? `<p><a class="lnk" href="${safe(n.u)}" target="_blank" rel="noopener noreferrer">Open profile</a></p>` : ''}<form id="note" data-id="${id || ''}">
      <label>${esc(W('group', 'Group'))}<input name="c" value="${esc(n.c)}" maxlength="80" required></label><label>Name<input name="name" value="${esc(n.name)}" maxlength="80"></label><label>${esc(W('role', 'About'))}<input name="role" value="${esc(n.role)}" maxlength="160"></label>
      <label>Where it stands<select name="step">${[...new Set([...(set.steps || []), n.step].filter(Boolean))].map(s => `<option${s === n.step ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label><label>Next date<input type="date" name="on" value="${esc(n.on)}"></label>
      <label>Link<input type="url" name="u" value="${esc(n.u)}" maxlength="600" placeholder="https://"></label><label>Notes<textarea name="txt" rows="4" maxlength="4000">${esc(n.txt)}</textarea></label><div class="two">${id ? '<button type="button" class="btn ghost" data-del>Delete</button>' : ''}<button class="btn">Save</button></div></form>`;
  }
  const canShare = (() => { try { return !!navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] }); } catch { return false; } })();
  const size = n => n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(1)} MB`;
  const fileRows = (l, del) => `<ul class="rows files">${l.map(f => `<li><div class="r"><i class="logo m${f.kind === 'pdf' ? 3 : 4}" aria-hidden="true">${f.kind === 'pdf' ? 'PDF' : 'DOC'}</i><span><b>${esc(f.name.replace(/\.\w+$/, ''))}</b><small>${size(f.size)} · added ${ago(f.at)}</small></span></div><div class="do"><button class="btn ghost" data-get="${f.id}">Download</button>${canShare ? `<button class="btn ghost" data-share="${f.id}">Share</button>` : ''}${del ? `<button class="lnk" data-unfile="${f.id}" aria-label="Delete ${esc(f.name)}">Delete</button>` : ''}</div></li>`).join('')}</ul>`;
  const shelf = () => show(`<div class="head"><h1>${esc(W('files', 'Files'))}</h1><label class="btn start pick">Add<input type="file" id="up" accept=".pdf,.doc,.docx"></label></div><div style="margin-top:12px">${B.files.length ? fileRows(B.files, true) : `<div class="box"><p class="mute">PDF or Word, up to 4 MB. Only you can open them.</p></div>`}</div>`, W('files', 'Files'));
  function add() {
    const s = shared || {}, all = [s.url, s.text, s.title].filter(Boolean).join(' '), u = (/https?:\/\/\S+/.exec(all) || [''])[0], t = (s.title || (s.text || '').replace(/https?:\/\/\S+/g, '')).trim().slice(0, 160); shared = null;
    show(`<button class="lnk" data-back>← Back</button><h1>Add a link</h1><form id="add"><label>Link<input type="url" name="u" required value="${esc(u)}" placeholder="https://"></label><label>Title<input name="t" required maxlength="160" value="${esc(t)}"></label><label>${esc(W('group', 'Group'))}<input name="c" maxlength="80"></label><label>City<input name="p" maxlength="120"></label>
      <label>List<select name="x">${set.lists.filter(l => l.kind === 'queue').map(l => `<option value="${esc(l.id)}">${esc(l.label)}</option>`).join('')}</select></label><div class="two"><button class="btn ghost" name="a" value="1">${esc(W('already', 'Already done'))}</button><button class="btn">Add to the list</button></div></form>`, 'Add');
  }
  function setup() {
    const st = B ? B.status : {}, names = B && B.set ? B.set.feeds : [];
    /* one line for each site, also when it is read in parts */
    const sum = (name, l) => { const add = k => l.reduce((n, s) => n + (s[k] || 0), 0), err = (l.find(s => s.err) || {}).err, needs = l.some(s => s.needs); return { name, err, needs, ok: add('ok'), n: add('n'), all: add('all'), lost: add('lost'), of: l.length, todo: l.filter(s => !s.ok && !s.err && !s.needs).length, bad: !!(err || needs) }; };
    show(`${B.set ? '<a class="lnk" href="#">← Back</a>' : ''}<h1>Settings</h1><div class="cols">${B.set ? `<form id="keys">${[...(set.ask || []).filter(a => a.top), ...(set.snips || []), ...(set.ask || []).filter(a => !a.top)].map(s => `<label>${esc(s.l)}${s.help ? `<small>${esc(s.help)}</small>` : ''}${s.long ? `<textarea name="${esc(s.k)}" rows="5">${esc(own(s))}</textarea>` : s.opts ? `<select name="${esc(s.k)}">${s.opts.map(x => `<option${x === own(s) ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>` : `<input${/^(month|number)$/.test(s.type) ? ` type="${s.type}"` : ''} name="${esc(s.k)}" value="${esc(own(s))}" autocomplete="off">`}</label>`).join('')}<button class="btn">Save</button></form><div>
      ${Object.keys(B.mute).length ? `<h2>Hidden</h2>${rows(Object.values(B.mute).sort().map(c => `<li><div class="r"><span><b>${esc(c)}</b></span><button class="lnk" data-mute="" data-c="${esc(c)}">Show again</button></div></li>`).join(''))}` : ''}
      <h2>Feeds</h2><p class="mute">${st._ran ? `Checked ${ago(st._ran)}.` : 'Not checked yet.'}${st._used ? ` ${st._used.n} paid searches used this month.` : ''}</p><button class="btn ghost" data-check>Check now</button>${rows([...new Set(names.map(f => f.name))].map(n => sum(n, names.filter(f => f.name === n).map(f => st[f.id] || {}))).sort((a, b) => b.bad - a.bad).map(s => `<li><div class="r"><span><b>${esc(s.name)}</b><small${s.err ? ' class="late"' : ''}>${s.needs ? 'Needs a key' : s.err ? `Not read: ${esc(s.err)}` : s.ok ? `${s.n} kept of ${s.all}${s.lost ? `, ${s.lost} ${s.lost === 1 ? 'page' : 'pages'} failed` : ''}${s.todo ? `, ${s.todo} of ${s.of} parts still to read` : ''}` : 'Not read yet'}</small></span></div></li>`).join(''))}
      ${B.mail.at || B.mail.note ? `<h2>Emails</h2>${B.mail.at ? `<p class="mute">Last one ${ago(B.mail.at)}</p>` : ''}${B.mail.note ? `<p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(B.mail.note)}</p>` : ''}` : ''}` : '<div><p class="mute">The board is empty. Choose its settings file to start.</p>'}
      <form id="file"><label>${B.set ? 'Replace the settings file' : 'Settings file'}<input type="file" accept=".json,application/json" required></label><button class="btn ${B.set ? 'ghost' : ''}">Upload</button></form></div></div>`, 'Settings');
  }

  function go() {
    if (!who || !B) return;
    const [h, q] = decodeURI(location.hash.slice(1)).split('?');
    const raw = location.hash.slice(1), named = raw.startsWith('g-') ? decodeURIComponent(raw.slice(2)) : '', isGroup = n => (set.groups || []).some(g => g.n === n), groups = 'l-' + set.groupList;
    const tab = x => x.startsWith('g-') ? isGroup(decodeURIComponent(x.slice(2))) ? groups : 'all' : x === groups || x === 'all' ? x : x.startsWith('l-') ? 'all' : x;
    const i = /^k[a-z0-9]{6,}$/.test(h) && B.set ? item(h) : null, n = /^t[a-z0-9]{6,}$/.test(h) && B.notes[h] ? h : '', cur = i ? tab(from) : n || h === 'note' || h === 'talks' ? 'talks' : /^(add|setup|files)$/.test(h) ? h : tab(/^k|^t/.test(h) ? '' : raw);
    nav.hidden = !B.set; if (B.set) nav.firstElementChild.innerHTML = '<a class="home" href="/" aria-label="The Metric Lens, home"><img src="/favicon.svg" alt="" width="32" height="32"></a>' + [['', W('new', 'Today'), 'home'], ...set.lists.filter(l => l.kind === 'groups').map(l => ['l-' + l.id, l.label, 'star']), ['all', W('browse', 'All'), 'all'], ['talks', W('talks', 'Notes'), 'talk'], ['files', W('files', 'Files'), 'file']].map(([id, t, ic]) => `<a href="#${id}"${cur === id ? ' aria-current="page"' : ''}>${icon(ic)}${esc(t)}</a>`).join('');
    if (!B.set || h === 'setup') return setup(); if (h === 'add') return add(); if (h === 'files') return shelf();
    const two = roomy.matches, name = W('talks', 'Notes');
    if (cur === 'talks') {
      const q = new URLSearchParams(raw.split('?')[1]), form = n || h === 'note' ? note(n, q) : ''; if (!two) return show(form || talks(), name);
      const k = n || (h === 'note' ? '' : (notes().filter(live).sort((x, y) => (x.on || '9').localeCompare(y.on || '9'))[0] || {}).id || ''); return show(talks(), name, form || note(k, q), k);
    }
    if (!i) from = raw.startsWith('g-') ? raw : cur === groups || cur === 'all' ? cur : '';
    if (!two) return i ? show(one(i), i.t) : named ? show(group(named), named) : cur === groups ? show(groupList(list(set.groupList)), list(set.groupList).label) : cur === 'all' ? show(browse(), W('browse', 'All')) : show(today());
    /* side by side: the list of this tab, and what is open in it or its first */
    if (cur === groups) {
      const l = list(set.groupList), g = named || (i && from.startsWith('g-') ? decodeURIComponent(from.slice(2)) : '') || (groupsOf(l)[0] || { g: {} }).g.n; if (g && !i) from = 'g-' + encodeURIComponent(g);
      return show(groupList(l), i ? i.t : g || l.label, i ? one(i) : g ? group(g) : '', 'g-' + encodeURIComponent(g || ''));
    }
    const left = cur === 'all' ? browse() : today(), x = i || (cur === 'all' ? firstFound : next());
    show(left, i ? i.t : named || (cur === 'all' ? W('browse', 'All') : ''), named ? group(named) : i && from.startsWith('g-') ? one(i) : beside(x), x && !named ? x.k : '');
  }
  const top = () => { go(); scrollTo(0, 0); }; 
  async function put(i, v) {
    const was = { ...B.marks }, ks = i.ks.slice(0, 20); for (const k of ks) if (v) B.marks[k] = { v, at: Date.now(), g: k === ks[0] ? i.g || '' : '' }; else delete B.marks[k]; last = v ? i : null;
    try { await call('POST', { op: 'mark', k: ks, v, g: i.g || '' }); } catch { B.marks = was; last = null; go(); toast('That wasn\'t saved. Check your internet.'); }
  }
  /* on to the next one of today, or back to where it was opened */
  const after = i => {
    const n = from ? null : next(), near = i && from === 'all' && roomy.matches ? [...app.querySelectorAll('.list .rows a')].map(a => a.hash.slice(1)) : [], at = i ? near.indexOf(i.k) : -1, to = at >= 0 && (near[at + 1] || near[at - 1]) || from || (n ? n.k : '');
    if (location.hash.slice(1) !== to) history.replaceState(null, '', '#' + to); top();
  };
  /* the results changed: the first one is what shows beside them */
  const again = () => { if (/^#k/.test(location.hash)) history.replaceState(null, '', '#all'); from = 'all'; };
  const results = () => { const h = location.hash, g = decodeURIComponent(h.slice(3)); if (h.startsWith('#l-') || h.startsWith('#g-') && (set.groups || []).some(x => x.n === g)) which = set.groupList; if (h !== '#all') history.pushState(null, '', '#all'); shown = 30; top(); };
  app.addEventListener('click', async e => {
    const b = e.target.closest('button,a'); if (!b) return; const d = b.dataset;
    /* the link itself opens in a new tab; here the next one comes up */
    if ('go' in d) { const i = item(d.go); setTimeout(() => { put(i, 'a'); after(i); }, 50); }
    else if ('skip' in d) { const i = item(d.skip), y = scrollY; put(i, 'x'); if (b.closest('#found') && !roomy.matches) { $('#found').innerHTML = found(); scrollTo(0, y); } else if (b.closest('#found') && location.hash !== '#' + i.k) { go(); scrollTo(0, y); } else after(i); }
    else if ('undo' in d) { const i = item(d.undo); await put(i, ''); location.hash === '#' + i.k ? go() : location.hash = i.k; }
    else if ('look' in d) window.open(item(d.look).u, '_blank', 'noopener,noreferrer');
    else if ('copy' in d) { const s = set.snips.find(x => x.k === d.copy); try { await navigator.clipboard.writeText(filled(s, item(d.k))); b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1500); } catch { toast('Copying is blocked in this browser.'); } }
    else if ('all' in d) { showAll = !!d.all; go(); } else if ('seek' in d) { e.preventDefault(); results(); const q = $('#q'); q.focus(); q.setSelectionRange(9999, 9999); } else if ('clear' in d) { which = place = words = ''; shown = 30; again(); go(); } else if ('which' in d) { which = d.which; shown = 30; again(); go(); }
    else if ('next' in d) { const y = scrollY; shown += 30; if ($('#found')) $('#found').innerHTML = found(); else go(); scrollTo(0, y); }
    else if ('more' in d) { if (await grow(10)) top(); else toast('There is nothing left that fits.'); }
    else if ('mute' in d) { const c = d.c, k = id4(c), on = !!d.mute; if (on) B.mute[k] = c; else delete B.mute[k]; call('POST', { op: 'mute', k, c: on ? c : '' }).catch(() => toast('That wasn\'t saved. Check your internet.')); toast(on ? `${c} is hidden` : `${c} is back`); if (on) after(); else go(); }
    else if ('get' in d || 'share' in d) {
      const f = B.files.find(x => x.id === (d.get || d.share)), was = b.textContent; b.disabled = true;
      try {
        const x = await fetched(f);
        if ('share' in d) await navigator.share({ files: [x] });
        else { const a = document.createElement('a'), u = URL.createObjectURL(x); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 6e4); }
      } catch (x) { if (x.name === 'NotAllowedError') toast('It\'s ready. Tap Share again.'); else if (x.name !== 'AbortError') toast('That didn\'t work. Please try again.'); }
      b.disabled = false; b.textContent = was;
    }
    else if ('unfile' in d) { if (b.textContent !== 'Tap again') { b.textContent = 'Tap again'; return; } try { await call('POST', { op: 'unfile', id: d.unfile }); B.files = B.files.filter(f => f.id !== d.unfile); delete kept[d.unfile]; go(); } catch { toast('That didn\'t work. Please try again.'); } }
    else if ('back' in d) history.length > 1 ? history.back() : (location.hash = '');
    else if ('del' in d) { const id = $('#note').dataset.id; if (b.textContent !== 'Tap again to delete') { b.textContent = 'Tap again to delete'; return; } try { await call('POST', { op: 'drop', id }); delete B.notes[id]; location.hash = 'talks'; } catch { toast('That didn\'t work. Please try again.'); } }
    else if ('check' in d) { b.disabled = true; b.textContent = 'Checking…'; try { const r = await call('POST', { op: 'check' }); await load(); toast(`${r.fresh} new`); } catch { b.disabled = false; b.textContent = 'Check now'; toast('That didn\'t work. Please try again.'); } }
  });
  app.addEventListener('input', e => { if (e.target.id === 'q') { words = e.target.value; shown = 30; again(); $('#found').innerHTML = found(); $('[data-clear]').hidden = !(words || place || which); if ($('.side')) { $('.side').innerHTML = beside(firstFound); lit(firstFound ? firstFound.k : ''); } } });
  app.addEventListener('change', async e => {
    if (e.target.id === 'at') { place = e.target.value; again(); return results(); }
    if (e.target.id !== 'up' || !e.target.files[0]) return; const f = e.target.files[0]; if (f.size > 4e6) { toast('That file is over 4 MB.'); e.target.value = ''; return; }
    toast('Saving…'); e.target.disabled = true;
    try {
      const r = await fetch('/api/board?file=new', { method: 'POST', headers: { authorization: 'Bearer ' + await tmlAuth.token(), 'content-type': 'application/octet-stream', 'x-name': encodeURIComponent(f.name) }, body: f }), o = await r.json(); if (!r.ok) throw { code: o.error };
      B.files.unshift(o.file); toast('Saved'); if (location.hash === '#files') go();
    } catch (x) { toast(x.code === 'kind' ? 'Only PDF and Word files work here.' : x.code === 'many' ? 'That\'s the most it can hold. Delete one first.' : 'That didn\'t work. Please try again.'); e.target.disabled = false; e.target.value = ''; }
  });
  app.addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, v = Object.fromEntries(new FormData(f)), b = e.submitter; if (b) b.disabled = true;
    try {
      if (f.id === 'note') { const id = f.dataset.id || 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); await call('POST', { op: 'note', id, note: v }); B.notes[id] = { ...v, at: Date.now() }; f.dataset.id ? location.hash = 'talks' : history.back(); toast('Saved'); }
      else if (f.id === 'add') { const { item: i } = await call('POST', { op: 'add', item: v }); if (!item(i.k)) { B.items.unshift(i); tidy(); } from = 'all'; if (b && b.name === 'a') { await put(item(i.k), 'a'); location.hash = ''; } else location.hash = i.k; }
      else if (f.id === 'keys') { await call('PUT', { keys: { ...B.keys, ...v } }); await load(); await repick(); toast('Saved'); }
      else if (f.id === 'file') { let s; try { s = JSON.parse(await $('input[type=file]', f).files[0].text()); } catch { throw { code: 'settings' }; } await call('PUT', { settings: s }); await load(); await repick(); toast('Uploaded. Tap Check now to fill it.'); }
    } catch (x) { toast(x.code === 'settings' ? 'This isn\'t a settings file for the board.' : x.code === 'item' ? 'It needs a title and a link.' : 'That didn\'t work. Please try again.'); }
    finally { if (b) b.disabled = false; }
  });
  const note2 = (p, btn = '') => { nav.hidden = true; show(`<h1>Private page</h1><p class="mute">${p}</p>${btn}`); };
  async function load() { B = await call('GET'); B.files ||= []; set = B.set || {}; if (B.set) tidy(); go(); }
  /* this login may open the board, so the site's account menu on this device shows the way here */
  const menu = () => { try { const h = JSON.parse(localStorage.getItem('tml-acct') || '{}'); localStorage.setItem('tml-acct', JSON.stringify({ ...h, n: who.name, e: who.email, a: 1 })); } catch {} };
  async function first() {
    await load(); menu(); since = B.seen || Date.now() - DAY;
    if (B.set) { const q = new URLSearchParams(location.search); if (q.has('url') || q.has('text')) { shared = Object.fromEntries(q); history.replaceState(null, '', '/board.html#add'); } go(); call('POST', { op: 'seen' }).catch(() => {}); }
  }
  roomy.addEventListener('change', () => { if (!$('form')) go(); });
  addEventListener('hashchange', () => { if (!/^#k/.test(location.hash)) shown = 30; top(); });
  /* back after a while: get what came in, unless something is being typed */
  let hid = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) hid = Date.now(); else if (B && B.set && hid && Date.now() - hid > 6e5 && !$('form')) load().catch(() => {}); });
  window.boardOffline = () => note2('This didn\'t load. Check your internet and try again.', '<button class="btn" onclick="location.reload()">Try again</button>');
  addEventListener('tml-auth-change', async e => {
    who = e.detail; B = null; set = {}; last = null;
    if (!who) { note2('There is nothing here for visitors.', '<button class="btn ghost" data-fpj-auth="in">Log in</button>'); return; }
    const me = who; try { await first(); } catch (x) { if (who === me) note2(x.code === 'closed' ? 'There is nothing here for this account.' : 'This didn\'t load. Please try again in a minute.', x.code === 'closed' ? '<button class="btn ghost" data-fpj-auth="out">Log out</button>' : '<button class="btn ghost" onclick="location.reload()">Try again</button>'); }
  });
})();
