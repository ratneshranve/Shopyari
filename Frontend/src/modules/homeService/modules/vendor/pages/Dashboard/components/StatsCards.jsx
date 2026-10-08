import { unitRate, creditsToUnit, formatUnit } from '../../../../../lib/creditUnit';
import React, { memo } from 'react';
import { useNavigate } from '../../../../../lib/router';
import { FiClock, FiBriefcase, FiUsers, FiCheckCircle, FiLock, FiCreditCard, FiBookOpen, FiBell, FiBox, FiTrendingUp } from 'react-icons/fi';
import { FaWallet } from 'react-icons/fa';

import { vendorTheme as themeColors } from '../../../../../theme';

const StatsCards = memo(({ stats }) => {
  const navigate = useNavigate();

  // Every ₹ figure on this dashboard reads in Credits instead — same unit as the Wallet page.
  // A vendor's wallet.credits is already a real, spendable Credits ledger (shown as-is); a worker
  // has no such ledger — only a plain ₹ wallet.balance (see vendorDashboardController.js's worker
  // branch) — so their balance is converted via the same admin-configurable ₹-per-Credit rate
  // instead. todayEarnings is real ₹ from jobs for both roles, converted the same way.
  const creditRate = unitRate(stats.creditRate || 10);
  const toCredits = (rupees) => {
    const c = (Number(rupees) || 0) / creditRate;
    return Number.isInteger(c) ? c : parseFloat(c.toFixed(2));
  };
  const walletCreditsDisplay = stats.isWorkerRole ? toCredits(stats.walletBalance) : creditsToUnit(stats.walletCredits || 0, stats.creditRate || 10);

  const cards = [
    {
      title: "Wallet Balance",
      value: formatUnit(walletCreditsDisplay),
      icon: FaWallet,
      subtext: "Available Balance",
      onClick: () => navigate('/vendor/wallet')
    },
    {
      title: "Today's Earnings",
      value: formatUnit(toCredits(stats.todayEarnings)),
      icon: FiTrendingUp,
      subtext: stats.todayEarnings === 0 ? "No earnings today" : "Earned today",
      onClick: () => navigate('/vendor/earnings')
    },
    {
      title: 'Pending Actions',
      value: stats.pendingAlerts,
      icon: FiBell,
      subtext: stats.pendingAlerts === 0 ? "All caught up" : `${stats.pendingAlerts} alerts pending`,
      onClick: () => navigate('/vendor/booking-alerts')
    },
    {
      title: 'Active Jobs',
      value: stats.activeJobs,
      icon: FiBriefcase,
      subtext: stats.activeJobs === 0 ? "No active jobs" : `${stats.activeJobs} jobs running`,
      onClick: () => navigate('/vendor/jobs')
    },
    {
      title: 'My Services',
      value: stats.totalCategories || stats.service?.length || 0,
      icon: FiBox,
      subtext: "Manage offerings",
      onClick: () => navigate('/vendor/my-services')
    },
    // Subscription / Training cards are left out until those provider features are enabled.
    {
      title: 'Settlements',
      value: 'View',
      icon: FiCreditCard,
      subtext: 'Cash dues & payouts',
      onClick: () => navigate('/vendor/wallet/settlements')
    },
    {
      title: 'My Ratings',
      value: 'View',
      icon: FiCheckCircle,
      subtext: 'Customer reviews',
      onClick: () => navigate('/vendor/my-ratings')
    }
  ];

  return (
    <div className="px-4 pt-4">
      <div className="grid grid-cols-2 gap-3 mb-2">
        {cards.map((card, index) => {
          const IconComponent = card.icon;

          return (
            <div
              key={index}
              onClick={card.onClick}
              className="rounded-lg p-3 bg-white border border-gray-100 shadow-sm cursor-pointer active:scale-98 transition-all duration-200 min-h-[64px] flex flex-col justify-center relative"
            >
              {/* Top Row: Title and Icon */}
              <div className="flex items-start justify-between gap-2">
                <span className="text-[10px] font-semibold text-gray-500 tracking-tight leading-tight whitespace-nowrap">
                  {card.title}
                </span>
                <div
                  className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 border"
                  style={{
                    backgroundColor: `${themeColors.button}14`,
                    borderColor: `${themeColors.button}30`,
                    color: themeColors.button
                  }}
                >
                  <IconComponent className="w-4 h-4" />
                </div>
              </div>

              {/* Value and Subtext */}
              <div className="mt-0.5">
                <p className="text-lg font-bold tracking-tight" style={{ color: '#01245d' }}>
                  {card.value}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});

StatsCards.displayName = 'VendorStatsCards';

export default StatsCards;
