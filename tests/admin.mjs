/* The admin page (js/tml-admin.js) and the page people come back to after a Google login, in a browser with made-up data.
   Learners write most of what the admin page shows, so it must never run or trip over what they write.
     python3 tools/build_pages.py dist && node tests/admin.mjs */
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
let n = 0, bad = 0;
const ok = (what, pass, extra = '') => { n++; if (!pass) bad++; console.log(pass ? 'ok  ' : 'FAIL', what, pass ? '' : extra); };
const file = f => readFile(new URL('../' + f, import.meta.url), 'utf8');
const SITE = 'https://site.test', cat = /<script type="application\/json" id="tml-cat">.*?<\/script>/s.exec(await file('review.html'))[0];
const browser = await chromium.launch(), ctx = await browser.newContext({ serviceWorkers: 'block' });
const admin = await file('js/tml-admin.js'), back = await file('signin-return.html');
await ctx.route(() => true, (r, q) => {
  const u = new URL(q.url()), html = body => r.fulfill({ contentType: 'text/html', body });
  if (u.origin !== SITE) return html('<title>elsewhere</title>');
  if (u.pathname === '/admin.js') return r.fulfill({ contentType: 'text/javascript', body: admin });
  return html(u.pathname === '/back' ? back : `<!doctype html><title>t</title>${cat}<div id="el"></div>`);
});
const page = await ctx.newPage();

/* every field a learner can write, filled with markup */
const L = '"><img src=x onerror=hit=1><b class=evil>'; /* no full stop: a lesson number is split at it */
const X = '"\'><img src=x onerror="window.hit=1"><b class=evil>', when = new Date().toISOString();
const evil = { name: X, email: X, joined: X, progress: { 'tml-courses': JSON.stringify({ fpj: { since: when, seen: when } }), 'tml-fpj-last': X, 'tml-fpj-done': JSON.stringify({ '0.1': X }), 'tml-fpj-date': X }, stats: { days: { [X]: { v: 1, l: X, m: X } }, at: { 'fpj_0.1': X }, dev: { [X]: 3 }, src: { d: X, r: X, p: X }, min: { [X]: 1 }, miss: { [X]: 1 } } };
const sub = (id, more) => ({ id, uid: 'u1', k: 'm1', lesson: '1.6', title: 'T', name: 'N', email: 'e', answer: 'A', link: '', status: 'submitted', submittedAt: when, ...more });
async function open(hash, data) {
  await page.goto(SITE + '/'); await page.goto(SITE + '/page' + hash);
  return page.evaluate(async d => {
    const { start } = await import('/admin.js'), none = async () => {}; window.hit = 0;
    await start(document.getElementById('el'), { me: { uid: 'boss', name: 'B' }, msg: e => 'ERR ' + e.message, project: 'p', users: async () => d.users, subs: async () => d.subs, notes: async () => [], extra: async () => ({ questions: d.questions || [], reviews: d.reviews || [], certs: [], reviewed: [] }), getPublic: async () => '', setPublic: none, saveReviewed: none, saveNote: none, saveSub: none });
    const look = () => ({ hit: window.hit, evil: document.querySelectorAll('.evil,img[src=x]').length });
    await new Promise(k => setTimeout(k, 150)); const one = look(), b = document.querySelector('[data-who],[data-open]'); if (b) b.click();
    await new Promise(k => setTimeout(k, 150)); const two = look();
    return { hit: one.hit || two.hit, evil: one.evil + two.evil, text: document.getElementById('el').textContent, dialog: !!document.querySelector('dialog[open]'), links: [...document.querySelectorAll('.rv-links a')].map(a => a.getAttribute('href')) };
  }, data);
}
const users = [{ id: 'u1', ...evil }];
const safe = (what, r) => ok(what, !r.hit && !r.evil && r.dialog && !/^ERR/.test(r.text), JSON.stringify({ ...r, text: r.text.slice(0, 80) }));
safe('learners: markup stays text', await open('#learners', { users, subs: [] }));
safe('project answers: markup stays text', await open('#answers', { users, subs: [sub('u1_m1', { lesson: L, title: X, name: X, email: X, answer: X, link: 'https://' + X.replace(/ /g, '') })] }));
safe('questions: markup stays text', await open('#questions', { users, subs: [], questions: [{ id: 'q1', uid: 'u1', l: 'fpj_0.1', t: X, q: X, name: X, email: X, status: 'open', askedAt: when }] }));
safe('reviews: markup stays text', await open('#reviews', { users, subs: [], reviews: [{ id: 'u1_fpj', uid: 'u1', c: 'fpj', stars: 5, good: X, bad: X, name: X, ok: true, at: when }] }));
const r = await open('#answers', { users: [{ id: 'u1', name: 'N', email: 'e' }], subs: [sub('u1_m1')] });
ok('the link to a project still works', r.links.includes('/first-pm-job-1/#fpj1-6'), r.links.join());
for (const path of ['constructor', '__proto__', 'toString']) {
  const o = await open('#learners', { users: [{ id: 'u1', name: 'Odd', progress: { 'tml-tsk-last': '1.1', 'tml-tsk-port': JSON.stringify({ path }) } }, { id: 'u2', name: 'Plain' }], subs: [] });
  ok(`one learner with an odd path (${path}) doesn't stop the page`, /Plain/.test(o.text), o.text.slice(0, 80));
}

/* back from Google: only ever to a page of this site */
for (const [from, to] of [[SITE + '/profile/?a=1#pf-notes', '/profile/?a=1#pf-notes'], [SITE + '//elsewhere.test/x', null], [SITE + '/\\elsewhere.test/x', null], ['https://elsewhere.test/', '/profile/']]) {
  await page.goto(SITE + '/');
  await page.evaluate(u => localStorage.setItem('tml-gs', JSON.stringify({ s: 'tml.1', u, t: Date.now() })), from);
  await page.goto(SITE + '/back#state=tml.1&access_token=t').catch(() => {}); await page.waitForURL(u => u.pathname !== '/back');
  const u = new URL(page.url()); ok('after a Google login from ' + from, u.origin === SITE && (!to || u.pathname + u.search + u.hash === to), page.url());
}
await page.goto(SITE + '/'); await page.evaluate(() => { localStorage.removeItem('tml-gr'); localStorage.setItem('tml-gs', JSON.stringify({ s: 'tml.1', u: location.href, t: Date.now() })); });
await page.goto(SITE + '/back#state=tml.2&access_token=t'); await page.waitForURL(u => u.pathname !== '/back');
ok('a login nobody started here is refused', await page.evaluate(() => { const g = JSON.parse(localStorage.getItem('tml-gr')); return g.e === 'failed' && !g.k; }));

await browser.close();
console.log(`${n - bad}/${n}`);
process.exit(bad ? 1 : 0);
