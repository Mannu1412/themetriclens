/* The private board (/board.html): lists of links that come in from feeds, gone through one at a time, and short notes on people.
   This repo is public, so what it is for and every word about it come from the board's own settings, after a login check.
   settings used here: title, lists [{id, label, kind: 'groups' | 'queue', note}], words, groups [{n, limit, days}], places [{n, m}],
   steps, closed (steps that end a note), snips [{k, l, long, d: text to start with, lists}], ask [{k, l, help}], hold, again (days), find (address with {name}), look [{l, u}], budget */
(() => {
  const app = document.getElementById('app'), nav = document.getElementById('nav'), $ = (s, r = app) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const safe = u => /^https?:\/\//i.test(u || '') ? esc(u) : '#', DAY = 864e5;
  let who = null, B = null, set = {}, place = '', asList = false, showAll = false, last = null, since = 0, shared = null;

  async function call(method, body) {
    const r = await fetch('/api/board', { method, headers: { authorization: 'Bearer ' + await tmlAuth.token(), ...(body && { 'content-type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }) });
    const o = await r.json().catch(() => ({ error: 'server' })); if (!r.ok) throw Object.assign(new Error(o.error), { code: o.error }); return o;
  }
  const W = (k, or) => (set.words || {})[k] || or, toast = t => tmlAuth.toast(t);
  const iso = (n = 0) => { const d = new Date(Date.now() + n * DAY); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const show = (html, title, cls = '') => { app.className = cls; app.innerHTML = html; document.title = title || set.title || 'Private page'; };
  const ago = t => { const m = Math.max(0, Date.now() - t) / 6e4; return m < 60 ? `${Math.max(1, Math.round(m))} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : m < 2880 ? 'yesterday' : `${Math.floor(m / 1440)} days ago`; };
  const day = s => { const n = Math.round((Date.parse(s) - Date.parse(iso())) / DAY); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n < 0 ? `${-n} days late` : new Date(s + 'T12:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }); };

  const mark = i => (B.marks[i.k] || {}).v, open = x => B.items.filter(i => i.x === x && !mark(i)), list = id => set.lists.find(l => l.id === id), item = k => B.items.find(i => i.k === k);
  const notes = () => Object.entries(B.notes).map(([id, n]) => ({ id, ...n })), live = n => !(set.closed || []).includes(n.step), due = n => live(n) && n.on && n.on <= iso();
  const fresh = i => i.n > since, newest = (a, b) => (b.d || b.n) - (a.d || a.n) || b.n - a.n;
  const inPlace = i => { const p = (set.places || []).find(x => x.n === place); return !p || new RegExp(p.m, 'i').test(i.p || ''); };
  const line = (...l) => l.filter(Boolean).map(esc).join(' · ');
  const feedName = id => (B.set.feeds.find(f => f.id === id) || {}).name;
  const watch = g => [...new Set(B.set.feeds.filter(f => f.of.includes(g) && B.status[f.id]?.ok).map(f => f.name))];
  /* some names take only so many in a number of days */
  const left = g => { const x = (set.groups || []).find(y => y.n === g); return x && x.limit ? x.limit - Object.values(B.marks).filter(m => m.v === 'a' && m.g === g && m.at > Date.now() - (x.days || 30) * DAY).length : null; };
  const limit = g => { const n = left(g), x = (set.groups || []).find(y => y.n === g); return n === null ? '' : `${Math.max(0, n)} of ${x.limit} ${W('left', 'left')}`; };
  const row = (i, sub, end = '') => `<li><a href="#${i.k}"><span><b>${esc(i.t)}</b><small>${sub}</small></span>${end && `<em>${end}</em>`}</a></li>`;
  const rows = h => `<ul class="rows">${h}</ul>`;
  const noteRow = n => `<li><a href="#${n.id}"><span><b>${esc(n.name || n.c)}</b><small>${line(n.name && n.c, n.step, n.role)}</small></span>${live(n) && n.on ? `<em${due(n) ? ' class="late"' : ''}>${day(n.on)}</em>` : ''}</a></li>`;

  /* ---------- pages ---------- */
  function home() {
    const d = notes().filter(due).sort((a, b) => a.on.localeCompare(b.on));
    const parts = set.lists.map(l => {
      const all = open(l.id), n = all.filter(l.kind === 'groups' ? i => i.n > Date.now() - 7 * DAY : fresh).sort(newest);
      if (l.kind === 'groups') return `<h2>${esc(l.label)}</h2>${n.length ? rows(n.slice(0, 8).map(i => row(i, line(i.c, i.p), ago(i.d || i.n))).join('')) + (n.length > 8 ? `<a class="lnk" href="#l-${l.id}">See all ${n.length}</a>` : '') : `<p class="mute">Nothing new. <a href="#l-${l.id}">${all.length} open</a></p>`}`;
      return `<h2>${esc(l.label)}</h2>${rows(`<li><div class="r"><span><b>${all.length ? `${all.length} to go through` : 'All done'}</b><small>${n.length} new</small></span>${all.length ? `<a class="btn" href="#l-${l.id}">Start</a>` : ''}</div></li>`)}`;
    });
    show(`<div class="head"><h1>${esc(W('new', 'New'))}</h1><a class="lnk" href="#add">Add</a></div>${d.length ? `<h2 style="margin-top:0">Due</h2>${rows(d.map(noteRow).join(''))}` : ''}${parts.join('')}<p style="margin-top:26px"><a class="lnk" href="#setup">Settings</a></p>`);
  }
  function groupList(l) {
    const all = open(l.id).sort(newest), done = B.items.filter(i => i.x === l.id && mark(i) === 'a').sort(newest);
    const by = g => all.filter(i => i.g === g).length;
    const body = showAll
      ? rows([...(set.groups || [])].sort((a, b) => by(b.n) - by(a.n) || a.n.localeCompare(b.n)).map(g => { const p = notes().filter(n => n.c === g.n).length; return `<li><a href="#g-${encodeURIComponent(g.n)}"><span><b>${esc(g.n)}</b><small>${line(by(g.n) ? `${by(g.n)} open` : 'None open', watch(g.n).join(', ') || W('far', 'not watched'), p && `${p} ${p === 1 ? 'person' : 'people'}`, limit(g.n))}</small></span></a></li>`; }).join(''))
      : (all.length ? rows(all.map(i => row(i, line(i.c, i.p), fresh(i) ? 'new' : ago(i.d || i.n))).join('')) : '<p class="mute">Nothing open right now.</p>') + (done.length ? `<h2>${esc(W('done', 'Done'))}</h2>${rows(done.slice(0, 30).map(i => row(i, line(i.c, i.p))).join(''))}` : '');
    show(`<h1>${esc(l.label)}</h1><div class="chips"><button data-all="" aria-pressed="${!showAll}">Open now</button><button data-all="1" aria-pressed="${showAll}">${esc(W('groups', 'All names'))}</button></div>${body}`, l.label);
  }
  function group(name) {
    const l = list(set.groupList), all = B.items.filter(i => i.g === name), p = notes().filter(n => n.c === name);
    show(`<a class="lnk" href="#l-${l.id}">← ${esc(l.label)}</a><h1>${esc(name)}</h1><p class="mute">${line(`Watched on: ${watch(name).join(', ') || 'nothing yet'}`, limit(name))}</p>${all.length ? rows(all.sort(newest).map(i => row(i, line(i.p), mark(i) === 'a' ? esc(W('done', 'Done')) : mark(i) ? 'skipped' : ago(i.d || i.n))).join('')) : '<p class="mute">Nothing open right now.</p>'}${(set.look || []).length ? `<h2>${esc(W('look', 'Look yourself'))}</h2>${rows(set.look.map(x => `<li><a target="_blank" rel="noopener noreferrer" href="${safe(x.u.replace('{name}', encodeURIComponent(name)))}"><span><b>${esc(x.l)}</b></span><em>Open</em></a></li>`).join(''))}` : ''}${people(name, p)}`, name);
  }
  const people = (c, p, role = '') => `<h2>People</h2>${p.length ? rows(p.map(noteRow).join('')) : ''}<div class="two"><a class="btn ghost" href="#note?c=${encodeURIComponent(c)}&r=${encodeURIComponent(role)}">Add a person</a>${set.find ? `<a class="btn ghost" target="_blank" rel="noopener noreferrer" href="${safe(set.find.replace('{name}', encodeURIComponent(c)))}">Find people</a>` : ''}</div>`;
  const own = s => B.keys[s.k] ?? s.d ?? '';
  const filled = (s, i) => own(s).replace(/\{title\}/g, i.t || '').replace(/\{company\}/g, i.c || '').replace(/\{link\}/g, i.u || '');
  function card(i, l) {
    const v = mark(i), snips = (set.snips || []).filter(s => own(s) && (!s.lists || s.lists.includes(l.id))), lim = i.g ? limit(i.g) : '';
    const by = l.kind === 'groups' && set.hold && !v ? i.n + set.hold * 36e5 : 0;
    return `<h1 tabindex="-1">${esc(i.t)}</h1><p>${line(i.c, i.p)}<br><span class="mute">${line(i.s, i.d ? 'posted ' + ago(i.d) : 'found ' + ago(i.n), [i.f, ...Object.keys(i.also || {})].map(feedName).filter((x, n, a) => x && a.indexOf(x) === n).join(', '), lim)}</span></p>
      ${by ? `<div class="box"><h2>${esc(W('ask', 'Ask someone first'))}</h2><p class="mute">${esc(W('by', 'Do it by'))} ${new Date(by).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}${by < Date.now() ? ' <span class="late">now</span>' : ''}</p></div>` : ''}
      <div class="two">${v ? `<button class="btn ghost" data-undo="${i.k}">Undo</button>` : `<button class="btn ghost" data-skip="${i.k}">${esc(W('skip', 'Skip'))}</button>`}<a class="btn" ${v ? '' : `data-go="${i.k}"`} href="${safe(i.u)}" target="_blank" rel="noopener noreferrer">${v ? 'Open again' : esc(W('go', 'Open'))}</a></div>
      ${v ? `<p class="mute">${v === 'a' ? esc(W('done', 'Done')) : 'Skipped'} ${ago(B.marks[i.k].at)}</p>` : `<button class="lnk" data-look="${i.k}">Just look</button>`}
      ${snips.length ? `<div class="box"><h2>Ready to paste</h2>${snips.map(s => `<div class="copy"><span>${esc(s.l)}</span><button class="lnk" data-copy="${esc(s.k)}" data-k="${i.k}">Copy</button></div>`).join('')}</div>` : ''}
      ${l.kind === 'groups' ? people(i.c, notes().filter(n => n.c === i.c || n.c === i.g), i.t) : `<a class="lnk" href="#note?c=${encodeURIComponent(i.c)}&r=${encodeURIComponent(i.t)}">${esc(W('talk', 'Add a note'))}</a>`}`;
  }
  function queue(l, k) {
    const all = open(l.id).filter(inPlace).sort(newest), i = k ? item(k) : all[0];
    const places = (set.places || []).filter(p => B.items.some(x => x.x === l.id && !mark(x) && new RegExp(p.m, 'i').test(x.p || ''))), undo = last && mark(last) && last.x === l.id ? `<p class="mute">${esc(last.t)}: ${mark(last) === 'a' ? esc(W('done', 'Done')) : 'skipped'}. <button class="lnk" data-undo="${last.k}">Undo</button></p>` : '';
    const chips = places.length ? `<div class="chips"><button data-place="" aria-pressed="${!place}">All</button>${places.map(p => `<button data-place="${esc(p.n)}" aria-pressed="${place === p.n}">${esc(p.n)}</button>`).join('')}</div>` : '';
    const lines = rows(all.slice(0, 150).map(x => row(x, line(x.c, x.p), ago(x.d || x.n)).replace('<a ', `<a ${i && x.k === i.k ? 'aria-current="true" ' : ''}`)).join(''));
    const head = `<div class="head"><p class="mute" style="margin:0">${line(l.label, `${all.length} to go`, `${today(l.id)} ${W('done', 'done').toLowerCase()} today`)}</p>${all.length ? `<button class="lnk only" data-aslist>${asList ? 'One at a time' : 'See the list'}</button>` : ''}</div>`;
    if (!i) { show(`${head}${chips}${undo}<h1>All done</h1><p class="mute">${esc(l.note || 'New ones show up here as they come in.')}</p>`, l.label); return; }
    show(`${head}${chips}<div class="split"><div class="side"${asList && !k ? ' style="display:block"' : ''}>${lines}</div><div${asList && !k && innerWidth < 900 ? ' hidden' : ''}>${undo}${card(i, l)}</div></div>`, l.label, 'wide');
  }
  const today = x => B.items.filter(i => i.x === x && mark(i) === 'a' && B.marks[i.k].at > Date.parse(iso() + 'T00:00')).length;
  function one(k) { const i = item(k); if (!i) { home(); return; } const l = list(i.x) || set.lists[0]; if (l.kind === 'queue') { queue(l, k); return; } show(`<a class="lnk" href="#l-${l.id}">← ${esc(l.label)}</a>${card(i, l)}`, i.t); }
  function talks() {
    const all = notes(), a = all.filter(live).sort((x, y) => (x.on || '9').localeCompare(y.on || '9')), z = all.filter(n => !live(n)).sort((x, y) => y.at - x.at);
    show(`<div class="head"><h1>${esc(W('talks', 'Notes'))}</h1><a class="lnk" href="#note">Add</a></div>${a.length ? rows(a.map(noteRow).join('')) : `<p class="mute">${esc(W('notalks', 'Nothing here yet.'))}</p>`}${z.length ? `<h2>Closed</h2>${rows(z.map(noteRow).join(''))}` : ''}`, W('talks', 'Notes'));
  }
  function note(id, q) {
    const n = id ? B.notes[id] : { c: q.get('c') || '', role: q.get('r') || '', step: (set.steps || [])[0] || '', on: iso(set.again || 5) }; if (!n) { talks(); return; }
    show(`<button class="lnk" data-back>← Back</button><h1>${id ? esc(n.name || n.c) : 'Add a person'}</h1>${id && n.u ? `<p><a class="lnk" href="${safe(n.u)}" target="_blank" rel="noopener noreferrer">Open profile</a></p>` : ''}<form id="note" data-id="${id || ''}">
      <label>${esc(W('group', 'Group'))}<input name="c" value="${esc(n.c)}" maxlength="80" required></label><label>Name<input name="name" value="${esc(n.name)}" maxlength="80"></label><label>${esc(W('role', 'About'))}<input name="role" value="${esc(n.role)}" maxlength="160"></label>
      <label>Where it stands<select name="step">${[...new Set([...(set.steps || []), n.step].filter(Boolean))].map(s => `<option${s === n.step ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label><label>Next date<input type="date" name="on" value="${esc(n.on)}"></label>
      <label>Link<input type="url" name="u" value="${esc(n.u)}" maxlength="600" placeholder="https://"></label><label>Notes<textarea name="txt" rows="4" maxlength="4000">${esc(n.txt)}</textarea></label><div class="two">${id ? '<button type="button" class="btn ghost" data-del>Delete</button>' : ''}<button class="btn">Save</button></div></form>`, W('talks', 'Notes'));
  }
  function add() {
    const s = shared || {}, all = [s.url, s.text, s.title].filter(Boolean).join(' '), u = (/https?:\/\/\S+/.exec(all) || [''])[0], t = (s.title || (s.text || '').replace(/https?:\/\/\S+/g, '')).trim().slice(0, 160); shared = null;
    show(`<button class="lnk" data-back>← Back</button><h1>Add a link</h1><form id="add"><label>Link<input type="url" name="u" required value="${esc(u)}" placeholder="https://"></label><label>Title<input name="t" required maxlength="160" value="${esc(t)}"></label><label>${esc(W('group', 'Group'))}<input name="c" maxlength="80"></label><label>City<input name="p" maxlength="120"></label>
      <label>List<select name="x">${set.lists.filter(l => l.kind === 'queue').map(l => `<option value="${esc(l.id)}">${esc(l.label)}</option>`).join('')}</select></label><div class="two"><button class="btn ghost" name="a" value="1">${esc(W('already', 'Already done'))}</button><button class="btn">Add to the list</button></div></form>`, 'Add');
  }
  function setup() {
    const st = B ? B.status : {}, names = B && B.set ? B.set.feeds : [];
    /* one line for each site, also when it is read in parts */
    const sum = (name, l) => { const add = k => l.reduce((n, s) => n + (s[k] || 0), 0), err = (l.find(s => s.err) || {}).err, needs = l.some(s => s.needs); return { name, err, needs, ok: add('ok'), n: add('n'), all: add('all'), lost: add('lost'), of: l.length, todo: l.filter(s => !s.ok && !s.err && !s.needs).length, bad: !!(err || needs) }; };
    show(`${B.set ? '<a class="lnk" href="#">← Back</a>' : ''}<h1>Settings</h1>${B.set ? `<form id="keys">${[...(set.snips || []), ...(set.ask || [])].map(s => `<label>${esc(s.l)}${s.help ? `<small>${esc(s.help)}</small>` : ''}${s.long ? `<textarea name="${esc(s.k)}" rows="5">${esc(own(s))}</textarea>` : `<input name="${esc(s.k)}" value="${esc(own(s))}" autocomplete="off">`}</label>`).join('')}<button class="btn">Save</button></form>
      <h2>Feeds</h2><p class="mute">${st._ran ? `Checked ${ago(st._ran)}.` : 'Not checked yet.'}${st._used ? ` ${st._used.n} paid searches used this month.` : ''}</p><button class="btn ghost" data-check>Check now</button>${rows([...new Set(names.map(f => f.name))].map(n => sum(n, names.filter(f => f.name === n).map(f => st[f.id] || {}))).sort((a, b) => b.bad - a.bad).map(s => `<li><div class="r"><span><b>${esc(s.name)}</b><small${s.err ? ' class="late"' : ''}>${s.needs ? 'Needs a key' : s.err ? `Not read: ${esc(s.err)}` : s.ok ? `${s.n} kept of ${s.all}${s.lost ? `, ${s.lost} ${s.lost === 1 ? 'page' : 'pages'} failed` : ''}${s.todo ? `, ${s.todo} of ${s.of} parts still to read` : ''}` : 'Not read yet'}</small></span></div></li>`).join(''))}
      ${B.mail.at || B.mail.note ? `<h2>Emails</h2>${B.mail.at ? `<p class="mute">Last one ${ago(B.mail.at)}</p>` : ''}${B.mail.note ? `<p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(B.mail.note)}</p>` : ''}` : ''}` : '<p class="mute">The board is empty. Choose its settings file to start.</p>'}
      <form id="file"><label>${B.set ? 'Replace the settings file' : 'Settings file'}<input type="file" accept=".json,application/json" required></label><button class="btn ${B.set ? 'ghost' : ''}">Upload</button></form>`, 'Settings');
  }

  function go() {
    if (!who || !B) return;
    const [h, q] = decodeURI(location.hash.slice(1)).split('?');
    nav.hidden = !B.set; if (B.set) nav.firstElementChild.innerHTML = [['', W('new', 'New')], ...set.lists.map(l => ['l-' + l.id, l.label]), ['talks', W('talks', 'Notes')]].map(([id, t]) => { const i = /^k/.test(h) && item(h), at = i ? 'l-' + i.x : /^g-/.test(h) ? 'l-' + set.groupList : /^(t[a-z0-9]{6,}|note)$/.test(h) ? 'talks' : h; return `<a href="#${id}"${at === id ? ' aria-current="page"' : ''}>${esc(t)}</a>`; }).join('');
    const l = h.startsWith('l-') && B.set && list(h.slice(2));
    if (!B.set || h === 'setup') setup(); else if (l) l.kind === 'groups' ? groupList(l) : queue(l); else if (h.startsWith('g-')) group(decodeURIComponent(location.hash.slice(3))); else if (h === 'talks') talks();
    else if (h === 'note') note('', new URLSearchParams(location.hash.split('?')[1])); else if (/^t[a-z0-9]{6,}$/.test(h)) note(h); else if (h === 'add') add(); else if (/^k[a-z0-9]{6,}$/.test(h)) one(h); else home();
  }
  const top = () => { go(); scrollTo(0, 0); };
  async function put(i, v) {
    const was = B.marks[i.k]; if (v) B.marks[i.k] = { v, at: Date.now(), g: i.g || '' }; else delete B.marks[i.k]; last = v ? i : null;
    try { await call('POST', { op: 'mark', k: i.k, v, g: i.g || '' }); } catch { if (was) B.marks[i.k] = was; else delete B.marks[i.k]; last = null; go(); toast('That wasn\'t saved. Check your internet.'); }
  }
  const after = i => { const l = list(i.x); if (l && l.kind === 'queue') { if (location.hash.slice(1) !== 'l-' + l.id) history.replaceState(null, '', '#l-' + l.id); } top(); };
  app.addEventListener('click', async e => {
    const b = e.target.closest('button,a'); if (!b) return; const d = b.dataset;
    /* the link itself opens in a new tab; here the next one comes up */
    if ('go' in d) { const i = item(d.go); setTimeout(() => { put(i, 'a'); after(i); }, 50); }
    else if ('skip' in d) { const i = item(d.skip); put(i, 'x'); after(i); }
    else if ('undo' in d) { const i = item(d.undo); await put(i, ''); location.hash === '#' + i.k ? go() : location.hash = i.k; }
    else if ('look' in d) window.open(item(d.look).u, '_blank', 'noopener,noreferrer');
    else if ('copy' in d) { const s = set.snips.find(x => x.k === d.copy); try { await navigator.clipboard.writeText(filled(s, item(d.k))); b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1500); } catch { toast('Copying is blocked in this browser.'); } }
    else if ('all' in d) { showAll = !!d.all; go(); } else if ('place' in d) { place = d.place; top(); } else if ('aslist' in d) { asList = !asList; if (/^#k/.test(location.hash)) location.hash = 'l-' + item(location.hash.slice(1)).x; else go(); }
    else if ('back' in d) history.length > 1 ? history.back() : (location.hash = '');
    else if ('del' in d) { const id = $('#note').dataset.id; if (b.textContent !== 'Tap again to delete') { b.textContent = 'Tap again to delete'; return; } try { await call('POST', { op: 'drop', id }); delete B.notes[id]; location.hash = 'talks'; } catch { toast('That didn\'t work. Please try again.'); } }
    else if ('check' in d) { b.disabled = true; b.textContent = 'Checking…'; try { const r = await call('POST', { op: 'check' }); await load(); toast(`${r.fresh} new`); } catch { b.disabled = false; b.textContent = 'Check now'; toast('That didn\'t work. Please try again.'); } }
  });
  app.addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, v = Object.fromEntries(new FormData(f)), b = e.submitter; if (b) b.disabled = true;
    try {
      if (f.id === 'note') { const id = f.dataset.id || 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); await call('POST', { op: 'note', id, note: v }); B.notes[id] = { ...v, at: Date.now() }; f.dataset.id ? location.hash = 'talks' : history.back(); toast('Saved'); }
      else if (f.id === 'add') { const { item: i } = await call('POST', { op: 'add', item: v }); if (!item(i.k)) B.items.unshift(i); if (b && b.name === 'a') { await put(i, 'a'); location.hash = 'l-' + i.x; } else location.hash = i.k; }
      else if (f.id === 'keys') { await call('PUT', { keys: { ...B.keys, ...v } }); B.keys = { ...B.keys, ...v }; toast('Saved'); }
      else if (f.id === 'file') { let s; try { s = JSON.parse(await $('input[type=file]', f).files[0].text()); } catch { throw { code: 'settings' }; } await call('PUT', { settings: s }); await load(); toast('Uploaded. Tap Check now to fill it.'); }
    } catch (x) { toast(x.code === 'settings' ? 'This isn\'t a settings file for the board.' : x.code === 'item' ? 'It needs a title and a link.' : 'That didn\'t work. Please try again.'); }
    finally { if (b) b.disabled = false; }
  });
  const note2 = (p, btn = '') => { nav.hidden = true; show(`<h1>Private page</h1><p class="mute">${p}</p>${btn}`); };
  async function load() { B = await call('GET'); set = B.set || {}; go(); }
  /* this login may open the board, so the site's account menu on this device shows the way here */
  const menu = () => { try { const h = JSON.parse(localStorage.getItem('tml-acct') || '{}'); localStorage.setItem('tml-acct', JSON.stringify({ ...h, n: who.name, e: who.email, a: 1 })); } catch {} };
  async function first() {
    await load(); menu(); since = B.seen || Date.now() - DAY;
    if (B.set) { const q = new URLSearchParams(location.search); if (q.has('url') || q.has('text')) { shared = Object.fromEntries(q); history.replaceState(null, '', '/board.html#add'); } go(); call('POST', { op: 'seen' }).catch(() => {}); }
  }
  addEventListener('hashchange', top);
  /* back after a while: get what came in, unless something is being typed */
  let hid = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) hid = Date.now(); else if (B && B.set && hid && Date.now() - hid > 6e5 && !$('form')) load().catch(() => {}); });
  window.boardOffline = () => note2('This didn\'t load. Check your internet and try again.', '<button class="btn" onclick="location.reload()">Try again</button>');
  addEventListener('tml-auth-change', async e => {
    who = e.detail; B = null; set = {}; last = null;
    if (!who) { note2('There is nothing here for visitors.', '<button class="btn ghost" data-fpj-auth="in">Log in</button>'); return; }
    const me = who; try { await first(); } catch (x) { if (who === me) note2(x.code === 'closed' ? 'There is nothing here for this account.' : 'This didn\'t load. Please try again in a minute.', x.code === 'closed' ? '<button class="btn ghost" data-fpj-auth="out">Log out</button>' : '<button class="btn ghost" onclick="location.reload()">Try again</button>'); }
  });
})();
