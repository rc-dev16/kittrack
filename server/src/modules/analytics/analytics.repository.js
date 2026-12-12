import { Loan } from '../loans/loan.model.js';
import { Item } from '../inventory/item.model.js';

export const analyticsRepository = {
  async computeSummary(now = new Date()) {
    const [
      totalActiveLoans,
      overdueLoansCount,
      totalItemsCount,
      lowStockItemsCount,
      topBorrowedItems,
    ] = await Promise.all([
      Loan.countDocuments({ status: 'active' }),
      Loan.countDocuments({ status: 'active', dueDate: { $lt: now } }),
      Item.countDocuments({ isActive: true }),
      Item.countDocuments({
        isActive: true,
        $expr: { $lte: ['$availableQuantity', '$lowStockThreshold'] },
      }),
      Loan.aggregate([
        {
          $group: {
            _id: '$itemId',
            itemName: { $first: '$itemName' },
            totalUnitsBorrowed: { $sum: '$quantity' },
            loanCount: { $sum: 1 },
          },
        },
        { $sort: { totalUnitsBorrowed: -1 } },
        { $limit: 5 },
      ]),
    ]);

    return {
      totalActiveLoans,
      overdueLoansCount,
      totalItemsCount,
      lowStockItemsCount,
      topBorrowedItems,
      generatedAt: now.toISOString(),
    };
  },
};
