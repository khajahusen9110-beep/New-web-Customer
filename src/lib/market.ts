// Marketplace (Rent & Jobs). The server decides every rule (5 km, verified sellers, offers, phone reveal);
// this file only calls it. Same database functions as the Android app.
import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export interface MarketSettings {
  enabled: boolean; bannerTitle: string | null; bannerSubtitle: string | null;
  /** A seller can pay boostPrice to show a post at the top for boostDays days (set by the City Admin). */
  boostEnabled: boolean; boostPrice: number; boostDays: number;
}
export interface MarketCategory { id: string; parentId: string | null; name: string; kind: string; imageUrl: string | null }
export interface MarketListing {
  id: string; title: string; price: number; period: string; locality: string | null; categoryName: string;
  sellerName: string | null; sellerVerified: boolean; distanceKm: number | null; coverUrl: string | null;
  hasVideo: boolean; badges: string[]; needsConfirmation: boolean; status: string;
  featured?: boolean; rating?: number | null; ratingCount?: number;
  /** Where the post is (for the city map). */
  lat?: number | null; lng?: number | null; condition?: string | null;
}
export interface MarketDetail {
  listing: MarketListing; description: string | null; deposit: number | null; sellerId: string; lat: number | null; lng: number | null;
  attributes: Record<string, string>; photos: string[]; videoUrl: string | null; history: string[]; condition: string | null;
  /** The details with their labels, in the order of the category's questions. */
  facts: { key: string; label: string; value: string }[];
}
export interface MarketOffer {
  id: string; listingId: string; listingTitle: string; amount: number; message: string | null;
  madeBy: string; status: string; isMine: boolean; sellerSide: boolean; createdAt: string;
}

export const BADGE_TEXT: Record<string, string> = {
  phone_verified: 'Phone verified', selfie_verified: 'Selfie verified', ownership_proof: 'Ownership proof',
  documents_checked: 'Documents checked', sndmart_checked: 'Sndmart checked',
};

const ERRORS: Record<string, string> = {
  AUTH_REQUIRED: 'Please log in first.',
  MARKETPLACE_OFF: 'Marketplace is not open in your city yet.',
  BAD_AMOUNT: 'Enter a valid amount.',
  NOT_ALLOWED: 'You are not allowed to do this.',
  OFFER_NOT_ACCEPTED: 'The offer must be accepted first.',
  OFFER_LIMIT: 'Too many offers on this listing.',
  OFFER_CLOSED: 'This offer is already closed.',
  LISTING_NOT_AVAILABLE: 'This listing is not available any more.',
  UNLOCK_PAYMENT_REQUIRED: 'A small unlock fee is needed to see this number. Please pay it in the Sndmart app (My offers).',
  MAX_COUNTERS: 'Too many counter offers. Please talk to the seller after accepting.',
  UNLOCK_NOT_REQUIRED: 'No fee is needed. Open the phone number from My offers.',
  OWN_LISTING: 'This is your own post.',
  ALREADY_ACCEPTED: 'Your offer is already accepted. Open My offers to see the number.',
  TOO_MANY_OFFERS: 'You already made 5 offers on this post. Wait for the seller to reply.',
  OFFER_NOT_FOUND: 'This offer is not there any more.',
  LISTING_NOT_ACTIVE: 'This post is not live, so you cannot do this now.',
  LISTING_NOT_FOUND: 'This post is not there any more.',
  BLOCKED: 'You cannot send an offer on this post.',
  BAD_STARS: 'Pick 1 to 5 stars.',
};

function friendly(e: { message?: string; code?: string } | null, fallback: string): string {
  const msg = e?.message ?? '';
  // whole code only: BLOCKED must not catch SELLER_BLOCKED
  for (const k of Object.keys(ERRORS)) if (new RegExp(`(^|[^A-Z_])${k}($|[^A-Z_])`).test(msg)) return ERRORS[k];
  if (e?.code === '23505' || msg.includes('duplicate key')) return 'You already did this.';
  if (msg && msg.length < 140 && !msg.includes('violates')) return msg;
  return fallback;
}

const publicUrl = (bucket: string, path: string) => supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
const num = (v: unknown, d = 0) => (typeof v === 'number' ? v : Number(v ?? d) || d);

