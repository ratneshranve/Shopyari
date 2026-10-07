
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import ProductCard from '../components/shared/ProductCard';
import { resolveHeaderFromCategoryTree } from '../utils/productVariant';
import ProductDetailSheet from '../components/shared/ProductDetailSheet';
import { useProductDetail } from '../context/ProductDetailContext';
import { customerApi } from '../services/customerApi';
import MiniCart from '../components/shared/MiniCart';
import { useLocation as useAppLocation } from '../context/LocationContext';
import { getQuickZoneContext } from '../hooks/useQuickHomeData';
import { buildQuickZoneCatalogParams, hasQuickZoneScope } from '../utils/zoneCatalogParams';
import { resolveShopOpenState } from '../utils/shopOpenStatus';
import { formatOpeningHoursAMPM } from '@shared/utils/timeFormat';

const QUICK_THEME_STORAGE_KEY = "food.quick.headerColor";
const QUICK_HEADER_RETURN_STORAGE_KEY = "food.quick.headerReturn";
const FALLBACK_HEADER_COLOR = "#FE5502";
const ALL_ICON = 'https://cdn-icons-png.flaticon.com/128/2321/2321831.png';
const CATEGORY_FALLBACK_ICON = 'https://cdn-icons-png.flaticon.com/128/2321/2321801.png';
const PRODUCT_FETCH_LIMIT = 100;

const idOf = (value) => String(value?._id || value?.id || value || '');

// Sidebar button extracted to avoid re-rendering entire sidebar
// when only the selected category changes
const SubCategoryButton = React.memo(function SubCategoryButton({ cat, isSelected, onSelect }) {
    return (
        <button
            onClick={() => onSelect(cat.id)}
            title={cat.name}
            className={cn(
                "relative flex w-full flex-col items-center gap-1 px-1 py-2.5 transition-colors",
                isSelected ? "bg-[#FFF4EC] dark:bg-orange-950/20" : "hover:bg-gray-50 dark:hover:bg-white/5",
            )}
        >
            {isSelected && (
                <span className="absolute right-0 top-2 bottom-2 w-[3px] rounded-l-full bg-[#FE5502]" />
            )}
            <div className={cn(
                "flex h-11 w-11 items-center justify-center overflow-hidden rounded-full p-1.5 transition-all duration-300",
                isSelected ? "bg-white shadow-[0_4px_10px_rgba(254,85,2,0.18)]" : "bg-[#F4F5F7] opacity-80",
            )}>
                <img src={cat.icon} alt={cat.name} loading="lazy" className="h-full w-full object-contain" />
            </div>
            <span className={cn(
                "line-clamp-2 w-full break-words px-0.5 text-center text-[10.5px] leading-[1.2]",
                isSelected ? "font-semibold text-[#FE5502]" : "font-normal text-slate-600",
            )}>
                {cat.name}
            </span>
        </button>
    );
});

/**
 * Header → Main Category → products (all zone sellers, no store step).
 * Products for the whole header are loaded once; the sidebar filters locally.
 */
