/* The site's emails. Netlify runs this every hour from 9:30 am to 7:30 pm in India.
   It does nothing until these are set in Netlify > Project configuration > Environment variables:
     RESEND_API_KEY  from resend.com, after themetriclens.com is verified there
     FIREBASE_KEY    the service account key file, pasted whole
     MAIL_FROM       for example: Mayank from The Metric Lens <mayank@themetriclens.com>
   Optional:
     MAIL_REPLY_TO   where replies go. Without it, emails don't ask people to reply
     MAIL_ONLY_TO    one address. While this is set, nobody else gets an email. Use it to test
   Rules: feedback and answers go out once each. A nudge goes out after 3 days away and once more a week later, then never again. */
import { readKey, connect, stopUrl } from '../lib/google.mjs';
import { feedback, answer, nudge, whereTheyAre } from '../lib/letters.mjs';

const DAY = 864e5, QUIET = 3, GAP = 7, NUDGES = 2; /* same numbers as the admin page (tml-admin.js) */
const PER_RUN = 25, STOP_AFTER = 20000; /* Netlify stops a run after 30 seconds */
const ms = v => Date.parse(v || '') || 0;

export async function run(now = Date.now()) {
  const env = process.env, key = readKey();
  if (!key || !env.RESEND_API_KEY || !env.MAIL_FROM) return 'not set up';
  const db = await connect(key), began = Date.now(), only = (env.MAIL_ONLY_TO || '').trim().toLowerCase();
  let sent = 0, full = false;
  const room = () => !full && sent < PER_RUN && Date.now() - began < STOP_AFTER;

  /* claim first, then send. If sending fails, the claim goes away and the next run tries again */
  async function send(id, uid, to, kind, l) {
    if (!to || (only && to.toLowerCase() !== only) || !(await db.create('mail', id, { uid, kind, at: new Date(now) }))) return false;
    const stop = stopUrl(key, uid, kind); let r = null;
    try {
      r = await fetch((env.TEST_RESEND || 'https://api.resend.com') + '/emails', {
        method: 'POST', headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json', 'idempotency-key': id.slice(0, 250) },
        body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject: l.subject, text: l.text, html: l.html, ...(env.MAIL_REPLY_TO && { reply_to: env.MAIL_REPLY_TO }), headers: { 'List-Unsubscribe': `<${stop}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } })
      });
    } catch (e) {}
    if (!r || !r.ok) { await db.drop('mail/' + id); console.log(`email not sent (${r ? r.status : 'no answer'})`); if (!r || r.status === 429 || r.status === 401 || r.status === 403 || r.status >= 500) full = true; return false; }
    sent++; await new Promise(ok => setTimeout(ok, env.TEST_RESEND ? 0 : 550)); /* Resend allows two a second */
    return true;
  }
  const uidOk = u => typeof u === 'string' && /^[\w-]{1,128}$/.test(u);
  const people = async uids => Object.fromEntries((await Promise.all([...new Set(uids)].map(u => db.get('users/' + u)))).filter(Boolean).map(u => [u.id, u]));

  /* 1. feedback on projects, and answers to questions, from the last 3 days */
  const [subs, qs] = await Promise.all([db.between('submissions', 'feedbackAt', now - 3 * DAY), db.between('questions', 'answeredAt', now - 3 * DAY)]);
  const work = [
    ...subs.filter(s => uidOk(s.uid) && s.feedback && (s.status === 'reviewed' || s.status === 'again')).map(s => ({ x: s, id: `feedback_${s.id}_${ms(s.submittedAt)}`, make: feedback })),
    ...qs.filter(q => uidOk(q.uid) && q.answer && q.status === 'answered').map(q => ({ x: q, id: `answer_${q.id}`, make: answer }))
  ];
  if (work.length) {
    const uids = work.map(w => w.x.uid), [to, who] = await Promise.all([db.emails(uids), people(uids)]);
    for (const w of work) { if (!room()) break; const u = who[w.x.uid]; if (u && !(u.mail && u.mail.work === false) && to[w.x.uid] && (await db.get('learnerNotes/' + w.x.uid) || {}).label !== 'Do not email') await send(w.id, w.x.uid, to[w.x.uid], 'work', w.make(w.x, stopUrl(key, w.x.uid, 'work'))); }
  }

  /* 2. nudges, in the evening only */
  if (new Date(now).getUTCHours() >= 12) {
    /* away for more than two weeks before the first nudge: leave them alone, so old accounts don't get a surprise email */
    const away = (await db.between('users', 'updatedAt', now - 30 * DAY, now - QUIET * DAY, 500)).reverse(), admins = new Set(away.length ? await db.ids('admins') : []), list = [];
    for (const u of away) {
      if (admins.has(u.id) || (u.mail && u.mail.nudge === false)) continue;
      const at = whereTheyAre(u.progress); if (at.started && !at.best) continue; /* finished what they started */
      const last = Math.max(ms(u.updatedAt), at.best ? at.best.seen : 0); if (last > now - QUIET * DAY) continue;
      list.push({ u, at, last });
    }
    if (list.length) {
      const to = await db.emails(list.map(x => x.u.id));
      for (const { u, at, last } of list) {
        if (!room()) break; if (!to[u.id]) continue;
        const n = await db.get('learnerNotes/' + u.id) || {}, times = +n.nudges || 0;
        if (n.label === 'Do not email' || times >= NUDGES || (n.mailed && ms(n.mailed) > now - GAP * DAY) || (!times && last < now - 14 * DAY)) continue;
        if (await send(`nudge_${u.id}_${times + 1}`, u.id, to[u.id], 'nudge', nudge(u, at, times + 1 === NUDGES, !!env.MAIL_REPLY_TO, stopUrl(key, u.id, 'nudge'))))
          await db.set('learnerNotes/' + u.id, { nudges: times + 1, mailed: new Date(now).toISOString() }, ['nudges', 'mailed']);
      }
    }
  }
  /* the admin page reads this to know that emails go out on their own */
  if (!only && !full) await db.set('public/mail', { j: JSON.stringify({ at: new Date(now).toISOString() }) }, ['j']);
  return `${sent} sent`;
}

export default async () => { console.log('emails:', await run()); };
export const config = { schedule: '0 4-14 * * *' };
