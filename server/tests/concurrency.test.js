import request from 'supertest';
import {
  clearTestDatabase,
  startTestDatabase,
  stopTestDatabase,
} from './helpers/db.js';
import { createTestUser } from './helpers/auth.js';
import { createApp } from '../src/app.js';
import { createApiRouter } from '../src/routes.js';
import { Item } from '../src/modules/inventory/item.model.js';
import { Loan } from '../src/modules/loans/loan.model.js';
import { StockMovement } from '../src/modules/inventory/stockMovement.model.js';
import { User } from '../src/modules/users/user.model.js';

function futureDateDays(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

describe('Concurrency & Transaction Signature Tests', () => {
  let app;
  let shouldInjectFault = false;

  beforeAll(async () => {
    await startTestDatabase();
    const api = createApiRouter({
      testFaultHook: async () => {
        if (shouldInjectFault) {
          throw new Error('Simulated mid-transaction crash');
        }
      },
    });
    app = createApp({ apiRouter: api.router });
  });

  afterEach(async () => {
    shouldInjectFault = false;
    await clearTestDatabase();
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  test('1. Stock 5, 20 simultaneous borrows from 20 users -> 5 succeed, 15 get 409, stock=0, 5 loans', async () => {
    const admin = await createTestUser({ role: 'admin' });
    const itemRes = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'Hot ESP32',
        category: 'Microcontrollers',
        totalQuantity: 5,
        location: 'Rack 1',
      });
    const itemId = itemRes.body.item._id;

    const users = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        createTestUser({ email: `concurrent-${i}@kittrack.local` })
      )
    );

    const dueDate = futureDateDays(5);
    const responses = await Promise.all(
      users.map((u) =>
        request(app)
          .post('/api/v1/loans')
          .set('Authorization', `Bearer ${u.accessToken}`)
          .send({ itemId, quantity: 1, dueDate })
      )
    );

    const createdCount = responses.filter((r) => r.status === 201).length;
    const conflictCount = responses.filter((r) => r.status === 409).length;

    expect(createdCount).toBe(5);
    expect(conflictCount).toBe(15);

    const item = await Item.findById(itemId).lean();
    const loans = await Loan.find({ itemId }).lean();
    expect(item.availableQuantity).toBe(0);
    expect(loans).toHaveLength(5);
  });

  test('2. One user sends 10 simultaneous borrows with limit 3 -> exactly 3 succeed, activeLoanCount=3', async () => {
    const admin = await createTestUser({ role: 'admin' });
    const member = await createTestUser({ role: 'member' });

    const itemRes = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'Jumper Bundle',
        category: 'Accessories',
        totalQuantity: 50,
        location: 'Bin 4',
      });
    const itemId = itemRes.body.item._id;
    const dueDate = futureDateDays(4);

    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app)
          .post('/api/v1/loans')
          .set('Authorization', `Bearer ${member.accessToken}`)
          .send({ itemId, quantity: 1, dueDate })
      )
    );

    expect(responses.filter((r) => r.status === 201)).toHaveLength(3);
    expect(responses.filter((r) => r.status === 409)).toHaveLength(7);

    const user = await User.findById(member.user._id).lean();
    const item = await Item.findById(itemId).lean();
    expect(user.activeLoanCount).toBe(3);
    expect(item.availableQuantity).toBe(47);
  });

  test('3. Same Idempotency-Key sent 10x at once -> 1 loan created, all replay same response; different payload returns 422', async () => {
    const admin = await createTestUser({ role: 'admin' });
    const member = await createTestUser({ role: 'member' });

    const itemRes = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'LoRa Node',
        category: 'Radios',
        totalQuantity: 10,
        location: 'Shelf D',
      });
    const itemId = itemRes.body.item._id;
    const dueDate = futureDateDays(4);
    const idempotencyKey = 'idem-concurrent-key-001';

    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app)
          .post('/api/v1/loans')
          .set('Authorization', `Bearer ${member.accessToken}`)
          .set('Idempotency-Key', idempotencyKey)
          .send({ itemId, quantity: 2, dueDate })
      )
    );

    expect(responses.every((r) => r.status === 201)).toBe(true);
    const loanIds = new Set(responses.map((r) => r.body.loan._id));
    expect(loanIds.size).toBe(1);

    const loans = await Loan.find({ userId: member.user._id }).lean();
    const item = await Item.findById(itemId).lean();
    expect(loans).toHaveLength(1);
    expect(item.availableQuantity).toBe(8);

    // Same key with different payload -> 422
    const mismatch = await request(app)
      .post('/api/v1/loans')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .set('Idempotency-Key', idempotencyKey)
      .send({ itemId, quantity: 3, dueDate });
    expect(mismatch.status).toBe(422);
  });

  test('4. Member and admin return same loan simultaneously -> stock restored exactly once', async () => {
    const admin = await createTestUser({ role: 'admin' });
    const member = await createTestUser({ role: 'member' });

    const itemRes = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'IMU Sensor',
        category: 'Sensors',
        totalQuantity: 5,
        location: 'Drawer 2',
      });
    const itemId = itemRes.body.item._id;

    const borrow = await request(app)
      .post('/api/v1/loans')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .send({ itemId, quantity: 2, dueDate: futureDateDays(3) });
    const loanId = borrow.body.loan._id;

    const [rMember, rAdmin] = await Promise.all([
      request(app)
        .post(`/api/v1/loans/${loanId}/return`)
        .set('Authorization', `Bearer ${member.accessToken}`),
      request(app)
        .post(`/api/v1/loans/${loanId}/return`)
        .set('Authorization', `Bearer ${admin.accessToken}`),
    ]);

    const statuses = [rMember.status, rAdmin.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const item = await Item.findById(itemId).lean();
    const user = await User.findById(member.user._id).lean();
    expect(item.availableQuantity).toBe(5);
    expect(user.activeLoanCount).toBe(0);
  });

  test('5. Randomized concurrent borrow/return/adjust/lost mix -> reconciliation reports 0 mismatches', async () => {
    const admin = await createTestUser({ role: 'admin' });
    const members = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        createTestUser({ email: `mix-${i}@kittrack.local` })
      )
    );

    const itemRes = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'Shared Kit',
        category: 'Kits',
        totalQuantity: 20,
        location: 'Bay 1',
      });
    const itemId = itemRes.body.item._id;

    // Concurrent burst of borrows
    const borrowResults = await Promise.all(
      members.flatMap((m) => [
        request(app)
          .post('/api/v1/loans')
          .set('Authorization', `Bearer ${m.accessToken}`)
          .send({ itemId, quantity: 2, dueDate: futureDateDays(5) }),
        request(app)
          .post('/api/v1/loans')
          .set('Authorization', `Bearer ${m.accessToken}`)
          .send({ itemId, quantity: 1, dueDate: futureDateDays(5) }),
      ])
    );

    const createdLoans = borrowResults
      .filter((r) => r.status === 201)
      .map((r) => r.body.loan);
    expect(createdLoans.length).toBeGreaterThan(0);

    // Concurrent mix of returns, mark-lost, stock adjustment, and new borrows
    const ops = [];
    if (createdLoans[0]) {
      ops.push(
        request(app)
          .post(`/api/v1/loans/${createdLoans[0]._id}/return`)
          .set('Authorization', `Bearer ${admin.accessToken}`)
      );
    }
    if (createdLoans[1]) {
      ops.push(
        request(app)
          .post(`/api/v1/loans/${createdLoans[1]._id}/lost`)
          .set('Authorization', `Bearer ${admin.accessToken}`)
      );
    }
    ops.push(
      request(app)
        .patch(`/api/v1/items/${itemId}`)
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({ totalQuantity: 25, reason: 'Restock batch' })
    );
    ops.push(
      request(app)
        .post('/api/v1/loans')
        .set('Authorization', `Bearer ${members[0].accessToken}`)
        .send({ itemId, quantity: 1, dueDate: futureDateDays(5) })
    );

    await Promise.all(ops);

    const reconcile = await request(app)
      .post('/api/v1/loans/reconcile')
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(reconcile.status).toBe(200);
    expect(reconcile.body.mismatchCount).toBe(0);
    expect(reconcile.body.mismatches).toEqual([]);
  });

  test('6. Forced failure mid-transaction after stock decrement leaves zero partial state', async () => {
    const admin = await createTestUser({ role: 'admin' });
    const member = await createTestUser({ role: 'member' });

    const itemRes = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'Fault Test Board',
        category: 'Boards',
        totalQuantity: 5,
        location: 'Shelf F',
      });
    const itemId = itemRes.body.item._id;

    shouldInjectFault = true;
    const failedBorrow = await request(app)
      .post('/api/v1/loans')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .send({ itemId, quantity: 2, dueDate: futureDateDays(3) });

    expect(failedBorrow.status).toBe(500);

    const item = await Item.findById(itemId).lean();
    const user = await User.findById(member.user._id).lean();
    const loans = await Loan.find({ itemId }).lean();
    const movements = await StockMovement.find({ itemId }).lean();

    expect(item.availableQuantity).toBe(5);
    expect(user.activeLoanCount).toBe(0);
    expect(loans).toHaveLength(0);
    expect(movements).toHaveLength(1); // Only initial creation adjust movement
  });

  test('7. Idempotency-Key after aborted mid-transaction fault does not orphan key and succeeds on retry', async () => {
    const admin = await createTestUser({ role: 'admin' });
    const member = await createTestUser({ role: 'member' });

    const itemRes = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'Retryable Board',
        category: 'Boards',
        totalQuantity: 5,
        location: 'Shelf R',
      });
    const itemId = itemRes.body.item._id;
    const key = 'idem-after-fault-001';
    const dueDate = futureDateDays(4);

    shouldInjectFault = true;
    const failed = await request(app)
      .post('/api/v1/loans')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .set('Idempotency-Key', key)
      .send({ itemId, quantity: 1, dueDate });
    expect(failed.status).toBe(500);

    // Marker rolled back cleanly -> retry with the exact same key succeeds
    shouldInjectFault = false;
    const retried = await request(app)
      .post('/api/v1/loans')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .set('Idempotency-Key', key)
      .send({ itemId, quantity: 1, dueDate });
    expect(retried.status).toBe(201);
    expect(retried.headers['idempotent-replayed']).toBeUndefined();
    expect((await Item.findById(itemId).lean()).availableQuantity).toBe(4);
  });
});
