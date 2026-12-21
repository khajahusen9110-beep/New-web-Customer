// Stores: local shops (kirana, vegetables, bakery, electronics ...) that sell through SND Mart next to Food.
// The server decides everything (which categories are on, which shops are inside the radius, the order of the
// list, the cheapest-first search). This file only calls it. When Stores is off for a city every call here answers
// "nothing", so the app looks exactly as it did before.
import { supabase } from './supabase';
import { learnSearchWord } from './searchAi';
import { getAddresses } from './repository';

export interface StoreCategory {
  id: string;
  key: string;
  name: string;
  name_kn: string | null;
  image_url: string | null;
  template: string;
  store_count: number;
}
export interface StoreDeliveryCfg {
  express_enabled: boolean;
  express_extra_fee: number;
  scheduled_enabled: boolean;
  scheduled_discount: number;
  slot_first_hour: number;
  slot_last_hour: number;
  slot_minutes: number;
  lead_minutes: number;
  max_days: number;
}
export interface StoresConfig {
  /** Express / Scheduled options of the city (older servers send none: Express only) */
  delivery?: StoreDeliveryCfg;
  stores_enabled: boolean;
  /** true: the old Groceries tab is replaced by Stores (which starts with the "SND Mart Store" card) */
  replace_grocery: boolean;
  radius_km: number;
  categories: StoreCategory[];
}
export interface StoreListItem {
  store_id: string;
  name: string;
  banner_url: string | null;
  address: string | null;
  category_id: string;
  category_name: string;
  category_name_kn: string | null;
  distance_km: number | null;
  is_open: boolean;
  is_nearest: boolean;
}
export interface StoreProductHit {
  product_id: string;
  name: string;
  price: number;
  mrp: number | null;
  unit: string | null;
  unit_price: number | null;
  unit_label: string | null;
  image_url: string | null;
  store_id: string;
  store_name: string;
  category_id: string;
  distance_km: number | null;
  total_count: number;
  /** smart search: the shop is open right now (a closed shop's items are shown but cannot be added) */
  is_open?: boolean;
  /** smart search: no exact match, these are similar items */
  is_alternative?: boolean;
  /** smart search: what the typed word was understood as (translation or spelling fix) */
  hint?: string | null;
}
export type StoreSort = 'cheapest' | 'nearest' | 'relevance';

export interface StoreMenu {
  store: {
    id: string;
    name: string;
    banner_url: string | null;
    address: string | null;
    logo_url?: string | null;
    category_id: string | null;
    category_name: string | null;
    is_open: boolean;
    prep_minutes: number | null;
    /** set by a City Admin after checking the shop (never assumed) */
    is_verified?: boolean;
    /** "open" | "closed" | "city_closed", and when a closed shop opens again */
    open_state?: string | null;
    opens_at?: string | null;
    opens_usual?: boolean;
  };
  categories: { id: string; name: string }[];
  products: {
    id: string;
    name: string;
    name_kn?: string | null;
    brand?: string | null;
    description: string | null;
    image_url: string | null;
    price: number;
    mrp: number | null;
    unit: string | null;
    unit_price: number | null;
    unit_label: string | null;
    category_id: string | null;
    is_available: boolean;
    /** Made-to-order: the shop asks for a message and/or a photo, and may need notice */
    /** The shop quotes the price for this product (the customer asks first) */
    needs_quote?: boolean;
    is_customizable?: boolean;
    custom_allow_note?: boolean;
    custom_allow_photo?: boolean;
    custom_note_label?: string | null;
    custom_required?: boolean;
    custom_lead_hours?: number;
    /** Smallest order (default 1) and the extra charge per piece for customising */
    min_order_qty?: number;
    custom_extra_charge?: number;
    /** Sizes / options with their own price (empty or missing: a plain product) */
    variants?: { id: string; label: string; label_kn?: string | null; price: number; is_available: boolean }[];
  }[];
}

export interface Loc {
  lat: number;
  lng: number;
}

const OFF: StoresConfig = { stores_enabled: false, replace_grocery: false, radius_km: 5, categories: [] };
const cfgCache = new Map<string, { at: number; v: StoresConfig }>();

