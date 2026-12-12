# 02 - Architecture

- **Title:** KitTrack System Architecture
- **Version:** 1.0
- **Status:** Reviewed
- **Last Updated:** 2026-12-13

## Architectural Style

KitTrack is a **modular monolith** deployed as stateless Node.js/Express instances behind an `nginx` reverse proxy on a single origin, backed by a **MongoDB replica set** (authoritative source of truth) and **Redis** (disposable, fail-open cache, rate-limit store, and access-token denylist).

## Runtime Topology

```mermaid
flowchart LR
    Browser["Browser (React SPA, in-memory JWT)"] -->|"HTTPS / Single Origin"| Nginx["nginx (TLS, static dist, /api proxy)"]
    Nginx --> S1["Express Instance 1 (Stateless)"]
    Nginx --> S2["Express Instance 2 (Stateless)"]
    Nginx --> S3["Express Instance 3 (Stateless)"]
    S1 --> Redis["Redis (Catalog Cache, Rate Limits, Denylist - Fail Open)"]
    S2 --> Redis
    S3 --> Redis
    S1 --> Mongo["MongoDB Replica Set rs0 (Source of Truth, ACID Tx)"]
    S2 --> Mongo
    S3 --> Mongo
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
