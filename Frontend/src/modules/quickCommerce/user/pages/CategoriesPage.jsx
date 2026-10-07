import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    Search,
    Mic,
    ChevronRight,
    Croissant,
    Monitor,
    Shirt,
    ShoppingCart,
    CookingPot,
    Sparkles,
    Baby,
    PawPrint,
    Dumbbell,
    BookOpen,
    HeartPulse,
    Carrot,
    LayoutGrid,
} from 'lucide-react';
import { customerApi } from '../services/customerApi';
import { motion, AnimatePresence } from 'framer-motion';

const BRAND_ORANGE = '#FE5502';

// Section tints cycle per header category: soft background, accent icon, image circle tint.
const GROUP_THEMES = [
    { bg: '#FFF4EC', accent: '#FE5502', circle: '#FFE4D1' },
    { bg: '#EDF5FF', accent: '#1D7CF2', circle: '#DCEBFF' },
    { bg: '#FFF0F3', accent: '#EF3B5B', circle: '#FFDDE4' },
    { bg: '#EEF9F1', accent: '#16A34A', circle: '#D6F2DF' },
    { bg: '#F4F0FF', accent: '#7C3AED', circle: '#E6DDFF' },
    { bg: '#FFF9E8', accent: '#E8A10C', circle: '#FFEDBA' },
];

// Keyword → icon + tagline for header categories. First matching keyword wins.
const GROUP_META = [
    { keys: ['bakery', 'bread', 'cake'], Icon: Croissant, tagline: 'Freshly Baked, Everyday' },
    { keys: ['electronic', 'gadget', 'mobile'], Icon: Monitor, tagline: 'Latest Gadgets & Accessories' },
    { keys: ['fashion', 'cloth', 'apparel'], Icon: Shirt, tagline: 'Trendy Styles for Everyone' },
    { keys: ['vegetable', 'fruit'], Icon: Carrot, tagline: 'Farm Fresh, Daily' },
    { keys: ['grocery', 'grocer', 'essential'], Icon: ShoppingCart, tagline: 'Daily Essentials at Best Prices' },
    { keys: ['home', 'kitchen'], Icon: CookingPot, tagline: 'Everything for Your Home' },
    { keys: ['beauty', 'cosmetic', 'personal'], Icon: Sparkles, tagline: 'Look Good, Feel Good' },
    { keys: ['baby', 'kid'], Icon: Baby, tagline: 'Care for Your Little Ones' },
    { keys: ['pet'], Icon: PawPrint, tagline: 'Everything Your Pet Needs' },
    { keys: ['sport', 'fitness'], Icon: Dumbbell, tagline: 'Gear Up & Get Moving' },
    { keys: ['book', 'stationer', 'office'], Icon: BookOpen, tagline: 'Read, Write & Work' },
    { keys: ['health', 'pharma', 'medic'], Icon: HeartPulse, tagline: 'Health & Wellness' },
];

const getGroupMeta = (title = '', count = 0) => {
    const name = title.toLowerCase();
    const match = GROUP_META.find((meta) => meta.keys.some((key) => name.includes(key)));
    return match || { Icon: LayoutGrid, tagline: `Explore ${count} categories` };
};

const FALLBACK_IMAGE = 'https://cdn.grofers.com/cdn-cgi/image/f=auto,fit=scale-down,q=70,metadata=none,w=270/layout-engine/2022-11/Slice-1_9.png';

const CategoryTile = React.memo(function CategoryTile({ category, circleColor }) {
    return (
        <Link
            to={`/quick/categories/${category.id}`}
            className="flex flex-col items-center rounded-2xl bg-white px-1 pb-2 pt-1.5 shadow-[0_4px_12px_rgba(15,23,42,0.06)] transition-transform active:scale-95"
        >
            <div
                className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-full"
                style={{ backgroundColor: circleColor }}
            >
                <img
                    src={category.image}
                    alt={category.name}
                    loading="lazy"
                    className="h-[86%] w-[86%] object-contain mix-blend-multiply"
                />
            </div>
            <span className="mt-1.5 line-clamp-2 min-h-[26px] w-full text-center text-[10.5px] font-medium leading-[1.25] text-slate-800 md:text-[12px]">
                {category.name}
            </span>
        </Link>
    );
});