/** null/OFF on any problem, so a hiccup can never show a half-working Stores. */
export async function getStoresConfig(cityId: string | null | undefined, force = false): Promise<StoresConfig> {
  if (!cityId) return OFF;
  const hit = cfgCache.get(cityId);
  if (!force && hit && Date.now() - hit.at < 60_000) return hit.v;
  try {
    const { data, error } = await supabase.rpc('get_city_stores_config', { p_city_id: cityId });
    if (error || !data) return OFF;
    const d = data as Partial<StoresConfig>;
    const v: StoresConfig = {
      stores_enabled: d.stores_enabled === true,
      replace_grocery: d.replace_grocery === true,
      radius_km: Number(d.radius_km) || 5,
      categories: Array.isArray(d.categories) ? (d.categories as StoreCategory[]) : [],
      delivery: d.delivery,
    };
    cfgCache.set(cityId, { at: Date.now(), v });
    return v;
  } catch {
    return OFF;
  }
}

// ---------- Smart loading for Stores: the last list and shop menus seen show at once, fresh data replaces them a moment later ----------
// (stale-while-revalidate). Kept in memory and on this device for 12 hours; one request is shared by every caller asking at
// the same time. Prices and stock are always checked again in the cart and at checkout.
const SWR_PREFIX = 'sndmart-swr:stores:';
const SWR_KEEP_MS = 12 * 3600e3;
const SWR_FRESH_MS = 60_000;
const swrMemo = new Map<string, { at: number; v: unknown }>();
const swrInflight = new Map<string, Promise<unknown>>();
function swrPeek<T>(key: string): T | null {
  const m = swrMemo.get(key);
  if (m) return m.v as T;
  try {
    const raw = localStorage.getItem(SWR_PREFIX + key);
    if (!raw) return null;
    const { at, v } = JSON.parse(raw) as { at: number; v: T };
    if (Date.now() - at > SWR_KEEP_MS) return null;
    swrMemo.set(key, { at: 0, v }); // known, but not fresh: the next load still asks the server
    return v;
  } catch {
    return null;
  }
}
async function swrLoad<T>(key: string, load: () => Promise<T>, force = false): Promise<T> {
  const m = swrMemo.get(key);
  if (!force && m && Date.now() - m.at < SWR_FRESH_MS) return m.v as T;
  const running = swrInflight.get(key);
  if (running) return running as Promise<T>;
  const p = (async () => {
    const v = await load();
    swrMemo.set(key, { at: Date.now(), v });
    try { localStorage.setItem(SWR_PREFIX + key, JSON.stringify({ at: Date.now(), v })); } catch { /* storage full: memory still works */ }
    return v;
  })();
  swrInflight.set(key, p);
  try { return await p; } finally { swrInflight.delete(key); }
}
const listKey = (cityId: string, loc: Loc | null, categoryId?: string | null) =>
  `list:${cityId}:${categoryId ?? ''}:${loc ? `${loc.lat.toFixed(3)},${loc.lng.toFixed(3)}` : '-'}`;
/** The last shop list seen for these filters (instant first paint), or null. */
export const peekStores = (cityId: string, loc: Loc | null, categoryId?: string | null) => swrPeek<StoreListItem[]>(listKey(cityId, loc, categoryId));
/** The last menu seen for this shop (instant first paint), or null. */
export const peekStoreMenu = (storeId: string) => swrPeek<StoreMenu>(`menu:${storeId}`);
/** Loads the menus of the first few shops in the background when the browser is idle, so opening a shop is instant. */
export function prefetchStoreMenus(storeIds: string[]) {
  const run = () => { for (const id of storeIds.slice(0, 4)) void getStoreMenu(id).catch(() => undefined); };
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
  if (idle) idle(run); else window.setTimeout(run, 800);
}

export function listStores(cityId: string, loc: Loc | null, categoryId?: string | null): Promise<StoreListItem[]> {
  return swrLoad(listKey(cityId, loc, categoryId), () => fetchStores(cityId, loc, categoryId));
}

async function fetchStores(cityId: string, loc: Loc | null, categoryId?: string | null): Promise<StoreListItem[]> {
  const { data, error } = await supabase.rpc('stores_list', {
    p_city_id: cityId,
    p_lat: loc?.lat ?? null,
    p_lng: loc?.lng ?? null,
    p_category_id: categoryId ?? null,
  });
  if (error) throw new Error(error.message || 'Could not load the shops');
  return ((data ?? []) as StoreListItem[]).map((r) => ({ ...r, distance_km: r.distance_km == null ? null : Number(r.distance_km) }));
}

