/* The Metric Lens: course accounts (Firebase Auth) and project submissions (Firestore).
   Source for /js/tml-auth.js. Build: see auth/README.md. Loaded by the site-wide account script
   (acct.js) on course and profile pages, for signed-in visitors, or when someone clicks Log in.
   Only runs when window.TML_FB (the public web config) is set. */
import { initializeApp } from 'firebase/app';
import {
  initializeAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signInWithPopup, signInWithCredential, GoogleAuthProvider, sendEmailVerification, sendPasswordResetEmail,
  updateProfile, signOut, connectAuthEmulator, deleteUser, browserLocalPersistence, indexedDBLocalPersistence,
  browserPopupRedirectResolver, getRedirectResult, getAdditionalUserInfo
} from 'firebase/auth';
import {
  getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, deleteDoc, collection, getDocs,
  serverTimestamp, updateDoc, increment, addDoc, query, where, writeBatch
} from 'firebase/firestore/lite';

const cfg = window.TML_FB;
const app = initializeApp(cfg);
/* Speed: no popup helper at start. getAuth() would make phones and Safari load Google's sign-in
   iframe (apis.google.com + /__/auth/iframe) before it says whether anyone is signed in, which kept
   course pages on "Checking your sign-in" for seconds. The helper is passed to signInWithPopup instead,
   and warmed up in the background only for signed-out visitors (warmPopup below).
   Users are kept in localStorage (as before); indexedDB is listed second so an older session there is moved over. */
const auth = initializeAuth(app, { persistence: [browserLocalPersistence, indexedDBLocalPersistence] });
const db = getFirestore(app);
if (location.hostname === 'localhost' && localStorage.getItem('tml-emu') === '1') {
  connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, 'localhost', 8080);
}

const root = document.documentElement;
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
/* every course's progress keys, synced to users/{uid}.progress. tml-courses: when each course was started and last opened */
const PKEYS = ['tml-fpj-done', 'tml-fpj-port', 'tml-fpj-notes', 'tml-fpj-tried', 'tml-fpj-date', 'tml-fpj-last',
  'tml-aip-done', 'tml-aip-port', 'tml-aip-notes', 'tml-aip-tried', 'tml-aip-date', 'tml-aip-last',
  'tml-tsk-done', 'tml-tsk-port', 'tml-tsk-notes', 'tml-tsk-date', 'tml-tsk-last', 'tml-courses',
  'tml-saved', 'tml-prac', 'tml-week', 'tml-plan', 'tml-read', 'tml-draft'];
/* answers inside technical skills lessons (big, so they have their own field, users/{uid}.work, one entry per lesson) */
const WORK = 'tml-tsk-state';
const LOCAL = [WORK, 'tml-stats', 'tml-ask'];
const MAPS = ['tml-fpj-done', 'tml-fpj-port', 'tml-fpj-tried', 'tml-aip-done', 'tml-aip-port', 'tml-aip-tried', 'tml-tsk-done', 'tml-saved', 'tml-week', 'tml-read'];
const VALS = ['tml-fpj-date', 'tml-fpj-last', 'tml-aip-date', 'tml-aip-last', 'tml-tsk-date', 'tml-tsk-last'];
const SUB_KEYS = $$('.fpj-submit').map(b => b.dataset.k);
let user = null;
let lastSubs = {};

/* ---------- messages ---------- */
const ERR = {
  'auth/invalid-email': 'That email address doesn\'t look right.',
  'auth/missing-password': 'Please enter a password.',
  'auth/weak-password': 'Use at least 6 characters for your password.',
  'auth/email-already-in-use': 'There\'s already an account with this email. Try logging in.',
  'auth/invalid-credential': 'Email or password is wrong.',
  'auth/wrong-password': 'Email or password is wrong.',
  'auth/user-not-found': 'No account with this email. Try signing up.',
  'auth/too-many-requests': 'Too many tries. Please wait a few minutes and try again.',
  'auth/popup-closed-by-user': 'The Google window was closed before signing in.',
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
  'auth/network-request-failed': 'Couldn\'t reach the sign-in service. Check your connection.',
  'auth/requires-recent-login': 'For safety, please log out, log in again, and then delete your account.',
  'permission-denied': 'You don\'t have access to that.'
};
const msg = e => ERR[e && e.code] || 'Something went wrong. Please try again.';

/* ---------- Google login ----------
   Everywhere: Firebase's popup. On iPhone and iPad the popup is a new tab, and that tab can lose what Firebase saved in it
   ("missing initial state"). So there, this same tab goes to Google and comes back: goToGoogle() saves where the person was,
   signin-return.html gets Google's answer and brings them back, and finishGoogle() logs them in.
   The Google client id is public. It's the "Web client" Firebase made, and /__/auth/handler is already on its list of addresses. */
const GCLIENT = '378588347320-jtvnlip7lkvsvr7g2n0b9aq6jauovv2a.apps.googleusercontent.com';
const ua = navigator.userAgent;
const appleTouch = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/* previews run on another address than the one Google sends people back to, so they keep the popup */
const sameTab = appleTouch && location.hostname === cfg.authDomain;
/* pages opened inside another app: Google refuses to log anyone in there */
const insideApp = /FBAN|FBAV|FB_IAB|Instagram|LinkedInApp|Snapchat|MicroMessenger|Twitter|\bLine\/|; wv\)/.test(ua);
const readOnce = k => { try { const v = JSON.parse(localStorage.getItem(k)); localStorage.removeItem(k); return v; } catch (e) { return null; } };
function goToGoogle() {
  const s = 'tml.' + [...crypto.getRandomValues(new Uint8Array(24))].map(x => x.toString(16).padStart(2, '0')).join('');
  localStorage.setItem('tml-gs', JSON.stringify({ s, u: location.href, t: Date.now() }));
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: GCLIENT, redirect_uri: location.origin + '/__/auth/handler', response_type: 'token', scope: 'openid email profile', state: s, prompt: 'select_account' }));
}
/* went to Google in this tab and got no answer back, so the next try uses the popup */
let noAnswer = false;
const wentAndLost = () => { try { const g = JSON.parse(localStorage.getItem('tml-gs')); return noAnswer || !!(g && Date.now() - g.t < 18e5); } catch (e) { return noAnswer; } };
const loggedIn = r => { const a = getAdditionalUserInfo(r); track(a && a.isNewUser ? 'sign_up' : 'login', { method: 'google' }); };

