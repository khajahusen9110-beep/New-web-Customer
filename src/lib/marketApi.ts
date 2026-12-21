// Marketplace server calls. The server (mp_* tables and functions) decides everything: who may sell, the
// distance rule, review, scam checks. This file only asks and shows. Same calls as the Android app's
// MarketRepository, so both read and write the same data.
import { supabase, SUPABASE_URL } from './supabase';
import {
  friendlyError,
  MARKET_PHOTO_MAX_BYTES,
  PHOTO_LONG_SIDES,
  PHOTO_QUALITIES,
  dHash,
  filterArgsOn,
  type MarketApplicant,
  type MarketApplication,
  type MarketBlocked,
  type MarketCategory,
  type MarketDetail,
  type MarketField,
  type MarketFilter,
  type MarketListing,
  type MarketOffer,
  type MarketSaved,
  type MarketSeller,
  type MarketSellerCard,
  type MarketSettings,
  type MarketStat,
  type MarketUnlock,
} from './market';

type Row = Record<string, unknown>;

const MEDIA_BUCKET = 'mp-listing-media';
const PRIVATE_BUCKET = 'mp-private';

const str = (o: Row, k: string): string | null => {
  const v = o[k];
  return v == null || v === '' ? null : String(v);
};
const num = (o: Row, k: string): number | null => {
  const v = o[k];
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const bool = (o: Row, k: string) => o[k] === true;
const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

export const publicUrl = (bucket: string, path: string) => `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${path}`;

function fail(e: { message?: string } | null, fallback: string): never {
  throw new Error(friendlyError(e?.message, fallback));
}

async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}, fallback = 'Could not complete'): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) fail(error, fallback);
  return data as T;
}

const rows = (d: unknown): Row[] => (Array.isArray(d) ? (d as Row[]) : d ? [d as Row] : []);
const featuredNow = (o: Row) => (str(o, 'featured_until') ?? '') > new Date().toISOString();

// ----------------------------------------------------------------------------- settings & categories

export async function getMarketSettings(cityId: string): Promise<MarketSettings> {
  const { data, error } = await supabase
    .from('mp_settings')
    .select('marketplace_enabled,post_radius_km,banner_title,banner_subtitle,contact_unlock_enabled,contact_unlock_amount,boost_enabled,boost_price,boost_days,seller_review_hours,require_listing_video,require_place_selfie')
    .eq('city_id', cityId)
    .maybeSingle();
  if (error) fail(error, 'Could not load');
  const o = (data ?? {}) as Row;
  return {
    enabled: bool(o, 'marketplace_enabled'),
    postRadiusKm: num(o, 'post_radius_km') ?? 5,
    bannerTitle: str(o, 'banner_title'),
    bannerSubtitle: str(o, 'banner_subtitle'),
    unlockFee: bool(o, 'contact_unlock_enabled') ? num(o, 'contact_unlock_amount') ?? 0 : 0,
    boostEnabled: bool(o, 'boost_enabled'),
    boostPrice: num(o, 'boost_price') ?? 0,
    boostDays: num(o, 'boost_days') ?? 7,
    reviewHours: num(o, 'seller_review_hours') ?? 24,
    requireListingVideo: bool(o, 'require_listing_video'),
    requirePlaceSelfie: bool(o, 'require_place_selfie'),
  };
}

const enabledCache = new Map<string, { at: number; on: boolean }>();
/** Is the Marketplace on in this city? Cached for 5 minutes (it decides whether the Market tab shows). */
export async function isMarketEnabled(cityId: string): Promise<boolean> {
  const c = enabledCache.get(cityId);
  if (c && Date.now() - c.at < 5 * 60_000) return c.on;
  const { data } = await supabase.from('mp_settings').select('marketplace_enabled').eq('city_id', cityId).maybeSingle();
  const on = (data as Row | null)?.marketplace_enabled === true;
  enabledCache.set(cityId, { at: Date.now(), on });
  return on;
}

/** category id -> number of live posts. null if it could not be read: then nothing is hidden. */
export async function getCategoryCounts(cityId: string): Promise<Record<string, number> | null> {
  try {
    const d = await rpc('mp_category_counts', { p_city_id: cityId });
    return Object.fromEntries(rows(d).map((r) => [String(r.category_id), Number(r.n ?? 0)]));
  } catch {
    return null;
  }
}

