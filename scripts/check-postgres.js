import EmbeddedPostgres from 'embedded-postgres';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
const databaseDir = resolve('.data/postgres-test');
await mkdir(databaseDir, { recursive: true });
const password = randomBytes(24).toString('hex');
const pg = new EmbeddedPostgres({
  databaseDir,
  user: 'sweety_test',
  password,
  port: 54339,
  persistent: false,
  autoRehydrateSymlinks: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  onLog: () => {},
  onError: (m) => console.error(String(m)),
});
try {
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('sweety_test');
  console.log('Running the API suite against a real isolated PostgreSQL server on port 54339.');
  const code = await new Promise((resolveCode, reject) => {
    const child = spawn(process.execPath, ['--test', '--test-concurrency=1', 'tests/api.test.js'], {
      stdio: 'inherit',
      env: {
        ...process.env,
        TEST_DATABASE_URL: `postgresql://sweety_test:${password}@127.0.0.1:54339/sweety_test`,
      },
    });
    child.on('error', reject);
    child.on('exit', resolveCode);
  });
  process.exitCode = code;
} finally {
  await pg.stop();
}
