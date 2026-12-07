import { DatabaseSync } from 'node:sqlite';
import { hasFeatures } from '../site_v2/js/transforms/rules.js';

export class ApiError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}
export class Ledger {
  constructor(path) {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000;
      CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS rates (id TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS budget (month TEXT PRIMARY KEY, reserved INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, state TEXT NOT NULL, recipe TEXT, expires INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS jobs_expiry ON jobs(expires);
      CREATE INDEX IF NOT EXISTS rates_expiry ON rates(expires);`);
    this.lastCleanup = 0;
  }
  close() { this.db.close(); }
  transaction(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); this.db.exec('COMMIT'); return result; }
    catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  cleanup(now) {
    if (now - this.lastCleanup < 60000) return;
    this.transaction(() => {
      this.db.prepare('DELETE FROM sessions WHERE expires <= ?').run(now);
      this.db.prepare('DELETE FROM rates WHERE expires <= ?').run(now);
      this.db.prepare('DELETE FROM jobs WHERE expires <= ?').run(now);
      // Accounting contains no student data; retain the last 24 months.
      this.db.exec('DELETE FROM budget WHERE month NOT IN (SELECT month FROM budget ORDER BY month DESC LIMIT 24)');
    });
    this.lastCleanup = now;
  }
  limit(key, count, period, now) {
    const window = Math.floor(now / period);
    const result = this.db.prepare(`INSERT INTO rates VALUES (?,1,?) ON CONFLICT(id)
      DO UPDATE SET count=count+1 WHERE count < ?`).run(`${key}:${window}`, (window + 1) * period, count);
    if (!result.changes) throw new ApiError(429, 'rate_limited');
  }
  session(id, now) { return !!id && !!this.db.prepare('SELECT id FROM sessions WHERE id=? AND expires>?').get(id, now); }
  login(id, previousId, now) {
    this.transaction(() => {
      this.db.prepare('DELETE FROM sessions WHERE id=? OR expires<=?').run(previousId || '', now);
      if (this.db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n >= 60) throw new ApiError(429, 'busy');
      this.db.prepare('INSERT INTO sessions VALUES (?,?)').run(id, now + 8 * 3600000);
    });
  }
  logout(id) { this.db.prepare('DELETE FROM sessions WHERE id=?').run(id); }
  reserve(id, month, cost, cap, now) {
    return this.transaction(() => {
      const prior = this.db.prepare('SELECT * FROM jobs WHERE id=? AND expires>?').get(id, now);
      if (prior?.state === 'ready') return { recipe: JSON.parse(prior.recipe) };
      if (prior?.state === 'pending') throw new ApiError(409, 'pending');
      if (prior?.state === 'failed') throw new ApiError(503, 'unavailable');
      if (this.db.prepare("SELECT COUNT(*) AS n FROM jobs WHERE state='pending' AND expires>?").get(now).n >= 3) throw new ApiError(429, 'busy');
      const used = this.db.prepare('SELECT reserved FROM budget WHERE month=?').get(month)?.reserved || 0;
      if (used + cost > cap) throw new ApiError(429, 'budget_exhausted');
      this.db.prepare('INSERT INTO budget VALUES (?,?) ON CONFLICT(month) DO UPDATE SET reserved=reserved+excluded.reserved').run(month, cost);
      this.db.prepare("INSERT INTO jobs VALUES (?,'pending',NULL,?) ON CONFLICT(id) DO UPDATE SET state='pending',recipe=NULL,expires=excluded.expires").run(id, now + 60000);
      return null;
    });
  }
  finish(id, recipe, now) {
    this.transaction(() => {
      // Empty results get a short cooldown, not a month-long successful cache.
      const ttl = hasFeatures(recipe) ? 30 * 86400000 : 60000;
      this.db.prepare('UPDATE jobs SET state=?, recipe=?, expires=? WHERE id=?').run(recipe ? 'ready' : 'failed', recipe ? JSON.stringify(recipe) : null, now + ttl, id);
      // Bounded disk growth. Never evict in-flight work.
      this.db.exec("DELETE FROM jobs WHERE state='ready' AND id NOT IN (SELECT id FROM jobs WHERE state='ready' ORDER BY expires DESC LIMIT 5000)");
    });
  }
}