let categoriesCache: MarketCategory[] | null = null;
export async function getCategories(): Promise<MarketCategory[]> {
  if (categoriesCache) return categoriesCache;
  const { data, error } = await supabase
    .from('mp_categories')
    .select('id,parent_id,slug,name_en,listing_kind,min_price,sort_order,image_path')
    .order('sort_order', { ascending: true });
  if (error) fail(error, 'Could not load');
  categoriesCache = rows(data).map((o) => ({
    id: String(o.id),
    parentId: str(o, 'parent_id'),
    name: str(o, 'name_en') ?? '',
    kind: str(o, 'listing_kind') ?? '',
    minPrice: num(o, 'min_price') ?? 0,
    imageUrl: str(o, 'image_path') ? publicUrl(MEDIA_BUCKET, String(o.image_path)) : null,
    slug: str(o, 'slug'),
  }));
  return categoriesCache;
}

export async function getFields(categoryId: string): Promise<MarketField[]> {
  const { data, error } = await supabase
    .from('mp_category_fields')
    .select('key,label_en,field_type,options,is_required,placeholder_en')
    .eq('category_id', categoryId)
    .order('sort_order', { ascending: true });
  if (error) fail(error, 'Could not load');
  return rows(data).map((o) => ({
    key: str(o, 'key') ?? '',
    label: str(o, 'label_en') ?? '',
    type: str(o, 'field_type') ?? 'text',
    options: arr(o.options),
    required: bool(o, 'is_required'),
    placeholder: str(o, 'placeholder_en'),
  }));
}

// ----------------------------------------------------------------------------- browse

function parseNearbyRow(o: Row): MarketListing {
  const path = str(o, 'cover_path');
  return {
    id: String(o.id),
    title: str(o, 'title') ?? '',
    price: num(o, 'price') ?? 0,
    period: str(o, 'price_period') ?? 'once',
    condition: str(o, 'condition'),
    locality: str(o, 'locality'),
    categoryName: str(o, 'category_name') ?? '',
    sellerName: str(o, 'seller_name'),
    sellerVerified: bool(o, 'seller_verified'),
    distanceKm: num(o, 'distance_km'),
    coverUrl: path ? publicUrl(str(o, 'cover_bucket') ?? MEDIA_BUCKET, path) : null,
    hasVideo: bool(o, 'has_video'),
    badges: arr(o.badges),
    needsConfirmation: bool(o, 'needs_confirmation'),
    status: 'live',
    lat: num(o, 'lat'),
    lng: num(o, 'lng'),
    featured: bool(o, 'featured'),
    rating: num(o, 'seller_rating'),
    ratingCount: num(o, 'seller_rating_count') ?? 0,
    reviewReason: null,
    kind: str(o, 'listing_kind'),
    photoCount: num(o, 'photo_count') ?? (path ? 1 : 0),
    sellerType: str(o, 'seller_type'),
    expiresAt: null,
    categoryId: str(o, 'category_id'),
    publishedAt: str(o, 'published_at'),
    attrs: attrsOf(o.attributes),
  };
}

/** The post's details as plain text values; empty ones are left out. */
function attrsOf(v: unknown): Record<string, string> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  return Object.fromEntries(
    Object.entries(v as Record<string, unknown>)
      .map(([k, x]) => [k, x == null ? '' : String(x)] as [string, string])
      .filter(([, x]) => x.trim() !== ''),
  );
}

