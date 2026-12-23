/* The page behind "Stop these emails" (/emails?...). Opening it changes nothing, because mail apps open links on their own.
   The button does. Gmail's own Unsubscribe button also ends up here. */
import { readKey, connect, stopOk } from '../lib/google.mjs';

const SAYS = { nudge: 'reminders when you\'ve been away', work: 'emails about my feedback and answers' };
const page = (title, body, status = 200) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} · The Metric Lens</title></head><body style="margin:0;background:#dbf2fc;color:#072d59;font:17px/1.6 system-ui,-apple-system,sans-serif"><main style="max-width:520px;margin:12vh auto 0;padding:0 24px"><h1 style="margin:0 0 12px;font-size:30px;line-height:1.2">${title}</h1>${body}</main></body></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
const profile = '<p><a href="https://themetriclens.com/profile/#pf-account" style="color:inherit">Choose which emails you get</a></p>';

export default async req => {
  const q = new URL(req.url).searchParams, u = q.get('u') || '', t = q.get('t') || '', key = readKey();
  if (!key || !SAYS[t] || !/^[\w-]{1,128}$/.test(u) || !stopOk(key, u, q.get('k'))) return page('This link doesn\'t work', `<p>It may have been cut off when it was copied. You can also change this on your profile page.</p>${profile}`, 400);
  if (req.method !== 'POST') return page('Stop these emails?', `<p>You won't get ${SAYS[t]} any more. Your account and progress stay as they are.</p><form method="post"><button style="min-height:48px;padding:0 24px;border:0;border-radius:99px;background:#072d59;color:#fff;font:600 16px system-ui,sans-serif;cursor:pointer">Stop them</button></form>`);
  try { await (await connect(key)).set('users/' + u, { mail: { [t]: false } }, ['mail.' + t], true); }
  catch (e) { return page('That didn\'t work', '<p>Please try again in a few minutes.</p>', 500); }
  return page('Done', `<p>You won't get ${SAYS[t]} any more.</p>${profile}`);
};
export const config = { path: '/emails', method: ['GET', 'POST'] };