export async function getMarketSettings(cityId: string): Promise<MarketSettings> {
  // works before the "growth" SQL (no boost columns) and the "home & unlock" SQL (no banner text) have run
  let res = await supabase.from('mp_settings').select('marketplace_enabled,banner_title,banner_subtitle,boost_enabled,boost_price,boost_days').eq('city_id', cityId).maybeSingle();
  if (res.error) res = (await supabase.from('mp_settings').select('marketplace_enabled,banner_title,banner_subtitle').eq('city_id', cityId).maybeSingle()) as typeof res;
  if (res.error) res = (await supabase.from('mp_settings').select('marketplace_enabled').eq('city_id', cityId).maybeSingle()) as typeof res;
  const d = res.data as Record<string, unknown> | null;
  return {
    enabled: d?.marketplace_enabled === true, bannerTitle: (d?.banner_title as string) || null, bannerSubtitle: (d?.banner_subtitle as string) || null,
    boostEnabled: d?.boost_enabled === true, boostPrice: num(d?.boost_price), boostDays: num(d?.boost_days, 7) || 7,
  };
}

/** category id -> live posts (a main category counts its sub categories). null if the server does not have it yet: then nothing is hidden. */
export async function getCategoryCounts(cityId: string): Promise<Record<string, number> | null> {
  const { data, error } = await supabase.rpc('mp_category_counts', { p_city_id: cityId });
  if (error) return null;
  return Object.fromEntries(((data ?? []) as { category_id: string; n: number }[]).map((r) => [r.category_id, Number(r.n)]));
}

export async function getMarketCategories(): Promise<MarketCategory[]> {
  // works before the "category pictures" SQL has run (then there are no pictures)
  let res = await supabase.from('mp_categories').select('id,parent_id,name_en,listing_kind,sort_order,image_path').order('sort_order');
  if (res.error) res = (await supabase.from('mp_categories').select('id,parent_id,name_en,listing_kind,sort_order').order('sort_order')) as typeof res;
  return (res.data ?? []).map((c: Record<string, unknown>) => ({
    id: String(c.id), parentId: (c.parent_id as string) ?? null, name: String(c.name_en ?? ''), kind: String(c.listing_kind ?? ''),
    imageUrl: c.image_path ? publicUrl('mp-listing-media', String(c.image_path)) : null,
  }));
}

export async function nearbyListings(p: {
  cityId: string; lat: number | null; lng: number | null; categoryId: string | null; query: string; sort: string;
}): Promise<MarketListing[]> {
  const { data, error } = await supabase.rpc('mp_nearby_listings', {
    p_city_id: p.cityId, p_lat: p.lat, p_lng: p.lng, p_radius_km: 25, p_category_id: p.categoryId,
    p_query: p.query, p_sort: p.sort, p_limit: 50, p_offset: 0,
  });
  if (error) throw new Error(friendly(error, 'Could not load listings.'));
  return ((data ?? []) as Record<string, unknown>[]).map((o) => ({
    id: String(o.id), title: String(o.title ?? ''), price: num(o.price), period: String(o.price_period ?? 'once'),
    locality: (o.locality as string) ?? null, categoryName: String(o.category_name ?? ''), sellerName: (o.seller_name as string) ?? null,
    sellerVerified: o.seller_verified === true, distanceKm: o.distance_km == null ? null : num(o.distance_km),
    coverUrl: o.cover_path ? publicUrl(String(o.cover_bucket ?? 'mp-listing-media'), String(o.cover_path)) : null,
    hasVideo: o.has_video === true, badges: (o.badges as string[]) ?? [], needsConfirmation: o.needs_confirmation === true, status: 'live',
    featured: o.featured === true, rating: o.seller_rating == null ? null : num(o.seller_rating), ratingCount: num(o.seller_rating_count),
    lat: o.lat == null ? null : num(o.lat), lng: o.lng == null ? null : num(o.lng), condition: (o.condition as string) ?? null,
  }));
}

