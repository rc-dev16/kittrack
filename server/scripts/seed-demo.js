import mongoose from 'mongoose';
import { getEnv } from '../src/config/env.js';
import { logger } from '../src/config/logger.js';
import { connectDatabase, disconnectDatabase, ensureDatabaseSetup } from '../src/config/db.js';
import { User } from '../src/modules/users/user.model.js';
import { Item } from '../src/modules/inventory/item.model.js';
import { StockMovement } from '../src/modules/inventory/stockMovement.model.js';
import { passwordService } from '../src/modules/auth/password.service.js';

async function upsertAccount({ name, email, role, password }) {
  const passwordHash = await passwordService.hash(password);
  return User.findOneAndUpdate(
    { email: email.toLowerCase() },
    {
      $set: { name, role, isActive: true, passwordHash },
      $setOnInsert: { activeLoanCount: 0 },
    },
    { upsert: true, returnDocument: 'after' }
  );
}

async function seedDemo() {
  getEnv();
  await connectDatabase();
  await ensureDatabaseSetup();

  const admin = await upsertAccount({
    name: 'Test Admin',
    email: 'test-admin@kittrack.local',
    role: 'admin',
    password: 'Password123!',
  });

  const demoStudents = [
    { name: 'Demo Student 1', email: 'student1@kittrack.local' },
    { name: 'Demo Student 2', email: 'student2@kittrack.local' },
    { name: 'Demo Student 3', email: 'student3@kittrack.local' },
    { name: 'Demo Student 4', email: 'student4@kittrack.local' },
  ];

  for (const student of demoStudents) {
    await upsertAccount({
      name: student.name,
      email: student.email,
      role: 'member',
      password: 'Password123!',
    });
  }

  const existingItems = await Item.countDocuments();
  if (existingItems > 0) {
    logger.info({ existingItems }, 'Catalog already populated; seeded/verified 1 admin and 4 demo accounts');
    return;
  }

  const itemsData = [
    {
      name: 'ESP32 DevKit v1',
      category: 'Microcontrollers',
      description: 'Dual-core WiFi + BLE development board with USB-C bridge.',
      totalQuantity: 12,
      availableQuantity: 12,
      lowStockThreshold: 3,
      location: 'Shelf B, Drawer 3',
    },
    {
      name: 'LoRa SX1278 Transceiver',
      category: 'Radios',
      description: '433 MHz long-range SPI transceiver module with SMA antenna.',
      totalQuantity: 6,
      availableQuantity: 6,
      lowStockThreshold: 2,
      location: 'Shelf C, Drawer 1',
    },
    {
      name: 'DHT22 Sensor Pack',
      category: 'Sensors',
      description: 'Calibrated digital temperature & humidity sensor module.',
      totalQuantity: 15,
      availableQuantity: 15,
      lowStockThreshold: 4,
      location: 'Bin A4',
    },
    {
      name: 'Jumper Wire Kit (120pc)',
      category: 'Accessories',
      description: 'Male-to-male, male-to-female, female-to-female prototyping bundle.',
      totalQuantity: 20,
      availableQuantity: 20,
      lowStockThreshold: 5,
      location: 'Pegboard 2',
    },
    {
      name: 'Saleae Logic 8 Analyzer',
      category: 'Instruments',
      description: '8-channel USB logic analyzer with test clips.',
      totalQuantity: 2,
      availableQuantity: 2,
      lowStockThreshold: 1,
      location: 'Bench Cabinet 1',
    },
  ];

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const createdItems = await Item.create(itemsData, { session, ordered: true });

      await StockMovement.create(
        createdItems.map((item) => ({
          itemId: item._id,
          type: 'adjust',
          delta: item.totalQuantity,
          totalDelta: item.totalQuantity,
          loanId: null,
          actorId: admin._id,
          reason: 'Demo initial inventory seed',
        })),
        { session, ordered: true }
      );
    });
  } finally {
    await session.endSession();
  }

  logger.info('Seeded 1 test admin, 4 demo student accounts, and 5 clean catalog items');
}

seedDemo()
  .catch((err) => {
    logger.error({ err }, 'Failed to seed demo data');
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
