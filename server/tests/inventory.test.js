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
import { StockMovement } from '../src/modules/inventory/stockMovement.model.js';

describe('Inventory Module & Collection Validator', () => {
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

  test('admin can create, update, search, filter, and inspect movements; member cannot mutate', async () => {
    const admin = await createTestUser({ role: 'admin' });
    const member = await createTestUser({ role: 'member' });

    const forbidden = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .send({
        name: 'ESP32 DevKit',
        category: 'Microcontrollers',
        totalQuantity: 10,
        location: 'Shelf A',
      });
    expect(forbidden.status).toBe(403);

    const created = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'ESP32 DevKit v1',
        category: 'Microcontrollers',
        description: 'WiFi and Bluetooth microcontroller board',
        totalQuantity: 10,
        lowStockThreshold: 3,
        location: 'Shelf B, Drawer 3',
      });
    expect(created.status).toBe(201);
    expect(created.body.item.availableQuantity).toBe(10);

    await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'LoRa SX1278 Module',
        category: 'Radios',
        description: 'Long range RF transceiver',
        totalQuantity: 4,
        location: 'Shelf C',
      });

    // Search & category filter
    const searchRes = await request(app)
      .get('/api/v1/items?search=ESP32')
      .set('Authorization', `Bearer ${member.accessToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.items).toHaveLength(1);
    expect(searchRes.body.items[0].name).toBe('ESP32 DevKit v1');

    const catRes = await request(app)
      .get('/api/v1/items?category=Radios')
      .set('Authorization', `Bearer ${member.accessToken}`);
    expect(catRes.status).toBe(200);
    expect(catRes.body.items).toHaveLength(1);

    // Movements audit trail
    const itemId = created.body.item._id;
    const movementsRes = await request(app)
      .get(`/api/v1/items/${itemId}/movements`)
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(movementsRes.status).toBe(200);
    expect(movementsRes.body.items).toHaveLength(1);
    expect(movementsRes.body.items[0].type).toBe('adjust');
    expect(movementsRes.body.items[0].delta).toBe(10);
    expect(movementsRes.body.items[0].totalDelta).toBe(10);
  });

  test('rejects invalid quantities (0, -1, 1.5, string, huge)', async () => {
    const admin = await createTestUser({ role: 'admin' });
    const badQuantities = [0, -1, 1.5, '5', 9999999];

    for (const badQty of badQuantities) {
      const res = await request(app)
        .post('/api/v1/items')
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({
          name: 'DHT22 Sensor',
          category: 'Sensors',
          totalQuantity: badQty,
          location: 'Shelf A',
        });
      expect(res.status).toBe(400);
    }
  });

  test('delta stock edit updates availableQuantity and rejects negative availableQuantity', async () => {
    const admin = await createTestUser({ role: 'admin' });

    const created = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'Jumper Kit',
        category: 'Accessories',
        totalQuantity: 10,
        location: 'Bin 1',
      });
    const itemId = created.body.item._id;

    // Simulate 6 units currently borrowed out
    await Item.updateOne({ _id: itemId }, { $set: { availableQuantity: 4 } });

    // Lowering totalQuantity from 10 to 5 (delta -5) would make availableQuantity -1 -> 409
    const invalidDrop = await request(app)
      .patch(`/api/v1/items/${itemId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ totalQuantity: 5, reason: 'Recount' });
    expect(invalidDrop.status).toBe(409);

    // Lowering totalQuantity from 10 to 8 (delta -2) keeps availableQuantity = 2 -> 200
    const validDrop = await request(app)
      .patch(`/api/v1/items/${itemId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ totalQuantity: 8, reason: 'Damaged 2 units' });
    expect(validDrop.status).toBe(200);
    expect(validDrop.body.item.totalQuantity).toBe(8);
    expect(validDrop.body.item.availableQuantity).toBe(2);

    const movements = await StockMovement.find({ itemId }).sort({ createdAt: 1 }).lean();
    expect(movements).toHaveLength(2);
    expect(movements[1].delta).toBe(-2);
    expect(movements[1].totalDelta).toBe(-2);
    expect(movements[1].reason).toBe('Damaged 2 units');
  });

  test('retire hides item from normal catalog and MongoDB validator blocks invalid stock invariant', async () => {
    const admin = await createTestUser({ role: 'admin' });
    const member = await createTestUser({ role: 'member' });

    const created = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'Logic Analyzer',
        category: 'Instruments',
        totalQuantity: 3,
        location: 'Bench 2',
      });
    const itemId = created.body.item._id;

    const retired = await request(app)
      .post(`/api/v1/items/${itemId}/retire`)
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(retired.status).toBe(200);
    expect(retired.body.item.isActive).toBe(false);

    const memberList = await request(app)
      .get('/api/v1/items')
      .set('Authorization', `Bearer ${member.accessToken}`);
    expect(memberList.status).toBe(200);
    expect(memberList.body.items).toHaveLength(0);

    // Direct MongoDB write violating 0 <= availableQuantity <= totalQuantity fails validator
    await expect(
      Item.collection.updateOne(
        { _id: created.body.item._id ? Item.base.Types.ObjectId.createFromHexString(itemId) : itemId },
        { $set: { availableQuantity: 99 } }
      )
    ).rejects.toThrow();
  });
});