export async function getNearby(p: {
  cityId: string;
  lat: number | null;
  lng: number | null;
  radiusKm: number;
  categoryId: string | null;
  query: string;
  sort: string;
  offset?: number;
  limit?: number;
  filter?: MarketFilter | null;
  /** property / item / job: only that section's posts. An older server does not know it; then the page filters itself. */
  kind?: string | null;
}): Promise<{ items: MarketListing[]; total: number }> {
  const f = p.filter;
  const on = f ? filterArgsOn(f) : false;
  const attrs = on && f ? Object.fromEntries(Object.entries(f.attrs).filter(([, v]) => v.length > 0)) : {};
  const args = {
    p_city_id: p.cityId,
    p_lat: p.lat,
    p_lng: p.lng,
    p_radius_km: p.radiusKm,
    p_category_id: p.categoryId,
    p_query: p.query,
    p_sort: p.sort,
    p_limit: p.limit ?? 20,
    p_offset: p.offset ?? 0,
    p_min_price: on && f ? f.minPrice : null,
    p_max_price: on && f ? f.maxPrice : null,
    p_attrs: on && Object.keys(attrs).length ? attrs : null,
    p_seller_type: on && f ? f.sellerType : null,
  };
  let kindOnServer = !!p.kind;
  let d: unknown;
  if (p.kind) {
    try {
      d = await rpc('mp_nearby_listings', { ...args, p_listing_kind: p.kind }, 'Could not load posts');
    } catch {
      kindOnServer = false;
    }
  }
  if (!kindOnServer) d = await rpc('mp_nearby_listings', args, 'Could not load posts');
  const list = rows(d);
  const items = list.map(parseNearbyRow).filter((l) => !p.kind || kindOnServer || !l.kind || l.kind === p.kind);
  return { items, total: list.length ? Math.max(items.length, kindOnServer ? Number(list[0].total_count ?? list.length) : items.length) : 0 };
}

const DETAIL_COLS =
  'id,seller_id,city_id,category_id,title,description,price,price_period,deposit,condition,locality,attributes,status,review_reason,seller_name,seller_verified,needs_confirmation,last_confirmed_at,published_at,expires_at,featured_until,seller_rating,seller_rating_count,lat_public,lng_public';
const DETAIL_JOINS = 'mp_categories(name_en,listing_kind),mp_listing_media(kind,storage_bucket,storage_path,sort_order),mp_listing_events(event_type,old_value,new_value,created_at)';

export async function getDetail(listingId: string): Promise<MarketDetail> {
  const { data, error } = await supabase.from('mp_listings').select(`${DETAIL_COLS},${DETAIL_JOINS}`).eq('id', listingId).maybeSingle();
  if (error) fail(error, 'Could not load');
  const o = data as Row | null;
  if (!o) throw new Error('This listing is not available any more.');
  const media = rows(o.mp_listing_media);
  const photos = media
    .filter((m) => m.kind === 'photo')
    .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
    .map((m) => publicUrl(String(m.storage_bucket), String(m.storage_path)));
  const v = media.find((m) => m.kind === 'video');
  const video = v ? publicUrl(String(v.storage_bucket), String(v.storage_path)) : null;
  const history = rows(o.mp_listing_events)
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
    .map((e) => {
      const day = String(e.created_at ?? '').slice(0, 10);
      const nv = (e.new_value ?? {}) as Row;
      const ov = (e.old_value ?? {}) as Row;
      switch (e.event_type) {
        case 'posted': return `${day}: Posted at ₹${nv.price ?? ''}`;
        case 'price_changed': return `${day}: Price changed ₹${ov.price ?? ''} to ₹${nv.price ?? ''}`;
        case 'confirmed_available': return `${day}: Seller confirmed it is still available`;
        case 'updated': return `${day}: Seller edited the listing`;
        default: return null;
      }
    })
    .filter((x): x is string => !!x);
  const raw = (o.attributes ?? {}) as Record<string, unknown>;
  const sellerId = String(o.seller_id);
  const categoryId = str(o, 'category_id');
  const [badgeRows, questions] = await Promise.all([
    supabase.from('mp_badges').select('badge').or(`listing_id.eq.${listingId},seller_id.eq.${sellerId}`).then((r) => (r.error ? [] : rows(r.data))),
    categoryId ? getFields(categoryId).catch(() => [] as MarketField[]) : Promise.resolve([] as MarketField[]),
  ]);
  const order = new Map(questions.map((f, i) => [f.key, i]));
  const attributes = Object.entries(raw)
    .map(([k, val]) => [k, val == null ? '' : String(val)] as [string, string])
    .filter(([, val]) => val.trim() !== '')
    .sort((a, b) => (order.get(a[0]) ?? 1e9) - (order.get(b[0]) ?? 1e9));
  const attrLabels = Object.fromEntries(questions.filter((q) => attributes.some(([k]) => k === q.key)).map((q) => [q.key, q.label]));
  const badges = Array.from(new Set(badgeRows.map((b) => String(b.badge))));
  const cat = (o.mp_categories ?? {}) as Row;
  const lat = num(o, 'lat_public');
  const lng = num(o, 'lng_public');
  const listing: MarketListing = {
    id: String(o.id),
    title: str(o, 'title') ?? '',
    price: num(o, 'price') ?? 0,
    period: str(o, 'price_period') ?? 'once',
    condition: str(o, 'condition'),
    locality: str(o, 'locality'),
    categoryName: str(cat, 'name_en') ?? '',
    sellerName: str(o, 'seller_name'),
    sellerVerified: bool(o, 'seller_verified'),
    distanceKm: null,
    coverUrl: photos[0] ?? null,
    hasVideo: video != null,
    badges,
    needsConfirmation: bool(o, 'needs_confirmation'),
    status: str(o, 'status') ?? 'live',
    lat,
    lng,
    featured: featuredNow(o),
    rating: num(o, 'seller_rating'),
    ratingCount: num(o, 'seller_rating_count') ?? 0,
    reviewReason: str(o, 'review_reason'),
    kind: str(cat, 'listing_kind'),
    photoCount: photos.length,
    sellerType: null,
    expiresAt: str(o, 'expires_at'),
  };
  return {
    listing,
    description: str(o, 'description'),
    deposit: num(o, 'deposit'),
    sellerId,
    lat,
    lng,
    attributes,
    attrLabels,
    photos,
    videoUrl: video,
    history,
    badges,
    lastConfirmedAt: str(o, 'last_confirmed_at'),
    sellerRating: num(o, 'seller_rating'),
    sellerRatingCount: num(o, 'seller_rating_count') ?? 0,
    kind: listing.kind,
    approximate: true,
  };
}

