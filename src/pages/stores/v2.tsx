// Stores v2 pieces: one look for the whole section (the brand purple; green only for "open" and savings), compact shop
// cards with a product strip, an error card in plain words, the cart bar, the closed-shop note with the opening time,
// the 3-across product grid with ADD on the photo, the product sheet, the aisle view (left rail) for big shops, filters,
// shelves, search suggestions and voice search. Every badge comes from real data; nothing is invented.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, BadgeCheck, Bell, BellRing, Bike, Check, ChevronRight, Clock, CloudOff, Flame, Heart, History, Mic, Minus, Phone, Plus,
  RefreshCw, Repeat, ShoppingBag, ShoppingBasket, Star, Store as StoreIcon, Tag, Trash2, WifiOff, X,
} from 'lucide-react';
import { kmLabel, MIN_REVIEWS_FOR_STARS, type StoreCardInfo, type StoreDeliveryCfg, type StoreListItem, type StoreMenu, type StoreQuickItem } from '../../lib/stores';
import {
  discountPercent, MISSING_ITEM_CHOICES, opensLabel, scheduledHint, SHOP_FILTERS, storeEtaLabel,
  type MissingItemChoice, type ShopFilter, type StoreOpenInfo,
} from '../../lib/storesRules';
import { storeFeedback } from '../../lib/storeFeedback';
import { toast } from '../../components/ui';
import type { CartItem } from '../../lib/types';
import { peekStoreMenu } from '../../lib/stores';

export const rupee = (n: number) => `₹${Number.isInteger(n) ? n : n.toFixed(2)}`;
export type MenuProduct = StoreMenu['products'][number];

/** Plain words for an error (never the technical message), with a Retry button. */
export function StoresErrorCard({ message, onRetry }: { message?: string | null; onRetry: () => void }) {
  const offline = (typeof navigator !== 'undefined' && navigator.onLine === false) || /network|fetch|timeout|timed out|connection|offline/i.test(message ?? '');
  return (
    <div className="sv2-error" data-testid="stores-error-card">
      <span className="sv2-error-icon">{offline ? <WifiOff size={26} /> : <CloudOff size={26} />}</span>
      <strong>{offline ? 'No internet connection' : "Couldn't load this right now"}</strong>
      <span className="muted small">{offline ? 'Check your mobile data or Wi-Fi, then try again.' : 'Please try again in a moment.'}</span>
      <button className="btn btn-primary btn-sm" onClick={onRetry}><RefreshCw size={16} /> Try again</button>
    </div>
  );
}

/** Floating cart bar for the Stores home and category pages: items, shops and the estimated total. */
export function StoresCartBar({ cart }: { cart: CartItem[] }) {
  const navigate = useNavigate();
  const lines = cart.filter((i) => i.quantity > 0);
  const total = useMemo(() => {
    let sum = 0;
    for (const i of lines) {
      const p = i.vendor_id ? peekStoreMenu(i.vendor_id)?.products.find((x) => x.id === i.product_id) : undefined;
      const price = (i as CartItem & { quote_price?: number | null }).quote_price ?? p?.variants?.find((v) => v.id === i.variant_id)?.price ?? p?.price;
      if (price == null) return null;
      sum += Number(price) * i.quantity;
    }
    return sum;
  }, [lines]);
  if (!lines.length) return null;
  const count = lines.reduce((n, i) => n + i.quantity, 0);
  const shops = new Set(lines.map((i) => i.vendor_id).filter(Boolean)).size;
  return (
    <div className="floating-cart-wrap">
      <button className="sv2-cartbar" onClick={() => navigate('/checkout/hotel')} data-testid="stores-cart-bar">
        <span className="sv2-cartbar-icon"><ShoppingBag size={22} /></span>
        <span className="grow">
          <strong className="block">{count} item{count === 1 ? '' : 's'}{total != null ? ` · ${rupee(total)}` : ''}</strong>
          <span className="small">{shops > 1 ? `From ${shops} shops` : 'Ready for checkout'}</span>
        </span>
        <span className="sv2-cartbar-cta">View cart <ChevronRight size={18} /></span>
      </button>
    </div>
  );
}

