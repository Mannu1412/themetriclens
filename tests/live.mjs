/* Is the live site up, are the emails running, did the weekly backup run?
   .github/workflows/watch.yml runs this every half hour. Prints what is wrong, one line each, and exits with 1.
   The email and backup jobs each leave the time of their last good run in the database, where anyone can read it. */
const SITE = process.env.SITE || 'https://themetriclens.com', DB = process.env.DB || 'https://firestore.googleapis.com/v1/projects/themetriclens-2b20d/databases/(default)/documents/public/';
const TRIES = 3, WAIT = +(process.env.WAIT || 30) * 1000; /* a short hiccup isn't worth an email */
const HOUR = 36e5;
const get = u => fetch(u, { signal: AbortSignal.timeout(20000), headers: { 'cache-control': 'no-cache' } });

const page = (path, has) => async () => {
  const r = await get(SITE + path).catch(e => ({ status: 'no answer' }));
  if (r.status !== 200) return `${SITE}${path} is not opening (${r.status})`;
  return (await r.text()).includes(has) ? '' : `${SITE}${path} opens, but its content is missing`;
};
const job = (id, what, hours) => async () => {
  const r = await get(DB + id).catch(() => ({ status: 'no answer' }));
  if (r.status === 404 && id === 'backup') { console.log(`${what} hasn't run for the first time yet`); return ''; }
  if (r.status === 404) return `${what} has never run`;
  if (r.status !== 200) return `the database is not answering (${r.status})`;
  const at = Date.parse(JSON.parse((await r.json()).fields.j.stringValue).at), age = (Date.now() - at) / HOUR;
  return age < hours ? '' : `${what} has stopped. The last good run was ${new Date(at).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
};
const checks = [
  page('/', 'The Metric Lens'), page('/courses/', 'id="v-courses"'), page('/first-pm-job-1/', 'id="v-first-pm-job-1"'), page('/blinkit/', 'id="v-blinkit"'),
  job('mail', 'The email job', 20), /* hourly, but it rests from 7:30 pm to 9:30 am in India */
  job('backup', 'The weekly backup', 8 * 24)
];
let wrong = checks;
let said = [];
for (let i = 0; i < TRIES && wrong.length; i++) {
  if (i) await new Promise(ok => setTimeout(ok, WAIT));
  const got = await Promise.all(wrong.map(async c => [c, await c().catch(e => 'a check failed: ' + e.message)]));
  wrong = got.filter(x => x[1]).map(x => x[0]); said = got.map(x => x[1]).filter(Boolean);
}
console.log([...new Set(said)].join('\n') || 'All good');
process.exit(said.length ? 1 : 0);
