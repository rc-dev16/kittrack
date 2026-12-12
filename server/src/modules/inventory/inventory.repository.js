import { Item } from './item.model.js';
import { StockMovement } from './stockMovement.model.js';

export const inventoryRepository = {
  async createItem(data, session = null) {
    const [item] = await Item.create([data], session ? { session } : {});
    return item.toObject();
  },

  async findItemById(id, session = null) {
    const query = Item.findById(id);
    if (session) query.session(session);
    return query.lean();
  },

  async findLiveAvailabilityByIds(ids) {
    if (!ids.length) return [];
    return Item.find({ _id: { $in: ids } })
      .select('_id availableQuantity totalQuantity isActive version')
      .lean();
  },

  async listItems({
    page = 1,
    limit = 20,
    category,
    search,
    inStock,
    includeRetired = false,
  } = {}) {
    const filter = {};
    if (!includeRetired) {
      filter.isActive = true;
    }
    if (category) {
      filter.category = category;
    }
    if (inStock === true) {
      filter.availableQuantity = { $gt: 0 };
    } else if (inStock === false) {
      filter.availableQuantity = 0;
    }
    if (search) {
      filter.$text = { $search: search };
    }

    const skip = (page - 1) * limit;
    const sort = search ? { score: { $meta: 'textScore' }, name: 1 } : { name: 1 };

    const query = Item.find(filter);
    if (search) {
      query.select({ score: { $meta: 'textScore' } });
    }

    const [items, total] = await Promise.all([
      query.sort(sort).skip(skip).limit(limit).lean(),
      Item.countDocuments(filter),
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

  async applyMetadataAndDelta(
    id,
    { metadataUpdates, expectedTotal, newTotalQuantity, delta },
    session = null
  ) {
    const filter = { _id: id };
    const update = {
      $inc: { version: 1 },
    };

    if (Object.keys(metadataUpdates).length > 0) {
      update.$set = { ...metadataUpdates };
    }

    if (newTotalQuantity !== undefined) {
      filter.totalQuantity = expectedTotal;
      filter.$expr = { $gte: [{ $add: ['$availableQuantity', delta] }, 0] };
      update.$set = { ...(update.$set || {}), totalQuantity: newTotalQuantity };
      update.$inc.availableQuantity = delta;
    }

    return Item.findOneAndUpdate(filter, update, {
      returnDocument: 'after',
      session: session || undefined,
    }).lean();
  },

  async retireItem(id, session = null) {
    return Item.findByIdAndUpdate(
      id,
      { $set: { isActive: false }, $inc: { version: 1 } },
      { returnDocument: 'after', session: session || undefined }
    ).lean();
  },

  async decrementAvailableForBorrow(itemId, quantity, session) {
    return Item.findOneAndUpdate(
      {
        _id: itemId,
        isActive: true,
        availableQuantity: { $gte: quantity },
      },
      {
        $inc: { availableQuantity: -quantity, version: 1 },
      },
      { returnDocument: 'after', session }
    ).lean();
  },

  async incrementAvailableForReturn(itemId, quantity, session) {
    return Item.findOneAndUpdate(
      { _id: itemId },
      {
        $inc: { availableQuantity: quantity, version: 1 },
      },
      { returnDocument: 'after', session }
    ).lean();
  },

  async decrementTotalForLost(itemId, quantity, session) {
    return Item.findOneAndUpdate(
      {
        _id: itemId,
        totalQuantity: { $gte: quantity },
      },
      {
        $inc: { totalQuantity: -quantity, version: 1 },
      },
      { returnDocument: 'after', session }
    ).lean();
  },

  async createMovement(data, session = null) {
    const [movement] = await StockMovement.create([data], session ? { session } : {});
    return movement.toObject();
  },

  async listMovements(itemId, { page = 1, limit = 20 } = {}) {
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      StockMovement.find({ itemId })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('actorId', 'name email role')
        .lean(),
      StockMovement.countDocuments({ itemId }),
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

  async getAllItems(session = null) {
    const query = Item.find({});
    if (session) query.session(session);
    return query.lean();
  },

  async getMovementSumsByItem(session = null) {
    const agg = StockMovement.aggregate([
      {
        $group: {
          _id: '$itemId',
          availableSum: { $sum: '$delta' },
          totalSum: { $sum: '$totalDelta' },
        },
      },
    ]);
    if (session) agg.session(session);
    return agg;
  },
};
