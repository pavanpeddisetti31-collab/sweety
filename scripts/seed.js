import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import { openDatabase, migrate } from '../server/db.js';
import { SLOTS, todayIn } from '../server/domain.js';

export async function seed(db, today = todayIn(process.env.APP_TIME_ZONE || 'Asia/Kolkata')) {
  const email = (process.env.DEMO_EMAIL || 'demo@sweety.local').toLowerCase();
  const password = process.env.DEMO_PASSWORD || 'SweetyDemo!2027';
  const existing = (await db.query('SELECT id FROM users WHERE email=$1', [email])).rows[0];
  if (existing) {
    console.log('Demo account already exists; existing data was preserved.');
    return;
  }
  const hash = await bcrypt.hash(password, 12);
  const user = (
    await db.query('INSERT INTO users(name,email,password_hash) VALUES ($1,$2,$3) RETURNING id', [
      'Alex Morgan',
      email,
      hash,
    ])
  ).rows[0];
  // Deterministic, explicitly fictional data spanning the previous and current month.
  const start = new Date(`${today.slice(0, 7)}-01T12:00:00Z`);
  start.setUTCMonth(start.getUTCMonth() - 1);
  let count = 0;
  for (
    const d = new Date(start);
    d.toISOString().slice(0, 10) <= today;
    d.setUTCDate(d.getUTCDate() + 1)
  ) {
    const date = d.toISOString().slice(0, 10),
      day = d.getUTCDate();
    for (let s = 0; s < 4; s++) {
      if (date === today && s > 1) continue;
      if (date !== today && (day + s) % 13 === 0) continue;
      const value = [94, 127, 138, 119][s] + ((day * 7 + s * 11) % 33) - 12;
      await db.query('INSERT INTO readings(user_id,reading_date,slot,value) VALUES ($1,$2,$3,$4)', [
        user.id,
        date,
        SLOTS[s].key,
        value,
      ]);
      count++;
    }
  }
  console.log(
    `Created fictional demo account ${email} with ${count} readings. Password is configured in .env.`,
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = await openDatabase();
  try {
    await migrate(db);
    await seed(db);
  } finally {
    await db.close();
  }
}
