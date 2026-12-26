/* Puts learner data back from a weekly backup (netlify/functions/backup.mjs).
   1. Netlify > Data & Storage > Blobs > "backups": download the day you want.
   2. FIREBASE_KEY="$(cat key.json)" node tools/restore.mjs 2026-12-26.json.gz
      This only shows what is missing. It changes nothing.
   3. Add --write to put back what is missing. Anything still in the database stays as it is.
      Add --overwrite as well to also replace what is there with the older copy.
      Add --only=submissions,users to restore only those collections (accounts too, with "accounts").
   Accounts come back with the same ID, so they still match their progress. Passwords aren't in the backup:
   people with one use "Forgot password", people who use Google just log in.
   Someone who deleted their account after that day comes back too. Remove them again. */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { readKey, connect } from '../netlify/lib/google.mjs';

const args = process.argv.slice(2), file = args.find(a => !a.startsWith('--')), write = args.includes('--write'), over = args.includes('--overwrite');
const only = (args.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean), wants = c => !only.length || only.includes(c);
const key = readKey();
if (!file || !key) { console.error('Usage: FIREBASE_KEY="$(cat key.json)" node tools/restore.mjs <backup.json.gz> [--write] [--overwrite] [--only=a,b]'); process.exit(1); }
const raw = readFileSync(file), b = JSON.parse(raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw);
if (b.project !== key.project_id) { console.error(`This backup is from ${b.project}, but the key is for ${key.project_id}. Nothing was changed.`); process.exit(1); }
const db = await connect(key);
console.log(`Backup from ${b.at}. ${write ? 'Restoring' : 'Only looking, nothing will change'}.`);

if (wants('accounts')) {
  const there = new Set((await db.people()).map(u => u.localId)), gone = b.people.filter(u => !there.has(u.localId));
  console.log(`accounts: ${b.people.length} in the backup, ${gone.length} missing now`);
  if (write) for (let i = 0; i < gone.length; i += 500) for (const e of await db.addPeople(gone.slice(i, i + 500))) console.log(`  not restored: ${gone[i + (e.index || 0)].localId} (${e.message})`);
}
for (const [c, docs] of Object.entries(b.docs)) {
  if (!wants(c)) continue;
  const now = await db.all(c), ids = Object.keys(docs), gone = ids.filter(i => !now[i]), todo = over ? ids : gone; let n = 0;
  if (write) for (let i = 0; i < todo.length; i += 10) n += (await Promise.all(todo.slice(i, i + 10).map(id => db.putBack(`${c}/${id}`, docs[id], over)))).filter(Boolean).length;
  console.log(`${c}: ${ids.length} in the backup, ${gone.length} missing now${write ? `, ${n} put back` : ''}`);
}
