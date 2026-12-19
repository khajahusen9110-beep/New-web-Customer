// Food home listing helpers: sort, filter chips, distance and delivery-time estimates, veg mode,
// menu filters and offer milestones. Pure functions only (no imports at run time), so the rules
// can be tested with `npm test` without a browser. Same rules as the Android app's FoodListing.kt.
import type { Coupon, PriceTier, ResolvedProduct, Vendor } from './types';

export type FoodListSort = 'relevance' | 'rating' | 'distance' | 'cost_low' | 'cost_high';

export const FOOD_SORT_LABEL: Record<FoodListSort, string> = {
  relevance: 'Relevance',
  rating: 'Rating: High to Low',
  distance: 'Distance: Nearest first',
  cost_low: 'Cost: Low to High',
  cost_high: 'Cost: High to Low',
};

export interface FoodListFilters {
  sort: FoodListSort;
  ratingFourPlus: boolean;
  openNow: boolean;
  nearby: boolean;
  favouritesOnly: boolean;
}

export const DEFAULT_FOOD_FILTERS: FoodListFilters = {
  sort: 'relevance',
  ratingFourPlus: false,
  openNow: false,
  nearby: false,
  favouritesOnly: false,
};

/** True when anything other than the default order is applied (the list is then shown flat). */
export function foodFiltersActive(f: FoodListFilters): boolean {
  return f.sort !== 'relevance' || f.ratingFourPlus || f.openNow || f.nearby || f.favouritesOnly;
}

export function foodFiltersCount(f: FoodListFilters): number {
  return [f.sort !== 'relevance', f.ratingFourPlus, f.openNow, f.nearby, f.favouritesOnly].filter(Boolean).length;
}

/** Distance under which a restaurant counts as "Nearby". */
export const NEARBY_KM = 3;

/** Rank of a hotel's price tier for cost sorting; unknown tiers sit in the middle. */
export function priceTierRank(tier: string | null | undefined): number {
  switch ((tier ?? '').toLowerCase()) {
    case 'low_budget':
    case 'low':
    case 'budget':
      return 0;
    case 'luxury':
    case 'premium':
    case 'high':
      return 2;
    default:
      return 1;
  }
}

/** "₹ · Budget", "₹₹ · Mid-range", "₹₹₹ · Premium", or null when the tier isn't known. */
export function priceTierLabel(tier: string | null | undefined): string | null {
  switch ((tier ?? '').toLowerCase()) {
    case 'low_budget':
    case 'low':
    case 'budget':
      return '₹ · Budget';
    case 'medium':
    case 'mid':
      return '₹₹ · Mid-range';
    case 'luxury':
    case 'premium':
    case 'high':
      return '₹₹₹ · Premium';
    default:
      return null;
  }
}

/**
 * Applies the filter chips and the chosen sort. `isOpen` decides "Open now"; `ratings` holds the
 * average rating per hotel (0 or missing = no reviews yet); `distancesKm` the distance from the
 * customer's delivery address (missing = unknown, sorted last). Relevance keeps the given order.
 */
export function applyFoodListFilters(
  hotels: Vendor[],
  filters: FoodListFilters,
  ratings: Record<string, number>,
  distancesKm: Record<string, number>,
  favourites: string[],
  isOpen: (v: Vendor) => boolean,
): Vendor[] {
  let list = hotels;
  if (filters.openNow) list = list.filter(isOpen);
  if (filters.ratingFourPlus) list = list.filter((v) => (ratings[v.id] ?? 0) >= 4);
  if (filters.nearby) list = list.filter((v) => (distancesKm[v.id] ?? Number.MAX_VALUE) <= NEARBY_KM);
  if (filters.favouritesOnly) {
    const fav = new Set(favourites);
    list = list.filter((v) => fav.has(v.id));
  }
  if (filters.sort === 'relevance') return list;

  const byName = (a: Vendor, b: Vendor) => a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  const openRank = (v: Vendor) => (isOpen(v) ? 0 : 1);
  const key = (v: Vendor): number => {
    switch (filters.sort) {
      case 'rating':
        return -(ratings[v.id] ?? 0);
      case 'distance':
        return distancesKm[v.id] ?? Number.MAX_VALUE;
      case 'cost_low':
        return priceTierRank(v.effective_price_tier);
      case 'cost_high':
        return -priceTierRank(v.effective_price_tier);
      default:
        return 0;
    }
  };
  // Closed restaurants always go below open ones, whatever the sort.
  return [...list].sort((a, b) => openRank(a) - openRank(b) || key(a) - key(b) || byName(a, b));
}

/** Great-circle distance in kilometres between two points. */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(Math.min(Math.max(a, 0), 1)));
}

/** Distance from the customer to each hotel that has coordinates (over 50 km is left out as unreliable). */
export function hotelDistancesKm(hotels: Vendor[], at: { lat: number; lng: number } | null): Record<string, number> {
  const out: Record<string, number> = {};
  if (!at) return out;
  for (const v of hotels) {
    const lat = v.latitude;
    const lng = v.longitude;
    if (lat == null || lng == null || (lat === 0 && lng === 0)) continue;
    const km = distanceKm(at.lat, at.lng, Number(lat), Number(lng));
    if (km <= 50) out[v.id] = km;
  }
  return out;
}