const SHORT_WORDS = new Set(['bhk', 'rc', 'ac', 'tv', 'id', 'pg', 'gb', 'led', 'km', 'ram', 'ssd', 'hdd', 'cctv', 'dslr', 'emi']);
/** "km_driven" -> "KM driven", for details whose question is not known (an old post). */
export function attrLabel(key: string): string {
  const known: Record<string, string> = { poster_type: 'Posted by', area_sqft: 'Area (sq ft)', age_years: 'Age (years)' };
  if (known[key]) return known[key];
  const s = key.split('_').filter(Boolean).map((w) => (SHORT_WORDS.has(w) ? w.toUpperCase() : w)).join(' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}
/** 25000 -> "25,000"; a year (2019) and small numbers stay as they are. */
export function attrValue(key: string, value: string): string {
  const v = value.trim();
  if (key.includes('year') || v.length < 4 || !/^\d+$/.test(v)) return v;
  return Number(v).toLocaleString('en-IN');
}

export async function getListingDetail(id: string): Promise<MarketDetail> {
  const { data, error } = await supabase.from('mp_listings')
    .select('*,mp_categories(name_en),mp_listing_media(kind,storage_bucket,storage_path,sort_order),mp_listing_events(event_type,old_value,new_value,created_at)')
    .eq('id', id).maybeSingle();
  if (error) throw new Error(friendly(error, 'Could not load this listing.'));
  if (!data) throw new Error('This listing is not available any more.');
  const o = data as Record<string, any>;
  const media = ((o.mp_listing_media ?? []) as any[]).slice().sort((a, b) => num(a.sort_order) - num(b.sort_order));
  const photos = media.filter((m) => m.kind === 'photo').map((m) => publicUrl(m.storage_bucket, m.storage_path));
  const vid = media.find((m) => m.kind === 'video');
  const history = ((o.mp_listing_events ?? []) as any[]).slice().sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))).flatMap((e) => {
    const day = String(e.created_at).slice(0, 10);
    switch (e.event_type) {
      case 'posted': return [`${day}: Posted at ₹${e.new_value?.price}`];
      case 'price_changed': return [`${day}: Price changed ₹${e.old_value?.price} to ₹${e.new_value?.price}`];
      case 'confirmed_available': return [`${day}: Seller confirmed it is still available`];
      case 'updated': return [`${day}: Seller edited the listing`];
      default: return [];
    }
  });
  const [{ data: br }, { data: qs }] = await Promise.all([
    supabase.from('mp_badges').select('badge').or(`listing_id.eq.${id},seller_id.eq.${o.seller_id}`),
    o.category_id
      ? supabase.from('mp_category_fields').select('key,label_en,sort_order').eq('category_id', o.category_id).order('sort_order')
      : Promise.resolve({ data: [] as { key: string; label_en: string }[] }),
  ]);
  const badges = Array.from(new Set(((br ?? []) as { badge: string }[]).map((b) => b.badge)));
  const listing: MarketListing = {
    id: o.id, title: o.title ?? '', price: num(o.price), period: o.price_period ?? 'once', locality: o.locality ?? null,
    categoryName: o.mp_categories?.name_en ?? '', sellerName: o.seller_name ?? null, sellerVerified: o.seller_verified === true,
    distanceKm: null, coverUrl: photos[0] ?? null, hasVideo: !!vid, badges, needsConfirmation: o.needs_confirmation === true, status: o.status ?? 'live',
    featured: !!o.featured_until && new Date(o.featured_until) > new Date(), rating: o.seller_rating == null ? null : num(o.seller_rating), ratingCount: num(o.seller_rating_count),
  };
  const attributes = Object.fromEntries(Object.entries((o.attributes ?? {}) as Record<string, unknown>).map(([k, v]) => [k, String(v)]));
  const questions = ((qs ?? []) as { key: string; label_en: string }[]);
  const at = (k: string) => { const i = questions.findIndex((q) => q.key === k); return i < 0 ? 999 : i; };
  const facts = Object.entries(attributes).filter(([, v]) => v.trim() !== '').sort(([a], [b]) => at(a) - at(b))
    .map(([k, v]) => ({ key: k, label: questions.find((q) => q.key === k)?.label_en || attrLabel(k), value: attrValue(k, v) }));
  return {
    listing, description: o.description ?? null, deposit: o.deposit == null ? null : num(o.deposit), sellerId: o.seller_id, lat: o.lat == null ? null : num(o.lat), lng: o.lng == null ? null : num(o.lng), attributes,
    photos, videoUrl: vid ? publicUrl(vid.storage_bucket, vid.storage_path) : null, history, facts, condition: o.condition ?? null,
  };
}

