// Marketplace rules and words that do not need the server: prices, distance, trust, filters, statuses.
// The same rules as the Android app (ui/screens/market/*), so the website and the app say the same things.
// Pure functions only, so tests can run them without a browser.

export type Tone = 'neutral' | 'success' | 'warn' | 'danger' | 'info' | 'brand' | 'gold' | 'dark';

export interface MarketSettings {
  enabled: boolean;
  postRadiusKm: number;
  bannerTitle: string | null;
  bannerSubtitle: string | null;
  /** The buyer pays this fee (UPI) before the seller's WhatsApp opens. 0 = free. */
  unlockFee: number;
  boostEnabled: boolean;
  boostPrice: number;
  boostDays: number;
  reviewHours: number;
  requireListingVideo: boolean;
  requirePlaceSelfie: boolean;
}

export interface MarketCategory {
  id: string;
  parentId: string | null;
  name: string;
  kind: string;
  minPrice: number;
  imageUrl: string | null;
  /** The server's short name (veh_two, rent_house...), when it sends it. */
  slug?: string | null;
}

export interface MarketField {
  key: string;
  label: string;
  type: string;
  options: string[];
  required: boolean;
  placeholder: string | null;
}

export interface MarketListing {
  id: string;
  title: string;
  price: number;
  period: string;
  condition: string | null;
  locality: string | null;
  categoryName: string;
  sellerName: string | null;
  sellerVerified: boolean;
  distanceKm: number | null;
  coverUrl: string | null;
  hasVideo: boolean;
  badges: string[];
  needsConfirmation: boolean;
  status: string;
  lat: number | null;
  lng: number | null;
  featured: boolean;
  rating: number | null;
  ratingCount: number;
  reviewReason: string | null;
  kind: string | null;
  photoCount: number;
  sellerType: string | null;
  expiresAt: string | null;
  /** The post's own (leaf) category, so Jobs can tell local work from private jobs. */
  categoryId?: string | null;
  /** When it went live (ISO time), for "3 h ago". */
  publishedAt?: string | null;
  /** The post's details (bhk, poster_type, year, km_driven...), when the server sends them. */
  attrs?: Record<string, string>;
}

export interface MarketDetail {
  listing: MarketListing;
  description: string | null;
  deposit: number | null;
  sellerId: string;
  lat: number | null;
  lng: number | null;
  /** Details in the order of the category's questions. */
  attributes: [string, string][];
  attrLabels: Record<string, string>;
  photos: string[];
  videoUrl: string | null;
  history: string[];
  badges: string[];
  lastConfirmedAt: string | null;
  sellerRating: number | null;
  sellerRatingCount: number;
  kind: string | null;
  /** true when lat/lng are the public, rounded point (about 500 m), not the place itself. */
  approximate: boolean;
}

export interface MarketOffer {
  id: string;
  listingId: string;
  listingTitle: string;
  amount: number;
  message: string | null;
  madeBy: string;
  status: string;
  isMine: boolean;
  sellerSide: boolean;
  createdAt: string;
}

export interface MarketSeller { status: string; displayName: string; rejectionReason: string | null }
export interface MarketSellerCard {
  name: string; sellerType: string; verified: boolean; memberSince: string | null; ratingAvg: number | null;
  ratingCount: number; livePosts: number; soldPosts: number; badges: string[];
}
export interface MarketApplicant { id: string; name: string; phone: string; experience: string | null; note: string | null; status: string; isNew: boolean; createdAt: string }
export interface MarketApplication {
  id: string; listingId: string; title: string; employerName: string | null; salary: number; period: string;
  locality: string | null; listingStatus: string; status: string; employerPhone: string | null; createdAt: string;
}
export interface MarketStat {
  listingId: string; title: string; status: string; price: number; featured: boolean;
  viewsTotal: number; views7d: number; favourites: number; offers: number; offersPending: number;
}
export interface MarketSaved { id: string; label: string; cityId: string; categoryId: string | null; query: string | null; maxPrice: number | null }
export interface MarketBlocked { id: string; name: string }
export interface MarketUnlock { required: boolean; amount: number; paid: boolean }

// ------------------------------------------------------------------------------------------------ money and words

