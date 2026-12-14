import bcrypt from 'bcryptjs';
import { pool, initDb } from '../server/db.js';

await initDb();
const email = 'demo@sweety.local';
const hash = await bcrypt.hash('Password123!', 12);
const { rows } = await pool.query(`INSERT INTO users (name,email,password_hash) VALUES ($1,$2,$3) ON CONFLICT (email) DO UPDATE SET name=EXCLUDED.name, password_hash=EXCLUDED.password_hash RETURNING id`, ['Demo User', email, hash]);
const userId = rows[0].id;
await pool.query('DELETE FROM readings WHERE user_id=$1', [userId]);
const date = new Date(); date.setUTCDate(date.getUTCDate() - 1); const day = date.toISOString().slice(0, 10);
await pool.query(`INSERT INTO readings (user_id,reading_date,slot,glucose_mg_dl) VALUES ($1,$2,$3,$4),($1,$2,$5,$6),($1,$2,$7,$8),($1,$2,$9,$10)`, [userId, day, 'morning_fasting', 92, 'after_breakfast', 128, 'after_lunch', 116, 'after_dinner', 104]);
console.log('Demo data seeded for demo@sweety.local. Password: Password123!');
await pool.end();
