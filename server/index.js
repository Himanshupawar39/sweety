import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { initDb, pool } from './db.js';
import { requireAuth, signUser } from './auth.js';
import { validateReading, validateUser } from './validation.js';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config();
const app = express();
const port = Number(process.env.PORT || 3001);
const readingSelect = 'id, reading_date::text AS "readingDate", slot, glucose_mg_dl AS "glucoseMgDl", created_at AS "createdAt", updated_at AS "updatedAt"';

app.use(cors());
app.use(express.json({ limit: '50kb' }));
app.get('/api/health', async (_req, res) => { try { await pool.query('SELECT 1'); res.json({ ok: true }); } catch { res.status(503).json({ ok: false, error: 'Database unavailable' }); } });

app.post('/api/auth/register', async (req, res, next) => {
  try {
    const errors = validateUser(req.body || {});
    if (Object.keys(errors).length) return res.status(400).json({ error: 'Validation failed', fields: errors });
    const { name, email, password } = req.body;
    const hash = await bcrypt.hash(password, 12);
    const { rows } = await pool.query('INSERT INTO users (name, email, password_hash) VALUES ($1,$2,$3) RETURNING id,name,email', [name.trim(), email.trim().toLowerCase(), hash]);
    return res.status(201).json({ user: rows[0], token: signUser(rows[0]) });
  } catch (error) { if (error.code === '23505') return res.status(409).json({ error: 'An account with that email already exists' }); return next(error); }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const { rows } = await pool.query('SELECT id,name,email,password_hash FROM users WHERE email=$1', [email]);
    if (!rows[0] || !(await bcrypt.compare(password, rows[0].password_hash))) return res.status(401).json({ error: 'Invalid email or password' });
    const { password_hash: _hash, ...user } = rows[0];
    return res.json({ user, token: signUser(user) });
  } catch (error) { return next(error); }
});

app.get('/api/readings', requireAuth, async (req, res, next) => {
  try { const values = [req.user.sub]; let where = 'user_id=$1'; if (req.query.date) { values.push(req.query.date); where += ` AND reading_date=$${values.length}`; } const { rows } = await pool.query(`SELECT ${readingSelect} FROM readings WHERE ${where} ORDER BY reading_date DESC, CASE slot WHEN 'morning_fasting' THEN 1 WHEN 'after_breakfast' THEN 2 WHEN 'after_lunch' THEN 3 ELSE 4 END`, values); return res.json({ readings: rows }); }
  catch (error) { return next(error); }
});

app.post('/api/readings', requireAuth, async (req, res, next) => {
  try { const errors = validateReading(req.body || {}); if (Object.keys(errors).length) return res.status(400).json({ error: 'Validation failed', fields: errors }); const { readingDate, slot, glucoseMgDl } = req.body; const { rows } = await pool.query(`INSERT INTO readings (user_id,reading_date,slot,glucose_mg_dl) VALUES ($1,$2,$3,$4) RETURNING ${readingSelect}`, [req.user.sub, readingDate, slot, glucoseMgDl]); return res.status(201).json({ reading: rows[0] }); }
  catch (error) { if (error.code === '23505') return res.status(409).json({ error: 'Only one reading is allowed for this slot on this date' }); if (error.code === '23514') return res.status(400).json({ error: 'Reading violates a glucose or date validation rule' }); return next(error); }
});

app.put('/api/readings/:id', requireAuth, async (req, res, next) => {
  try { const errors = validateReading(req.body || {}); if (Object.keys(errors).length) return res.status(400).json({ error: 'Validation failed', fields: errors }); const { readingDate, slot, glucoseMgDl } = req.body; const duplicate = await pool.query('SELECT id FROM readings WHERE user_id=$1 AND reading_date=$2 AND slot=$3 AND id<>$4', [req.user.sub, readingDate, slot, req.params.id]); if (duplicate.rowCount) return res.status(409).json({ error: 'Only one reading is allowed for this slot on this date' }); const { rows } = await pool.query(`UPDATE readings SET reading_date=$1,slot=$2,glucose_mg_dl=$3,updated_at=NOW() WHERE id=$4 AND user_id=$5 RETURNING ${readingSelect}`, [readingDate, slot, glucoseMgDl, req.params.id, req.user.sub]); if (!rows[0]) return res.status(404).json({ error: 'Reading not found' }); return res.json({ reading: rows[0] }); }
  catch (error) { if (error.code === '23505') return res.status(409).json({ error: 'Only one reading is allowed for this slot on this date' }); return next(error); }
});

app.delete('/api/readings/:id', requireAuth, async (req, res, next) => { try { const result = await pool.query('DELETE FROM readings WHERE id=$1 AND user_id=$2', [req.params.id, req.user.sub]); if (!result.rowCount) return res.status(404).json({ error: 'Reading not found' }); return res.status(204).end(); } catch (error) { return next(error); } });

async function report(req, res, next, start, end, daily = false) {
  try {
    const values = [req.user.sub, start, end];
    const { rows: summary } = await pool.query(`SELECT COUNT(*)::int AS count, COALESCE(MAX(glucose_mg_dl),0)::int AS highest, COALESCE(MIN(glucose_mg_dl),0)::int AS lowest, COALESCE(ROUND(AVG(glucose_mg_dl)::numeric,1),0)::numeric AS average FROM readings WHERE user_id=$1 AND reading_date >= $2::date AND reading_date < $3::date`, values);
    const { rows: readings } = await pool.query(`SELECT ${readingSelect} FROM readings WHERE user_id=$1 AND reading_date >= $2::date AND reading_date < $3::date ORDER BY reading_date DESC, CASE slot WHEN 'morning_fasting' THEN 1 WHEN 'after_breakfast' THEN 2 WHEN 'after_lunch' THEN 3 ELSE 4 END`, values);
    return res.json({ summary: summary[0], readings });
  } catch (error) { return next(error); }
}
function validReportDate(date) { return /^\d{4}-\d{2}-\d{2}$/.test(date || '') && date <= new Date().toISOString().slice(0, 10); }
app.get('/api/reports/daily', requireAuth, (req, res, next) => { const date = req.query.date; if (!validReportDate(date)) return res.status(400).json({ error: 'A non-future date in YYYY-MM-DD format is required' }); const nextDate = new Date(`${date}T00:00:00Z`); nextDate.setUTCDate(nextDate.getUTCDate() + 1); return report(req, res, next, date, nextDate.toISOString(), true); });
app.get('/api/reports/month-to-date', requireAuth, (req, res, next) => { const date = req.query.date; if (!validReportDate(date)) return res.status(400).json({ error: 'A non-future date in YYYY-MM-DD format is required' }); const monthStart = `${date.slice(0, 7)}-01`; const nextDate = new Date(`${date}T00:00:00Z`); nextDate.setUTCDate(nextDate.getUTCDate() + 1); return report(req, res, next, monthStart, nextDate.toISOString(), false); });
app.get('/api/reports/previous-month', requireAuth, (req, res, next) => { const date = new Date(); const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 1, 1)); const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)); return report(req, res, next, start.toISOString(), end.toISOString(), false); });

const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'dist');
app.use(express.static(clientDist));
app.use((req, res, next) => { if (req.path.startsWith('/api/')) return next(); return res.sendFile(path.join(clientDist, 'index.html')); });
app.use((error, _req, res, _next) => { console.error(error); res.status(500).json({ error: 'Internal server error' }); });

if (process.env.NODE_ENV !== 'test') initDb().then(() => app.listen(port, () => console.log(`Sweety API listening on http://localhost:${port}`))).catch(error => { console.error('Database initialization failed:', error.message); process.exit(1); });
export default app;
