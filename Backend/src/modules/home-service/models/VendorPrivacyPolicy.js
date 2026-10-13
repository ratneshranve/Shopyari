const mongoose = require('mongoose');

/**
 * Privacy policy page shown to a vendor right after registration (with an "I agree" checkbox),
 * before they continue to document verification. One document, managed by admin; `isActive`
 * switches the page on/off. `version` bumps whenever the wording changes so acceptances can be
 * told apart.
 */
const vendorPrivacyPolicySchema = new mongoose.Schema({
  title: { type: String, default: 'Privacy Policy', trim: true },
  content: { type: String, default: '' },
  isActive: { type: Boolean, default: true },
  version: { type: Number, default: 1 },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'HomeServiceAdmin', default: null }
}, { timestamps: true });

module.exports = mongoose.model('HomeServiceProviderPrivacyPolicy', vendorPrivacyPolicySchema, 'home_service_provider_privacy_policies');
