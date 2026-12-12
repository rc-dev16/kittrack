import request from 'supertest';
import { User } from '../../src/modules/users/user.model.js';
import { passwordService } from '../../src/modules/auth/password.service.js';
import { tokenService } from '../../src/modules/auth/token.service.js';

export async function createTestUser({
  name = 'Test Member',
  email,
  password = 'Password123!',
  role = 'member',
  isActive = true,
  activeLoanCount = 0,
} = {}) {
  const uniqueEmail = email || `user-${Date.now()}-${Math.random().toString(36).slice(2)}@test.local`;
  const passwordHash = await passwordService.hash(password);
  const doc = await User.create({
    name,
    email: uniqueEmail.toLowerCase(),
    passwordHash,
    role,
    isActive,
    activeLoanCount,
  });
  const user = doc.toJSON();
  const accessToken = tokenService.signAccessToken({ userId: user._id, role: user.role });
  return { user, password, accessToken };
}

export async function registerAndLogin(app, { name, email, password = 'Password123!' } = {}) {
  const uniqueEmail = email || `member-${Date.now()}-${Math.random().toString(36).slice(2)}@test.local`;
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/register').send({
    name: name || 'Member User',
    email: uniqueEmail,
    password,
  });
  return {
    agent,
    res,
    user: res.body.user,
    accessToken: res.body.accessToken,
  };
}
