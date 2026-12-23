/* Talks to Firebase from Netlify with a service account key. No packages: a signed token, then plain web calls.
   Settings it reads: FIREBASE_KEY, the JSON key file from Firebase console > Project settings > Service accounts. */
import { createSign, createHmac, timingSafeEqual } from 'node:crypto';

const env = k => process.env[k] || '';
export function readKey() {
  try { const k = JSON.parse(env('FIREBASE_KEY')); return k.private_key && k.client_email && k.project_id ? k : null; } catch (e) { return null; }
}
const b64 = x => Buffer.from(x).toString('base64url');

export async function connect(key) {
  const now = Math.floor(Date.now() / 1000), aud = env('TEST_TOKEN_URL') || 'https://oauth2.googleapis.com/token';
  const body = `${b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64(JSON.stringify({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit', aud, iat: now, exp: now + 3600 }))}`;
  const jwt = `${body}.${createSign('RSA-SHA256').update(body).sign(key.private_key, 'base64url')}`;
  const r = await fetch(aud, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }) });
  if (!r.ok) throw new Error(`Google refused the key (${r.status})`);
  const { access_token: token } = await r.json(), H = { authorization: 'Bearer ' + token, 'content-type': 'application/json' };
  const docs = `${env('TEST_FIRESTORE') || 'https://firestore.googleapis.com'}/v1/projects/${key.project_id}/databases/(default)/documents`;
  const accounts = `${env('TEST_AUTH') || 'https://identitytoolkit.googleapis.com'}/v1/projects/${key.project_id}/accounts:lookup`;
  const call = async (url, method = 'GET', data) => {
    const x = await fetch(url, { method, headers: H, ...(data && { body: JSON.stringify(data) }) });
    if (!x.ok) { const e = new Error(`Firebase ${method} ${x.status}`); e.status = x.status; throw e; }
    return x.json();
  };
  const path = p => docs + '/' + p.split('/').map(encodeURIComponent).join('/');
  return {
    async get(p) { try { return doc(await call(path(p))); } catch (e) { if (e.status === 404) return null; throw e; } },
    async ids(c) { return ((await call(`${path(c)}?pageSize=300&mask.fieldPaths=__name__`)).documents || []).map(d => d.name.split('/').pop()); },
    /* documents whose time field is after `from` (and before `to`), oldest first */
    async between(c, field, from, to, limit = 300) {
      const cmp = (op, t) => ({ fieldFilter: { field: { fieldPath: field }, op, value: { timestampValue: new Date(t).toISOString() } } });
      const f = [cmp('GREATER_THAN', from), ...(to ? [cmp('LESS_THAN', to)] : [])];
      const l = await call(docs + ':runQuery', 'POST', { structuredQuery: { from: [{ collectionId: c }], where: { compositeFilter: { op: 'AND', filters: f } }, orderBy: [{ field: { fieldPath: field }, direction: 'ASCENDING' }], limit } });
      return l.filter(x => x.document).map(x => doc(x.document));
    },
    /* false if it's there already, so two runs can never send the same email */
    async create(c, id, o) { try { await call(`${path(c)}?documentId=${encodeURIComponent(id)}`, 'POST', { fields: enc(o) }); return true; } catch (e) { if (e.status === 409) return false; throw e; } },
    async set(p, o, fields, mustExist) {
      const q = new URLSearchParams(fields.map(f => ['updateMask.fieldPaths', f])); if (mustExist) q.set('currentDocument.exists', 'true');
      try { await call(`${path(p)}?${q}`, 'PATCH', { fields: enc(o) }); return true; } catch (e) { if (mustExist && e.status === 404) return false; throw e; }
    },
    async drop(p) { await call(path(p), 'DELETE'); },
    /* the real, confirmed email address of each account. What a learner's own document says is never trusted for this */
    async emails(uids) {
      const out = {}, all = [...new Set(uids)];
      for (let i = 0; i < all.length; i += 100) for (const u of (await call(accounts, 'POST', { localId: all.slice(i, i + 100) })).users || []) if (u.email && u.emailVerified && !u.disabled) out[u.localId] = u.email;
      return out;
    }
  };
}

const val = v => v.mapValue ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)])) : 'integerValue' in v ? +v.integerValue : 'nullValue' in v ? null : v.arrayValue ? (v.arrayValue.values || []).map(val) : Object.values(v)[0];
const doc = d => ({ id: d.name.split('/').pop(), ...val({ mapValue: { fields: d.fields || {} } }) });
const put = v => v instanceof Date ? { timestampValue: v.toISOString() } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(Math.round(v)) } : v && typeof v === 'object' ? { mapValue: { fields: enc(v) } } : { stringValue: String(v ?? '') };
const enc = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, put(v)]));

/* the signature in a stop link, so nobody can switch off someone else's emails */
const sig = (key, uid) => createHmac('sha256', 'stop-link:' + key.private_key).update(uid).digest('base64url').slice(0, 32);
export const stopUrl = (key, uid, kind) => `https://themetriclens.com/emails?${new URLSearchParams({ u: uid, t: kind, k: sig(key, uid) })}`;
export const stopOk = (key, uid, k) => { const a = Buffer.from(sig(key, uid)), b = Buffer.from(String(k || '')); return a.length === b.length && timingSafeEqual(a, b); };
