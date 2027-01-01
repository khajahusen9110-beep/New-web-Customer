// Words, pictures and quick filters for the Property and Second-hand pages.
// The same rules as the Android app (ui/screens/market/SectionText.kt). Pure functions only, so tests can run them.
import type { MarketFilter, MarketListing } from './market';

// small copies of market.ts helpers, so this file has no runtime imports (tests run it straight in node)
function attrValue(key: string, value: string): string {
  const v = value.trim();
  if (key.includes('year') || v.length < 4 || !/^\d+$/.test(v)) return v;
  return Number(v).toLocaleString('en-IN');
}
function shortDate(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]}`;
}

/** A short name for each Second-hand group or type (the server's slug). Unknown ones keep their name. */
export function secondHandLabel(slug: string | null | undefined, name: string): string {
  const m: Record<string, string> = {
    veh_two: 'Bikes', vehicles: 'Cars & autos', farm: 'Tractor & farm', mob_phone: 'Mobiles', mobiles: 'Electronics',
    app_furniture: 'Furniture', app_heavy: 'Appliances', other_items: 'More items',
  };
  return (slug && m[slug]) || name;
}

export function secondHandEmoji(slug: string | null | undefined, name = ''): string {
  const m: Record<string, string> = {
    veh_two: '🏍️', vehicles: '🚗', veh_car: '🚗', veh_commercial: '🛺', farm: '🚜', farm_tractor: '🚜', farm_tools: '🌾',
    mob_phone: '📱', mobiles: '💻', mob_laptop: '💻', mob_camera: '📷', app_furniture: '🛋️', app_heavy: '📺',
    other_cycle: '🚲', other_kids: '🧸', other_books: '📚', other_sports: '🏏', other_home: '🍳',
  };
  return (slug && m[slug]) || (/bike/i.test(name) ? '🏍️' : '📦');
}

export function propertyLabel(slug: string | null | undefined, name: string): string {
  const m: Record<string, string> = {
    rent_house: 'House for rent', pg_room: 'PG / Room', rent_commercial: 'Shop for rent',
    sale_house: 'Buy house', sale_commercial: 'Buy shop', plots_land: 'Plots & land',
  };
  return (slug && m[slug]) || name;
}

export function propertyEmoji(slug: string | null | undefined): string {
  if (!slug) return '🏘️';
  const m: Record<string, string> = { rent_house: '🔑', pg_room: '🛏️', rent_commercial: '🏪', sale_house: '🏡', sale_commercial: '🏢', plots_land: '📐' };
  return m[slug] ?? '🏠';
}

/** "Just now", "40 min ago", "3 h ago", "2 days ago", or "" when the time cannot be read. */
export function postedAgo(iso: string | null | undefined, nowMs = Date.now()): string {
  if (!iso || iso.length < 19) return '';
  const ms = Date.parse(iso.replace(' ', 'T').slice(0, 19) + 'Z');
  if (Number.isNaN(ms)) return '';
  const min = Math.floor((nowMs - ms) / 60_000);
  if (min < 2) return 'Just now';
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h ago`;
  if (min < 2 * 24 * 60) return '1 day ago';
  if (min < 30 * 24 * 60) return `${Math.floor(min / (24 * 60))} days ago`;
  return shortDate(iso);
}

const CONDITION_TEXT: Record<string, string> = { new: 'New', like_new: 'Like new', good: 'Good', fair: 'Fair' };

/** The one line that tells a used thing apart: "2019 · 25,000 km", "Samsung · 128 GB · Like new". */
export function itemFacts(l: Pick<MarketListing, 'attrs' | 'condition'>): string | null {
  const a = l.attrs ?? {};
  const parts: string[] = [];
  if (a.year) parts.push(a.year);
  if (a.km_driven) parts.push(`${attrValue('km_driven', a.km_driven)} km`);
  if (a.hours_used) parts.push(`${attrValue('hours_used', a.hours_used)} hours`);
  if (!a.year && a.brand && a.brand !== 'Other') parts.push(a.brand);
  if (a.storage) parts.push(a.storage);
  if (a.item_type && a.item_type !== 'Other' && parts.length < 2) parts.push(a.item_type);
  if (a.owners && parts.length < 3) parts.push(a.owners);
  const cond = l.condition ? CONDITION_TEXT[l.condition] : undefined;
  if (cond && parts.length < 3) parts.push(cond);
  return parts.slice(0, 3).join(' · ') || null;
}

