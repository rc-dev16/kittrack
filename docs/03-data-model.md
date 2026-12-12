# 03 - Data Model & Index Plan

- **Title:** KitTrack Data Model
- **Version:** 1.1
- **Status:** Final
- **Last Updated:** 2026-12-13

## Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : owns
    USERS ||--o{ LOANS : borrows
    USERS ||--o{ IDEMPOTENCY_KEYS : scopes
    ITEMS ||--o{ LOANS : lends
    ITEMS ||--o{ STOCK_MOVEMENTS : records
    LOANS ||--o{ STOCK_MOVEMENTS : triggers
```

## Collections

1. **users**: `_id`, `name`, `email` (unique, lowercase), `passwordHash`, `role` (`member | admin`), `isActive`, `activeLoanCount`, `createdAt`, `updatedAt`
2. **items**: `_id`, `name`, `category`, `description`, `totalQuantity`, `availableQuantity`, `lowStockThreshold`, `location`, `isActive`, `version`, `createdAt`, `updatedAt`
   - Collection-level validator (`$and` of `$jsonSchema` and `$expr: { $lte: ['$availableQuantity', '$totalQuantity'] }`) enforces `0 <= availableQuantity <= totalQuantity`.
3. **loans**: `_id`, `userId`, `itemId`, `itemName` (snapshot), `quantity`, `borrowedAt`, `dueDate`, `returnedAt`, `returnedBy`, `lostAt`, `status` (`active | returned | lost`)
4. **stockMovements**: `_id`, `itemId`, `type` (`borrow | return | adjust | lost`), `delta` (change to `availableQuantity`), `totalDelta` (change to `totalQuantity`), `loanId`, `actorId`, `reason`, `createdAt`
5. **sessions**: `_id`, `userId`, `refreshTokenHash` (SHA-256), `tokenFamily`, `replacedBy`, `rotatedAt`, `graceUsedAt`, `lastUsedAt`, `userAgent`, `ip`, `expiresAt`, `revokedAt`, `createdAt`
6. **idempotencyKeys**: `_id`, `userId`, `key`, `requestHash`, `responseStatus`, `responseBody`, `createdAt`

## Invariants

| ID | Invariant | Enforcement Mechanism |
| --- | --- | --- |
| I1 | `0 <= item.availableQuantity <= item.totalQuantity` | Conditional `$gte` / `$expr` updates + MongoDB collection validator |
| I2 | `user.activeLoanCount` equals user's active loans | Conditional `$inc` inside the same ACID transaction |
| I3 | A loan leaves `active` state exactly once | Guarded `findOneAndUpdate({ _id, status: 'active' })` |
| I4 | One borrow per idempotency key | Unique compound index `(userId, key)` |
| I5 | `item.availableQuantity = item.totalQuantity - sum(activeLoans.quantity)` | Snapshot-read reconciliation check |
| I6 | `sum(delta) = availableQuantity` and `sum(totalDelta) = totalQuantity` | Append-only `StockMovements` writes inside the same transaction |

## Index Plan & Verified `explain('executionStats')` Output

Verified against live MongoDB 7 (`rs0`) via `server/scripts/verify-indexes.js` (**0 `COLLSCAN`s**):

| Collection | Index | Verified Winning Plan |
| --- | --- | --- |
| `users` | `{ email: 1 }` (unique) | `LIMIT -> PROJECTION_SIMPLE -> FETCH -> IXSCAN (email_1)` |
| `items` | `{ isActive: 1, category: 1, name: 1 }` | `FETCH -> IXSCAN (isActive_1_category_1_name_1)` |
| `items` | `{ name: 'text', description: 'text' }` | `FETCH -> TEXT_MATCH (name_text_description_text)` |
| `loans` | `{ userId: 1, status: 1, dueDate: 1 }` | `FETCH -> IXSCAN (userId_1_status_1_dueDate_1)` |
| `loans` | `{ status: 1, dueDate: 1 }` | `FETCH -> IXSCAN (status_1_dueDate_1)` |
| `loans` | `{ itemId: 1, status: 1 }` | `FETCH -> IXSCAN (itemId_1_status_1)` |
| `stockMovements` | `{ itemId: 1, createdAt: -1 }` | `FETCH -> IXSCAN (itemId_1_createdAt_-1)` |
| `sessions` | `{ refreshTokenHash: 1 }` (unique) | `LIMIT -> FETCH -> IXSCAN (refreshTokenHash_1)` |
| `sessions` | `{ userId: 1 }`, `{ tokenFamily: 1 }`, TTL `{ expiresAt: 1 }` | `FETCH -> IXSCAN (userId_1)` |
| `idempotencyKeys` | `{ userId: 1, key: 1 }` (unique), TTL `{ createdAt: 1 }` (24h) | `LIMIT -> FETCH -> IXSCAN (userId_1_key_1)` |

## Open Questions

None.
