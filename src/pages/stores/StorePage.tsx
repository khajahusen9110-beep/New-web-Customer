import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ChevronRight, Search, ShoppingBasket, Store as StoreIcon, X } from 'lucide-react';
import { CenterSpinner, ConfirmDialog, Modal, EmptyState, FloatingCartButton, PageHeader, toast } from '../../components/ui';
import { getMyStockAlerts, getStoreMenu, getStoresConfig, peekStoreMenu, setStockAlert, type StoreMenu, type StoresConfig } from '../../lib/stores';
import { canOrderWhileClosed, productMatches } from '../../lib/storesRules';
import { storeFeedback } from '../../lib/storeFeedback';
import { getFreeDeliveryThreshold, getPromoCoupon } from '../../lib/repository';
import { couponHeadline } from '../../lib/utils';
import type { Coupon } from '../../lib/types';
import { DiscountUnlockedBanner } from '../../components/food/FoodOfferPopups';
import { AisleView, ClosedShopNote, GridProductCard, OfferStrip, ProductSheet, StoresErrorCard, type MenuProduct, type ProductHandlers } from './v2';
import { requestQuote } from '../../lib/quotes';
import { uploadCustomPhoto } from '../../lib/stores';
import { rememberStoreVendor } from '../../lib/storeVendor';
import { cartCount, useCart } from '../../store/cart';
import { StoreRatingSection } from './RatingParts';
import { StoreCatTiles, StoreHero, StoreInfo } from './StoreHead';
import { CustomiseSheet, type CustomiseResult } from './CustomiseSheet';
import { useSession } from '../../store/session';
import { SponsoredSlot } from '../../components/LocalAdStrip';
import type { CartItem } from '../../lib/types';