/** Counted once per person per day by the server. Never fails the page. */
export async function trackView(listingId: string, deviceHash: string | null) {
  await supabase.rpc('mp_track_view', { p_listing_id: listingId, p_device: deviceHash }).then(() => undefined, () => undefined);
}

// ----------------------------------------------------------------------------- offers & reports

export const makeOffer = (listingId: string, amount: number, message: string | null) =>
  rpc('mp_make_offer', { p_listing_id: listingId, p_amount: amount, p_message: message?.trim() || null });

export const respondOffer = (offerId: string, action: 'accept' | 'reject' | 'counter', counter: number | null = null) =>
  rpc('mp_respond_offer', { p_offer_id: offerId, p_action: action, p_counter_amount: counter });

export const withdrawOffer = (offerId: string) => rpc('mp_withdraw_offer', { p_offer_id: offerId });

async function insert(table: string, body: Row) {
  const { error } = await supabase.from(table).insert(body);
  if (error) fail(error, 'Could not save');
}

export const reportListing = (listingId: string, reason: string, note: string | null) =>
  insert('mp_reports', { listing_id: listingId, reason, note: note?.trim() || null });

/** Phone / WhatsApp of the other side, only after an offer was accepted. */
export async function getContact(offerId: string): Promise<string | null> {
  const list = rows(await rpc('mp_get_contact', { p_offer_id: offerId }));
  const other = list.find((r) => r.party !== 'me') ?? list[0];
  return other ? str(other, 'whatsapp') ?? str(other, 'phone') : null;
}

export async function getUnlockInfo(offerId: string): Promise<MarketUnlock> {
  const o = rows(await rpc('mp_unlock_info', { p_offer_id: offerId }))[0] ?? {};
  return { required: bool(o, 'required'), amount: num(o, 'amount') ?? 0, paid: bool(o, 'paid') };
}

export async function getMyOffers(userId: string): Promise<MarketOffer[]> {
  const { data, error } = await supabase
    .from('mp_offers')
    .select('id,listing_id,amount,message,made_by,status,buyer_id,created_at,mp_listings(title,seller_id)')
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) fail(error, 'Could not load');
  return rows(data).map((o) => {
    const l = (o.mp_listings ?? {}) as Row;
    const sellerSide = l.seller_id === userId;
    return {
      id: String(o.id),
      listingId: String(o.listing_id),
      listingTitle: str(l, 'title') ?? '',
      amount: num(o, 'amount') ?? 0,
      message: str(o, 'message'),
      madeBy: str(o, 'made_by') ?? '',
      status: str(o, 'status') ?? '',
      isMine: (sellerSide ? 'seller' : 'buyer') === o.made_by,
      sellerSide,
      createdAt: str(o, 'created_at') ?? '',
    };
  });
}