async function call(fn: string, args: Record<string, unknown>, fallback: string) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(friendly(error, fallback));
  return data;
}

export const makeOffer = (listingId: string, amount: number, message: string) =>
  call('mp_make_offer', { p_listing_id: listingId, p_amount: amount, p_message: message.trim() || null }, 'Could not send the offer.');
export const respondOffer = (offerId: string, action: 'accept' | 'reject' | 'counter', counter: number | null = null) =>
  call('mp_respond_offer', { p_offer_id: offerId, p_action: action, p_counter_amount: counter }, 'Could not answer the offer.');
export const withdrawOffer = (offerId: string) => call('mp_withdraw_offer', { p_offer_id: offerId }, 'Could not withdraw the offer.');

export async function reportListing(listingId: string, reason: string, note: string) {
  const { error } = await supabase.from('mp_reports').insert({ listing_id: listingId, reason, note: note.trim() || null });
  if (error) throw new Error(friendly(error, 'Could not send the report.'));
}

/** Phone / WhatsApp of the other side. The server only answers after an offer was accepted. */
export async function getContact(offerId: string): Promise<{ phone: string | null; whatsapp: string | null }> {
  const data = (await call('mp_get_contact', { p_offer_id: offerId }, 'Could not load the contact.')) as Record<string, unknown>[] | null;
  const rows = data ?? [];
  const other = rows.find((r) => r.party !== 'me') ?? rows[0];
  return { phone: (other?.phone as string) ?? null, whatsapp: (other?.whatsapp as string) ?? null };
}

export async function myOffers(userId: string): Promise<MarketOffer[]> {
  const { data, error } = await supabase.from('mp_offers')
    .select('id,listing_id,amount,message,made_by,status,buyer_id,created_at,mp_listings(title,seller_id)')
    .order('created_at', { ascending: false }).limit(60);
  if (error) throw new Error(friendly(error, 'Could not load your offers.'));
  return ((data ?? []) as any[]).map((o) => {
    const l = Array.isArray(o.mp_listings) ? o.mp_listings[0] : o.mp_listings;
    const sellerSide = l?.seller_id === userId;
    return {
      id: o.id, listingId: o.listing_id, listingTitle: l?.title ?? '', amount: num(o.amount), message: o.message ?? null, madeBy: o.made_by,
      status: o.status, isMine: (sellerSide ? 'seller' : 'buyer') === o.made_by, sellerSide, createdAt: o.created_at,
    };
  });
}

// ----------------------------------------------------------------- favourites, alerts, blocks, ratings, translate

export async function favoriteIds(): Promise<Set<string>> {
  const { data } = await supabase.from('mp_favorites').select('listing_id').limit(500);
  return new Set(((data ?? []) as { listing_id: string }[]).map((r) => r.listing_id));
}
export async function setFavorite(listingId: string, on: boolean) {
  const { error } = on
    ? await supabase.from('mp_favorites').insert({ listing_id: listingId })
    : await supabase.from('mp_favorites').delete().eq('listing_id', listingId);
  if (error && error.code !== '23505') throw new Error(friendly(error, 'Could not save.'));
}
export async function savedListings(): Promise<MarketListing[]> {
  const { data, error } = await supabase.from('mp_favorites')
    .select('created_at,mp_listings(id,title,price,price_period,locality,status,seller_name,seller_verified,needs_confirmation,featured_until,seller_rating,seller_rating_count,mp_categories(name_en),mp_listing_media(kind,storage_bucket,storage_path,sort_order))')
    .order('created_at', { ascending: false }).limit(100);
  if (error) throw new Error(friendly(error, 'Could not load your saved posts.'));
  return ((data ?? []) as any[]).map((r) => (Array.isArray(r.mp_listings) ? r.mp_listings[0] : r.mp_listings)).filter(Boolean).map((o: any) => {
    const cover = ((o.mp_listing_media ?? []) as any[]).filter((m) => m.kind === 'photo').sort((a, b) => num(a.sort_order) - num(b.sort_order))[0];
    return {
      id: o.id, title: o.title ?? '', price: num(o.price), period: o.price_period ?? 'once', locality: o.locality ?? null,
      categoryName: o.mp_categories?.name_en ?? '', sellerName: o.seller_name ?? null, sellerVerified: o.seller_verified === true, distanceKm: null,
      coverUrl: cover ? publicUrl(cover.storage_bucket, cover.storage_path) : null, hasVideo: false, badges: [], needsConfirmation: o.needs_confirmation === true,
      status: o.status ?? 'live', featured: !!o.featured_until && new Date(o.featured_until) > new Date(),
      rating: o.seller_rating == null ? null : num(o.seller_rating), ratingCount: num(o.seller_rating_count),
    } as MarketListing;
  });
}

