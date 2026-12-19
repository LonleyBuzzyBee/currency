import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function createCache(filename = 'data/rates.sqlite', now = Date.now) {
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec('PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS rate_cache (key TEXT PRIMARY KEY, body TEXT NOT NULL, fetched_at INTEGER NOT NULL)');
  const read = db.prepare('SELECT body, fetched_at FROM rate_cache WHERE key = ?');
  const write = db.prepare('INSERT INTO rate_cache (key,body,fetched_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET body=excluded.body,fetched_at=excluded.fetched_at');
  const expire = db.prepare('DELETE FROM rate_cache WHERE fetched_at < ?');
  const prune = db.prepare('DELETE FROM rate_cache WHERE key IN (SELECT key FROM rate_cache ORDER BY fetched_at DESC LIMIT -1 OFFSET 1000)');
  const inFlight = new Map();
  const freshMs = 15 * 60 * 1000;
  const staleMs = 7 * 24 * 60 * 60 * 1000;
  async function get(key, load) {
    const previous = read.get(key);
    const age = previous ? now() - previous.fetched_at : Infinity;
    const result = (row, stale) => ({ data: JSON.parse(row.body), fetchedAt: new Date(row.fetched_at).toISOString(), stale });
    if (age >= 0 && age < freshMs) return result(previous, false);
    if (inFlight.has(key)) return inFlight.get(key);
    const pending = (async () => {
      try {
        const data = await load();
        const fetched = now();
        const body = JSON.stringify(data);
        write.run(key, body, fetched);
        expire.run(fetched - staleMs);
        prune.run();
        return result({ body, fetched_at: fetched }, false);
      } catch (error) {
        if (previous && age >= 0 && age <= staleMs) return result(previous, true);
        throw error;
      }
    })();
    inFlight.set(key, pending);
    try { return await pending; } finally { inFlight.delete(key); }
  }
  return { get, close: () => db.close() };
}
