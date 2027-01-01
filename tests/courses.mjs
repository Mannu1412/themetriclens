/* Course progress in the browser, signed out: ticking lessons, badges, Continue, portfolio, the completion card and reset.
   Break into PM and AI PM must behave the same way, so both go through the same steps.
   Also checks that the profile, the admin page and the technical skills course agree on which lessons a learner's path needs,
   and that the admin page and the email job agree on when to nudge someone.
     node tests/courses.mjs        the built site in dist/ */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { serve } from './site.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const { server, base } = await serve(process.argv[2]);
const browser = await chromium.launch();

/* box, port, badge: the attribute that holds the lesson's or module's number */
const COURSES = [
  { id: 'fpj', home: '/first-pm-job/', mod: '/first-pm-job-1/', box: 'data-fpj', port: 'data-fpjp', badge: 'data-fbadge', side: '.fpj-sidel a[data-f]', num: 'f', file: 'break-into-pm-complete.png',
    card: ['THE METRIC LENS · FREE COURSE', 'Break into product', 'management', 'Completed by', 'Asha', 'Research, design, metrics, PRDs, launch and the job hunt'], dots: 12 },
  { id: 'aip', home: '/guide-ai-pm/', mod: '/guide-ai-pm-1/', box: 'data-aip', port: 'data-aipp', badge: 'data-badge', side: '.aip-sidel a[data-n]', num: 'n', file: 'ai-product-management-complete.png',
    card: ['THE METRIC LENS · FREE COURSE', 'AI product', 'management', 'Completed by', 'Asha', 'Evals, metrics, cost, design, agents and shipping'], dots: 9 }
];

/* a page with this progress already on the device. What the completion card draws is kept in window.__said and window.__dots */
async function open(path, store = {}) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: true, reducedMotion: 'reduce' });
  await ctx.route(u => u.origin !== base, r => r.abort());
  await ctx.addInitScript(s => {
    if (!sessionStorage.seeded) { sessionStorage.seeded = 1; for (const k in s) localStorage.setItem(k, typeof s[k] === 'string' ? s[k] : JSON.stringify(s[k])); }
    const P = CanvasRenderingContext2D.prototype, text = P.fillText, arc = P.arc, clear = P.fillRect;
    window.__said = []; window.__dots = 0;
    P.fillRect = function (x, y, w, h) { if (!x && !y && w === 1200 && h === 628 && this.fillStyle === '#dff1f7') { window.__said = []; window.__dots = 0; } return clear.apply(this, arguments); };
    P.fillText = function (t) { window.__said.push(t); return text.apply(this, arguments); };
    P.arc = function () { window.__dots++; return arc.apply(this, arguments); };
    window.confirm = () => true;
  }, store);
  const page = await ctx.newPage();
  page.on('pageerror', e => { throw e; });
  await page.goto(base + path, { waitUntil: 'load' });
  return page;
}
const kept = (page, k) => page.evaluate(x => JSON.parse(localStorage.getItem(x) || 'null'), k);
const raw = (page, k) => page.evaluate(x => localStorage.getItem(x), k);
const text = (page, s) => page.evaluate(x => document.querySelector(x).textContent, s);
const press = (page, s) => page.evaluate(x => document.querySelector(x).click(), s);
const all = l => Object.fromEntries(l.map(n => [n, 1]));

