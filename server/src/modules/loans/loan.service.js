import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { getEnv } from '../../config/env.js';
import {
  AppError,
  ConflictError,
  ForbiddenError,
  IdempotencyMismatchError,
  NotFoundError,
  ServiceUnavailableError,
  ValidationError,
} from '../../utils/errors.js';
import { parseDueDate } from '../../utils/date.js';
import { loanRepository } from './loan.repository.js';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientMongoError(err) {
  if (!err) return false;
  if (typeof err.hasErrorLabel === 'function' && err.hasErrorLabel('TransientTransactionError')) {
    return true;
  }
  if (Array.isArray(err.errorLabels) && err.errorLabels.includes('TransientTransactionError')) {
    return true;
  }
  return err.code === 112 || err.codeName === 'WriteConflict';
}

function isDuplicateKeyError(err) {
  return err?.code === 11000;
}

function computeRequestHash({ itemId, quantity, dueDate }) {
  const canonical = JSON.stringify({
    itemId: String(itemId),
    quantity: Number(quantity),
    dueDate: String(dueDate).trim(),
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function createLoanService({
  inventoryService,
  userService,
  testFaultHook = async () => {},
} = {}) {
  async function runInTransaction(
    workFn,
    { maxRetries = 25, retryOnConflict = true, maxCommitTimeMS = 3000 } = {}
  ) {
    const session = await mongoose.startSession();
    try {
      let attempt = 0;
      while (true) {
        session.startTransaction({
          readConcern: { level: 'snapshot' },
          writeConcern: { w: 'majority' },
          maxCommitTimeMS,
        });

        try {
          const result = await workFn(session);

          // Commit with bounded retry for UnknownTransactionCommitResult
          let commitAttempts = 0;
          while (true) {
            try {
              await session.commitTransaction();
              break;
            } catch (commitErr) {
              const unknownCommit =
                typeof commitErr?.hasErrorLabel === 'function' &&
                commitErr.hasErrorLabel('UnknownTransactionCommitResult');
              if (unknownCommit && commitAttempts < 3) {
                commitAttempts += 1;
                continue;
              }
              throw commitErr;
            }
          }

          return result;
        } catch (err) {
          if (session.inTransaction()) {
            await session.abortTransaction().catch(() => {});
          }

          if (err instanceof AppError || isDuplicateKeyError(err)) {
            throw err;
          }

          if (retryOnConflict && isTransientMongoError(err)) {
            attempt += 1;
            if (attempt > maxRetries) {
              throw new ServiceUnavailableError(
                'High write contention prevented completing transaction; please retry',
                1
              );
            }
            const baseDelay = Math.min(120, 12 * Math.pow(1.25, attempt));
            const jitter = Math.floor(Math.random() * 35);
            await sleep(baseDelay + jitter);
            continue;
          }

          throw err;
        }
      }
    } finally {
      await session.endSession();
    }
  }

  async function resolveDuplicateIdempotency(userId, idempotencyKey, requestHash) {
    const backoffDelaysMs = [25, 40, 60, 80, 100, 120, 150, 180, 200, 250, 300];
    for (let i = 0; i <= backoffDelaysMs.length; i += 1) {
      const existing = await loanRepository.findIdempotencyKey(userId, idempotencyKey);
      if (existing) {
        if (existing.requestHash !== requestHash) {
          throw new IdempotencyMismatchError();
        }
        if (existing.responseStatus && existing.responseBody) {
          return {
            status: existing.responseStatus,
            body: existing.responseBody,
            replayed: true,
          };
        }
      }
      if (i < backoffDelaysMs.length) {
        await sleep(backoffDelaysMs[i]);
      }
    }
    throw new ServiceUnavailableError('Concurrent idempotent request still in progress', 1);
  }

  return {
    async borrow({ userId, itemId, quantity, dueDate: dueDateInput, idempotencyKey = null }) {
      const env = getEnv();
      const now = new Date();

      // Pre-checks before opening a transaction
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > env.MAX_QTY_PER_LOAN) {
        throw new ValidationError(
          `Quantity must be an integer between 1 and ${env.MAX_QTY_PER_LOAN}`
        );
      }

      const parsedDueDate = parseDueDate(dueDateInput, env.LAB_TIMEZONE);
      const maxDueDate = new Date(now.getTime() + env.MAX_LOAN_DAYS * 24 * 60 * 60 * 1000);

      if (parsedDueDate <= now) {
        throw new ValidationError('dueDate must be in the future');
      }
      if (parsedDueDate > maxDueDate) {
        throw new ValidationError(`dueDate cannot be more than ${env.MAX_LOAN_DAYS} days from now`);
      }

      const requestHash = idempotencyKey
        ? computeRequestHash({ itemId, quantity, dueDate: dueDateInput })
        : null;

      // Fast-path replay check before opening a transaction
      if (idempotencyKey) {
        const existing = await loanRepository.findIdempotencyKey(userId, idempotencyKey);
        if (existing) {
          if (existing.requestHash !== requestHash) {
            throw new IdempotencyMismatchError();
          }
          if (existing.responseStatus && existing.responseBody) {
            return {
              status: existing.responseStatus,
              body: existing.responseBody,
              replayed: true,
            };
          }
        }
      }

      try {
        return await runInTransaction(async (session) => {
          let idempRecord = null;
          if (idempotencyKey) {
            idempRecord = await loanRepository.createIdempotencyKey(
              {
                userId,
                key: idempotencyKey,
                requestHash,
              },
              session
            );
          }

          // Conditional atomic stock decrement
          const updatedItem = await inventoryService.reserveStockForBorrow(
            itemId,
            quantity,
            session
          );
          if (!updatedItem) {
            throw new ConflictError('Item is inactive, missing, or has insufficient stock');
          }

          // Optional overdue block
          if (env.BLOCK_BORROW_IF_OVERDUE) {
            const hasOverdue = await loanRepository.hasOverdueLoan(userId, now, session);
            if (hasOverdue) {
              throw new ConflictError('Cannot borrow while you have overdue active loans');
            }
          }

          // Conditional atomic user loan slot increment
          const slotReserved = await userService.reserveLoanSlot(
            userId,
            env.MAX_ACTIVE_LOANS_PER_USER,
            session
          );
          if (!slotReserved) {
            throw new ConflictError(
              `Active loan limit (${env.MAX_ACTIVE_LOANS_PER_USER}) reached or account inactive`
            );
          }

          // Optional test hook for simulating crash mid-transaction
          await testFaultHook({ stage: 'after-stock-and-user-update', session });

          const loan = await loanRepository.createLoan(
            {
              userId,
              itemId: updatedItem._id,
              itemName: updatedItem.name,
              quantity,
              borrowedAt: now,
              dueDate: parsedDueDate,
              status: 'active',
            },
            session
          );

          await inventoryService.appendMovement(
            {
              itemId: updatedItem._id,
              type: 'borrow',
              delta: -quantity,
              totalDelta: 0,
              loanId: loan._id,
              actorId: userId,
              reason: 'Equipment borrowed',
            },
            session
          );

          const body = { loan };
          if (idempRecord) {
            await loanRepository.updateIdempotencyResponse(
              idempRecord._id,
              { responseStatus: 201, responseBody: body },
              session
            );
          }

          return { status: 201, body, replayed: false };
        });
      } catch (err) {
        if (idempotencyKey && isDuplicateKeyError(err)) {
          return resolveDuplicateIdempotency(userId, idempotencyKey, requestHash);
        }
        throw err;
      }
    },

    async returnLoan(loanId, actor) {
      const now = new Date();
      return runInTransaction(async (session) => {
        const loan = await loanRepository.transitionToReturned(
          loanId,
          { now, actorId: actor.id },
          session
        );

        if (!loan) {
          const existing = await loanRepository.findById(loanId, session);
          if (!existing) {
            throw new NotFoundError('Loan not found');
          }
          throw new ConflictError('Loan has already been returned or marked lost');
        }

        if (actor.role !== 'admin' && String(loan.userId) !== String(actor.id)) {
          throw new ForbiddenError('You can only return your own loans');
        }

        await inventoryService.restoreStockForReturn(loan.itemId, loan.quantity, session);
        await userService.releaseLoanSlot(loan.userId, session);
        await inventoryService.appendMovement(
          {
            itemId: loan.itemId,
            type: 'return',
            delta: loan.quantity,
            totalDelta: 0,
            loanId: loan._id,
            actorId: actor.id,
            reason: actor.role === 'admin' ? 'Returned by admin' : 'Returned by borrower',
          },
          session
        );

        return loan;
      });
    },

    async markLost(loanId, actor) {
      const now = new Date();
      return runInTransaction(async (session) => {
        const loan = await loanRepository.transitionToLost(loanId, { now }, session);

        if (!loan) {
          const existing = await loanRepository.findById(loanId, session);
          if (!existing) {
            throw new NotFoundError('Loan not found');
          }
          throw new ConflictError('Loan has already been closed');
        }

        const updatedItem = await inventoryService.deductTotalForLost(
          loan.itemId,
          loan.quantity,
          session
        );
        if (!updatedItem) {
          throw new ConflictError('Unable to deduct item totalQuantity for lost loan');
        }

        await userService.releaseLoanSlot(loan.userId, session);
        await inventoryService.appendMovement(
          {
            itemId: loan.itemId,
            type: 'lost',
            delta: 0,
            totalDelta: -loan.quantity,
            loanId: loan._id,
            actorId: actor.id,
            reason: 'Loan marked lost by admin',
          },
          session
        );

        return loan;
      });
    },

    async listMyLoans(userId, query) {
      return loanRepository.listLoans({
        userId,
        status: query.status,
        overdue: query.overdue,
        cursor: query.cursor,
        limit: query.limit,
      });
    },

    async listAllLoans(query) {
      return loanRepository.listLoans(query);
    },

    async reconcile() {
      const snapshotAt = new Date().toISOString();
      return runInTransaction(
        async (session) => {
          // Execute sequentially because a single MongoDB ClientSession forbids parallel operations
          const { items, movementSums } = await inventoryService.getReconciliationInputs(session);
          const activeLoanSums = await loanRepository.getActiveLoanQuantitiesByItem(session);

          const activeMap = new Map(
            activeLoanSums.map((entry) => [String(entry._id), entry.activeQuantity])
          );
          const movementMap = new Map(
            movementSums.map((entry) => [
              String(entry._id),
              { availableSum: entry.availableSum, totalSum: entry.totalSum },
            ])
          );

          const mismatches = [];
          for (const item of items) {
            const id = String(item._id);
            const activeQty = activeMap.get(id) || 0;
            const ledger = movementMap.get(id) || { availableSum: 0, totalSum: 0 };
            const expectedAvailableFromLoans = item.totalQuantity - activeQty;

            const availableMatchesLoans = item.availableQuantity === expectedAvailableFromLoans;
            const availableMatchesLedger = item.availableQuantity === ledger.availableSum;
            const totalMatchesLedger = item.totalQuantity === ledger.totalSum;

            if (!availableMatchesLoans || !availableMatchesLedger || !totalMatchesLedger) {
              mismatches.push({
                itemId: id,
                itemName: item.name,
                storedTotal: item.totalQuantity,
                storedAvailable: item.availableQuantity,
                activeLoanQuantity: activeQty,
                expectedAvailableFromLoans,
                ledgerAvailableSum: ledger.availableSum,
                ledgerTotalSum: ledger.totalSum,
              });
            }
          }

          return {
            snapshotAt,
            totalItemsChecked: items.length,
            mismatchCount: mismatches.length,
            mismatches,
          };
        },
        { retryOnConflict: false, maxCommitTimeMS: 10000 }
      );
    },
  };
}