/** ₹7,000 or ₹7,000/month. Indian grouping (₹1,50,000). */
export function marketRupees(v: number, period = 'once'): string {
  const n = Number.isInteger(v) ? Math.round(v).toLocaleString('en-IN') : v.toFixed(2);
  return `₹${n}${period === 'month' ? '/month' : period === 'day' ? '/day' : ''}`;
}

export const BADGE_TEXT: Record<string, string> = {
  phone_verified: 'Phone verified',
  selfie_verified: 'Selfie verified',
  ownership_proof: 'Ownership proof',
  documents_checked: 'Documents checked',
  sndmart_checked: 'Sndmart checked',
};

/** "Under 1 km", "2.3 km", "12 km". The post's point is rounded to about 500 m, so no metres. */
export function distanceText(km: number): string {
  if (km < 1) return 'Under 1 km';
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

/** Straight-line distance in km. */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

/** "Gandhi Nagar · 0.8 km · House for rent" */
export function metaLine(l: Pick<MarketListing, 'locality' | 'distanceKm' | 'categoryName'>, withDistance = true): string {
  return [l.locality?.trim() || null, withDistance && l.distanceKm != null ? distanceText(l.distanceKm) : null, l.categoryName || null]
    .filter(Boolean)
    .join('  ·  ');
}

/** "2026-12-16T10:00:00Z" -> "16 Dec". Empty if it cannot be read. */
export function shortDate(iso?: string | null): string {
  if (!iso || iso.length < 10) return '';
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]}`;
}

/** "Member since Dec 2026" */
export function memberSince(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `Member since ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function sellerTypeLabel(t?: string | null): string {
  return t === 'owner' ? 'Owner' : t === 'broker' ? 'Broker' : t === 'employer' ? 'Employer' : 'Person';
}

export function ratingText(avg: number | null, count: number): string | null {
  return avg == null || count <= 0 ? null : `★ ${avg.toFixed(1)} (${count})`;
}

/** Is this text Kannada? Then the translate button gives English, otherwise Kannada. */
export const isKannada = (s: string) => /[\u0C80-\u0CFF]/.test(s);