/* ---------- sign-in form (inline on module pages, modal elsewhere) ---------- */
const GOOGLE_SVG = '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
let fid = 0;
const pwField = (id, name, label, hint) => `<div class="fpj-pwf" data-pw="${name}"><label for="${id}">${label}</label><span class="fpj-pw"><input id="${id}" name="${name}" type="password" autocomplete="new-password" minlength="6" autocapitalize="off" spellcheck="false" required placeholder="${hint}"><button type="button" class="fpj-eye" aria-label="Show password" aria-pressed="false">Show</button></span></div>`;
function formMarkup() {
  const n = ++fid;
  return `<h3 class="fpj-mt" id="fpj-mt${n}">Create your free account</h3>
  <div class="fpj-mtabs" role="group" aria-label="Sign up or log in"><button type="button" data-mode="up" class="on">Sign up</button><button type="button" data-mode="in">Log in</button></div>
  <button type="button" class="fpj-google">${GOOGLE_SVG}<span>Continue with Google</span></button>
  <p class="fpj-mor"><span>or with email</span></p>
  <form class="fpj-mform" novalidate>
    <label class="fpj-mname">Your name<input name="name" type="text" autocomplete="name" maxlength="60" placeholder="Shown on your completion card"></label>
    <label>Email<input name="email" type="email" autocomplete="email" required></label>
    ${pwField('fpj-pw' + n, 'pw', 'Password', 'At least 6 characters')}
    ${pwField('fpj-pwb' + n, 'pw2', 'Password again', 'Type the same password')}
    <p class="fpj-merr" role="alert"></p>
    <button type="submit" class="btn fpj-mgo">Create account</button>
    <button type="button" class="fpj-mforgot">Forgot your password?</button>
  </form>
  <p class="fpj-mfine">No spam. Your email is used only for your account, Mayank's feedback on your projects, help with your course, and two reminders at most if you stop midway. <a href="/privacy/" target="_blank" rel="noopener">Privacy</a></p>`;
}
/* one switch for both password boxes */
function showPw(root, on) {
  $$('.fpj-pw input', root).forEach(i => { i.type = on ? 'text' : 'password'; });
  $$('.fpj-eye', root).forEach(b => { b.textContent = on ? 'Hide' : 'Show'; b.setAttribute('aria-pressed', on); });
}
function setMode(root, m) {
  showPw(root, false);
  root.querySelector('[data-pw=pw2]').hidden = m !== 'up';
  root.dataset.mode = m;
  $$('.fpj-mtabs button', root).forEach(b => { b.classList.toggle('on', b.dataset.mode === m); b.setAttribute('aria-pressed', b.dataset.mode === m); });
  root.querySelector('.fpj-mt').textContent = m === 'up' ? 'Create your free account' : 'Welcome back';
  root.querySelector('.fpj-mname').hidden = m !== 'up';
  root.querySelector('.fpj-mgo').textContent = m === 'up' ? 'Create account' : 'Log in';
  root.querySelector('.fpj-mforgot').hidden = m === 'up';
  root.querySelector('input[name=pw]').autocomplete = m === 'up' ? 'new-password' : 'current-password';
  root.querySelector('input[name=pw]').placeholder = m === 'up' ? 'At least 6 characters' : '';
  root.querySelector('.fpj-merr').textContent = '';
}
/* always ask which Google account: on a shared computer the open one may be someone else's */
const google = () => { const g = new GoogleAuthProvider(); g.setCustomParameters({ prompt: 'select_account' }); return g; };
function wireForm(root, done) {
  const f = root.querySelector('form'), err = root.querySelector('.fpj-merr');
  $$('.fpj-mtabs button', root).forEach(b => b.addEventListener('click', () => setMode(root, b.dataset.mode)));
  $$('.fpj-eye', root).forEach(b => b.addEventListener('click', () => showPw(root, b.getAttribute('aria-pressed') !== 'true')));
  root.querySelector('.fpj-google').addEventListener('click', async () => {
    err.textContent = '';
    if (insideApp) { err.textContent = `Google doesn't allow its login inside this app. Open this page in ${appleTouch ? 'Safari or Chrome' : 'Chrome'}, or use your email and a password here.`; return; }
    if (sameTab && !wentAndLost()) { try { goToGoogle(); return; } catch (e) {} }
    readOnce('tml-gs');
    try { loggedIn(await signInWithPopup(auth, google(), browserPopupRedirectResolver)); done(); } catch (e) { err.textContent = msg(e); }
  });
  root.querySelector('.fpj-mforgot').addEventListener('click', async () => {
    const em = f.email.value.trim();
    if (!em) { err.textContent = 'Type your email above first, then tap this again.'; f.email.focus(); return; }
    try { await sendPasswordResetEmail(auth, em); err.textContent = 'If there\'s an account for that email, a reset link is on its way.'; } catch (e) { err.textContent = msg(e); }
  });
  f.addEventListener('submit', async e => {
    e.preventDefault(); err.textContent = '';
    const em = f.email.value.trim(), pw = f.pw.value, nm = f.name.value.trim();
    const go = f.querySelector('.fpj-mgo'); go.disabled = true;
    try {
      if (root.dataset.mode === 'up') {
        if (!nm) { err.textContent = 'Please add your name.'; f.name.focus(); go.disabled = false; return; }
        if (em && pw.length < 6) { err.textContent = ERR[pw ? 'auth/weak-password' : 'auth/missing-password']; f.pw.focus(); go.disabled = false; return; }
        if (em && pw !== f.pw2.value) { err.textContent = f.pw2.value ? 'The two passwords are not the same. Tap Show to check them.' : 'Please type your password again.'; f.pw2.focus(); go.disabled = false; return; }
        const cr = await createUserWithEmailAndPassword(auth, em, pw);
        await updateProfile(cr.user, { displayName: nm });
        try { await sendEmailVerification(cr.user); } catch (x) {}
        await saveProfile(cr.user, nm);
        paintAll(cr.user); announce(cr.user); track('sign_up', { method: 'email' });
        toast('Account created. Check your inbox to verify your email, so you can send project answers.');
      } else {
        await signInWithEmailAndPassword(auth, em, pw); track('login', { method: 'email' });
      }
      done();
    } catch (x) { err.textContent = msg(x); }
    go.disabled = false;
  });
  setMode(root, 'up');
}
$$('[data-fpj-form]').forEach(h => {
  const card = document.createElement('div'); card.className = 'fpj-fcard'; card.innerHTML = formMarkup();
  h.append(card); wireForm(card, () => {}); if (h.dataset.modeStart) setMode(card, h.dataset.modeStart);
});
let modal;
function buildModal() {
  modal = document.createElement('div');
  modal.className = 'fpj-modal';
  modal.hidden = true;
  modal.innerHTML = `<div class="fpj-mbox fpj-fcard" role="dialog" aria-modal="true"><button type="button" class="fpj-mx" aria-label="Close">×</button>${formMarkup()}</div>`;
  document.body.append(modal);
  const box = modal.querySelector('.fpj-mbox');
  box.setAttribute('aria-labelledby', box.querySelector('.fpj-mt').id);
  modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('.fpj-mx')) closeModal(); });
  document.addEventListener('keydown', e => {
    if (modal.hidden) return;
    if (e.key === 'Escape') closeModal();
    if (e.key !== 'Tab') return;
    /* the Tab key stays inside the window until it's closed */
    const l = $$('button,input,a[href]', box).filter(x => x.offsetParent && !x.disabled && x.tabIndex >= 0), at = l.indexOf(document.activeElement), to = e.shiftKey ? (at <= 0 ? l[l.length - 1] : 0) : (at < 0 || at === l.length - 1 ? l[0] : 0);
    if (to) { e.preventDefault(); to.focus(); }
  });
  wireForm(box, closeModal);
}
let lastFocus = null;
function openModal(m = 'up') {
  const inline = $$('[data-fpj-form] .fpj-fcard').find(c => c.offsetParent);
  if (inline) {
    setMode(inline, m);
    inline.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => inline.querySelector(m === 'up' ? 'input[name=name]' : 'input[name=email]').focus({ preventScroll: true }), 350);
    return;
  }
  if (!modal) buildModal();
  lastFocus = document.activeElement;
  const box = modal.querySelector('.fpj-mbox');
  setMode(box, m); modal.hidden = false; root.classList.add('fpj-modal-open');
  setTimeout(() => box.querySelector(m === 'up' ? 'input[name=name]' : 'input[name=email]').focus(), 30);
}
function closeModal() {
  if (!modal) return; modal.hidden = true; root.classList.remove('fpj-modal-open');
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-fpj-auth]');
  if (!t) return;
  e.preventDefault();
  const a = t.dataset.fpjAuth;
  if (a === 'up' || a === 'in') openModal(a);
  else if (a === 'out') logOut();
  else if (a === 'verify' && user) sendEmailVerification(user).then(() => toast('Verification email sent. Check your inbox and spam folder.')).catch(x => toast(msg(x)));
  else if (a === 'delete') deleteAccount();
});
function toast(t) {
  let el = document.querySelector('.aip-toast');
  if (!el) { el = document.createElement('div'); el.className = 'aip-toast'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.textContent = t; el.classList.add('show'); clearTimeout(el._h); el._h = setTimeout(() => el.classList.remove('show'), 5200);
}

/* ---------- account bar and gate ---------- */
function paintAll(u) {
  const name = u ? (u.displayName || (u.email || '').split('@')[0]) : '';
  const nm = document.getElementById('fpj-cert-name');
  if (u && nm && !nm.value && u.displayName) { nm.value = u.displayName; nm.dispatchEvent(new Event('input')); }
}

/* ---------- profile page ---------- */
const isGoogle = u => (u.providerData || []).some(p => p.providerId === 'google.com');
const hasPassword = u => (u.providerData || []).some(p => p.providerId === 'password');
function paintProfile(u) {
  const pv = document.getElementById('v-profile');
  if (!pv) return;
  if (!u) { /* logged out: nothing personal stays on the screen */
    $$('[data-prof-name],[data-prof-av],[data-prof-meta],[data-prof-email],[data-prof-provider]', pv).forEach(el => { el.textContent = el.matches('h1') ? 'Your learning' : el.matches('[data-prof-meta]') ? 'Courses, projects and notes in one place' : ''; });
    const f = pv.querySelector('.pf-nameform'); if (f) { delete f.dataset.touched; f.reset(); }
    return;
  }
  const name = u.displayName || (u.email || '').split('@')[0];
  const since = (() => { try { return new Date(u.metadata.creationTime).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }); } catch (e) { return ''; } })();
  const set = (sel, t) => $$(sel, pv).forEach(el => { el.textContent = t; });
  set('[data-prof-name]', name);
  set('[data-prof-av]', (name || '?').charAt(0).toUpperCase());
  set('[data-prof-meta]', since ? 'Learning since ' + since : '');
  set('[data-prof-email]', u.email || '');
  set('[data-prof-provider]', [isGoogle(u) && 'Google', hasPassword(u) && 'Email and password'].filter(Boolean).join(', ') || 'Email');
  const vb = pv.querySelector('[data-prof-verify]'); if (vb) vb.hidden = u.emailVerified || isGoogle(u);
  const rb = pv.querySelector('[data-prof-reset]'); if (rb) rb.hidden = !hasPassword(u);
  const f = pv.querySelector('.pf-nameform'); if (f && !f.dataset.touched) f.name.value = u.displayName || '';
}
document.addEventListener('submit', async e => {
  const f = e.target.closest('.pf-nameform'); if (!f) return;
  e.preventDefault(); const ok = f.querySelector('.pf-ok'); const nm = f.name.value.trim();
  if (!user || !nm) { ok.textContent = 'Please type a name.'; return; }
  try { await updateProfile(user, { displayName: nm }); await saveProfile(user, nm); delete f.dataset.touched; paintAll(user); paintProfile(user); announce(user); ok.textContent = 'Saved.'; }
  catch (x) { ok.textContent = msg(x); }
});
document.addEventListener('input', e => { const f = e.target.closest('.pf-nameform'); if (f) f.dataset.touched = '1'; });
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-prof-reset]'); if (!b || !user) return;
  try { await sendPasswordResetEmail(auth, user.email); toast('Reset link sent to ' + user.email + '. Check your inbox.'); } catch (x) { toast(msg(x)); }
});

