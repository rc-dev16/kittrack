import request from 'supertest';
import {
  clearTestDatabase,
  setupTestEnv,
  startTestDatabase,
  stopTestDatabase,
} from './helpers/db.js';
import { createTestUser } from './helpers/auth.js';
import { createApp } from '../src/app.js';
import { createApiRouter } from '../src/routes.js';
import { Item } from '../src/modules/inventory/item.model.js';
import { StockMovement } from '../src/modules/inventory/stockMovement.model.js';
import { User } from '../src/modules/users/user.model.js';
import { Loan } from '../src/modules/loans/loan.model.js';

function futureDateDays(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

describe('Loans Module (Borrow, Return, Mark Lost, Overdue, Reconcile)', () => {
  let app;

  beforeAll(async () => {
    await startTestDatabase();
    const api = createApiRouter();
    app = createApp({ apiRouter: api.router });
  });

  afterEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  async function seedItem(adminToken, overrides = {}) {
    const res = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: overrides.name || 'ESP32 DevKit',
        category: overrides.category || 'Microcontrollers',
        totalQuantity: overrides.totalQuantity ?? 10,
        location: overrides.location || 'Shelf A',
      });
    return res.body.item;
  }

  test('borrow and return update item stock, user counter, and ledger atomically', async () => {
    const admin = await createTestUser({ role: 'admin' });
    const member = await createTestUser({ role: 'member' });
    const item = await seedItem(admin.accessToken, { totalQuantity: 10 });

    const borrowRes = await request(app)
      .post('/api/v1/loans')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .send({
        itemId: item._id,
        quantity: 3,
        dueDate: futureDateDays(5),
      });

    expect(borrowRes.status).toBe(201);
    const loanId = borrowRes.body.loan._id;
    expect(borrowRes.body.loan.status).toBe('active');
    expect(borrowRes.body.loan.itemName).toBe('ESP32 DevKit');

    const itemAfterBorrow = await Item.findById(item._id).lean();
    const userAfterBorrow = await User.findById(member.user._id).lean();
    expect(itemAfterBorrow.availableQuantity).toBe(7);
    expect(userAfterBorrow.activeLoanCount).toBe(1);

    const returnRes = await request(app)
      .post(`/api/v1/loans/${loanId}/return`)
      .set('Authorization', `Bearer ${member.accessToken}`);
    expect(returnRes.status).toBe(200);
    expect(returnRes.body.loan.status).toBe('returned');

    const itemAfterReturn = await Item.findById(item._id).lean();
    const userAfterReturn = await User.findById(member.user._id).lean();
    expect(itemAfterReturn.availableQuantity).toBe(10);
    expect(userAfterReturn.activeLoanCount).toBe(0);

    // Double return must fail with 409 and leave stock unchanged
    const doubleReturn = await request(app)
      .post(`/api/v1/loans/${loanId}/return`)
      .set('Authorization', `Bearer ${member.accessToken}`);
    expect(doubleReturn.status).toBe(409);
    expect((await Item.findById(item._id).lean()).availableQuantity).toBe(10);
  });

  test('enforces insufficient stock, active loan limit, due date window, overdue block, and retired items', async () => {
    const admin = await createTestUser({ role: 'admin' });
    const member = await createTestUser({ role: 'member' });
    const limitedItem = await seedItem(admin.accessToken, { name: 'Oscilloscope', totalQuantity: 2 });
    const spareItem = await seedItem(admin.accessToken, { name: 'Sensors', totalQuantity: 10 });

    // Insufficient stock
    const tooMany = await request(app)
      .post('/api/v1/loans')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .send({ itemId: limitedItem._id, quantity: 3, dueDate: futureDateDays(3) });
    expect(tooMany.status).toBe(409);

    // Past & over-long due dates
    expect(
      (
        await request(app)
          .post('/api/v1/loans')
          .set('Authorization', `Bearer ${member.accessToken}`)
          .send({ itemId: spareItem._id, quantity: 1, dueDate: futureDateDays(-1) })
      ).status
    ).toBe(400);

    expect(
      (
        await request(app)
          .post('/api/v1/loans')
          .set('Authorization', `Bearer ${member.accessToken}`)
          .send({ itemId: spareItem._id, quantity: 1, dueDate: futureDateDays(30) })
      ).status
    ).toBe(400);

    // Reach active loan limit (3)
    for (let i = 0; i < 3; i += 1) {
      const ok = await request(app)
        .post('/api/v1/loans')
        .set('Authorization', `Bearer ${member.accessToken}`)
        .send({ itemId: spareItem._id, quantity: 1, dueDate: futureDateDays(4) });
      expect(ok.status).toBe(201);
    }

    const overLimit = await request(app)
      .post('/api/v1/loans')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .send({ itemId: spareItem._id, quantity: 1, dueDate: futureDateDays(4) });
    expect(overLimit.status).toBe(409);

    // Overdue block with derived overdue query
    const member2 = await createTestUser({ role: 'member' });
    const l2 = await request(app)
      .post('/api/v1/loans')
      .set('Authorization', `Bearer ${member2.accessToken}`)
      .send({ itemId: spareItem._id, quantity: 1, dueDate: futureDateDays(2) });
    expect(l2.status).toBe(201);

    await Loan.updateOne(
      { _id: l2.body.loan._id },
      { $set: { dueDate: new Date(Date.now() - 60_000) } }
    );

    const overdueFilter = await request(app)
      .get('/api/v1/loans/my?overdue=true')
      .set('Authorization', `Bearer ${member2.accessToken}`);
    expect(overdueFilter.status).toBe(200);
    expect(overdueFilter.body.items).toHaveLength(1);

    const blockedByOverdue = await request(app)
      .post('/api/v1/loans')
      .set('Authorization', `Bearer ${member2.accessToken}`)
      .send({ itemId: spareItem._id, quantity: 1, dueDate: futureDateDays(2) });
    expect(blockedByOverdue.status).toBe(409);

    // Retired item cannot be borrowed, but existing loan can still be returned
    await request(app)
      .post(`/api/v1/items/${spareItem._id}/retire`)
      .set('Authorization', `Bearer ${admin.accessToken}`);

    const member3 = await createTestUser({ role: 'member' });
    const borrowRetired = await request(app)
      .post('/api/v1/loans')
      .set('Authorization', `Bearer ${member3.accessToken}`)
      .send({ itemId: spareItem._id, quantity: 1, dueDate: futureDateDays(2) });
    expect(borrowRetired.status).toBe(409);

    const returnExistingOnRetired = await request(app)
      .post(`/api/v1/loans/${l2.body.loan._id}/return`)
      .set('Authorization', `Bearer ${member2.accessToken}`);
    expect(returnExistingOnRetired.status).toBe(200);
  });

  test('blocks unauthorized return (403), supports admin return and mark-lost accounting', async () => {
    const admin = await createTestUser({ role: 'admin' });
    const owner = await createTestUser({ role: 'member' });
    const stranger = await createTestUser({ role: 'member' });
    const item = await seedItem(admin.accessToken, { totalQuantity: 6 });

    const b1 = await request(app)
      .post('/api/v1/loans')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ itemId: item._id, quantity: 2, dueDate: futureDateDays(3) });
    const b2 = await request(app)
      .post('/api/v1/loans')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ itemId: item._id, quantity: 2, dueDate: futureDateDays(3) });

    // Stranger cannot return owner's loan
    const forbiddenReturn = await request(app)
      .post(`/api/v1/loans/${b1.body.loan._id}/return`)
      .set('Authorization', `Bearer ${stranger.accessToken}`);
    expect(forbiddenReturn.status).toBe(403);
    expect((await Loan.findById(b1.body.loan._id).lean()).status).toBe('active');

    // Admin can return on behalf of member
    const adminReturn = await request(app)
      .post(`/api/v1/loans/${b1.body.loan._id}/return`)
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(adminReturn.status).toBe(200);
    expect(String(adminReturn.body.loan.returnedBy)).toBe(String(admin.user._id));

    // Mark second loan lost -> totalQuantity drops by 2, availableQuantity stays 4
    const lostRes = await request(app)
      .post(`/api/v1/loans/${b2.body.loan._id}/lost`)
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(lostRes.status).toBe(200);
    expect(lostRes.body.loan.status).toBe('lost');

    const itemAfterLost = await Item.findById(item._id).lean();
    expect(itemAfterLost.totalQuantity).toBe(4);
    expect(itemAfterLost.availableQuantity).toBe(4);

    const ownerAfterLost = await User.findById(owner.user._id).lean();
    expect(ownerAfterLost.activeLoanCount).toBe(0);

    const lostMovements = await StockMovement.find({ itemId: item._id, type: 'lost' }).lean();
    expect(lostMovements).toHaveLength(1);
    expect(lostMovements[0].delta).toBe(0);
    expect(lostMovements[0].totalDelta).toBe(-2);

    const reconcile = await request(app)
      .post('/api/v1/loans/reconcile')
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(reconcile.status).toBe(200);
    expect(reconcile.body.mismatchCount).toBe(0);
  });

  test('detects stock drift in reconcile(), blocks non-admin markLost, validates Idempotency-Key, and respects BLOCK_BORROW_IF_OVERDUE=false', async () => {
    const admin = await createTestUser({ role: 'admin' });
    const member = await createTestUser({ role: 'member' });
    const item = await seedItem(admin.accessToken, { totalQuantity: 10 });

    // Invalid Idempotency-Key (empty / > 128 chars) -> 400
    const emptyKey = await request(app)
      .post('/api/v1/loans')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .set('Idempotency-Key', '   ')
      .send({ itemId: item._id, quantity: 1, dueDate: futureDateDays(3) });
    expect(emptyKey.status).toBe(400);

    const longKey = await request(app)
      .post('/api/v1/loans')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .set('Idempotency-Key', 'x'.repeat(129))
      .send({ itemId: item._id, quantity: 1, dueDate: futureDateDays(3) });
    expect(longKey.status).toBe(400);

    const borrowRes = await request(app)
      .post('/api/v1/loans')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .send({ itemId: item._id, quantity: 1, dueDate: futureDateDays(3) });
    expect(borrowRes.status).toBe(201);

    // Non-admin cannot mark a loan lost -> 403
    const memberMarkLost = await request(app)
      .post(`/api/v1/loans/${borrowRes.body.loan._id}/lost`)
      .set('Authorization', `Bearer ${member.accessToken}`);
    expect(memberMarkLost.status).toBe(403);

    // Make loan overdue and toggle BLOCK_BORROW_IF_OVERDUE=false
    await Loan.updateOne(
      { _id: borrowRes.body.loan._id },
      { $set: { dueDate: new Date(Date.now() - 60_000) } }
    );
    setupTestEnv({ BLOCK_BORROW_IF_OVERDUE: 'false' });
    const allowedWhenDisabled = await request(app)
      .post('/api/v1/loans')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .send({ itemId: item._id, quantity: 1, dueDate: futureDateDays(3) });
    expect(allowedWhenDisabled.status).toBe(201);
    setupTestEnv({ BLOCK_BORROW_IF_OVERDUE: 'true' });

    // Simulate silent drift directly in DB and verify reconcile() flags mismatch
    await Item.updateOne({ _id: item._id }, { $set: { availableQuantity: 2 } });
    const driftReport = await request(app)
      .post('/api/v1/loans/reconcile')
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(driftReport.status).toBe(200);
    expect(driftReport.body.mismatchCount).toBe(1);
    expect(driftReport.body.mismatches[0]).toMatchObject({
      itemId: String(item._id),
      storedAvailable: 2,
      expectedAvailableFromLoans: 8,
      ledgerAvailableSum: 8,
    });
  });
});
