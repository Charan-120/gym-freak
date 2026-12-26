import fs from 'node:fs';
import { DB_PATH, getDb } from './db.js';

for (const ext of ['', '-wal', '-shm']) {
  const f = `${DB_PATH}${ext}`;
  if (fs.existsSync(f)) fs.unlinkSync(f);
}

getDb();
console.log('Database reset and re-seeded at', DB_PATH);
