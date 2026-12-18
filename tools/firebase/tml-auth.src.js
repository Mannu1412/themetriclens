/* The Metric Lens: course accounts (Firebase Auth) and project submissions (Firestore).
   Source for /js/tml-auth.js. Build: see auth/README.md. Loaded by the site-wide account script
   (acct.js) on course and profile pages, for signed-in visitors, or when someone clicks Log in.
   Only runs when window.TML_FB (the public web config) is set. */
import { initializeApp } from 'firebase/app';
import {
  initializeAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signInWithPopup, GoogleAuthProvider, sendEmailVerification, sendPasswordResetEmail,
  updateProfile, signOut, connectAuthEmulator, deleteUser, browserLocalPersistence, indexedDBLocalPersistence,
  browserPopupRedirectResolver, getRedirectResult
} from 'firebase/auth';
import {
  getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, deleteDoc, collection, getDocs,
  query, orderBy, serverTimestamp, updateDoc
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
  'tml-aip-done', 'tml-aip-port', 'tml-aip-notes', 'tml-aip-tried', 'tml-aip-date', 'tml-aip-last', 'tml-courses'];
const MAPS = ['tml-fpj-done', 'tml-fpj-port', 'tml-fpj-tried', 'tml-aip-done', 'tml-aip-port', 'tml-aip-tried'];
const VALS = ['tml-fpj-date', 'tml-fpj-last', 'tml-aip-date', 'tml-aip-last'];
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

