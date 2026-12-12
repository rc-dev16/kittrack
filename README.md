# KitTrack — Shared Equipment Inventory & Borrowing System

KitTrack is a full-stack **MERN + Redis** modular monolith for managing shared IoT lab and club equipment. Correctness comes from **conditional atomic MongoDB updates inside ACID transactions** (`readConcern: snapshot`, `writeConcern: majority`), backed by an append-only `StockMovements` ledger and snapshot-read reconciliation—never from application-level locks or cached stock counts.

## Architecture

```mermaid
flowchart LR
    Browser["Browser (React SPA, in-memory JWT)"] -->|"HTTPS / Single Origin"| Nginx["nginx (TLS, static dist, /api proxy)"]
    Nginx --> S1["Express Instance 1"]
    Nginx --> S2["Express Instance 2"]
    Nginx --> S3["Express Instance 3"]
    S1 --> Redis["Redis (Catalog Cache, Rate Limits, Denylist - Fail Open)"]
    S2 --> Redis
    S3 --> Redis
    S1 --> Mongo["MongoDB Replica Set rs0 (Authoritative Source of Truth)"]
    S2 --> Mongo
    S3 --> Mongo
```

## Core Engineering Guarantees

- **Zero negative stock & zero drift (`0 <= availableQuantity <= totalQuantity`)**: Enforced by conditional `$gte`/`$expr` updates, a MongoDB `$jsonSchema` + `$expr` collection validator, and an append-only `StockMovements` ledger (`delta` + `totalDelta`).
- **Atomic per-user loan limits & idempotency**: Concurrent borrows cannot bypass `MAX_ACTIVE_LOANS_PER_USER` or duplicate loans when `Idempotency-Key` is supplied (`201` replay on matching payload, `422` on payload mismatch).
- **Custom Auth**: 10-minute `HS256` JWT access tokens stored in React memory only, SHA-256-hashed rotating refresh tokens in `HttpOnly; SameSite=Strict` cookies, family-wide reuse detection with a 20-second concurrent-tab grace window, and a fail-open Redis deactivation denylist.
- **Fail-open Redis layer**: Caches static catalog fields (`60s + jitter`) and merges live availability from MongoDB on every read; rate limiters fall back gracefully if Redis disconnects.

## Quickstart

### 1. Shared InterServer VPS Deployment (DuckDNS + Caddy `webproxy`)

KitTrack uses the same 1-core VPS pattern as Mentor-Connect & Paperbase:
- GitHub Actions ([deploy.yml](./.github/workflows/deploy.yml)) builds `client/dist/` in CI, packages `release.tar.gz`, uploads it to `/opt/kittrack`, writes `.env`, and runs [deploy.sh](./deploy.sh) (`docker-compose.vps.yml`).
- `kittrack-nginx` attaches to the shared `webproxy` network (zero host ports) behind `mentor-connect-caddy-1`. Add [Caddyfile.snippet](./Caddyfile.snippet) to `MENTOR_CONNECT/Caddyfile` and reload Caddy.
- First deploy seed:
  ```bash
  docker exec kittrack-api npm run seed:admin
  docker exec kittrack-api npm run seed:demo
  ```

### 2. Local Multi-Instance Compose (3 Express Instances + k6 Benchmark)

```bash
cp .env.example .env
docker compose up --build -d
docker compose exec server1 npm run seed:admin
docker compose exec server1 npm run seed:demo
```

### 2. Local Development (Without Docker)

```bash
# Terminal 1: Backend (requires a local MongoDB replica set; Redis optional)
cd server
npm install
npm run dev

# Terminal 2: Frontend
cd client
npm install
npm run dev
```

## Verification & Load Testing

```bash
# Backend unit, integration, concurrency (6 signature tests), Redis, and security suites
cd server && npm test

# Lint & production dependency audit
cd server && npm run lint && npm audit --omit=dev --audit-level=high
cd client && npm run lint && npm run build

# Verify MongoDB IXSCAN query plans against a running replica set
cd server && npm run verify:indexes

# Run k6 load & hot-item contention benchmark against Docker Compose
k6 run server/load-tests/kittrack-load.js
```

## Documentation

Full architecture, data model, OpenAPI 3.0 specification, auth sequence diagrams, test plan, security checklist, and ADRs live in [docs/README.md](./docs/README.md).