/** "2 BHK · 850 sq ft · Family", "Boys · 2 sharing · Food included". */
export function propertyFacts(l: Pick<MarketListing, 'attrs'>): string | null {
  const a = l.attrs ?? {};
  const parts: string[] = [];
  const kind = a.bhk ?? a.property_type;
  if (kind) parts.push(kind);
  if (a.for_whom) parts.push(a.for_whom);
  if (a.sharing) parts.push(a.sharing);
  if (a.space_type) parts.push(a.space_type);
  if (a.plot_type) parts.push(a.plot_type);
  const sq = a.area_sqft ?? a.built_area;
  if (sq) parts.push(`${attrValue('area_sqft', sq)} sq ft`);
  if (a.area) parts.push(`${attrValue('area', a.area)} ${(a.area_unit ?? 'sq ft').toLowerCase()}`);
  if (a.furnishing && a.furnishing !== 'Unfurnished') parts.push(a.furnishing);
  if (a.rent_to) parts.push(a.rent_to);
  if (a.food_included === 'Yes') parts.push('Food included');
  return parts.slice(0, 3).join(' · ') || null;
}

/** Who posted a property, as the seller said it. */
export function posterOf(l: Pick<MarketListing, 'attrs'>): 'Owner' | 'Broker' | 'Builder' | null {
  const p = l.attrs?.poster_type;
  return p === 'Owner' || p === 'Broker' || p === 'Builder' ? p : null;
}

/** A one-tap filter above the list. It only ever adds or removes its own part of the filter. */
export interface QuickChip { label: string; maxPrice?: number; attrKey?: string; attrValues?: string[] }

export function chipOn(q: QuickChip, f: MarketFilter): boolean {
  const priceOk = q.maxPrice == null || f.maxPrice === q.maxPrice;
  const have = q.attrKey ? f.attrs[q.attrKey] ?? [] : [];
  const attrOk = !q.attrKey || (q.attrValues ?? []).every((v) => have.includes(v));
  return priceOk && attrOk;
}

export function toggleChip(q: QuickChip, f: MarketFilter): MarketFilter {
  const on = chipOn(q, f);
  let next: MarketFilter = { ...f, attrs: { ...f.attrs } };
  if (q.maxPrice != null) next = { ...next, minPrice: null, maxPrice: on ? null : q.maxPrice };
  if (q.attrKey) {
    const now = next.attrs[q.attrKey] ?? [];
    const vals = q.attrValues ?? [];
    const set = on ? now.filter((v) => !vals.includes(v)) : Array.from(new Set([...now, ...vals]));
    if (set.length) next.attrs[q.attrKey] = set;
    else delete next.attrs[q.attrKey];
  }
  return next;
}

const OWNER: QuickChip = { label: 'Owner only', attrKey: 'poster_type', attrValues: ['Owner'] };
const GOOD_PAPERS: QuickChip = { label: 'A / E-Khata', attrKey: 'khata', attrValues: ['A Khata', 'E-Khata'] };
const LOAN: QuickChip = { label: 'Bank loan possible', attrKey: 'loan_ok', attrValues: ['Yes'] };

