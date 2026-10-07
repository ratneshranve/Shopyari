import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, MapPin, Store } from 'lucide-react';
import { customerApi } from '../services/customerApi';
import StoreCard from '../components/shared/StoreCard';
import { useLocation as useAppLocation } from '../context/LocationContext';
import { getQuickZoneContext, setQuickSelectedStoreId } from '../hooks/useQuickHomeData';
import { buildQuickZoneCatalogParams, hasQuickZoneScope } from '../utils/zoneCatalogParams';
import { getQuickStorePath } from '../utils/routes';

const PAGE_SIZE = 12;

/** All sellers delivering to the user's current location (zone-scoped). */
const NearbySellersPage = () => {
    const navigate = useNavigate();
    const { currentLocation, isFetchingLocation } = useAppLocation();
    const fetchSeqRef = useRef(0);

    const [shops, setShops] = useState([]);
    const [pagination, setPagination] = useState(null);
    const [zoneName, setZoneName] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const [isLoadingMore, setIsLoadingMore] = useState(false);
    const [noZone, setNoZone] = useState(false);

    const buildParams = useCallback((page) => {
        const zoneId = getQuickZoneContext()?.zoneId || null;
        return buildQuickZoneCatalogParams(currentLocation, {
            ...(zoneId ? { zoneId } : {}),
            page,
            limit: PAGE_SIZE,
        });
    }, [currentLocation?.latitude, currentLocation?.longitude]);

    const fetchPage = useCallback(async (page) => {
        const res = await customerApi.getStores(buildParams(page));
        if (!res?.data?.success) return null;
        const result = res.data.result || {};
        return {
            list: Array.isArray(result.shops) ? result.shops : [],
            pagination: result.pagination || null,
            zoneName: result.zoneName || '',
            hasZone: Boolean(result.zoneId || result.zoneType),
        };
    }, [buildParams]);

    useEffect(() => {
        const seq = ++fetchSeqRef.current;
        const isStale = () => seq !== fetchSeqRef.current;

        const load = async () => {
            if (!hasQuickZoneScope(currentLocation, getQuickZoneContext()?.zoneId)) {
                setShops([]);
                setPagination(null);
                setNoZone(true);
                setIsLoading(false);
                return;
            }
            setIsLoading(true);
            try {
                const data = await fetchPage(1);
                if (isStale()) return;
                setShops(data?.list || []);
                setPagination(data?.pagination || null);
                setZoneName(data?.zoneName || '');
                setNoZone(!data?.hasZone);
            } catch {
                if (isStale()) return;
                setShops([]);
                setPagination(null);
            } finally {
                if (!isStale()) setIsLoading(false);
            }
        };
        load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fetchPage, currentLocation?.latitude, currentLocation?.longitude]);

    const loadMore = useCallback(async () => {
        if (!pagination?.hasNext || isLoadingMore) return;
        setIsLoadingMore(true);
        try {
            const data = await fetchPage(Number(pagination.page || 1) + 1);
            if (!data) return;
            setShops((prev) => {
                const seen = new Set(prev.map((s) => String(s._id || s.id)));
                return [...prev, ...data.list.filter((s) => !seen.has(String(s._id || s.id)))];
            });
            setPagination(data.pagination);
        } catch {
            /* keep current list */
        } finally {
            setIsLoadingMore(false);
        }
    }, [pagination, isLoadingMore, fetchPage]);

    const openStore = useCallback((shop) => {
        const id = shop?._id || shop?.id;
        if (!id) return;
        setQuickSelectedStoreId(id);
        navigate(getQuickStorePath(id));
    }, [navigate]);

    const total = pagination?.total ?? shops.length;

    return (
        <div className="min-h-screen bg-[#F7F8FA] pb-28">
            <div
                className="relative overflow-hidden rounded-b-[28px] px-4 pb-5 pt-5 shadow-[0_8px_20px_rgba(254,85,2,0.18)]"
                style={{ backgroundImage: 'linear-gradient(180deg, #FE5502 0%, #FF7A2F 55%, #FFA765 100%)' }}
            >
                <div className="pointer-events-none absolute -right-8 -top-10 h-40 w-40 rounded-full bg-white/10" />
                <div className="relative mx-auto flex max-w-[1400px] items-center gap-2">
                    <button
                        onClick={() => navigate(-1)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
                        aria-label="Go back"
                    >
                        <ChevronLeft size={20} strokeWidth={2.4} />
                    </button>
                    <div className="min-w-0">
                        <h1 className="text-[22px] font-bold uppercase leading-none tracking-wide text-white">
                            Nearby Sellers
                        </h1>
                        <p className="mt-1.5 flex items-center gap-1 truncate text-[13px] font-normal text-white/90">
                            <MapPin size={13} strokeWidth={2.4} className="shrink-0" />
                            <span className="truncate">
                                {isFetchingLocation
                                    ? 'Detecting location...'
                                    : zoneName
                                        ? `${total} store${total === 1 ? '' : 's'} delivering in ${zoneName}`
                                        : currentLocation?.name || 'Stores delivering to you'}
                            </span>
                        </p>
                    </div>
                </div>
            </div>

            <div className="mx-auto max-w-[1400px] px-3 pt-4">
                {isLoading ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="h-[220px] animate-pulse rounded-2xl bg-slate-200/70" />
                        ))}
                    </div>
                ) : shops.length === 0 ? (
                    <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white px-4 py-14 text-center">
                        <Store size={36} className="text-slate-300" />
                        <p className="mt-3 text-sm font-semibold text-slate-600">
                            {noZone ? 'We don’t deliver to this location yet' : 'No sellers near you yet'}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                            {noZone ? 'Try changing your delivery location.' : 'Check back soon for new stores.'}
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {shops.map((shop) => (
                                <StoreCard key={shop._id || shop.id} shop={shop} onClick={openStore} />
                            ))}
                        </div>
                        {pagination?.hasNext && (
                            <div className="mt-4 flex justify-center">
                                <button
                                    type="button"
                                    disabled={isLoadingMore}
                                    onClick={loadMore}
                                    className="rounded-xl border border-[#FE5502]/25 bg-[#FFF3EB] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-[#FE5502] hover:bg-[#FFE8DB] disabled:opacity-60"
                                >
                                    {isLoadingMore ? 'Loading…' : 'Load more sellers'}
                                </button>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
};

export default NearbySellersPage;
