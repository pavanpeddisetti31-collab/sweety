import { openDatabase, migrate } from './db.js';
import { createApp } from './app.js';

const db = await openDatabase();
await migrate(db);
const app = createApp(db);
const server = app.listen(Number(process.env.PORT || 3001), process.env.HOST || '127.0.0.1', () => {
  console.log(`Sweety is ready at http://127.0.0.1:${process.env.PORT || 3001} (${db.driver})`);
});
let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  server.close(async () => {
    await db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGINT', close);
process.on('SIGTERM', close);
