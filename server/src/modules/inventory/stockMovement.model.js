import mongoose from 'mongoose';

const stockMovementSchema = new mongoose.Schema(
  {
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: true,
    },
    type: {
      type: String,
      enum: ['borrow', 'return', 'adjust', 'lost'],
      required: true,
    },
    // Change to availableQuantity (-qty borrow, +qty return, +d adjust, 0 lost)
    delta: {
      type: Number,
      required: true,
      validate: {
        validator: Number.isInteger,
        message: 'delta must be an integer',
      },
    },
    // Change to totalQuantity (+d adjust, -qty lost, 0 borrow/return)
    totalDelta: {
      type: Number,
      required: true,
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: 'totalDelta must be an integer',
      },
    },
    loanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Loan',
      default: null,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reason: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  {
    versionKey: false,
  }
);

stockMovementSchema.index({ itemId: 1, createdAt: -1 });

export const StockMovement =
  mongoose.models.StockMovement || mongoose.model('StockMovement', stockMovementSchema);
