/* A private page (/shelf.html) for one person. This repo is public, so what opens here isn't in it: it comes from /api/shelf after a login
   check and stays in memory. What the reader writes is saved in the account, one piece at a time, so a phone and a tablet can both be open.
   Only pieces that couldn't be sent (no internet) wait in this browser, for this account, until they can.
   The page that opens gets TML_GET(name), a file of the pack, and TML_LS.open(stateKey, doneKey), which works like localStorage. */
(() => {
  const app = document.getElementById('app'), WAIT = 'tml-shelf-wait', KINDS = ['state', 'done', 'misc'], none = () => ({ state: {}, done: {}, misc: {} });
  let who = null, token = '', v = '', have = none(), wait = none(), busy = null, timer, names = {}, opened = false, seen = 0, told = false;
  const note = (h, p, btn = '') => { app.innerHTML = `<h1>${h}</h1><p class="lead">${p}</p>${btn}`; };
  const again = '<button class="btn" onclick="location.reload()">Try again</button>';
  window.shelfOffline = () => note('This didn\'t load', 'Check your internet and try again.', again);
  const J = (s, or) => { try { return JSON.parse(s) ?? or; } catch { return or; } };
  const size = w => KINDS.reduce((n, k) => n + Object.keys(w[k]).length, 0);

  async function call(method, q = '', body, opt = {}) {
    token = opt.keepalive && token || await tmlAuth.token();
    const r = await fetch('/api/shelf' + q, { method, ...opt, headers: { authorization: 'Bearer ' + token }, ...(body && { body }) });
    if (!r.ok) { const o = await r.json().catch(() => ({})); throw Object.assign(new Error(o.error || 'server'), { code: o.error || 'server' }); }
    return r;
  }
  const unzip = async r => new Response((await r.blob()).stream().pipeThrough(new DecompressionStream('gzip')));
  window.TML_GET = async name => unzip(await call('GET', `?file=${encodeURIComponent(name)}&v=${v}`));

  /* ---------- saving ---------- */
  const tell = t => { let b = document.getElementById('shelf-say'); if (!b) { b = document.createElement('div'); b.id = 'shelf-say'; b.setAttribute('role', 'status'); b.style.cssText = 'position:fixed;left:50%;bottom:20px;z-index:99;transform:translateX(-50%);background:#072d59;color:#fff;padding:12px 18px;border-radius:12px;font-size:15px;width:max-content;max-width:90vw'; document.body.append(b); } b.textContent = t; b.hidden = false; clearTimeout(tell.t); tell.t = setTimeout(() => { b.hidden = true; }, 4000); };
  const keepWait = () => { try { if (size(wait)) localStorage.setItem(WAIT, JSON.stringify({ u: who.uid, w: wait })); else localStorage.removeItem(WAIT); } catch {} };
  const later = (ms = 1200) => { clearTimeout(timer); timer = setTimeout(send, ms); };
  const put = (k, id, s) => { if ((have[k][id] || '') === s) return; if (s) have[k][id] = s; else delete have[k][id]; wait[k][id] = s; later(); };
  function batch() {
    const out = {}; let n = 0, len = 0;
    for (const k of KINDS) for (const [id, s] of Object.entries(wait[k])) { if (n >= 40 || n && len + s.length > 6e5) return out; (out[k] ||= {})[id] = s; n++; len += s.length; }
    return out;
  }
  function send(last) {
    clearTimeout(timer); if (!who || !size(wait)) return Promise.resolve();
    if (busy && last !== true) return busy;
    const b = batch(), body = JSON.stringify(b);
    return busy = call('POST', '', body, last === true && body.length < 6e4 ? { keepalive: true } : {}).then(() => {
      for (const k in b) for (const id in b[k]) if (wait[k][id] === b[k][id]) delete wait[k][id];
      busy = null; told = false; keepWait(); if (size(wait)) return send();
    }, () => { busy = null; keepWait(); if (!told) tell('Not saved yet. It will be when you\'re back online.'); told = true; later(15000); });
  }
  addEventListener('online', () => send());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (size(wait)) { keepWait(); send(true); } }
    else if (opened && Date.now() - seen > 6e4) fresh().catch(() => {});
  });
  /* what another device saved meanwhile. A piece that is still waiting here stays; of two versions of a lesson, the one worked on last */
  const time = s => J(s, {}).t || 0;
  function take(saved) {
    for (const k of KINDS) {
      const now = { ...saved[k] };
      for (const [id, s] of Object.entries(wait[k])) { if (k === 'state' && s && time(now[id]) > time(s)) { delete wait[k][id]; continue; } if (s) now[id] = s; else delete now[id]; }
      have[k] = now;
    }
  }
  async function fresh() { const o = await (await call('GET', '?part=home')).json(); seen = Date.now(); if (o.v && o.v !== v) { await send(); location.reload(); return; } take(o.saved); dispatchEvent(new Event('shelf-sync')); document.documentElement.classList.toggle('shelf-new'); }

  const join = o => '{' + Object.entries(o).map(([id, s]) => JSON.stringify(id) + ':' + s).join(',') + '}';
  window.TML_LS = { open(state, done) {
    names = { [state]: 'state', [done]: 'done' };
    return {
      getItem: key => names[key] ? join(have[names[key]]) : have.misc[key] ?? null,
      setItem: (key, s) => { const k = names[key]; if (!k) return put('misc', key, String(s)); const o = J(s, {}); for (const id of new Set([...Object.keys(have[k]), ...Object.keys(o)])) put(k, id, id in o ? JSON.stringify(o[id]) : ''); },
      removeItem: key => { const k = names[key]; if (k) for (const id of Object.keys(have[k])) put(k, id, ''); else put('misc', key, ''); }
    };
  } };

  /* ---------- opening ---------- */
  const form = (h, p) => note(h, p, '<form id="pack"><p><input type="file" name="f" required aria-label="The file"></p><div class="row"><button class="btn">Upload</button></div><p class="mute" role="status"></p></form>');
  app.addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target.elements.f.files[0], b = e.target.querySelector('button'), s = e.target.querySelector('[role=status]'); b.disabled = true; s.textContent = 'Uploading…';
    try { await call('PUT', '', f); sessionStorage.removeItem('tml-shelf'); location.replace('/shelf.html'); }
    catch (x) { b.disabled = false; s.textContent = x.code === 'pack' ? 'This isn\'t the right file.' : x.code === 'big' ? 'This file is too big.' : 'That didn\'t work. Please try again.'; }
  });
  async function start() {
    const o = await (await call('GET', '?part=home')).json(); seen = Date.now();
    /* this login may open the page, so the site knows to ask for its card */
    try { const h = J(localStorage.getItem('tml-acct') || '{}', {}); localStorage.setItem('tml-acct', JSON.stringify({ ...h, n: who.name, e: who.email, a: 1 })); } catch {}
    if (o.empty) return form('Nothing here yet', 'Choose the file to put on this page.');
    if (location.hash === '#upload') return form('Upload a new version', 'It replaces what is here. Your progress stays.');
    v = o.v; const old = J(localStorage.getItem(WAIT) || 'null', null); if (old && old.u === who.uid) wait = { ...none(), ...old.w };
    take(o.saved);
    const page = new DOMParser().parseFromString(await (await TML_GET('index.html')).text(), 'text/html'), run = [...page.querySelectorAll('script')]; run.forEach(s => s.remove());
    document.getElementById('shell').remove(); document.head.append(...page.querySelectorAll('head style')); document.title = o.title;
    document.body.replaceChildren(...page.body.childNodes); opened = true;
    for (const s of run) { const n = document.createElement('script'); for (const a of s.attributes) n.setAttribute(a.name, a.value); n.textContent = s.textContent; document.body.append(n); }
    if (size(wait)) send();
  }
  addEventListener('hashchange', () => { if (location.hash === '#upload') location.reload(); });
  addEventListener('tml-auth-change', async e => {
    const u = e.detail;
    if (opened) { if (!u || u.uid !== who.uid) location.reload(); return; }
    who = u; if (!u) return note('Private page', 'There is nothing here for visitors.', '<button class="btn ghost" data-fpj-auth="in">Log in</button>');
    try { await start(); } catch (x) { if (who !== u) return; if (x.code === 'closed') note('Private page', 'There is nothing here for this account.', '<button class="btn ghost" data-fpj-auth="out">Log out</button>'); else window.shelfOffline(); }
  });
})();
