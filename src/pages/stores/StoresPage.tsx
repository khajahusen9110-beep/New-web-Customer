import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronRight, Clock, LayoutGrid, MapPin, Search, Store as StoreIcon } from 'lucide-react';
import { useSession } from '../../store/session';
import { ConfirmDialog, EmptyState, ListSkeleton, toast } from '../../components/ui';
import { HomeBrandHeader, HomeMenuSheet, HomeModeTabs, HomePillSearch, HomeSectionHeader, openSupportWhatsApp, useOpen } from '../../components/HomeTop';
import { PromoCarousel } from '../../components/PromoCarousel';
import { getPromoBanners, getPromoCoupon } from '../../lib/repository';
import { useCart } from '../../store/cart';
import type { CartItem, Coupon, PromoBanner } from '../../lib/types';
import { couponHeadline } from '../../lib/utils';
import {
  getBuyAgain, getCustomerLocation, getStoreCardInfo, getStoreMenu, getStoreShelf, getStoresConfig, getTrendingSearches, listStores, peekStores,
  prefetchStoreMenus, searchStoreProducts,
  type Loc, type StoreCardInfo, type StoreListItem, type StoreProductHit, type StoreQuickItem, type StoreSort, type StoresConfig,
} from '../../lib/stores';
import { applyShopFilters, canOrderWhileClosed, matchShops, type ShopFilter } from '../../lib/storesRules';
import { useStorePrefs } from '../../lib/storePrefs';
import { storeFeedback } from '../../lib/storeFeedback';
import { QuickShelf, SearchSuggestions, ShopCardV2, ShopFilterRow, ShopNameHits, StoresCartBar, StoresErrorCard, VoiceSearchButton } from './v2';
import { getHelperConfig } from '../../lib/helper';
import { StoreProductRow } from './parts';
import { SponsoredSlot } from '../../components/LocalAdStrip';

const SORTS: { key: StoreSort; label: string }[] = [
  { key: 'cheapest', label: 'Cheapest' },
  { key: 'nearest', label: 'Nearest' },
  { key: 'relevance', label: 'Best match' },
];

