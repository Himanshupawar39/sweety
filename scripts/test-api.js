import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { pool } from '../server/db.js';

const port = 3210;
const server = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
const ready = new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error('Server did not start')), 30000); server.stdout.on('data', chunk => { if (chunk.toString().includes('listening')) { clearTimeout(timer); resolve(); } }); server.stderr.on('data', chunk => process.stderr.write(chunk)); });
const request = (base, route, options = {}) => fetch(base + route, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } });
const body = value => JSON.stringify(value);

try {
  await ready;
  const base = `http://localhost:${port}`;
  const emailA = `glucose-a-${crypto.randomUUID()}@example.com`;
  const emailB = `glucose-b-${crypto.randomUUID()}@example.com`;
  const register = async email => (await request(base, '/api/auth/register', { method: 'POST', body: body({ name: 'Glucose Tester', email, password: 'password123' }) })).json();
  const userA = await register(emailA); const userB = await register(emailB);
  const authA = { Authorization: `Bearer ${userA.token}` }; const authB = { Authorization: `Bearer ${userB.token}` };
  const date = '2026-12-12';
  const create = value => request(base, '/api/readings', { method: 'POST', headers: authA, body: body(value) });
  assert.equal((await create({ readingDate: date, slot: 'morning_fasting', glucoseMgDl: 90 })).status, 201);
  const created = await create({ readingDate: date, slot: 'after_breakfast', glucoseMgDl: 140 }); assert.equal(created.status, 201); const reading = (await created.json()).reading;
  const selfUpdate = await request(base, `/api/readings/${reading.id}`, { method: 'PUT', headers: authA, body: body({ readingDate: date, slot: 'after_breakfast', glucoseMgDl: 145 }) }); assert.equal(selfUpdate.status, 200);
  assert.equal((await create({ readingDate: date, slot: 'after_breakfast', glucoseMgDl: 150 })).status, 409);
  for (const value of [39, 601, 90.5, '100']) assert.equal((await create({ readingDate: date, slot: 'after_lunch', glucoseMgDl: value })).status, 400);
  assert.equal((await create({ readingDate: '2999-01-01', slot: 'after_lunch', glucoseMgDl: 100 })).status, 400);
  assert.equal((await create({ readingDate: date, slot: 'invalid_slot', glucoseMgDl: 100 })).status, 400);
  assert.equal((await create({ readingDate: date, slot: 'after_lunch', glucoseMgDl: 100 })).status, 201);
  assert.equal((await create({ readingDate: date, slot: 'after_dinner', glucoseMgDl: 110 })).status, 201);
  assert.equal((await request(base, `/api/readings/${reading.id}`, { method: 'PUT', headers: authA, body: body({ readingDate: date, slot: 'after_lunch', glucoseMgDl: 150 }) })).status, 409);
  assert.equal((await create({ readingDate: date, slot: 'morning_fasting', glucoseMgDl: 100 })).status, 409);
  const list = await request(base, `/api/readings?date=${date}`, { headers: authA }); assert.equal((await list.json()).readings.length, 4);
  assert.equal((await request(base, `/api/readings/${reading.id}`, { method: 'PUT', headers: authB, body: body({ readingDate: date, slot: 'after_breakfast', glucoseMgDl: 200 }) })).status, 404);
  const daily = await request(base, `/api/reports/daily?date=${date}`, { headers: authA }); assert.equal(daily.status, 200); const dailyData = await daily.json(); assert.equal(dailyData.summary.count, 4); assert.equal(Number(dailyData.summary.average).toFixed(1), '111.3'); assert.equal(dailyData.readings.length, 4);
  const month = await request(base, `/api/reports/month-to-date?date=${date}`, { headers: authA }); assert.equal(month.status, 200); const monthData = await month.json(); assert.equal(monthData.summary.count, 4); assert.ok(Array.isArray(monthData.readings));
  const previous = await request(base, '/api/reports/previous-month', { headers: authA }); assert.equal(previous.status, 200); const previousData = await previous.json(); assert.ok(previousData.summary); assert.ok(Array.isArray(previousData.readings));
  assert.equal((await request(base, `/api/readings/${reading.id}`, { method: 'DELETE', headers: authB })).status, 404);
  assert.equal((await request(base, `/api/readings/${reading.id}`, { method: 'DELETE', headers: authA })).status, 204);
  console.log('Glucose API tests passed: validation, slot uniqueness, four-per-day cap, CRUD, isolation, and reports');
} finally { server.kill(); await pool.query("DELETE FROM users WHERE email LIKE 'glucose-a-%@example.com' OR email LIKE 'glucose-b-%@example.com'"); await pool.end(); }
