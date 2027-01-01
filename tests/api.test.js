import { before, after, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { openDatabase, migrate } from '../server/db.js';
import { createApp } from '../server/app.js';
import { todayIn, reportRange, isDate } from '../server/domain.js';
import { mkdir, mkdtemp, chmod, rm } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

const TODAY = '2027-01-15';
it('persists readings across disk database restarts, including Windows directory attributes', async () => {
  const testRoot = resolve('.data');
  await mkdir(testRoot, { recursive: true });
  const path = await mkdtemp(resolve(testRoot, 'persistence-'));
  let disk;
  try {
    disk = await openDatabase({ driver: 'pglite', path });
    await migrate(disk);
    const user = (
      await disk.query(
        'INSERT INTO users(name,email,password_hash) VALUES ($1,$2,$3) RETURNING id',
        ['Disk Test', 'disk@example.test', 'test-fixture-only'],
      )
    ).rows[0];
    await disk.query('INSERT INTO readings(user_id,reading_date,slot,value) VALUES ($1,$2,$3,$4)', [
      user.id,
      TODAY,
      'fasting',
      108,
    ]);
    await disk.close();
    disk = null;
    if (process.platform === 'win32') await chmod(path, 0o444);
    disk = await openDatabase({ driver: 'pglite', path });
    assert.equal((await disk.query('SELECT value FROM readings')).rows[0].value, 108);
    await disk.query('INSERT INTO readings(user_id,reading_date,slot,value) VALUES ($1,$2,$3,$4)', [
      user.id,
      TODAY,
      'after_lunch',
      140,
    ]);
    assert.equal(
      Number((await disk.query('SELECT COUNT(*) AS count FROM readings')).rows[0].count),
      2,
    );
  } finally {
    if (disk) await disk.close();
    // Only delete the exact disposable directory created by mkdtemp under .data.
    if (!resolve(path).startsWith(testRoot + sep)) throw new Error('Unexpected test cleanup path');
    if (process.platform === 'win32') await chmod(path, 0o700);
    await rm(path, { recursive: true, force: true });
  }
});
let db, app, alice, bob, csrfA, csrfB;
before(async () => {
  // PostgreSQL tests require a dedicated empty database; never target a live app DB.
  db = await openDatabase(
    process.env.TEST_DATABASE_URL
      ? { driver: 'postgres', url: process.env.TEST_DATABASE_URL }
      : { driver: 'pglite', path: 'memory://' },
  );
  await migrate(db);
  app = createApp(db, {
    secret: 'test-only-session-secret-with-at-least-32-characters',
    clock: () => TODAY,
    authLimit: 500,
    production: false,
  });
  alice = request.agent(app);
  bob = request.agent(app);
  const first = await alice.get('/api/auth/me');
  csrfA = first.body.csrfToken;
  const a = await alice
    .post('/api/auth/register')
    .set('X-CSRF-Token', csrfA)
    .send({ name: 'Alice Test', email: 'Alice@example.test', password: 'AlicePassword!2027' })
    .expect(201);
  csrfA = a.body.csrfToken;
  const second = await bob.get('/api/auth/me');
  csrfB = second.body.csrfToken;
  const b = await bob
    .post('/api/auth/register')
    .set('X-CSRF-Token', csrfB)
    .send({ name: 'Bob Test', email: 'bob@example.test', password: 'BobPassword!2027' })
    .expect(201);
  csrfB = b.body.csrfToken;
});
after(async () => {
  await db?.close();
});
beforeEach(async () => {
  await db.query('DELETE FROM readings');
});
const add = (data, agent = alice, csrf = csrfA) =>
  agent
    .post('/api/readings')
    .set('X-CSRF-Token', csrf)
    .send({ date: TODAY, slot: 'fasting', value: 100, ...data });

describe('authentication and request protection', () => {
  it('registers, normalizes email and stores a bcrypt hash', async () => {
    const row = (await db.query('SELECT * FROM users WHERE email=$1', ['alice@example.test']))
      .rows[0];
    assert.equal(row.name, 'Alice Test');
    assert.notEqual(row.password_hash, 'AlicePassword!2027');
    assert.ok(await bcrypt.compare('AlicePassword!2027', row.password_hash));
    const me = await alice.get('/api/auth/me').expect(200);
    assert.equal(me.body.user.email, 'alice@example.test');
    assert.equal(me.body.today, TODAY);
    assert.ok(!('password_hash' in me.body.user));
  });
  it('rejects anonymous reading and report access', async () => {
    await request(app).get('/api/readings').expect(401);
    await request(app).get('/api/reports').expect(401);
  });
  it('requires CSRF tokens and the trusted origin on writes', async () => {
    await alice
      .post('/api/readings')
      .send({ date: TODAY, slot: 'fasting', value: 100 })
      .expect(403);
    await alice
      .post('/api/readings')
      .set('X-CSRF-Token', csrfA)
      .set('Origin', 'https://untrusted.test')
      .send({})
      .expect(403);
    await alice.post('/api/readings').set('X-CSRF-Token', 'x'.repeat(64)).send({}).expect(403);
  });
  it('rejects invalid and duplicate registration, without changing an account', async () => {
    const anon = request.agent(app);
    const s = await anon.get('/api/auth/me');
    await anon
      .post('/api/auth/register')
      .set('X-CSRF-Token', s.body.csrfToken)
      .send({ name: '', email: 'bad', password: 'short' })
      .expect(400);
    await anon
      .post('/api/auth/register')
      .set('X-CSRF-Token', s.body.csrfToken)
      .send({ name: 'Other', email: 'ALICE@example.test', password: 'NewPassword!2027' })
      .expect(409);
  });
  it('rejects passwords longer than bcrypt’s 72 UTF-8 byte limit', async () => {
    const anon = request.agent(app);
    const s = await anon.get('/api/auth/me');
    const res = await anon
      .post('/api/auth/register')
      .set('X-CSRF-Token', s.body.csrfToken)
      .send({ name: 'Bytes', email: 'bytes@example.test', password: '😀'.repeat(20) })
      .expect(400);
    assert.match(res.body.errors.password, /72/);
  });
  it('logs in, rotates the session and CSRF, then invalidates on logout', async () => {
    const client = request.agent(app);
    const s = await client.get('/api/auth/me');
    await client
      .post('/api/auth/login')
      .set('X-CSRF-Token', s.body.csrfToken)
      .send({ email: 'alice@example.test', password: 'wrong' })
      .expect(401);
    const login = await client
      .post('/api/auth/login')
      .set('X-CSRF-Token', s.body.csrfToken)
      .send({ email: '  ALICE@example.test  ', password: 'AlicePassword!2027' })
      .expect(200);
    assert.notEqual(login.body.csrfToken, s.body.csrfToken);
    assert.match(login.headers['set-cookie'][0], /HttpOnly/);
    assert.match(login.headers['set-cookie'][0], /SameSite=Lax/);
    await client.post('/api/auth/logout').set('X-CSRF-Token', login.body.csrfToken).expect(204);
    await client.get('/api/readings').expect(401);
  });
  it('rate limits repeated authentication requests', async () => {
    const limited = request.agent(
      createApp(db, {
        secret: 'test-session-secret-another-at-least-32-chars',
        clock: () => TODAY,
        authLimit: 1,
        production: false,
      }),
    );
    const s = await limited.get('/api/auth/me');
    await limited
      .post('/api/auth/login')
      .set('X-CSRF-Token', s.body.csrfToken)
      .send({ email: 'nobody@example.test', password: 'wrong' })
      .expect(401);
    await limited
      .post('/api/auth/login')
      .set('X-CSRF-Token', s.body.csrfToken)
      .send({ email: 'nobody@example.test', password: 'wrong' })
      .expect(429);
  });
  it('returns safe errors for invalid and oversized JSON', async () => {
    await alice
      .post('/api/readings')
      .set('X-CSRF-Token', csrfA)
      .set('Content-Type', 'application/json')
      .send('{invalid')
      .expect(400);
    await alice
      .post('/api/readings')
      .set('X-CSRF-Token', csrfA)
      .send({ data: 'x'.repeat(17000) })
      .expect(413);
  });
});

describe('readings and ownership', () => {
  it('adds, lists, edits and deletes a reading', async () => {
    const { body } = await add({ value: 108 }).expect(201);
    const id = body.reading.id;
    assert.deepEqual(body.reading, { id, date: TODAY, slot: 'fasting', value: 108 });
    const list = await alice.get(`/api/readings?date=${TODAY}`).expect(200);
    assert.equal(list.body.total, 1);
    const update = await alice
      .put(`/api/readings/${id}`)
      .set('X-CSRF-Token', csrfA)
      .send({ date: '2027-01-14', slot: 'after_lunch', value: 145 })
      .expect(200);
    assert.equal(update.body.reading.value, 145);
    assert.equal(update.body.reading.date, '2027-01-14');
    await alice.delete(`/api/readings/${id}`).set('X-CSRF-Token', csrfA).expect(204);
    assert.equal((await alice.get('/api/readings')).body.total, 0);
    await alice.delete(`/api/readings/${id}`).set('X-CSRF-Token', csrfA).expect(404);
  });
  it('isolates every user’s list, reports, edits and deletes', async () => {
    const { body } = await add({ value: 150 }).expect(201);
    assert.equal((await bob.get('/api/readings')).body.total, 0);
    assert.equal((await bob.get('/api/reports')).body.stats.count, 0);
    await bob
      .put(`/api/readings/${body.reading.id}`)
      .set('X-CSRF-Token', csrfB)
      .send({ date: TODAY, slot: 'fasting', value: 110 })
      .expect(404);
    await bob.delete(`/api/readings/${body.reading.id}`).set('X-CSRF-Token', csrfB).expect(404);
    await add({ value: 200 }, bob, csrfB).expect(201);
    assert.equal((await alice.get('/api/reports')).body.stats.average, 150);
    assert.equal((await bob.get('/api/reports')).body.stats.average, 200);
  });
  for (const [label, value] of [
    ['missing', undefined],
    ['empty', ''],
    ['null', null],
    ['too low', 39],
    ['too high', 601],
    ['fractional', 100.5],
    ['string', '100'],
    ['boolean', true],
    ['array', [100]],
  ]) {
    it(`rejects a ${label} glucose value`, async () => {
      const response = await add({ value }).expect(400);
      assert.ok(response.body.errors.value);
    });
  }
  it('accepts both inclusive value boundaries', async () => {
    await add({ value: 40 }).expect(201);
    await add({ slot: 'after_lunch', value: 600 }).expect(201);
  });
  for (const date of [
    '2027-01-16',
    '2027-02-29',
    '2026-02-30',
    '2027-1-1',
    '1899-12-31',
    '',
    null,
    ['2027-01-01'],
  ]) {
    it(`rejects invalid or future date ${JSON.stringify(date)}`, async () => {
      const r = await add({ date }).expect(400);
      assert.ok(r.body.errors.date);
    });
  }
  it('rejects unrecognized slots', async () => {
    await add({ slot: 'midnight' }).expect(400);
  });
  it('rejects duplicate slots, including competing writes', async () => {
    const results = await Promise.all([add({}), add({})]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    assert.equal((await alice.get('/api/readings')).body.total, 1);
  });
  it('enforces four slots per day and permits an edit at capacity', async () => {
    let first;
    for (const slot of ['fasting', 'after_breakfast', 'after_lunch', 'after_dinner']) {
      const r = await add({ slot }).expect(201);
      first ||= r.body.reading;
    }
    const full = await add({ slot: 'after_dinner' }).expect(409);
    assert.match(full.body.error, /only 4/);
    await alice
      .put(`/api/readings/${first.id}`)
      .set('X-CSRF-Token', csrfA)
      .send({ ...first, value: 110 })
      .expect(200);
    await add({ date: '2027-01-14' }).expect(201);
  });
  it('rejects an edit that collides with another slot', async () => {
    const first = await add({}).expect(201);
    await add({ slot: 'after_lunch' }).expect(201);
    await alice
      .put(`/api/readings/${first.body.reading.id}`)
      .set('X-CSRF-Token', csrfA)
      .send({ date: TODAY, slot: 'after_lunch', value: 101 })
      .expect(409);
    assert.equal((await alice.get('/api/readings')).body.total, 2);
  });
  it('paginates deterministically and rejects malformed parameters', async () => {
    for (let d = 10; d <= 14; d++) await add({ date: `2027-01-${d}` }).expect(201);
    const p = await alice.get('/api/readings?page=2&limit=2').expect(200);
    assert.equal(p.body.total, 5);
    assert.equal(p.body.totalPages, 3);
    assert.deepEqual(
      p.body.readings.map((r) => r.date),
      ['2027-01-12', '2027-01-11'],
    );
    for (const query of [
      'page=0',
      'limit=101',
      'page=1.5',
      'page=xyz',
      'date=2027-02-31',
      'date=2027-01-16',
    ])
      await alice.get(`/api/readings?${query}`).expect(400);
  });
  it('keeps database constraints active even without API validation', async () => {
    const userId = (await alice.get('/api/auth/me')).body.user.id;
    await assert.rejects(
      db.query('INSERT INTO readings(user_id,reading_date,slot,value) VALUES ($1,$2,$3,$4)', [
        userId,
        TODAY,
        'fasting',
        20,
      ]),
      (e) => e.code === '23514',
    );
    await assert.rejects(
      db.query('INSERT INTO readings(user_id,reading_date,slot,value) VALUES ($1,$2,$3,$4)', [
        userId,
        TODAY,
        'other',
        100,
      ]),
      (e) => e.code === '23514',
    );
  });
});

describe('report semantics', () => {
  it('computes daily min, max, count and rounded average with ordered slots', async () => {
    await add({ slot: 'after_lunch', value: 125 });
    await add({ slot: 'fasting', value: 100 });
    await add({ slot: 'after_breakfast', value: 101 });
    const r = await alice.get(`/api/reports?type=daily&date=${TODAY}`).expect(200);
    assert.deepEqual(r.body.stats, { count: 3, lowest: 100, highest: 125, average: 108.7 });
    assert.deepEqual(
      r.body.readings.map((x) => x.slot),
      ['fasting', 'after_breakfast', 'after_lunch'],
    );
    assert.deepEqual(r.body.range, { start: TODAY, end: TODAY });
  });
  it('uses a weighted reading average rather than an average of daily averages', async () => {
    await add({ date: '2027-01-01', value: 100 });
    await add({ date: TODAY, value: 200 });
    await add({ date: TODAY, slot: 'after_lunch', value: 200 });
    const r = await alice.get(`/api/reports?type=mtd&date=${TODAY}`).expect(200);
    assert.equal(r.body.stats.average, 166.7);
    assert.equal(r.body.trend.length, 2);
  });
  it('month-to-date includes the first and selected dates but excludes later dates', async () => {
    for (const date of ['2026-12-31', '2027-01-01', '2027-01-10', '2027-01-15'])
      await add({ date, value: 100 });
    const r = await alice.get('/api/reports?type=mtd&date=2027-01-10').expect(200);
    assert.deepEqual(r.body.range, { start: '2027-01-01', end: '2027-01-10' });
    assert.equal(r.body.stats.count, 2);
  });
  it('previous month crosses the year boundary and excludes current-month readings', async () => {
    for (const date of ['2026-11-30', '2026-12-01', '2026-12-31', '2027-01-01'])
      await add({ date, value: 100 });
    const r = await alice.get(`/api/reports?type=monthly&date=${TODAY}`).expect(200);
    assert.deepEqual(r.body.range, { start: '2026-12-01', end: '2026-12-31' });
    assert.equal(r.body.stats.count, 2);
  });
  it('handles leap-year previous months and timezone midnight correctly', () => {
    assert.deepEqual(reportRange('monthly', '2024-03-20'), {
      start: '2024-02-01',
      end: '2024-02-29',
    });
    assert.equal(todayIn('Asia/Kolkata', new Date('2026-12-31T18:30:00Z')), '2027-01-01');
    assert.equal(todayIn('Asia/Kolkata', new Date('2026-12-31T18:29:59Z')), '2026-12-31');
    assert.ok(isDate('2024-02-29'));
    assert.ok(!isDate('2027-02-29'));
  });
  it('returns null aggregates and empty lists for a period without data', async () => {
    const r = await alice.get('/api/reports?type=daily&date=2027-01-01').expect(200);
    assert.deepEqual(r.body.stats, { count: 0, lowest: null, highest: null, average: null });
    assert.deepEqual(r.body.readings, []);
    assert.deepEqual(r.body.trend, []);
  });
  it('rejects unsupported types and invalid dates', async () => {
    await alice.get('/api/reports?type=weekly').expect(400);
    await alice.get('/api/reports?date=2027-01-16').expect(400);
    await alice.get('/api/reports?date=not-a-date').expect(400);
  });
  it('sets no-store and security headers on API responses', async () => {
    const r = await alice.get('/api/reports').expect(200);
    assert.equal(r.headers['cache-control'], 'no-store');
    assert.equal(r.headers['x-content-type-options'], 'nosniff');
    assert.equal(r.headers['x-powered-by'], undefined);
  });
});
