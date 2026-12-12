import request from 'supertest';
import {
  clearTestDatabase,
  startTestDatabase,
  stopTestDatabase,
} from './helpers/db.js';
import { createTestUser } from './helpers/auth.js';
import { createApp } from '../src/app.js';
import { createApiRouter } from '../src/routes.js';

describe('Security & Input Validation Controls', () => {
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

  test('rejects NoSQL operator injection in body and query', async () => {
    const member = await createTestUser({ role: 'member' });

    const loginInject = await request(app).post('/api/v1/auth/login').send({
      email: { $gt: '' },
      password: 'Password123!',
    });
    expect(loginInject.status).toBe(400);

    const queryInject = await request(app)
      .get('/api/v1/items?category[$ne]=foo')
      .set('Authorization', `Bearer ${member.accessToken}`);
    expect(queryInject.status).toBe(400);
  });

  test('rejects unknown fields via strict Zod schemas and invalid ObjectIds with 400', async () => {
    const admin = await createTestUser({ role: 'admin' });

    const unknownField = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'Sensor Kit',
        category: 'Sensors',
        totalQuantity: 5,
        location: 'Shelf 1',
        extraMaliciousField: 'hack',
      });
    expect(unknownField.status).toBe(400);

    const badId = await request(app)
      .get('/api/v1/items/not-a-valid-object-id')
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(badId.status).toBe(400);
  });

  test('rejects oversized JSON body (> 100kb) with 413 and blocks privilege escalation', async () => {
    const member = await createTestUser({ role: 'member' });
    const hugePayload = { name: 'A'.repeat(120 * 1024), email: 'x@y.com', password: 'Password123!' };

    const oversized = await request(app).post('/api/v1/auth/register').send(hugePayload);
    expect(oversized.status).toBe(413);

    const escalateSelf = await request(app)
      .patch(`/api/v1/users/${member.user._id}/role`)
      .set('Authorization', `Bearer ${member.accessToken}`)
      .send({ role: 'admin' });
    expect(escalateSelf.status).toBe(403);
  });

  test('rejects dotted keys and deeply nested payloads (> 20 levels) with 400', async () => {
    const dotted = await request(app)
      .post('/api/v1/auth/login')
      .send({ 'user.email': 'a@b.com', password: 'Password123!' });
    expect(dotted.status).toBe(400);

    let nested = { leaf: 'value' };
    for (let i = 0; i < 30; i += 1) {
      nested = { child: nested };
    }
    const deepRes = await request(app).post('/api/v1/auth/login').send(nested);
    expect(deepRes.status).toBe(400);
  });
});
