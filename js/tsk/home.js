/* Course page and module pages: progress, path, board, skill cards, saved files, badges, completion card.
   Lessons themselves are played by tsk.js. Everything is read from this device; tml-auth.js syncs it to the account. */
(() => {
  const root = document.querySelector('.tsk-top');
  if (!root) return;
  const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
  const K = { done: 'tml-tsk-done', last: 'tml-tsk-last', date: 'tml-tsk-date', notes: 'tml-tsk-notes', port: 'tml-tsk-port', st: 'tml-tsk-state' };
  const rd = k => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { return {}; } };
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const changed = () => window.dispatchEvent(new Event('tml-progress-change'));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const ids = window.TSK_IDS || [], total = ids.length;
  const href = n => '#tsk' + n.replace('.', '-');
  const of = p => ids.filter(n => n.split('.')[0] === String(p));
  const catEl = $('#tsk-cat'), CAT = catEl ? JSON.parse(catEl.textContent) : null;
  const titleOf = n => { const a = $(`.tsh-side a[data-t="${n}"]`); return a ? a.textContent.trim() : n; };
  const skipped = (port = rd(K.port)) => window.tskSkip ? tskSkip(port) : [], need = (port = rd(K.port)) => window.tskNeed ? tskNeed(port) : ids;

  /* the next lesson to open: carry on from the last one, or the first unfinished lesson */
  const nextUp = done => {
    const last = get(K.last), nd = need(), first = nd.find(n => !done[n]);
    if (!first || !ids.includes(last)) return first;
    if (!done[last]) return last;
    /* someone who opened a skipped module anyway carries on inside it */
    const extra = nd.includes(last) ? [] : of(last.split('.')[0]);
    return ids.slice(ids.indexOf(last) + 1).find(n => !done[n] && (nd.includes(n) || extra.includes(n))) || first;
  };

  function paint() {
    const done = rd(K.done), port = rd(K.port), nd = need(port), total = nd.length, n = nd.filter(i => done[i]).length;
    if (n === total && !get(K.date)) { try { localStorage.setItem(K.date, new Date().toISOString()); } catch (e) {} }
    $$('[data-skip]').forEach(b => {
      const on = skipped(port).includes(+b.dataset.skip);
      b.textContent = on ? 'Bring this module back' : 'Skip this module';
      b.nextElementSibling.textContent = on ? "Skipped. It doesn't count towards your completion card." : '';
    });
    const count = p => of(p).filter(i => done[i]).length;
    if (window.tmlStep) tmlStepPaint('tsk', tmlStep(nd, done, nextUp(done)));
    $$('[data-tsk-ph]').forEach(e => {
      const p = e.dataset.tskPh, k = count(p), all = of(p).length;
      e.textContent = !k ? '' : k === all ? '✓ Done' : `${k}/${all}`;
      const card = e.closest('.fpj-path a'); if (card) card.classList.toggle('done', k === all);
    });
    $$('[data-tsk-prog]').forEach(e => { const p = e.dataset.tskProg, k = count(p); e.textContent = k ? `${k} of ${of(p).length} done` : ''; });
    $$('[data-tbadge]').forEach(e => e.classList.toggle('earned', count(e.dataset.tbadge) === of(e.dataset.tbadge).length));
    $$('a[data-t]').forEach(a => a.classList.toggle('done', !!done[a.dataset.t]));
    $$('.tsh-st>li[data-mods]').forEach(li => li.classList.toggle('done', li.dataset.mods.split(',').every(p => count(p) === of(p).length)));

    const go = $('[data-tsk-go]');
    if (go) {
      const nx = nextUp(done);
      go.textContent = !n && !get(K.last) ? 'Start the course →' : nx ? `Continue: ${titleOf(nx)} →` : 'Get your completion card →';
      go.href = nx ? (!n && !get(K.last) ? href(ids[0]) : href(nx)) : '#tsk-finish';
    }
    const mod = $('.tsk-mod');
    const mgo = $('[data-tsk-mgo]');
    if (mod && mgo) {
      const mine = of(mod.dataset.m), k = count(mod.dataset.m), nx = mine.find(i => !done[i]) || mine[0];
      mgo.href = href(nx);
      mgo.textContent = !k ? `Start with ${nx} →` : k === mine.length ? 'Go through it again →' : `Continue with ${nx} →`;
    }
    if (CAT) paintHome(done, port);
    drawCard(done);
  }

  function paintHome(done, port) {
    /* board, cards, files and takeaways appear once there is something in them */
    const some = ids.some(i => done[i]) || Object.keys(port).some(k => !/^(path|skip\d)$/.test(k));
    $$('[data-mine]').forEach(e => { e.hidden = !some; });
    /* the path you chose */
    $$('[data-path]').forEach(b => b.setAttribute('aria-pressed', b.dataset.path === port.path));
    const say = $('.tsh-say'), pick = $(`[data-path="${port.path}"]`);
    say.innerHTML = pick ? pick.dataset.say : say.dataset.none;
    $$('.fpj-path a[data-mod]').forEach(a => a.classList.toggle('skippable', skipped(port).includes(+a.dataset.mod)));
    /* Meera's board: one line per finished lesson, newest first; a later line replaces an earlier one with the same name */
    const board = new Map();
    CAT.lessons.filter(l => done[l.n]).forEach(l => (l.b || []).forEach(x => { const [a, b] = x.split(' = '); board.delete(a); board.set(a, b || ''); }));
    const rows = [...board].reverse();
    const bl = $('#tsk-board-list');
    bl.innerHTML = rows.length ? rows.slice(0, bl.dataset.all ? 999 : 8).map(([a, b]) => `<li><span>${a}</span><b>${b}</b></li>`).join('')
      : '<li class="none">Empty for now. Finish your first lesson and Meera writes the first line.</li>';
    $('[data-board-all]').hidden = !!bl.dataset.all || rows.length <= 8;
    /* skill cards */
    const cards = CAT.lessons.filter(l => done[l.n]);
    const open = new Set($$('#tsk-cards details[open]').map(d => d.dataset.n));
    $('#tsk-cards').innerHTML = cards.map(l => `<details data-n="${l.n}"${open.has(l.n) ? ' open' : ''} style="--pc:${CAT.col[l.n.split('.')[0]]}"><summary><small>From lesson ${l.n}</small>${l.c[0]}</summary><p>${l.c[1]}</p><p>In an interview: <q>${l.c[2]}</q></p></details>`).join('');
    $('#tsk-cards-none').hidden = cards.length > 0;
    /* saved files */
    const files = CAT.files.map(f => ({ ...f, a: f.f.filter(([k]) => (port[k] || '').trim()) })).filter(f => f.a.length);
    $('#tsk-files-list').innerHTML = files.map(f => `<details class="ex"><summary>${esc(f.t)}</summary><dl>${f.a.map(([k, l]) => `<dt>${esc(l)}</dt><dd>${esc(port[k])}</dd>`).join('')}</dl><p><a href="${href(f.n)}">Change it in lesson ${f.n}</a></p></details>`).join('');
    $('#tsk-files-none').hidden = files.length > 0;
    $('[data-files-dl]').hidden = !files.length;
    $('[data-files-dl]').onclick = () => {
      const txt = files.map(f => `## ${f.t}\n\n` + f.a.map(([k, l]) => `${l}\n${port[k]}`).join('\n\n')).join('\n\n\n');
      save(URL.createObjectURL(new Blob(['﻿# My files from Technical skills for non-tech people\n\n' + txt], { type: 'text/markdown' })), 'my-technical-skills-files.md');
    };
    /* takeaways */
    const notes = rd(K.notes), ks = ids.filter(k => (notes[k] || '').trim());
    $('#tsk-notes-list').innerHTML = ks.length ? ks.map(k => `<li><b>${k}</b> ${esc(notes[k])}</li>`).join('') : '<li class="none">The line you write at the end of each lesson will collect here.</li>';
  }
  const save = (url, name) => { const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); };

  /* completion card */
  const cv = $('#tsk-cert-c'), nm = $('#tsk-cert-name'), dl = $('#tsk-cert-dl');
  function drawCard(done = rd(K.done)) {
    if (!cv) return;
    const nd = need(), total = nd.length, n = nd.filter(i => done[i]).length, sk = skipped().filter(m => !of(m).every(i => done[i]));
    const g = cv.getContext('2d'), W = 1200, H = 628, all = n === total, F = '"Bricolage Grotesque","Bricolage Fallback",system-ui,sans-serif';
    g.textAlign = 'left';
    g.fillStyle = '#dbf2fc'; g.fillRect(0, 0, W, H); g.fillStyle = '#072d59'; g.fillRect(0, 0, W, 14);
    CAT.col.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(92 + i * 33, H - 88, 11, 0, 7); g.fill(); });
    g.fillStyle = '#e0156a'; g.font = '700 28px ' + F; g.fillText('THE METRIC LENS · FREE COURSE', 80, 108);
    g.fillStyle = '#072d59'; g.font = '800 62px ' + F; g.fillText('Technical skills for', 80, 196); g.fillText('non-tech people', 80, 266);
    g.fillStyle = '#3e5677'; g.font = '500 30px Inter,"Inter Fallback",system-ui,sans-serif'; g.fillText('Completed by', 80, 342);
    g.fillStyle = '#072d59'; g.font = '800 52px ' + F; g.fillText((nm.value.trim() || 'Your name'), 80, 402, 780);
    g.fillStyle = '#3e5677'; g.font = '500 24px Inter,"Inter Fallback",system-ui,sans-serif'; g.fillText(['APIs', ...['Sheets', 'SQL', 'Python'].filter((_, i) => !sk.includes(i + 4)), 'AI', 'and two tools built and launched'].join(', '), 80, 456);
    /* a full tiffin, one box for each stage */
    const x = 950, w = 150; g.strokeStyle = '#072d59'; g.lineWidth = 10; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x - 14, 420); g.lineTo(x - 14, 190); g.bezierCurveTo(x - 14, 110, x + w + 14, 110, x + w + 14, 190); g.lineTo(x + w + 14, 420); g.stroke();
    for (let i = 0; i < 4; i++) { g.fillStyle = i === 1 ? '#ff2e7e' : '#4a6572'; g.beginPath(); g.roundRect(x, 196 + i * 56, w, 46, 12); g.fill(); g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.roundRect(x + 12, 204 + i * 56, 20, 30, 8); g.fill(); }
    g.fillStyle = '#072d59'; g.beginPath(); g.roundRect(x - 26, 420, w + 52, 14, 7); g.fill();
    let when = new Date(); const s = get(K.date); if (s) when = new Date(s);
    g.fillStyle = '#3e5677'; g.font = '500 22px Inter,"Inter Fallback",system-ui,sans-serif'; g.textAlign = 'right';
    g.fillText(when.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) + ' · themetriclens.com', W - 80, H - 80);
    if (!all) {
      g.fillStyle = 'rgba(219,242,252,.78)'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.fillRect(140, H / 2 - 50, W - 280, 90);
      g.fillStyle = '#072d59'; g.font = '800 34px ' + F; g.textAlign = 'center'; g.fillText(`Yours when all ${total} lessons are done (${n} so far)`, W / 2, H / 2 + 6);
    }
    dl.setAttribute('aria-disabled', all ? 'false' : 'true');
    $('#tsk-cert-st').textContent = all ? 'Post it on LinkedIn with a link to your project, and tag Mayank.' : 'Finish every lesson to download it.';
  }
  if (cv) {
    if (window.tmlAuth && tmlAuth.user && tmlAuth.user.name) nm.value = tmlAuth.user.name;
    addEventListener('tml-auth-change', e => { if (e.detail && e.detail.name && !nm.value) { nm.value = e.detail.name; drawCard(); } });
    nm.addEventListener('input', () => drawCard());
    dl.addEventListener('click', () => { if (dl.getAttribute('aria-disabled') !== 'true') save(cv.toDataURL('image/png'), 'technical-skills-complete.png'); });
    document.fonts && document.fonts.ready.then(() => drawCard());
  }

  $$('[data-path]').forEach(b => b.addEventListener('click', () => {
    const p = rd(K.port); p.path = b.dataset.path;
    try { localStorage.setItem(K.port, JSON.stringify(p)); } catch (e) {}
    changed(); paint();
  }));
  $$('[data-skip]').forEach(b => b.addEventListener('click', () => {
    const p = rd(K.port), m = b.dataset.skip;
    p['skip' + m] = skipped(p).includes(+m) ? '0' : '1';
    try { localStorage.setItem(K.port, JSON.stringify(p)); } catch (e) {}
    changed(); paint();
  }));
  const more = $('[data-board-all]');
  if (more) more.addEventListener('click', () => { $('#tsk-board-list').dataset.all = 1; paint(); });
  const reset = $('.tsk-reset');
  if (reset) reset.addEventListener('click', () => {
    if (!confirm('Clear all your progress, notes and saved files in this course? This cannot be undone.')) return;
    Object.values(K).forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
    /* _r: cleared on this day, so the answers kept in the account are cleared too, on every device */
    try { localStorage.setItem(K.st, JSON.stringify({ _r: Date.now() })); } catch (e) {}
    changed(); dispatchEvent(new Event('tml-work')); paint();
  });

  /* the one-minute film on the course page */
  const f = $('#tsk-trailer');
  if (f && window.tskFilm) tskFilm.mount(f, JSON.parse($('#tsk-trailer-d').textContent));

  /* signed out: a lesson link opens the sign-up box. The first lesson needs no account */
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#tsk"]');
    if (!a || !/^#tsk\d+-\d+$/.test(a.getAttribute('href')) || a.getAttribute('href') === '#tsk0-1' || !document.documentElement.classList.contains('fpj-out') || !window.tmlAuth) return;
    e.preventDefault(); tmlAuth.open('up');
  }, true);
  const wide = matchMedia('(min-width:1001px)');
  const side = () => { if (wide.matches) $$('.tsk-top .aip-sided').forEach(d => { d.open = true; }); };
  side(); wide.addEventListener('change', side);
  addEventListener('tml-progress-sync', paint);
  addEventListener('tml-progress-change', paint);
  addEventListener('pageshow', paint);
  addEventListener('hashchange', paint);
  paint();
})();