async function course(C) {
  const key = k => `tml-${C.id}-${k}`, link = n => `#${C.id}${n.replace('.', '-')}`;

  /* nothing done yet */
  let page = await open(C.home);
  const ids = await page.evaluate(([s, k]) => [...new Set([...document.querySelectorAll(s)].map(a => a.dataset[k]))], [C.side, C.num]);
  const mine = ids.filter(n => n.startsWith('1.')), go = `[data-${C.id}-continue]`, line = `[data-${C.id}-total]`;
  assert.equal(await text(page, go), 'Start the course →');
  assert.match(await text(page, line), /^Start with Module 0: \d+ short lessons/);
  assert.ok((await page.evaluate(() => window.__said)).some(t => t.startsWith(`🔒 Unlocks when you finish all ${ids.length} lessons (0 done)`)), 'the card starts locked');
  assert.equal(await page.evaluate(() => window.__dots), C.dots);
  await page.context().close();

  /* ticking lessons on a module page */
  page = await open(C.mod);
  await page.evaluate(() => { window.__changes = 0; addEventListener('tml-progress-change', () => window.__changes++); });
  await press(page, `input[${C.box}="${mine[0]}"]`);
  assert.deepEqual(await kept(page, key('done')), all([mine[0]]));
  assert.ok(await page.evaluate(() => window.__changes) > 0, 'the account is told about it');
  assert.match(await text(page, '.aip-toast.show'), new RegExp(`^Lesson done\\. Up next: ${mine[1].replace('.', '\\.')} `));
  assert.equal(await page.getAttribute('.aip-toast a', 'href'), link(mine[1]));
  for (const n of mine.slice(1)) await press(page, `input[${C.box}="${n}"]`);
  assert.match(await text(page, '.aip-toast'), /Module 1 badge earned! Next: 2\.1 /);
  assert.equal(await text(page, `[data-${C.id}-ph="1"]`), '✓ Done');
  assert.equal(await page.evaluate(([s, k]) => document.querySelectorAll(s + '.done[data-' + k + '^="1."]').length, [C.side.split(' ')[0] + ' ol a', C.num]), mine.length);
  await press(page, `input[${C.box}="${mine[0]}"]`);
  assert.deepEqual(await kept(page, key('done')), all(mine.slice(1)), 'a tick can be taken back');
  assert.equal(await raw(page, key('date')), null);
  await page.context().close();

  /* Continue: the last lesson opened, or the next one not done */
  const title = n => page.evaluate(([s, k, x]) => [...document.querySelectorAll(s)].find(a => a.dataset[k] === x).textContent.trim(), [C.side, C.num, n]);
  for (const [done, last, want] of [[['0.1'], '', '0.2'], [['0.1'], mine[1], mine[1]], [['0.1', mine[1]], mine[1], mine[2]], [ids.slice(1), ids.at(-1), '0.1'], [['0.1'], '99.9', '0.2']]) {
    page = await open(C.home, { [key('done')]: all(done), ...(last && { [key('last')]: last }) });
    assert.equal(await page.getAttribute(go, 'href'), link(want), `Continue after ${done.length} done, last opened ${last}`);
    assert.equal(await text(page, go), `Continue: ${await title(want)} →`);
    await page.context().close();
  }

  /* badges, and progress that arrives from the account or another tab */
  page = await open(C.home);
  assert.equal(await page.locator(`[${C.badge}].earned`).count(), 0);
  await page.evaluate(([k, v]) => { localStorage.setItem(k, v); dispatchEvent(new Event('tml-progress-sync')); }, [key('done'), JSON.stringify(all(mine))]);
  assert.deepEqual(await page.evaluate(b => [...new Set([...document.querySelectorAll(`[${b}].earned`)].map(e => e.getAttribute(b)))], C.badge), ['1']);

  /* something broken in the saved progress counts as no progress */
  await page.evaluate(k => { localStorage.setItem(k, '{broken'); dispatchEvent(new Event('tml-progress-sync')); }, key('done'));
  assert.equal(await text(page, go), 'Start the course →');
  await page.context().close();

  /* portfolio pieces show as collected on the course page */
  page = await open(C.mod);
  const piece = await page.evaluate(p => { const b = document.querySelector(`input[${p}]`); return b && b.getAttribute(p); }, C.port);
  assert.ok(piece, 'module 1 has a portfolio piece');
  await press(page, `input[${C.port}="${piece}"]`);
  assert.match(await text(page, '.aip-toast'), /^Added to your portfolio\. See it →$/);
  assert.deepEqual(await kept(page, key('port')), { [piece]: 1 });
  await page.goto(base + C.home);
  assert.equal(await page.locator(`[${C.port}-show="${piece}"].got`).count(), 1);
  await page.context().close();

  /* the last tick dates the card. Unticking takes the date away */
  page = await open(C.mod, { [key('done')]: all(ids.filter(n => n !== mine[0])) });
  await press(page, `input[${C.box}="${mine[0]}"]`);
  assert.match(await raw(page, key('date')), /^\d{4}-\d\d-\d\dT/);
  await press(page, `input[${C.box}="${mine[0]}"]`);
  assert.equal(await raw(page, key('date')), null);
  await page.context().close();

  /* finished: the card has the learner's name and the day they finished, and downloads */
  page = await open(C.home, { [key('done')]: all(ids), [key('date')]: '2026-12-20T10:00:00.000Z', [key('port')]: { x: 1 }, [key('last')]: '0.1' });
  assert.equal(await text(page, go), 'Get your completion card →');
  assert.equal(await page.getAttribute(go, 'href'), `#${C.id}-finish`);
  await page.evaluate(i => { const e = document.getElementById(i); e.value = 'Asha'; e.dispatchEvent(new Event('input')); }, `${C.id}-cert-name`);
  assert.deepEqual(await page.evaluate(() => window.__said), [...C.card, '20 December 2026 · themetriclens.com']);
  assert.equal(await page.getAttribute(`#${C.id}-cert-dl`, 'aria-disabled'), 'false');
  const [got] = await Promise.all([page.waitForEvent('download'), press(page, `#${C.id}-cert-dl`)]);
  assert.equal(got.suggestedFilename(), C.file);

  /* reset clears everything about this course */
  await press(page, `.${C.id}-reset`);
  for (const k of ['done', 'port', 'last', 'date']) assert.equal(await raw(page, key(k)), null, k);
  assert.equal(await text(page, go), 'Start the course →');
  assert.equal(await page.getAttribute(`#${C.id}-cert-dl`, 'aria-disabled'), 'true');
  await page.context().close();
}

