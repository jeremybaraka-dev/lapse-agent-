// MERGE: two devices edited the same book. Put both sets of changes together instead of letting the last save win.
//
// A three-way merge: `base` is the book as both devices last agreed on it (the last version this device saw in
// the account), `mine` is this device's book now, `theirs` is the account's book now (saved by the other device).
// Lists of records (clients, policies, claims…) merge record by record, using each record's id:
//   · changed on one side only → that side's version
//   · changed on both sides   → this device's version (the agent is looking at it), unless the other one is
//                               the newer by its own updatedAt
//   · added on either side    → kept
//   · deleted on one side     → deleted, unless the other side edited it meanwhile (an edit beats a delete)
// Settings and other objects merge key by key with the same rules.

const LISTS = ['clients', 'policies', 'claims', 'payments', 'leads', 'ledger', 'activity', 'outbox', 'insurers'];
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const keyOf = (r) => (r && typeof r === 'object' && r.id != null ? `id:${r.id}` : `json:${JSON.stringify(r)}`);

function pick(b, m, t) {
  const inB = b !== undefined, inM = m !== undefined, inT = t !== undefined;
  if (!inB) return inM ? (inT && newer(t, m) ? t : m) : t; // added on one side, or both
  if (!inM && !inT) return undefined; // deleted on both
  if (!inM) return same(t, b) ? undefined : t; // I deleted it; keep it only if they edited it
  if (!inT) return same(m, b) ? undefined : m; // they deleted it; keep it only if I edited it
  if (same(m, b)) return t;
  if (same(t, b)) return m;
  return newer(t, m) ? t : m; // both edited it
}
const newer = (t, m) => !!(t?.updatedAt && m?.updatedAt && t.updatedAt > m.updatedAt);

function mergeList(base = [], mine = [], theirs = []) {
  const B = new Map(base.map((r) => [keyOf(r), r]));
  const M = new Map(mine.map((r) => [keyOf(r), r]));
  const T = new Map(theirs.map((r) => [keyOf(r), r]));
  const out = [];
  const seen = new Set();
  // this device's order first, then whatever the other device added
  for (const k of [...M.keys(), ...T.keys(), ...B.keys()]) {
    if (seen.has(k)) continue;
    seen.add(k);
    const r = pick(B.get(k), M.get(k), T.get(k));
    if (r !== undefined) out.push(r);
  }
  return out;
}

function mergeObj(base, mine, theirs, depth = 0) {
  const plain = (o) => o && typeof o === 'object' && !Array.isArray(o);
  if (!plain(mine) || !plain(theirs)) return pick(base, mine, theirs);
  const b = plain(base) ? base : {};
  const out = {};
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs), ...Object.keys(b)])) {
    const v = depth < 3 && plain(mine[k]) && plain(theirs[k]) ? mergeObj(b[k], mine[k], theirs[k], depth + 1) : pick(b[k], mine[k], theirs[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export function merge(base, mine, theirs) {
  const b = base || {};
  const out = mergeObj(b, mine, theirs);
  for (const k of LISTS) if (Array.isArray(mine[k]) || Array.isArray(theirs[k])) out[k] = mergeList(b[k], mine[k], theirs[k]);
  out.savedAt = [mine.savedAt, theirs.savedAt].filter(Boolean).sort().pop() || mine.savedAt;
  return out;
}