/* ---------- sign-in form (inline on module pages, modal elsewhere) ---------- */
const GOOGLE_SVG = '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
let fid = 0;
function formMarkup() {
  const n = ++fid;
  return `<h3 class="fpj-mt" id="fpj-mt${n}">Create your free account</h3>
  <div class="fpj-mtabs" role="tablist"><button type="button" data-mode="up" class="on">Sign up</button><button type="button" data-mode="in">Log in</button></div>
  <button type="button" class="fpj-google">${GOOGLE_SVG}<span>Continue with Google</span></button>
  <p class="fpj-mor"><span>or with email</span></p>
  <form class="fpj-mform" novalidate>
    <label class="fpj-mname">Your name<input name="name" type="text" autocomplete="name" maxlength="60" placeholder="Shown on your completion card"></label>
    <label>Email<input name="email" type="email" autocomplete="email" required></label>
    <label>Password<input name="pw" type="password" autocomplete="new-password" minlength="6" required placeholder="At least 6 characters"></label>
    <p class="fpj-merr" role="alert"></p>
    <button type="submit" class="btn fpj-mgo">Create account</button>
    <button type="button" class="fpj-mforgot">Forgot your password?</button>
  </form>
  <p class="fpj-mfine">No spam. Your email is used only for your account and my feedback on your projects. <a href="#privacy">Privacy</a></p>`;
}
function setMode(root, m) {
  root.dataset.mode = m;
  $$('.fpj-mtabs button', root).forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  root.querySelector('.fpj-mt').textContent = m === 'up' ? 'Create your free account' : 'Welcome back';
  root.querySelector('.fpj-mname').hidden = m !== 'up';
  root.querySelector('.fpj-mgo').textContent = m === 'up' ? 'Create account' : 'Log in';
  root.querySelector('.fpj-mforgot').hidden = m === 'up';
  root.querySelector('input[name=pw]').autocomplete = m === 'up' ? 'new-password' : 'current-password';
  root.querySelector('input[name=pw]').placeholder = m === 'up' ? 'At least 6 characters' : '';
  root.querySelector('.fpj-merr').textContent = '';
}
function wireForm(root, done) {
  const f = root.querySelector('form'), err = root.querySelector('.fpj-merr');
  $$('.fpj-mtabs button', root).forEach(b => b.addEventListener('click', () => setMode(root, b.dataset.mode)));
  root.querySelector('.fpj-google').addEventListener('click', async () => {
    err.textContent = '';
    try { await signInWithPopup(auth, new GoogleAuthProvider(), browserPopupRedirectResolver); done(); } catch (e) { err.textContent = msg(e); }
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
        const cr = await createUserWithEmailAndPassword(auth, em, pw);
        await updateProfile(cr.user, { displayName: nm });
        try { await sendEmailVerification(cr.user); } catch (x) {}
        await saveProfile(cr.user, nm);
        paintAll(cr.user); announce(cr.user);
        toast('Account created. Check your inbox to verify your email, so you can send project answers.');
      } else {
        await signInWithEmailAndPassword(auth, em, pw);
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
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });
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
  if (!pv || !u) return;
  const name = u.displayName || (u.email || '').split('@')[0];
  const since = (() => { try { return new Date(u.metadata.creationTime).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }); } catch (e) { return ''; } })();
  const set = (sel, t) => $$(sel, pv).forEach(el => { el.textContent = t; });
  set('[data-prof-name]', name);
  set('[data-prof-av]', (name || '?').charAt(0).toUpperCase());
  set('[data-prof-meta]', [u.email, since && 'learning since ' + since].filter(Boolean).join(' · '));
  set('[data-prof-email]', u.email || '');
  set('[data-prof-provider]', [isGoogle(u) && 'Google', hasPassword(u) && 'Email and password'].filter(Boolean).join(', ') || 'Email');
  set('[data-prof-since]', since);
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
async function pullProgress(u) {
  let cloud = {};
  try { const s = await getDoc(doc(db, 'users', u.uid)); if (s.exists()) cloud = s.data().progress || {}; } catch (e) { return; }
  const local = readLocal(), merged = {};
  for (const k of MAPS) if (cloud[k] || local[k]) merged[k] = JSON.stringify(Object.assign({}, parse(cloud[k]), parse(local[k])));
  const cc = parse(cloud['tml-courses']), lc = parse(local['tml-courses']), courses = {};
  new Set([...Object.keys(cc), ...Object.keys(lc)]).forEach(id => {
    const a = cc[id] || {}, b = lc[id] || {}, pick = (x, y, f) => (x && y) ? f(x, y) : (x || y);
    courses[id] = { since: pick(a.since, b.since, (x, y) => x < y ? x : y), seen: pick(a.seen, b.seen, (x, y) => x > y ? x : y) };
  });
  if (Object.keys(courses).length) merged['tml-courses'] = JSON.stringify(courses);
  for (const nk of ['tml-fpj-notes', 'tml-aip-notes']) {
    const ln = parse(local[nk]), cn = parse(cloud[nk]), notes = Object.assign({}, cn);
    Object.keys(ln).forEach(k => { if ((ln[k] || '').trim()) notes[k] = ln[k]; });
    if (Object.keys(notes).length) merged[nk] = JSON.stringify(notes);
  }
  for (const k of VALS) { const v = local[k] || cloud[k]; if (v) merged[k] = v; }
  Object.entries(merged).forEach(([k, v]) => { try { localStorage.setItem(k, v); } catch (e) {} });
  pulled = true;
  window.dispatchEvent(new Event('tml-progress-sync'));
  pushProgress(true);
}
let pushT = null, pulled = false;
/* mergeFields: the progress map is replaced as a whole, so a course reset also clears it in the account */
const writeProgress = u => setDoc(doc(db, 'users', u.uid), { progress: readLocal(), updatedAt: serverTimestamp() }, { mergeFields: ['progress', 'updatedAt'] });
function pushProgress(now) {
  if (!user || !pulled) return;
  clearTimeout(pushT);
  pushT = setTimeout(() => { writeProgress(user).catch(() => {}); }, now ? 0 : 1500);
}
/* on log out or delete, this device forgets the account's progress (it stays in the account), so the next person on a shared computer starts clean */
const clearLocal = () => {
  PKEYS.concat('tml-acct').forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
  window.dispatchEvent(new Event('tml-progress-sync'));
};
async function logOut() {
  clearTimeout(pushT);
  if (user && pulled) await writeProgress(user).catch(() => {});
  await signOut(auth);
  clearLocal();
  toast('You\'re logged out. Your progress is saved in your account.');
}
window.addEventListener('tml-progress-change', () => pushProgress(false));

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
const courseSubKeys = () => $$('[data-fpj-sub-row]').map(r => r.dataset.fpjSubRow);
function paintSubmit(box, u, sub) {
  const st = box.querySelector('.fpj-sst'), fb = box.querySelector('.fpj-sfb'), form = box.querySelector('form');
  box.classList.toggle('out', !u);
  form.hidden = !u;
  box.querySelector('.fpj-sout').hidden = !!u;
  if (!u) { st.textContent = ''; fb.hidden = true; return; }
  if (sub && !form.dataset.touched) { form.answer.value = sub.answer || ''; form.link.value = sub.link || ''; }
  if (sub && sub.status === 'reviewed') st.innerHTML = `<b>Feedback ready</b> · sent ${esc(fmtDate(sub.submittedAt))}`;
  else if (sub) st.innerHTML = `<b>Sent ${esc(fmtDate(sub.submittedAt))}.</b> I'll reply within 2 to 3 working days, right here.`;
  else st.textContent = '';
  form.querySelector('button[type=submit]').textContent = sub ? 'Update my answer' : 'Send my answer';
  if (sub && sub.feedback) { fb.hidden = false; fb.innerHTML = `<p class="aip-lab">My feedback · ${esc(fmtDate(sub.feedbackAt))}</p><div>${esc(sub.feedback).replace(/\n/g, '<br>')}</div>`; }
  else fb.hidden = true;
  box.querySelector('.fpj-sverify').hidden = u.emailVerified || (u.providerData || []).some(p => p.providerId === 'google.com');
}
function wireSubmit(box) {
  const form = box.querySelector('form');
  form.addEventListener('input', () => { form.dataset.touched = '1'; });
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
      const data = { uid: user.uid, k: box.dataset.k, lesson: box.dataset.n, title: box.dataset.t, name: user.displayName || '', email: user.email || '', answer: answer.slice(0, 15000), link: link.slice(0, 500), status: 'submitted', submittedAt: serverTimestamp() };
      await setDoc(ref, data, { merge: true });
      delete form.dataset.touched;
      const s = await getDoc(ref);
      lastSubs[box.dataset.k] = s.data();
      paintSubmit(box, user, s.data());
      toast('Answer sent. I\'ll reply with feedback within 2 to 3 working days.');
    } catch (x) {
      err.textContent = x && x.code === 'permission-denied' ? 'Please verify your email first (check your inbox), then send again.' : msg(x);
    }
    btn.disabled = false;
  });
}
function paintCourseSubs(u, subs) {
  $$('[data-fpj-sub-row]').forEach(r => {
    const s = subs && subs[r.dataset.fpjSubRow], em = r.querySelector('em');
    em.textContent = !u ? '' : !s ? 'Not sent' : s.status === 'reviewed' ? 'Feedback ready' : 'Waiting for feedback';
    r.classList.toggle('fb', !!(s && s.status === 'reviewed'));
    r.classList.toggle('sent', !!s);
    const fb = r.querySelector('[data-fpj-sub-fb]');
    if (fb) { fb.hidden = !(s && s.feedback); if (s && s.feedback) fb.innerHTML = `<p class="aip-lab">My feedback · ${esc(fmtDate(s.feedbackAt))}</p><div>${esc(s.feedback).replace(/\n/g, '<br>')}</div>`; }
  });
  const all = Object.values(subs || {});
  $$('[data-prof-sent]').forEach(el => { el.textContent = all.length; });
  $$('[data-prof-fb]').forEach(el => { el.textContent = all.filter(x => x.status === 'reviewed').length; });
}