function Pill({ children, tone = 'accent' }: { children: ReactNode; tone?: 'accent' | 'green' | 'grey' }) {
  return <span className={`sv2-pill ${tone}`}>{children}</span>;
}

/**
 * Compact shop card: photo on the left, name with the real verified tick, rating / New, delivery time or opening time,
 * free delivery, then a strip of up to 4 product photos and the city's offer.
 */
export function ShopCardV2({ s, info, cfg, favourite, offer, onFavourite }: {
  s: StoreListItem; info?: StoreCardInfo; cfg?: StoreDeliveryCfg | null; favourite: boolean; offer?: string | null; onFavourite: () => void;
}) {
  const navigate = useNavigate();
  const open = () => navigate(`/stores/s/${s.store_id}`);
  const hasRating = info?.avg_rating != null && info.review_count >= MIN_REVIEWS_FOR_STARS;
  const eta = s.is_open ? storeEtaLabel(info?.prep_minutes, s.distance_km) : null;
  const oi: StoreOpenInfo | undefined = info ? { open_state: info.open_state, opens_at: info.opens_at, opens_usual: info.opens_usual } : undefined;
  const opens = s.is_open ? null : opensLabel(oi);
  const later = s.is_open ? null : scheduledHint(cfg, oi);
  const img = info?.logo_url ?? s.banner_url;
  return (
    <div className={`sv2-shop${s.is_open ? '' : ' closed'}`} role="link" tabIndex={0} onClick={open} onKeyDown={(e) => e.key === 'Enter' && open()} data-testid="store-card">
      <div className="sv2-shop-top">
        <span className="sv2-shop-photo">
          {img ? <img src={img} alt="" loading="lazy" /> : <StoreIcon size={32} />}
          {!s.is_open && <span className="sv2-shop-closed">Closed</span>}
        </span>
        <span className="sv2-shop-info">
          <span className="sv2-shop-name">
            <strong>{s.name}</strong>
            {info?.verified && <BadgeCheck size={17} className="sv2-verified" aria-label="Verified by SND Mart" data-testid="store-verified" />}
          </span>
          <span className="sv2-shop-meta">
            {hasRating ? <span className="sv2-rate"><Star size={13} fill="currentColor" /> <b>{info!.avg_rating!.toFixed(1)}</b> <span className="muted">({info!.review_count})</span></span>
              : info ? <b className="text-primary">New</b> : null}
            <span className="muted"> · {s.category_name}{s.distance_km != null ? ` · ${kmLabel(s.distance_km)}` : ''}</span>
          </span>
          {eta && <span className="sv2-eta"><Clock size={14} /> {eta}</span>}
          {opens && <span className="sv2-opens" data-testid="store-opens-at">{opens}</span>}
          {later && <span className="sv2-later" data-testid="store-order-later">Order now for {later}</span>}
          <span className="sv2-pills">
            {info?.free_delivery && <Pill tone="green"><Bike size={12} /> Free delivery{info.free_over ? ` ₹${Math.trunc(info.free_over)}+` : ''}</Pill>}
            {info?.popular && <Pill><Flame size={12} /> Popular</Pill>}
            {s.is_nearest && <Pill tone="grey">Nearest</Pill>}
          </span>
        </span>
        <button className={`sv2-fav${favourite ? ' on' : ''}`} data-fb="none" aria-label={favourite ? 'Remove from my shops' : 'Add to my shops'}
          onClick={(e) => { e.stopPropagation(); onFavourite(); }} data-testid="store-favourite">
          <Heart size={20} fill={favourite ? 'currentColor' : 'none'} />
        </button>
      </div>
      {!!info?.top_products?.length && (
        <div className="sv2-strip">
          {info.top_products.slice(0, 4).map((t) => (
            <span key={t.id} className="sv2-thumb">
              <span className="sv2-thumb-img">{t.image_url && <img src={t.image_url} alt={t.name} loading="lazy" />}</span>
              <b>{rupee(Number(t.price))}</b>
            </span>
          ))}
        </div>
      )}
      {offer && s.is_open && <div className="sv2-offer"><Tag size={14} /> {offer}</div>}
    </div>
  );
}

