/* What the site's emails say, and which lesson to send someone back to. */
import CAT from './catalog.mjs';

const SITE = 'https://themetriclens.com';
const BASE = { fpj: '/first-pm-job-', aip: '/guide-ai-pm-', tsk: '/tech-skills-' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const parse = s => { try { return JSON.parse(s || '{}') || {}; } catch (e) { return {}; } };
export const lessonUrl = (c, n) => { const [m, l] = n.split('.'); return `${SITE}${BASE[c]}${m}/#${c}${m}-${l}`; };
/* only a plain first name goes into an email, so nobody can use the name field to send their own message through us */
const first = name => { const f = String(name || '').trim().split(/\s+/)[0]; return /^[\p{L}\p{M}'’-]{1,24}$/u.test(f) ? f : 'there'; };

/* learners write o.path themselves, so only our own names count (not "constructor") */
const SKIPS = { pm: [6], ops: [6], mkt: [5, 6], sales: [5, 6] }, own = (o, k) => Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined;

/* the course someone was on last and their next lesson (same rules as the profile page). null if they finished or never started */
export function whereTheyAre(progress) {
  const p = progress || {}, rec = parse(p['tml-courses']); let best = null, started = false;
  for (const c of Object.keys(CAT)) {
    const o = c === 'tsk' ? parse(p['tml-tsk-port']) : {}, by = own(SKIPS, o.path) || [];
    const skip = [4, 5, 6].filter(m => o['skip' + m] === '1' || (o['skip' + m] !== '0' && by.includes(m)));
    const ids = CAT[c].ids.filter(i => !(c === 'tsk' && skip.includes(+i.split('.')[0])) || /^(4\.[15]|[56]\.1)$/.test(i));
    const done = parse(p[`tml-${c}-done`]), last = p[`tml-${c}-last`], n = ids.filter(i => done[i]).length, r = rec[c] || {};
    if (!n && !last && !r.since) continue;
    started = true;
    let next = ids.find(i => !done[i]); if (!next) continue;
    if (last && ids.includes(last)) next = done[last] ? ids.slice(ids.indexOf(last) + 1).find(i => !done[i]) || next : last;
    const seen = Date.parse(r.seen || r.since || '') || 0;
    if (!best || seen > best.seen) best = { c, n, next, seen, course: CAT[c].title, title: CAT[c].titles[next] || '' };
  }
  return { started, best };
}

/* one email: subject, paragraphs, one button, and the line at the bottom about stopping */
function letter(to, subject, lines, button, url, why, stop) {
  const hi = `Hi ${first(to)},`;
  return {
    subject,
    text: [hi, ...lines, `${button}:\n${url}`, 'Mayank\nThe Metric Lens', `${why} To stop these emails: ${stop}`].join('\n\n'),
    html: `<!doctype html><html lang="en"><body style="margin:0;background:#fff"><div style="max-width:560px;margin:0 auto;padding:28px 20px;font:16px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#072d59">${[hi, ...lines].map(l => `<p style="margin:0 0 16px">${esc(l).replace(/\n/g, '<br>')}</p>`).join('')}<p style="margin:24px 0"><a href="${esc(url)}" style="display:inline-block;padding:13px 22px;border-radius:99px;background:#072d59;color:#fff;text-decoration:none;font-weight:600">${esc(button)}</a></p><p style="margin:0 0 28px">Mayank<br>The Metric Lens</p><p style="margin:0;padding-top:16px;border-top:1px solid #d9e6ef;font-size:13px;color:#4a6585">${esc(why)} <a href="${esc(stop)}" style="color:#4a6585">Stop these emails</a></p></div></body></html>`
  };
}
const MINE = 'You\'re getting this because you have an account on themetriclens.com.';
const help = canReply => canReply ? 'If something was unclear, reply and tell me. I read every email.' : 'If something was unclear, tap "Ask a question" at the bottom of the lesson. I read every question.';

export const feedback = (s, stop) => letter(s.name, `My feedback on your project ${s.lesson || ''}`.trim(),
  [`I've read your answer for "${s.title || 'the project'}" and written my feedback.${s.status === 'again' ? ' Have another go with it, and send it to me again.' : ''}`], 'Read the feedback', lessonUrl('fpj', String(s.lesson || '0.6')), MINE, stop);
export const answer = (q, stop) => letter(q.name, `I answered your question about lesson ${String(q.l).split('_')[1]}`,
  [`You asked: ${String(q.q).slice(0, 300)}`, `My answer:\n${q.answer}`], 'Open the lesson', lessonUrl(...String(q.l).split('_')), MINE, stop);
export function nudge(u, at, second, canReply, stop) {
  const end = second ? ['I won\'t remind you about this again. Your progress stays saved, so you can come back any time.'] : [help(canReply)];
  if (!at.started) return letter(u.name, second ? 'Your free courses are still here' : 'Where to start', ['You signed up on The Metric Lens but haven\'t opened a lesson yet. If you\'re new to product, start with "Break into product management". The first lesson is short.', ...(second ? end : [])], 'Start the first lesson', lessonUrl('fpj', '0.1'), MINE, stop);
  const b = at.best;
  return letter(u.name, second ? `You stopped at lesson ${b.next}` : `Your next lesson: ${b.title}`,
    [`${b.n ? `You've done ${b.n} ${b.n === 1 ? 'lesson' : 'lessons'} of "${b.course}".` : `You opened "${b.course}" but haven't finished a lesson yet.`} The next one is ${b.next}, "${b.title}".`, ...end], 'Open the lesson', lessonUrl(b.c, b.next), MINE, stop);
}
