import request from 'supertest';
import jwt from 'jsonwebtoken';
import {
  clearTestDatabase,
  startTestDatabase,
  stopTestDatabase,
} from './helpers/db.js';
import { createTestUser } from './helpers/auth.js';
import { createApp } from '../src/app.js';
import { createApiRouter } from '../src/routes.js';
import { Session } from '../src/modules/auth/session.model.js';
import { getEnv } from '../src/config/env.js';

describe('Auth & Authorization Module', () => {
  let app;
  const denylistedUsers = new Set();

  beforeAll(async () => {
    await startTestDatabase();
    const api = createApiRouter({
      denylistUser: async (userId) => denylistedUsers.add(String(userId)),
      isUserDenylisted: async (userId) => denylistedUsers.has(String(userId)),
    });
    app = createApp({ apiRouter: api.router });
  });

  afterEach(async () => {
    denylistedUsers.clear();
    await clearTestDatabase();
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  test('registers a member, rejects role injection, and prevents duplicate emails', async () => {
    const roleInjected = await request(app).post('/api/v1/auth/register').send({
      name: 'Mallory',
      email: 'mallory@kittrack.local',
      password: 'Password123!',
      role: 'admin',
    });
    expect(roleInjected.status).toBe(400);

    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Alice',
      email: 'Alice@KitTrack.local',
      password: 'Password123!',
    });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('member');
    expect(res.body.user.email).toBe('alice@kittrack.local');
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.accessToken).toBeTruthy();
    expect(res.headers['set-cookie']).toBeDefined();

    const dup = await request(app).post('/api/v1/auth/register').send({
      name: 'Alice Two',
      email: 'alice@kittrack.local',
      password: 'Password123!',
    });
    expect(dup.status).toBe(409);
  });

  test('login succeeds and fails with identical error payload for unknown email vs wrong password', async () => {
    await createTestUser({
      email: 'bob@kittrack.local',
      password: 'CorrectPassword1!',
    });

    const wrongPass = await request(app).post('/api/v1/auth/login').send({
      email: 'bob@kittrack.local',
      password: 'WrongPassword1!',
    });
    const unknownEmail = await request(app).post('/api/v1/auth/login').send({
      email: 'nobody@kittrack.local',
      password: 'WrongPassword1!',
    });

    expect(wrongPass.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPass.body.detail).toBe(unknownEmail.body.detail);

    const ok = await request(app).post('/api/v1/auth/login').send({
      email: 'bob@kittrack.local',
      password: 'CorrectPassword1!',
    });
    expect(ok.status).toBe(200);
    expect(ok.body.accessToken).toBeTruthy();
  });

  test('refresh rotates token, allows one concurrent grace call within 20s, and revokes family on reuse', async () => {
    await createTestUser({
      email: 'grace@kittrack.local',
      password: 'Password123!',
    });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'grace@kittrack.local',
      password: 'Password123!',
    });
    const cookie1 = loginRes.headers['set-cookie'][0];

    // Two concurrent requests using cookie1
    const [r1, r2] = await Promise.all([
      request(app).post('/api/v1/auth/refresh').set('Cookie', cookie1),
      request(app).post('/api/v1/auth/refresh').set('Cookie', cookie1),
    ]);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r1.body.accessToken).toBeTruthy();
    expect(r2.body.accessToken).toBeTruthy();

    const setCookies = [r1.headers['set-cookie'], r2.headers['set-cookie']].filter(Boolean);
    expect(setCookies.length).toBe(1);
    const cookie2 = setCookies[0][0];

    // Third attempt with cookie1 (grace already consumed) triggers family revocation
    const reuse = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie1);
    expect(reuse.status).toBe(401);

    // Successor cookie2 is also revoked because the entire family was revoked
    const afterRevoke = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie2);
    expect(afterRevoke.status).toBe(401);
  });

  test('reuse outside 20s grace window revokes the entire family', async () => {
    await createTestUser({
      email: 'stale@kittrack.local',
      password: 'Password123!',
    });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'stale@kittrack.local',
      password: 'Password123!',
    });
    const cookie1 = loginRes.headers['set-cookie'][0];

    const rotated = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie1);
    expect(rotated.status).toBe(200);
    const cookie2 = rotated.headers['set-cookie'][0];

    // Backdate rotatedAt by 25 seconds to simulate outside grace window
    await Session.updateMany(
      { rotatedAt: { $ne: null } },
      { $set: { rotatedAt: new Date(Date.now() - 25_000) } }
    );

    const lateReplay = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie1);
    expect(lateReplay.status).toBe(401);

    const successorCheck = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie2);
    expect(successorCheck.status).toBe(401);
  });

  test('logout and logout-all revoke sessions, and expired/tampered JWTs are rejected', async () => {
    const { user } = await createTestUser({
      email: 'logout@kittrack.local',
      password: 'Password123!',
    });

    const agent1 = request.agent(app);
    const l1 = await agent1.post('/api/v1/auth/login').send({
      email: 'logout@kittrack.local',
      password: 'Password123!',
    });
    const agent2 = request.agent(app);
    await agent2.post('/api/v1/auth/login').send({
      email: 'logout@kittrack.local',
      password: 'Password123!',
    });

    // Logout single session
    const lo1 = await agent1.post('/api/v1/auth/logout');
    expect(lo1.status).toBe(200);
    const ref1 = await agent1.post('/api/v1/auth/refresh');
    expect(ref1.status).toBe(401);

    // Session 2 still valid until logout-all
    const ref2 = await agent2.post('/api/v1/auth/refresh');
    expect(ref2.status).toBe(200);

    const loAll = await agent2
      .post('/api/v1/auth/logout-all')
      .set('Authorization', `Bearer ${ref2.body.accessToken}`);
    expect(loAll.status).toBe(200);

    const ref2After = await agent2.post('/api/v1/auth/refresh');
    expect(ref2After.status).toBe(401);

    // Tampered & expired tokens
    const env = getEnv();
    const expired = jwt.sign({ sub: String(user._id), role: 'member' }, env.JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      expiresIn: -30,
    });
    const tampered = `${l1.body.accessToken.slice(0, -4)}xxxx`;

    expect((await request(app).get('/api/v1/users/me').set('Authorization', `Bearer ${expired}`)).status).toBe(401);
    expect((await request(app).get('/api/v1/users/me').set('Authorization', `Bearer ${tampered}`)).status).toBe(401);
  });

  test('role authorization blocks members from admin routes and deactivating user blocks access', async () => {
    const admin = await createTestUser({
      email: 'admin@kittrack.local',
      role: 'admin',
    });
    const member = await createTestUser({
      email: 'member@kittrack.local',
      role: 'member',
    });

    const memberListAttempt = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${member.accessToken}`);
    expect(memberListAttempt.status).toBe(403);

    const adminList = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.items.length).toBe(2);

    const deactivate = await request(app)
      .patch(`/api/v1/users/${member.user._id}/status`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ isActive: false });
    expect(deactivate.status).toBe(200);
    expect(deactivate.body.user.isActive).toBe(false);

    const blockedMe = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${member.accessToken}`);
    expect(blockedMe.status).toBe(401);
    expect(denylistedUsers.has(String(member.user._id))).toBe(true);
  });

  test('enforces Origin header on cookie endpoints and rejects missing refresh cookie', async () => {
    await createTestUser({
      email: 'origin@kittrack.local',
      password: 'Password123!',
    });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'origin@kittrack.local',
      password: 'Password123!',
    });
    const cookie = loginRes.headers['set-cookie'][0];

    const badOriginRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'https://evil.example.com')
      .set('Cookie', cookie);
    expect(badOriginRefresh.status).toBe(403);

    const badOriginLogout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', 'https://evil.example.com')
      .set('Cookie', cookie);
    expect(badOriginLogout.status).toBe(403);

    const missingCookie = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:5173');
    expect(missingCookie.status).toBe(401);

    const validOriginRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', cookie);
    expect(validOriginRefresh.status).toBe(200);
  });
});