/* ---------- delete account ---------- */
async function deleteAccount() {
  if (!user) return;
  if (!confirm('Delete your account, your saved progress and your project answers? This can\'t be undone.')) return;
  try {
    const subs = Object.keys(lastSubs).length ? lastSubs : await loadSubs(user);
    await Promise.all(Object.keys(subs).map(k => deleteDoc(doc(db, 'submissions', subId(user.uid, k))).catch(() => {})));
    await deleteDoc(doc(db, 'users', user.uid)).catch(() => {});
    await deleteUser(user);
    clearLocal();
    toast('Your account has been deleted.');
  } catch (x) { toast(msg(x)); }
}

/* ---------- reviewer page (review.html) ---------- */
async function reviewPage(u) {
  const el = document.getElementById('tml-review');
  if (!el) return;
  if (!u) { el.innerHTML = '<p>Log in with the account you use for the course.</p><button class="btn" data-fpj-auth="in">Log in</button>'; return; }
  let isAdmin = false;
  try { isAdmin = (await getDoc(doc(db, 'admins', u.uid))).exists(); } catch (e) {}
  if (!isAdmin) {
    el.innerHTML = `<p>This account can't review submissions yet.</p><p>To make it a reviewer: in the Firebase console, open Firestore, create a collection called <code>admins</code>, and add a document whose ID is:</p><pre>${esc(u.uid)}</pre><p>Leave the document's fields empty (or add <code>name</code>), save, and reload this page.</p><button class="btn ghost" data-fpj-auth="out">Log out</button>`;
    return;
  }
  el.innerHTML = `<div class="ad-tabs" role="tablist"><button type="button" data-t="learners">Learners</button><button type="button" data-t="answers">Project answers <b data-ad-pend hidden></b></button></div>
    <section data-ad="learners"><p>Loading learners…</p></section><section data-ad="answers" hidden><p>Loading submissions…</p></section>`;
  const tab = t => {
    $$('.ad-tabs button', el).forEach(b => b.classList.toggle('on', b.dataset.t === t));
    $$('[data-ad]', el).forEach(s => { s.hidden = s.dataset.ad !== t; });
    history.replaceState(null, '', t === 'answers' ? '#answers' : location.pathname);
  };
  $$('.ad-tabs button', el).forEach(b => b.addEventListener('click', () => tab(b.dataset.t)));
  tab(location.hash === '#answers' ? 'answers' : 'learners');
  learnersPanel(el.querySelector('[data-ad="learners"]'));
  answersPanel(el.querySelector('[data-ad="answers"]'), el.querySelector('[data-ad-pend]'));
}

