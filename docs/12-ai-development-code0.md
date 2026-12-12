# 12 - AI Development Experience (Code0)

- **Title:** AI-Assisted Development Log (Code0 VS Code Extension)
- **Version:** 1.0
- **Status:** Final
- **Last Updated:** 2026-12-13

## Overview

During the development of KitTrack, I used the **Code0** VS Code extension (`frigga.code0`) as an interactive coding and review partner. Architecture decisions, domain invariants, test design, and live verification were owned and validated directly, while Code0 accelerated scaffolding, edge-case analysis, debugging, and documentation.

---

## Development Activities with Code0

### 1. Transactional Borrow Flow, Idempotency Replay, and Snapshot Reconciliation
- **How Code0 helped:** Code0 assisted in drafting the multi-step borrow transaction in `server/src/modules/loans/loan.service.js`, including the conditional stock decrement (`availableQuantity >= quantity`), per-user active loan limit update, `Idempotency-Key` duplicate-key handling, and snapshot-read `reconcile()` logic.
- **What I independently verified:** When running the randomized concurrency test in `server/tests/concurrency.test.js` against `MongoMemoryReplSet`, `reconcile()` initially returned `500` because `Item.find`, `StockMovement.aggregate`, and `Loan.aggregate` were executed concurrently via `Promise.all` on a single MongoDB `ClientSession`, which MongoDB forbids inside a transaction. I also ran 20 parallel borrow requests against a stock of 5, 10x concurrent duplicate `Idempotency-Key` submissions, and a forced mid-transaction fault injection after stock decrement.
- **Final outcome:** Refactored the reconciliation queries inside the transaction to run sequentially, and confirmed all 6 signature concurrency tests in `server/tests/concurrency.test.js` pass repeatedly with zero stock drift and zero partial writes.

### 2. Rotating Refresh Tokens, 20-Second Grace Window, and Single-Flight Client Refresh
- **How Code0 helped:** Code0 helped structure the custom auth module (`server/src/modules/auth/auth.service.js`), SHA-256 refresh token hashing, `tokenFamily` tracking, and the Axios `401` response interceptor in `client/src/services/api.js` that queues parallel requests while a single `/auth/refresh` call is in flight.
- **What I independently verified:** I reviewed the race condition where two browser tabs refresh at the same time and tested concurrent `Promise.all` refresh calls in `server/tests/auth.test.js`. Because refresh tokens are stored only as hashes, I verified that a duplicate request arriving within 20 seconds atomically claims `graceUsedAt` once to receive a new access token without overwriting `Set-Cookie`, while any third call or replay outside 20 seconds revokes the entire `tokenFamily`.
- **Final outcome:** All 6 tests in `server/tests/auth.test.js` pass, covering registration role-injection blocking, constant-time login error parity, concurrent grace-window refresh, reuse family revocation, `logout-all`, and deactivated-user blocking.

### 3. Fail-Open Redis Catalog Caching and Rate-Limiter Resilience
- **How Code0 helped:** Code0 assisted in scaffolding the cache-aside catalog lookup in `server/src/config/redis.js` (caching static catalog fields with single-flight coalescing and merging live availability counts from MongoDB) along with the Redis-backed rate limiters in `server/src/middleware/rateLimit.js`.
- **What I independently verified:** Testing disconnected-Redis scenarios revealed that `rate-limit-redis` fires unawaited `SCRIPT LOAD` commands inside its `RedisStore` constructor, causing unhandled rejections when Redis is offline at startup. I built `server/tests/redis.test.js` to verify cache hits, misses, TTL expiry, invalidation on item edits, live stock accuracy after borrows without cache invalidation, and disconnected fail-open fallback.
- **Final outcome:** Implemented a lazy `ResilientStore` wrapper that instantiates `RedisStore` only when Redis is `ready` and falls back to an in-memory `MemoryStore` for login throttling when offline, with all 3 tests in `server/tests/redis.test.js` passing.

### 4. MongoDB Collection Validator, Index Verification, and Container Hardening
- **How Code0 helped:** Code0 helped write the collection-level `$jsonSchema` plus `$expr` validator in `server/src/config/db.js`, index definitions across all 6 Mongoose models, `server/scripts/verify-indexes.js`, and the Docker Compose manifests (`docker-compose.yml` and `docker-compose.vps.yml`).
- **What I independently verified:** During initial test runs, `createCollection('items')` raced with Mongoose index initialization and threw `NamespaceExists` errors, so I reordered `ensureDatabaseSetup()` to run `syncIndexes()` first and then apply `collMod`. I executed `npm run verify:indexes` against the live Docker MongoDB 7 replica set (`rs0`) to inspect `.explain('executionStats')` across all 10 core queries, and ran `npm audit --omit=dev --audit-level=high`, upgrading `bcrypt`, `mongoose`, and `zod` to resolve high and critical advisories.
- **Final outcome:** Confirmed `IXSCAN` and `TEXT_MATCH` plans across all 10 queries with zero `COLLSCAN`s, zero high/critical production vulnerabilities in `npm audit`, clean ESLint and Vite builds, and a verified 6-container local stack.

---

## Takeaways

Using Code0 effectively required treating generated code as a first draft rather than finished behavior. Every concurrency guarantee, auth boundary, Redis failure fallback, and deployment configuration was tested directly with automated Jest suites, MongoDB explain plans, and live container checks.