export async function searchStoreProducts(
  cityId: string,
  loc: Loc | null,
  query: string,
  sort: StoreSort,
  categoryId?: string | null,
): Promise<StoreProductHit[]> {
  const args = {
    p_city_id: cityId,
    p_lat: loc?.lat ?? null,
    p_lng: loc?.lng ?? null,
    p_query: query,
    p_category_id: categoryId ?? null,
    p_sort: sort,
    p_limit: 40,
    p_offset: 0,
  };
  // smart search (typos, Kannada <-> English, similar items); the old search stays as the fallback
  let res = await supabase.rpc('stores_search_v2', args);
  if (res.error) res = await supabase.rpc('stores_search', args);
  // nothing understood (empty, or only look-alike items with no translation): let the AI learn the word, then search again once
  const first = (res.data ?? []) as StoreProductHit[];
  if (!res.error && query.trim().length >= 3 && (first.length === 0 || (first[0].is_alternative && !first[0].hint)) && (await learnSearchWord(query))) {
    const again = await supabase.rpc('stores_search_v2', args);
    if (!again.error) res = again;
  }
  const { data, error } = res;
  if (error) throw new Error(error.message || 'Search failed');
  return ((data ?? []) as StoreProductHit[]).map((r) => ({
    ...r,
    price: Number(r.price),
    mrp: r.mrp == null ? null : Number(r.mrp),
    unit_price: r.unit_price == null ? null : Number(r.unit_price),
    distance_km: r.distance_km == null ? null : Number(r.distance_km),
  }));
}

export function getStoreMenu(storeId: string, force = false): Promise<StoreMenu> {
  return swrLoad(`menu:${storeId}`, () => fetchStoreMenu(storeId), force);
}

async function fetchStoreMenu(storeId: string): Promise<StoreMenu> {
  const { data, error } = await supabase.rpc('get_store_menu', { p_store_id: storeId });
  if (error || !data) throw new Error(error?.message || 'Could not load this shop');
  const m = data as StoreMenu;
  return {
    ...m,
    categories: m.categories ?? [],
    products: (m.products ?? []).map((p) => ({ ...p, price: Number(p.price), mrp: p.mrp == null ? null : Number(p.mrp), unit_price: p.unit_price == null ? null : Number(p.unit_price) })),
  };
}

/** The customer's default saved address with a map pin; null when there is none (then the list is not ranked by distance). */
export async function getCustomerLocation(userId: string | null): Promise<Loc | null> {
  if (!userId) return null;
  try {
    const list = await getAddresses(userId);
    const a = list.find((x) => x.is_default && x.lat != null && x.lng != null) ?? list.find((x) => x.lat != null && x.lng != null);
    return a && a.lat != null && a.lng != null ? { lat: Number(a.lat), lng: Number(a.lng) } : null;
  } catch {
    return null;
  }
}

export const kmLabel = (km: number | null) => (km == null ? '' : km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`);

// ---- Express / Scheduled delivery -------------------------------------------------------------------------------
export interface StoreSlot { startIso: string; label: string }
export interface StoreSlotDay { key: string; label: string; slots: StoreSlot[] }

export { buildStoreSlots } from './storesRules';

// ---- Customised (made-to-order) products ------------------------------------------------------------------------
/** Shrinks a photo (long side 1280 px, JPEG) and stores it in the private bucket under the customer's own folder. Returns the path. */
export async function uploadCustomPhoto(userId: string, file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob: Blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not read the photo'))), 'image/jpeg', 0.82));
  const path = `${userId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from('custom-order-photos').upload(path, blob, { contentType: 'image/jpeg' });
  if (error) throw new Error(error.message || 'Photo upload failed');
  return path;
}

/** A short-lived link to show the customer their own photo again (e.g. when editing the cart). */
export async function customPhotoUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from('custom-order-photos').createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}

/** Stars, how many people gave each, and the latest written reviews of one shop. */
export interface StoreRatingSummary {
  avg_rating: number | null; review_count: number;
  distribution: Record<string, number>;
  recent: { rating: number; comment: string; name: string; created_at: string }[];
}
export async function getStoreRatingSummary(storeId: string): Promise<StoreRatingSummary | null> {
  try {
    const { data, error } = await supabase.rpc('store_rating_summary', { p_vendor_id: storeId });
    if (error || !data) return null;
    const d = data as StoreRatingSummary;
    return { ...d, avg_rating: d.avg_rating == null ? null : Number(d.avg_rating) };
  } catch { return null; }
}

