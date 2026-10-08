const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const shopOwnerSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please provide a name'],
    trim: true
  },
  phone: {
    type: String,
    required: [true, 'Please provide a phone number'],
    unique: true,
    trim: true
  },
  email: {
    type: String,
    trim: true,
    lowercase: true,
    sparse: true
  },
  businessName: {
    type: String,
    trim: true
  },
  role: {
    type: String,
    default: 'shop_owner'
  },
  password: {
    type: String,
    required: [true, 'Please provide a password'],
    select: false
  },
  referralCode: {
    type: String,
    unique: true,
    sparse: true,
    index: true
  },
  inviteLink: {
    type: String,
    trim: true
  },
  // Zone this shop owner is scoped to. No natural geographic field exists on this model to
  // auto-derive it from, so it's set explicitly by whichever admin creates the account
  // (defaults to the creating Zone Admin's own zone; null = Super Admin only, same convention
  // as every other zoneless record until assigned).
  zoneId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceZone',
    default: null,
    index: true
  },
  wallet: {
    balance: {
      type: Number,
      default: 0
    }
  },
  isActive: {
    type: Boolean,
    default: true
  },
  isDeleted: {
    type: Boolean,
    default: false,
    index: true
  },
  deletedAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

// Hash password before saving
shopOwnerSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    return next();
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Compare password method
shopOwnerSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('HomeServiceShopOwner', shopOwnerSchema, 'home_service_shop_owners');