export async function getOfferLocation(offerId: string): Promise<[number, number]> {
  const o = rows(await rpc('mp_offer_location', { p_offer_id: offerId }))[0];
  if (!o || num(o, 'lat') == null) throw new Error('Location is not available.');
  return [num(o, 'lat')!, num(o, 'lng')!];
}

// ----------------------------------------------------------------------------- payments (unlock fee, boost)

export interface PayOrder { keyId: string; amount: number; currency: string; razorpayOrderId: string }

async function marketPayment(body: Row, fallback: string): Promise<Row> {
  const { data, error } = await supabase.functions.invoke('market-payment', { body });
  if (error) {
    let msg = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx) {
        const j = (await ctx.json()) as Row;
        msg = str(j, 'message') ?? str(j, 'error') ?? msg;
      }
    } catch {
      /* keep the plain message */
    }
    fail({ message: msg }, fallback);
  }
  return (data ?? {}) as Row;
}

const toOrder = (o: Row): PayOrder => ({
  keyId: String(o.key_id),
  amount: Number(o.amount),
  currency: str(o, 'currency') ?? 'INR',
  razorpayOrderId: String(o.razorpay_order_id),
});

export const createUnlockOrder = async (offerId: string) => toOrder(await marketPayment({ action: 'create', offer_id: offerId }, 'Could not start payment'));
export const verifyUnlock = (offerId: string, orderId: string, paymentId: string, signature: string) =>
  marketPayment({ action: 'verify', offer_id: offerId, razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature }, 'Could not confirm the payment');
export const syncUnlock = (offerId: string) => marketPayment({ action: 'sync', offer_id: offerId }, 'sync').catch(() => undefined);

export const createBoostOrder = async (listingId: string) =>
  toOrder(await marketPayment({ action: 'create', kind: 'boost', listing_id: listingId }, 'Could not start payment'));
export const verifyBoost = (listingId: string, orderId: string, paymentId: string, signature: string) =>
  marketPayment(
    { action: 'verify', kind: 'boost', listing_id: listingId, razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature },
    'Could not confirm the payment',
  );
export const syncBoost = (listingId: string) => marketPayment({ action: 'sync', kind: 'boost', listing_id: listingId }, 'sync').catch(() => undefined);

// ----------------------------------------------------------------------------- AI helper

/** Kannada <-> English for a post. */
export async function translatePost(title: string, description: string | null, target: 'en' | 'kn'): Promise<[string, string | null]> {
  const { data, error } = await supabase.functions.invoke('market-ai', { body: { action: 'translate', title, description, target } });
  if (error) fail(error, 'Could not translate');
  const o = (data ?? {}) as Row;
  return [str(o, 'title') ?? title, str(o, 'description')];
}

/** The server asks AI about a freshly posted listing; a risky one goes to the City Admin. Never fails the post. */
export async function scamCheck(listingId: string) {
  await supabase.functions.invoke('market-ai', { body: { action: 'scam_check', listing_id: listingId } }).catch(() => undefined);
}

// ----------------------------------------------------------------------------- seller

export async function getMySeller(userId: string): Promise<MarketSeller | null> {
  const { data, error } = await supabase.from('mp_seller_profiles').select('status,display_name,rejection_reason').eq('user_id', userId).maybeSingle();
  if (error) fail(error, 'Could not load');
  const o = data as Row | null;
  return o ? { status: str(o, 'status') ?? '', displayName: str(o, 'display_name') ?? '', rejectionReason: str(o, 'rejection_reason') } : null;
}

export const submitSeller = (cityId: string, name: string, type: string, videoPath: string | null, idPath: string | null, phone: string) =>
  rpc('mp_submit_seller', {
    p_city_id: cityId, p_display_name: name, p_seller_type: type, p_selfie_video_path: videoPath, p_id_proof_path: idPath, p_phone: phone,
  });