/** Quick filters for the property type that is picked (null = all property). */
export function propertyQuickChips(slug: string | null | undefined): QuickChip[] {
  switch (slug) {
    case 'rent_house': return [
      { label: 'Under ₹8,000', maxPrice: 8000 }, { label: '2 BHK', attrKey: 'bhk', attrValues: ['2 BHK'] },
      { label: 'Family', attrKey: 'rent_to', attrValues: ['Family'] }, OWNER,
      { label: 'Furnished', attrKey: 'furnishing', attrValues: ['Semi-furnished', 'Fully furnished'] },
    ];
    case 'pg_room': return [
      { label: 'Under ₹4,000', maxPrice: 4000 }, { label: 'Boys', attrKey: 'for_whom', attrValues: ['Boys'] },
      { label: 'Girls', attrKey: 'for_whom', attrValues: ['Girls'] }, { label: 'Food included', attrKey: 'food_included', attrValues: ['Yes'] },
    ];
    case 'rent_commercial': return [
      { label: 'Under ₹15,000', maxPrice: 15000 }, { label: 'Shop', attrKey: 'space_type', attrValues: ['Shop'] },
      { label: 'Office', attrKey: 'space_type', attrValues: ['Office'] }, { label: 'Godown', attrKey: 'space_type', attrValues: ['Godown / Warehouse'] },
    ];
    case 'sale_house': return [{ label: 'Under ₹30 lakh', maxPrice: 3_000_000 }, GOOD_PAPERS, OWNER, LOAN];
    case 'sale_commercial': return [{ label: 'Shop', attrKey: 'space_type', attrValues: ['Shop'] }, GOOD_PAPERS, OWNER, LOAN];
    case 'plots_land': return [
      { label: 'Residential plot', attrKey: 'plot_type', attrValues: ['Residential plot'] },
      { label: 'Farm land', attrKey: 'plot_type', attrValues: ['Agricultural land', 'Farm house land'] },
      GOOD_PAPERS, { label: 'Corner plot', attrKey: 'corner_plot', attrValues: ['Yes'] }, OWNER,
    ];
    default: return [];
  }
}

export const SECOND_HAND_QUICK: QuickChip[] = [
  { label: 'Under ₹2,000', maxPrice: 2000 },
  { label: 'Under ₹10,000', maxPrice: 10000 },
  { label: 'Under ₹50,000', maxPrice: 50000 },
];

/** The post form's title for the section it was opened from. */
export function postTitle(section: string | null | undefined): string {
  return section === 'item' ? 'Sell an item' : section === 'property' ? 'Post a property' : section === 'job' ? 'Post a job' : 'New listing';
}

/** Big sale prices the way people say them: ₹28 lakh, ₹3.95 lakh, ₹1.2 crore. null = show the normal price. */
export function lakhPrice(price: number, period: string): string | null {
  if (period !== 'once' || price < 100_000) return null;
  const trim = (v: number) => String(Math.round(v * 100) / 100);
  return price >= 10_000_000 ? `₹${trim(price / 10_000_000)} crore` : `₹${trim(price / 100_000)} lakh`;
}

/** The grey text in the search box: only the sections this city shows (same words as the app). */
export function searchHint(foodOn: boolean, storesOn: boolean): string {
  if (foodOn && storesOn) return 'Search food, shops, homes, items';
  if (foodOn) return 'Search food, homes, bikes';
  if (storesOn) return 'Search shops, homes, bikes';
  return 'Search homes, plots, bikes, mobiles';
}

/** A few words to tap when the search box is empty. */
export function searchTries(foodOn: boolean, storesOn: boolean): string[] {
  const words = [foodOn ? 'Biryani' : null, storesOn ? 'Milk' : null, '2 BHK', 'Bike'].filter((w): w is string => !!w);
  return foodOn || storesOn ? words : [...words, 'Plot', 'Mobile', 'Shop for rent'];
}

/**
 * A title made from the answers when the seller leaves it empty: the most telling answers first, then the type
 * and the area. Always 3 to 120 characters, as the server wants. Same rule as the app's autoTitle.
 */
export function autoTitle(category: string | null | undefined, values: Record<string, string>, locality: string): string {
  const order = ['bhk', 'property_type', 'space_type', 'for_whom', 'plot_type', 'area', 'brand', 'model', 'vehicle_type', 'device_type', 'item_type', 'appliance_type', 'furniture_type', 'year'];
  const picked: string[] = [];
  for (const k of order) {
    const v = values[k]?.trim();
    if (!v) continue;
    const text = k === 'area' ? [v, values.area_unit].filter(Boolean).join(' ') : v;
    if (!picked.includes(text)) picked.push(text);
    if (picked.length === 3) break;
  }
  const parts = [...picked, category?.trim() || null, locality.trim() || null].filter((p): p is string => !!p);
  const text = (parts.join(' · ') || 'Post').slice(0, 120);
  return text.length < 3 ? `${text} post` : text;
}