/* which lessons count is worked out on the course page (tskNeed), on the profile and on the admin page: they must agree for every path */
async function paths() {
  let page = await open('/tech-skills/');
  const ports = [{}, ...['pm', 'ops', 'mkt', 'sales', 'other'].map(path => ({ path })), { path: 'mkt', skip5: '0' }, { skip4: '1' }, { path: 'pm', skip4: '1', skip6: '0' }];
  const need = await page.evaluate(l => l.map(p => tskNeed(p)), ports);
  await page.context().close();
  page = await open('/review.html');
  const admin = await page.evaluate(async l => { const { needed } = await import('/js/tml-admin.js'); return l.map(p => needed('tsk', { 'tml-tsk-port': JSON.stringify(p) })); }, ports);
  await page.context().close();
  assert.deepEqual(admin, need, 'the admin page counts the same lessons');
  assert.ok(new Set(need.map(l => l.length)).size > 2, 'paths leave out different lessons');
  for (let i = 0; i < ports.length; i++) {
    const say = async done => { const p = await open('/profile/', { 'tml-tsk-port': ports[i], 'tml-tsk-done': all(done) }); const t = await text(p, '.pc-card[data-course=tsk] [data-pc-status]'); await p.context().close(); return t; };
    assert.deepEqual(await Promise.all([say(need[i]), say(need[i].slice(0, -1))]), ['✓ Completed', 'In progress'], JSON.stringify(ports[i]));
  }
}

/* when to nudge someone who went quiet is written in the admin page and in the email job */
async function nudges() {
  const read = async f => { const s = await readFile(new URL('../' + f, import.meta.url), 'utf8'); return ['QUIET', 'GAP', 'NUDGES'].map(k => +(s.match(new RegExp(`\\b${k} = (\\d+)`)) || [])[1]); };
  const [admin, mail] = await Promise.all(['js/tml-admin.js', 'netlify/functions/mail.mjs'].map(read));
  assert.ok(admin.every(n => n > 0), 'found the numbers');
  assert.deepEqual(admin, mail);
}

const runs = [...COURSES.map(C => [C.id, () => course(C)]), ['paths', paths], ['nudges', nudges]];
const out = await Promise.allSettled(runs.map(r => r[1]()));
await browser.close(); server.close();
out.forEach((o, i) => console.log(runs[i][0] + ': ' + (o.status === 'fulfilled' ? 'all good' : o.reason.stack)));
process.exit(out.some(o => o.status === 'rejected') ? 1 : 0);