function parseOwnRow(o: Row): MarketListing {
  const media = rows(o.mp_listing_media).filter((m) => m.kind === 'photo').sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0));
  const cover = media[0];
  const cat = (o.mp_categories ?? {}) as Row;
  return {
    id: String(o.id),
    title: str(o, 'title') ?? '',
    price: num(o, 'price') ?? 0,
    period: str(o, 'price_period') ?? 'once',
    condition: null,
    locality: str(o, 'locality'),
    categoryName: str(cat, 'name_en') ?? '',
    sellerName: str(o, 'seller_name'),
    sellerVerified: bool(o, 'seller_verified'),
    distanceKm: null,
    coverUrl: cover ? publicUrl(String(cover.storage_bucket), String(cover.storage_path)) : null,
    hasVideo: false,
    badges: [],
    needsConfirmation: bool(o, 'needs_confirmation'),
    status: str(o, 'status') ?? '',
    lat: num(o, 'lat_public'),
    lng: num(o, 'lng_public'),
    featured: featuredNow(o),
    rating: num(o, 'seller_rating'),
    ratingCount: num(o, 'seller_rating_count') ?? 0,
    reviewReason: str(o, 'review_reason'),
    kind: str(cat, 'listing_kind'),
    photoCount: media.length,
    sellerType: null,
    expiresAt: str(o, 'expires_at'),
  };
}

export async function getMyListings(userId: string): Promise<MarketListing[]> {
  const { data, error } = await supabase
    .from('mp_listings')
    .select('id,title,price,price_period,locality,status,review_reason,seller_name,seller_verified,needs_confirmation,expires_at,mp_categories(name_en,listing_kind),mp_listing_media(kind,storage_bucket,storage_path,sort_order)')
    .eq('seller_id', userId)
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) fail(error, 'Could not load');
  return rows(data).map(parseOwnRow);
}

export const markSold = (id: string) => rpc('mp_mark_sold', { p_listing_id: id });
export const confirmAvailable = (id: string) => rpc('mp_confirm_available', { p_listing_id: id });
export const renewListing = (id: string) => rpc('mp_renew_listing', { p_listing_id: id });

