/**
 * Short-lived, in-memory cache for authenticated dashboard bootstrap requests.
 *
 * Entries are isolated by the exact bearer session token, never persisted to
 * localStorage/sessionStorage, and expire quickly so dashboard metrics remain
 * fresh. In-flight requests are shared to avoid duplicate loads (e.g. React
 * StrictMode or rapid navigation). Do not use for mutations, banking details,
 * invoices, or other detail views.
 */
type CacheEntry<T> = {
  expiresAt: number;
  value?: T;
  pending?: Promise<T>;
};

const cache = new Map<string, CacheEntry<unknown>>();
const DEFAULT_TTL_MS = 10_000;
const MAX_ENTRIES = 30;

export function fetchSessionDashboard<T>(
  cacheName: string,
  token: string,
  fetcher: () => Promise<T>,
  ttlMs = DEFAULT_TTL_MS
): Promise<T> {
  if (!token) return fetcher();

  const key = `${token}:${cacheName}`;
  const existing = cache.get(key) as CacheEntry<T> | undefined;
  const now = Date.now();

  if (existing && existing.expiresAt > now) {
    if (existing.pending) return existing.pending;
    if (existing.value !== undefined) return Promise.resolve(existing.value);
  }

  const entry: CacheEntry<T> = { expiresAt: now + ttlMs };
  const pending = fetcher()
    .then((value) => {
      entry.value = value;
      entry.pending = undefined;
      entry.expiresAt = Date.now() + ttlMs;
      return value;
    })
    .catch((error) => {
      cache.delete(key);
      throw error;
    });

  entry.pending = pending;
  cache.set(key, entry as CacheEntry<unknown>);

  if (cache.size > MAX_ENTRIES) {
    const oldest = [...cache.entries()].sort((a, b) => a[1].expiresAt - b[1].expiresAt);
    for (const [oldKey] of oldest.slice(0, cache.size - MAX_ENTRIES)) {
      cache.delete(oldKey);
    }
  }

  return pending;
}

export function clearSessionDashboardCache(token?: string, cacheName?: string): void {
  if (!token) {
    cache.clear();
    return;
  }

  const prefix = `${token}:`;
  for (const key of cache.keys()) {
    if (key.startsWith(prefix) && (!cacheName || key === `${prefix}${cacheName}`)) {
      cache.delete(key);
    }
  }
}
