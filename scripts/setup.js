import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
if (!existsSync('.env')) {
  const sample = await readFile('.env.example', 'utf8');
  await writeFile(
    '.env',
    sample.replace('replace-with-at-least-32-random-characters', randomBytes(48).toString('hex')),
    { flag: 'wx' },
  );
  console.log('Created .env with a random session secret.');
} else console.log('Preserved your existing .env.');
process.loadEnvFile('.env');
const { openDatabase, migrate } = await import('../server/db.js');
const { seed } = await import('./seed.js');
const db = await openDatabase();
try {
  await migrate(db);
  await seed(db);
} finally {
  await db.close();
}
console.log('Setup complete. Run npm run dev, then open http://127.0.0.1:5173');