/** One shop: its details, its products by category, and the cart (one shop at a time, like a hotel). */
export default function StorePage() {
  const { storeId = '' } = useParams();
  const navigate = useNavigate();
  const [qs, setQs] = useSearchParams();
  const cityId = useSession((s) => s.selectedCity?.id ?? null);
  const hotelCart = useCart((s) => s.hotelCart);
  const addToCart = useCart((s) => s.addToCart);
  const forceClearHotelCartAndAdd = useCart((s) => s.forceClearHotelCartAndAdd);
  const [conflict, setConflict] = useState<CartItem | null>(null);
  const [menu, setMenu] = useState<StoreMenu | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cat, setCat] = useState<string>('rec');
  const [find, setFind] = useState('');
  const userId = useSession((s) => s.userId);
  const [customising, setCustomising] = useState<StoreMenu['products'][number] | null>(null);
  const setCustomization = useCart((s) => s.setCustomization);
  const [quoting, setQuoting] = useState<StoreMenu['products'][number] | null>(null);
  const [detail, setDetail] = useState<MenuProduct | null>(null);
  const [aisle, setAisle] = useState(false);
  const [cfg, setCfg] = useState<StoresConfig | null>(null);
  const [freeAt, setFreeAt] = useState<number | null>(null);
  const [coupon, setCoupon] = useState<Coupon | null>(null);
  const [alerts, setAlerts] = useState<string[]>([]);
  const [unlocked, setUnlocked] = useState<string | null>(null);
  const lastTotal = useRef<number | null>(null);
  useEffect(() => { void getMyStockAlerts().then(setAlerts); }, []);
  useEffect(() => {
    if (!cityId) return;
    void getStoresConfig(cityId).then(setCfg);
    void getFreeDeliveryThreshold(cityId).then(setFreeAt).catch(() => undefined);
    void getPromoCoupon(cityId).then(setCoupon).catch(() => undefined);
  }, [cityId]);

  const load = async () => {
    setError(null);
    // last menu seen shows at once; the fresh one replaces it a moment later
    const seen = peekStoreMenu(storeId);
    if (seen) setMenu(seen);
    try { setMenu(await getStoreMenu(storeId)); } catch (e) { if (!seen) setError((e as Error).message); }
  };
  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [storeId]);
  useEffect(() => { if (menu) rememberStoreVendor(storeId, true); }, [menu, storeId]);
  // arriving from "+ Add" in the search: open the size / customise sheet of that product
  useEffect(() => {
    const want = qs.get('add');
    if (!menu || !want) return;
    const p = menu.products.find((x) => x.id === want);
    if (p && p.is_available && (menu.store.is_open || canOrderWhileClosed(cfg?.delivery, menu.store))) { if (p.needs_quote) setQuoting(p); else setCustomising(p); }
    setQs({}, { replace: true });
  }, [menu, qs, setQs, cfg]);

  // "Recommended" = the shop's best picks: products on offer first, then the rest in the shop's own order
  const shown = useMemo(() => {
    const all = menu?.products ?? [];
    const f = find.trim().toLowerCase();
    if (f) return all.filter((p) => productMatches(p, f));
    if (cat === 'rec') {
      const off = (p: (typeof all)[number]) => (p.mrp != null && p.mrp > p.price ? 1 : 0);
      return all.filter((p) => p.is_available).map((p, i) => ({ p, i })).sort((a, b) => off(b.p) - off(a.p) || a.i - b.i).slice(0, 12).map((x) => x.p);
    }
    return all.filter((p) => p.category_id === cat);
  }, [menu, cat, find]);

  const lineUnitOf = (i: CartItem) => {
    const p = menu?.products.find((x) => x.id === i.product_id);
    const extra = i.custom_note || i.custom_photo_path ? Number(p?.custom_extra_charge ?? 0) : 0;
    return i.quote_price ?? ((p?.variants?.find((v) => v.id === i.variant_id)?.price ?? p?.price ?? 0) + extra);
  };
  const shopTotal = hotelCart.filter((i) => i.vendor_id === storeId).reduce((sum, i) => sum + lineUnitOf(i) * i.quantity, 0);
  // "Free delivery unlocked!": banner, ding-ding and a buzz when this shop's cart crosses the city's amount
  useEffect(() => {
    const prev = lastTotal.current;
    lastTotal.current = shopTotal;
    if (prev != null && freeAt != null && freeAt > 0 && prev < freeAt && shopTotal >= freeAt) { storeFeedback.unlock(); setUnlocked('Free delivery unlocked!'); }
  }, [shopTotal, freeAt]);
  useEffect(() => { if (!unlocked) return; const t = window.setTimeout(() => setUnlocked(null), 3200); return () => window.clearTimeout(t); }, [unlocked]);

  if (error) return <div className="page"><PageHeader title="Shop" /><div className="content-pad narrow"><StoresErrorCard message={error} onRetry={() => void load()} /></div></div>;
  if (!menu) return <div className="page"><PageHeader title="Shop" /><CenterSpinner /></div>;
  const s = menu.store;
  const thisItems = hotelCart.filter((i) => i.vendor_id === storeId);
  const thisTotal = shopTotal;
  // a closed shop with Scheduled delivery on still takes orders for later (checkout shows the time windows)
  const canOrder = s.is_open || canOrderWhileClosed(cfg?.delivery, s);
  const qtyOf = (id: string) => thisItems.filter((i) => i.product_id === id).reduce((n, i) => n + i.quantity, 0);
  const add = (productId: string, delta: number) => {
    // a shop's minimum order: the first add brings the minimum, and going below it removes the line
    const moq = Math.max(1, menu.products.find((x) => x.id === productId)?.min_order_qty ?? 1);
    const cur = qtyOf(productId);
    let d = delta;
    if (delta > 0 && cur === 0) d = moq;
    if (delta < 0 && cur > 0 && cur - 1 < moq) d = -cur;
    const r = addToCart({ productId, vendorId: storeId, cityId, quantityDelta: d, isHotel: true });
    if (r.kind === 'hotelConflict') setConflict(r.pendingItem);
    else if (delta > 0) storeFeedback.add(); else storeFeedback.remove();
  };
  const toggleAlert = (p: MenuProduct) => {
    const on = !alerts.includes(p.id);
    setAlerts((a) => (on ? [...a, p.id] : a.filter((x) => x !== p.id)));
    setStockAlert(p.id, on)
      .then(() => { if (on) { storeFeedback.saved(); toast(`We'll tell you when ${p.name} is back`); } })
      .catch(() => { setAlerts((a) => (on ? a.filter((x) => x !== p.id) : [...a, p.id])); storeFeedback.error(); toast('Could not save. Please try again.'); });
  };
  const h: ProductHandlers = {
    qtyOf: (id) => qtyOf(id), alerted: (id) => alerts.includes(id),
    onChange: (p, d) => add(p.id, d), onChoose: (p) => { setDetail(null); setCustomising(p); }, onQuote: (p) => { setDetail(null); setQuoting(p); },
    onNotify: toggleAlert, onOpen: (p) => setDetail(p),
  };
  const bigShop = menu.products.length >= 30 && menu.categories.length >= 3;
  const addCustom = (r: CustomiseResult) => {
    if (!customising) return;
    const hasVariants = (customising.variants ?? []).some((v) => v.is_available);
    const inCart = !hasVariants && qtyOf(customising.id) > 0;
    if (inCart) {
      // editing a line already in the cart: only the message / photo change, the quantity stays
      setCustomization(customising.id, null, r.note, r.photoPath);
      storeFeedback.saved();
    } else {
      const res = addToCart({ productId: customising.id, vendorId: storeId, cityId, quantityDelta: r.quantity, isHotel: true, variantId: r.variantId, customNote: r.note, customPhotoPath: r.photoPath });
      if (res.kind === 'hotelConflict') { setConflict({ ...res.pendingItem, quantity: r.quantity, variant_id: r.variantId, custom_note: r.note, custom_photo_path: r.photoPath }); }
      else storeFeedback.add();
    }
    setCustomising(null);
  };
  return (
    <div className="page stores-page">
      <PageHeader title={s.name} subtitle={s.category_name ?? undefined} />
      <div className="content-pad narrow stack">
        <StoreHero s={s} />
        <StoreInfo s={s} />
        {!s.is_open && <ClosedShopNote info={s} cfg={cfg?.delivery} />}
        {coupon && canOrder && <OfferStrip headline={couponHeadline(coupon)} code={coupon.code} />}
        {!find && <SponsoredSlot cityId={cityId} placement="store_page" />}

        <StoreRatingSection storeId={s.id} />

        <div className="search-bar">
          <Search size={18} />
          <input value={find} onChange={(e) => setFind(e.target.value)} placeholder={`Search in ${s.name}`} aria-label="Search in this shop" />
          {find && <button className="icon-btn sm" aria-label="Clear search" onClick={() => setFind('')}><X size={16} /></button>}
        </div>

        {!find && (
          <div className="store-cats-sticky">
            <StoreCatTiles menu={menu} cat={cat} onSelect={setCat} />
            {bigShop && (
              <button className="sv2-aisle-open" onClick={() => setAisle(true)} data-testid="open-aisles">
                <ShoppingBasket size={18} /> <span className="grow">Browse all {menu.products.length} items by category</span> <ChevronRight size={18} />
              </button>
            )}
          </div>
        )}

        {shown.length === 0 && <EmptyState icon={<StoreIcon size={36} />} title={find ? 'No match in this shop' : 'No products yet'} text={find ? 'Try another word.' : 'This shop has not added products here.'} />}
        <div className="sv2-grid">
          {shown.map((p) => <GridProductCard key={p.id} p={p} canOrder={canOrder} h={h} />)}
        </div>
        {thisItems.length > 0 && <div style={{ height: 120 }} />}
      </div>

      <div className="sv2-unlock-wrap"><DiscountUnlockedBanner title={unlocked} subtitle={freeAt ? `Your cart from this shop is above ₹${Math.trunc(freeAt)}` : null} /></div>

      <div className="floating-cart-wrap">
        <FloatingCartButton itemCount={cartCount(thisItems)} total={thisTotal} freeDeliveryAt={freeAt} onClick={() => navigate('/checkout/hotel')} />
      </div>

      {detail && (
        <ProductSheet p={detail} similar={menu.products.filter((x) => x.id !== detail.id && x.category_id === detail.category_id && x.is_available)} canOrder={canOrder} h={h} onClose={() => setDetail(null)} />
      )}
      {aisle && (
        <AisleView menu={menu} start={cat === 'rec' ? null : cat} canOrder={canOrder} h={h} onClose={() => setAisle(false)}
          footer={<div className="floating-cart-wrap"><FloatingCartButton itemCount={cartCount(thisItems)} total={thisTotal} freeDeliveryAt={freeAt} onClick={() => navigate('/checkout/hotel')} /></div>} />
      )}

      <CustomiseSheet
        product={customising}
        userId={userId}
        initial={customising && !(customising.variants ?? []).some((v) => v.is_available) ? (() => { const it = thisItems.find((i) => i.product_id === customising.id); return it ? { note: it.custom_note ?? null, photoPath: it.custom_photo_path ?? null, quantity: it.quantity } : undefined; })() : undefined}
        editing={!!customising && !(customising.variants ?? []).some((v) => v.is_available) && qtyOf(customising.id) > 0}
        onClose={() => setCustomising(null)}
        onDone={addCustom}
      />

      {quoting && (
        <QuoteSheet
          product={quoting}
          storeId={storeId}
          userId={userId}
          onClose={() => setQuoting(null)}
          onSent={() => { setQuoting(null); storeFeedback.saved(); toast('Request sent. The shop will send you a price.'); navigate('/quotes'); }}
        />
      )}

      <ConfirmDialog
        open={!!conflict}
        title="Replace your cart?"
        text={`Your cart already has the most shops you can order from at once (3). Clear it and add from ${s.name}?`}
        confirmLabel="Clear & Add"
        onCancel={() => setConflict(null)}
        onConfirm={() => {
          forceClearHotelCartAndAdd(conflict!);
          setConflict(null);
          storeFeedback.add();
          toast('Cart cleared and item added');
        }}
      />
    </div>
  );
}

