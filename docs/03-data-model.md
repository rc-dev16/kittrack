# 03 - Data Model & Index Plan

- **Title:** KitTrack Data Model
- **Version:** 1.0
- **Status:** Reviewed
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

## Index Plan

| Collection | Index | Purpose |
| --- | --- | --- |
| `users` | `{ email: 1 }` (unique) | Login & duplicate registration prevention |
| `items` | `{ isActive: 1, category: 1, name: 1 }` | Catalog browsing & category filter |
| `items` | `{ name: 'text', description: 'text' }` | Text search |
| `loans` | `{ userId: 1, status: 1, dueDate: 1 }` | My loans & borrower overdue check |
| `loans` | `{ status: 1, dueDate: 1 }` | Admin overdue list |
| `loans` | `{ itemId: 1, status: 1 }` | Per-item activity & active-loan check |
| `stockMovements` | `{ itemId: 1, createdAt: -1 }` | Item audit trail & reconciliation |
| `sessions` | `{ refreshTokenHash: 1 }` (unique), `{ userId: 1 }`, `{ tokenFamily: 1 }` | Refresh lookup, logout-all, family revocation |
| `sessions` | `{ expiresAt: 1 }` (TTL `0`) | Automatic expired session cleanup |
| `idempotencyKeys` | `{ userId: 1, key: 1 }` (unique), `{ createdAt: 1 }` (TTL `86400s`) | Duplicate borrow prevention & 24h cleanup |

## Open Questions

None.
