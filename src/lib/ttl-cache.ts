/**
 * Tiny in-process TTL cache for read-mostly server data.
 *
 * Serverless functions in one region sit thousands of kilometres from the
 * database, so every serialised query wave costs a full round trip. This
 * cache collapses those waves for data that changes rarely (public site
 * settings, workspace density): a warm function answers from memory for
 * `ttlMs`, and concurrent misses share one in-flight query.
 *
 * Freshness bound: a write is visible after at most `ttlMs`; save actions
 * call `clearTtlCache()` so the writing instance serves fresh data at once.
 */
interface Entry {
  expiresAt: number;
  promise: Promise<unknown>;
}

const entries = new Map<string, Entry>();

export function ttlCached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = entries.get(key);
  if (hit && hit.expiresAt > now) return hit.promise as Promise<T>;

  const promise = load().catch((reason: unknown) => {
    // Never keep a failed load cached; the next caller retries.
    if (entries.get(key)?.promise === promise) entries.delete(key);
    throw reason;
  });
  entries.set(key, { expiresAt: now + ttlMs, promise });
  return promise;
}

/** Drop cached entries (all of them when no key is given). */
export function clearTtlCache(...keys: string[]): void {
  if (keys.length === 0) {
    entries.clear();
    return;
  }
  for (const key of keys) entries.delete(key);
}
