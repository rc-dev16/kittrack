import mongoose from 'mongoose';
import { Loan } from './loan.model.js';
import { IdempotencyKey } from './idempotency.model.js';

export const loanRepository = {
  async createLoan(data, session) {
    const [loan] = await Loan.create([data], { session });
    return loan.toObject();
  },

  async findById(id, session = null) {
    const query = Loan.findById(id);
    if (session) query.session(session);
    return query.lean();
  },

  async hasOverdueLoan(userId, now, session = null) {
    const query = Loan.exists({
      userId,
      status: 'active',
      dueDate: { $lt: now },
    });
    if (session) query.session(session);
    return Boolean(await query);
  },

  async transitionToReturned(loanId, { now, actorId }, session) {
    return Loan.findOneAndUpdate(
      { _id: loanId, status: 'active' },
      {
        $set: {
          status: 'returned',
          returnedAt: now,
          returnedBy: actorId,
        },
      },
      { returnDocument: 'after', session }
    ).lean();
  },

  async transitionToLost(loanId, { now }, session) {
    return Loan.findOneAndUpdate(
      { _id: loanId, status: 'active' },
      {
        $set: {
          status: 'lost',
          lostAt: now,
        },
      },
      { returnDocument: 'after', session }
    ).lean();
  },

  async listLoans({ userId, itemId, status, overdue, cursor, limit = 20 } = {}) {
    const filter = {};
    if (userId) filter.userId = userId;
    if (itemId) filter.itemId = itemId;
    if (status) filter.status = status;
    if (overdue === true) {
      filter.status = 'active';
      filter.dueDate = { $lt: new Date() };
    }
    if (cursor) {
      filter._id = { $lt: new mongoose.Types.ObjectId(cursor) };
    }

    const docs = await Loan.find(filter)
      .sort({ _id: -1 })
      .limit(limit + 1)
      .populate('userId', 'name email role')
      .lean();

    const hasMore = docs.length > limit;
    const items = hasMore ? docs.slice(0, limit) : docs;
    const nextCursor = hasMore ? String(items[items.length - 1]._id) : null;

    return {
      items,
      pagination: {
        limit,
        hasMore,
        nextCursor,
      },
    };
  },

  async getActiveLoanQuantitiesByItem(session = null) {
    const agg = Loan.aggregate([
      { $match: { status: 'active' } },
      { $group: { _id: '$itemId', activeQuantity: { $sum: '$quantity' } } },
    ]);
    if (session) agg.session(session);
    return agg;
  },

  async findIdempotencyKey(userId, key) {
    return IdempotencyKey.findOne({ userId, key }).lean();
  },

  async createIdempotencyKey(data, session) {
    const [doc] = await IdempotencyKey.create([data], { session });
    return doc.toObject();
  },

  async updateIdempotencyResponse(id, { responseStatus, responseBody }, session) {
    await IdempotencyKey.updateOne(
      { _id: id },
      { $set: { responseStatus, responseBody } },
      { session }
    );
  },
};