/* ---------- progress sync ---------- */
const readLocal = () => { const o = {}; PKEYS.forEach(k => { const v = localStorage.getItem(k); if (v != null) o[k] = v; }); return o; };
const parse = s => { try { return JSON.parse(s || '{}') || {}; } catch (e) { return {}; } };
async function saveProfile(u, name) {
  const d = { email: u.email || '', updatedAt: serverTimestamp() }, nm = name || u.displayName;
  try { if (u.metadata && u.metadata.creationTime) d.joined = new Date(u.metadata.creationTime).toISOString(); } catch (e) {}
  if (nm) d.name = nm;
  await setDoc(doc(db, 'users', u.uid), d, { merge: true });
}
/* a learner's own document. The profile page asks for it twice at the same moment, so those two share one request.
   Only while it's on its way, and only for the same account: every later ask reads it again */
const asking = {};
const readUser = uid => {
  if (asking[uid]) return asking[uid];
  const p = asking[uid] = getDoc(doc(db, 'users', uid)), done = () => { if (asking[uid] === p) delete asking[uid]; };
  p.then(done, done);
  return p;
};
async function pullProgress(u) {
  let cloud = {}, work = {}, there = false;
  try { const s = await readUser(u.uid); there = s.exists(); if (s.exists()) { cloud = s.data().progress || {}; work = s.data().work || {}; hasSrc = !!(s.data().stats || {}).src; } } catch (e) { return; }
  const local = readLocal(), merged = {};
  for (const k of MAPS) if (cloud[k] || local[k]) merged[k] = JSON.stringify(Object.assign({}, parse(cloud[k]), parse(local[k])));
  const cc = parse(cloud['tml-courses']), lc = parse(local['tml-courses']), courses = {};
  new Set([...Object.keys(cc), ...Object.keys(lc)]).forEach(id => {
    const a = cc[id] || {}, b = lc[id] || {}, pick = (x, y, f) => (x && y) ? f(x, y) : (x || y);
    courses[id] = { since: pick(a.since, b.since, (x, y) => x < y ? x : y), seen: pick(a.seen, b.seen, (x, y) => x > y ? x : y) };
  });
  if (Object.keys(courses).length) merged['tml-courses'] = JSON.stringify(courses);
  for (const nk of ['tml-fpj-notes', 'tml-aip-notes', 'tml-tsk-notes', 'tml-tsk-port']) {
    const ln = parse(local[nk]), cn = parse(cloud[nk]), notes = Object.assign({}, cn);
    Object.keys(ln).forEach(k => { if ((ln[k] || '').trim()) notes[k] = ln[k]; });
    if (Object.keys(notes).length) merged[nk] = JSON.stringify(notes);
  }
  /* practice: for each question, the device that touched it last wins. Plan: the newest one wins */
  const cp = parse(cloud['tml-prac']), lp = parse(local['tml-prac']), prac = Object.assign({}, cp);
  Object.keys(lp).forEach(k => { if (!prac[k] || (lp[k].t || 0) >= (prac[k].t || 0)) prac[k] = lp[k]; });
  if (Object.keys(prac).length) merged['tml-prac'] = JSON.stringify(prac);
  /* project drafts: the newest version of each. A sent one is kept as {t} only, so an older copy can't bring it back */
  const cd = parse(cloud['tml-draft']), ld = parse(local['tml-draft']), drafts = Object.assign({}, cd);
  Object.keys(ld).forEach(k => { if (!drafts[k] || (ld[k].t || 0) >= (drafts[k].t || 0)) drafts[k] = ld[k]; });
  if (Object.keys(drafts).length) merged['tml-draft'] = JSON.stringify(drafts);
  const pl = [parse(cloud['tml-plan']), parse(local['tml-plan'])].sort((a, b) => (b.u || 0) - (a.u || 0))[0];
  if (pl.u) merged['tml-plan'] = JSON.stringify(pl);
  for (const k of VALS) { const v = local[k] || cloud[k]; if (v) merged[k] = v; }
  Object.entries(merged).forEach(([k, v]) => { try { localStorage.setItem(k, v); } catch (e) {} });
  joinWork(work);
  startStats(cloud);
  pulled = true;
  window.dispatchEvent(new Event('tml-progress-sync'));
  /* nothing new on this device: the account has it all already, and saveProfile has noted today's visit */
  const now = readLocal(), same = there && Object.keys(now).length === Object.keys(cloud).length && Object.keys(now).every(k => now[k] === cloud[k]);
  if (same) sendStats(); else pushProgress(true);
  sendWork().catch(() => {});
}

