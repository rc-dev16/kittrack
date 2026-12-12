# 08 - Test Plan

- **Title:** KitTrack Automated Test Plan
- **Version:** 1.1
- **Status:** Final
- **Last Updated:** 2026-12-13

## Test Infrastructure

- **Runner:** Jest (`--experimental-vm-modules --runInBand`) + Supertest
- **Database:** `MongoMemoryReplSet` (single-node WiredTiger replica set so ACID multi-document transactions execute identically to production)
- **Redis Tests:** Deterministic in-memory mock supporting TTL advancement, disconnection toggles, and fail-open fallback validation

## Suite Matrix (6 Suites / 25 Tests Passing)

| Suite | File | Scenarios Covered |
| --- | --- | --- |
| Auth & Roles | `server/tests/auth.test.js` (6 tests) | Register, role injection rejection (`400`), duplicate email (`409`), login parity (`401`), rotation, 20s concurrent grace window, outside-grace reuse family revocation, logout/logout-all, expired/tampered JWT, deactivated user blocked |
| Inventory | `server/tests/inventory.test.js` (4 tests) | Admin CRUD, member `403`, `$text` search & category filter, invalid quantities (`0`, `-1`, `1.5`, string, huge), delta stock edit & `409` on negative availability, retire item, direct MongoDB collection validator check |
| Loans | `server/tests/loan.test.js` (3 tests) | Borrow/return atomic counters & ledger, insufficient stock (`409`), loan limit (`409`), overdue block (`409`) & derived `overdue=true` filter, past/over-long due date (`400`), retired item unborrowable / returnable, unauthorized return (`403`), double return (`409`), admin return & mark-lost accounting |
| Concurrency | `server/tests/concurrency.test.js` (6 tests) | 1) Stock 5 / 20 parallel borrows; 2) Limit 3 / 10 parallel borrows; 3) 10x concurrent `Idempotency-Key` + `422` payload mismatch; 4) Simultaneous member + admin return; 5) Randomized concurrent mix + `reconcile()` 0 mismatches; 6) Forced mid-transaction fault -> 0 partial writes |
| Redis | `server/tests/redis.test.js` (3 tests) | Catalog cache hit/miss counters, TTL expiry, invalidation on item update, live availability accuracy after borrow without cache invalidation, disconnected fail-open + login `MemoryStore` rate-limit fallback (`429`) |
| Security | `server/tests/security.test.js` (3 tests) | NoSQL operator injection (`{ "$gt": "" }`) in body/query (`400`), strict unknown keys rejected (`400`), invalid ObjectId (`400`), oversized JSON body (`413`), privilege escalation blocked (`403`) |

## Additional Checks

- `cd server && npm run lint && npm audit --omit=dev --audit-level=high` (`0` vulnerabilities)
- `cd client && npm run lint && npm run build`

## Open Questions

None.
