import session from 'express-session';

export class DatabaseSessionStore extends session.Store {
  constructor(db) {
    super();
    this.db = db;
  }
  get(sid, cb) {
    this.db
      .query('SELECT data FROM sessions WHERE sid = $1 AND expires_at > NOW()', [sid])
      .then((r) => cb(null, r.rows[0]?.data || null))
      .catch(cb);
  }
  set(sid, data, cb = () => {}) {
    const expiry = data.cookie.expires || new Date(Date.now() + 8 * 60 * 60 * 1000);
    this.db
      .query(
        `INSERT INTO sessions(sid, data, expires_at) VALUES ($1, $2, $3)
      ON CONFLICT (sid) DO UPDATE SET data = EXCLUDED.data, expires_at = EXCLUDED.expires_at`,
        [sid, JSON.stringify(data), expiry],
      )
      .then(() => cb())
      .catch(cb);
  }
  destroy(sid, cb = () => {}) {
    this.db
      .query('DELETE FROM sessions WHERE sid = $1', [sid])
      .then(() => cb())
      .catch(cb);
  }
  touch(sid, data, cb = () => {}) {
    this.db
      .query('UPDATE sessions SET expires_at = $2 WHERE sid = $1', [sid, data.cookie.expires])
      .then(() => cb())
      .catch(cb);
  }
}
