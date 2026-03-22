# CFV-CardLogger

Card inventory manager for Cardfight!! Vanguard.

This monorepo includes:
- `backend`: Express + MongoDB API for auth, inventory, card syncing, decks, and rentals
- `frontend`: Next.js app for browsing and managing a personal collection

## Features

- Invite-only signup and password login
- Superadmin account for invite-code creation and user password resets
- Per-user inventory tracking by `inventoryKey`
- Manual and scheduled card metadata sync from the official CFV card sites
- Local caching of card images served by the backend
- Deck building with legality and ownership checks
- Rental tracking with return status

## Tech Stack

- Node.js workspaces
- Backend: Express 5, TypeScript, MongoDB, Mongoose, node-cron
- Frontend: Next.js 15, React 19, TypeScript

## Repo Layout

```text
.
|-- backend/
|-- frontend/
|-- docker/
|-- docker-compose.external.yml
|-- docker-compose.internal.yml
`-- README.md
```

## Local Development

### Prerequisites

- Node.js 22+
- npm
- MongoDB

### Install

```bash
npm install
```

### Backend Environment

Create `backend/.env` from one of the Docker examples, or use the values below as a base:

```env
MONGODB_URI=mongodb://localhost:27017/VG-DB
PORT=4000
AUTH_JWT_SECRET=replace-me-jwt-secret
AUTH_PASSWORD_PEPPER=replace-me-pepper
SUPERADMIN_USERNAME=superadmin
SUPERADMIN_PASSWORD_HASH=replace-me-bcrypt-hash
SYNC_CRON=0 3 * * *
PUBLIC_BASE_URL=http://localhost:4000
ALLOWED_ORIGIN=http://localhost:3000
```

Required variables:
- `MONGODB_URI`
- `AUTH_JWT_SECRET`
- `AUTH_PASSWORD_PEPPER`
- `SUPERADMIN_USERNAME`
- `SUPERADMIN_PASSWORD_HASH`

Notes:
- `ALLOWED_ORIGIN` accepts `*` or a comma-separated list such as `http://localhost:3000,http://192.168.1.130:3000`
- `PUBLIC_BASE_URL` is used when the backend stores and serves downloaded card images
- `SYNC_CRON` defaults to `0 3 * * *`

### Frontend Environment

Local development works without a frontend env file because Next.js rewrites `/api`, `/health`, and `/media` to `http://localhost:4000` by default.

If you want the frontend to call a different backend directly from the browser, set:

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
```

For container builds, `frontend/next.config.ts` also supports:

```env
BACKEND_INTERNAL_URL=http://backend:4000
```

### Run

In separate terminals:

```bash
npm run dev:backend
```

```bash
npm run dev:frontend
```

App URLs:
- Frontend: `http://localhost:3000`
- Backend: `http://localhost:4000`
- Health check: `http://localhost:4000/health`

## Auth Model

- New users sign up with an invite code
- Each user has isolated inventory, decks, and rentals
- The env-backed superadmin can create invite codes and reset user passwords
- Superadmin password resets can force the user to change password on next login

## Card Sync and Images

- Card sync pulls metadata from the official English and Japanese CFV card list pages
- Sync runs immediately when requested and is also retried by cron for pending or failed jobs
- Downloaded card images are stored under `backend/storage/card-images`
- Cached images are served from `/media/card-images/...`

When accessing the app from another machine on your LAN, update:
- `PUBLIC_BASE_URL`
- `ALLOWED_ORIGIN`

## Docker

Two Docker Compose setups are included.

### 1. External MongoDB

Use [`docker-compose.external.yml`](docker-compose.external.yml) when MongoDB is already running outside Docker.

Setup:

1. Copy `docker/backend.external.env.example` to `docker/backend.external.env`
2. Set real values for auth secrets and database connection
3. Start the stack

```bash
docker compose -f docker-compose.external.yml up --build -d
```

### 2. Internal MongoDB

Use [`docker-compose.internal.yml`](docker-compose.internal.yml) when you want Docker to run MongoDB too.

Setup:

1. Copy `docker/backend.internal.env.example` to `docker/backend.internal.env`
2. Set real values for auth secrets
3. If you change Mongo credentials in `docker-compose.internal.yml`, update `MONGODB_URI` in `docker/backend.internal.env`
4. Start the stack

```bash
docker compose -f docker-compose.internal.yml up --build -d
```

This stack creates:
- A MongoDB container on the internal Docker network
- App database `VG-DB`
- App user `vg_carddir_app` with `readWrite` access to `VG-DB`

Docker notes:
- Frontend is exposed on `http://localhost:3000`
- Backend is exposed on `http://localhost:4000`
- Card images persist in the `card_images` volume
- Internal MongoDB data persists in the `mongo_data` volume

## Scripts

Root:

```bash
npm run dev:backend
npm run dev:frontend
npm run build
npm test
```

## Testing

- Backend tests run with Node's test runner
- Frontend validation runs with `tsc --noEmit`

Run all checks:

```bash
npm test
```