/** Quick filters above the shop list. */
export function ShopFilterRow({ selected, showMine, onToggle }: { selected: ShopFilter[]; showMine: boolean; onToggle: (f: ShopFilter) => void }) {
  return (
    <div className="sv2-chips" role="group" aria-label="Filter shops" data-testid="shop-filters">
      {SHOP_FILTERS.filter((f) => f.key !== 'mine' || showMine).map((f) => (
        <button key={f.key} className={selected.includes(f.key) ? 'on' : ''} aria-pressed={selected.includes(f.key)} onClick={() => onToggle(f.key)}>
          {selected.includes(f.key) && <Check size={14} />} {f.label}
        </button>
      ))}
    </div>
  );
}

/** Recent searches and what people near you order most, under the search box. */
export function SearchSuggestions({ recent, trending, onPick, onClear }: { recent: string[]; trending: string[]; onPick: (t: string) => void; onClear: () => void }) {
  const trend = trending.filter((t) => !recent.some((r) => r.toLowerCase() === t.toLowerCase()));
  if (!recent.length && !trend.length) return null;
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  return (
    <div className="sv2-suggest" data-testid="search-suggestions">
      {recent.length > 0 && <div className="row"><span className="muted small bold grow">Recent</span><button className="link-btn small" onClick={onClear}>Clear</button></div>}
      <div className="sv2-suggest-row">
        {recent.map((t) => <button key={'r' + t} onClick={() => onPick(t)}><History size={14} /> {cap(t)}</button>)}
        {trend.map((t) => <button key={'t' + t} onClick={() => onPick(t)}><Flame size={14} /> {cap(t)}</button>)}
      </div>
    </div>
  );
}

/** Shops whose name matches the search, above the products. */
export function ShopNameHits({ shops }: { shops: StoreListItem[] }) {
  const navigate = useNavigate();
  if (!shops.length) return null;
  return (
    <div className="stack-sm">
      <h4 className="sv2-sub">Shops</h4>
      {shops.map((s) => (
        <button key={s.store_id} className="sv2-shop-hit" onClick={() => navigate(`/stores/s/${s.store_id}`)} data-testid="search-shop-hit">
          <span className="store-product-img">{s.banner_url ? <img src={s.banner_url} alt="" loading="lazy" /> : <StoreIcon size={22} />}</span>
          <span className="grow"><strong className="block">{s.name}</strong><span className="muted small">{s.category_name}{s.distance_km != null ? ` · ${kmLabel(s.distance_km)}` : ''}{s.is_open ? '' : ' · Closed'}</span></span>
          <ChevronRight size={18} className="muted" />
        </button>
      ))}
    </div>
  );
}

/** "ADD" on a product photo, or − qty + once it is in the cart. */
function AddOnPhoto({ qty, label = 'ADD', onAdd, onChange }: { qty: number; label?: string; onAdd: () => void; onChange?: (d: number) => void }) {
  if (qty > 0 && onChange) {
    return (
      <span className="sv2-stepper" data-fb="none" onClick={(e) => e.stopPropagation()}>
        <button aria-label="Remove one" onClick={() => onChange(-1)}><Minus size={14} /></button>
        <b>{qty}</b>
        <button aria-label="Add one" onClick={() => onChange(1)}><Plus size={14} /></button>
      </span>
    );
  }
  return (
    <button className={`sv2-add${qty > 0 ? ' in' : ''}`} data-fb="none" onClick={(e) => { e.stopPropagation(); onAdd(); }} data-testid="store-add-pill">
      {qty > 0 ? `${qty} ✓` : label}
    </button>
  );
}

