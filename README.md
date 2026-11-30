# Fullstack Auth App (NestJS + Prisma + React)

A learning fullstack app built to demonstrate **proper layered architecture**.
The feature set is deliberately simple (register, login, protected profile) — the focus
is on **how the code is organized**, not on the features themselves.

A pnpm + Turborepo monorepo:

```
fullstack-auth-app/
├── apps/
│   ├── api/   → Backend: NestJS + Prisma + PostgreSQL + JWT
│   └── web/   → Frontend: React + Vite + TypeScript
├── packages/
│   ├── shared/  → Zod schemas + types used by both apps
│   └── config/  → Shared ESLint/Prettier/tsconfig
├── docker-compose.yml  → PostgreSQL in Docker
└── ARCHITECTURE.md      → Architecture explained (read this first!)
```

## Quick start

All commands run from the repo root.

### 0. Prerequisites

- Node.js 20+
- pnpm 9 — the version is pinned in `package.json`, so the easiest way is
  `corepack enable` (ships with Node). Run `pnpm -v` once and answer `Y` if
  Corepack asks to download pnpm; otherwise `pnpm dev` silently hangs on that prompt.
- Docker (for PostgreSQL) — or your own PostgreSQL instance

### 1. Start the database

```bash
docker compose up -d
```

### 2. Install and configure

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
pnpm --filter api prisma:migrate     # creates the tables
```

### 3. Run both apps

```bash
pnpm dev
```

- API: http://localhost:3000
- Web: http://localhost:5173

Open http://localhost:5173 — register, log in, and you'll see the protected profile.

To run just one app: `pnpm --filter api dev` or `pnpm --filter web dev`.

## API endpoints

The access token is set as an httpOnly cookie on login — it's never returned
in the response body.

| Method | Path             | Description                     | Auth |
| ------ | ---------------- | ------------------------------- | ---- |
| POST   | `/auth/register` | Register a new user             | no   |
| POST   | `/auth/login`    | Log in, sets the auth cookie    | no   |
| POST   | `/auth/logout`   | Log out, clears the auth cookie | no   |
| GET    | `/auth/me`       | Current user                    | yes  |
| GET    | `/users`         | List of users                   | yes  |

## What to read next

Open **ARCHITECTURE.md** — it walks through every layer in detail,
the request flow from React to the database and back, and why everything is set up this way.
