# KitTrack — Equipment Inventory & Borrowing System

**Live Demo:** [https://kittrack-hub.duckdns.org](https://kittrack-hub.duckdns.org)

KitTrack is a full-stack **MERN + Redis** modular monolith for shared hardware clubs and IoT labs. Inventory correctness comes from **conditional atomic MongoDB updates inside ACID replica-set transactions** (`readConcern: snapshot`, `writeConcern: majority`), backed by an append-only `StockMovements` ledger and snapshot-read reconciliation—never from application-level locks or cached stock counts.

---

## Architecture

### Production VPS Topology (1-Core InterServer VPS + Caddy + DuckDNS)

```mermaid
flowchart LR
    Browser["Browser (React SPA, in-memory JWT)"] -->|"HTTPS / Single Origin"| Caddy["mentor-connect-caddy-1 (TLS, webproxy)"]
    Caddy -->|"webproxy"| Nginx["kittrack-nginx (static dist + /api proxy)"]
    Nginx -->|"kittrack_internal"| API["kittrack-api (Express, 256m cap)"]
    API --> Redis["kittrack-redis (Cache, Rate Limits, Denylist - Fail Open)"]
    API --> Mongo["kittrack-mongo (Replica Set rs0 - Authoritative Source of Truth)"]
```

### Local Multi-Instance Topology (`docker-compose.yml`)

```mermaid
flowchart LR
    Browser["Browser (React SPA)"] -->|"HTTP :8080"| Nginx["nginx (static dist + least_conn /api)"]
    Nginx --> S1["server1:3000"]
    Nginx --> S2["server2:3000"]
    Nginx --> S3["server3:3000"]
    S1 & S2 & S3 --> Redis["Redis 7"]
    S1 & S2 & S3 --> Mongo["MongoDB 7 Replica Set rs0"]
```

---

## Core Engineering Guarantees

1. **Zero Negative Stock & Zero Drift (`0 <= availableQuantity <= totalQuantity`)**: Enforced at three layers—conditional `$gte`/`$expr` atomic updates inside `session.withTransaction()`, a MongoDB `$jsonSchema` + `$expr` collection validator on `items`, and an append-only `StockMovements` ledger (`delta` + `totalDelta`). Admins can run read-only snapshot audits via `POST /api/v1/loans/reconcile` (`readConcern: snapshot`) to verify stored quantities, active loans, and ledger sums match with zero drift.
2. **Atomic Per-User Loan Limits & Idempotency**: Concurrent borrows cannot exceed `MAX_ACTIVE_LOANS_PER_USER` or create duplicate loans when the `Idempotency-Key` HTTP header is provided (`201` replay on matching payload, `422` on payload mismatch; keys expire via a 24-hour MongoDB TTL index).
3. **Derived Overdue State**: Overdue loans are evaluated at query time (`status === 'active' && dueDate < now`) over compound indexes—eliminating background cron drift.
4. **Custom Authentication & Reuse Detection**: 10-minute pinned-`HS256` JWT access tokens held strictly in React memory (`never localStorage`), paired with SHA-256-hashed rotating refresh tokens in `HttpOnly; SameSite=Strict` cookies and a 20-second atomic concurrent-tab grace window. Deactivating a user revokes all refresh sessions, writes to the fail-open Redis denylist, and blocks active access tokens immediately via an authoritative `isActive` check in `authenticate`.
5. **Fail-Open Redis Acceleration**: Caches static catalog fields (`60s + jitter`) with single-flight stampede coalescing and merges live `availableQuantity` / `totalQuantity` from MongoDB on every read; rate limiters fall back to `MemoryStore` (login) or pass through (API) if Redis disconnects.
6. **Neo-Bauhaus Dark Minimalist UI**: Sharp `2px` grid surfaces (`#0D0E10` / `#141619` / `#262A30`), zero gradients, `tabular-nums` monospace telemetry, single-flight Axios `401` refresh queue, and role-gated member & admin views.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, Vite 6, React Router 6, Axios, Tailwind CSS |
| Backend | Node.js (ESM), Express 4, Zod 4, Pino |
| Database | MongoDB 7 (Replica Set `rs0`), Mongoose 9 |
| Cache & Rate Limit | Redis 7, `ioredis`, `express-rate-limit`, `rate-limit-redis` |
| Auth & Security | `jsonwebtoken` (`HS256`), `bcrypt` (cost 12), `helmet`, `cors`, RFC 9457 errors |
| Testing & Tooling | Jest, Supertest, `mongodb-memory-server` (`MongoMemoryReplSet`), ESLint, k6, Docker Compose, GitHub Actions |

---

## Quickstart

### 1. Local Multi-Instance Docker Compose (Recommended Locally)

```bash
cp .env.example .env
docker compose up --build -d
docker compose exec server1 npm run seed:demo
```

- Open `http://localhost:8080`
- Readiness probe: `http://localhost:8080/ready` (`mongodb: "up"`, `redis: "up"`)
- Seeded accounts (password `Password123!`):
  - Admin: `test-admin@kittrack.local`
  - Students: `student1@kittrack.local` .. `student4@kittrack.local`

### 2. Local Development (Without Docker)

```bash
# Terminal 1: API (requires a local MongoDB replica set; Redis optional)
cd server && npm install && npm run dev

# Terminal 2: Frontend (proxies /api to localhost:3000)
cd client && npm install && npm run dev
```

### 3. Production VPS Auto-Deploy (GitHub Actions -> `/opt/kittrack`)

On every push to `main`, [deploy.yml](./.github/workflows/deploy.yml):
1. Runs `server` lint, all 6 Jest suites, and `npm audit --omit=dev --audit-level=high`.
2. Builds `client/dist/` in GitHub Actions (avoiding Vite builds on a 1-core VPS).
3. Uploads `release.tar.gz` + `.env` via SCP to `/opt/kittrack` and runs [deploy.sh](./deploy.sh) (`docker-compose.vps.yml`), which connects `kittrack-nginx` to the shared `webproxy` network behind Caddy, verifies `/ready`, and seeds the configured admin account.

Required GitHub Repository Secrets: `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `JWT_ACCESS_SECRET`, `ALLOWED_ORIGIN`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` (optional: `VPS_PORT`, `SEED_ADMIN_NAME`, `LAB_TIMEZONE`).

---

## Verification Evidence

### Automated Backend Suites (`cd server && npm test`)
All **6 suites / 30 tests** pass under `MongoMemoryReplSet` (WiredTiger replica set):
- `tests/concurrency.test.js` — 7/7 signature & resilience tests (20 parallel borrows on stock 5; 10 parallel borrows on user limit 3; 10x concurrent `Idempotency-Key` + `422` mismatch; simultaneous member + admin return; randomized concurrent mix -> `0` reconciliation mismatches; forced mid-transaction fault -> `0` partial writes; retry with same `Idempotency-Key` after aborted fault succeeds cleanly)
- `tests/auth.test.js` — 7/7 tests (registration, role-injection block, login parity, rotation, 20s grace window, reuse family revocation, logout/logout-all, expired/tampered JWT, deactivated user blocked + Redis denylist, `Origin` enforcement & missing cookie rejection)
- `tests/loan.test.js` — 4/4 tests (borrow/return ledger, limits/overdue/retired rules, `403` return, mark-lost accounting, non-admin `markLost` block, `Idempotency-Key` header validation, `BLOCK_BORROW_IF_OVERDUE=false`, `reconcile()` mismatch detection)
- `tests/inventory.test.js` — 4/4 tests (CRUD, `$text` search, invalid quantities, delta stock `409`, retirement, MongoDB validator enforcement)
- `tests/redis.test.js` — 4/4 tests (cache hit/miss/TTL/invalidation, live availability merge without invalidation, disconnected fail-open + `MemoryStore` login rate-limit fallback, inactive item filtering on cache hit, single-flight miss coalescing, analytics cache)
- `tests/security.test.js` — 4/4 tests (NoSQL operator injection `400`, strict unknown keys `400`, invalid ObjectId `400`, oversized body `413`, privilege escalation `403`, dotted keys & nesting depth > 20 `400`)

### Verified MongoDB Index Plans (`npm run verify:indexes`)
Observed against the live MongoDB 7 `rs0` replica set (**0 `COLLSCAN`s**):
- Users login (`email`): `IXSCAN (email_1)`
- Catalog browse (`isActive`, `category`, `name`): `IXSCAN (isActive_1_category_1_name_1)`
- Catalog search (`$text`): `TEXT_MATCH (name_text_description_text)`
- My overdue loans: `IXSCAN (userId_1_status_1_dueDate_1)`
- Admin overdue loans: `IXSCAN (status_1_dueDate_1)`
- Per-item active loans: `IXSCAN (itemId_1_status_1)`
- Item audit trail: `IXSCAN (itemId_1_createdAt_-1)`
- Refresh token lookup: `IXSCAN (refreshTokenHash_1)`
- User sessions revocation: `IXSCAN (userId_1)`
- Idempotency check: `IXSCAN (userId_1_key_1)`

---

## AI Development Experience (Code0)

I used the **Code0** VS Code extension (`frigga.code0`) throughout building KitTrack to speed up scaffolding, edge-case analysis, debugging, and documentation while independently verifying every behavior with automated tests and live container checks. Detailed notes are in [docs/12-ai-development-code0.md](./docs/12-ai-development-code0.md).

1. **Transactional Borrow Flow, Idempotency Replay, and Snapshot Reconciliation** (`server/src/modules/loans/loan.service.js`, `server/tests/concurrency.test.js`): Code0 helped draft the conditional stock decrement, user loan-limit update, `Idempotency-Key` handling, and `reconcile()` snapshot transaction. Testing against `MongoMemoryReplSet` caught a `500` error caused by running `Promise.all` across a single MongoDB `ClientSession`; rewriting those reads sequentially fixed reconciliation and all 6 concurrency signature tests pass.
2. **Rotating Refresh Tokens and Single-Flight Client Refresh** (`server/src/modules/auth/auth.service.js`, `client/src/services/api.js`, `server/tests/auth.test.js`): Code0 assisted with the SHA-256 refresh token rotation flow and Axios `401` request queue. Concurrent `Promise.all` refresh tests verified the 20-second atomic `graceUsedAt` window and family-wide revocation on outside-window reuse.
3. **Fail-Open Redis Caching and Rate-Limiter Resilience** (`server/src/config/redis.js`, `server/src/middleware/rateLimit.js`, `server/tests/redis.test.js`): Code0 scaffolded the static catalog cache and rate limiters. Disconnected-Redis testing caught unawaited `SCRIPT LOAD` rejections inside `rate-limit-redis`, which I fixed with a lazy `ResilientStore` wrapper and verified across all 3 Redis tests.
4. **MongoDB Collection Validator, Index Plans, and Container Hardening** (`server/src/config/db.js`, `server/scripts/verify-indexes.js`, `docker-compose.yml`): Code0 helped draft the `$jsonSchema` plus `$expr` validator, model indexes, and Compose files. I resolved a collection-creation race by running `syncIndexes()` before `collMod`, verified `IXSCAN`/`TEXT_MATCH` plans across all 10 queries with `verify:indexes`, and upgraded `bcrypt`, `mongoose`, and `zod` to clear all high/critical `npm audit` findings.

---

## Documentation

Complete engineering specifications, OpenAPI 3.0 contract, threat model, and ADRs live in [docs/README.md](./docs/README.md).
