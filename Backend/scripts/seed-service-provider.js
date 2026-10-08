import { createRequire } from 'module';
import dotenv from 'dotenv';

const require = createRequire(import.meta.url);
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

dotenv.config();

const mongoUrl = process.env.MONGODB_URI || process.env.MONGO_URI;

async function seedServiceProvider() {
  if (!mongoUrl) {
    throw new Error('No MongoDB URI found in environment. Please check Backend/.env');
  }

  const maskedUrl = mongoUrl.replace(/\/\/.*@/, '//***:***@');
  console.log(`Connecting to database: ${maskedUrl}`);
  await mongoose.connect(mongoUrl);
  console.log('Connected to MongoDB.');

  const Vendor = require('../src/modules/home-service/models/Vendor.js');
  const Zone = require('../src/modules/home-service/models/Zone.js');
  const Category = require('../src/modules/home-service/models/Category.js');

  const phone = '7879363299';
  const cleanPhone = phone.replace(/\D/g, '').slice(-10);

  // Check if zone exists or fetch first available
  let zone = await Zone.findOne({ name: /indore/i });
  if (!zone) {
    zone = await Zone.findOne({});
  }

  // Check category
  const categories = await Category.find({}).limit(5);
  const categoryTitles = categories.map(c => c.title).filter(Boolean);
  const serviceList = categoryTitles.length > 0 ? categoryTitles : ['Electrician', 'Plumber'];

  const defaultPasscode = '1234';

  let vendor = await Vendor.findOne({
    $or: [
      { phone: cleanPhone },
      { phone: `+91${cleanPhone}` },
      { phone: `+91 ${cleanPhone}` }
    ]
  });

  const oneYearFromNow = new Date();
  oneYearFromNow.setFullYear(oneYearFromNow.getFullYear() + 1);

  const vendorPayload = {
    name: 'Vijay Sharma',
    phone: cleanPhone,
    email: 'provider7879@smspro.com',
    businessName: 'Vijay Home Services',
    role: 'vendor',
    approvalStatus: 'approved',
    approvalDate: new Date(),
    isActive: true,
    isPhoneVerified: true,
    isEmailVerified: true,
    isOnline: true,
    workStatus: 'available',
    availability: 'AVAILABLE',
    availabilityStatus: 'ONLINE',
    passcode: defaultPasscode,
    hasPasscode: true,
    zoneId: zone ? zone._id : null,
    zoneIds: zone ? [zone._id] : [],
    zoneLocations: zone ? [{
      zoneId: zone._id,
      lat: 22.7196,
      lng: 75.8577,
      address: 'Indore, Madhya Pradesh'
    }] : [],
    service: serviceList,
    categories: serviceList,
    subCategories: [],
    skills: serviceList,
    level: 1,
    currentLevel: 'L1',
    trainingScore: 98,
    performanceScore: 100,
    trustScore: 100,
    commissionRate: 15,
    isSubscriptionActive: true,
    subscription: {
      planId: null,
      startDate: new Date(),
      endDate: oneYearFromNow,
      status: 'active'
    },
    training: {
      status: 'completed',
      assignedAt: new Date(),
      completedAt: new Date(),
      attemptCount: 1,
      lastAttemptAt: new Date()
    },
    privacyPolicyAcceptance: {
      version: 1,
      acceptedAt: new Date()
    },
    aadhar: {
      name: 'Vijay Sharma',
      number: '787936329912',
      document: 'https://images.unsplash.com/photo-1633332755192-727a05c4013d?w=400',
      backDocument: 'https://images.unsplash.com/photo-1633332755192-727a05c4013d?w=400'
    },
    pan: {
      number: 'ABCDE7879F',
      document: 'https://images.unsplash.com/photo-1633332755192-727a05c4013d?w=400'
    },
    policeVerification: {
      status: 'approved',
      documentUrl: 'https://images.unsplash.com/photo-1633332755192-727a05c4013d?w=400',
      submittedAt: new Date()
    },
    address: {
      fullAddress: 'MG Road, Indore, Madhya Pradesh',
      addressLine1: 'MG Road',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452001',
      lat: 22.7196,
      lng: 75.8577
    },
    location: {
      lat: 22.7196,
      lng: 75.8577,
      updatedAt: new Date()
    },
    geoLocation: {
      type: 'Point',
      coordinates: [75.8577, 22.7196]
    },
    wallet: {
      credits: 500,
      dues: 0,
      earnings: 0,
      incentives: 0,
      totalCashCollected: 0,
      totalWithdrawn: 0,
      totalSettled: 0,
      cashLimit: 10000,
      isBlocked: false
    }
  };

  if (vendor) {
    console.log(`Found existing vendor for ${cleanPhone} (ID: ${vendor._id}). Updating to fully approved...`);
    Object.assign(vendor, vendorPayload);
    vendor.passcode = defaultPasscode;
    vendor.hasPasscode = true;
    await vendor.save();
    console.log(`Updated vendor: ${vendor._id}`);
  } else {
    console.log(`No vendor found for ${cleanPhone}. Creating new approved vendor...`);
    vendor = new Vendor(vendorPayload);
    vendor.passcode = defaultPasscode;
    vendor.hasPasscode = true;
    await vendor.save();
    console.log(`Created new vendor with ID: ${vendor._id}`);
  }

  console.log('\n=======================================');
  console.log('✅ Service Provider Seeded Successfully!');
  console.log(`Phone: ${cleanPhone}`);
  console.log(`Name: ${vendor.name}`);
  console.log(`Business: ${vendor.businessName}`);
  console.log(`Approval Status: ${vendor.approvalStatus}`);
  console.log(`Subscription Active: ${vendor.isSubscriptionActive}`);
  console.log(`Training Status: ${vendor.training.status}`);
  console.log(`Default Passcode: ${defaultPasscode}`);
  console.log(`Default OTP: 123456`);
  console.log('=======================================\n');

  await mongoose.disconnect();
  console.log('Disconnected from MongoDB.');
}

seedServiceProvider().catch((err) => {
  console.error('Error seeding service provider:', err);
  mongoose.disconnect();
  process.exit(1);
});
