# 06 - Concurrency & Consistency Design

- **Title:** KitTrack Concurrency & Consistency Model
- **Version:** 1.0
- **Status:** Reviewed
- **Last Updated:** 2026-12-13

## Core Principle

Correctness lives where the data lives: **conditional atomic writes inside MongoDB ACID transactions** (`readConcern: 'snapshot'`, `writeConcern: 'majority'`, `maxCommitTimeMS: 3000`). Distributed Redis locks are intentionally not used.

## Borrow Flow (Inside `session.withTransaction`)

1. Pre-check `quantity` (`1..MAX_QTY_PER_LOAN`) and `dueDate` (`now < dueDate <= now + MAX_LOAN_DAYS`) before opening a transaction.
2. **Conditional Stock Decrement**:
   ```js
   Item.updateOne(
     { _id: itemId, isActive: true, availableQuantity: { $gte: qty } },
     { $inc: { availableQuantity: -qty, version: 1 } },
     { session }
   )
   ```
   `modifiedCount === 0` aborts with `409 Conflict`.
3. **Overdue Check** (when `BLOCK_BORROW_IF_OVERDUE=true`): `Loan.exists({ userId, status: 'active', dueDate: { $lt: now } }).session(session)` -> `409 Conflict`.
4. **Conditional User Counter Increment**:
   ```js
   User.updateOne(
     { _id: userId, isActive: true, activeLoanCount: { $lt: MAX_ACTIVE_LOANS_PER_USER } },
     { $inc: { activeLoanCount: 1 } },
     { session }
   )
   ```
   `modifiedCount === 0` aborts with `409 Conflict`.
5. Insert `Loan` (with `itemName` snapshot) and `StockMovement` (`type: 'borrow', delta: -qty, totalDelta: 0`).
6. Record `IdempotencyKey` (`{ userId, key, requestHash, responseStatus: 201, responseBody }`). On duplicate key (`11000`), replay stored `201` if `requestHash` matches or throw `422` if payload differs.
7. Transient conflict exhaustion (`TransientTransactionError` / `WriteConflict`) returns `503 Service Unavailable` with `Retry-After: 1`.

## Return & Mark Lost

- **Return**: Guarded `Loan.findOneAndUpdate({ _id: loanId, status: 'active' }, { $set: { status: 'returned', returnedAt: now, returnedBy: actorId } }, { session, new: true })`. Distinguishes `404` vs `409`, enforces owner-or-admin (`403`), restores `Item.availableQuantity` (`+qty`), decrements `User.activeLoanCount` (`-1`), and appends `return` movement (`delta: +qty, totalDelta: 0`).
- **Mark Lost**: Guarded `active -> lost`, decrements `Item.totalQuantity` (`-qty`), leaves `availableQuantity` unchanged, decrements `User.activeLoanCount` (`-1`), and appends `lost` movement (`delta: 0, totalDelta: -qty`).

## Snapshot Reconciliation

`POST /api/v1/loans/reconcile` executes inside a `snapshot` read transaction and checks every item for:
- `item.availableQuantity === item.totalQuantity - sum(activeLoans.quantity)`
- `sum(stockMovements.delta) === item.availableQuantity`
- `sum(stockMovements.totalDelta) === item.totalQuantity`

## Open Questions

None.
