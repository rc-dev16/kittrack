<div align="center">
  <img src="./client/public/kittrack-logo.svg" alt="KitTrack Logo" width="56" height="56" />
  <h1>KitTrack</h1>
  <p><strong>Zero-drift lab equipment inventory and borrowing system</strong></p>
  <p>
    <a href="https://kittrack-hub.duckdns.org"><strong>Live Demo</strong></a> ·
    <a href="./docs/02-architecture.md">Architecture</a> ·
    <a href="./docs/openapi.yaml">OpenAPI Spec</a> ·
    <a href="./docs/README.md">Documentation</a>
  </p>
</div>

---

KitTrack replaces paper logs and spreadsheets for shared IoT labs and hardware clubs with a single transactional source of truth. Members check real-time shelf availability and borrow/return gear in seconds, while admins manage stock deltas, catch overdue loans, and run snapshot audits—backed by **MongoDB replica-set ACID transactions** and a **fail-open Redis layer**.

---

## Highlights

| Capability | How It Works |
| --- | --- |
| **Atomic Inventory** | Conditional `$gte` / `$expr` updates inside `session.withTransaction()` (`snapshot` / `majority`) + MongoDB `$jsonSchema` validator ensure `0 <= available <= total` under parallel load. |
| **Idempotent Checkouts** | `Idempotency-Key` header prevents duplicate loans on retries (`201` replay on matching payload, `422` on mismatch, 24h TTL). |
| **Append-Only Stock Ledger** | Every `borrow`, `return`, `adjust`, and `lost` action writes `delta` and `totalDelta` to `StockMovements`, verified via `POST /api/v1/loans/reconcile`. |
| **Derived Overdue State** | Evaluated live at query time (`status = active` & `dueDate < now`) over compound indexes—zero cron jobs or stale flags. |
| **Custom Session Auth** | 10-minute pinned-`HS256` JWTs in React memory only + SHA-256 rotating refresh cookies (`HttpOnly; SameSite=Strict`) with a 20s concurrent-tab grace window and reuse family revocation. |
| **Fail-Open Redis** | Static catalog metadata caches for `60s + jitter` with live availability merged from MongoDB on every hit; if Redis goes down, reads and login throttling degrade gracefully. |

---

## Architecture

KitTrack is a **modular monolith** (`routes -> validation -> controller -> service -> repository`) deployed under a single origin behind Caddy / `nginx`.

```mermaid
flowchart LR
    Browser["Browser (React SPA, in-memory JWT)"] -->|"HTTPS · Single Origin"| Proxy["Caddy / nginx"]
    Proxy --> API["Express API (Stateless)"]
    API --> Redis["Redis 7 (Cache · Rate Limits · Denylist)"]
    API --> Mongo["MongoDB 7 rs0 (Source of Truth · ACID Tx)"]
```

<details>
<summary>Local multi-instance topology & module boundaries</summary>

- **Local Compose (`docker-compose.yml`)**: `nginx` (`least_conn`) load-balances `/api` across 3 stateless Express containers (`server1`–`server3`) backed by Redis and a MongoDB `rs0` replica set.
- **VPS Compose (`docker-compose.vps.yml`)**: Memory-capped single-API stack (`mongo` 512 MB, `redis` 96 MB, `kittrack-api` 256 MB, `kittrack-nginx` 64 MB) connected to Caddy via the shared `webproxy` network.
- **Modules**: `auth`, `users`, `inventory`, `loans`, and `analytics` — cross-module writes share a Mongoose `session` through service interfaces only. See [docs/02-architecture.md](./docs/02-architecture.md).

</details>

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, Vite 6, React Router 6, Axios (single-flight `401` refresh queue), Tailwind CSS |
| **Backend** | Node.js (ESM), Express 4, Zod 4, Pino, `bcrypt` (cost 12), `jsonwebtoken` (`HS256`) |
| **Data & Cache** | MongoDB 7 (`rs0`, Mongoose 9), Redis 7 (`ioredis`, `express-rate-limit`, `rate-limit-redis`) |
| **Quality & Ops** | Jest, Supertest, `MongoMemoryReplSet`, k6, Docker Compose, Caddy, GitHub Actions |

---

## Quickstart

### Docker Compose (Recommended)

```bash
cp .env.example .env
docker compose up --build -d
docker compose exec server1 npm run seed:demo
```

