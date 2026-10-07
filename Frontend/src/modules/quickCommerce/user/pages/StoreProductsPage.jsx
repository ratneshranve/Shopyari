import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ChevronLeft, Search, Star } from "lucide-react";
import { customerApi } from "../services/customerApi";
import ProductCard from "../components/shared/ProductCard";
import ProductDetailSheet from "../components/shared/ProductDetailSheet";
import MiniCart from "../components/shared/MiniCart";
import { useProductDetail } from "../context/ProductDetailContext";
import { getQuickSellersPath } from "../utils/routes";
import {
  getQuickZoneContext,
  setQuickSelectedStoreId,
} from "../hooks/useQuickHomeData";
import { useLocation as useAppLocation } from "../context/LocationContext";
import { buildQuickZoneCatalogParams } from "../utils/zoneCatalogParams";
import { resolveShopOpenState } from "../utils/shopOpenStatus";
import { resolveQuickImageUrl } from "../utils/image";
import { formatOpeningHoursAMPM } from "@shared/utils/timeFormat";
import { cn } from "@/lib/utils";

const ALL_ICON = "https://cdn-icons-png.flaticon.com/128/2321/2321831.png";
const CATEGORY_FALLBACK_ICON = "https://cdn-icons-png.flaticon.com/128/2321/2321801.png";
const STORE_FALLBACK_IMAGE = "https://images.unsplash.com/photo-1578916171728-46686eac8d58?auto=format&fit=crop&w=300&q=80";

const idOf = (value) => String(value?._id || value?.id || value || "");

const formatProduct = (p) => ({
  ...p,
  id: p._id,
  image:
    p.mainImage ||
    p.image ||
    "https://images.unsplash.com/photo-1550989460-0adf9ea622e2",
  price: Number(p.salePrice || 0) > 0 ? Number(p.salePrice) : Number(p.price || 0),
  originalPrice: Number(p.originalPrice || p.mrp || p.price || p.salePrice || 0),
  weight: p.weight || "1 unit",
  deliveryTime: "8-15 mins",
});

// Same sidebar button as the category page
const SidebarCategoryButton = React.memo(function SidebarCategoryButton({ cat, isSelected, onSelect }) {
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
      {cat.count != null && (
        <span className="text-[9.5px] text-slate-400">{cat.count}</span>
      )}
    </button>
  );
});

/**
 * Seller storefront: all of this seller's items in a grid, with a sidebar of the
 * main categories this seller actually sells. Selecting one filters the grid.
 */
