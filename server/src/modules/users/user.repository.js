import { User } from './user.model.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const userRepository = {
  async create(data, session = null) {
    const [user] = await User.create([data], session ? { session } : {});
    return user.toJSON();
  },

  async findByEmail(email, { includePassword = false, session = null } = {}) {
    const query = User.findOne({ email: email.toLowerCase().trim() });
    if (includePassword) query.select('+passwordHash');
    if (session) query.session(session);
    return query.lean();
  },

  async findById(id, { includePassword = false, session = null } = {}) {
    const query = User.findById(id);
    if (includePassword) query.select('+passwordHash');
    if (session) query.session(session);
    return query.lean();
  },

  async list({ page = 1, limit = 20, role, isActive, search } = {}) {
    const filter = {};
    if (role) filter.role = role;
    if (typeof isActive === 'boolean') filter.isActive = isActive;
    if (search) {
      const regex = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ name: regex }, { email: regex }];
    }

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      User.countDocuments(filter),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  },

  async updateStatus(id, isActive, session = null) {
    const query = User.findByIdAndUpdate(
      id,
      { $set: { isActive } },
      { returnDocument: 'after', runValidators: true }
    );
    if (session) query.session(session);
    return query.lean();
  },

  async updateRole(id, role, session = null) {
    const query = User.findByIdAndUpdate(
      id,
      { $set: { role } },
      { returnDocument: 'after', runValidators: true }
    );
    if (session) query.session(session);
    return query.lean();
  },

  async incrementActiveLoanCount(userId, maxActiveLoans, session = null) {
    const options = session ? { session } : {};
    const result = await User.updateOne(
      {
        _id: userId,
        isActive: true,
        activeLoanCount: { $lt: maxActiveLoans },
      },
      { $inc: { activeLoanCount: 1 } },
      options
    );
    return result.modifiedCount === 1;
  },

  async decrementActiveLoanCount(userId, session = null) {
    const options = session ? { session } : {};
    const result = await User.updateOne(
      {
        _id: userId,
        activeLoanCount: { $gte: 1 },
      },
      { $inc: { activeLoanCount: -1 } },
      options
    );
    return result.modifiedCount === 1;
  },
};