export async function createDraft(p: {
  categoryId: string; title: string; description: string; price: number; period: string; deposit: number | null; condition: string | null;
  lat: number; lng: number; locality: string | null; attributes: Record<string, string>; deviceLat: number; deviceLng: number; deviceHash: string;
}): Promise<string> {
  const id = await rpc<string>('mp_create_listing_draft', {
    p_category_id: p.categoryId, p_title: p.title, p_description: p.description.trim() || null, p_price: p.price, p_price_period: p.period,
    p_deposit: p.deposit, p_condition: p.condition, p_lat: p.lat, p_lng: p.lng, p_locality: p.locality, p_attributes: p.attributes,
    p_device_lat: p.deviceLat, p_device_lng: p.deviceLng, p_device_hash: p.deviceHash,
    // a browser cannot tell a faked location; the server's other checks still run
    p_mock_location: false,
  });
  return String(id).replace(/"/g, '').trim();
}

export const addMedia = (listingId: string, kind: string, bucket: string, path: string, order: number, sha: string | null, size: number, phash: string | null = null) =>
  insert('mp_listing_media', {
    listing_id: listingId, kind, storage_bucket: bucket, storage_path: path, sort_order: order, sha256: sha, size_bytes: size,
    ...(phash != null ? { phash } : {}),
  });

/** Returns the status the server chose: live, or pending_review (the City Admin checks first). */
export const publishListing = async (listingId: string) => String(await rpc('mp_publish_listing', { p_listing_id: listingId })).replace(/"/g, '').trim();

// ----------------------------------------------------------------------------- growth: favourites, alerts, blocks, rating, stats

export async function getFavoriteIds(): Promise<Set<string>> {
  const { data, error } = await supabase.from('mp_favorites').select('listing_id').limit(500);
  return error ? new Set() : new Set(rows(data).map((r) => String(r.listing_id)));
}
export const addFavorite = (listingId: string) => insert('mp_favorites', { listing_id: listingId });
export async function removeFavorite(listingId: string) {
  const { error } = await supabase.from('mp_favorites').delete().eq('listing_id', listingId);
  if (error) fail(error, 'Could not save');
}

/** My saved posts, newest saved first. Sold or hidden posts stay, so the person sees why they are gone. */
export async function getFavorites(): Promise<MarketListing[]> {
  const { data, error } = await supabase
    .from('mp_favorites')
    .select('created_at,mp_listings(id,title,price,price_period,locality,status,seller_name,seller_verified,needs_confirmation,featured_until,seller_rating,seller_rating_count,lat_public,lng_public,mp_categories(name_en),mp_listing_media(kind,storage_bucket,storage_path,sort_order))')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) fail(error, 'Could not load');
  return rows(data).map((r) => r.mp_listings as Row | null).filter((x): x is Row => !!x).map(parseOwnRow);
}

export async function getSavedSearches(): Promise<MarketSaved[]> {
  const { data, error } = await supabase.from('mp_saved_searches').select('id,label,city_id,category_id,query,max_price').order('created_at', { ascending: false }).limit(20);
  if (error) fail(error, 'Could not load');
  return rows(data).map((o) => ({
    id: String(o.id), label: str(o, 'label') ?? str(o, 'query') ?? 'Saved search', cityId: String(o.city_id),
    categoryId: str(o, 'category_id'), query: str(o, 'query'), maxPrice: num(o, 'max_price'),
  }));
}
export const saveSearch = (cityId: string, categoryId: string | null, query: string | null, maxPrice: number | null, label: string | null) =>
  insert('mp_saved_searches', { city_id: cityId, category_id: categoryId, query: query?.trim() || null, max_price: maxPrice, label: label?.trim() || null });
export async function deleteSavedSearch(id: string) {
  const { error } = await supabase.from('mp_saved_searches').delete().eq('id', id);
  if (error) fail(error, 'Could not save');
}

export const blockSeller = (sellerId: string) => insert('mp_user_blocks', { blocked_id: sellerId });
export async function unblockSeller(sellerId: string) {
  const { error } = await supabase.from('mp_user_blocks').delete().eq('blocked_id', sellerId);
  if (error) fail(error, 'Could not save');
}
export const reportSeller = (sellerId: string, reason: string, note: string | null) =>
  insert('mp_seller_reports', { seller_id: sellerId, reason, note: note?.trim() || null });
export const rateSeller = (offerId: string, stars: number, comment: string | null) =>
  rpc('mp_rate_seller', { p_offer_id: offerId, p_stars: stars, p_comment: comment?.trim() || null });

export async function getSellerStats(): Promise<MarketStat[]> {
  return rows(await rpc('mp_seller_stats', {}, 'Could not load')).map((o) => ({
    listingId: String(o.listing_id), title: str(o, 'title') ?? '', status: str(o, 'status') ?? '', price: num(o, 'price') ?? 0,
    featured: featuredNow(o), viewsTotal: num(o, 'views_total') ?? 0, views7d: num(o, 'views_7d') ?? 0, favourites: num(o, 'favourites') ?? 0,
    offers: num(o, 'offers_total') ?? 0, offersPending: num(o, 'offers_pending') ?? 0,
  }));
}

export async function getSellerCard(sellerId: string): Promise<MarketSellerCard | null> {
  try {
    const o = rows(await rpc('mp_seller_card', { p_seller_id: sellerId }))[0];
    if (!o) return null;
    return {
      name: str(o, 'display_name') ?? 'Seller', sellerType: str(o, 'seller_type') ?? 'individual', verified: bool(o, 'verified'),
      memberSince: str(o, 'member_since'), ratingAvg: num(o, 'rating_avg'), ratingCount: num(o, 'rating_count') ?? 0,
      livePosts: num(o, 'live_posts') ?? 0, soldPosts: num(o, 'sold_posts') ?? 0, badges: arr(o.badges),
    };
  } catch {
    return null;
  }
}

export async function getMyBlocks(): Promise<MarketBlocked[]> {
  return rows(await rpc('mp_my_blocks', {}, 'Could not load')).map((o) => ({ id: String(o.blocked_id), name: str(o, 'display_name') ?? 'Seller' }));
}

// ----------------------------------------------------------------------------- jobs

export const applyJob = (listingId: string, name: string, phone: string | null, experience: string | null, note: string | null) =>
  rpc('mp_apply_job', { p_listing_id: listingId, p_name: name.trim(), p_phone: phone || null, p_experience: experience || null, p_note: note?.trim() || null });
export const withdrawApplication = (id: string) => rpc('mp_withdraw_application', { p_id: id });
export const setApplicationStatus = (id: string, status: string) => rpc('mp_set_application_status', { p_id: id, p_status: status });

export async function getMyApplicationStatus(listingId: string, userId: string): Promise<string | null> {
  const { data } = await supabase.from('mp_applications').select('status').eq('listing_id', listingId).eq('applicant_id', userId).maybeSingle();
  return (data as Row | null) ? str(data as Row, 'status') : null;
}

export async function getJobApplicants(listingId: string): Promise<MarketApplicant[]> {
  return rows(await rpc('mp_job_applicants', { p_listing_id: listingId }, 'Could not load')).map((o) => ({
    id: String(o.id), name: str(o, 'name') ?? '', phone: str(o, 'phone') ?? '', experience: str(o, 'experience'), note: str(o, 'note'),
    status: str(o, 'status') ?? 'applied', isNew: bool(o, 'is_new'), createdAt: str(o, 'created_at') ?? '',
  }));
}

/** listing id -> [applied, new] for my own jobs. */
export async function getApplicantCounts(): Promise<Record<string, [number, number]>> {
  try {
    return Object.fromEntries(rows(await rpc('mp_job_applicant_counts')).map((o) => [String(o.listing_id), [Number(o.total ?? 0), Number(o.new_count ?? 0)]]));
  } catch {
    return {};
  }
}

export async function getMyApplications(): Promise<MarketApplication[]> {
  return rows(await rpc('mp_my_applications', {}, 'Could not load')).map((o) => ({
    id: String(o.id), listingId: String(o.listing_id), title: str(o, 'title') ?? '', employerName: str(o, 'employer_name'),
    salary: num(o, 'salary') ?? 0, period: str(o, 'price_period') ?? 'month', locality: str(o, 'locality'),
    listingStatus: str(o, 'listing_status') ?? '', status: str(o, 'status') ?? '', employerPhone: str(o, 'employer_phone'), createdAt: str(o, 'created_at') ?? '',
  }));
}

// ----------------------------------------------------------------------------- uploads and photos

export async function sha256Hex(data: ArrayBuffer | Uint8Array): Promise<string> {
  const buf = data instanceof Uint8Array ? data : new Uint8Array(data);
  const d = await crypto.subtle.digest('SHA-256', buf as BufferSource);
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The same kind of device fingerprint as the app: a hash, never the raw id. */
export const deviceHash = (deviceId: string) => sha256Hex(new TextEncoder().encode(`sndmart-mp:${deviceId}`));

/** Uploads to the user's own folder in a marketplace bucket. Returns the path. */
export async function uploadMarketFile(userId: string, bucket: 'mp-listing-media' | 'mp-private', blob: Blob, ext: string): Promise<string> {
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: blob.type || undefined, upsert: false });
  if (error) {
    const m = error.message || '';
    throw new Error(/413|too large|exceeded/i.test(m) ? 'File is too big. Record a shorter video.' : friendlyError(m, 'Upload failed'));
  }
  return path;
}

