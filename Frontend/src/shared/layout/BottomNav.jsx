import React, { useState, useEffect } from 'react';
import { NavLink, useLocation, matchPath } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import {
    LayoutDashboard,
    ClipboardList,
    Box,
    Wallet,
    LayoutGrid,
    X
} from 'lucide-react';

import { useAuth } from '@/core/context/AuthContext';

const BottomNav = ({ navItems = [] }) => {
    const { role } = useAuth();
    const location = useLocation();
    const [isExploreOpen, setIsExploreOpen] = useState(false);

    const isSellerPanel = location.pathname.startsWith('/seller');

    // Define the primary bottom nav items based on user role
    const primaryItems = role === 'admin' ? [
        { label: 'Dashboard', path: '/admin', icon: LayoutDashboard, end: true },
        { label: 'Orders', path: '/admin/orders/all', icon: ClipboardList },
        { label: 'Products', path: '/admin/products', icon: Box },
        { label: 'Wallet', path: '/admin/wallet', icon: Wallet },
    ] : [
        { label: 'Dashboard', path: '/seller', icon: LayoutDashboard, end: true },
        { label: 'Orders', path: '/seller/orders', icon: ClipboardList },
        { label: 'Products', path: '/seller/products', icon: Box },
        { label: 'Earnings', path: '/seller/earnings', icon: Wallet },
    ];

    const isPathActive = (item) =>
        Boolean(matchPath({ path: item.path, end: Boolean(item.end) }, location.pathname));

    // Explore stays highlighted while on a page that has no tab of its own
    const isOnExplorePage = !primaryItems.some(isPathActive);

    // Close the sheet after navigating, and on Escape
    useEffect(() => {
        setIsExploreOpen(false);
    }, [location.pathname]);

    useEffect(() => {
        if (!isExploreOpen) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setIsExploreOpen(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isExploreOpen]);

    const tabClass = (isActive) => cn(
        "flex flex-1 min-w-0 flex-col items-center justify-center space-y-1 transition-all duration-300",
        isActive
            ? "text-primary font-bold"
            : (isSellerPanel ? "text-[#5C5247] hover:text-[#1A1A1A]" : "text-gray-500 hover:text-gray-300")
    );

    return (
        <>
            <AnimatePresence>
                {isExploreOpen && (
                    <div className="fixed inset-0 z-[70] md:hidden">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
                            onClick={() => setIsExploreOpen(false)}
                        />
                        <motion.div
                            role="dialog"
                            aria-modal="true"
                            aria-label="Explore"
                            initial={{ y: '100%' }}
                            animate={{ y: 0 }}
                            exit={{ y: '100%' }}
                            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                            className="absolute bottom-0 left-0 right-0 max-h-[80vh] flex flex-col rounded-t-3xl bg-white shadow-2xl"
                        >
                            <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-100">
                                <h3 className="text-base font-black text-slate-900">Explore</h3>
                                <button
                                    type="button"
                                    onClick={() => setIsExploreOpen(false)}
                                    aria-label="Close"
                                    className="p-2 -mr-2 rounded-full text-slate-600 hover:bg-slate-100 transition-colors"
                                >
                                    <X className="h-5 w-5" />
                                </button>
                            </div>
                            <div className="grid grid-cols-3 gap-3 overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                                {navItems.map((item) => {
                                    const Icon = item.icon;
                                    return (
                                        <NavLink
                                            key={item.path}
                                            to={item.path}
                                            end={item.end}
                                            onClick={() => setIsExploreOpen(false)}
                                            className={({ isActive }) => cn(
                                                "flex flex-col items-center justify-center gap-2 rounded-2xl border p-3 text-center transition-colors",
                                                isActive
                                                    ? "border-primary bg-primary/10 text-primary"
                                                    : "border-slate-100 bg-slate-50 text-slate-700 active:bg-slate-100"
                                            )}
                                        >
                                            {Icon && <Icon className="h-6 w-6" />}
                                            <span className="text-[11px] font-bold leading-tight">{item.label}</span>
                                        </NavLink>
                                    );
                                })}
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            <div className={cn(
                "fixed bottom-0 left-0 right-0 h-16 border-t z-[60] md:hidden px-2 flex items-center justify-around",
                isSellerPanel
                    ? "bg-[#EDE8E0] border-slate-200 shadow-[0_-10px_30px_rgba(0,0,0,0.06)]"
                    : "bg-[#0a0c10] border-white/5 shadow-[0_-10px_30px_rgba(0,0,0,0.4)]"
            )}>
                {primaryItems.map((item) => (
                    <NavLink
                        key={item.path}
                        to={item.path}
                        end={item.end}
                        className={({ isActive }) => tabClass(isActive && !isExploreOpen)}
                    >
                        <item.icon className="h-5 w-5" />
                        <span className="text-[10px] font-bold uppercase tracking-tight">{item.label}</span>
                    </NavLink>
                ))}
                {navItems.length > 0 && (
                    <button
                        type="button"
                        onClick={() => setIsExploreOpen((open) => !open)}
                        aria-expanded={isExploreOpen}
                        className={tabClass(isExploreOpen || isOnExplorePage)}
                    >
                        <LayoutGrid className="h-5 w-5" />
                        <span className="text-[10px] font-bold uppercase tracking-tight">Explore</span>
                    </button>
                )}
            </div>
        </>
    );
};

export default BottomNav;