const CategoriesHeader = () => {
    const navigate = useNavigate();
    const goSearch = () => navigate('/quick/search');

    return (
        <div
            className="relative overflow-hidden rounded-b-[28px] px-4 pb-5 pt-5 shadow-[0_8px_20px_rgba(254,85,2,0.18)]"
            style={{ backgroundImage: 'linear-gradient(180deg, #FE5502 0%, #FF7A2F 55%, #FFA765 100%)' }}
        >
            <div className="pointer-events-none absolute -right-8 -top-10 h-40 w-40 rounded-full bg-white/10" />

            <div className="relative mx-auto max-w-[1400px]">
                <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => navigate(-1)}
                            className="hidden h-8 w-8 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 md:flex"
                            aria-label="Go back"
                        >
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M19 12H5M12 19l-7-7 7-7" />
                            </svg>
                        </button>
                        <div>
                            <h1 className="text-[24px] font-bold uppercase leading-none tracking-wide text-white">
                                My Category
                            </h1>
                            <p className="mt-1.5 text-[13px] font-normal text-white/90">Shop Everything You Need</p>
                        </div>
                    </div>

                    {/* Decorative basket */}
                    <div className="pointer-events-none relative -mr-1 -mt-2 h-[64px] w-[96px] select-none" aria-hidden="true">
                        <span className="absolute bottom-0 right-2 text-[50px] leading-none drop-shadow-[0_6px_8px_rgba(0,0,0,0.18)]">🧺</span>
                        <span className="absolute right-12 top-0 text-[22px] leading-none">🥦</span>
                        <span className="absolute right-6 top-[-4px] text-[22px] leading-none">🥖</span>
                        <span className="absolute right-0 top-2 text-[20px] leading-none">🥛</span>
                    </div>
                </div>

                <div
                    onClick={goSearch}
                    className="mt-4 flex h-[46px] cursor-pointer items-center rounded-full bg-white pl-4 pr-1.5 shadow-[0_6px_16px_rgba(0,0,0,0.10)]"
                >
                    <Search className="h-5 w-5 shrink-0" color={BRAND_ORANGE} strokeWidth={2.4} />
                    <span className="flex-1 truncate pl-3 text-[14px] text-slate-400">Search for bread, milk, eggs...</span>
                    <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-[#FFEBDD]">
                        <Mic className="h-[17px] w-[17px]" color={BRAND_ORANGE} strokeWidth={2.4} />
                    </span>
                </div>
            </div>
        </div>
    );
};

const CategoriesPage = () => {
    const [groups, setGroups] = useState([]);
    const [isLoading, setIsLoading] = useState(true);

    const fetchCategories = useCallback(async () => {
        setIsLoading(true);
        try {
            const res = await customerApi.getCategories({ tree: true });
            if (res.data.success) {
                const results = res.data.results || res.data.result || [];
                const allCategories = Array.isArray(results) ? results : [];
                const headers = allCategories.filter(
                    (cat) => !cat.parentId || (cat.children && cat.children.length > 0),
                );
                const formattedGroups = headers
                    .filter((header) => (header.name || '').trim().toLowerCase() !== 'all')
                    .map((header, idx) => {
                        const subs = header.children && header.children.length > 0
                            ? header.children
                            : allCategories.filter((cat) => cat.parentId === header._id);
                        if (subs.length === 0) return null;
                        return {
                            id: header._id || idx,
                            title: header.name,
                            categories: subs.map((cat, cIdx) => ({
                                id: cat._id || `${idx}-${cIdx}`,
                                name: cat.name,
                                image: cat.image || FALLBACK_IMAGE,
                            })),
                        };
                    })
                    .filter(Boolean);

                setGroups(formattedGroups);
            }
        } catch (error) {
            console.error("Error fetching categories:", error);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchCategories();
    }, [fetchCategories]);

    return (
        <div className="min-h-screen bg-[#F7F8FA] transition-colors duration-500">
            <CategoriesHeader />
            <div className="mx-auto max-w-[1400px] px-3 pb-24 pt-4">
                <AnimatePresence mode="wait">
                    {isLoading ? (
                        <motion.div
                            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                            className="flex h-64 items-center justify-center"
                        >
                            <div className="h-12 w-12 animate-spin rounded-full border-4 border-[#FE5502] border-t-transparent" />
                        </motion.div>
                    ) : (
                        <div className="space-y-4">
                            {groups.map((group, groupIdx) => {
                                const theme = GROUP_THEMES[groupIdx % GROUP_THEMES.length];
                                const { Icon, tagline } = getGroupMeta(group.title, group.categories.length);
                                return (
                                    <motion.section
                                        key={group.id}
                                        initial={{ opacity: 0, y: 16 }}
                                        whileInView={{ opacity: 1, y: 0 }}
                                        viewport={{ once: true }}
                                        transition={{ delay: Math.min(groupIdx, 4) * 0.06 }}
                                        className="rounded-[24px] px-2.5 pb-3 pt-3"
                                        style={{ backgroundColor: theme.bg }}
                                    >
                                        <div className="mb-3 flex items-center justify-between gap-2 px-1">
                                            <div className="flex min-w-0 items-center gap-2.5">
                                                <span
                                                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white shadow-[0_6px_12px_rgba(0,0,0,0.12)]"
                                                    style={{ backgroundColor: theme.accent }}
                                                >
                                                    <Icon size={22} strokeWidth={2.2} />
                                                </span>
                                                <div className="min-w-0">
                                                    <h2 className="truncate text-[17px] font-bold uppercase leading-tight tracking-wide text-slate-900">
                                                        {group.title}
                                                    </h2>
                                                    <p className="truncate text-[12px] font-normal text-slate-500">{tagline}</p>
                                                </div>
                                            </div>
                                            <Link
                                                to={`/quick/categories/${group.id}`}
                                                className="flex shrink-0 items-center gap-0.5 rounded-full bg-white px-3 py-1.5 text-[12.5px] font-medium shadow-[0_3px_10px_rgba(15,23,42,0.08)]"
                                                style={{ color: theme.accent }}
                                            >
                                                See all <ChevronRight size={15} strokeWidth={2.4} />
                                            </Link>
                                        </div>
                                        <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-6 md:grid-cols-8 md:gap-3 lg:grid-cols-10">
                                            {group.categories.map((category) => (
                                                <CategoryTile key={category.id} category={category} circleColor={theme.circle} />
                                            ))}
                                        </div>
                                    </motion.section>
                                );
                            })}
                        </div>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
};

export default CategoriesPage;
