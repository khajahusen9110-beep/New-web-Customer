// Screenshot preview only: sample Marketplace data in place of the server. Everything not listed here is the real module.
export * from '../src/lib/marketApi';
import type {
  MarketApplication, MarketCategory, MarketDetail, MarketField, MarketListing, MarketOffer, MarketSeller, MarketSellerCard, MarketSettings, MarketStat,
} from '../src/lib/market';

const svg = (body: string, a: string, b: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="800" height="500" fill="url(#g)"/>${body}</svg>`)}`;
const HOUSE = svg('<rect y="380" width="800" height="120" fill="#7cb36b"/><rect x="250" y="210" width="300" height="190" fill="#f4e3c3"/><polygon points="230,220 400,110 570,220" fill="#b5523b"/><rect x="370" y="300" width="60" height="100" fill="#7a4a2a"/><rect x="280" y="250" width="60" height="50" fill="#9fd3f0"/><rect x="460" y="250" width="60" height="50" fill="#9fd3f0"/><circle cx="680" cy="90" r="40" fill="#ffe27a"/>', '#bfe4ff', '#eaf6ff');
const ROOM = svg('<rect y="330" width="800" height="170" fill="#d9b48a"/><rect x="120" y="250" width="320" height="110" rx="14" fill="#6f6fbf"/><rect x="120" y="215" width="320" height="50" rx="12" fill="#8585d6"/><rect x="520" y="90" width="170" height="150" fill="#9fd3f0" stroke="#fff" stroke-width="10"/><rect x="520" y="270" width="120" height="90" fill="#a0673f"/>', '#fbf2e6', '#f1e2cc');
const SHOP = svg('<rect y="400" width="800" height="100" fill="#9a9aa5"/><rect x="140" y="160" width="520" height="240" fill="#fff6dd"/><rect x="140" y="120" width="520" height="60" fill="#e8a020"/><rect x="190" y="220" width="180" height="180" fill="#bfe4ff"/><rect x="430" y="220" width="180" height="120" fill="#bfe4ff"/>', '#dff1ff', '#f6fbff');
const JOB = svg('<circle cx="400" cy="200" r="80" fill="#f0c9a0"/><rect x="290" y="290" width="220" height="210" rx="40" fill="#2f8f7a"/><rect x="250" y="420" width="300" height="80" fill="#1f6b5c"/>', '#e3f4f1', '#c9ebe4');
const PLOT = svg('<rect y="300" width="800" height="200" fill="#a8d07a"/><polygon points="120,460 300,330 640,350 700,470" fill="#c7e39a" stroke="#fff" stroke-dasharray="14 10" stroke-width="6"/><circle cx="640" cy="110" r="44" fill="#ffe27a"/>', '#cfe9ff', '#eef8ff');
const BIKE = svg('<rect y="380" width="800" height="120" fill="#bbb"/><circle cx="250" cy="340" r="70" fill="none" stroke="#222" stroke-width="18"/><circle cx="560" cy="340" r="70" fill="none" stroke="#222" stroke-width="18"/><polygon points="250,340 380,230 520,230 560,340 420,340" fill="#c0262d"/><rect x="380" y="200" width="120" height="30" rx="12" fill="#222"/>', '#eef1f5', '#dfe4ea');

const base = {
  condition: null, sellerVerified: true, hasVideo: false, badges: ['phone_verified'], needsConfirmation: false, status: 'live', featured: false,
  rating: null, ratingCount: 0, reviewReason: null, photoCount: 3, sellerType: 'owner', expiresAt: null, lat: 15.7731, lng: 76.7601,
} as const;

const L: MarketListing[] = [
  { ...base, id: '11111111-1111-4111-8111-111111111111', title: '2 BHK house near bus stand, ground floor', price: 7000, period: 'month', locality: 'Gandhi Nagar', categoryName: 'Houses for rent', sellerName: 'Mahesh Patil', distanceKm: 0.8, coverUrl: HOUSE, kind: 'property', hasVideo: true, badges: ['phone_verified', 'selfie_verified', 'sndmart_checked'], featured: true, rating: 4.6, ratingCount: 9 },
  { ...base, id: '22222222-2222-4222-8222-222222222222', title: 'PG for boys with food, 5 min from college', price: 4500, period: 'month', locality: 'Vidya Nagar', categoryName: 'PG & Hostels', sellerName: 'Sri Sai PG', distanceKm: 1.6, coverUrl: ROOM, kind: 'property', badges: ['phone_verified', 'selfie_verified'], rating: 4.2, ratingCount: 5 },
  { ...base, id: '33333333-3333-4333-8333-333333333333', title: 'Shop for rent on main road, 200 sq ft', price: 12000, period: 'month', locality: 'Main Bazaar', categoryName: 'Shops & Offices', sellerName: 'Ayesha Begum', distanceKm: 2.4, coverUrl: SHOP, kind: 'property', sellerType: 'broker' },
  { ...base, id: '44444444-4444-4444-8444-444444444444', title: 'Cook needed for family hotel, food and stay', price: 15000, period: 'month', locality: 'Kushtagi Road', categoryName: 'Hotel & Cook', sellerName: 'Hotel Annapoorna', distanceKm: 3.1, coverUrl: JOB, kind: 'job', sellerType: 'employer', hasVideo: true },
  { ...base, id: '55555555-5555-4555-8555-555555555555', title: '30x40 plot, clear title, near new layout', price: 1450000, period: 'once', locality: 'Ward 21', categoryName: 'Plots & Land', sellerName: 'Basavaraj', distanceKm: 4.7, coverUrl: PLOT, kind: 'property', sellerVerified: false, badges: [], needsConfirmation: true },
  { ...base, id: '66666666-6666-4666-8666-666666666666', title: 'Delivery boy, own bike, morning shift', price: 11000, period: 'month', locality: 'APMC Yard', categoryName: 'Delivery & Driver', sellerName: 'Sndmart Partner', distanceKm: 1.1, coverUrl: BIKE, kind: 'job', sellerType: 'employer' },
];

const CATS: MarketCategory[] = [
  { id: 'c-prop', parentId: null, name: 'Property', kind: 'property', minPrice: 0, imageUrl: null },
  { id: 'c-jobs', parentId: null, name: 'Jobs', kind: 'job', minPrice: 0, imageUrl: null },
  { id: 'c-rent', parentId: 'c-prop', name: 'Houses for rent', kind: 'property', minPrice: 500, imageUrl: null },
  { id: 'c-pg', parentId: 'c-prop', name: 'PG & Hostels', kind: 'property', minPrice: 500, imageUrl: null },
  { id: 'c-shop', parentId: 'c-prop', name: 'Shops & Offices', kind: 'property', minPrice: 500, imageUrl: null },
  { id: 'c-plot', parentId: 'c-prop', name: 'Plots & Land', kind: 'property', minPrice: 10000, imageUrl: null },
  { id: 'c-cook', parentId: 'c-jobs', name: 'Hotel & Cook', kind: 'job', minPrice: 0, imageUrl: null },
  { id: 'c-drv', parentId: 'c-jobs', name: 'Delivery & Driver', kind: 'job', minPrice: 0, imageUrl: null },
];

const wait = <T,>(v: T, ms = 120) => new Promise<T>((r) => setTimeout(() => r(v), ms));

export const isMarketEnabled = async () => true;
export const getMarketSettings = async (): Promise<MarketSettings> => wait({
  enabled: true, postRadiusKm: 5, bannerTitle: null, bannerSubtitle: null, unlockFee: 0, boostEnabled: true, boostPrice: 49, boostDays: 7,
  reviewHours: 6, requireListingVideo: false, requirePlaceSelfie: false,
});
export const getCategories = async () => wait(CATS);
export const getCategoryCounts = async () => wait({ 'c-prop': 4, 'c-jobs': 2 });
export const getFields = async (id: string): Promise<MarketField[]> => wait(id === 'c-rent' ? [
  { key: 'bhk', label: 'BHK', type: 'select', options: ['1 RK', '1 BHK', '2 BHK', '3 BHK'], required: true, placeholder: null },
  { key: 'furnishing', label: 'Furnishing', type: 'select', options: ['Unfurnished', 'Semi', 'Full'], required: false, placeholder: null },
  { key: 'parking', label: 'Parking', type: 'yesno', options: [], required: false, placeholder: null },
  { key: 'area_sqft', label: 'Area (sq ft)', type: 'number', options: [], required: false, placeholder: 'Example: 900' },
] : []);
export const getNearby = async (p: { categoryId: string | null; query: string }) => {
  let items = L;
  if (p.categoryId) {
    const kids = CATS.filter((c) => c.parentId === p.categoryId).map((c) => c.name);
    const self = CATS.find((c) => c.id === p.categoryId)?.name;
    items = items.filter((l) => kids.includes(l.categoryName) || l.categoryName === self);
  }
  if (p.query) items = items.filter((l) => l.title.toLowerCase().includes(p.query.toLowerCase()));
  return wait({ items, total: items.length });
};
export const getDetail = async (id: string): Promise<MarketDetail> => {
  const l = L.find((x) => x.id === id) ?? L[0];
  return wait({
    listing: l, description: l.kind === 'job'
      ? 'Cook for South Indian meals and tiffin. 8 am to 4 pm, Sunday off. Food and a room to stay. Join this week.'
      : 'Ground floor house with 2 bedrooms, hall and kitchen. 24 hours water, bike parking, 2 minutes from the bus stand. Family preferred.',
    deposit: l.kind === 'property' && l.period === 'month' ? 20000 : null, sellerId: 'seller-1', lat: 15.7731, lng: 76.7601,
    attributes: l.kind === 'job' ? [['shift', 'Day'], ['experience', '1-3 years'], ['food_stay', 'Yes']] : [['bhk', '2 BHK'], ['furnishing', 'Semi'], ['area_sqft', '950'], ['parking', 'Yes']],
    attrLabels: { bhk: 'BHK', furnishing: 'Furnishing', parking: 'Parking', shift: 'Shift', experience: 'Experience', food_stay: 'Food and stay' },
    photos: [l.coverUrl ?? HOUSE, ROOM, SHOP], videoUrl: l.hasVideo ? 'about:blank' : null,
    history: ['2026-12-12: Posted at ₹7500', '2026-12-16: Price changed ₹7500 to ₹7000', '2026-12-19: Seller confirmed it is still available'],
    badges: l.badges, lastConfirmedAt: '2026-12-19T09:00:00Z', sellerRating: l.rating, sellerRatingCount: l.ratingCount, kind: l.kind, approximate: true,
  });
};
export const getSellerCard = async (): Promise<MarketSellerCard> => wait({ name: 'Mahesh Patil', sellerType: 'owner', verified: true, memberSince: '2026-11-02T00:00:00Z', ratingAvg: 4.6, ratingCount: 9, livePosts: 2, soldPosts: 3, badges: [] });
export const getMyApplicationStatus = async () => null;
export const trackView = async () => undefined;
export const deviceHash = async () => 'preview';
export const getFavoriteIds = async () => new Set([L[1].id]);
export const getMySeller = async (): Promise<MarketSeller> => wait({ status: 'verified', displayName: 'Ravi Kumar', rejectionReason: null });
export const getMyListings = async (): Promise<MarketListing[]> => wait([
  { ...L[0], status: 'live', expiresAt: new Date(Date.now() + 30 * 3600_000).toISOString() },
  { ...L[3], status: 'live' },
  { ...L[2], status: 'pending_review', reviewReason: null },
  { ...L[4], status: 'hidden', reviewReason: 'no_confirmation' },
]);
export const getApplicantCounts = async () => ({ [L[3].id]: [6, 2] as [number, number] });
export const getMyOffers = async (): Promise<MarketOffer[]> => wait([
  { id: 'o1', listingId: L[0].id, listingTitle: L[0].title, amount: 6500, message: 'Can I see it on Sunday morning?', madeBy: 'buyer', status: 'pending', isMine: false, sellerSide: true, createdAt: '2026-12-19T10:00:00Z' },
  { id: 'o2', listingId: L[1].id, listingTitle: L[1].title, amount: 4200, message: null, madeBy: 'buyer', status: 'accepted', isMine: true, sellerSide: false, createdAt: '2026-12-18T10:00:00Z' },
  { id: 'o3', listingId: L[2].id, listingTitle: L[2].title, amount: 11000, message: null, madeBy: 'buyer', status: 'pending', isMine: true, sellerSide: false, createdAt: '2026-12-18T08:00:00Z' },
]);
export const getMyApplications = async (): Promise<MarketApplication[]> => wait([
  { id: 'a1', listingId: L[5].id, title: L[5].title, employerName: 'Sndmart Partner', salary: 11000, period: 'month', locality: 'APMC Yard', listingStatus: 'live', status: 'shortlisted', employerPhone: '9876500000', createdAt: '2026-12-17T10:00:00Z' },
  { id: 'a2', listingId: L[3].id, title: L[3].title, employerName: 'Hotel Annapoorna', salary: 15000, period: 'month', locality: 'Kushtagi Road', listingStatus: 'live', status: 'applied', employerPhone: null, createdAt: '2026-12-19T10:00:00Z' },
]);
export const getFavorites = async () => wait([L[1], { ...L[2], status: 'sold' }]);
export const getSavedSearches = async () => wait([{ id: 's1', label: 'Houses for rent · 2 BHK · up to ₹8,000', cityId: 'city-snd', categoryId: 'c-rent', query: '2 BHK', maxPrice: 8000 }]);
export const getMyBlocks = async () => wait([]);
export const getSellerStats = async (): Promise<MarketStat[]> => wait([
  { listingId: L[0].id, title: L[0].title, status: 'live', price: 7000, featured: true, viewsTotal: 214, views7d: 63, favourites: 12, offers: 5, offersPending: 1 },
  { listingId: L[3].id, title: L[3].title, status: 'live', price: 15000, featured: false, viewsTotal: 98, views7d: 41, favourites: 4, offers: 0, offersPending: 0 },
]);
