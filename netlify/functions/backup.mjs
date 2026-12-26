/* A weekly copy of the whole database and the list of accounts, on Sundays at 3 am in India.
   It goes to this project's private storage: Netlify > Data & Storage > Blobs > "backups". It is never on the site.
   It uses the same FIREBASE_KEY as the emails and does nothing without it.
   Passwords are not in it. To put data back: tools/restore.mjs. */
import { gzipSync } from 'node:zlib';
import { getStore } from '@netlify/blobs';
import { readKey, connect } from '../lib/google.mjs';

const KEEP = 30; /* days, so four or five copies. The privacy page says the same number */
const DAY = 864e5;
const name = t => new Date(t + 5.5 * 36e5).toISOString().slice(0, 10) + '.json.gz'; /* the date in India */

export async function run(store, now = Date.now()) {
  const key = readKey();
  if (!key) return 'not set up';
  const db = await connect(key), docs = {};
  for (const c of await db.roots()) docs[c] = await db.all(c);
  const people = await db.people();
  /* an empty answer means something is wrong, so don't save it or clear old copies because of it */
  if (!people.length || !Object.keys(docs.users || {}).length) throw new Error('nothing to back up: no accounts or no learners came back');
  await store.set(name(now), new Blob([gzipSync(JSON.stringify({ at: new Date(now).toISOString(), project: key.project_id, docs, people }))]));
  const oldest = name(now - (KEEP - 1) * DAY);
  for (const b of (await store.list()).blobs) if (/^\d{4}-\d\d-\d\d\.json\.gz$/.test(b.key) && b.key < oldest) await store.delete(b.key);
  /* question counts (limits/{uid} in the database rules) are only needed for a day */
  for (const [id, f] of Object.entries(docs.limits || {})) if (Date.parse(f.from?.timestampValue) < now - DAY) await db.drop('limits/' + id);
  /* the admin page shows this date, and warns when it gets old */
  await db.set('public/backup', { j: JSON.stringify({ at: new Date(now).toISOString() }) }, ['j']);
  return `${Object.values(docs).reduce((n, c) => n + Object.keys(c).length, 0)} documents, ${people.length} accounts`;
}

export default async () => { console.log('backup:', await run(getStore('backups'))); };
export const config = { schedule: '30 21 * * 6' };