const CategoryProductsPage = () => {
    const { categoryId: catId } = useParams();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const headerIdFromQuery = searchParams.get('headerId') || '';
    const { currentLocation } = useAppLocation();
    const { isOpen: isProductDetailOpen } = useProductDetail();
    const fetchSeqRef = useRef(0);

    const [category, setCategory] = useState(null);
    const [subCategories, setSubCategories] = useState([{ id: 'all', name: 'All', icon: ALL_ICON }]);
    const [selectedSubCategory, setSelectedSubCategory] = useState('all');
    const [products, setProducts] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [headerTheme, setHeaderTheme] = useState(FALLBACK_HEADER_COLOR);

    const mapProductForUi = useCallback((p) => ({
        ...p,
        id: p._id,
        image: p.mainImage || p.image || "https://images.unsplash.com/photo-1550989460-0adf9ea622e2",
        price: p.salePrice || p.price,
        originalPrice: p.price,
        weight: p.weight || "1 unit",
        deliveryTime: "8-15 mins",
    }), []);

    useEffect(() => {
        if (typeof window === "undefined") return;
        const storedTheme = window.sessionStorage.getItem(QUICK_THEME_STORAGE_KEY);
        if (storedTheme && /^#[0-9a-fA-F]{6}$/.test(storedTheme)) { setHeaderTheme(storedTheme); return; }
        const storedHeaderReturn = window.sessionStorage.getItem(QUICK_HEADER_RETURN_STORAGE_KEY);
        if (storedHeaderReturn) {
            try {
                const parsed = JSON.parse(storedHeaderReturn);
                if (parsed?.color && /^#[0-9a-fA-F]{6}$/.test(parsed.color)) setHeaderTheme(parsed.color);
            } catch { /* ignore */ }
        }
    }, []);

    const fetchData = useCallback(async () => {
        const seq = ++fetchSeqRef.current;
        const isStale = () => seq !== fetchSeqRef.current;

        setIsLoading(true);
        try {
            const catRes = await customerApi.getCategories({ tree: true });
            if (isStale()) return;

            const fullMap = {};
            let headerId = headerIdFromQuery || '';
            let initialSelection = 'all';

            if (catRes.data.success) {
                const results = catRes.data.results || catRes.data.result || [];
                const flatten = (items) => {
                    items.forEach((item) => {
                        fullMap[item._id] = item;
                        if (item.children?.length > 0) flatten(item.children);
                    });
                };
                flatten(Array.isArray(results) ? results : []);

                const currentCat = fullMap[catId];
                if (currentCat) {
                    setCategory(currentCat);
                    const isHeader = String(currentCat.type || '') === 'header';
                    const headerNode = isHeader ? currentCat : resolveHeaderFromCategoryTree(catId, fullMap);
                    headerId = idOf(headerNode) || headerId;
                    if (!isHeader) initialSelection = String(catId);

                    let mains = headerNode?.children || [];
                    if (mains.length === 0 && headerId) {
                        mains = Object.values(fullMap).filter(
                            (c) => idOf(c.parentId) === headerId && String(c.type || 'category') !== 'header',
                        );
                    }
                    setSubCategories([
                        { id: 'all', name: 'All', icon: ALL_ICON },
                        ...mains.map((s) => ({
                            id: String(s._id),
                            name: s.name,
                            icon: s.image || CATEGORY_FALLBACK_ICON,
                        })),
                    ]);
                }
            }
            setSelectedSubCategory(initialSelection);

            const zoneId = getQuickZoneContext()?.zoneId || null;
            // Never fetch unscoped catalog — wait for zone session or lat/lng.
            if (!hasQuickZoneScope(currentLocation, zoneId)) {
                setProducts([]);
                return;
            }

            const params = buildQuickZoneCatalogParams(currentLocation, {
                ...(zoneId ? { zoneId } : {}),
                limit: PRODUCT_FETCH_LIMIT,
            });
            if (headerId) params.headerId = headerId;
            else params.categoryId = catId;

            const prodRes = await customerApi.getProducts(params);
            if (isStale()) return;
            if (prodRes?.data?.success) {
                const rawResult = prodRes.data.result;
                const dbProds = Array.isArray(prodRes.data.results)
                    ? prodRes.data.results
                    : Array.isArray(rawResult?.items) ? rawResult.items
                        : Array.isArray(rawResult) ? rawResult : [];
                setProducts(dbProds.map(mapProductForUi));
            } else {
                setProducts([]);
            }
        } catch (error) {
            if (isStale()) return;
            console.error("Error fetching category data:", error);
            setProducts([]);
        } finally {
            if (!isStale()) setIsLoading(false);
        }
    }, [catId, headerIdFromQuery, currentLocation?.latitude, currentLocation?.longitude, mapProductForUi]);
    // ↑ Using specific lat/lng instead of the whole currentLocation object —
    //   prevents refetch when only city/state change (which don't affect product results)

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const filteredProducts = useMemo(
        () => (selectedSubCategory === 'all'
            ? products
            : products.filter((p) =>
                idOf(p.categoryId) === selectedSubCategory ||
                idOf(p.subcategoryId) === selectedSubCategory,
            )),
        [products, selectedSubCategory],
    );

    const shopState = useMemo(
        () => (filteredProducts[0] ? resolveShopOpenState(filteredProducts[0]) : { isOpen: true }),
        [filteredProducts],
    );

    return (
        <div className="flex min-h-screen flex-col bg-white dark:bg-background font-sans pt-0 transition-colors duration-500">
            <div className="mx-auto flex w-full max-w-[1920px] flex-1 flex-col">
                <header
                    className={cn(
                        "sticky top-0 z-30 flex h-[56px] items-center justify-between gap-3 px-3 shadow-[0_6px_18px_rgba(15,23,42,0.10)]",
                        isProductDetailOpen && "hidden md:flex",
                    )}
                    style={{ backgroundImage: `linear-gradient(180deg, ${headerTheme} 0%, ${headerTheme}F2 100%)` }}
                >
                    <div className="flex min-w-0 items-center gap-2.5">
                        <button
                            onClick={() => navigate(-1)}
                            aria-label="Go back"
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 transition-colors hover:bg-white/25"
                        >
                            <ChevronLeft size={20} className="text-white" strokeWidth={2.4} />
                        </button>
                        <div className="flex min-w-0 flex-col">
                            <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-white/80">Quick Category</span>
                            <h1 className="truncate text-[16px] font-semibold leading-tight text-white">{category?.name || catId}</h1>
                        </div>
                    </div>
                    <button
                        onClick={() => navigate('/quick/search')}
                        aria-label="Search"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 transition-colors hover:bg-white/25"
                    >
                        <Search size={18} className="text-white" strokeWidth={2.4} />
                    </button>
                </header>

                <div className="flex flex-1 relative items-start">
                    <aside className="sticky top-[56px] flex h-[calc(100vh-56px)] w-[78px] shrink-0 flex-col overflow-y-auto border-r border-gray-100 bg-white pb-32 transition-colors hide-scrollbar dark:border-white/5 dark:bg-card md:w-28">
                        {subCategories.map((cat) => (
                            <SubCategoryButton
                                key={cat.id}
                                cat={cat}
                                isSelected={selectedSubCategory === cat.id}
                                onSelect={setSelectedSubCategory}
                            />
                        ))}
                    </aside>

                    <main className="min-h-[calc(100vh-56px)] min-w-0 flex-1 bg-[#F7F8FA] px-2.5 pt-2.5 pb-24 transition-colors dark:bg-background">
                        <div className="mb-2.5 flex items-center justify-between gap-2 px-0.5">
                            <h2 className="truncate text-[14px] font-semibold text-slate-800">
                                {subCategories.find((c) => c.id === selectedSubCategory)?.name || 'All'}
                            </h2>
                            <span className="shrink-0 text-[11px] font-normal text-slate-400">
                                {filteredProducts.length} items
                            </span>
                        </div>
                        {!shopState.isOpen && (
                            <div className="mb-3 rounded-xl border border-slate-300 bg-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-700">
                                <span className="mr-2 inline-flex rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-white">
                                    Shop off
                                </span>
                                Products are visible, but ordering is paused until the shop is open
                                {shopState.openingHours
                                    ? ` (${formatOpeningHoursAMPM(shopState.openingHours)})`
                                    : ""}
                                .
                            </div>
                        )}
                        {isLoading ? (
                            <div className="py-20 text-center text-[13px] font-normal text-gray-400">Loading...</div>
                        ) : (
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 md:gap-4 lg:grid-cols-5 lg:gap-6 xl:grid-cols-6">
                                {filteredProducts.map((product) => (
                                    <ProductCard key={product.id} product={product} compact={true} />
                                ))}
                                {filteredProducts.length === 0 && (
                                    <div className="col-span-full py-20 text-center">
                                        <p className="text-[13px] font-normal text-gray-400">No products found in this category</p>
                                    </div>
                                )}
                            </div>
                        )}
                    </main>
                </div>

                <MiniCart />
                <ProductDetailSheet />
            </div>
            <style dangerouslySetInnerHTML={{ __html: `.hide-scrollbar::-webkit-scrollbar{display:none}.hide-scrollbar{-ms-overflow-style:none;scrollbar-width:none}` }} />
        </div>
    );
};

export default CategoryProductsPage;
