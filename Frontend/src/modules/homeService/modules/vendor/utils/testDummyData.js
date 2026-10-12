import { hsLocal } from '../../../lib/storage';
/**
 * Test Helper for Vendor Dummy Data
 * 
 * Usage in Browser Console:
 * - window.initVendorData() - Clear and reinitialize all data
 * - window.checkVendorData() - Check what data exists
 * 
 * Note: Data automatically initializes when you visit /vendor/dashboard
 * if hsLocal is empty.
 */

// Make it available globally for testing
if (typeof window !== 'undefined') {
  // Clear and reinitialize all vendor data
  window.initVendorData = async () => {
    // Clear existing data
    hsLocal.removeItem('vendorProfile');
    hsLocal.removeItem('vendorStats');
    hsLocal.removeItem('vendorWorkers');
    hsLocal.removeItem('vendorAcceptedBookings');
    hsLocal.removeItem('vendorPendingJobs');
    hsLocal.removeItem('vendorWallet');
    hsLocal.removeItem('vendorTransactions');
    hsLocal.removeItem('vendorEarnings');
    hsLocal.removeItem('vendorEarningsHistory');
    hsLocal.removeItem('vendorNotifications');
    hsLocal.removeItem('vendorSettings');
    hsLocal.removeItem('vendorBankAccount');
    hsLocal.removeItem('vendorWithdrawals');

    // Wait a bit
    await new Promise(resolve => setTimeout(resolve, 100));

    // Import and initialize
    const { initVendorDummyData } = await import('./initDummyData');
    initVendorDummyData();

    // Reload page after a delay
    setTimeout(() => {
      window.location.reload();
    }, 500);
  };

  // Check vendor data in hsLocal
  window.checkVendorData = () => {
    return {
      profile: hsLocal.getItem('vendorProfile'),
      stats: hsLocal.getItem('vendorStats'),
      workers: hsLocal.getItem('vendorWorkers'),
      bookings: hsLocal.getItem('vendorAcceptedBookings'),
      pending: hsLocal.getItem('vendorPendingJobs'),
      wallet: hsLocal.getItem('vendorWallet'),
      transactions: hsLocal.getItem('vendorTransactions'),
      earnings: hsLocal.getItem('vendorEarnings'),
      notifications: hsLocal.getItem('vendorNotifications'),
    };
  };
}

