// Online Deals: types, parsing and the words on cards. No network here (the calls are in deals.ts), so tests can run it.

export interface DealCategory { id: string; name: string; name_kn: string | null; icon: string; color: string; count: number; image_url?: string | null }
export interface DealStore { id: string; name: string; logo_url: string | null; count: number; cover_url?: string | null }
export interface DealCard {
  id: string; title: string; category_id: string; store_id: string | null; store_name: string; store_logo: string | null;
  image_url: string | null; store_cover: string | null; category_image: string | null; offer_type: 'deal' | 'coupon'; coupon_code: string | null;
  original_price: number | null; deal_price: number | null; percent_off: number | null; ends_on: string | null; featured: boolean;
}
export interface DealShelf { category_id: string; name: string; deals: DealCard[] }
export interface DealsHome {
  enabled: boolean; disclosure: string; total: number; categories: DealCategory[]; stores: DealStore[];
  featured: DealCard[]; ending_soon: DealCard[]; shelves: DealShelf[];
}
export interface DealDetail extends DealCard { description: string | null; terms: string | null; disclosure: string; similar: DealCard[] }
export type DealSort = 'top' | 'discount' | 'price_low' | 'price_high' | 'ending' | 'new';

export const SORT_LABELS: Record<DealSort, string> = {
  top: 'Popular', discount: 'Biggest discount', price_low: 'Price: low to high', price_high: 'Price: high to low', ending: 'Ending soon', new: 'Newest',
};

export const DEFAULT_DISCLOSURE = 'Sndmart earns a small commission when you buy through these links. Your price stays the same.';

export const CATEGORY_COLORS: Record<string, string> = {
  mobiles: '#2563EB', electronics: '#0891B2', fashion_men: '#1D4ED8', fashion_women: '#DB2777', footwear: '#B45309', watches: '#7C3AED',
  beauty: '#E11D48', home_kitchen: '#059669', grocery: '#16A34A', kids: '#F59E0B', health: '#DC2626', books: '#4F46E5', travel: '#0EA5E9', other: '#64748B',
};

export const colorFor = (categoryId: string, categories: DealCategory[] = []) =>
  categories.find((c) => c.id === categoryId)?.color ?? CATEGORY_COLORS[categoryId] ?? '#6236D9';

const num = (v: unknown): number | null => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

/** Server rows -> clean cards (numbers as numbers, % only when it makes sense). */
export function toCard(o: Record<string, unknown>): DealCard {
  const pct = num(o.percent_off);
  return {
    id: String(o.id ?? ''), title: String(o.title ?? ''), category_id: String(o.category_id ?? 'other'),
    store_id: (o.store_id as string) ?? null, store_name: String(o.store_name ?? 'Online store'), store_logo: (o.store_logo as string) ?? null,
    image_url: (o.image_url as string) ?? null, store_cover: (o.store_cover as string) ?? null, category_image: (o.category_image as string) ?? null,
    offer_type: o.offer_type === 'coupon' || o.coupon_code ? 'coupon' : 'deal', coupon_code: (o.coupon_code as string) ?? null,
    original_price: num(o.original_price), deal_price: num(o.deal_price),
    percent_off: pct != null && pct >= 1 && pct < 100 ? Math.round(pct) : null,
    ends_on: o.ends_on ? String(o.ends_on).slice(0, 10) : null, featured: Boolean(o.featured),
  };
}

export const cards = (a: unknown): DealCard[] => (Array.isArray(a) ? a.map((x) => toCard(x as Record<string, unknown>)).filter((c) => c.id) : []);

export function parseHome(raw: unknown): DealsHome {
  const o = (raw ?? {}) as Record<string, unknown>;
  if (!o.enabled) return { enabled: false, disclosure: DEFAULT_DISCLOSURE, total: 0, categories: [], stores: [], featured: [], ending_soon: [], shelves: [] };
  return {
    enabled: true,
    disclosure: (o.disclosure as string) || DEFAULT_DISCLOSURE,
    total: Number(o.total ?? 0),
    categories: ((o.categories as DealCategory[]) ?? []).map((c) => ({ ...c, count: Number(c.count ?? 0) })),
    stores: ((o.stores as DealStore[]) ?? []).map((s) => ({ ...s, count: Number(s.count ?? 0) })),
    featured: cards(o.featured),
    ending_soon: cards(o.ending_soon),
    shelves: ((o.shelves as Array<Record<string, unknown>>) ?? [])
      .map((s) => ({ category_id: String(s.category_id), name: String(s.name), deals: cards(s.deals) }))
      .filter((s) => s.deals.length > 0),
  };
}

// ------------------------------------------------------------------------------------------------ words on cards

export const rupees = (v: number | null): string | null => (v == null || v <= 0 ? null : '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: v % 1 === 0 ? 0 : 2 }));

export function todayIst(now = new Date()): string {
  return new Date(now.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}

/** "Ends today", "Ends tomorrow", "3 days left"; null when there is no end date or it is more than a week away. */
export function endsLabel(endsOn: string | null, today = todayIst()): string | null {
  if (!endsOn) return null;
  const days = Math.round((Date.parse(endsOn + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86_400_000);
  if (Number.isNaN(days) || days < 0 || days > 7) return null;
  return days === 0 ? 'Ends today' : days === 1 ? 'Ends tomorrow' : `${days} days left`;
}

/** The big line on a card without a photo: "60% OFF", "₹500 OFF", "COUPON" or "DEAL". */
export function headline(d: Pick<DealCard, 'percent_off' | 'title' | 'offer_type'>): string {
  if (d.percent_off != null) return `${d.percent_off}% OFF`;
  const r = /(?:₹|rs\.?\s?)\s?([\d,]{2,7})\s*off/i.exec(d.title);
  if (r) return `₹${r[1]} OFF`;
  const p = /(\d{1,2})\s?%/.exec(d.title);
  if (p) return `${p[1]}% OFF`;
  return d.offer_type === 'coupon' ? 'COUPON' : 'DEAL';
}

// ------------------------------------------------------------------------------------------------ photos

/** Unsplash photos come in any size we ask for; uploads from City Admin are already small. */
export function sized(url: string | null | undefined, width: number): string | null {
  if (!url) return null;
  return url.startsWith('https://images.unsplash.com/') ? `${url}${url.includes('?') ? '&' : '?'}w=${width}&q=75&auto=format&fit=crop` : url;
}

/**
 * The photo a deal shows. The network sends no product photos, so: the deal's own photo (a product shot, shown whole),
 * else the store's cover photo, else the category photo (both a "scene", shown full-bleed under the discount).
 */
export function artPhoto(d: DealCard): { url: string; kind: 'product' | 'scene' } | null {
  if (d.image_url) return { url: d.image_url, kind: 'product' };
  const scene = d.store_cover ?? d.category_image;
  return scene ? { url: scene, kind: 'scene' } : null;
}