/** A horizontal shelf of products ("Buy again", "Under ₹99", "Deals"). */
export function QuickShelf({ title, subtitle, items, qtyOf, onAdd, testId }: {
  title: string; subtitle?: string; items: StoreQuickItem[]; qtyOf: (i: StoreQuickItem) => number; onAdd: (i: StoreQuickItem) => void; testId: string;
}) {
  const navigate = useNavigate();
  if (!items.length) return null;
  return (
    <section className="stack-sm" data-testid={testId}>
      <div><h3 className="section-title" style={{ margin: 0 }}>{title}</h3>{subtitle && <span className="muted small">{subtitle}</span>}</div>
      <div className="sv2-shelf">
        {items.map((it) => {
          const off = discountPercent(it.price, it.mrp);
          return (
            <div key={it.store_id + it.product_id} className="sv2-tile" role="link" tabIndex={0} onClick={() => navigate(`/stores/s/${it.store_id}`)}>
              <span className="sv2-tile-img">
                {it.image_url ? <img src={it.image_url} alt="" loading="lazy" /> : <StoreIcon size={24} />}
                {off > 0 && <span className="sv2-ribbon">{off}% OFF</span>}
                {it.is_open !== false && <span className="sv2-corner"><AddOnPhoto qty={qtyOf(it)} onAdd={() => onAdd(it)} /></span>}
              </span>
              <span className="sv2-tile-name">{it.name}</span>
              {it.unit && <span className="muted tiny">{it.unit}</span>}
              <span className="sv2-price"><b>{rupee(it.price)}</b>{it.mrp != null && it.mrp > it.price && <s>{rupee(it.mrp)}</s>}</span>
              <span className="muted tiny ellipsis">{it.store_name}{it.is_open === false ? ' · Closed' : ''}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

type Act = 'add' | 'choose' | 'quote' | 'notify' | 'none';
export function productAction(p: MenuProduct, canOrder: boolean): Act {
  if (!p.is_available) return 'notify';
  if (!canOrder) return 'none';
  if (p.needs_quote) return 'quote';
  if (p.is_customizable || (p.variants ?? []).some((v) => v.is_available)) return 'choose';
  return 'add';
}
const hasVariants = (p: MenuProduct) => (p.variants ?? []).some((v) => v.is_available);
const fromPrice = (p: MenuProduct) => (hasVariants(p) ? Math.min(...(p.variants ?? []).filter((v) => v.is_available).map((v) => v.price)) : p.price);

export interface ProductHandlers {
  qtyOf: (id: string) => number;
  alerted: (id: string) => boolean;
  onChange: (p: MenuProduct, d: number) => void;
  onChoose: (p: MenuProduct) => void;
  onQuote: (p: MenuProduct) => void;
  onNotify: (p: MenuProduct) => void;
  onOpen: (p: MenuProduct) => void;
}

/** 3-across product card: photo with ADD on its corner, discount ribbon, unit, name (+ Kannada), price and MRP. */
export function GridProductCard({ p, canOrder, h }: { p: MenuProduct; canOrder: boolean; h: ProductHandlers }) {
  const act = productAction(p, canOrder);
  const off = hasVariants(p) ? 0 : discountPercent(p.price, p.mrp);
  const q = h.qtyOf(p.id);
  const unitLine = [p.unit, p.unit_price != null ? `${rupee(p.unit_price)}/${p.unit_label}` : null].filter(Boolean).join(' · ');
  return (
    <div className={`sv2-card${p.is_available ? '' : ' out'}`} role="button" tabIndex={0} onClick={() => h.onOpen(p)} onKeyDown={(e) => e.key === 'Enter' && h.onOpen(p)} data-testid="store-menu-product">
      <span className="sv2-card-img">
        {p.image_url ? <img src={p.image_url} alt="" loading="lazy" /> : <StoreIcon size={26} />}
        {off > 0 && p.is_available && <span className="sv2-ribbon">{off}% OFF</span>}
        {!p.is_available && <span className="sv2-oos">Out of stock</span>}
        <span className="sv2-corner">
          {act === 'add' && <AddOnPhoto qty={q} onAdd={() => h.onChange(p, 1)} onChange={(d) => h.onChange(p, d)} />}
          {act === 'choose' && <AddOnPhoto qty={q} label={hasVariants(p) ? 'ADD +' : 'ADD'} onAdd={() => h.onChoose(p)} />}
          {act === 'quote' && <AddOnPhoto qty={0} label="QUOTE" onAdd={() => h.onQuote(p)} />}
          {act === 'notify' && (
            <button className={`sv2-notify${h.alerted(p.id) ? ' on' : ''}`} data-fb="none" onClick={(e) => { e.stopPropagation(); h.onNotify(p); }} data-testid="store-notify-me">
              {h.alerted(p.id) ? <BellRing size={13} /> : <Bell size={13} />} {h.alerted(p.id) ? 'Notified' : 'Notify'}
            </button>
          )}
        </span>
      </span>
      {unitLine && <span className="muted tiny ellipsis">{unitLine}</span>}
      <span className="sv2-card-name">{p.name}</span>
      {p.name_kn && <span className="muted tiny ellipsis">{p.name_kn}</span>}
      {(p.min_order_qty ?? 1) > 1 && <span className="muted tiny">Min {p.min_order_qty}</span>}
      <span className="sv2-price"><b>{hasVariants(p) ? `from ${rupee(fromPrice(p))}` : rupee(p.price)}</b>{!hasVariants(p) && p.mrp != null && p.mrp > p.price && <s>{rupee(p.mrp)}</s>}</span>
    </div>
  );
}

/** Big photo, name, Kannada name, brand, unit, description, price and the add buttons; then similar items from the same shop. */
export function ProductSheet({ p, similar, canOrder, h, onClose }: { p: MenuProduct; similar: MenuProduct[]; canOrder: boolean; h: ProductHandlers; onClose: () => void }) {
  const act = productAction(p, canOrder);
  const q = h.qtyOf(p.id);
  const off = hasVariants(p) ? 0 : discountPercent(p.price, p.mrp);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="menu-sheet-backdrop" onClick={onClose} role="presentation">
      <div className="menu-sheet sv2-sheet" role="dialog" aria-label={p.name} onClick={(e) => e.stopPropagation()} data-testid="product-detail-sheet">
        <button className="icon-btn sv2-sheet-close" aria-label="Close" onClick={onClose}><X size={20} /></button>
        <div className="sv2-sheet-img">{p.image_url ? <img src={p.image_url} alt="" /> : <StoreIcon size={56} />}{off > 0 && <span className="sv2-ribbon">{off}% OFF</span>}</div>
        {p.brand && <span className="muted tiny bold">{p.brand.toUpperCase()}</span>}
        <h2 className="sv2-sheet-title">{p.name}</h2>
        {p.name_kn && <div className="muted">{p.name_kn}</div>}
        {(p.unit || p.unit_price != null) && <div className="muted small">{[p.unit, p.unit_price != null ? `${rupee(p.unit_price)}/${p.unit_label}` : null].filter(Boolean).join(' · ')}</div>}
        <div className="sv2-sheet-price">
          <b>{hasVariants(p) ? `from ${rupee(fromPrice(p))}` : rupee(p.price)}</b>
          {!hasVariants(p) && p.mrp != null && p.mrp > p.price && <><s>MRP {rupee(p.mrp)}</s><Pill tone="green">Save {rupee(p.mrp - p.price)}</Pill></>}
        </div>
        {p.description && <p className="sv2-sheet-desc">{p.description}</p>}
        {(p.min_order_qty ?? 1) > 1 && <div className="muted small">Minimum order {p.min_order_qty}</div>}
        {act === 'add' && (q > 0
          ? <div className="row space-between"><b>{q} in cart</b><AddOnPhoto qty={q} onAdd={() => h.onChange(p, 1)} onChange={(d) => h.onChange(p, d)} /></div>
          : <button className="btn btn-primary btn-lg block-btn" data-fb="none" onClick={() => h.onChange(p, 1)}>Add to cart</button>)}
        {act === 'choose' && <button className="btn btn-primary btn-lg block-btn" onClick={() => h.onChoose(p)}>{hasVariants(p) ? 'Choose an option' : 'Customise and add'}</button>}
        {act === 'quote' && <button className="btn btn-primary btn-lg block-btn" onClick={() => h.onQuote(p)}>Ask the shop for a price</button>}
        {act === 'notify' && <button className="btn btn-outline btn-lg block-btn" data-fb="none" onClick={() => h.onNotify(p)}>{h.alerted(p.id) ? <><BellRing size={18} /> We'll tell you when it's back</> : <><Bell size={18} /> Notify me when it's back</>}</button>}
        {act === 'none' && <p className="muted small">This shop is closed now.</p>}
        {similar.length > 0 && (
          <>
            <h4 className="sv2-sub">Similar items</h4>
            <div className="sv2-shelf">{similar.slice(0, 10).map((s) => <div key={s.id} className="sv2-shelf-card"><GridProductCard p={s} canOrder={canOrder} h={h} /></div>)}</div>
          </>
        )}
      </div>
    </div>
  );
}

/** Aisle view for a big shop: categories in a rail on the left, the products on the right, brand chips on top. */
export function AisleView({ menu, start, canOrder, h, footer, onClose }: { menu: StoreMenu; start: string | null; canOrder: boolean; h: ProductHandlers; footer?: ReactNode; onClose: () => void }) {
  const [cat, setCat] = useState<string | null>(start ?? menu.categories[0]?.id ?? null);
  const [brand, setBrand] = useState<string | null>(null);
  useEffect(() => setBrand(null), [cat]);
  useEffect(() => { document.body.classList.add('no-scroll'); return () => document.body.classList.remove('no-scroll'); }, []);
  const inCat = menu.products.filter((p) => p.category_id === cat);
  const brands = [...new Set(inCat.map((p) => p.brand?.trim()).filter((b): b is string => !!b))].sort();
  const shown = brand ? inCat.filter((p) => p.brand?.trim() === brand) : inCat;
  return (
    <div className="sv2-aisle" role="dialog" aria-label={`${menu.store.name}: all items`} data-testid="store-aisle-view">
      <div className="sv2-aisle-head">
        <button className="icon-btn" aria-label="Back" onClick={onClose}><ArrowLeft size={22} /></button>
        <span className="grow"><strong className="block">{menu.categories.find((c) => c.id === cat)?.name ?? 'All items'}</strong><span className="muted small">{menu.store.name}</span></span>
      </div>
      <div className="sv2-aisle-body">
        <nav className="sv2-rail" aria-label="Categories" data-testid="aisle-rail">
          {menu.categories.map((c) => {
            const photo = menu.products.find((p) => p.category_id === c.id && p.image_url)?.image_url;
            return (
              <button key={c.id} className={c.id === cat ? 'on' : ''} onClick={() => setCat(c.id)} aria-current={c.id === cat}>
                <span className="sv2-rail-img">{photo ? <img src={photo} alt="" loading="lazy" /> : <b>{c.name.charAt(0)}</b>}</span>
                <span>{c.name}</span>
              </button>
            );
          })}
        </nav>
        <div className="sv2-aisle-main">
          {brands.length >= 2 && (
            <div className="sv2-chips">
              <button className={!brand ? 'on' : ''} onClick={() => setBrand(null)}>All</button>
              {brands.map((b) => <button key={b} className={brand === b ? 'on' : ''} onClick={() => setBrand(b)}>{b}</button>)}
            </div>
          )}
          {!shown.length && <p className="muted small" style={{ padding: 16 }}>This shop has not added products in this category.</p>}
          <div className="sv2-grid aisle">{shown.map((p) => <GridProductCard key={p.id} p={p} canOrder={canOrder} h={h} />)}</div>
          {footer}
        </div>
      </div>
    </div>
  );
}

/** "Closed now · Opens tomorrow at 7 AM" and, when allowed, "You can still order now for Tomorrow, 8 AM - 10 AM". */
export function ClosedShopNote({ info, cfg }: { info: StoreOpenInfo; cfg?: StoreDeliveryCfg | null }) {
  const opens = opensLabel(info);
  const later = scheduledHint(cfg, info);
  return (
    <div className="sv2-closed-note" data-testid="closed-shop-note">
      <Clock size={24} />
      <span>
        <strong className="block">Closed now{opens ? ` · ${opens}` : ''}</strong>
        <span className={later ? 'text-primary small bold' : 'muted small'}>
          {later ? `You can still order now for ${later}.` : info.open_state === 'city_closed' ? 'Please check again later.' : 'Add items now and order when the shop opens.'}
        </span>
      </span>
    </div>
  );
}

/** The city's live offer as a strip; a click copies the code. */
export function OfferStrip({ headline, code }: { headline: string; code?: string | null }) {
  return (
    <button className="sv2-offer-strip" data-testid="store-offer-strip"
      onClick={() => { if (!code) return; void navigator.clipboard?.writeText(code).catch(() => undefined); storeFeedback.saved(); toast(`Code ${code} copied`); }}>
      <Tag size={20} />
      <span className="grow"><strong className="block">{headline}</strong>{code && <span className="small">Use code {code} at checkout · tap to copy</span>}</span>
    </button>
  );
}

type SpeechRecognitionLike = { lang: string; interimResults: boolean; maxAlternatives: number; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: (() => void) | null; onend: (() => void) | null };

/** Mic button: voice search in Kannada, Hindi or English (browsers with speech typing only; hidden elsewhere). */
export function VoiceSearchButton({ onResult }: { onResult: (text: string) => void }) {
  const Ctor = typeof window !== 'undefined' ? ((window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition
    ?? (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition) : undefined;
  const [picker, setPicker] = useState(false);
  const [listening, setListening] = useState(false);
  if (!Ctor) return null;
  const start = (lang: string) => {
    setPicker(false);
    try {
      const r = new Ctor();
      r.lang = lang; r.interimResults = false; r.maxAlternatives = 1;
      r.onresult = (e) => { const t = e.results?.[0]?.[0]?.transcript?.trim(); if (t) onResult(t); };
      r.onerror = () => { storeFeedback.error(); toast("Couldn't hear that. Please try again."); };
      r.onend = () => setListening(false);
      setListening(true);
      r.start();
    } catch { setListening(false); toast('Voice search is not available in this browser'); }
  };
  return (
    <>
      <button className={`sv2-mic${listening ? ' on' : ''}`} aria-label="Search by voice" onClick={() => setPicker(true)} data-testid="voice-search"><Mic size={20} /></button>
      {picker && (
        <div className="menu-sheet-backdrop" onClick={() => setPicker(false)} role="presentation">
          <div className="menu-sheet" role="dialog" aria-label="Search by voice" onClick={(e) => e.stopPropagation()} data-testid="voice-language-sheet">
            <h3 className="all-cats-title">Search by voice</h3>
            <p className="muted small">Choose the language you will speak in</p>
            {[['kn-IN', 'ಕನ್ನಡ  Kannada'], ['hi-IN', 'हिंदी  Hindi'], ['en-IN', 'English']].map(([code, label]) => (
              <button key={code} className="list-card" onClick={() => start(code)}><Mic size={18} className="text-primary" /> <strong>{label}</strong></button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

/** "If an item is not available" choice on the checkout of a shop order. */
export function MissingItemChoiceCard({ value, onChange }: { value: MissingItemChoice; onChange: (c: MissingItemChoice) => void }) {
  const icon = (k: MissingItemChoice) => (k === 'call' ? <Phone size={18} /> : k === 'similar' ? <Repeat size={18} /> : <Trash2 size={18} />);
  return (
    <div className="card sv2-missing" data-testid="missing-item-choice">
      <strong className="block">If an item is not available</strong>
      <span className="muted small">Local shops sometimes run out. Tell the shop what to do.</span>
      <div className="sv2-missing-row" role="radiogroup">
        {MISSING_ITEM_CHOICES.map((c) => (
          <button key={c.key} role="radio" aria-checked={value === c.key} className={value === c.key ? 'on' : ''} onClick={() => onChange(c.key)}>{icon(c.key)}<span>{c.label}</span></button>
        ))}
      </div>
    </div>
  );
}

export { ShoppingBasket };