/** Stores home: search (cheapest first), the categories the city switched on, and the shops near the customer. */
export default function StoresPage() {
  const navigate = useNavigate();
  const [params, setRawParams] = useSearchParams();
  // Opened from a tile on the all-in-one home (?from=hub): only Stores, no Grocery/Food tabs. Kept through searches.
  const fromHub = params.get('from') === 'hub';
  const setParams = (p: Record<string, string>, o?: { replace?: boolean }) => setRawParams(fromHub ? { ...p, from: 'hub' } : p, o);
  const city = useSession((s) => s.selectedCity);
  const userId = useSession((s) => s.userId);
  const cityId = city?.id ?? null;

  const [cfg, setCfg] = useState<StoresConfig | null>(null);
  const [loc, setLoc] = useState<Loc | null>(null);
  const [locDone, setLocDone] = useState(false);
  const [stores, setStores] = useState<StoreListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const catId = params.get('c') ?? '';
  const q = params.get('q') ?? '';
  const [text, setText] = useState(q);
  const [sort, setSort] = useState<StoreSort>('cheapest');
  const [hits, setHits] = useState<StoreProductHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchTry, setSearchTry] = useState(0);
  const recent = useStorePrefs((s) => s.recent);
  const favourites = useStorePrefs((s) => s.favourites);
  const { addRecent, clearRecent, toggleFavourite } = useStorePrefs.getState();
  const [trending, setTrending] = useState<string[]>([]);
  const [filters, setFilters] = useState<ShopFilter[]>([]);
  const [buyAgain, setBuyAgain] = useState<StoreQuickItem[]>([]);
  const [under99, setUnder99] = useState<StoreQuickItem[]>([]);
  const [deals, setDeals] = useState<StoreQuickItem[]>([]);
  const [coupon, setCoupon] = useState<Coupon | null>(null);

  const [helperOn, setHelperOn] = useState(false);
  const [cardInfo, setCardInfo] = useState<Record<string, StoreCardInfo>>({});
  const [menuOpen, openMenu, closeMenu] = useOpen();
  const [allCats, setAllCats] = useState(false);
  const [banners, setBanners] = useState<PromoBanner[]>([]);
  // Banners made for the Stores tab; until the city adds any, the Grocery home banners show here
  useEffect(() => { if (cityId) void getPromoBanners(cityId, 'stores').then((s) => s.length ? s : getPromoBanners(cityId, 'grocery')).then(setBanners).catch(() => undefined); }, [cityId]);
  const openBanner = (b: PromoBanner) => {
    if (!b.link_value) return;
    if (b.link_type === 'hotel') navigate(`/hotel/${b.link_value}`);
    else if (b.link_type === 'url' && /^https:\/\//.test(b.link_value)) window.open(b.link_value, '_blank', 'noopener,noreferrer');
    else if (b.link_type === 'category') setParams({ c: b.link_value }, { replace: true });
  };
  useEffect(() => { void getStoresConfig(cityId).then(setCfg); }, [cityId]);
  useEffect(() => {
    if (!cityId) return;
    void getTrendingSearches(cityId).then(setTrending);
    void getBuyAgain().then(setBuyAgain);
    void getPromoCoupon(cityId).then(setCoupon).catch(() => undefined);
  }, [cityId]);
  useEffect(() => {
    if (!cityId || !locDone) return;
    void getStoreShelf(cityId, 'under_99', loc).then(setUnder99);
    void getStoreShelf(cityId, 'deals', loc).then(setDeals);
  }, [cityId, locDone, loc?.lat, loc?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (cityId) void getHelperConfig(cityId).then((c) => setHelperOn(c?.enabled === true)); }, [cityId]);
  useEffect(() => { void getCustomerLocation(userId).then((l) => { setLoc(l); setLocDone(true); }); }, [userId]);

  // Stores off for this city: nothing to show here
  useEffect(() => {
    if (cfg && !cfg.stores_enabled) navigate('/', { replace: true });
  }, [cfg, navigate]);

  const load = async () => {
    if (!cityId || !cfg?.stores_enabled || !locDone) return;
    setError(null);
    // last list seen shows at once; the fresh one replaces it (and the first shops' menus load in the background)
    setStores(peekStores(cityId, loc, catId || null));
    try {
      const fresh = await listStores(cityId, loc, catId || null);
      setStores(fresh);
      prefetchStoreMenus(fresh.map((s) => s.store_id));
    } catch (e) { setError((e as Error).message); }
  };
  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [cityId, cfg?.stores_enabled, locDone, loc?.lat, loc?.lng, catId]);

  // search: wait a moment after typing stops
  useEffect(() => {
    const t = window.setTimeout(() => { if (text.trim() !== q) setParams(text.trim() ? { q: text.trim() } : catId ? { c: catId } : {}, { replace: true }); }, 350);
    return () => window.clearTimeout(t);
  }, [text, q, setParams]);
  useEffect(() => {
    if (!cityId || !cfg?.stores_enabled || !locDone || q.length < 2) { setHits(null); return; }
    let cancelled = false;
    setSearching(true);
    setSearchError(null);
    searchStoreProducts(cityId, loc, q, sort)
      .then((r) => { if (cancelled) return; setHits(r); if (r.length) addRecent(q); })
      .catch((e) => !cancelled && setSearchError((e as Error).message))
      .finally(() => !cancelled && setSearching(false));
    return () => { cancelled = true; };
  }, [cityId, cfg?.stores_enabled, locDone, loc?.lat, loc?.lng, q, sort, searchTry]); // eslint-disable-line react-hooks/exhaustive-deps

  const hotelCart = useCart((s) => s.hotelCart);
  const addToCart = useCart((s) => s.addToCart);
  const forceClearHotelCartAndAdd = useCart((s) => s.forceClearHotelCartAndAdd);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [conflict, setConflict] = useState<CartItem | null>(null);
  const [conflictShop, setConflictShop] = useState('');
  const qtyInCart = (storeId: string, productId: string) => hotelCart.filter((i) => i.vendor_id === storeId && i.product_id === productId).reduce((n, i) => n + i.quantity, 0);
  // "+ Add" in the search results and the shelves: a plain product goes straight into the cart; sizes / customised /
  // quoted products open on the shop page. A closed shop still takes orders for later when Scheduled delivery is on.
  const addProduct = async (storeId: string, storeName: string, productId: string) => {
    setAddingId(productId);
    try {
      const menu = await getStoreMenu(storeId);
      const p = menu.products.find((x) => x.id === productId);
      if (!p || !p.is_available) { storeFeedback.error(); toast('This product is not available right now'); return; }
      if (!menu.store.is_open && !canOrderWhileClosed(cfg?.delivery, menu.store)) { storeFeedback.error(); toast(`${menu.store.name} is closed now`); return; }
      if (p.is_customizable || p.needs_quote || (p.variants ?? []).some((v) => v.is_available)) { navigate(`/stores/s/${storeId}?add=${productId}`); return; }
      const moq = Math.max(1, p.min_order_qty ?? 1);
      const r = addToCart({ productId: p.id, vendorId: storeId, cityId, quantityDelta: qtyInCart(storeId, p.id) === 0 ? moq : 1, isHotel: true });
      if (r.kind === 'hotelConflict') { setConflictShop(storeName); setConflict(r.pendingItem); return; }
      storeFeedback.add();
      toast(`${p.name} added`);
    } catch { storeFeedback.error(); toast('Could not add. Please try again.'); } finally { setAddingId(null); }
  };
  const selectCat = (id: string) => setParams(id ? { c: id } : {}, { replace: true });
  const sorted = useMemo(
    () => (stores ?? []).slice().sort((a, b) => Number(b.is_open) - Number(a.is_open) || (a.distance_km ?? 999) - (b.distance_km ?? 999) || a.name.localeCompare(b.name)),
    [stores],
  );
  // rating and the free-delivery note of the shops on the page (the server decides; nothing is shown when there is none)
  useEffect(() => {
    if (!cityId || sorted.length === 0) { setCardInfo({}); return; }
    let cancelled = false;
    void getStoreCardInfo(cityId, sorted.map((x) => ({ store_id: x.store_id, distance_km: x.distance_km }))).then((m) => !cancelled && setCardInfo(m));
    return () => { cancelled = true; };
  }, [cityId, sorted]);
  const shops = useMemo(() => applyShopFilters(sorted, cardInfo, filters, favourites), [sorted, cardInfo, filters, favourites]);
  const myShops = useMemo(() => sorted.filter((x) => favourites.includes(x.store_id)), [sorted, favourites]);
  const shopHits = useMemo(() => matchShops(sorted, q), [sorted, q]);
  const offerText = coupon ? `${couponHeadline(coupon)} · code ${coupon.code}` : null;
  const toggleFilter = (f: ShopFilter) => setFilters((cur) => (cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f]));
  const activeCat = cfg?.categories.find((c) => c.id === catId);
  const searchingNow = q.length >= 2;

  return (
    <div className="page stores-page">
      <HomeBrandHeader onMenu={openMenu} />
      <HomeMenuSheet
        open={menuOpen}
        onClose={closeMenu}
        items={[
          { label: 'My price quotes', onClick: () => navigate('/quotes') },
          { label: 'Wallet', onClick: () => navigate('/wallet') },
          { label: 'Refer & Earn', onClick: () => navigate('/refer') },
          { label: 'Help & Support', onClick: () => navigate('/help') },
          { label: 'Chat on WhatsApp', onClick: openSupportWhatsApp },
        ]}
      />
{!fromHub && <HomeModeTabs foodSelected={false} helperOn={helperOn} onGrocery={() => undefined} onFood={() => navigate('/?mode=hotels')} onHelper={() => navigate('/helper')} />}
      <div className="sv2-search-wrap">
        <HomePillSearch
          value={text}
          onChange={(v) => { setText(v); if (!v) setParams(catId ? { c: catId } : {}, { replace: true }); }}
          hint="Search products in nearby shops"
          label="Search products in shops"
        />
        {!text && <VoiceSearchButton onResult={(t) => { setText(t); setParams({ q: t }, { replace: true }); }} />}
      </div>
      <div className="content-pad narrow stack">
        {!searchingNow && <SearchSuggestions recent={recent} trending={trending} onPick={(t) => { setText(t); setParams({ q: t }, { replace: true }); }} onClear={clearRecent} />}

        {locDone && !loc && (
          <button className="list-card" onClick={() => navigate('/addresses')}>
            <span className="icon-circle bg-sand text-primary"><MapPin size={20} /></span>
            <span className="grow"><strong className="block">Add your address</strong><span className="muted small">Then we show the shops nearest to you first.</span></span>
            <ChevronRight size={20} className="muted" />
          </button>
        )}

        {searchingNow ? (
          <>
            <div className="sort-chips" role="tablist" aria-label="Sort results">
              {SORTS.map((s) => <button key={s.key} className={sort === s.key ? 'active' : ''} onClick={() => setSort(s.key)}>{s.label}</button>)}
            </div>
            <ShopNameHits shops={shopHits} />
            {searchError && <StoresErrorCard message={searchError} onRetry={() => setSearchTry((n) => n + 1)} />}
            {searching && !hits && !searchError && <ListSkeleton count={4} height={72} />}
            {hits && hits.length === 0 && shopHits.length === 0 && <EmptyState icon={<Search size={36} />} title="Nothing found" text={`No shop near you has “${q}” right now. Try another word, or search by voice.`} />}
            {hits && hits.length > 0 && hits[0].hint && !hits[0].is_alternative && <p className="muted small" data-testid="search-hint">Showing results for “{hits[0].hint}”</p>}
            {hits && hits.length > 0 && hits[0].is_alternative && <p className="muted small" data-testid="search-alternatives">No exact match for “{q}”. You may like these{hits[0].hint ? ` (we understood “${hits[0].hint}”)` : ''}:</p>}
            {hits && hits.length > 0 && <h4 className="sv2-sub">Products</h4>}
            {hits && hits.map((h) => <StoreProductRow key={`${h.store_id}:${h.product_id}`} hit={h} busy={addingId === h.product_id} onAdd={() => void addProduct(h.store_id, h.store_name, h.product_id)} />)}
          </>
        ) : (
          <>
            {cfg && cfg.categories.length > 0 && <HomeSectionHeader title="Shop by category" onAction={() => setAllCats(true)} />}
            {cfg && cfg.categories.length > 0 && (
              <div className="cat-round-row" role="tablist" aria-label="Shop categories">
                <button role="tab" aria-selected={!catId} className={`cat-round${!catId ? ' active' : ''}`} onClick={() => selectCat('')}>
                  <span className="cat-round-img"><LayoutGrid size={26} /></span>
                  <span className="cat-round-name">All</span>
                </button>
                {cfg.categories.map((c) => (
                  <button key={c.id} role="tab" aria-selected={catId === c.id} className={`cat-round${catId === c.id ? ' active' : ''}`} onClick={() => selectCat(c.id)}>
                    <span className="cat-round-img">{c.image_url ? <img src={c.image_url} alt="" loading="lazy" /> : <b>{c.name.charAt(0)}</b>}</span>
                    <span className="cat-round-name">{c.name}{c.name_kn && <small className="block muted">{c.name_kn}</small>}</span>
                  </button>
                ))}
              </div>
            )}
            {banners.length > 0 && <PromoCarousel banners={banners} onOpen={openBanner} />}
            {allCats && cfg && (
              <div className="menu-sheet-backdrop" onClick={() => setAllCats(false)} role="presentation">
                <div className="menu-sheet all-cats" role="dialog" aria-label="All categories" onClick={(e) => e.stopPropagation()}>
                  <h3 className="all-cats-title">All categories</h3>
                  <div className="all-cats-grid">
                    {cfg.categories.map((c) => (
                      <button key={c.id} className={`cat-round${catId === c.id ? ' active' : ''}`} onClick={() => { selectCat(c.id); setAllCats(false); }}>
                        <span className="cat-round-img">{c.image_url ? <img src={c.image_url} alt="" loading="lazy" /> : <b>{c.name.charAt(0)}</b>}</span>
                        <span className="cat-round-name">{c.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {!catId && myShops.length > 0 && !filters.includes('mine') && (
              <section className="stack-sm" data-testid="my-shops-row">
                <h3 className="section-title" style={{ margin: 0 }}>My shops</h3>
                <div className="sv2-myshops">
                  {myShops.map((x) => (
                    <button key={x.store_id} className={x.is_open ? '' : 'closed'} onClick={() => navigate(`/stores/s/${x.store_id}`)}>
                      <span className="store-product-img">{(cardInfo[x.store_id]?.logo_url ?? x.banner_url) ? <img src={(cardInfo[x.store_id]?.logo_url ?? x.banner_url)!} alt="" loading="lazy" /> : <StoreIcon size={22} />}</span>
                      <span className="tiny">{x.name}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}
            {!catId && <QuickShelf title="Buy again" subtitle="From your past shop orders" items={buyAgain} qtyOf={(i) => qtyInCart(i.store_id, i.product_id)} onAdd={(i) => void addProduct(i.store_id, i.store_name, i.product_id)} testId="buy-again-row" />}

            {!catId && cfg?.replace_grocery && (
              <button className="store-card pinned" onClick={() => navigate('/?mode=grocery')}>
                <span className="store-card-logo"><StoreIcon size={26} /></span>
                <span className="grow"><strong className="block">SND Mart Store</strong><span className="muted small">Fresh groceries &amp; fruits from SND Mart</span></span>
                <ChevronRight size={20} className="muted" />
              </button>
            )}

            <h3 className="section-title">{activeCat ? activeCat.name : 'Shops near you'}{shops.length > 0 ? <span className="muted small"> · {shops.length}</span> : null}</h3>
            {sorted.length > 0 && <ShopFilterRow selected={filters} showMine={favourites.length > 0} onToggle={toggleFilter} />}
            {error && <StoresErrorCard message={error} onRetry={() => void load()} />}
            {stores === null && !error && <ListSkeleton count={3} height={150} />}
            {stores && sorted.length === 0 && (
              <EmptyState icon={<StoreIcon size={36} />} title="No shops here yet" text={`We show shops within ${cfg?.radius_km ?? 5} km of you. Please check again soon.`} />
            )}
            {sorted.length > 0 && shops.length === 0 && <EmptyState icon={<StoreIcon size={36} />} title="No shop matches these filters" text="Remove a filter to see more shops." />}
            {shops.map((x, i) => (
              <div key={x.store_id} className="stack">
                <ShopCardV2 s={x} info={cardInfo[x.store_id]} cfg={cfg?.delivery} favourite={favourites.includes(x.store_id)} offer={offerText}
                  onFavourite={() => storeFeedback.favourite(toggleFavourite(x.store_id))} />
                {i === 1 && <SponsoredSlot cityId={cityId} placement="stores_home" />}
              </div>
            ))}
            {stores && shops.length < 2 && <SponsoredSlot cityId={cityId} placement="stores_home" />}
            {!catId && <QuickShelf title="Under ₹99" subtitle="Everyday items from open shops near you" items={under99} qtyOf={(i) => qtyInCart(i.store_id, i.product_id)} onAdd={(i) => void addProduct(i.store_id, i.store_name, i.product_id)} testId="under-99-row" />}
            {!catId && <QuickShelf title="Deals" subtitle="Selling below MRP right now" items={deals} qtyOf={(i) => qtyInCart(i.store_id, i.product_id)} onAdd={(i) => void addProduct(i.store_id, i.store_name, i.product_id)} testId="deals-row" />}
            {shops.length > 0 && <p className="stores-footnote"><Clock size={18} /> Open shops first{loc ? ' · nearest first' : ''} · within {cfg?.radius_km ?? 5} km</p>}
          </>
        )}
        {hotelCart.length > 0 && <div style={{ height: 84 }} />}
      </div>
      <StoresCartBar cart={hotelCart} />
      <ConfirmDialog
        open={!!conflict}
        title="Replace your cart?"
        text={`Your cart already has the most shops you can order from at once (3). Clear it and add from ${conflictShop}?`}
        confirmLabel="Clear & Add"
        onCancel={() => setConflict(null)}
        onConfirm={() => { forceClearHotelCartAndAdd(conflict!); setConflict(null); storeFeedback.add(); toast('Cart cleared and item added'); }}
      />
    </div>
  );
}
