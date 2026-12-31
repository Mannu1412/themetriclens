/* The player of the invite-only course (/invite.html). This repo is public, so no lesson is in it: they come from /api/invite
   after a login check, stay in memory, and are never saved on the device. The lessons use the same blocks as the technical
   skills course, so js/tsk/tsk.css (looks) and js/tsk/film.js (cartoons) are shared with it.
   state (saved in the account): done {lesson:1}  at {lesson: step}  txt {box: text}  seen/bad {question: times}  box {card: [level, day due]}  tests []
   plan '2027-01-04' (first day)  log [[day, what]] practice finished, for the ticks in the plan */
(() => {
  const app = document.getElementById('app'), out = document.getElementById('out');
  const $ = (s, r = app) => r.querySelector(s), $$ = (s, r = app) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const plain = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent; };
  const day = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; }, key = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h.toString(36); };
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const FACE = {
    M: '<svg viewBox="0 0 38 38" aria-hidden="true"><circle cx="19" cy="19" r="19" fill="#ff2e7e"/><path d="M8 34c1-8 5-11 11-11s10 3 11 11a19 19 0 0 1-22 0z" fill="#072d59"/><circle cx="19" cy="5" r="4" fill="#20160f"/><path d="M10 19c-1-9 4-13 9-13s10 4 9 13l-2 5H12z" fill="#20160f"/><ellipse cx="19" cy="17.5" rx="6.3" ry="7.6" fill="#c98a5b"/><path d="M12.5 15c1-5 5-6 6.5-6s5.5 1 6.5 6c-3-1-5-2-6.5-4-1.5 2-3.5 3-6.5 4z" fill="#20160f"/><circle cx="19" cy="12.8" r="1" fill="#e0156a"/><path d="M16.5 20.5q2.5 2 5 0" stroke="#5c2f18" fill="none"/></svg>',
    R: '<svg viewBox="0 0 38 38" aria-hidden="true"><circle cx="19" cy="19" r="19" fill="#8cc4de"/><path d="M7 33c1-7 5-10 12-10s11 3 12 10a19 19 0 0 1-24 0z" fill="#1f6fb0"/><ellipse cx="19" cy="17.5" rx="6.8" ry="8" fill="#a96c43"/><path d="M10.5 15.5C10 4 28 4 27.5 15.5z" fill="#ff2e7e"/><path d="M10.5 14.5h17v2h-17z" fill="#fff"/><path d="M16.5 21q2.5 2 5 0" stroke="#4d2411" fill="none"/></svg>',
    S: '<svg viewBox="0 0 38 38" aria-hidden="true"><circle cx="19" cy="19" r="19" fill="#d9d0f5"/><path d="M9.5 28C8 4 30 4 28.5 28z" fill="#4b2a18"/><path d="M8 34c1-8 5-10 11-10s10 2 11 10a19 19 0 0 1-22 0z" fill="#6650b8"/><ellipse cx="19" cy="17.5" rx="6.3" ry="7.6" fill="#dfa97c"/><path d="M12.5 15c1-6 12-6 13 0-3-1-5-2-7-4-1 2-3 3-6 4z" fill="#4b2a18"/><path d="M16.5 20.5q2.5 2 5 0" stroke="#7a2e22" fill="none"/></svg>',
    K: '<svg viewBox="0 0 38 38" aria-hidden="true"><circle cx="19" cy="19" r="19" fill="#ffd9a0"/><path d="M10 27C9 5 29 5 28 27z" fill="#3b3b46"/><path d="M8 34c1-8 5-10 11-10s10 2 11 10a19 19 0 0 1-22 0z" fill="#875510"/><ellipse cx="19" cy="17.5" rx="6.3" ry="7.6" fill="#c98a5b"/><path d="M12.5 15c1-6 12-6 13 0-4 0-9 0-13 0z" fill="#3b3b46"/><g fill="none" stroke="#072d59"><circle cx="16.3" cy="17.5" r="2.3"/><circle cx="21.7" cy="17.5" r="2.3"/></g><path d="M17 21.8h4" stroke="#5c2f18"/></svg>'
  };
  let course, state = {}, admin = false, emails = [], mods = {}, bank, who = null, saveT, dirty = false, token = '';

  async function call(method, q = '', body, last) {
    token = last && token || await tmlAuth.token();
    const r = await fetch('/api/invite' + q, { method, keepalive: !!last, headers: { authorization: 'Bearer ' + token, ...(body && { 'content-type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }) });
    const o = await r.json().catch(() => ({ error: 'server' }));
    if (!r.ok) throw Object.assign(new Error(o.error), { code: o.error });
    return o;
  }
  const send = last => { clearTimeout(saveT); if (!dirty || !who) return; dirty = false; call('POST', '', { state }, last).catch(() => { dirty = true; if (!last) tmlAuth.toast('Your progress wasn\'t saved. Check your internet.'); }); };
  const save = () => { dirty = true; clearTimeout(saveT); saveT = setTimeout(send, 800); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) send(true); });
  const put = (o, k, v) => { (state[o] = state[o] || {})[k] = v; save(); }, get = (o, k) => (state[o] || {})[k];

  const show = (html, title, cls = '') => { app.className = cls; app.innerHTML = html; document.title = (title ? plain(title) + ' · ' : '') + 'The Metric Lens'; };
  const top = () => { scrollTo(0, 0); const h = $('h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } };
  const note = (h, p, btn = '') => show(`<h1>${h}</h1><p class="lead">${p}</p>${btn}`);
  window.inviteOffline = () => note('This didn\'t load', 'Check your internet and try again.', '<button class="btn" onclick="location.reload()">Try again</button>');

  const all = () => course.modules.flatMap(m => m.lessons.map(l => ({ ...l, m: m.id }))), done = id => !!get('done', id);
  const log = what => { state.log = [...(state.log || []), [day(), what]].slice(-500); save(); };
  const back = '<p class="back"><a class="lnk" href="#">Back to the course</a></p>';

  /* ---------- the plan: the course file says what belongs to each day, the learner picks the first day ---------- */
  const iso = n => new Date(n * 864e5).toISOString().slice(0, 10), num = s => Date.parse(s) / 864e5;
  const date = (n, o = { weekday: 'long', day: 'numeric', month: 'long' }) => new Date(n * 864e5).toLocaleDateString('en-IN', { ...o, timeZone: 'UTC' });
  const NAME = { cards: 'Flashcards', mix: 'Mixed questions on what you know so far', mistakes: 'Your mistakes', free: 'Free, or catch up' };
  const MIN = { cards: 10, mix: 20, mistakes: 10, free: 0 };
  function plan() {
    if (!course.plan || !state.plan) return null;
    const first = num(state.plan), all_ = Object.fromEntries(all().map(l => [l.id, l])), used = {}, logs = state.log || [];
    const days = course.plan.weeks.flatMap((w, wi) => w.days.map((d, di) => {
      const n = first + wi * 7 + di;
      return { n, w: wi, note: d.n, items: d.i.map(id => {
        const l = all_[id], size = id.startsWith('test-') && +id.slice(5), m = id.startsWith('quiz-') && course.modules.find(x => x.id === id.slice(5));
        let ok = false;
        if (l) ok = done(id); else if (id === 'cards') ok = logs.some(x => x[0] === n && x[1] === id);
        else if (id !== 'free') { used[id] = (used[id] || 0) + 1; ok = logs.filter(x => x[1] === id).length >= used[id]; }
        return { id, ok, lesson: !!l, must: id !== 'cards' && id !== 'free', min: l ? l.min : size ? Math.round(size * PACE / 60) : m ? 10 : MIN[id],
          t: l ? l.t : size ? `Practice test, ${size} questions` : m ? `Quick test: ${m.t}` : NAME[id], href: size ? 'test' : id === 'free' ? '' : id };
      }) };
    }));
    const t = day(), late = days.filter(d => d.n < t).flatMap(d => d.items).filter(x => x.must && !x.ok);
    return { days, late, today: days.find(d => d.n === t), start: first, end: first + days.length, t };
  }
  const items = d => `<ol class="todo">${d.items.map(x => x.href ? `<li><a href="#${x.href}"><i class="tick${x.ok ? ' on' : ''}">${x.ok ? '✓' : ''}</i><span>${x.t}</span><small>${x.min} min</small></a></li>` : `<li class="off"><span>${x.t}</span></li>`).join('')}</ol>${d.note ? `<p class="mute">${d.note}</p>` : ''}`;
  const nextUp = P => { const d = P.today, open = d && d.items.find(x => x.href && !x.ok); return P.late[0] || open; };
  function planCard() {
    if (!course.plan) return '';
    const W = course.plan.weeks.length, P = plan(), t = day();
    if (!P) return `<div class="card plan"><h2>Finish it in ${W} weeks</h2><p>A few short lessons a day for five days, practice on the sixth, and the seventh is free.</p>${startForm(t + (8 - new Date(t * 864e5).getUTCDay()) % 7, 'Make my plan')}</div>`;
    const more = '<p class="more"><a href="#plan">See the whole plan</a></p>', d = P.today;
    if (t < P.start) return `<div class="card plan"><h2>You start on ${date(P.start)}</h2><p>This is your first day. You can begin earlier if you like.</p>${items(P.days[0])}${more}</div>`;
    const n = P.late.length, late = n ? `<p class="late">${n === 1 ? 'One thing is' : n + ' things are'} left from earlier days. <a href="#${P.late[0].href}">Start with ${P.late[0].t}</a></p>${n > 6 ? '<p><button class="btn ghost" data-shift>Move my plan by a week</button></p>' : ''}` : '';
    if (!d) return `<div class="card plan"><h2>${n ? 'Nearly there' : 'You finished the plan'}</h2>${late || '<p>Keep up the flashcards until the day itself.</p>'}${more}</div>`;
    const min = d.items.filter(x => !x.ok).reduce((s, x) => s + x.min, 0);
    return `<div class="card plan"><p class="mute">Week ${d.w + 1} of ${W}: ${course.plan.weeks[d.w].t}</p><h2>${date(d.n)}</h2>${late}${items(d)}${min ? `<p class="mute">About ${min} minutes${n ? ' for today' : ''}</p>` : d.items[0].href ? '<p><b>Done for today.</b></p>' : ''}${more}</div>`;
  }
  const startForm = (n, label) => `<form id="start"><label for="first">First day</label><div class="row"><input type="date" id="first" value="${iso(n)}" required><button class="btn">${label}</button></div><p class="mute">With a Monday, the free day is a Sunday.</p></form>`;
  function planPage() {
    if (!course.plan) { location.replace('#'); return; }
    const P = plan(), W = course.plan.weeks, now = P && Math.min(Math.max(Math.floor((P.t - P.start) / 7), 0), W.length - 1);
    if (!P) { show(`<h1>Your plan</h1>${planCard()}${back}`, 'Your plan'); return; }
    const s = { weekday: 'short', day: 'numeric', month: 'short' }, sh = { day: 'numeric', month: 'short' };
    show(`<h1>Your ${W.length}-week plan</h1><p class="lead">${date(P.start, { day: 'numeric', month: 'long' })} to ${date(P.end - 1, { day: 'numeric', month: 'long', year: 'numeric' })}. If your tests go well, book the exam for ${date(P.end)} or soon after.</p>
      ${W.map((w, i) => { const D = P.days.slice(i * 7, i * 7 + 7), must = D.flatMap(d => d.items).filter(x => x.must), k = must.filter(x => x.ok).length, all = k === must.length;
        return `<details class="card mod wk"${i === now ? ' open' : ''}><summary><i class="tick${all ? ' on' : ''}">${all ? '✓' : ''}</i><span><b>Week ${i + 1}: ${w.t}</b><small>${date(D[0].n, sh)} to ${date(D[6].n, sh)}. ${w.goal}</small></span></summary>${D.map(d => `<section${d.n === P.t ? ' class="now"' : ''}><h3>${date(d.n, s)}${d.n === P.t ? ' <small>Today</small>' : ''}</h3>${items(d)}</section>`).join('')}</details>`; }).join('')}
      <h2>Need more time?</h2><p>Move everything by a week, or choose another first day. What you've finished stays ticked.</p><p><button class="btn ghost" data-shift>Move my plan by a week</button></p>${startForm(P.start, 'Change the first day')}
      <p><button class="lnk" data-print>Print the plan</button></p>${back}`, 'Your plan');
  }
  const shift = () => { state.plan = iso(num(state.plan) + 7); save(); tmlAuth.toast('Your plan moved by a week.'); go(); };

  /* ---------- course page ---------- */
  function home() {
    if (!course) { show(`<h1>Invite-only course</h1><p class="lead">There are no lessons here yet.</p>${admin ? tools() : ''}`); return; }
    const l = all(), n = l.filter(x => done(x.id)).length, P = plan(), up = P && nextUp(P), next = l.find(x => !done(x.id)), open = next ? next.m : '';
    const part = d => d && course.domains ? `${esc(course.domains[d])}` : '';
    show(`<h1>${esc(course.title)}</h1><p class="lead">${esc(course.dek)}</p>
      <div class="bar" role="progressbar" aria-label="Lessons finished" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(100 * n / (l.length || 1))}"><i style="width:${100 * n / (l.length || 1)}%"></i></div>
      ${planCard()}<div class="row main">${next || up ? `<a class="btn" href="#${up ? up.href : next.id}">${n || get('at', (next || {}).id) ? 'Continue' : 'Start'}</a>` : '<a class="btn" href="#test">Take a practice test</a>'}
      <a class="btn ghost" href="#cards">Flashcards</a>${next ? '<a class="btn ghost" href="#test">Practice tests</a>' : ''}</div>
      ${course.modules.map((m, i) => { const k = m.lessons.filter(x => done(x.id)).length, first = m.d && (!i || course.modules[i - 1].d !== m.d);
        return `${first ? `<h2 class="dom">${part(m.d)}${course.weights && course.weights[m.d] ? ` <small>${course.weights[m.d]}% of the exam</small>` : ''}</h2>` : i && !m.d && course.modules[i - 1].d ? '<h2 class="dom">The last stretch</h2>' : ''}
        <details class="card mod"${m.id === open ? ' open' : ''}><summary><i class="tick${k === m.lessons.length ? ' on' : ''}">${k === m.lessons.length ? '✓' : ''}</i><span><b>${m.t}</b><small>${m.dek}</small></span></summary>
        <ol>${m.lessons.map(x => `<li><a href="#${x.id}"><i class="tick${done(x.id) ? ' on' : ''}">${done(x.id) ? '✓' : ''}</i><span>${x.t}</span><small>${x.min} min</small></a></li>`).join('')}</ol>
        ${m.quiz ? `<p class="mute more"><a href="#quiz-${m.id}">Quick test on this module</a></p>` : ''}${m.book ? `<p class="mute">In the study guide: chapter${/ /.test(m.book) ? 's' : ''} ${esc(m.book)}</p>` : ''}</details>`; }).join('')}
      ${course.exam ? `<h2>About the exam</h2><ul class="b">${course.exam.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${course.sources ? `<h2>Where this comes from</h2><ul class="b">${course.sources.map(([t, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a></li>`).join('')}</ul>` : ''}${admin ? tools() : ''}`, esc(course.title));
  }

  /* ---------- a lesson: steps, and in each step the blocks appear as they're finished ---------- */
  const GATE = new Set(['pick', 'multi', 'order', 'sort', 'spot', 'write']);
  const act = (t, d) => `<div class="tk-row"><button type="button" class="tk-act" ${d}>${t}</button></div>`, sayBox = '<div class="tk-say" role="status"></div>';
  const picks = (o, x = '') => `<div class="tk-picks">${shuffle(o.map((_, i) => i)).map(i => `<button type="button" data-i="${i}" ${x}>${o[i].t}</button>`).join('')}</div>`;
  const list = (t, a) => `<${t} class="tk-l">${a.map(x => `<li>${x}</li>`).join('')}</${t}>`;
  const B = {
    p: b => `<p>${b.h}</p>`, h: b => `<h3>${b.h}</h3>`, note: b => `<div class="tk-note">${b.h}</div>`, ul: b => list('ul', b.a), ol: b => list('ol', b.a),
    table: b => `<div class="tk-scroll tk-wraps tk-b" tabindex="0" role="region" aria-label="Table"><table><thead><tr>${b.r[0].map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${b.r.slice(1).map(r => `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,
    flow: b => `<ol class="steps">${b.a.map(x => `<li>${x}</li>`).join('')}</ol>`, big: b => `<div class="tk-bignum"><b>${b.n}</b>${b.h}</div>`,
    code: b => `<div class="tk-pre tk-b">${b.t ? `<b>${b.t}</b>` : ''}<pre>${b.h}</pre></div>`, film: () => '',
    pick: b => `<div class="tk-q">${b.q}</div>${picks(b.o)}${sayBox}`,
    multi: b => `<div class="tk-q">${b.q}</div>${picks(b.o, 'aria-pressed="false"')}${act('Check', 'data-check')}${sayBox}`,
    order: b => `<div class="tk-q">${b.q}</div><ol class="tk-ord"></ol>${act('Check the order', 'data-check')}${sayBox}`,
    sort: b => `<div class="tk-q">${b.q}</div><div class="tk-now"></div>${sayBox}<div class="tk-sorted"></div>`,
    spot: b => `<div class="tk-q">${b.q}</div><div class="tk-spot">${b.o.map((o, i) => `<button type="button" data-i="${i}">${o.t}</button>`).join('')}</div>${sayBox}`,
    write: (b, k) => `<div class="tk-q">${b.q}</div><textarea class="tk-ta" rows="5" aria-label="Your answer" placeholder="Type here">${esc(get('txt', k))}</textarea>${act('Compare with a sample answer', 'data-check')}${sayBox}`,
    do: (b, k) => `<div class="tk-q">${b.q}</div><div class="tk-ticks">${b.a.map((x, i) => `<label><input type="checkbox" data-i="${i}" ${(get('txt', k) || '').split(',').includes('' + i) ? 'checked' : ''}><span>${x}</span></label>`).join('')}</div>`
  };
  const say = (e, h, c = '') => { const s = $('.tk-say', e); s.className = 'tk-say ' + c; s.innerHTML = h.startsWith('<') ? h : `<p>${h}</p>`; };
  const U = {
    film: (e, b) => tskFilm.mount(e, b),
    pick: (e, b, k, ok) => $$('[data-i]', e).forEach(x => x.onclick = () => {
      const o = b.o[x.dataset.i]; $$('.wrong', e).forEach(y => y.classList.remove('wrong')); x.classList.add(o.ok ? 'right' : 'wrong');
      say(e, `<p class="tk-v">${o.ok ? '✓ Right' : '✗ Not quite'}</p><p>${o.f}</p>`, o.ok ? 'good' : 'bad');
      if (o.ok) { $$('[data-i]', e).forEach(y => { y.disabled = true; }); ok(); }
    }),
    multi: (e, b, k, ok) => {
      const bs = $$('[data-i]', e); bs.forEach(x => x.onclick = () => { x.classList.remove('wrong'); x.setAttribute('aria-pressed', x.classList.toggle('sel')); });
      $('[data-check]', e).onclick = () => {
        const sel = bs.filter(x => x.classList.contains('sel')), wr = sel.filter(x => !b.o[x.dataset.i].ok), left = b.o.filter(o => o.ok).length - sel.length + wr.length;
        if (!sel.length) return say(e, 'Tap the ones you think fit, then check.');
        bs.forEach(x => x.classList.toggle('wrong', wr.includes(x)));
        if (wr.length) return say(e, b.o[wr[0].dataset.i].f, 'bad');
        if (left) return say(e, left === 1 ? 'Those are right, and one more fits too.' : `Those are right, and ${left} more fit too.`, 'bad');
        bs.forEach(x => { x.disabled = true; if (b.o[x.dataset.i].ok) x.classList.add('right'); }); $('[data-check]', e).parentNode.remove();
        say(e, `<p class="tk-v">✓ All of them</p><ul>${b.o.filter(o => o.ok).map(o => `<li>${o.f}</li>`).join('')}</ul>`, 'good'); ok();
      };
    },
    order: (e, b, k, ok) => {
      const ol = $('.tk-ord', e); let o = shuffle(b.a.map((_, i) => i)), miss = 0, fin = false; if (o.every((x, i) => x === i)) o.reverse();
      const draw = mark => {
        ol.innerHTML = o.map((x, i) => `<li class="${mark ? x === i ? 'ok' : 'no' : ''}"><span>${b.a[x]}</span><button type="button" data-m="${i},-1" aria-label="Move up" ${!i || fin ? 'disabled' : ''}>↑</button><button type="button" data-m="${i},1" aria-label="Move down" ${i === o.length - 1 || fin ? 'disabled' : ''}>↓</button></li>`).join('');
        $$('button', ol).forEach(x => x.onclick = () => { const [i, d] = x.dataset.m.split(',').map(Number); [o[i], o[i + d]] = [o[i + d], o[i]]; draw(); const f = $(`[data-m="${i + d},${d}"]`, ol); (f.disabled ? $(`[data-m="${i + d},${-d}"]`, ol) : f).focus(); });
      }; draw();
      $('[data-check]', e).onclick = x => {
        const w = o.findIndex((y, i) => y !== i);
        if (w < 0) { fin = true; draw(1); x.target.parentNode.remove(); say(e, '✓ That\'s the order.', 'good'); return ok(); }
        draw(1); say(e, ++miss > 2 ? `The green ones are in place. Number ${w + 1} should be: ${b.a[w]}` : 'The green ones are in the right place. Move the others and check again.', 'bad');
      };
    },
    sort: (e, b, k, ok) => {
      let at = 0; const draw = () => {
        const n = $('.tk-now', e), x = b.a[at];
        n.innerHTML = x ? `<div class="tk-cnt"><b>${at + 1} of ${b.a.length}</b></div><div class="tk-sortc"><span>${x[0]}</span></div><div class="tk-sortb">${b.b.map((t, i) => `<button type="button" data-b="${i}">${t}</button>`).join('')}</div>` : '';
        $$('[data-b]', n).forEach(z => z.onclick = () => {
          if (+z.dataset.b !== x[1]) { z.disabled = true; return say(e, `✗ Not "${b.b[z.dataset.b]}". Try another.`, 'bad'); }
          say(e, `<p class="tk-prev">✓ ${x[0]}</p><p><b>${b.b[x[1]]}.</b> ${x[2] || ''}</p>`, 'good'); at++; draw(); if (at === b.a.length) ok(); else $('[data-b]', e).focus({ preventScroll: true });
        });
        $('.tk-sorted', e).innerHTML = b.b.map((t, i) => { const a = b.a.slice(0, at).filter(y => y[1] === i); return a.length ? `<div><b>${t}</b><ul>${a.map(y => `<li>${y[0]}</li>`).join('')}</ul></div>` : ''; }).join('');
      }; draw();
    },
    spot: (e, b, k, ok) => {
      let left = b.o.filter(o => o.ok).length; const bs = $$('[data-i]', e);
      bs.forEach(x => x.onclick = () => { const o = b.o[x.dataset.i]; x.disabled = true; x.classList.add(o.ok ? 'right' : 'wrong'); if (o.ok) left--; say(e, o.f + (o.ok && left ? ` <b>${left} more to find.</b>` : ''), o.ok ? 'good' : 'bad'); if (!left) { bs.forEach(y => { y.disabled = true; }); ok(); } });
    },
    write: (e, b, k, ok) => {
      const ta = $('textarea', e); ta.oninput = () => put('txt', k, ta.value.slice(0, 2000));
      $('[data-check]', e).onclick = x => {
        if (ta.value.trim().length < b.min) return say(e, 'Write a little more first. You learn more from comparing a real try.', 'bad');
        x.target.parentNode.remove(); say(e, `<p><b>One good answer:</b></p><p>${b.model}</p><p><b>Check yours:</b></p><div class="tk-ticks">${b.tick.map(t => `<label><input type="checkbox"><span>${t}</span></label>`).join('')}</div>`); ok();
      };
    },
    do: (e, b, k) => { const bx = $$('input', e); bx.forEach(x => x.onchange = () => put('txt', k, bx.filter(y => y.checked).map(y => y.dataset.i).join())); }
  };

  /* back on a step answered in this visit: put the right answers in again, so it looks the way it was left */
  const hit = (e, b) => b.o.forEach((o, i) => { if (o.ok) $(`[data-i="${i}"]`, e).click(); }), check = e => $('[data-check]', e).click();
  const REDO = { pick: hit, spot: hit, multi: (e, b) => { hit(e, b); check(e); }, sort: (e, b) => b.a.forEach(a => $(`[data-b="${a[1]}"]`, e).click()), write: e => check(e) };
  /* each step is its own place in the browser's history ({step, y: how far down}), so Back returns to the step, and the spot, someone was on.
     A step that was finished once shows everything and asks for nothing again */
  let here; const passed = new Set(), keep = o => history.replaceState({ ...history.state, ...o }, '');
  const reach = (L, n) => Math.min(n, L.steps.length - 1, done(L.id) ? 1e3 : get('at', L.id) || 0);
  document.addEventListener('click', () => { if (here && $('.ltop')) keep({ step: here.n, y: scrollY }); }, true);
  addEventListener('popstate', () => { const h = history.state; if (here && $('.ltop') && h && h.step != null && location.hash === '#' + here.a[0].id) step(...here.a, reach(here.a[0], h.step), false, h.y); });
  async function lesson(id) {
    const l = all(), at = l.findIndex(x => x.id === id), m = l[at] && l[at].m;
    if (!m) { location.replace('#'); return; }
    if (!mods[m]) { show('<p class="lead">Opening…</p>'); mods[m] = await call('GET', '?part=' + m); }
    if (location.hash.slice(1) !== id) return;
    const L = mods[m].lessons.find(y => y.id === id); if (!L) { location.replace('#'); return; }
    const h = history.state || {}; step(L, m, l, at, reach(L, h.step ?? (get('at', id) || 0)), true, h.y);
  }
  function step(L, m, l, at, n, first, y) {
    here = { a: [L, m, l, at], n }; keep({ step: n });
    const old = done(L.id) || n < (get('at', L.id) || 0), prev = l[at - 1], to = i => { if (i !== n) history.pushState({ step: i }, ''); step(L, m, l, at, i); };
    const bk = n ? '<button type="button" class="tk-prev" data-prev>Back</button>' : prev ? `<a class="tk-prev" href="#${prev.id}" data-end>Back to ${prev.n || prev.t}</a>` : '';
    const foots = h => { foot.innerHTML = h; const b = $('[data-prev]', foot); if (b) b.onclick = () => to(n - 1); };
    const s = L.steps[n], max = done(L.id) ? L.steps.length : Math.max(n, get('at', L.id) || 0), end = n === L.steps.length - 1;
    show(`<div class="ltop"><a class="lnk" href="#" aria-label="Back to the course">←</a><ol>${L.steps.map((x, i) => `<li><button type="button" data-s="${i}" class="${i === n ? 'now' : i < max ? 'was' : ''}" ${i > max ? 'disabled' : ''} aria-label="Step ${i + 1}: ${esc(plain(x.t))}"${i === n ? ' aria-current="step"' : ''}></button></li>`).join('')}</ol></div>
      ${n ? '' : `<p class="mute">${mods[m].t}</p><p class="ltitle">${L.n} ${L.t}</p><p class="goal">${L.goal}</p>`}<h1>${s.t}</h1>${s.p ? `<p class="lead">${s.p}</p>` : ''}<div class="tk-flow"></div><div class="tk-next tk-row"></div>`, L.t, 'tsk-room les');
    $$('[data-s]').forEach(x => x.onclick = () => to(+x.dataset.s));
    const flow = $('.tk-flow'), foot = $('.tk-next'); let i = 0, last = '';
    const run = () => {
      while (i < s.b.length) {
        const b = s.b[i], k = `${L.id}.${n}.${i}`; i++;
        if (b.k === 'c') {
          const [name, job] = (course.who || {})[b.w] || [b.w, ''];
          if (b.w !== last) flow.insertAdjacentHTML('beforeend', `<div class="tk-who">${FACE[b.w] || ''}<span>${esc(name)} <small>${esc(job)}</small></span></div>`);
          last = b.w; flow.insertAdjacentHTML('beforeend', `<div class="tk-msg ${b.w}">${b.h}</div>`); continue;
        }
        last = ''; if (!B[b.k]) continue;
        const e = document.createElement('div'); e.className = GATE.has(b.k) || b.k === 'film' ? 'tk-b' : ''; e.innerHTML = B[b.k](b, k); flow.append(e);
        const free = old || passed.has(k); if (U[b.k]) U[b.k](e, b, k, free ? () => {} : () => { passed.add(k); run(); }); if (passed.has(k) && REDO[b.k]) REDO[b.k](e, b);
        if (GATE.has(b.k) && !free) { foots(`<p class="tk-left">Finish this one to go on.</p>${bk}`); return; }
      }
      if (!end) { foots(`<div class="tk-row">${bk}<button type="button" class="tk-go">Continue</button></div>`); $('.tk-go').onclick = () => { if (!done(L.id)) put('at', L.id, Math.max(n + 1, get('at', L.id) || 0)); to(n + 1); }; return; }
      if (!done(L.id)) { put('done', L.id, 1); if (state.at) delete state.at[L.id]; }
      const next = l[at + 1], M = course.modules.find(x => x.id === m), lastOf = !next || next.m !== m;
      const P = plan(), dn = P && P.today && P.today.items.some(x => x.id === L.id) && !P.late.some(x => x.lesson) && P.today.items.every(x => !x.lesson || x.ok);
      foots(`<div class="tk-card"><h3>${L.card[0]}</h3><p>${L.card[1]}</p><p class="tip"><b>For the exam:</b> ${L.card[2]}</p></div>
        <div class="bye"><div class="tk-who">${FACE.K}<span>${esc(((course.who || {}).K || [''])[0])}</span></div><div class="tk-msg">${L.next}</div></div>
        ${dn ? '<p><b>Those were today\'s lessons.</b></p><a class="tk-go" href="#">Back to today\'s plan</a>' : ''}${lastOf && M.quiz && !dn ? `<a class="tk-go" href="#quiz-${m}">Quick test on this module</a>` : ''}${next ? `<a class="tk-go${dn || lastOf && M.quiz ? ' alt' : ''}" href="#${next.id}">Next: ${next.t}</a>` : '<a class="tk-go" href="#test">Take a practice test</a>'}${bk}`);
    };
    run(); if (!first || n) top(); scrollTo(0, y || 0);
  }

  /* ---------- flashcards: a card you know comes back after 1, 3, 7, 16 and 35 days ---------- */
  const getBank = async () => { if (!bank) { bank = await call('GET', '?part=bank'); bank.bank.forEach(q => { q.id = key(q.q); }); bank.cards = bank.cards.map(c => ({ t: c[0], h: c[1], m: c[2], id: key(c[0]) })); } return bank; };
  const GAPS = [1, 3, 7, 16, 35];
  let deck = [], total = 0, turned = false;
  async function cards() {
    await getBank(); if (location.hash !== '#cards') return;
    const mine = new Set(course.modules.filter(m => m.lessons.some(x => done(x.id))).map(m => m.id)), t = day();
    const due = bank.cards.filter(c => get('box', c.id) && get('box', c.id)[1] <= t), fresh = bank.cards.filter(c => !get('box', c.id) && mine.has(c.m));
    deck = [...shuffle(due).slice(0, 20), ...shuffle(fresh)].slice(0, 20); total = deck.length; turned = false; if (!total) log('cards'); card();
  }
  function card() {
    if (!deck.length) {
      show(`<h1>Flashcards</h1><p class="lead">${total ? 'Done for now. The ones you knew come back in a few days, and the hard ones come back sooner.' : 'Nothing to repeat today. New cards appear as you finish lessons.'}</p><div class="row">${total ? '<button class="btn" data-again>More cards</button>' : ''}<a class="btn ghost" href="#">Back to the course</a></div>`, 'Flashcards'); return;
    }
    const c = deck[0];
    show(`<h1>Flashcards</h1><p class="lead">Say the meaning out loud, then turn the card. ${deck.length} to go.</p>
      <button class="flip" data-flip>${turned ? `<span><small>${c.t}</small>${c.h}</span>` : `<span><b>${c.t}</b><small>Tap to turn</small></span>`}</button>
      ${turned ? '<div class="row"><button class="btn" data-know="1">I knew it</button><button class="btn ghost" data-know="0">Ask me again</button></div>' : ''}${back}`, 'Flashcards');
  }
  function know(yes) {
    const c = deck.shift(), lv = (get('box', c.id) || [0])[0];
    if (yes) put('box', c.id, [Math.min(lv + 1, GAPS.length), day() + (c.no ? 1 : GAPS[Math.min(lv, GAPS.length - 1)])]);
    else { c.no = 1; put('box', c.id, [0, day()]); deck.splice(Math.min(4, deck.length), 0, c); }
    turned = false; if (!deck.length) log('cards'); card(); ($('[data-flip]') || $('.btn')).focus({ preventScroll: true });
  }

  /* ---------- questions: a quick test on one module, your mistakes, or a test like the real one ---------- */
  let test, clock;
  const PACE = 72;
  async function startTest() {
    await getBank(); if (location.hash !== '#test') return;
    const last = (state.tests || []).slice(-6).reverse(), bad = bank.bank.filter(q => get('bad', q.id)).length;
    show(`<h1>Practice tests</h1><p class="lead">Like the real exam: a clock, no going back, and the answers only at the end. The questions are spread over the parts of the exam in the same way too.</p>
      <div class="sizes">${[25, 50, 100].filter(n => n <= bank.bank.length).map(n => `<button class="btn${n === 25 ? '' : ' ghost'}" data-size="${n}">${n} questions<small>${n * PACE / 60} min</small></button>`).join('')}</div>
      <h2>Your mistakes</h2>${bad ? `<p>${bad === 1 ? 'One question' : bad + ' questions'} you got wrong. Each one leaves this list when you get it right.</p><a class="btn ghost" href="#mistakes">Practise these</a>` : '<p class="mute">Questions you get wrong are kept here, so you can try them again.</p>'}
      ${last.length ? `<h2>Your last tests</h2><ul class="b">${last.map(t => `<li>${new Date(t.t).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}: ${t.r} of ${t.n}, ${Math.round(100 * t.r / t.n)}%</li>`).join('')}</ul>` : ''}${back}`, 'Practice tests');
  }
  /* the share of each part is the exam's own. Questions seen least come first, so a new test is as new as it can be */
  function pick(n) {
    const by = {}; shuffle(bank.bank).sort((a, b) => (get('seen', a.id) || 0) - (get('seen', b.id) || 0)).forEach(q => (by[q.d] = by[q.d] || []).push(q));
    const w = course.weights || {}, ds = Object.keys(by), sum = ds.reduce((s, d) => s + (w[d] || 1), 0), got = [];
    ds.map(d => { const x = n * (w[d] || 1) / sum; got.push(...by[d].splice(0, Math.floor(x))); return [x % 1, d]; }).sort((a, b) => b[0] - a[0]).forEach(([, d]) => { if (got.length < n && by[d].length) got.push(by[d].shift()); });
    return shuffle(got.length < n ? [...got, ...ds.flatMap(d => by[d]).slice(0, n - got.length)] : got);
  }
  const start = (q, o = {}) => { test = { q: q.map(x => ({ ...x, ord: shuffle(x.o.map((_, i) => i)) })), a: [], at: 0, ...o }; ask(); };
  const learn = (q, title, from) => start(q, { learn: 1, title, from });
  async function quiz(m) { await getBank(); if (!location.hash.startsWith('#quiz-')) return; const M = course.modules.find(x => x.id === m), q = bank.bank.filter(x => x.m === m); if (!M || !q.length) { location.replace('#'); return; } learn(shuffle(q).sort((a, b) => (get('seen', a.id) || 0) - (get('seen', b.id) || 0)).slice(0, 12), M.t, location.hash); }
  async function mistakes() { await getBank(); if (location.hash !== '#mistakes') return; const q = bank.bank.filter(x => get('bad', x.id)); if (!q.length) { log('mistakes'); tmlAuth.toast('You have no mistakes to practise. Well done.'); location.replace('#test'); return; } learn(shuffle(q).slice(0, 20), 'Your mistakes', location.hash); }
  async function mix() {
    await getBank(); if (location.hash !== '#mix') return;
    const mine = new Set(course.modules.filter(m => m.lessons.every(x => done(x.id))).map(m => m.id)), q = bank.bank.filter(x => mine.has(x.m));
    if (!q.length) { tmlAuth.toast('Finish a module first. Then these questions open.'); location.replace('#'); return; }
    const n = x => (get('seen', x.id) || 0) - (get('bad', x.id) ? 5 : 0); learn(shuffle(shuffle(q).sort((a, b) => n(a) - n(b)).slice(0, 25)), 'Mixed questions', location.hash);
  }
  const mark = (q, a) => { put('seen', q.id, (get('seen', q.id) || 0) + 1); if (a === q.a) { if (state.bad) delete state.bad[q.id]; } else put('bad', q.id, 1); };
  const left = () => Math.max(0, Math.round((test.end - Date.now()) / 1000)), mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  function ask() {
    const q = test.q[test.at]; clearInterval(clock);
    if (!q) { result(); return; }
    show(`<div class="qtop"><span>${test.at + 1} of ${test.q.length}</span>${test.learn ? `<span>${test.title}</span>` : `<span role="timer" aria-label="Time left">${mmss(left())}</span>`}</div><div class="bar"><i style="width:${100 * test.at / test.q.length}%"></i></div><h1 class="qh">${q.q}</h1>
      <div class="opts">${q.ord.map(i => `<button class="opt" data-ans="${i}" ${test.learn ? '' : 'aria-pressed="false"'}><span>${q.o[i]}</span></button>`).join('')}</div><div class="why" role="status" hidden></div><button class="btn" data-go ${test.learn ? 'hidden' : 'disabled'}>Next</button>${test.learn && test.at ? ' <button class="btn ghost" data-was>Back</button>' : ''}`, test.learn ? test.title : 'Practice test');
    if (test.learn && test.a[test.at] != null) reveal(q, test.a[test.at]);
    top();
    if (!test.learn) clock = setInterval(() => { const c = $('[role=timer]'); if (!test || !c) { clearInterval(clock); return; } c.textContent = mmss(left()); if (!left()) { clearInterval(clock); test.late = test.q.length - test.at; test.q.length = test.at; tmlAuth.toast('Time is up.'); result(); } }, 1000);
  }
  function answer(b) {
    const q = test.q[test.at], a = +b.dataset.ans;
    if (!test.learn) { $$('[data-ans]').forEach(x => x.setAttribute('aria-pressed', x === b)); $('[data-go]').disabled = false; return; }
    test.a[test.at] = a; mark(q, a); reveal(q, a); $('[data-go]').focus({ preventScroll: true });
  }
  const reveal = (q, a) => {
    paint($$('.opt'), q, a); const w = $('.why'); w.hidden = false; w.innerHTML = `<p><b>${a === q.a ? '✓ Right' : '✗ Not quite'}</b></p><p>${q.w}</p>`; const g = $('[data-go]'); g.hidden = false;
  };
  const paint = (bs, q, a) => bs.forEach(x => { x.disabled = true; const i = +x.dataset.ans; if (i === q.a) { x.classList.add('yes'); x.insertAdjacentHTML('beforeend', '<em>Right</em>'); } else if (i === a) { x.classList.add('no'); x.insertAdjacentHTML('beforeend', '<em>Your pick</em>'); } });
  function result() {
    const T = test, n = T.q.length + (T.late || 0), r = T.q.filter((q, i) => q.a === T.a[i]).length, by = {}, pc = n ? Math.round(100 * r / n) : 0; test = null; clearInterval(clock); log(T.learn ? T.from.slice(1) : 'test-' + n);
    if (!T.learn) { T.q.forEach((q, i) => mark(q, T.a[i])); state.tests = [...(state.tests || []), { r, n, t: Date.now() }].slice(-30); save(); }
    T.q.forEach((q, i) => { const d = by[q.d] = by[q.d] || [0, 0]; d[1]++; if (q.a === T.a[i]) d[0]++; });
    const wrong = T.q.map((q, i) => [q, T.a[i]]).filter(([q, a]) => q.a !== a), weak = Object.entries(by).filter(([, x]) => x[1] > 3).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1])[0];
    const P = plan(), next = !P && T.learn && T.from.startsWith('#quiz-') ? all()[all().findIndex(x => x.m === T.from.slice(6)) + course.modules.find(x => x.id === T.from.slice(6)).lessons.length] : null;
    show(`<h1>${T.learn ? T.title : 'Practice test'}</h1><p class="big">${r} of ${n}</p>
      ${T.learn ? '' : `<p>${pc >= 85 ? 'That\'s 85% or more. Do it twice in a row and you\'re ready to book.' : pc >= 70 ? 'Good, and not safe yet. Aim for 85%.' : 'Not there yet, and that\'s what practice is for. Go back to the lessons behind your mistakes first.'}${T.late ? ` Time ran out with ${T.late} left.` : ''}</p>
      <p class="mute">The real exam uses a scaled score, so this percentage can't tell you if you'd pass.</p>
      <div class="tab" tabindex="0" role="region" aria-label="Results by part"><table><thead><tr><th scope="col">Part of the exam</th><th scope="col">Right</th></tr></thead><tbody>${Object.entries(by).map(([d, [a, b]]) => `<tr><td>${esc((course.domains || {})[d] || d)}</td><td>${a} of ${b}</td></tr>`).join('')}</tbody></table></div>${weak && weak[1][0] < weak[1][1] ? `<p><b>Start with ${esc(course.domains[weak[0]])}.</b> It's your weakest part this time.</p>` : ''}`}
      <div class="row">${next ? `<a class="btn" href="#${next.id}">Next: ${next.t}</a>` : P ? '<a class="btn" href="#">Back to today\'s plan</a>' : `<a class="btn" href="#test">${T.learn ? 'Practice tests' : 'More practice'}</a>`}${P ? '' : '<a class="btn ghost" href="#">Back to the course</a>'}</div>
      ${wrong.length && !T.learn ? `<h2>Learn from these</h2>${wrong.map(([q, a]) => { const M = course.modules.find(x => x.id === q.m); return `<div class="card"><h3>${q.q}</h3><p>You picked: ${q.o[a]}</p><p><b>Right answer: ${q.o[q.a]}</b></p><p>${q.w}</p>${M ? `<p class="mute">From: ${M.t}</p>` : ''}</div>`; }).join('')}` : ''}`, T.learn ? T.title : 'Practice test');
    top();
  }

  /* ---------- admin ---------- */
  const tools = () => `<section class="adm"><h2>Only you see this part</h2><div class="card"><form id="who"><label for="mails">Who can open this course</label><textarea id="mails" rows="3" placeholder="One email on each line">${esc(emails.join('\n'))}</textarea><p class="mute">They log in with exactly this email. Remove it and the course closes for them.</p><button class="btn">Save</button><p class="say" role="status"></p></form></div>
    <div class="card"><form id="load"><label for="file">Lessons</label><input type="file" id="file" accept=".json,application/json"><p class="mute">Choosing a new course file replaces the lessons. Progress stays.</p><button class="btn">Put these lessons online</button><p class="say" role="status"></p></form></div></section>`;
  app.addEventListener('submit', async e => {
    e.preventDefault();
    if (e.target.id === 'start') { state.plan = $('#first').value; save(); go(); return; }
    const f = e.target, say = t => { f.querySelector('.say').textContent = t; }, b = f.querySelector('button'); b.disabled = true; say('Saving…');
    try {
      if (f.id === 'who') { emails = (await call('PUT', '', { emails: f.querySelector('textarea').value.split(/[\s,;]+/).filter(Boolean) })).emails; f.querySelector('textarea').value = emails.join('\n'); say(emails.length ? 'Saved.' : 'Saved. Nobody but you can open it now.'); }
      else {
        const file = f.querySelector('input').files[0]; if (!file) { say('Choose the course file first.'); return; }
        let c; try { c = JSON.parse(await file.text()); } catch { throw { code: 'course' }; }
        await call('PUT', '', { course: c }); mods = {}; bank = null; await load(); tmlAuth.toast('The lessons are online.');
      }
    } catch (x) { say({ emails: 'One of these doesn\'t look like an email address.', course: 'This isn\'t a course file.', body: 'This file is too big.' }[x.code] || 'That didn\'t work. Please try again.'); }
    finally { b.disabled = false; }
  });

  /* ---------- clicks and pages ---------- */
  app.addEventListener('click', e => {
    /* a link to the page we're on (More practice, after a test) changes no address, so open it here */
    const a = e.target.closest('a[href^="#"]'); if (a && 'end' in a.dataset && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); history.pushState({ step: 1e3 }, '', a.hash); go(); return; }
    if (a && a.hash === location.hash) { e.preventDefault(); go(); return; }
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if ('flip' in d) { turned = !turned; card(); $(turned ? '[data-know]' : '[data-flip]').focus({ preventScroll: true }); }
    else if ('know' in d) know(+d.know);
    else if ('again' in d) go();
    else if ('shift' in d) shift();
    else if ('print' in d) { $$('details').forEach(x => { x.open = true; }); print(); }
    else if (d.size) start(pick(+d.size), { end: Date.now() + d.size * PACE * 1000 });
    else if ('ans' in d) answer(b);
    else if ('was' in d) { test.at--; ask(); }
    else if ('go' in d) { if (!test.learn) test.a[test.at] = +$('[data-ans][aria-pressed=true]').dataset.ans; test.at++; ask(); }
  });
  addEventListener('beforeunload', e => { if (test && !test.learn && test.at) e.preventDefault(); });
  function problem(e) {
    const c = e && e.code;
    if (c === 'confirm') note('Confirm your email first', 'We sent a link to your email when you signed up. Open it, then come back here.', '<div class="row"><button class="btn" onclick="location.reload()">I\'ve confirmed it</button><button class="btn ghost" data-fpj-auth="verify">Send the link again</button></div>');
    else if (c === 'closed') note('This page is by invitation', 'The account you\'re using isn\'t on the list. If you were invited, log out and use the email you were invited with.', '<div class="row"><a class="btn" href="/courses/">See the other courses</a></div>');
    else note('This didn\'t load', 'Please try again in a minute.', '<button class="btn" onclick="location.reload()">Try again</button>');
  }
  function go() {
    if (!who) return;
    const h = location.hash.slice(1); test = null; clearInterval(clock); scrollTo(0, 0);
    const p = !course || !h ? home() : h === 'plan' ? planPage() : h === 'mix' ? mix() : h === 'cards' ? cards() : h === 'test' ? startTest() : h === 'mistakes' ? mistakes() : h.startsWith('quiz-') ? quiz(h.slice(5)) : lesson(h);
    if (p) p.catch(problem);
  }
  async function load() { const r = await call('GET', '?part=home'); course = r.course; state = r.state || {}; admin = !!r.admin; emails = r.emails || []; go(); }
  addEventListener('hashchange', go);
  addEventListener('tml-auth-change', async e => {
    const u = e.detail; out.hidden = !u;
    /* nothing of one person's stays for the next one on the same device */
    who = u; course = null; state = {}; mods = {}; bank = null; admin = false; emails = []; test = null; dirty = false; token = ''; here = null; passed.clear(); clearTimeout(saveT);
    if (!u) { note('This page is by invitation', 'Log in with the email you were invited with.', '<div class="row"><button class="btn" data-fpj-auth="in">Log in</button><button class="btn ghost" data-fpj-auth="up">Create an account</button></div>'); return; }
    try { await load(); } catch (x) { if (who === u) problem(x); }
  });
})();
