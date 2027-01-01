import express from 'express';
import session from 'express-session';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DatabaseSessionStore } from './session-store.js';
import { SLOTS, todayIn, isDate, validateReading, reportRange } from './domain.js';

const selectReading = "id, to_char(reading_date, 'YYYY-MM-DD') AS date, slot, value";
const slotOrder =
  "CASE slot WHEN 'fasting' THEN 1 WHEN 'after_breakfast' THEN 2 WHEN 'after_lunch' THEN 3 ELSE 4 END";
const asyncSession = (req, method) =>
  new Promise((resolve, reject) => req.session[method]((e) => (e ? reject(e) : resolve())));
const token = () => randomBytes(32).toString('hex');

export function createApp(db, config = {}) {
  const app = express();
  const production = config.production ?? process.env.NODE_ENV === 'production';
  const secret = config.secret || process.env.SESSION_SECRET;
  const timeZone = config.timeZone || process.env.APP_TIME_ZONE || 'Asia/Kolkata';
  const origin = config.origin || process.env.APP_ORIGIN || 'http://127.0.0.1:5173';
  const clock = config.clock || (() => todayIn(timeZone));
  if (!secret || secret.length < 32 || secret.startsWith('replace-'))
    throw new Error('Set SESSION_SECRET to at least 32 random characters; run npm run setup.');
  if (production && db.driver !== 'postgres')
    throw new Error('Production requires DB_DRIVER=postgres.');
  if (production && !origin.startsWith('https://'))
    throw new Error('Production requires an HTTPS APP_ORIGIN.');
  todayIn(timeZone); // Fail early on a misspelled timezone.
  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
  app.use(
    helmet({
      contentSecurityPolicy: production ? undefined : false,
      strictTransportSecurity: production ? undefined : false,
    }),
  );
  app.use(express.json({ limit: '16kb' }));
  app.use((req, _res, next) => {
    req.body ||= {};
    next();
  });
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(
    session({
      name: 'sweety.sid',
      secret,
      store: new DatabaseSessionStore(db),
      resave: false,
      saveUninitialized: false,
      rolling: true,
      cookie: { httpOnly: true, secure: production, sameSite: 'lax', maxAge: 8 * 60 * 60 * 1000 },
    }),
  );

  app.get('/api/health', async (_req, res) => {
    await db.query('SELECT 1');
    res.json({ status: 'ok' });
  });
  app.get('/api/auth/me', async (req, res) => {
    req.session.csrf ||= token();
    let user = null;
    if (req.session.userId)
      user =
        (await db.query('SELECT id, name, email FROM users WHERE id = $1', [req.session.userId]))
          .rows[0] || null;
    res.json({ user, csrfToken: req.session.csrf, today: clock(), timeZone, slots: SLOTS });
  });
  app.use('/api', (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const allowedOrigins = production
      ? [origin]
      : [origin, `http://127.0.0.1:${process.env.PORT || 3001}`];
    if (req.get('Origin') && !allowedOrigins.includes(req.get('Origin')))
      return res.status(403).json({ error: 'This request came from an untrusted origin.' });
    const provided = req.get('X-CSRF-Token') || '';
    const expected = req.session.csrf || '';
    if (
      !expected ||
      Buffer.byteLength(provided) !== Buffer.byteLength(expected) ||
      !timingSafeEqual(Buffer.from(provided), Buffer.from(expected))
    )
      return res
        .status(403)
        .json({ error: 'Your session changed. Refresh the page and try again.' });
    next();
  });

  const authLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.authLimit ?? 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many attempts. Please try again in 15 minutes.' },
  });
  const dummyHash = bcrypt.hashSync('non-user-timing-placeholder', 12);
  async function signIn(req, user) {
    await asyncSession(req, 'regenerate');
    req.session.userId = user.id;
    req.session.csrf = token();
    await asyncSession(req, 'save');
    // Expired anonymous/login sessions are removed during authentication.
    await db.query('DELETE FROM sessions WHERE expires_at < NOW()');
    return {
      user: { id: user.id, name: user.name, email: user.email },
      csrfToken: req.session.csrf,
    };
  }
  app.post('/api/auth/register', authLimit, async (req, res) => {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const errors = {};
    if (!name || name.length > 80) errors.name = 'Enter your name (1–80 characters).';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      errors.email = 'Enter a valid email address.';
    if (password.length < 10 || Buffer.byteLength(password, 'utf8') > 72)
      errors.password = 'Use at least 10 characters and no more than 72 UTF-8 bytes.';
    if (Object.keys(errors).length)
      return res.status(400).json({ error: 'Please check the highlighted fields.', errors });
    const hash = await bcrypt.hash(password, 12);
    try {
      const user = (
        await db.query(
          'INSERT INTO users(name, email, password_hash) VALUES ($1,$2,$3) RETURNING id, name, email',
          [name, email, hash],
        )
      ).rows[0];
      res.status(201).json(await signIn(req, user));
    } catch (e) {
      if (e.code === '23505')
        return res.status(409).json({
          error: 'An account with this email already exists. Please sign in.',
          errors: { email: 'This email is already registered.' },
        });
      throw e;
    }
  });
  app.post('/api/auth/login', authLimit, async (req, res) => {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const user = (await db.query('SELECT * FROM users WHERE email = $1', [email])).rows[0];
    const valid = await bcrypt.compare(password, user?.password_hash || dummyHash);
    if (!user || !valid) return res.status(401).json({ error: 'Email or password is incorrect.' });
    res.json(await signIn(req, user));
  });
  app.post('/api/auth/logout', async (req, res) => {
    await asyncSession(req, 'destroy');
    res
      .clearCookie('sweety.sid', { httpOnly: true, secure: production, sameSite: 'lax' })
      .status(204)
      .end();
  });
  app.use('/api', (req, res, next) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Please sign in to continue.' });
    next();
  });

  function parseDate(req, res) {
    const date = req.query.date || clock();
    if (!isDate(date) || date > clock()) {
      res.status(400).json({ error: 'Choose a valid date that is not in the future.' });
      return null;
    }
    return date;
  }
  app.get('/api/readings', async (req, res) => {
    const date = req.query.date;
    if (date !== undefined && (!isDate(date) || date > clock()))
      return res.status(400).json({ error: 'Choose a valid date that is not in the future.' });
    const page = Number(req.query.page ?? 1),
      limit = Number(req.query.limit ?? 20);
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 1000000 ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 100
    )
      return res
        .status(400)
        .json({ error: 'Page must be a positive integer and limit must be 1–100.' });
    const params = [req.session.userId];
    const filter = date ? ' AND reading_date = $2::date' : '';
    if (date) params.push(date);
    const total = Number(
      (await db.query(`SELECT COUNT(*) AS count FROM readings WHERE user_id = $1${filter}`, params))
        .rows[0].count,
    );
    const n = params.length;
    const rows = (
      await db.query(
        `SELECT ${selectReading} FROM readings WHERE user_id = $1${filter}
      ORDER BY reading_date DESC, ${slotOrder}, id DESC LIMIT $${n + 1} OFFSET $${n + 2}`,
        [...params, limit, (page - 1) * limit],
      )
    ).rows;
    res.json({ readings: rows, page, limit, total, totalPages: Math.ceil(total / limit) });
  });
  async function writeReading(req, res, edit) {
    const id = Number(req.params.id);
    if (edit && (!Number.isSafeInteger(id) || id < 1))
      return res.status(404).json({ error: 'Reading not found.' });
    if (
      edit &&
      !(
        await db.query('SELECT id FROM readings WHERE id = $1 AND user_id = $2', [
          id,
          req.session.userId,
        ])
      ).rows.length
    )
      return res.status(404).json({ error: 'Reading not found.' });
    const errors = validateReading(req.body, clock());
    if (Object.keys(errors).length)
      return res.status(400).json({ error: 'Please check the highlighted fields.', errors });
    const { date, slot, value } = req.body;
    const params = [req.session.userId, date, slot, value];
    try {
      const sql = edit
        ? `UPDATE readings SET reading_date=$2, slot=$3, value=$4, updated_at=NOW()
        WHERE user_id=$1 AND id=$5 RETURNING ${selectReading}`
        : `INSERT INTO readings(user_id, reading_date, slot, value) VALUES ($1,$2,$3,$4) RETURNING ${selectReading}`;
      const row = (await db.query(sql, edit ? [...params, id] : params)).rows[0];
      if (!row) return res.status(404).json({ error: 'Reading not found.' });
      res.status(edit ? 200 : 201).json({ reading: row });
    } catch (e) {
      if (e.code !== '23505') throw e;
      const count = Number(
        (
          await db.query(
            'SELECT COUNT(*) AS count FROM readings WHERE user_id=$1 AND reading_date=$2',
            [req.session.userId, date],
          )
        ).rows[0].count,
      );
      const label = SLOTS.find((s) => s.key === slot).label;
      const article = /^[aeiou]/i.test(label) ? 'an' : 'a';
      const error =
        count >= 4
          ? 'You can add only 4 readings per day.'
          : `You already have ${article} ${label} reading for this date.`;
      res.status(409).json({ error, errors: { slot: error } });
    }
  }
  app.post('/api/readings', (req, res) => writeReading(req, res, false));
  app.put('/api/readings/:id', (req, res) => writeReading(req, res, true));
  app.delete('/api/readings/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1)
      return res.status(404).json({ error: 'Reading not found.' });
    const result = await db.query('DELETE FROM readings WHERE id=$1 AND user_id=$2 RETURNING id', [
      id,
      req.session.userId,
    ]);
    if (!result.rows.length) return res.status(404).json({ error: 'Reading not found.' });
    res.status(204).end();
  });
  app.get('/api/reports', async (req, res) => {
    const date = parseDate(req, res);
    if (!date) return;
    const type = req.query.type || 'daily';
    if (!['daily', 'mtd', 'monthly'].includes(type))
      return res.status(400).json({ error: 'Report type must be daily, mtd, or monthly.' });
    const range = reportRange(type, date);
    const params = [req.session.userId, range.start, range.end];
    const filter = 'user_id=$1 AND reading_date BETWEEN $2::date AND $3::date';
    const stats = (
      await db.query(
        `SELECT COUNT(*)::integer AS count, MIN(value)::integer AS lowest,
      MAX(value)::integer AS highest, ROUND(AVG(value), 1)::float AS average FROM readings WHERE ${filter}`,
        params,
      )
    ).rows[0];
    const readings =
      type === 'daily'
        ? (
            await db.query(
              `SELECT ${selectReading} FROM readings WHERE ${filter} ORDER BY ${slotOrder}`,
              params,
            )
          ).rows
        : [];
    const trend = (
      await db.query(
        `SELECT to_char(reading_date, 'YYYY-MM-DD') AS date, ROUND(AVG(value),1)::float AS average,
      MIN(value)::integer AS lowest, MAX(value)::integer AS highest, COUNT(*)::integer AS count
      FROM readings WHERE ${filter} GROUP BY reading_date ORDER BY reading_date`,
        params,
      )
    ).rows;
    res.json({ type, date, range, stats, readings, trend });
  });
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API endpoint not found.' }));
  const dist = fileURLToPath(new URL('../dist', import.meta.url));
  if (existsSync(dist)) {
    app.use(express.static(dist));
    app.get('/{*path}', (_req, res) => res.sendFile(`${dist}/index.html`));
  }
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed')
      return res.status(400).json({ error: 'Invalid JSON request.' });
    if (err.type === 'entity.too.large')
      return res.status(413).json({ error: 'Request is too large.' });
    console.error('Request failed:', err.message);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  });
  return app;
}