export { MEDIA_BUCKET, PRIVATE_BUCKET };

async function canvasToBlob(c: HTMLCanvasElement, q: number): Promise<Blob> {
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read this photo'))), 'image/jpeg', q));
}

/** Shrinks a photo to about 50 KB (the biggest size and best quality that fits), upright. null if it cannot be read. */
export async function compressMarketPhoto(file: Blob, maxBytes = MARKET_PHOTO_MAX_BYTES): Promise<Blob | null> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    const long = Math.max(bmp.width, bmp.height);
    let last: Blob | null = null;
    for (const side of PHOTO_LONG_SIDES) {
      const scale = Math.min(1, side / long);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bmp.width * scale));
      c.height = Math.max(1, Math.round(bmp.height * scale));
      c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
      for (const q of PHOTO_QUALITIES) {
        last = await canvasToBlob(c, q);
        if (last.size <= maxBytes) return last;
      }
    }
    return last;
  } catch {
    return null;
  }
}

/** An ID photo must stay readable, so it is only shrunk a little. */
export async function shrinkIdPhoto(file: Blob): Promise<Blob | null> {
  return compressMarketPhoto(file, 400_000);
}

/** The picture's fingerprint (dHash), so the server can spot the same photo posted by two sellers. */
export async function perceptualHash(blob: Blob): Promise<string | null> {
  try {
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = 9;
    c.height = 8;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(bmp, 0, 0, 9, 8);
    const px = ctx.getImageData(0, 0, 9, 8).data;
    const gray: number[] = [];
    for (let i = 0; i < 72; i++) gray.push(Math.floor((px[i * 4] * 299 + px[i * 4 + 1] * 587 + px[i * 4 + 2] * 114) / 1000));
    return dHash(gray);
  } catch {
    return null;
  }
}