/* ---------- answers inside technical skills lessons ----------
   On the device: tml-tsk-state = { '5.2': {at, max, txt, d, t: last change, r: started over}, _t: last opened, _r: course reset }.
   In the account: users/{uid}.work = { '5.2': the same as a JSON string, _r }. Only lessons that changed are sent, so two
   devices or tabs in different lessons never overwrite each other. */
let inAccount = {}, workT = null;
const oneLesson = (a, b) => {
  if (!a || !b) return a || b;
  const [o, n] = (a.t || 0) > (b.t || 0) ? [b, a] : [a, b];
  if ((n.r || 0) > (o.t || 0)) return n;
  return { ...o, ...n, txt: { ...o.txt, ...n.txt }, d: { ...o.d, ...n.d }, max: Math.max(o.max || 0, n.max || 0) };
};
function joinWork(cloud) {
  const mine = parse(localStorage.getItem(WORK)), r = Math.max(mine._r || 0, cloud._r || 0), out = { ...(mine._t && { _t: mine._t }), ...(r && { _r: r }) };
  inAccount = { _r: cloud._r || 0 };
  new Set([...Object.keys(mine), ...Object.keys(cloud)]).forEach(n => {
    if (n[0] === '_') return;
    const c = cloud[n] ? parse(cloud[n]) : null, live = x => (x && (!r || (x.t || 0) > r) ? x : null);
    if (c) inAccount[n] = c.t || 0;
    const x = oneLesson(live(c), live(mine[n]));
    if (!x) return;
    out[n] = x;
    if (c && live(mine[n]) && JSON.stringify(x) !== cloud[n]) inAccount[n] = -1;
  });
  if (Object.keys(out).length) try { localStorage.setItem(WORK, JSON.stringify(out)); } catch (e) {}
}
async function sendWork(u = user) {
  clearTimeout(workT);
  if (!u || !pulled) return;
  const s = parse(localStorage.getItem(WORK)), reset = (s._r || 0) > (inAccount._r || 0), sent = {}, out = {};
  Object.keys(s).forEach(n => {
    if (n[0] === '_' || (!reset && inAccount[n] !== undefined && (s[n].t || 0) <= inAccount[n])) return;
    const x = s[n], txt = Object.fromEntries(Object.entries(x.txt || {}).map(([k, v]) => [k, String(v).slice(0, 12000)]));
    out[n] = JSON.stringify({ ...x, txt }); sent[n] = x.t || 0;
  });
  if (reset) { sent._r = out._r = s._r; }
  if (!Object.keys(out).length) return;
  await setDoc(doc(db, 'users', u.uid), { work: out }, reset ? { mergeFields: ['work'] } : { merge: true });
  inAccount = reset ? sent : { ...inAccount, ...sent };
}
window.addEventListener('tml-work', () => { clearTimeout(workT); workT = setTimeout(() => sendWork().catch(() => {}), 2500); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sendWork().catch(() => {}); });

