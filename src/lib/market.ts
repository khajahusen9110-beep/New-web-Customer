// Marketplace (Rent & Jobs). The server decides every rule (5 km, verified sellers, offers, phone reveal);
// this file only calls it. Same database functions as the Android app.
import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export interface MarketSettings { enabled: boolean; bannerTitle: string | null; bannerSubtitle: string | null }
export interface MarketCategory { id: string; parentId: string | null; name: string; kind: string; imageUrl: string | null }
export interface MarketListing {
  id: string; title: string; price: number; period: string; locality: string | null; categoryName: string;
  sellerName: string | null; sellerVerified: boolean; distanceKm: number | null; coverUrl: string | null;
  hasVideo: boolean; badges: string[]; needsConfirmation: boolean; status: string;
}
export interface MarketDetail {
  listing: MarketListing; description: string | null; deposit: number | null; sellerId: string; lat: number | null; lng: number | null;
  attributes: Record<string, string>; photos: string[]; videoUrl: string | null; history: string[];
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
};

function friendly(e: { message?: string; code?: string } | null, fallback: string): string {
  const msg = e?.message ?? '';
  for (const k of Object.keys(ERRORS)) if (msg.includes(k)) return ERRORS[k];
  if (e?.code === '23505' || msg.includes('duplicate key')) return 'You already did this.';
  if (msg && msg.length < 140 && !msg.includes('violates')) return msg;
  return fallback;
}

const publicUrl = (bucket: string, path: string) => supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
const num = (v: unknown, d = 0) => (typeof v === 'number' ? v : Number(v ?? d) || d);

export async function getMarketSettings(cityId: string): Promise<MarketSettings> {
  // works before the "home & unlock" SQL has run (then there is no banner text)
  let res = await supabase.from('mp_settings').select('marketplace_enabled,banner_title,banner_subtitle').eq('city_id', cityId).maybeSingle();
  if (res.error) res = (await supabase.from('mp_settings').select('marketplace_enabled').eq('city_id', cityId).maybeSingle()) as typeof res;
  const d = res.data as Record<string, unknown> | null;
  return { enabled: d?.marketplace_enabled === true, bannerTitle: (d?.banner_title as string) || null, bannerSubtitle: (d?.banner_subtitle as string) || null };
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
  }));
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
  const { data: br } = await supabase.from('mp_badges').select('badge').or(`listing_id.eq.${id},seller_id.eq.${o.seller_id}`);
  const badges = Array.from(new Set(((br ?? []) as { badge: string }[]).map((b) => b.badge)));
  const listing: MarketListing = {
    id: o.id, title: o.title ?? '', price: num(o.price), period: o.price_period ?? 'once', locality: o.locality ?? null,
    categoryName: o.mp_categories?.name_en ?? '', sellerName: o.seller_name ?? null, sellerVerified: o.seller_verified === true,
    distanceKm: null, coverUrl: photos[0] ?? null, hasVideo: !!vid, badges, needsConfirmation: o.needs_confirmation === true, status: o.status ?? 'live',
  };
  const attributes = Object.fromEntries(Object.entries((o.attributes ?? {}) as Record<string, unknown>).map(([k, v]) => [k, String(v)]));
  return {
    listing, description: o.description ?? null, deposit: o.deposit == null ? null : num(o.deposit), sellerId: o.seller_id, lat: o.lat == null ? null : num(o.lat), lng: o.lng == null ? null : num(o.lng), attributes,
    photos, videoUrl: vid ? publicUrl(vid.storage_bucket, vid.storage_path) : null, history,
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
