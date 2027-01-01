/* Serves the built site in dist/ for the tests that open it in a browser. */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };

export async function serve(dir = 'dist') {
  const root = resolve(dir);
  const server = http.createServer(async (q, r) => {
    let p = join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
    if (!p.startsWith(root)) { r.writeHead(403).end(); return; }
    if (p.endsWith('/')) p += 'index.html';
    try { const b = await readFile(p); r.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }).end(b); }
    catch { r.writeHead(404, { 'content-type': 'text/html' }).end(await readFile(join(root, '404.html'))); }
  }).listen(0, '127.0.0.1');
  await new Promise(ok => server.once('listening', ok));
  return { server, base: 'http://127.0.0.1:' + server.address().port };
}