let pushT = null, pulled = false;
/* mergeFields: the progress map is replaced as a whole, so a course reset also clears it in the account */
/* tml-acct goes first when another tab logs out and clears this device: never send the cleared progress over the saved one */
const stillHere = () => !!localStorage.getItem('tml-acct');
const writeProgress = u => setDoc(doc(db, 'users', u.uid), { progress: readLocal(), updatedAt: serverTimestamp() }, { mergeFields: ['progress', 'updatedAt'] });
function pushProgress(now) {
  if (!user || !pulled) return;
  clearTimeout(pushT);
  pushT = setTimeout(() => { pushT = null; if (stillHere()) writeProgress(user).catch(() => {}); sendStats(); }, now ? 0 : 1500);
}
/* on log out or delete, this device forgets the account's progress (it stays in the account), so the next person on a shared computer starts clean */
const clearLocal = () => {
  PKEYS.concat('tml-acct', LOCAL).forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
  window.dispatchEvent(new Event('tml-progress-sync'));
};
async function logOut() {
  clearTimeout(pushT);
  if (user) {
    let ok = true;
    if (!pulled) await pullProgress(user);
    clearTimeout(pushT);
    try { if (!pulled) throw 0; await writeProgress(user); await sendWork(); } catch (e) { ok = false; }
    if (!ok && !confirm('Your latest answers could not be saved to your account. Check your connection and try again.\n\nLog out anyway and lose them?')) return;
    if (ok) await sendStats();
  }
  leaving = true;
  await signOut(auth);
  clearLocal();
  /* a fresh page, so nothing personal stays on the screen. acct.js shows the message after it loads */
  startAgain('You\'re logged out. Your progress is saved in your account.');
}
let leaving = false;
function startAgain(t) { try { sessionStorage.setItem('tml-bye', t); } catch (e) {} location.reload(); }
window.addEventListener('tml-progress-change', () => { newLessons(); pushProgress(false); });
/* progress typed or ticked in the last second is sent before the page goes away */
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && pushT && user && pulled) { clearTimeout(pushT); pushT = null; if (stillHere()) writeProgress(user).catch(() => {}); } });

/* ---------- learning activity: users/{uid}.stats ----------
   For the admin page: days active, minutes, when each lesson was done, wrong tries, device type and first source.
   Counts are sent as increments, so a phone and a laptop never overwrite each other. What hasn't been sent waits
   in localStorage (tml-stats) and belongs to one account. */
const DONE = { fpj: 'tml-fpj-done', aip: 'tml-aip-done', tsk: 'tml-tsk-done' };
const track = (n, p) => { try { if (window.tmlEvent) window.tmlEvent(n, p); } catch (e) {} };
const today = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
let known = null, hasSrc = false, lastInput = Date.now();
const pend = () => { const s = parse(localStorage.getItem('tml-stats')); return user && s.uid === user.uid ? s : { uid: user && user.uid }; };
const keep = s => { try { localStorage.setItem('tml-stats', JSON.stringify(s)); } catch (e) {} };
const add = (s, path, n) => { let o = s; path.slice(0, -1).forEach(k => { o = o[k] || (o[k] = {}); }); const k = path[path.length - 1]; o[k] = typeof n === 'number' ? Math.round(((o[k] || 0) + n) * 100) / 100 : n; };
const doneNow = () => { const o = new Set(); for (const c in DONE) { const d = parse(localStorage.getItem(DONE[c])); Object.keys(d).forEach(k => { if (d[k]) o.add(c + '_' + k); }); } return o; };
const deviceType = () => { const w = Math.min(screen.width, screen.height), t = matchMedia('(pointer:coarse)').matches; return !t ? 'computer' : w >= 600 ? 'tablet' : 'phone'; };
function startStats(cloud) {
  known = new Set();
  for (const c in DONE) { const d = parse(cloud[DONE[c]]); Object.keys(d).forEach(k => { if (d[k]) known.add(c + '_' + k); }); }
  newLessons();
  let seen = null; try { seen = sessionStorage.getItem('tml-visit'); sessionStorage.setItem('tml-visit', user.uid + today()); } catch (e) {}
  const s = pend();
  if (seen !== user.uid + today()) { add(s, ['days', today(), 'v'], 1); add(s, ['dev', deviceType()], 1); }
  if (!hasSrc) { const src = parse(localStorage.getItem('tml-src')); if (src.d) { s.src = src; hasSrc = true; } }
  keep(s);
}
function newLessons() {
  if (!known || !user) return;
  const now = doneNow(), s = pend(); let n = 0;
  now.forEach(k => { if (!known.has(k)) { n++; add(s, ['at', k], new Date().toISOString().slice(0, 16) + 'Z'); track('lesson_done', { course: k.slice(0, 3), lesson: k.slice(4) }); } });
  if (n) { add(s, ['days', today(), 'l'], n); keep(s); }
  known = now;
}
window.addEventListener('tml-miss', e => { if (!user || !e.detail) return; const s = pend(); add(s, ['miss', e.detail], 1); keep(s); });
['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(t => window.addEventListener(t, () => { lastInput = Date.now(); }, { passive: true, capture: true }));
/* which lesson is on the screen: the player's open lesson, or the lesson section in the middle of the page */
function onLesson() {
  const t = window.tskOpen && window.tskOpen();
  if (t && t.L) return 'tsk_' + t.L.n;
  const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2), s = e && e.closest('section.aip-mod[data-n]');
  return s ? s.id.slice(0, 3) + '_' + s.dataset.n : '';
}
const TICK = 15;
let sinceSend = 0;
setInterval(() => {
  if (!user || !pulled || document.visibilityState !== 'visible' || Date.now() - lastInput > 120000) return;
  const n = onLesson(); if (!n) return;
  const s = pend(); add(s, ['days', today(), 'm'], TICK / 60); add(s, ['min', n], TICK / 60); keep(s);
  if ((sinceSend += TICK) >= 120) sendStats();
}, TICK * 1000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sendStats(); });
let sending = false;
async function sendStats() {
  if (!user || !pulled || sending) return;
  const s = pend(); delete s.uid;
  if (!Object.keys(s).length) return;
  sending = true; sinceSend = 0;
  const u = user, inc = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? increment(v) : v && typeof v === 'object' ? inc(v) : v]));
  const out = inc(s); if (s.src) out.src = s.src;
  keep({ uid: u.uid });
  try { await setDoc(doc(db, 'users', u.uid), { stats: out }, { merge: true }); }
  catch (e) { /* put it back, together with anything new, and try again later */
    const back = pend(), put = (o, path) => Object.entries(o).forEach(([k, v]) => v && typeof v === 'object' && k !== 'src' ? put(v, path.concat(k)) : add(back, path.concat(k), v));
    put(s, []); keep(back);
  }
  sending = false;
}

