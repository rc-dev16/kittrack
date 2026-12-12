import mongoose from 'mongoose';

const itemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 60,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000,
    },
    totalQuantity: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'totalQuantity must be an integer',
      },
    },
    availableQuantity: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'availableQuantity must be an integer',
      },
    },
    lowStockThreshold: {
      type: Number,
      default: 2,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'lowStockThreshold must be an integer',
      },
    },
    location: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 120,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
    version: {
      type: Number,
      default: 0,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

itemSchema.index({ isActive: 1, category: 1, name: 1 });
itemSchema.index({ name: 'text', description: 'text' });

export const Item = mongoose.models.Item || mongoose.model('Item', itemSchema);
