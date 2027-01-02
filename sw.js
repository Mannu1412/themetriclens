/* Lets people add the site to their home screen, and keeps pages they've opened before working without internet.
   Pages always come from the network first, so a new version of the site shows up right away.
   Files under /assets/ have their content in the name, so a saved copy is never out of date. */
const PAGES = 'tml-pages-1', FILES = 'tml-files-1', MAX_PAGES = 40, MAX_FILES = 60;
const OFFLINE = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>No internet · The Metric Lens</title><body style="margin:0;display:grid;place-content:center;min-height:100vh;padding:24px;box-sizing:border-box;background:#dbf2fc;color:#072d59;font:17px/1.6 system-ui,sans-serif"><h1 style="margin:0 0 8px;font-size:28px;line-height:1.2">You\'re offline</h1><p style="margin:0 0 20px;max-width:32em">This page isn\'t saved on your phone or computer yet. Modules you\'ve opened before still work.</p><p style="margin:0"><button onclick="location.reload()" style="min-height:48px;padding:0 22px;border:0;border-radius:99px;background:#072d59;color:#fff;font:600 16px system-ui,sans-serif">Try again</button></p>';
/* never saved: the admin page, the invite-only course, the private pages, sign-in, emails, and other people's completion pages */
const SKIP = /^\/(review\.html|invite|board|shelf|api\/|js\/invite|js\/board|js\/shelf|js\/py|__\/|emails|done\/|js\/tml-admin)/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('tml-') && k !== PAGES && k !== FILES) await caches.delete(k);
  await self.clients.claim();
})()));

async function keep(name, req, res, max) {
  const c = await caches.open(name);
  await c.put(req, res);
  const ks = await c.keys();
  for (const k of ks.slice(0, Math.max(0, ks.length - max))) await c.delete(k);
}
async function page(e, url) {
  const key = url.origin + url.pathname;
  try {
    const r = await fetch(e.request);
    if (r.ok && !r.redirected) e.waitUntil(keep(PAGES, key, r.clone(), MAX_PAGES).catch(() => {}));
    return r;
  } catch (x) {
    return await caches.match(key) || new Response(OFFLINE, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}
async function file(e) {
  const old = await caches.match(e.request); if (old) return old;
  const r = await fetch(e.request);
  if (r.ok) e.waitUntil(keep(FILES, e.request, r.clone(), MAX_FILES).catch(() => {}));
  return r;
}
async function fresh(e) {
  try { const r = await fetch(e.request); if (r.ok) e.waitUntil(keep(FILES, e.request, r.clone(), MAX_FILES).catch(() => {})); return r; }
  catch (x) { const old = await caches.match(e.request); if (old) return old; throw x; }
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || SKIP.test(u.pathname)) return;
  if (e.request.mode === 'navigate') e.respondWith(page(e, u));
  else if (u.pathname.startsWith('/assets/')) e.respondWith(file(e));
  else if (/^\/(search|practice)\.json$/.test(u.pathname)) e.respondWith(fresh(e));
});
