import { getEnv } from '../src/config/env.js';
import { logger } from '../src/config/logger.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { User } from '../src/modules/users/user.model.js';
import { passwordService } from '../src/modules/auth/password.service.js';

async function seedAdmin() {
  getEnv();
  const email = (process.env.SEED_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || '';
  const name = (process.env.SEED_ADMIN_NAME || 'Lab Admin').trim();

  if (!email || !password) {
    throw new Error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD environment variables are required');
  }

  await connectDatabase();

  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== 'admin') {
      existing.role = 'admin';
      existing.isActive = true;
      await existing.save();
      logger.info({ email }, 'Existing user promoted to admin');
    } else {
      logger.info({ email }, 'Admin account already exists; skipping');
    }
    return;
  }

  const passwordHash = await passwordService.hash(password);
  await User.create({
    name,
    email,
    passwordHash,
    role: 'admin',
    isActive: true,
    activeLoanCount: 0,
  });

  logger.info({ email }, 'Seeded initial admin account');
}

seedAdmin()
  .catch((err) => {
    logger.error({ err }, 'Failed to seed admin');
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
