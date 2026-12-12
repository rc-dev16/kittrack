# 02 - Architecture

- **Title:** KitTrack System Architecture
- **Version:** 1.1
- **Status:** Final
- **Last Updated:** 2026-12-13

## Architectural Style

KitTrack is a **modular monolith** served under a single origin (`https://kittrack-hub.duckdns.org` in production, `http://localhost:8080` locally), backed by a **MongoDB replica set** (authoritative source of truth) and **Redis** (disposable, fail-open cache, rate-limit store, and access-token denylist).

## Runtime Topologies

### Production VPS (1-Core Shared Host behind Caddy)

```mermaid
flowchart LR
    Browser["Browser (React SPA, in-memory JWT)"] -->|"HTTPS / Single Origin"| Caddy["mentor-connect-caddy-1 (TLS, webproxy)"]
    Caddy -->|"webproxy"| Nginx["kittrack-nginx (static dist + /api proxy)"]
    Nginx -->|"kittrack_internal"| API["kittrack-api (Express, 256m cap)"]
    API --> Redis["kittrack-redis (64mb LRU - Fail Open)"]
    API --> Mongo["kittrack-mongo (rs0, WiredTiger 0.25GB)"]
```

### Local Multi-Instance Compose (`docker-compose.yml`)

```mermaid
flowchart LR
    Browser["Browser (React SPA, in-memory JWT)"] -->|"HTTP :8080"| Nginx["nginx (static dist, least_conn /api)"]
    Nginx --> S1["Express Instance 1"]
    Nginx --> S2["Express Instance 2"]
    Nginx --> S3["Express Instance 3"]
    S1 & S2 & S3 --> Redis["Redis (Catalog Cache, Rate Limits, Denylist)"]
    S1 & S2 & S3 --> Mongo["MongoDB Replica Set rs0 (ACID Tx)"]
```

## Module Layering & Dependency Rules

Every backend module follows `routes -> validation (Zod) -> controller -> service -> repository (Mongoose)`:

| Module | Owns | Depends On |
| --- | --- | --- |
| `auth` | Sessions, JWT & refresh tokens, login, refresh, logout, password hashing | `users` (service) |
| `users` | Accounts, roles, activation status, `activeLoanCount` | none |
| `inventory` | Items, delta stock edits, retirement, catalog queries/cache, `StockMovements` writes | none |
| `loans` | Borrow, return, mark-lost, idempotency keys, ledger writes, reconciliation | `inventory`, `users` (services, shared DB session) |
| `analytics` | Dashboard aggregations & Redis summary cache | read access to `loans` and `items` |

### Rules
1. A module reads or writes another module's data **only** through that module's service.
2. Services accept an optional Mongoose `session` so `loans` can compose cross-module mutations inside one ACID transaction.
3. Controllers translate HTTP requests/responses only and contain zero business rules.
4. Repositories encapsulate Mongoose queries/updates and contain zero HTTP concepts.
5. All domain errors extend `AppError` and are mapped to RFC 9457 JSON in `middleware/error.js`.

## Open Questions

None.