/* ---------- admin: learners and their course progress (read from users/{uid}) ---------- */
const CAT = (() => { try { return JSON.parse(document.getElementById('tml-cat').textContent) || {}; } catch (e) { return {}; } })();
const CCOL = { fpj: '#c0245e', aip: '#3a5ba8' };
const tsMs = v => !v ? 0 : typeof v.toMillis === 'function' ? v.toMillis() : (Date.parse(v) || 0);
const day = ms => ms ? new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const ago = ms => {
  if (!ms) return '';
  const d = Math.floor((Date.now() - ms) / 864e5);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 30 ? `${d} days ago` : day(ms);
};
function learner(id, d) {
  const p = d.progress || {}, rec = parse(p['tml-courses']);
  const cs = Object.keys(CAT).map(cid => {
    const c = CAT[cid], done = parse(p[`tml-${cid}-done`]), n = c.ids.filter(i => done[i]).length, r = rec[cid] || {};
    return { cid, title: c.title, n, total: c.ids.length, started: n > 0 || !!p[`tml-${cid}-last`] || !!r.since,
      finished: n > 0 && n === c.ids.length, seen: tsMs(r.seen || r.since) };
  });
  const email = d.email || '';
  return { id, name: d.name || email.split('@')[0] || '(no name)', email, joined: tsMs(d.joined), cs,
    last: Math.max(tsMs(d.updatedAt), ...cs.map(c => c.seen), 0), done: cs.reduce((t, c) => t + c.n, 0) };
}
async function learnersPanel(box) {
  let L = [];
  try { L = (await getDocs(collection(db, 'users'))).docs.map(s => learner(s.id, s.data())); }
  catch (x) { box.innerHTML = `<p>${esc(msg(x))}</p>`; return; }
  const week = Date.now() - 7 * 864e5;
  const isOn = l => l.cs.some(c => c.started);
  const stat = (n, t) => `<div class="ln-stat"><b>${n}</b><span>${t}</span></div>`;
  const cids = Object.keys(CAT);
  box.innerHTML = `<div class="ln-stats">${stat(L.length, 'Sign-ups')}${stat(L.filter(isOn).length, 'Started a course')}${stat(L.filter(l => l.last >= week).length, 'Active in the last 7 days')}${stat(L.filter(l => l.cs.some(c => c.finished)).length, 'Finished a course')}</div>
    <div class="ln-cstats">${cids.map(cid => { const s = L.map(l => l.cs.find(c => c.cid === cid)); return `<span><b>${esc(CAT[cid].title)}</b>: ${s.filter(c => c.started).length} started, ${s.filter(c => c.finished).length} finished</span>`; }).join('')}</div>
    <div class="ln-tools"><input type="search" placeholder="Search name or email" aria-label="Search learners">
      <select aria-label="Show" data-ln-f><option value="all">Everyone</option><option value="on">Started a course</option><option value="off">Not started yet</option>${cids.map(cid => `<option value="c:${cid}">${esc(CAT[cid].title)}</option>`).join('')}</select>
      <select aria-label="Sort" data-ln-s><option value="last">Last active first</option><option value="new">Newest sign-ups first</option><option value="done">Most lessons done</option></select>
      <button type="button" class="btn ghost" data-ln-csv>Download CSV</button></div>
    <p class="ln-count" aria-live="polite"></p><div class="ln-list"></div>
    <p class="ln-note">Sign-ups counts accounts that still exist. "Joined" shows up the next time an older account visits the site. Last active is the last time they opened the site signed in.</p>`;
  const q = box.querySelector('input'), f = box.querySelector('[data-ln-f]'), so = box.querySelector('[data-ln-s]');
  const row = l => {
    const on = l.cs.filter(c => c.started);
    const cs = on.length ? on.map(c => `<div class="ln-c ${c.finished ? 'fin' : ''}" style="--cc:${CCOL[c.cid] || 'var(--red)'}"><span class="t" title="${esc(c.title)}">${esc(c.title)}</span><span class="bar"><i style="width:${c.total ? c.n / c.total * 100 : 0}%"></i></span><span class="n">${c.finished ? '✓ Finished' : `${c.n} of ${c.total}`}</span></div>`).join('')
      : '<span class="ln-none">Hasn\'t started a course yet</span>';
    return `<article class="ln-row"><div class="ln-who"><b>${esc(l.name)}</b><span>${esc(l.email)}</span></div><div class="ln-cs">${cs}</div>
      <div class="ln-when"><span>Last active <b>${esc(ago(l.last) || 'not yet')}</b></span>${l.joined ? `<span>Joined ${esc(day(l.joined))}</span>` : ''}</div></article>`;
  };
  const shown = () => {
    const t = q.value.trim().toLowerCase(), fv = f.value;
    const out = L.filter(l => (!t || (l.name + ' ' + l.email).toLowerCase().includes(t))
      && (fv === 'all' || (fv === 'on' ? isOn(l) : fv === 'off' ? !isOn(l) : l.cs.some(c => c.started && 'c:' + c.cid === fv))));
    const k = so.value === 'new' ? (l => l.joined) : so.value === 'done' ? (l => l.done) : (l => l.last);
    return out.sort((a, b) => k(b) - k(a) || b.last - a.last);
  };
  const paint = () => {
    const s = shown();
    box.querySelector('.ln-count').textContent = s.length === L.length ? `Showing everyone (${L.length})` : `Showing ${s.length} of ${L.length}`;
    box.querySelector('.ln-list').innerHTML = s.map(row).join('') || '<p>No one matches.</p>';
  };
  [q, f, so].forEach(i => i.addEventListener('input', paint));
  box.querySelector('[data-ln-csv]').addEventListener('click', () => {
    const cell = v => `"${String(v).replace(/"/g, '""')}"`;
    const head = ['Name', 'Email', 'Joined', 'Last active', ...cids.map(cid => CAT[cid].title + ' (lessons done)')];
    const lines = [head].concat(shown().map(l => [l.name, l.email, day(l.joined), day(l.last), ...l.cs.map(c => c.started ? `${c.n} of ${c.total}` : '')]));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + lines.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
    a.download = `metric-lens-learners-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.append(a); a.click(); setTimeout(() => { a.parentNode.removeChild(a); }, 0);
  });
  paint();
}

/* ---------- admin: project answers ---------- */
async function answersPanel(el, pendBadge) {
  el.innerHTML = '<p>Loading submissions…</p>';
  let rows = [];
  try { rows = (await getDocs(query(collection(db, 'submissions'), orderBy('submittedAt', 'desc')))).docs.map(d => ({ id: d.id, ...d.data() })); }
  catch (x) { el.innerHTML = `<p>${esc(msg(x))}</p>`; return; }
  const pend = rows.filter(r => r.status !== 'reviewed');
  if (pendBadge && pend.length) { pendBadge.textContent = pend.length; pendBadge.hidden = false; }
  const card = r => `<article class="rv-card ${r.status === 'reviewed' ? 'done' : ''}" data-id="${esc(r.id)}">
    <header><b>${esc(r.name || '(no name)')}</b> <span>${esc(r.email)}</span><em>${esc(r.lesson)} ${esc(r.title || '')}</em><time>${esc(fmtDate(r.submittedAt))}</time></header>
    ${r.link ? `<p><a href="${esc(r.link)}" target="_blank" rel="noopener nofollow">${esc(r.link)}</a></p>` : ''}
    <div class="rv-ans">${esc(r.answer).replace(/\n/g, '<br>')}</div>
    <label>Your feedback<textarea rows="6">${esc(r.feedback || '')}</textarea></label>
    <div class="rv-act"><button class="btn" type="button">${r.status === 'reviewed' ? 'Update feedback' : 'Send feedback'}</button><span class="rv-st">${r.status === 'reviewed' ? 'Sent ' + esc(fmtDate(r.feedbackAt)) : 'Waiting'}</span></div>
  </article>`;
  el.innerHTML = `<p class="rv-sum"><b>${pend.length}</b> waiting for feedback · ${rows.length} in total</p>
    <div class="rv-tabs"><button type="button" class="on" data-f="pend">Waiting</button><button type="button" data-f="all">All</button></div>
    <div class="rv-list">${rows.map(card).join('') || '<p>No submissions yet.</p>'}</div>`;
  const setF = f => { $$('.rv-tabs button', el).forEach(b => b.classList.toggle('on', b.dataset.f === f)); $$('.rv-card', el).forEach(c => { c.hidden = f === 'pend' && c.classList.contains('done'); }); };
  $$('.rv-tabs button', el).forEach(b => b.addEventListener('click', () => setF(b.dataset.f))); setF('pend');
  $$('.rv-card', el).forEach(c => c.querySelector('.rv-act button').addEventListener('click', async () => {
    const t = c.querySelector('textarea').value.trim(); if (!t) return;
    const b = c.querySelector('.rv-act button'); b.disabled = true;
    try { await updateDoc(doc(db, 'submissions', c.dataset.id), { feedback: t.slice(0, 15000), feedbackAt: serverTimestamp(), status: 'reviewed' }); c.classList.add('done'); c.querySelector('.rv-st').textContent = 'Sent just now'; b.textContent = 'Update feedback'; }
    catch (x) { c.querySelector('.rv-st').textContent = msg(x); }
    b.disabled = false;
  }));
}

/* ---------- start ---------- */
window.tmlAuth = { open: openModal, logOut, user: null, admin: false };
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
onAuthStateChanged(auth, async u => {
  if (!u) warmPopup();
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
});