/** Ask the shop for a price: how many, what you want (message), and an optional photo. No payment now. */
function QuoteSheet({ product, storeId, userId, onClose, onSent }: { product: StoreMenu['products'][number]; storeId: string; userId: string | null; onClose: () => void; onSent: () => void }) {
  const variants = (product.variants ?? []).filter((v) => v.is_available);
  const [variantId, setVariantId] = useState<string | null>(variants[0]?.id ?? null);
  const [qty, setQty] = useState(Math.max(1, product.min_order_qty ?? 1));
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<{ path: string; preview: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (f?: File) => {
    if (!f || !userId) return;
    setBusy(true);
    try { setPhoto({ path: await uploadCustomPhoto(userId, f), preview: URL.createObjectURL(f) }); } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  };
  const send = async () => {
    if (!note.trim() && !photo) { toast('Describe what you need, or add a photo'); return; }
    setBusy(true);
    try { await requestQuote({ vendorId: storeId, productId: product.id, variantId, quantity: qty, note: note.trim() || null, photoPath: photo?.path ?? null }); onSent(); }
    catch (e) { toast((e as Error).message); setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={`Get a quote: ${product.name}`}>
      <div className="stack">
        {variants.length > 0 && (
          <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
            {variants.map((v) => <button key={v.id} className={`btn ${variantId === v.id ? 'btn-primary' : 'btn-outline'}`} onClick={() => setVariantId(v.id)}>{v.label}</button>)}
          </div>
        )}
        <label className="small bold">How many
          <input className="input" type="number" min={Math.max(1, product.min_order_qty ?? 1)} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))} /></label>
        <label className="small bold">What do you need?
          <textarea className="input" rows={4} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Size, colour, message, date... anything the shop should know" /></label>
        {photo ? <img src={photo.preview} alt="Reference" style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 12 }} /> : (
          <label className="btn btn-outline" style={{ cursor: 'pointer' }}>{busy ? 'Uploading...' : 'Add a photo (optional)'}
            <input type="file" accept="image/*" hidden onChange={(e) => void pick(e.target.files?.[0])} /></label>
        )}
        <p className="muted small">No payment now. The shop sends you a price; you accept it and order. The price is valid for the time the shop sets.</p>
        <button className="btn btn-primary btn-lg" disabled={busy} onClick={() => void send()}>{busy ? 'Please wait...' : 'Send request'}</button>
      </div>
    </Modal>
  );
}
