# Sweety - Blood Glucose Tracker

Small React + Vite and Express JavaScript MVP backed by Neon PostgreSQL.

## Prerequisites

- Node.js 20 or newer
- A PostgreSQL database. Neon is recommended, but any PostgreSQL database with a compatible SSL connection string works.

## Configure a reviewer database

1. Create a PostgreSQL database in your own Neon account, or use another PostgreSQL provider.
2. Copy `.env.example` to `.env.local`:

   ```bash
   copy .env.example .env.local
   ```

   On macOS/Linux, use `cp .env.example .env.local` instead.

3. Open `.env.local` and set `DATABASE_URL` to your own PostgreSQL connection string. Do not commit `.env.local`.
4. Set `JWT_SECRET` to a long random value. `PORT` is optional and defaults to `3001`.

`DATABASE_URL_UNPOOLED` is included for Neon compatibility, but the current server uses the pooled `DATABASE_URL` only. The reviewer does not need access to the original developer's Neon project, `.neon` file, or credentials.

## Install and run

```bash
npm install
npm run dev
```

Frontend: `http://localhost:5173`  
Backend API: `http://localhost:3001`

The server initializes `db/schema.sql` when it starts.

### Environment variables

- `DATABASE_URL` — required.
- `JWT_SECRET` — optional, but recommended to set a long random value.
- `PORT` — optional, defaults to `3001`.
- `NODE_ENV` — optional, defaults to development when not set.

## Features

- Signup/login with bcrypt password hashing and JWT authentication.
- Readings stored in mg/dL as whole numbers from 40 through 600.
- Exactly four slots: Morning fasting, After breakfast, After lunch, After dinner.
- One reading per slot per day and no more than four readings per day.
- Future dates rejected in both API validation and the database constraint.
- User-scoped CRUD APIs at `/api/readings`.
- Reports at `/api/reports/daily?date=YYYY-MM-DD`, `/api/reports/month-to-date?date=YYYY-MM-DD`, and `/api/reports/previous-month`.
- Reports include highest, lowest, one-decimal average, count, and daily slot details.

## Build and test

```bash
npm run build
npm run test:api
```

The API tests use the configured database and verify authentication, database initialization, validation, slot uniqueness, the four-reading daily cap, CRUD, user isolation, and reports.

## Demo seed

Run the following command to create or reset the demo account and its four sample readings:

```bash
npm run seed:demo
```

The seed script updates the demo user's password every time it runs, then deletes only readings belonging to that demo user before inserting fresh sample data. It does not delete readings or users belonging to anyone else. The four sample readings are created for yesterday's date; select yesterday in the Daily Report to view them.

Demo credentials:

- Email: `demo@sweety.local`
- Password: `Password123!`

Only use this demo account locally.

## Submission checklist

- Include the source files, `README.md`, `.env.example`, and `package-lock.json`.
- Do not commit `.env.local`, `.neon`, `node_modules`, or `client/dist`.
- Do not commit database credentials, JWT secrets, passwords, or API keys.
- A reviewer should create and configure their own PostgreSQL/Neon database before running the app.