Open **`http://localhost:8080`** (readiness check: `http://localhost:8080/ready`).

| Demo Role | Email | Password |
| --- | --- | --- |
| **Admin** | `test-admin@kittrack.local` | `Password123!` |
| **Students** | `student1@kittrack.local` – `student4@kittrack.local` | `Password123!` |

### Local Dev (Without Docker)

```bash
# Terminal 1 — API (requires a local MongoDB replica set; Redis optional)
cd server && npm install && npm run dev

# Terminal 2 — React UI (proxies /api to localhost:3000)
cd client && npm install && npm run dev
```

### VPS Auto-Deploy (GitHub Actions)

Pushes to `main` run [deploy.yml](./.github/workflows/deploy.yml): tests and audits the server, pre-builds `client/dist/` in CI, uploads `release.tar.gz` to `/opt/kittrack`, and runs [deploy.sh](./deploy.sh) against `docker-compose.vps.yml`.

<details>
<summary>Required GitHub Secrets & Caddy setup</summary>

- **Required Secrets**: `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `JWT_ACCESS_SECRET`, `ALLOWED_ORIGIN`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`
- **Optional Secrets**: `VPS_PORT` (`22`), `SEED_ADMIN_NAME` (`Lab Admin`), `LAB_TIMEZONE` (`UTC`)
- **Caddy Route**: Append [Caddyfile.snippet](./Caddyfile.snippet) to your host `Caddyfile` and restart Caddy. See [docs/11-operations.md](./docs/11-operations.md).

</details>

---

## Verification

| Check | Command | Status | Details |
| --- | --- | --- | --- |
| **Backend Suites** | `cd server && npm test` | **6 suites / 30 tests passing** | Concurrency, auth, loans, inventory, Redis fail-open, security ([Test Plan](./docs/08-test-plan.md)) |
| **Query Indexes** | `cd server && npm run verify:indexes` | **10 / 10 indexed** | `IXSCAN` / `TEXT_MATCH`, zero `COLLSCAN`s ([Data Model](./docs/03-data-model.md)) |
| **Lint & Build** | `npm run lint` & `npm run build` | **0 errors** | Server & client ESLint + Vite production bundle |
| **Security Audit** | `cd server && npm audit --omit=dev --audit-level=high` | **0 vulnerabilities** | Production dependency tree verified |

---

## AI-Assisted Development (Code0)

Used the **Code0** VS Code extension (`frigga.code0`) for scaffolding, edge-case review, and debugging while validating every invariant directly with automated tests and live containers. See the full breakdown in [docs/12-ai-development-code0.md](./docs/12-ai-development-code0.md).

| Area | Key Bug Caught & Verified Independently |
| --- | --- |
| **Transactions & Concurrency** | Fixed `Promise.all` across a single `ClientSession` inside `reconcile()`; verified all 7 concurrency tests. |
| **Auth & Refresh Grace** | Verified atomic `graceUsedAt` 20s concurrent-tab handling and family-wide revocation on outside-window reuse. |
| **Redis Fail-Open** | Wrapped `rate-limit-redis` in a lazy `ResilientStore` to eliminate offline `SCRIPT LOAD` crashes. |
| **MongoDB & Supply Chain** | Ordered `syncIndexes()` before `collMod` validator setup, verified all 10 `IXSCAN` plans, and cleared audit advisories. |

---

## Documentation

| Category | Documents |
| --- | --- |
| **Core Design** | [Requirements](./docs/01-requirements.md) · [Architecture](./docs/02-architecture.md) · [Data Model](./docs/03-data-model.md) · [Known Limitations](./docs/known-limitations.md) |
| **API & Security** | [API Spec](./docs/04-api-spec.md) · [OpenAPI 3.0](./docs/openapi.yaml) · [Auth Design](./docs/05-auth-design.md) · [Security](./docs/10-security.md) |
| **Reliability & Ops** | [Concurrency](./docs/06-concurrency-and-consistency.md) · [Redis Caching](./docs/07-caching-redis.md) · [Test Plan](./docs/08-test-plan.md) · [Load Tests](./docs/09-load-test-plan.md) · [Operations](./docs/11-operations.md) |
| **Decisions** | [ADRs 001–006](./docs/README.md#architecture-decision-records-adrs) |
