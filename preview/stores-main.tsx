// Screenshot preview only: the Stores v2 pieces with sample data, one scene per ?s= value.
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import '../src/styles.css';
import '../src/food.css';
import '../src/stores.css';
import { FloatingCartButton, ToastHost } from '../src/components/ui';
import type { StoreCardInfo, StoreListItem, StoreMenu, StoreQuickItem } from '../src/lib/stores';
import {
  AisleView, ClosedShopNote, GridProductCard, MissingItemChoiceCard, OfferStrip, ProductSheet, QuickShelf, SearchSuggestions, ShopCardV2,
  ShopFilterRow, ShopNameHits, StoresCartBar, StoresErrorCard, type MenuProduct, type ProductHandlers,
} from '../src/pages/stores/v2';
import { StoreHero, StoreInfo, StoreCatTiles } from '../src/pages/stores/StoreHead';
import type { ShopFilter } from '../src/lib/storesRules';
import type { MissingItemChoice } from '../src/lib/storesRules';

const COLORS = [['#ffe0b2', '#ef6c00'], ['#c8e6c9', '#2e7d32'], ['#ffcdd2', '#c62828'], ['#d1c4e9', '#5e35b1'], ['#b3e5fc', '#0277bd'], ['#fff9c4', '#f9a825']];
const img = (label: string) => {
  let h = 0; for (const c of label) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [bg, fg] = COLORS[h % COLORS.length];
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><rect width="240" height="240" fill="${bg}"/><circle cx="120" cy="125" r="70" fill="${fg}"/><text x="120" y="150" font-size="72" font-family="Arial" font-weight="700" fill="#fff" text-anchor="middle">${label.charAt(0)}</text></svg>`);
};
const tomorrow7 = (() => { const d = new Date(Date.now() + 5.5 * 3600e3); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 1, 30)).toISOString(); })();
const cfg = { express_enabled: true, express_extra_fee: 0, scheduled_enabled: true, scheduled_discount: 0, slot_first_hour: 8, slot_last_hour: 21, slot_minutes: 120, lead_minutes: 120, max_days: 2 };

const shops: StoreListItem[] = [
  { store_id: 's1', name: 'Sri Balaji Kirana', banner_url: img('Balaji'), address: null, category_id: 'c1', category_name: 'Kirana & Grocery', category_name_kn: null, distance_km: 0.8, is_open: true, is_nearest: true },
  { store_id: 's2', name: 'Green Leaf Sabzi', banner_url: img('Green'), address: null, category_id: 'c2', category_name: 'Vegetables & Fruits', category_name_kn: null, distance_km: 1.6, is_open: true, is_nearest: false },
  { store_id: 's3', name: 'Sweet Home Bakery', banner_url: img('Sweet'), address: null, category_id: 'c3', category_name: 'Bakery & Cakes', category_name_kn: null, distance_km: 2.4, is_open: false, is_nearest: false },
];
const thumbs = (...n: string[]) => n.map((x, i) => ({ id: 't' + x, name: x, image_url: img(x), price: [45, 62, 30, 120][i % 4] }));
const info: Record<string, StoreCardInfo> = {
  s1: { store_id: 's1', avg_rating: 4.6, review_count: 128, free_delivery: true, free_over: 199, popular: true, logo_url: img('Balaji'), verified: true, prep_minutes: 10, open_state: 'open', top_products: thumbs('Atta', 'Dal', 'Oil', 'Rice') },
  s2: { store_id: 's2', avg_rating: null, review_count: 1, free_delivery: false, free_over: null, verified: false, prep_minutes: 8, open_state: 'open', top_products: thumbs('Tomato', 'Onion', 'Banana', 'Spinach') },
  s3: { store_id: 's3', avg_rating: 4.2, review_count: 22, free_delivery: false, free_over: null, logo_url: img('Sweet'), verified: true, prep_minutes: 20, open_state: 'closed', opens_at: tomorrow7, top_products: thumbs('Cake', 'Bun', 'Cookies') },
};
const P = (id: string, name: string, price: number, mrp: number | null, unit: string | null, extra: Partial<MenuProduct> = {}): MenuProduct => ({
  id, name, description: 'Freshly packed by the shop. Same price as the shop counter.', image_url: img(name), price, mrp, unit, unit_price: null, unit_label: null, category_id: 'c1', is_available: true, brand: 'Tata', ...extra,
});
const products: MenuProduct[] = [
  P('p1', 'Toor Dal', 128, 150, '1 kg', { name_kn: 'ತೊಗರಿ ಬೇಳೆ' }), P('p2', 'Sunflower Oil', 165, null, '1 L'), P('p3', 'Aashirvaad Atta', 290, 320, '5 kg', { name_kn: 'ಗೋಧಿ ಹಿಟ್ಟು' }),
  P('p4', 'Sona Masoori Rice', 62, null, null, { is_available: false }), P('p5', 'Sugar', 46, 50, '1 kg', { name_kn: 'ಸಕ್ಕರೆ' }),
  P('p6', 'Groundnuts', 70, null, '500 g', { variants: [{ id: 'v1', label: '500 g', price: 70, is_available: true }, { id: 'v2', label: '1 kg', price: 133, is_available: true }] }),
];
const menu: StoreMenu = {
  store: { id: 's1', name: 'Sri Balaji Kirana', banner_url: img('Balaji Kirana'), address: 'Main Road, Sindhanur', logo_url: img('Balaji'), category_id: 'c1', category_name: 'Kirana & Grocery', is_open: true, prep_minutes: 10, is_verified: true, open_state: 'open' },
  categories: [{ id: 'c1', name: 'Staples' }, { id: 'c2', name: 'Oil & Ghee' }, { id: 'c3', name: 'Snacks' }, { id: 'c4', name: 'Personal care' }],
  products,
};
const quick: StoreQuickItem[] = [
  { product_id: 'p5', name: 'Sugar', image_url: img('Sugar'), price: 46, mrp: 50, unit: '1 kg', store_id: 's1', store_name: 'Sri Balaji Kirana', is_open: true },
  { product_id: 'q2', name: 'Tomato', image_url: img('Tomato'), price: 28, mrp: null, unit: '1 kg', store_id: 's2', store_name: 'Green Leaf Sabzi', is_open: true },
  { product_id: 'q3', name: 'Milk', image_url: img('Milk'), price: 27, mrp: null, unit: '500 ml', store_id: 's1', store_name: 'Sri Balaji Kirana', is_open: true },
  { product_id: 'q4', name: 'Bread', image_url: img('Bread'), price: 40, mrp: 45, unit: '400 g', store_id: 's3', store_name: 'Sweet Home Bakery', is_open: false },
];

function useHandlers(): ProductHandlers {
  const [qty, setQty] = useState<Record<string, number>>({ p1: 2 });
  const [alerts, setAlerts] = useState<string[]>(['p4']);
  return {
    qtyOf: (id) => qty[id] ?? 0, alerted: (id) => alerts.includes(id),
    onChange: (p, d) => setQty((q) => ({ ...q, [p.id]: Math.max(0, (q[p.id] ?? 0) + d) })), onChoose: () => undefined, onQuote: () => undefined,
    onNotify: (p) => setAlerts((a) => (a.includes(p.id) ? a.filter((x) => x !== p.id) : [...a, p.id])), onOpen: () => undefined,
  };
}

function Home() {
  const [filters, setFilters] = useState<ShopFilter[]>(['open']);
  return (
    <div className="page stores-page">
      <div className="content-pad narrow stack">
        <div className="search-bar"><span className="muted">Search products in nearby shops</span></div>
        <SearchSuggestions recent={['milk', 'toor dal']} trending={['atta', 'sugar', 'onion']} onPick={() => undefined} onClear={() => undefined} />
        <h3 className="section-title">Shops near you <span className="muted small">· 3</span></h3>
        <ShopFilterRow selected={filters} showMine onToggle={(f) => setFilters((c) => (c.includes(f) ? c.filter((x) => x !== f) : [...c, f]))} />
        {shops.map((s) => <ShopCardV2 key={s.store_id} s={s} info={info[s.store_id]} cfg={cfg} favourite={s.store_id === 's1'} offer="50% OFF up to ₹100 · code SND50" onFavourite={() => undefined} />)}
        <QuickShelf title="Buy again" subtitle="From your past shop orders" items={quick} qtyOf={(i) => (i.product_id === 'p5' ? 2 : 0)} onAdd={() => undefined} testId="buy-again-row" />
        <QuickShelf title="Under ₹99" subtitle="Everyday items from open shops near you" items={quick.slice().reverse()} qtyOf={() => 0} onAdd={() => undefined} testId="under-99-row" />
        <div style={{ height: 90 }} />
      </div>
      <StoresCartBar cart={[{ user_id: 'u', product_id: 'p1', vendor_id: 's1', quantity: 2 }, { user_id: 'u', product_id: 'q2', vendor_id: 's2', quantity: 1 }]} />
    </div>
  );
}

function Shop({ closed = false }: { closed?: boolean }) {
  const h = useHandlers();
  const s = closed ? { ...menu.store, name: 'Sweet Home Bakery', category_name: 'Bakery & Cakes', is_open: false, open_state: 'closed', opens_at: tomorrow7 } : menu.store;
  return (
    <div className="page stores-page">
      <div className="content-pad narrow stack">
        <StoreHero s={s} />
        <StoreInfo s={s} />
        {closed && <ClosedShopNote info={s} cfg={cfg} />}
        {!closed && <OfferStrip headline="50% OFF up to ₹100" code="SND50" />}
        <div className="store-cats-sticky"><StoreCatTiles menu={menu} cat="rec" onSelect={() => undefined} /></div>
        <div className="sv2-grid">{products.map((p) => <GridProductCard key={p.id} p={p} canOrder h={h} />)}</div>
        <div style={{ height: 140 }} />
      </div>
      <div className="floating-cart-wrap"><FloatingCartButton itemCount={2} total={closed ? 128 : 159} freeDeliveryAt={199} onClick={() => undefined} /></div>
    </div>
  );
}

function Sheet() {
  const h = useHandlers();
  return <div className="page"><Shop /><ProductSheet p={products[0]} similar={products.slice(1)} canOrder h={h} onClose={() => undefined} /></div>;
}

function Aisle() {
  const h = useHandlers();
  const big: StoreMenu = { ...menu, products: [1, 2, 3, 4].flatMap((k) => products.map((p) => ({ ...p, id: p.id + k, category_id: `c${(k % 4) + 1}` }))) };
  return <AisleView menu={big} start="c2" canOrder h={h} onClose={() => undefined} footer={<div className="floating-cart-wrap"><FloatingCartButton itemCount={3} total={410} freeDeliveryAt={199} onClick={() => undefined} /></div>} />;
}

function Misc() {
  const [c, setC] = useState<MissingItemChoice>('similar');
  return (
    <div className="page"><div className="content-pad narrow stack">
      <div className="search-bar"><b>bal</b></div>
      <ShopNameHits shops={shops.slice(0, 1)} />
      <StoresErrorCard message="Failed to fetch" onRetry={() => undefined} />
      <MissingItemChoiceCard value={c} onChange={setC} />
    </div></div>
  );
}

const scene = new URLSearchParams(location.search).get('s') ?? 'home';
const View = { home: Home, shop: () => <Shop />, closed: () => <Shop closed />, sheet: Sheet, aisle: Aisle, misc: Misc }[scene] ?? Home;
createRoot(document.getElementById('root')!).render(
  <StrictMode><MemoryRouter><View /><ToastHost /></MemoryRouter></StrictMode>,
);