/** The latest delivered order the customer has not rated yet (3 days, after a 20 minute wait); null when none. */
export interface PendingReview { order_id: string; vendor_id: string; vendor_name: string; order_number: string | null }
export async function getPendingReview(): Promise<PendingReview | null> {
  try {
    const { data, error } = await supabase.rpc('my_pending_review');
    if (error || !data) return null;
    return data as PendingReview;
  } catch { return null; }
}

/** A shop with fewer ratings than this shows "New" instead of stars, so one 5-star review cannot outrank an established shop. */
export const MIN_REVIEWS_FOR_STARS = 3;

/** Rating, review count and the free-delivery note of each shop card (server decides; nothing is invented). */
export interface StoreCardInfo {
  store_id: string; avg_rating: number | null; review_count: number; free_delivery: boolean; free_over: number | null; popular?: boolean; logo_url?: string | null;
  /** set by a City Admin after checking the shop */
  verified?: boolean;
  prep_minutes?: number | null;
  open_state?: string | null; opens_at?: string | null; opens_usual?: boolean;
  /** up to 4 products with a photo, for the strip on the card */
  top_products?: { id: string; name: string; image_url: string | null; price: number }[];
}
export async function getStoreCardInfo(cityId: string, stores: { store_id: string; distance_km: number | null }[]): Promise<Record<string, StoreCardInfo>> {
  if (!stores.length) return {};
  try {
    const { data, error } = await supabase.rpc('stores_card_info', { p_city_id: cityId, p_stores: stores.map((x) => ({ id: x.store_id, distance_km: x.distance_km })) });
    if (error || !Array.isArray(data)) return {};
    const out: Record<string, StoreCardInfo> = {};
    for (const r of data as StoreCardInfo[]) out[r.store_id] = { ...r, avg_rating: r.avg_rating == null ? null : Number(r.avg_rating), free_over: r.free_over == null ? null : Number(r.free_over) };
    return out;
  } catch { return {}; }
}

// ---- Stores v2: "Notify me", "Buy again", trending searches, home shelves (login only; empty on any problem) ----------
/** A product row of "Buy again" and the home shelves ("Under ₹99", "Deals"). */
export interface StoreQuickItem {
  product_id: string; name: string; image_url: string | null; price: number; mrp: number | null; unit: string | null;
  store_id: string; store_name: string; is_open?: boolean; needs_choice?: boolean; needs_quote?: boolean; min_order_qty?: number; distance_km?: number | null;
}
const quick = (rows: unknown): StoreQuickItem[] => (Array.isArray(rows) ? (rows as StoreQuickItem[]) : []).map((r) => ({
  ...r, price: Number(r.price), mrp: r.mrp == null ? null : Number(r.mrp), distance_km: r.distance_km == null ? null : Number(r.distance_km),
}));

export async function getMyStockAlerts(): Promise<string[]> {
  try { const { data, error } = await supabase.rpc('store_my_stock_alerts'); return error || !Array.isArray(data) ? [] : (data as string[]); } catch { return []; }
}
export async function setStockAlert(productId: string, on: boolean): Promise<void> {
  const { error } = await supabase.rpc('store_notify_me', { p_product_id: productId, p_on: on });
  if (error) throw new Error(error.message || 'Could not save');
}
export async function getBuyAgain(): Promise<StoreQuickItem[]> {
  try { const { data, error } = await supabase.rpc('store_buy_again', { p_limit: 12 }); return error ? [] : quick(data); } catch { return []; }
}
export async function getTrendingSearches(cityId: string): Promise<string[]> {
  try { const { data, error } = await supabase.rpc('stores_trending', { p_city_id: cityId, p_limit: 8 }); return error || !Array.isArray(data) ? [] : (data as string[]); } catch { return []; }
}
export async function getStoreShelf(cityId: string, kind: 'under_99' | 'deals', loc: Loc | null): Promise<StoreQuickItem[]> {
  try {
    const { data, error } = await supabase.rpc('stores_shelf', { p_city_id: cityId, p_kind: kind, p_lat: loc?.lat ?? null, p_lng: loc?.lng ?? null, p_limit: 16 });
    return error ? [] : quick(data);
  } catch { return []; }
}