/** A readable name for a detail key: "bhk" -> "BHK", "km_driven" -> "Km driven", "area_sqft" -> "Area (sq ft)". */
export function attrLabel(key: string): string {
  const known: Record<string, string> = { poster_type: 'Posted by', area_sqft: 'Area (sq ft)', age_years: 'Age (years)' };
  if (known[key]) return known[key];
  const short = new Set(['bhk', 'rc', 'ac', 'tv', 'id', 'pg', 'gb', 'led', 'km', 'ram', 'ssd', 'hdd', 'cctv', 'dslr', 'emi']);
  const s = key.split('_').filter(Boolean).map((w) => (short.has(w) ? w.toUpperCase() : w)).join(' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** 25000 km -> "25,000". A year (2019) and small numbers stay as they are. */
export function attrValue(key: string, value: string): string {
  const v = value.trim();
  if (key.includes('year') || v.length < 4 || !/^\d+$/.test(v)) return v;
  return Number(v).toLocaleString('en-IN');
}

/** The model year must be a real one: 1950 to next year. null when fine or empty. */
export function yearProblem(key: string, value: string | null | undefined, now = new Date()): string | null {
  if (key !== 'year' || !value) return null;
  const y = Number(value);
  const max = now.getFullYear() + 1;
  return !Number.isInteger(y) || y < 1950 || y > max ? `Enter a year from 1950 to ${max}` : null;
}

/** Things that are sold (not rented): one price, no deposit, no "per month". Whole words only. */
export const isSaleCategory = (name?: string | null) => !!name && /\b(sale|plots?|land)\b/i.test(name);

/** Rounds a suggested offer to a number people say (₹6,175 -> ₹6,200). */
export function niceAmount(v: number): number {
  if (v >= 10_000) return Math.round(v / 100) * 100;
  if (v >= 1_000) return Math.round(v / 50) * 50;
  return Math.round(v / 10) * 10;
}

/** Plain 10-digit Indian number for tel: and WhatsApp links. */
export function phoneDigits(p: string): string {
  const d = p.replace(/\D/g, '');
  return d.length === 12 && d.startsWith('91') ? d.slice(2) : d;
}

/** "a", "a and b", "a, b and c" */
export function joinAnd(items: string[]): string {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** "2 hours", "1 day" */
export function reviewTimeText(hours: number): string {
  if (hours <= 1) return '1 hour';
  if (hours < 24) return `${hours} hours`;
  if (hours % 24 === 0) return hours === 24 ? '1 day' : `${hours / 24} days`;
  return `${hours} hours`;
}

/** "Ends in 2 days" for a live post that ends within 3 days; null otherwise. */
export function endsSoonText(expiresAt: string | null, status: string, now = Date.now()): string | null {
  if (status !== 'live' || !expiresAt) return null;
  const end = Date.parse(expiresAt);
  if (Number.isNaN(end)) return null;
  const hours = Math.floor((end - now) / 3_600_000);
  if (hours < 0) return null;
  if (hours < 24) return 'Ends today. Renew it to keep it.';
  if (hours < 48) return 'Ends tomorrow. Renew it to keep it.';
  if (hours < 72) return `Ends in ${Math.floor(hours / 24)} days. Renew it to keep it.`;
  return null;
}

// ------------------------------------------------------------------------------------------------ trust

export interface TrustTemp { value: number; label: string; tone: Tone; reasons: string[] }

/** Starts at 36.5 and goes up only for things Sndmart really checked. */
export function trustTemperature(l: Pick<MarketListing, 'badges' | 'hasVideo' | 'needsConfirmation'>): TrustTemp {
  let t = 36.5;
  const why: string[] = [];
  const add = (v: number, text: string) => {
    t += v;
    why.push(`${v >= 0 ? '✓' : '!'}  ${text}`);
  };
  if (l.badges.includes('phone_verified')) add(0.6, 'Phone number verified');
  if (l.badges.includes('selfie_verified')) add(0.8, 'Selfie video checked by Sndmart');
  if (l.badges.includes('documents_checked')) add(0.6, 'Documents checked');
  if (l.badges.includes('ownership_proof')) add(0.6, 'Ownership proof seen');
  if (l.badges.includes('sndmart_checked')) add(1.0, 'Visited / checked by Sndmart team');
  if (l.hasVideo) add(0.3, 'Post has a real video');
  if (l.needsConfirmation) add(-0.8, 'Seller has not confirmed it is still available');
  const v = Math.floor(t * 10 + 1e-9) / 10;
  const [label, tone]: [string, Tone] =
    v >= 39 ? ['Very trusted', 'success'] : v >= 37.5 ? ['Trusted', 'success'] : v >= 36.5 ? ['New seller', 'info'] : ['Ask first', 'warn'];
  return { value: v, label, tone, reasons: why.length ? why : ['No checks yet. This seller is new on Sndmart.'] };
}

// ------------------------------------------------------------------------------------------------ statuses

export function listingStatusTag(s: string): [string, Tone] {
  switch (s) {
    case 'draft': return ['Not posted yet', 'neutral'];
    case 'pending_review': return ['Being checked by Sndmart', 'warn'];
    case 'live': return ['Live', 'success'];
    case 'sold': return ['Sold', 'neutral'];
    case 'expired': return ['Expired', 'neutral'];
    case 'hidden': return ['Hidden', 'danger'];
    case 'rejected': return ['Rejected', 'danger'];
    default: return [s, 'neutral'];
  }
}

/** One plain line under a post in My listings: why it is hidden, why it was not approved, or what to do next. */
export function listingStatusNote(l: Pick<MarketListing, 'status' | 'needsConfirmation' | 'reviewReason'>): string | null {
  const reason = l.reviewReason?.trim().replace(/\.+$/, '') || null;
  switch (l.status) {
    case 'live': return l.needsConfirmation ? "Is it still available? Tap 'Still available', or it will be hidden soon." : null;
    case 'pending_review':
      return reason === 'edited_by_seller' ? 'Hidden for a short time while Sndmart checks your change.' : 'Sndmart is checking this post. It shows to buyers after that.';
    case 'hidden':
      if (reason === 'no_confirmation') return "Hidden because you did not confirm it. Tap 'Still available' to show it again.";
      if (reason === 'auto_hidden_reports') return 'Hidden while Sndmart checks reports from buyers. We will tell you.';
      if (reason === 'seller_blocked') return 'Hidden because your seller account is blocked.';
      return reason ? `Hidden by Sndmart: ${reason}. Contact support if you have a question.` : 'Hidden by Sndmart. Contact support if you have a question.';
    case 'rejected': return `${reason ? `Not approved: ${reason}. ` : 'Not approved. '}Fix it and post again.`;
    case 'expired': return 'This post expired. Post it again to get offers.';
    default: return null;
  }
}

export function offerTag(o: Pick<MarketOffer, 'status' | 'isMine'>): [string, Tone] {
  switch (o.status) {
    case 'pending': return o.isMine ? ['Waiting for reply', 'neutral'] : ['Waiting for you', 'warn'];
    case 'accepted': return ['Accepted', 'success'];
    case 'countered': return ['Countered', 'info'];
    case 'rejected': return ['Declined', 'neutral'];
    case 'expired': return ['Expired', 'neutral'];
    case 'withdrawn': return ['Withdrawn', 'neutral'];
    default: return [o.status.charAt(0).toUpperCase() + o.status.slice(1), 'neutral'];
  }
}

export function applicationStatusText(status: string, employerSide: boolean): [string, Tone] {
  switch (status) {
    case 'applied': return [employerSide ? 'New' : 'Applied', 'info'];
    case 'shortlisted': return ['Shortlisted', 'success'];
    case 'hired': return ['Hired', 'success'];
    case 'rejected': return [employerSide ? 'Not picked' : 'Not selected', 'neutral'];
    case 'withdrawn': return ['Withdrawn', 'neutral'];
    default: return [status, 'neutral'];
  }
}

/** "2026-12-10: Posted at ₹7000" -> date and readable text. */
export function historyLine(text: string): { date: string; body: string } {
  const m = /^(\d{4}-\d{2}-\d{2}): (.*)$/.exec(text);
  const body = (m ? m[2] : text).replace(/₹(\d+)/g, (_, n) => marketRupees(Number(n)));
  return { date: m ? shortDate(m[1]) : '', body };
}

// ------------------------------------------------------------------------------------------------ filters

export const DEFAULT_RADIUS_KM = 25;

export interface MarketFilter {
  minPrice: number | null;
  maxPrice: number | null;
  /** detail key -> any of these values ("bhk" -> ["1 BHK", "2 BHK"]) */
  attrs: Record<string, string[]>;
  sellerType: string | null;
  radiusKm: number;
  sort: string;
}

export const emptyFilter = (): MarketFilter => ({ minPrice: null, maxPrice: null, attrs: {}, sellerType: null, radiusKm: DEFAULT_RADIUS_KM, sort: 'auto' });

export function filterCount(f: MarketFilter): number {
  return (
    [f.minPrice != null || f.maxPrice != null, f.sellerType != null, f.radiusKm !== DEFAULT_RADIUS_KM, f.sort !== 'auto'].filter(Boolean).length +
    Object.values(f.attrs).filter((v) => v.length > 0).length
  );
}

/** The order the server understands. "auto" = nearest when we know where you are, else newest. */
export const serverSort = (f: MarketFilter, haveLocation: boolean) => (f.sort === 'auto' ? (haveLocation ? 'nearest' : 'newest') : f.sort);

/** True when the server must get the new filter arguments. */
export function filterArgsOn(f: MarketFilter): boolean {
  return f.minPrice != null || f.maxPrice != null || f.sellerType != null || Object.values(f.attrs).some((v) => v.length > 0);
}

/** Price steps that make sense for rent, salary or a sale. */
export function pricePresets(kind: string | null | undefined, isSale: boolean): [string, number | null, number | null][] {
  if (kind === 'job') return [['Up to ₹10,000', null, 10_000], ['₹10,000 - 15,000', 10_000, 15_000], ['₹15,000 - 25,000', 15_000, 25_000], ['₹25,000+', 25_000, null]];
  if (isSale) return [['Up to ₹5 lakh', null, 500_000], ['₹5 - 15 lakh', 500_000, 1_500_000], ['₹15 - 40 lakh', 1_500_000, 4_000_000], ['₹40 lakh+', 4_000_000, null]];
  if (kind === 'item') return [['Up to ₹5,000', null, 5_000], ['₹5,000 - 20,000', 5_000, 20_000], ['₹20,000 - 50,000', 20_000, 50_000], ['₹50,000+', 50_000, null]];
  return [['Up to ₹3,000', null, 3_000], ['₹3,000 - 6,000', 3_000, 6_000], ['₹6,000 - 10,000', 6_000, 10_000], ['₹10,000+', 10_000, null]];
}

/** Only short pick-one questions make good filters (BHK, furnishing, shift). */
export function filterableFields(fields: MarketField[]): MarketField[] {
  return fields.filter((f) => ((f.type === 'select' && f.options.length >= 2 && f.options.length <= 10) || f.type === 'yesno') && f.key !== 'employer_name');
}

export const SELLER_TYPES: [string, string][] = [['owner', 'Owner'], ['broker', 'Broker'], ['employer', 'Employer'], ['individual', 'Person']];
export const DISTANCES = [1, 3, 5, 10, 25];
export const SORTS: [string, string][] = [['auto', 'Best match'], ['newest', 'Newest'], ['price_low', 'Lowest price'], ['price_high', 'Highest price']];
export const SEARCH_IDEAS = ['2 BHK', '1 BHK', 'Shop', 'PG', 'Plot', 'Driver', 'Hotel', 'Delivery'];
export const EXPERIENCE_CHOICES = ['Fresher', '1-3 years', '3+ years'];

export const REPORT_REASONS: [string, string][] = [
  ['scam', 'Looks like a scam'], ['fake', 'Fake or not real'], ['wrong_info', 'Wrong information'],
  ['sold', 'Already sold'], ['banned_item', 'Not allowed item'], ['abusive', 'Abusive'], ['other', 'Other'],
];
export const SELLER_REPORT_REASONS: [string, string][] = [
  ['scam', 'Asked me for money or advance'], ['fake', 'Fake or not real seller'], ['abusive', 'Rude or abusive'],
  ['wrong_info', 'Posts wrong information'], ['other', 'Other'],
];

// ------------------------------------------------------------------------------------------------ server errors

const ERRORS: Record<string, string> = {
  AUTH_REQUIRED: 'Please log in first.',
  SELLER_NOT_FOUND: 'Become a seller first.',
  SELLER_NOT_VERIFIED: 'Your seller check is not finished yet.',
  SELLER_BLOCKED: 'Your seller account is blocked. Contact support.',
  MARKETPLACE_OFF: 'Marketplace is not open in your city yet.',
  CATEGORY_OFF: 'This category is not open yet.',
  CATEGORY_NOT_LEAF: 'Pick a more specific category.',
  DEVICE_BLOCKED: 'This device cannot post. Contact support.',
  TOO_MANY_DRAFTS: 'You have too many unfinished listings. Finish or delete one.',
  DEVICE_LOCATION_REQUIRED: 'Turn on location to post.',
  LOCATION_TOO_FAR: 'You must be near the item to post it. Go to the item and try again.',
  PHOTO_REQUIRED: 'Add at least one photo of the item.',
  SELFIE_REQUIRED: 'Take a selfie with the item.',
  LISTING_LIMIT: 'You have reached the limit of live listings.',
  BANNED_ITEM: 'This item is not allowed on Sndmart.',
  PRICE_TOO_LOW: 'Price is below the minimum for this category.',
  ALREADY_PUBLISHED: 'This listing is already posted.',
  SELFIE_VIDEO_REQUIRED: 'Record your selfie video first.',
  BAD_AMOUNT: 'Enter a valid amount.',
  NOT_ALLOWED: 'You are not allowed to do this.',
  PHONE_REQUIRED: 'Enter your 10 digit phone number.',
  OFFER_NOT_ACCEPTED: 'The offer must be accepted first.',
  OFFER_LIMIT: 'Too many offers on this listing.',
  PHOTOS_REQUIRED: 'Add at least 2 photos of the item (1 photo for a job).',
  VIDEO_REQUIRED: 'Record a short video that explains the item.',
  UNLOCK_PAYMENT_REQUIRED: "Pay the small unlock fee to see the seller's number.",
  UNLOCK_NOT_REQUIRED: 'No fee is needed. Open the phone number from My offers.',
  OWN_LISTING: 'This is your own post.',
  ALREADY_ACCEPTED: 'Your offer is already accepted. Open My offers to see the number.',
  TOO_MANY_OFFERS: 'You already made 5 offers on this post. Wait for the seller to reply.',
  MAX_COUNTERS: 'No more counter offers. Accept or decline this offer.',
  OFFER_CLOSED: 'This offer is already closed.',
  OFFER_NOT_FOUND: 'This offer is not there any more.',
  LISTING_NOT_AVAILABLE: 'This post is not available any more.',
  LISTING_NOT_ACTIVE: 'This post is not live, so you cannot do this now.',
  LISTING_NOT_FOUND: 'This post is not there any more.',
  BLOCKED: 'You cannot send an offer on this post.',
  BOOST_NOT_AVAILABLE: 'Boost is not open in your city right now.',
  BAD_STARS: 'Pick 1 to 5 stars.',
  BAD_PATH: 'Upload did not finish. Please try again.',
  CITY_NOT_FOUND: 'Pick your city first.',
  ORDER_MISMATCH: 'Payment did not match. If money was taken, contact Sndmart support.',
  NOT_A_JOB: 'This post is not a job.',
  USE_APPLY: 'This is a job. Tap Apply instead of making an offer.',
  ALREADY_APPLIED: 'You already applied for this job.',
  TOO_MANY_APPLICATIONS: 'You applied for many jobs today. Try again tomorrow.',
  APPLICATION_CLOSED: 'This application is already closed.',
  APPLICATION_NOT_FOUND: 'This application is not there any more.',
  NAME_REQUIRED: 'Enter your name.',
  BAD_STATUS: 'Could not change this application.',
  NOT_YET: 'You can renew this post a few days before it ends.',
  SAVED_LIMIT: 'You can keep 10 alerts. Remove one in Saved.',
};

/** Words the server raises, turned into something a customer can understand. Whole codes only. */
export function friendlyError(msg: string | null | undefined, fallback: string): string {
  const m = msg ?? '';
  for (const [code, text] of Object.entries(ERRORS)) {
    if (new RegExp(`(?<![A-Z_])${code}(?![A-Z_])`).test(m)) return text;
  }
  if (/duplicate key|23505/.test(m)) return 'You already did this.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'No internet. Try again.';
  return m && m.length < 140 && !m.includes('violates') ? m : fallback;
}

// ------------------------------------------------------------------------------------------------ links

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isListingId = (s: string) => UUID_RE.test(s);

/** The link people share on WhatsApp; it opens the post in the app or on this website. */
export const listingShareUrl = (id: string) => `https://sndmart.in/market/${id}`;

export function shareText(title: string, price: number, period: string, id: string): string {
  return `${title} · ${marketRupees(price, period)}\nSee it on Sndmart: ${listingShareUrl(id)}`;
}

/** "Hi, I saw your listing ..." WhatsApp link for a number. */
export function whatsAppUrl(number: string, text: string): string {
  const d = number.replace(/\D/g, '');
  const full = d.length === 10 ? `91${d}` : d;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

// ------------------------------------------------------------------------------------------------ photos

/** Marketplace photos are shrunk to about this size, so they upload and open in a moment. */
export const MARKET_PHOTO_MAX_BYTES = 50_000;
/** A marketplace video can be at most this big (the server accepts a little more, 6 MB). */
export const MARKET_VIDEO_MAX_BYTES = 5_000_000;
export const PHOTO_LONG_SIDES = [1024, 896, 768, 640, 512, 420];
export const PHOTO_QUALITIES = [0.68, 0.55, 0.44, 0.34];

export const videoSizeOk = (bytes: number) => bytes > 0 && bytes <= MARKET_VIDEO_MAX_BYTES + 400_000;

/** 9 x 8 grey values -> 64-bit dHash as a decimal string (the server stores a bigint). */
export function dHash(gray: number[]): string {
  let h = 0n;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) h = (h << 1n) | (gray[y * 9 + x] > gray[y * 9 + x + 1] ? 1n : 0n);
  // a signed 64-bit number, like the app's Long
  return BigInt.asIntN(64, h).toString();
}