/* ---------- project submissions ---------- */
const subId = (uid, k) => uid + '_' + k;
const fmtDate = ts => { try { return ts.toDate().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } };
async function loadSubs(u) {
  const out = {};
  await Promise.all(SUB_KEYS.concat(courseSubKeys()).filter((k, i, a) => a.indexOf(k) === i).map(async k => {
    try { const s = await getDoc(doc(db, 'submissions', subId(u.uid, k))); if (s.exists()) out[k] = s.data(); } catch (e) {}
  }));
  return out;
}
/* rows on the course page and, on the profile page, every course's projects (from its lesson list) */
const catProjects = (() => { try { return Object.values(JSON.parse(document.getElementById('tml-cat').textContent)).flatMap(c => (c.projects || []).map(p => p[0])); } catch (e) { return []; } })();
const courseSubKeys = () => $$('[data-fpj-sub-row]').map(r => r.dataset.fpjSubRow).concat(document.getElementById('v-profile') ? catProjects : []);
function paintSubmit(box, u, sub) {
  const st = box.querySelector('.fpj-sst'), fb = box.querySelector('.fpj-sfb'), form = box.querySelector('form');
  box.classList.toggle('out', !u);
  form.hidden = !u;
  box.querySelector('.fpj-sout').hidden = !!u;
  if (!u) { st.textContent = ''; fb.hidden = true; return; }
  const dr = draftOf(box.dataset.k, sub);
  if (!form.dataset.touched && (dr || sub)) { form.answer.value = (dr ? dr.a : sub.answer) || ''; form.link.value = (dr ? dr.l : sub.link) || ''; }
  if (sub && sub.status === 'again') st.innerHTML = '<b>Have another go.</b> Read the feedback below, change your answer here, and send it again.';
  else if (sub && sub.status === 'reviewed') st.innerHTML = `<b>Feedback ready</b> · sent ${esc(fmtDate(sub.submittedAt))}`;
  else if (sub) st.innerHTML = `<b>Sent ${esc(fmtDate(sub.submittedAt))}.</b> Mayank replies within 2 to 3 working days, right here.`;
  else st.textContent = '';
  form.querySelector('button[type=submit]').textContent = sub ? 'Update my answer' : 'Send my answer';
  box.dataset.sent = sub ? '1' : '';
  paintDraft(box, !!dr);
  if (sub && sub.feedback) { fb.hidden = false; fb.innerHTML = `<p class="aip-lab">Feedback · ${esc(fmtDate(sub.feedbackAt))}</p><div>${esc(sub.feedback).replace(/\n/g, '<br>')}</div>`; }
  else fb.hidden = true;
  box.querySelector('.fpj-sverify').hidden = u.emailVerified || (u.providerData || []).some(p => p.providerId === 'google.com');
}
/* what someone types in a project is kept as they type: tml-draft[m2] = {a: answer, l: link, t: when}. It goes with the rest of
   their progress to the account, and is dropped once the answer is sent */
const when = ts => { try { return ts.toMillis(); } catch (e) { return 0; } };
const draftOf = (k, sub) => { const d = parse(localStorage.getItem('tml-draft'))[k]; return d && (d.a || d.l) && (!sub || (d.t > when(sub.submittedAt) && (d.a !== (sub.answer || '') || d.l !== (sub.link || '')))) ? d : null; };
function keepDraft(k, d) {
  const all = parse(localStorage.getItem('tml-draft')); all[k] = { ...d, t: Date.now() };
  try { localStorage.setItem('tml-draft', JSON.stringify(all)); } catch (e) { return false; }
  window.dispatchEvent(new Event('tml-progress-change')); return true;
}
function paintDraft(box, on) {
  let e = box.querySelector('.fpj-sdraft');
  if (!e) { e = document.createElement('p'); e.className = 'fpj-sdraft'; e.setAttribute('role', 'status'); box.querySelector('button[type=submit]').after(e); }
  const t = on ? `Draft saved. Press "${box.dataset.sent ? 'Update my answer' : 'Send my answer'}" when it's ready.` : '';
  if (e.textContent !== t) e.textContent = t;
}
window.addEventListener('tml-progress-sync', () => { if (user && !leaving) $$('.fpj-submit').forEach(b => paintSubmit(b, user, lastSubs[b.dataset.k] || null)); });
function wireSubmit(box) {
  const form = box.querySelector('form');
  form.addEventListener('input', () => { form.dataset.touched = '1'; const a = form.answer.value, l = form.link.value.trim(); paintDraft(box, keepDraft(box.dataset.k, { a: a.slice(0, 15000), l: l.slice(0, 500) }) && !!(a.trim() || l)); });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!user) { openModal('up'); return; }
    const err = box.querySelector('.fpj-serr'); err.textContent = '';
    const answer = form.answer.value.trim(), link = form.link.value.trim();
    if (answer.length < 40 && !link) { err.textContent = 'Write your answer (at least a few lines), or add a link to your doc.'; return; }
    if (link && !/^https:\/\/\S+$/.test(link)) { err.textContent = 'The link should start with https://'; return; }
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      await user.reload(); user = auth.currentUser; await user.getIdToken(true);
      const ref = doc(db, 'submissions', subId(user.uid, box.dataset.k));
      const data = { uid: user.uid, k: box.dataset.k, lesson: box.dataset.n, title: box.dataset.t, name: (user.displayName || '').slice(0, 100), email: user.email || '', answer: answer.slice(0, 15000), link: link.slice(0, 500), status: 'submitted', submittedAt: serverTimestamp() };
      await setDoc(ref, data, { merge: true });
      delete form.dataset.touched; keepDraft(box.dataset.k, {});
      const s = await getDoc(ref);
      lastSubs[box.dataset.k] = s.data();
      paintSubmit(box, user, s.data());
      track('project_sent', { project: box.dataset.k });
      toast('Answer sent. Mayank replies within 2 to 3 working days.');
    } catch (x) {
      err.textContent = x && x.code === 'permission-denied' ? 'Please verify your email first (check your inbox), then send again.' : msg(x);
    }
    btn.disabled = false;
  });
}
function paintCourseSubs(u, subs) {
  $$('[data-fpj-sub-row]').forEach(r => {
    const s = subs && subs[r.dataset.fpjSubRow], em = r.querySelector('em');
    em.textContent = !u ? '' : !s ? 'Not sent' : s.status === 'again' ? 'Have another go' : s.status === 'reviewed' ? 'Feedback ready' : 'Waiting for feedback';
    r.classList.toggle('fb', !!(s && s.status !== 'submitted'));
    r.classList.toggle('sent', !!s);
  });
  window.tmlAuth.subs = subs;
  window.dispatchEvent(new Event('tml-subs'));
}