export interface SavedSearch { id: string; label: string; query: string | null }
export async function savedSearches(): Promise<SavedSearch[]> {
  const { data } = await supabase.from('mp_saved_searches').select('id,label,query').order('created_at', { ascending: false }).limit(20);
  return ((data ?? []) as any[]).map((r) => ({ id: r.id, label: r.label ?? r.query ?? 'Saved search', query: r.query ?? null }));
}
export async function saveSearch(cityId: string, categoryId: string | null, query: string, label: string) {
  const { error } = await supabase.from('mp_saved_searches').insert({ city_id: cityId, category_id: categoryId, query: query.trim() || null, label: label || null });
  if (error) throw new Error(error.message.includes('SAVED_LIMIT') ? 'You can keep 10 alerts. Remove one in Saved.' : friendly(error, 'Could not save the alert.'));
}
export async function deleteSavedSearch(id: string) { await supabase.from('mp_saved_searches').delete().eq('id', id); }

export async function reportSeller(sellerId: string, reason: string, note: string) {
  const { error } = await supabase.from('mp_seller_reports').insert({ seller_id: sellerId, reason, note: note.trim() || null });
  if (error) throw new Error(friendly(error, 'Could not send the report.'));
}
export async function blockSeller(sellerId: string) {
  const { error } = await supabase.from('mp_user_blocks').insert({ blocked_id: sellerId });
  if (error && error.code !== '23505') throw new Error(friendly(error, 'Could not block this seller.'));
}
export const rateSeller = (offerId: string, stars: number, comment: string) =>
  call('mp_rate_seller', { p_offer_id: offerId, p_stars: stars, p_comment: comment.trim() || null }, 'Could not save your rating.');

/** Counted once per person (or browser) per day by the server. Never shows an error. */
export function trackView(listingId: string) {
  let device = '';
  try { device = localStorage.getItem('mk_device') || ''; if (!device) { device = crypto.randomUUID(); localStorage.setItem('mk_device', device); } } catch { /* private mode */ }
  void supabase.rpc('mp_track_view', { p_listing_id: listingId, p_device: device || null }).then(() => undefined, () => undefined);
}

export async function translateListing(title: string, description: string | null, target: 'kn' | 'en'): Promise<{ title: string; description: string | null }> {
  const { data, error } = await supabase.functions.invoke('market-ai', { body: { action: 'translate', title, description, target } });
  if (error || !data?.title) throw new Error('Could not translate right now.');
  return { title: String(data.title), description: data.description ? String(data.description) : null };
}
export const isKannada = (s: string) => /[\u0C80-\u0CFF]/.test(s);
export const ratingLabel = (avg: number | null | undefined, n: number | undefined) => (avg == null || !n ? null : `★ ${avg.toFixed(1)} (${n})`);

export const rupeesText = (v: number, period = 'once') =>
  `₹${v.toLocaleString('en-IN', { maximumFractionDigits: 2 })}${period === 'month' ? '/month' : period === 'day' ? '/day' : ''}`;

/** Everyone starts at 36.5°C. It goes up only for real checks Sndmart has done (no made-up numbers). */
export function trustTemperature(l: MarketListing): { value: number; label: string; level: 'trusted' | 'warm' | 'new' | 'cold'; reasons: string[] } {
  let t = 36.5;
  const why = ['Everyone starts at 36.5°C'];
  const add = (v: number, text: string) => { t += v; why.push(`${v >= 0 ? '+' : ''}${v.toFixed(1)}  ${text}`); };
  if (l.badges.includes('phone_verified')) add(0.6, 'Phone number verified');
  if (l.badges.includes('selfie_verified')) add(0.8, 'Selfie video checked by Sndmart');
  if (l.badges.includes('documents_checked')) add(0.6, 'Documents checked');
  if (l.badges.includes('ownership_proof')) add(0.6, 'Ownership proof seen');
  if (l.badges.includes('sndmart_checked')) add(1.0, 'Visited / checked by Sndmart team');
  if (l.hasVideo) add(0.3, 'Listing has a real video');
  if (l.needsConfirmation) add(-0.8, 'Seller has not confirmed it is still available');
  const value = Math.floor(t * 10) / 10;
  const level = value >= 39 ? 'trusted' : value >= 37.5 ? 'warm' : value >= 36.5 ? 'new' : 'cold';
  return { value, label: { trusted: 'Trusted', warm: 'Warm', new: 'New', cold: 'Cold' }[level], level, reasons: why };
}

