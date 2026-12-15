const DUPLICATE = Symbol('duplicate');

/**
 * Creates a short-TTL, single-flight indexed lookup over `db_families`.
 * Coalesces concurrent RTDB reads and returns null if zero or multiple rows share an id.
 */
function createFamilyLookup(db, digits, ttlMs = 30_000, now = () => Date.now()) {
  let cachedIndex = null;
  let expiresAt = 0;
  let inflight = null;

  async function loadIndex() {
    const snap = await db.ref('db_families').get();
    const index = new Map();
    for (const row of Object.values(snap.val() || {})) {
      const id = digits(row?.[2]);
      if (!id) continue;
      index.set(id, index.has(id) ? DUPLICATE : row);
    }
    cachedIndex = index;
    expiresAt = now() + ttlMs;
    return index;
  }

  return async function lookupFamily(id) {
    if (!cachedIndex || now() >= expiresAt) {
      if (!inflight) {
        inflight = loadIndex().finally(() => { inflight = null; });
      }
      await inflight;
    }
    const match = cachedIndex.get(id);
    return !match || match === DUPLICATE ? null : match;
  };
}

module.exports = { createFamilyLookup };