/** "1.2 km" or "450 m". */
export function distanceLabel(km: number): string {
  if (km < 1) return `${Math.max(50, Math.floor(Math.round(km * 1000) / 50) * 50)} m`;
  return `${km.toFixed(1)} km`;
}

/**
 * Rough delivery time from distance: about 15 minutes to prepare plus about 4 minutes per km,
 * rounded to 5 minutes and shown as a 5-minute window ("25-30 min"). It is only an estimate, so
 * the page never presents it as a promise.
 */
export function deliveryEtaLabel(km: number | null | undefined): string | null {
  if (km == null || Number.isNaN(km) || km < 0) return null;
  const minutes = 15 + km * 4;
  const low = Math.min(90, Math.max(15, Math.round(minutes / 5) * 5));
  return `${low}-${low + 5} min`;
}

/** Turns a products row's is_veg / food_type into true (veg), false (non-veg) or null (not marked). */
export function vegFlagOf(isVeg: boolean | null | undefined, foodType: string | null | undefined): boolean | null {
  if (isVeg === true || isVeg === false) return isVeg;
  const t = (foodType ?? '').trim().toLowerCase().replace(/[-\s]/g, '_');
  if (!t) return null;
  if (['veg', 'vegetarian', 'pure_veg', 'vegan', 'jain'].includes(t)) return true;
  if (['non_veg', 'nonveg', 'non_vegetarian', 'egg', 'eggetarian', 'chicken', 'mutton', 'fish'].includes(t)) return false;
  return null;
}

/** Veg mode keeps only dishes marked veg (unmarked dishes are hidden, since we can't vouch for them). */
export function vegOnly<T extends Pick<ResolvedProduct, 'isVeg'>>(items: T[], enabled: boolean): T[] {
  return enabled ? items.filter((p) => p.isVeg === true) : items;
}

/** Menu filter chips on a restaurant's page. */
export type MenuDiet = 'all' | 'veg' | 'non_veg';

export function filterMenuItems<T extends Pick<ResolvedProduct, 'isVeg' | 'isFeatured'>>(
  items: T[],
  diet: MenuDiet,
  bestsellerOnly: boolean,
): T[] {
  return items.filter((p) => {
    const dietOk = diet === 'all' ? true : diet === 'veg' ? p.isVeg === true : p.isVeg === false;
    return dietOk && (!bestsellerOnly || p.isFeatured);
  });
}

/** Menu search: name or description contains the text (case ignored). */
export function matchesDishQuery(p: Pick<ResolvedProduct, 'name' | 'description'>, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return p.name.toLowerCase().includes(q) || (p.description ?? '').toLowerCase().includes(q);
}

/** A cart amount that unlocks something (free delivery, a coupon's minimum order). */
export interface OfferMilestone {
  key: string;
  amount: number;
  title: string;
  subtitle: string;
}

/** Milestones the cart has just crossed going up from `previous` to `current` (none when it went down). */
export function newlyReachedMilestones(previous: number, current: number, milestones: OfferMilestone[]): OfferMilestone[] {
  if (current <= previous) return [];
  return milestones.filter((m) => m.amount > 0 && previous < m.amount && current >= m.amount);
}

/** Free delivery and the city coupon's minimum order, as milestones for the unlock banner. */
export function offerMilestones(
  freeDeliveryAt: number | null | undefined,
  coupon: Pick<Coupon, 'code' | 'min_order_amount'> | null | undefined,
  couponTitle: string | null,
): OfferMilestone[] {
  const out: OfferMilestone[] = [];
  if (freeDeliveryAt != null && freeDeliveryAt > 0) {
    out.push({
      key: 'free_delivery',
      amount: freeDeliveryAt,
      title: 'Free delivery unlocked!',
      subtitle: `Your cart is above ₹${Math.trunc(freeDeliveryAt)}`,
    });
  }
  const min = Number(coupon?.min_order_amount ?? 0);
  if (coupon && min > 0 && coupon.code && couponTitle) {
    out.push({ key: `coupon_${coupon.code}`, amount: min, title: `${couponTitle} unlocked!`, subtitle: `Apply ${coupon.code} at checkout` });
  }
  return out;
}

/** "₹60 aur add karo, 50% OFF unlock hoga" style nudge text, or null when nothing is left to unlock. */
export function unlockNudgeText(cartTotal: number, milestones: OfferMilestone[]): string | null {
  const next = milestones.filter((m) => cartTotal > 0 && cartTotal < m.amount).sort((a, b) => a.amount - b.amount)[0];
  if (!next) return null;
  const left = Math.ceil(next.amount - cartTotal);
  const what = next.key === 'free_delivery' ? 'free delivery' : next.title.replace(/ unlocked!$/, '');
  return `Add ₹${left} more to unlock ${what}`;
}

/** Tier key from a URL value, or null. */
export function asPriceTier(v: string | null | undefined): PriceTier | null {
  return v === 'luxury' || v === 'medium' || v === 'low_budget' ? v : null;
}