/** true when the City Admin has switched the Marketplace on for this city (decides if the Market tab shows). */
export function useMarketOn(cityId: string | null | undefined): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!cityId) { setOn(false); return; }
    let cancelled = false;
    getMarketSettings(cityId).then((s) => !cancelled && setOn(s.enabled)).catch(() => undefined);
    return () => { cancelled = true; };
  }, [cityId]);
  return on;
}

// ----------------------------------------------------------------- seller dashboard + boost (same server as the app)

export interface MarketStat {
  listingId: string; title: string; status: string; price: number; featured: boolean;
  viewsTotal: number; views7d: number; favourites: number; offers: number; offersPending: number;
}

/** The logged-in seller's posts with views (all time and 7 days), saves and offers. Counted by the server. */
export async function sellerStats(): Promise<MarketStat[]> {
  const { data, error } = await supabase.rpc('mp_seller_stats');
  if (error) throw new Error(friendly(error, 'Could not load your dashboard.'));
  const now = Date.now();
  return ((data ?? []) as Record<string, unknown>[]).map((o) => ({
    listingId: String(o.listing_id), title: String(o.title ?? ''), status: String(o.status ?? ''), price: num(o.price),
    featured: !!o.featured_until && new Date(String(o.featured_until)).getTime() > now,
    viewsTotal: num(o.views_total), views7d: num(o.views_7d), favourites: num(o.favourites), offers: num(o.offers_total), offersPending: num(o.offers_pending),
  }));
}

async function payCall<T>(body: Record<string, unknown>, fallback: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke('market-payment', { body });
  if (error) {
    // the function answers with a plain message; read it when there is one
    let msg = fallback;
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = String(j.error); } catch { /* keep the default */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(String(data.error));
  return data as T;
}

/** Razorpay order to feature one live post. The amount and the days come from the City Admin settings, never from here. */
export async function createBoostOrder(listingId: string): Promise<{ keyId: string; amount: number; currency: string; razorpayOrderId: string }> {
  const d = await payCall<{ key_id: string; amount: number; currency: string; razorpay_order_id: string }>({ action: 'create', kind: 'boost', listing_id: listingId }, 'Could not start payment.');
  return { keyId: d.key_id, amount: d.amount, currency: d.currency || 'INR', razorpayOrderId: d.razorpay_order_id };
}
export async function verifyBoost(listingId: string, orderId: string, paymentId: string, signature: string): Promise<void> {
  await payCall({ action: 'verify', kind: 'boost', listing_id: listingId, razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature }, 'Could not confirm the payment.');
}
/** Asks the server to check with Razorpay (a payment that went through but was never reported). Never throws. */
export async function syncBoost(listingId: string): Promise<void> {
  try { await payCall({ action: 'sync', kind: 'boost', listing_id: listingId }, 'sync'); } catch { /* the next try checks again */ }
}

/** "Live", "Being checked"... for a seller's own post. */
export function statusText(status: string): { text: string; tone: 'ok' | 'warn' | 'bad' | 'plain' } {
  switch (status) {
    case 'live': return { text: 'Live', tone: 'ok' };
    case 'pending_review': return { text: 'Being checked', tone: 'warn' };
    case 'sold': return { text: 'Sold', tone: 'plain' };
    case 'hidden': return { text: 'Hidden', tone: 'bad' };
    case 'rejected': return { text: 'Rejected', tone: 'bad' };
    case 'expired': return { text: 'Expired', tone: 'plain' };
    case 'draft': return { text: 'Not posted yet', tone: 'plain' };
    default: return { text: status, tone: 'plain' };
  }
}

/** Distance between two points in km (straight line), for the compare table. */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * r * Math.asin(Math.sqrt(h)) * 10) / 10;
}