export default function StoreProductsPage() {
  const { storeId } = useParams();
  const [searchParams] = useSearchParams();
  const categoryIdFromQuery = searchParams.get("categoryId") || "";
  const navigate = useNavigate();
  const { currentLocation } = useAppLocation();
  const { isOpen: isProductDetailOpen } = useProductDetail();
  const fetchSeqRef = useRef(0);

  const [store, setStore] = useState(null);
  const [products, setProducts] = useState([]);
  const [categoryById, setCategoryById] = useState({});
  const [selectedCategory, setSelectedCategory] = useState(categoryIdFromQuery || "all");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setSelectedCategory(categoryIdFromQuery || "all");
  }, [storeId, categoryIdFromQuery]);

  const load = useCallback(async () => {
    if (!storeId) return;
    const seq = ++fetchSeqRef.current;
    const isStale = () => seq !== fetchSeqRef.current;

    setIsLoading(true);
    setQuickSelectedStoreId(storeId);
    try {
      const zoneId = getQuickZoneContext()?.zoneId || null;
      const productParams = buildQuickZoneCatalogParams(currentLocation, {
        ...(zoneId ? { zoneId } : {}),
        sellerId: storeId,
        limit: 100,
      });

      const [storeRes, productsRes, catRes] = await Promise.all([
        customerApi.getStoreDetails(storeId),
        customerApi.getProducts(productParams),
        customerApi.getCategories({ tree: true }).catch(() => null),
      ]);
      if (isStale()) return;

      if (storeRes?.data?.success) {
        setStore(storeRes.data.result || null);
      }

      if (catRes?.data?.success) {
        const map = {};
        let order = 0;
        const flatten = (items = []) => {
          items.forEach((item) => {
            map[String(item._id)] = { ...item, order: order++ };
            if (item.children?.length) flatten(item.children);
          });
        };
        const results = catRes.data.results || catRes.data.result || [];
        flatten(Array.isArray(results) ? results : []);
        setCategoryById(map);
      }

      if (productsRes?.data?.success) {
        const raw = productsRes.data.result;
        const items = Array.isArray(raw?.items)
          ? raw.items
          : Array.isArray(raw)
            ? raw
            : Array.isArray(productsRes.data.results)
              ? productsRes.data.results
              : [];
        setProducts(items.map(formatProduct));
      } else {
        setProducts([]);
      }
    } catch (error) {
      if (isStale()) return;
      if (import.meta.env?.DEV) console.error("Store products load failed", error);
      setProducts([]);
    } finally {
      if (!isStale()) setIsLoading(false);
    }
  }, [storeId, currentLocation?.latitude, currentLocation?.longitude]);

  useEffect(() => {
    load();
  }, [load]);

  // Main category of a product: categoryId, unless that points at a header (legacy) → subcategoryId.
  const productMainCategoryId = useCallback((p) => {
    const catId = idOf(p.categoryId);
    const cat = categoryById[catId];
    if (cat && String(cat.type || "") === "header" && p.subcategoryId) return idOf(p.subcategoryId);
    return catId || idOf(p.subcategoryId);
  }, [categoryById]);

  // Sidebar: only categories this seller has items in, in catalog order.
  const sidebarCategories = useMemo(() => {
    const counts = new Map();
    products.forEach((p) => {
      const id = productMainCategoryId(p);
      if (id) counts.set(id, (counts.get(id) || 0) + 1);
    });
    const list = [...counts.entries()]
      .map(([id, count]) => {
        const cat = categoryById[id];
        return {
          id,
          name: cat?.name || "Other",
          icon: resolveQuickImageUrl(cat?.image) || cat?.image || CATEGORY_FALLBACK_ICON,
          count,
          order: cat?.order ?? Number.MAX_SAFE_INTEGER,
        };
      })
      .sort((a, b) => a.order - b.order);
    return [{ id: "all", name: "All", icon: ALL_ICON, count: products.length }, ...list];
  }, [products, categoryById, productMainCategoryId]);

  // If the preselected category has no items for this seller, fall back to All.
  useEffect(() => {
    if (isLoading || selectedCategory === "all") return;
    if (!sidebarCategories.some((c) => c.id === selectedCategory)) setSelectedCategory("all");
  }, [isLoading, selectedCategory, sidebarCategories]);

  const filteredProducts = useMemo(
    () => (selectedCategory === "all"
      ? products
      : products.filter((p) => productMainCategoryId(p) === selectedCategory)),
    [products, selectedCategory, productMainCategoryId],
  );

  const shopOpen = resolveShopOpenState(store);
  const storeName = store?.shopName || store?.name || "Store";
  const storeImage = resolveQuickImageUrl(store?.shopImage || store?.image) || store?.shopImage || store?.image || STORE_FALLBACK_IMAGE;
  const storeAddress = store?.address || store?.location?.formattedAddress || "";
  const selectedName = sidebarCategories.find((c) => c.id === selectedCategory)?.name || "All";

  const handleBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate(getQuickSellersPath());
  };

  return (
    <div className="flex min-h-screen flex-col bg-white font-sans dark:bg-background">
      <div className="mx-auto flex w-full max-w-[1920px] flex-1 flex-col">
        {/* Store header */}
        <header
          className={cn(
            "sticky top-0 z-30 px-3 pb-3 pt-2.5 shadow-[0_6px_18px_rgba(15,23,42,0.10)]",
            isProductDetailOpen && "hidden md:block",
          )}
          style={{ backgroundImage: "linear-gradient(180deg, #FE5502 0%, #FF7A2F 100%)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <button
              onClick={handleBack}
              aria-label="Go back"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 transition-colors hover:bg-white/25"
            >
              <ChevronLeft size={20} className="text-white" strokeWidth={2.4} />
            </button>
            <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-white/80">Seller Store</span>
            <button
              onClick={() => navigate("/quick/search")}
              aria-label="Search"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 transition-colors hover:bg-white/25"
            >
              <Search size={18} className="text-white" strokeWidth={2.4} />
            </button>
          </div>

          <div className={cn("mt-2 flex items-center gap-3", !shopOpen.isOpen && store && "grayscale")}>
            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-white p-0.5 shadow-[0_6px_16px_rgba(0,0,0,0.12)]">
              <img src={storeImage} alt={storeName} className="h-full w-full rounded-[10px] object-cover" />
            </div>
            <div className="min-w-0 flex-1 text-white">
              <div className="flex min-w-0 items-center gap-1.5">
                <h1 className="truncate text-[16px] font-semibold leading-tight">{storeName}</h1>
                {store && (
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide",
                      shopOpen.isOpen ? "bg-white text-[#0c831f]" : "bg-slate-800 text-white",
                    )}
                  >
                    {shopOpen.isOpen ? "Open" : "Closed"}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-white/90">
                {Number(store?.rating) > 0 && (
                  <span className="flex shrink-0 items-center gap-0.5">
                    <Star size={11} className="fill-white" /> {Number(store.rating).toFixed(1)}
                  </span>
                )}
                {shopOpen.openingHours && (
                  <span className="shrink-0">{formatOpeningHoursAMPM(shopOpen.openingHours)}</span>
                )}
                {storeAddress && <span className="truncate">· {storeAddress}</span>}
              </div>
            </div>
          </div>
        </header>

        <div className="relative flex flex-1 items-start">
          {/* Main categories sold by this seller */}
          <aside className="sticky top-[110px] flex h-[calc(100vh-110px)] w-[78px] shrink-0 flex-col overflow-y-auto border-r border-gray-100 bg-white pb-32 hide-scrollbar dark:border-white/5 dark:bg-card md:w-28">
            {sidebarCategories.map((cat) => (
              <SidebarCategoryButton
                key={cat.id}
                cat={cat}
                isSelected={selectedCategory === cat.id}
                onSelect={setSelectedCategory}
              />
            ))}
          </aside>

          <main className="min-h-[calc(100vh-110px)] min-w-0 flex-1 bg-[#F7F8FA] px-2.5 pb-24 pt-2.5 dark:bg-background">
            <div className="mb-2.5 flex items-center justify-between gap-2 px-0.5">
              <h2 className="truncate text-[14px] font-semibold text-slate-800">{selectedName}</h2>
              <span className="shrink-0 text-[11px] font-normal text-slate-400">
                {filteredProducts.length} items
              </span>
            </div>

            {store && !shopOpen.isOpen && (
              <div className="mb-3 rounded-xl border border-slate-300 bg-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-700">
                <span className="mr-2 inline-flex rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-white">
                  Shop off
                </span>
                You can browse products, but ordering resumes during open hours
                {shopOpen.openingHours ? ` (${formatOpeningHoursAMPM(shopOpen.openingHours)})` : ""}.
              </div>
            )}

            {isLoading ? (
              <div className="py-20 text-center text-[13px] font-normal text-gray-400">Loading...</div>
            ) : (
              <div className={cn(
                "grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 md:gap-4 lg:grid-cols-5 lg:gap-6 xl:grid-cols-6",
                !shopOpen.isOpen && "opacity-90",
              )}>
                {filteredProducts.map((product) => (
                  <ProductCard
                    key={product.id || product._id}
                    compact={true}
                    product={{
                      ...product,
                      isShopOpen: shopOpen.isOpen,
                      shopOpeningHours: shopOpen.openingHours,
                      seller: {
                        ...(product.seller || {}),
                        isOpen: shopOpen.isOpen,
                        openingHours: shopOpen.openingHours,
                      },
                    }}
                  />
                ))}
                {filteredProducts.length === 0 && (
                  <div className="col-span-full py-20 text-center">
                    <p className="text-[13px] font-normal text-gray-400">
                      {products.length === 0
                        ? "No products available in this store yet."
                        : "No products in this category for this store."}
                    </p>
                  </div>
                )}
              </div>
            )}
          </main>
        </div>

        <MiniCart />
        {isProductDetailOpen ? <ProductDetailSheet /> : null}
      </div>
      <style dangerouslySetInnerHTML={{ __html: `.hide-scrollbar::-webkit-scrollbar{display:none}.hide-scrollbar{-ms-overflow-style:none;scrollbar-width:none}` }} />
    </div>
  );
}