/* ---------- questions, reviews, completion pages, email choices (used by plus.js) ---------- */
const own = async (c, u = user) => (await getDocs(query(collection(db, c), where('uid', '==', u.uid)))).docs.map(d => ({ ...d.data(), id: d.id }));
/* verified again right before writing, so someone who has just clicked the link in their inbox isn't refused */
const fresh = async () => { await user.reload(); user = auth.currentUser; await user.getIdToken(true); if (!user.emailVerified) { const e = new Error(); e.code = 'tml/verify'; throw e; } return user; };
/* the database rules allow 10 questions in 24 hours for one account (limits/{uid} counts them). Keep the two numbers the same */
const ASKS = 10;
ERR['tml/many'] = `You've sent ${ASKS} questions in a day. Please send the next one tomorrow.`;
ERR['tml/verify'] = 'Please confirm your email first. The link is in your inbox (check spam too).';
const api = {
  msg,
  mine: c => own(c),
  async ask(l, t, q) {
    const u = await fresh();
    const one = { uid: u.uid, name: (u.displayName || '').slice(0, 100), email: (u.email || '').slice(0, 200), l, t: t.slice(0, 200), q: q.slice(0, 1500), status: 'open', askedAt: serverTimestamp() };
    const lim = doc(db, 'limits', u.uid); let s;
    try { s = await getDoc(lim); } catch (x) { if (x.code !== 'permission-denied') throw x; }
    if (!s) await addDoc(collection(db, 'questions'), one); /* the rules with the limit aren't published yet */
    else {
      const c = s.exists() ? s.data() : null, same = !!c && Date.now() - c.from.toMillis() < 864e5;
      if (same && c.n >= ASKS) { const e = new Error(); e.code = 'tml/many'; throw e; }
      const to = doc(collection(db, 'questions')), b = writeBatch(db);
      b.set(to, one); b.set(lim, { from: same ? c.from : serverTimestamp(), n: same ? c.n + 1 : 1, q: to.id, at: serverTimestamp() });
      await b.commit();
    }
    track('question_asked', { lesson: l });
  },
  async review(c, d) {
    const u = await fresh();
    await setDoc(doc(db, 'reviews', u.uid + '_' + c), { uid: u.uid, c, stars: d.stars, good: d.good.slice(0, 800), bad: d.bad.slice(0, 1500), name: (u.displayName || '').slice(0, 100), ok: !!d.ok, at: serverTimestamp() }, { merge: true });
    track('review_sent', { course: c, stars: d.stars });
  },
  async page(id, d) { const u = await fresh(); await setDoc(doc(db, 'certs', id), { ...d, uid: u.uid, at: serverTimestamp() }); track('completion_page', { course: d.c }); },
  dropPage: id => deleteDoc(doc(db, 'certs', id)),
  dropQuestion: id => deleteDoc(doc(db, 'questions', id)),
  async mail(d) { const r = doc(db, 'users', user.uid); if (d) { await setDoc(r, { mail: d }, { merge: true }); delete asking[user.uid]; } else { const s = await readUser(user.uid); return (s.exists() && s.data().mail) || {}; } }
};

/* ---------- delete account ---------- */
async function deleteAccount() {
  if (!user) return;
  if (!confirm('Delete your account with everything in it: progress, notes, project answers, questions, reviews and completion pages? This can\'t be undone.')) return;
  try {
    /* Firebase deletes an account only soon after a login. Check that first, so nothing is erased and then refused */
    if (Date.now() - Date.parse((await user.getIdTokenResult(true)).authTime) > 27e4) { toast(ERR['auth/requires-recent-login']); return; }
    clearTimeout(pushT); clearTimeout(workT);
    const subs = Object.keys(lastSubs).length ? lastSubs : await loadSubs(user);
    await Promise.all(Object.keys(subs).map(k => deleteDoc(doc(db, 'submissions', subId(user.uid, k))).catch(() => {})));
    await deleteDoc(doc(db, 'learnerNotes', user.uid)).catch(() => {});
    /* questions, reviews and completion pages (older database rules don't know these, so a refusal is fine) */
    await Promise.all(['questions', 'reviews', 'certs'].map(c => own(c).then(l => Promise.all(l.map(x => deleteDoc(doc(db, c, x.id))))).catch(() => {})));
    await deleteDoc(doc(db, 'reviewed', user.uid)).catch(() => {});
    /* progress in the invite-only course is kept by the server */
    await fetch('/api/invite', { method: 'DELETE', headers: { authorization: 'Bearer ' + await user.getIdToken() } }).catch(() => {});
    await deleteDoc(doc(db, 'users', user.uid)).catch(() => {});
    leaving = true;
    await deleteUser(user);
    clearLocal();
    startAgain('Your account has been deleted.');
  } catch (x) { leaving = false; toast(msg(x)); }
}

