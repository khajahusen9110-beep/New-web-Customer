// Pure helpers for the vendor's offers (no network): the same rules as the server, so the website shows what the checkout will take.
import type { MenuItem } from './api';

export interface FlashSale { id: string; title: string; percent: number; product_ids: string[]; ends_at: string }
export interface Bundle { id: string; title: string; buy: number; get: number; product_ids: string[]; ends_at: string | null }
export interface Rating { avg: number; count: number }
export interface PublicReview { id: string; name: string; rating: number; comment: string | null; product_id?: string | null; reply: string | null; on: string }
export interface StorefrontExtras {
  flash_sales: FlashSale[];
  bundles: Bundle[];
  ratings: Record<string, Rating>;
  store_rating: Rating | null;
  reviews: PublicReview[];
  loyalty: { earn_per_100: number; point_value: number; max_percent: number; min: number } | null;
  referral: { discount: number; min_order: number; reward_points: number } | null;
  /** wholesale rates by product id: buy min_qty or more, pay price per piece (items without sizes only) */
  bulk?: Record<string, BulkTier[]>;
}
export interface BulkTier { min_qty: number; price: number }

/** The rate per piece at this quantity, or null when no wholesale rate applies. */
export function bulkUnit(tiers: BulkTier[] | undefined, qty: number): number | null {
  const hit = [...(tiers ?? [])].sort((a, b) => b.min_qty - a.min_qty).find((t) => qty >= t.min_qty);
  return hit ? hit.price : null;
}

/** "10+ Rs 55 each · 25+ Rs 50 each", lowest quantity first. */
export function bulkText(tiers: BulkTier[] | undefined): string {
  return [...(tiers ?? [])].sort((a, b) => a.min_qty - b.min_qty)
    .map((t) => `${t.min_qty}+ Rs ${Number.isInteger(t.price) ? t.price : t.price.toFixed(2)} each`).join(' · ');
}
export interface CustomerAccount {
  points: { balance: number; point_value: number; min: number; earn_per_100: number; history: { kind: string; points: number; note: string | null; on: string }[] } | null;
  referral: { code: string | null; discount: number; reward_points: number; joined: number } | null;
  wishlist: string[];
  to_review: { order_id: string; on: string; items: { product_id: string; name: string }[] | null; reviewed: string[] }[];
}


const covers = (ids: string[], id: string) => ids.length === 0 || ids.includes(id);

/** The flash sale that gives this item the most, if one runs now. */
export function flashFor(ex: StorefrontExtras, itemId: string, now = Date.now()): FlashSale | null {
  return ex.flash_sales.filter((f) => covers(f.product_ids, itemId) && Date.parse(f.ends_at) > now).sort((a, b) => b.percent - a.percent)[0] ?? null;
}

/** The buy-X-get-Y offer on this item, if any (the one with the most free per item bought). */
export function bundleFor(ex: StorefrontExtras, itemId: string, now = Date.now()): Bundle | null {
  return ex.bundles.filter((b) => covers(b.product_ids, itemId) && (!b.ends_at || Date.parse(b.ends_at) > now)).sort((a, b) => b.get / (b.buy + b.get) - a.get / (a.buy + a.get))[0] ?? null;
}

/** The price after a flash sale, rounded like the server (paise). */
export const salePrice = (price: number, percent: number) => Math.round(price * (100 - percent)) / 100;

/** "Buy 2 get 1 free". */
export const bundleText = (b: Pick<Bundle, 'buy' | 'get'>) => `Buy ${b.buy} get ${b.get} free`;

/** What the offers take off one cart line, the same rule as the server: the better of the sale and the buy-X-get-Y, never both. */
export function lineOffer(ex: StorefrontExtras, itemId: string, unit: number, qty: number, now = Date.now()): number {
  const f = flashFor(ex, itemId, now);
  const b = bundleFor(ex, itemId, now);
  const flash = f ? Math.round(qty * unit * f.percent) / 100 : 0;
  const free = b ? Math.floor(qty / (b.buy + b.get)) * b.get * unit : 0;
  return Math.max(flash, free);
}

/** "2h 15m left", "15m left", "ends soon". */
export function timeLeft(endsAt: string, now = Date.now()): string {
  const m = Math.floor((Date.parse(endsAt) - now) / 60_000);
  if (m <= 1) return 'ends soon';
  if (m < 60) return `${m}m left`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ${m % 60}m left`;
  return `${Math.floor(h / 24)} days left`;
}

/** ★ 4.3 (12) */
export const ratingText = (r: Rating | null | undefined) => (r && r.count > 0 ? `★ ${Number(r.avg).toFixed(1)} (${r.count})` : null);

// ---------------------------------------------------------------- recently viewed (this phone only)

const RECENT_KEY = (sfId: string) => `sf-recent-${sfId}`;
export function readRecent(sfId: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY(sfId)) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 12) : [];
  } catch {
    return [];
  }
}
export function pushRecent(list: string[], id: string, max = 12): string[] {
  return [id, ...list.filter((x) => x !== id)].slice(0, max);
}
export function rememberViewed(sfId: string, id: string) {
  try {
    localStorage.setItem(RECENT_KEY(sfId), JSON.stringify(pushRecent(readRecent(sfId), id)));
  } catch {
    // private mode: nothing is remembered
  }
}

/** Items of the menu in the order of the ids, leaving out what is gone. */
export function pickItems(all: MenuItem[], ids: string[]): MenuItem[] {
  const by = new Map(all.map((i) => [i.id, i] as const));
  return ids.map((id) => by.get(id)).filter((i): i is MenuItem => !!i);
}

