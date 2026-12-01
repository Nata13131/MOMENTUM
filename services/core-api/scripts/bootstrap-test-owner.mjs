import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { db } from '../dist/db/database.js';
import { setPassword } from '../dist/auth/password.service.js';
const OWNER_ID = '0b58bc56-ad5b-485c-ac92-5ae3b6a6f94f';
const rl = createInterface({ input: stdin, output: stdout });
try {
  if (process.env.DB_NAME !== 'momentum_test') throw new Error('STOP: DB_NAME must be momentum_test');
  const existing = await db.query('SELECT id, role, active FROM users WHERE role = $1 OR id = $2', ['owner', OWNER_ID]);
  if (existing.rows.length) throw new Error('STOP: owner or reserved owner ID already exists; no changes made');
  const name = (await rl.question('Owner display name: ')).trim();
  const password = await rl.question('Owner password (minimum 12 characters): ');
  const confirmation = await rl.question('Repeat password: ');
  if (!name || name.length > 255) throw new Error('Name must be 1-255 characters');
  if (password.length < 12 || password !== confirmation) throw new Error('Passwords must match and contain at least 12 characters');
  const id = OWNER_ID;
  await db.query('BEGIN');
  try {
    await db.query('INSERT INTO users (id, name, role, active) VALUES ($1, $2, $3, TRUE)', [id, name, 'owner']);
    await setPassword(id, password);
    await db.query('COMMIT');
  } catch (e) { await db.query('ROLLBACK'); throw e; }
  console.log('TEST OWNER CREATED. ID=' + id);
} finally { rl.close(); await db.end(); }