/* ---------- reviewer page (review.html) ---------- */
/* The page itself lives in js/tml-admin.js and loads only for admins, so learners never download it. */
async function reviewPage(u) {
  const el = document.getElementById('tml-review');
  if (!el) return;
  if (!u) { el.innerHTML = '<p>Log in with the account you use for the course.</p><button class="btn" data-fpj-auth="in">Log in</button>'; return; }
  let isAdmin = false;
  try { isAdmin = (await getDoc(doc(db, 'admins', u.uid))).exists(); } catch (e) {}
  if (!isAdmin) {
    el.innerHTML = '<p>This page is only for Mayank. Your courses are on your profile.</p><p><a class="btn" href="/profile/">Go to your courses</a> <button class="btn ghost" data-fpj-auth="out">Log out</button></p>';
    return;
  }
  /* the real id goes last: a document can hold a field called id too */
  const all = async c => (await getDocs(collection(db, c))).docs.map(d => ({ ...d.data(), id: d.id }));
  try {
    const m = await import(window.TML_ADMIN || '/js/tml-admin.js');
    m.start(el, {
      me: { uid: u.uid, name: u.displayName || '' }, msg, project: cfg.projectId,
      users: () => all('users'), subs: () => all('submissions'), notes: () => all('learnerNotes'),
      saveSub: (id, d) => updateDoc(doc(db, 'submissions', id), { ...d, feedbackAt: serverTimestamp() }),
      saveNote: (id, d) => setDoc(doc(db, 'learnerNotes', id), { ...d, updatedAt: serverTimestamp() }, { merge: true }),
      extra: async () => { const [questions, reviews, certs, reviewed] = await Promise.all(['questions', 'reviews', 'certs', 'reviewed'].map(all)); return { questions, reviews, certs, reviewed }; },
      answer: (id, d) => updateDoc(doc(db, 'questions', id), { ...d, answeredAt: serverTimestamp() }),
      dropQuestion: id => deleteDoc(doc(db, 'questions', id)),
      showReview: (id, on) => updateDoc(doc(db, 'reviews', id), { shown: on }),
      dropPage: id => deleteDoc(doc(db, 'certs', id)),
      saveReviewed: (id, m) => setDoc(doc(db, 'reviewed', id), m, { merge: true }),
      getPublic: async id => { const s = await getDoc(doc(db, 'public', id)); return s.exists() ? s.data().j : ''; },
      setPublic: (id, o) => setDoc(doc(db, 'public', id), { j: JSON.stringify(o) })
    });
  } catch (e) { el.innerHTML = '<p>The page didn\'t load. Check your connection and reload.</p>'; }
}

/* ---------- start ---------- */
/* token: proof of who is logged in, for our own server (netlify/functions/invite.mjs checks it) */
const token = async () => auth.currentUser ? auth.currentUser.getIdToken() : '';
window.tmlAuth = { open: openModal, logOut, user: null, admin: false, api, toast, token };
$$('.fpj-submit').forEach(wireSubmit);
const info = u => u && { name: u.displayName || (u.email || '').split('@')[0], email: u.email || '', verified: !!u.emailVerified || isGoogle(u), since: u.metadata && u.metadata.creationTime };
function announce(u) {
  window.tmlAuth.user = info(u);
  window.dispatchEvent(new CustomEvent('tml-auth-change', { detail: info(u) }));
}
/* Safari and phones block the Google popup unless its helper iframe is ready before the click,
   so get it ready in the background, after the page has settled, for signed-out visitors only. */
let warmed = false;
function warmPopup() {
  if (warmed) return; warmed = true;
  (window.requestIdleCallback || (f => setTimeout(f, 1500)))(() => getRedirectResult(auth, browserPopupRedirectResolver).catch(() => {}), { timeout: 4000 });
}
/* back from Google on an iPhone or iPad. Until it's done, the page says it's checking, not "log in" */
const back = readOnce('tml-gr');
let finishing = !!(back && back.k && Date.now() - back.t < 12e4);
async function finishGoogle() {
  root.classList.remove('fpj-out'); root.classList.add('fpj-pend');
  let bad = '';
  try { loggedIn(await signInWithCredential(auth, GoogleAuthProvider.credential(null, back.k))); } catch (e) { bad = msg(e); }
  finishing = false;
  if (bad) {
    noAnswer = true; onUser(auth.currentUser);
    if (!auth.currentUser) loginProblem(bad);
  }
}
function loginProblem(t) {
  openModal('in');
  const f = $$('.fpj-fcard').find(c => c.offsetParent); if (f) f.querySelector('.fpj-merr').textContent = t;
}
onAuthStateChanged(auth, u => { if (u || !finishing) onUser(u); });
if (finishing) finishGoogle();
else if (back && back.e !== 'cancel') noAnswer = true, setTimeout(() => { if (!user) loginProblem('Google login didn\'t finish. Please try again, or use your email and a password.'); }, 800);
let was = false;
async function onUser(u) {
  /* logged out in another tab: this one starts clean too. A page kept for the Back button is checked in acct.js */
  if (was && !u && !leaving && document.querySelector('#v-profile,#tml-review')) { location.reload(); return; }
  was = !!u;
  if (!u && !insideApp && (!sameTab || wentAndLost())) warmPopup();
  user = u; pulled = false; window.tmlAuth.admin = false;
  root.classList.remove('fpj-pend');
  root.classList.toggle('fpj-in', !!u);
  root.classList.toggle('fpj-out', !u);
  paintAll(u);
  paintProfile(u);
  announce(u);
  $$('.fpj-submit').forEach(b => paintSubmit(b, u, null));
  paintCourseSubs(u, null);
  if (u) {
    saveProfile(u).catch(() => {});
    pullProgress(u);
    getDoc(doc(db, 'admins', u.uid)).then(d => { if (d.exists() && user === u) { window.tmlAuth.admin = true; window.dispatchEvent(new Event('tml-admin')); } }).catch(() => {});
    const subs = await loadSubs(u);
    lastSubs = subs;
    $$('.fpj-submit').forEach(b => paintSubmit(b, u, subs[b.dataset.k]));
    paintCourseSubs(u, subs);
  }
  reviewPage(u);
}

