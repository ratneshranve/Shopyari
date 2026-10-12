const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please provide a name'],
    trim: true
  },
  email: {
    type: String,
    trim: true,
    lowercase: true,
    sparse: true // Allows multiple null values
  },
  phone: {
    type: String,
    required: [true, 'Please provide a phone number'],
    unique: true,
    trim: true
  },
  role: {
    type: String,
    enum: ['user', 'admin'],
    default: 'user'
  },
  password: {
    type: String,
    select: false
  },
  passcode: {
    type: String,
    select: false
  },
  hasPasscode: {
    type: Boolean,
    default: false
  },
  isEmailVerified: {
    type: Boolean,
    default: false
  },
  isPhoneVerified: {
    type: Boolean,
    default: false
  },
  profilePhoto: {
    type: String,
    default: null
  },
  addresses: [{
    type: {
      type: String, // home, work, other
      default: 'home'
    },
    addressLine1: String,
    addressLine2: String,
    city: String,
    state: String,
    pincode: String,
    landmark: String,
    lat: Number,
    lng: Number,
    isDefault: {
      type: Boolean,
      default: false
    }
  }],
  wallet: {
    balance: {
      type: Number,
      default: 0
    },
    penalty: {
      type: Number,
      default: 0
    }
  },
  loyaltyPoints: {
    type: Number,
    default: 0,
    min: 0
  },
  plans: {
    isActive: {
      type: Boolean,
      default: false
    },
    name: {
      type: String,
      default: null
    },
    expiry: {
      type: Date,
      default: null
    },
    price: {
      type: Number,
      default: 0
    }
  },
  isActive: {
    type: Boolean,
    default: true
  },
  // Settings
  settings: {
    notifications: {
      type: Boolean,
      default: true
    },
    language: {
      type: String,
      default: 'en'
    }
  },
  // Statistics
  totalBookings: {
    type: Number,
    default: 0
  },
  completedBookings: {
    type: Number,
    default: 0
  },
  cancelledBookings: {
    type: Number,
    default: 0
  },
  referralCode: {
    type: String,
    unique: true,
    sparse: true,
    index: true
  },
  referredBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceCustomer',
    default: null
  },
  referralStatus: {
    type: String,
    enum: ['none', 'pending', 'rewarded'],
    default: 'none',
    index: true
  },

  // FCM Push Notification Tokens
  fcmTokens: {
    type: [String],
    default: []
  },
  fcmTokenMobile: {
    type: [String],
    default: []
  },
  loginSessionId: {
    type: String,
    default: null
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

// Hash password & passcode before saving
userSchema.pre('save', async function (next) {
  if (this.isModified('password') && this.password) {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
  }
  if (this.isModified('passcode') && this.passcode) {
    const salt = await bcrypt.genSalt(10);
    this.passcode = await bcrypt.hash(this.passcode, salt);
    this.hasPasscode = true;
  }
  next();
});

// Compare password method
userSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.password) return false;
  return await bcrypt.compare(candidatePassword, this.password);
};

// Compare passcode method
userSchema.methods.comparePasscode = async function (candidatePasscode) {
  if (!this.passcode) return false;
  return await bcrypt.compare(candidatePasscode, this.passcode);
};

// ─── SMSPRO wallet bridge ──────────────────────────────────────────────────────
// `wallet.balance` here is only a mirror of the customer's single SMSPRO wallet (see
// utils/smsproWallet.js). Any change the Home Service logic makes to it is applied to the
// SMSPRO wallet as a real credit/debit, then the mirror is re-synced from SMSPRO.
const smsproWallet = require('../utils/smsproWallet');

userSchema.post('init', function rememberLoadedWalletBalance() {
  this.$locals.walletBalanceAtLoad = Number(this.wallet?.balance || 0);
});

userSchema.pre('save', async function syncWalletChangeToSmspro() {
  if (this.isNew) return;
  if (!this.isModified('wallet.balance') && !this.isModified('wallet')) return;
  const before = Number(this.$locals.walletBalanceAtLoad || 0);
  const after = Number(this.wallet?.balance || 0);
  const truth = await smsproWallet.applyDelta(this._id, after - before, {
    reason: this.$locals.walletReason,
    referenceId: this.$locals.walletReference,
  });
  this.wallet.balance = truth;
  this.$locals.walletBalanceAtLoad = truth;
});

const walletIncFromUpdate = (update = {}) => {
  const inc = update.$inc || {};
  if (inc['wallet.balance'] !== undefined) return Number(inc['wallet.balance']) || 0;
  if (inc.wallet && inc.wallet.balance !== undefined) return Number(inc.wallet.balance) || 0;
  return 0;
};

const walletSetFromUpdate = (update = {}) => {
  const set = update.$set || {};
  if (set['wallet.balance'] !== undefined) return Number(set['wallet.balance']);
  if (update['wallet.balance'] !== undefined) return Number(update['wallet.balance']);
  return undefined;
};

async function syncWalletUpdateToSmspro() {
  const update = this.getUpdate() || {};
  const inc = walletIncFromUpdate(update);
  const setTo = walletSetFromUpdate(update);
  if (!inc && setTo === undefined) return;

  const targets = await this.model.find(this.getFilter()).select('_id').lean();
  let lastTruth;
  for (const { _id } of targets) {
    const delta = inc || (setTo - (await smsproWallet.getBalance(_id)));
    // eslint-disable-next-line no-await-in-loop
    lastTruth = await smsproWallet.applyDelta(_id, delta);
  }

  // Let the query write the true SMSPRO balance into the mirror instead of its own math.
  if (update.$inc) {
    delete update.$inc['wallet.balance'];
    if (update.$inc.wallet) delete update.$inc.wallet.balance;
    if (!Object.keys(update.$inc).length) delete update.$inc;
  }
  if (targets.length === 1 && lastTruth !== undefined) {
    update.$set = { ...(update.$set || {}), 'wallet.balance': lastTruth };
  } else if (update.$set) {
    delete update.$set['wallet.balance'];
  }
  delete update['wallet.balance'];
  this.setUpdate(update);
}

userSchema.pre(['updateOne', 'updateMany', 'findOneAndUpdate'], syncWalletUpdateToSmspro);

module.exports = mongoose.model('HomeServiceCustomer', userSchema, 'home_service_customers');

