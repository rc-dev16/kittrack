import mongoose from 'mongoose';
import { getEnv } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase, ensureDatabaseSetup } from '../src/config/db.js';
import { User } from '../src/modules/users/user.model.js';
import { Item } from '../src/modules/inventory/item.model.js';
import { StockMovement } from '../src/modules/inventory/stockMovement.model.js';
import { Loan } from '../src/modules/loans/loan.model.js';
import { Session } from '../src/modules/auth/session.model.js';
import { IdempotencyKey } from '../src/modules/loans/idempotency.model.js';

function extractPlanStage(node) {
  if (!node) return 'UNKNOWN';
  if (node.stage === 'IXSCAN' || node.stage === 'TEXT_OR' || node.stage === 'TEXT_MATCH') {
    return `${node.stage} (${node.indexName || 'text'})`;
  }
  if (node.stage === 'COLLSCAN') return 'COLLSCAN';
  if (node.inputStage) return `${node.stage} -> ${extractPlanStage(node.inputStage)}`;
  if (Array.isArray(node.inputStages)) {
    return `${node.stage} -> [${node.inputStages.map(extractPlanStage).join(', ')}]`;
  }
  return node.stage;
}

async function explainQuery(name, queryPromise) {
  const explanation = await queryPromise.explain('executionStats');
  const winningPlan = explanation?.queryPlanner?.winningPlan;
  const stats = explanation?.executionStats;
  const stageSummary = extractPlanStage(winningPlan);
  console.log(
    JSON.stringify({
      query: name,
      plan: stageSummary,
      nReturned: stats?.nReturned ?? 0,
      totalKeysExamined: stats?.totalKeysExamined ?? 0,
      totalDocsExamined: stats?.totalDocsExamined ?? 0,
    })
  );
  return stageSummary;
}

async function main() {
  getEnv();
  await connectDatabase();
  await ensureDatabaseSetup();

  const fakeUserId = new mongoose.Types.ObjectId();
  const fakeItemId = new mongoose.Types.ObjectId();
  const now = new Date();

  const plans = [];
  plans.push(
    await explainQuery(
      '1. Login by email',
      User.findOne({ email: 'admin@kittrack.local' })
    )
  );
  plans.push(
    await explainQuery(
      '2. Browse catalog by category',
      Item.find({ isActive: true, category: 'Microcontrollers' }).sort({ name: 1 })
    )
  );
  plans.push(
    await explainQuery(
      '3. Search items (text index)',
      Item.find({ $text: { $search: 'ESP32' }, isActive: true })
    )
  );
  plans.push(
    await explainQuery(
      '4. My active loans & overdue check',
      Loan.find({ userId: fakeUserId, status: 'active', dueDate: { $lt: now } })
    )
  );
  plans.push(
    await explainQuery(
      '5. Admin overdue list',
      Loan.find({ status: 'active', dueDate: { $lt: now } }).sort({ dueDate: 1 })
    )
  );
  plans.push(
    await explainQuery(
      '6. Per-item active loans check',
      Loan.find({ itemId: fakeItemId, status: 'active' })
    )
  );
  plans.push(
    await explainQuery(
      '7. Item audit trail',
      StockMovement.find({ itemId: fakeItemId }).sort({ createdAt: -1 })
    )
  );
  plans.push(
    await explainQuery(
      '8. Refresh token lookup',
      Session.findOne({ refreshTokenHash: 'deadbeef' })
    )
  );
  plans.push(
    await explainQuery(
      '9. User sessions revocation',
      Session.find({ userId: fakeUserId })
    )
  );
  plans.push(
    await explainQuery(
      '10. Idempotency duplicate check',
      IdempotencyKey.findOne({ userId: fakeUserId, key: 'sample-key' })
    )
  );

  const hasCollScan = plans.some((p) => p.includes('COLLSCAN'));
  if (hasCollScan) {
    console.error('WARNING: COLLSCAN detected in one or more query plans');
    process.exitCode = 1;
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
