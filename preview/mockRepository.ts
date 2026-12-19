// Screenshot preview only: the real repository with the food reads replaced by sample data.
/* eslint-disable @typescript-eslint/no-unused-vars */
export * from '../src/lib/repository';
import type { Category, Coupon, OperatingSlot, PriceTier, ResolvedProduct, Vendor } from '../src/lib/types';
import type { DishCategory, FoodHomeMeta, TopHotel, TopItem } from '../src/lib/repository';
import { dishCircle, foodArt, type Kind } from './art';

const CITY = 'city-snd';
const DAY: OperatingSlot[] = [{ id: 's', vendor_id: '', start_time: '00:00:00', end_time: '23:59:00' }];
const BASE = { lat: 15.7695, lng: 76.7582 };

type H = [id: string, name: string, tier: PriceTier, kind: Kind, from: string, to: string, rating: number, km: number, address: string, extra?: Partial<Vendor>];
const H_LIST: H[] = [
  ['v1', 'The Royal Darbar', 'luxury', 'biryani', '#4c1d95', '#86198f', 4.6, 2.4, 'Gangavathi Road, Sindhanur', { is_featured: true }],
  ['v2', 'Taj Grand Kitchen', 'luxury', 'thali', '#14532d', '#166534', 4.5, 3.1, 'Bus Stand Circle, Sindhanur'],
  ['v3', 'Saffron Courtyard', 'luxury', 'kebab', '#7c2d12', '#b45309', 4.4, 1.8, 'Raichur Road, Sindhanur'],
  ['v4', 'Moonlight Fine Dine', 'luxury', 'paneer', '#1e3a8a', '#4338ca', 4.2, 4.6, 'Kushtagi Road, Sindhanur'],
  ['v5', 'Bawarchi Family Restaurant', 'medium', 'biryani', '#0e7490', '#0369a1', 4.3, 1.3, 'Station Road, Sindhanur', { is_featured: true }],
  ['v6', 'Hotel Annapoorna', 'medium', 'curry', '#9a3412', '#c2410c', 4.1, 0.6, 'Main Bazaar, Sindhanur'],
  ['v7', 'Chinese Wok House', 'medium', 'noodles', '#27272a', '#3f3f46', 3.9, 2.2, 'College Road, Sindhanur'],
  ['v8', 'Pizza Point', 'medium', 'pizza', '#991b1b', '#dc2626', 4.0, 3.4, 'Gandhi Circle, Sindhanur', { is_open: false }],
  ['v9', 'Sri Udupi Tiffins', 'low_budget', 'dosa', '#15803d', '#16a34a', 4.4, 0.9, 'Market Road, Sindhanur'],
  ['v10', 'Roll & Bowl', 'low_budget', 'rolls', '#a16207', '#ca8a04', 3.8, 1.6, 'Hospital Road, Sindhanur'],
  ['v11', 'Burger Bros', 'low_budget', 'burger', '#be185d', '#db2777', 4.2, 2.8, 'New Bus Stand, Sindhanur'],
  ['v12', 'Mithai Mahal', 'low_budget', 'dessert', '#6d28d9', '#a21caf', 4.6, 1.1, 'Old Town, Sindhanur'],
];

const kmToLat = (km: number) => km / 111;
export const VENDORS: Vendor[] = H_LIST.map(([id, name, tier, kind, from, to, , km, address, extra], i) => ({
  id,
  name,
  vendor_type: 'hotel',
  address,
  latitude: BASE.lat + kmToLat(km) * (i % 2 ? 1 : -1),
  longitude: BASE.lng,
  is_open: true,
  is_active: true,
  banner_url: foodArt(kind, from, to),
  city_id: CITY,
  opening_time: '11:00:00',
  closing_time: '23:00:00',
  is_featured: false,
  effective_price_tier: tier,
  ...extra,
}));
const RATINGS: Record<string, number> = Object.fromEntries(H_LIST.map((h) => [h[0], h[6]]));
const SLOTS: Record<string, OperatingSlot[]> = Object.fromEntries(VENDORS.map((v) => [v.id, DAY.map((s) => ({ ...s, vendor_id: v.id }))]));

function product(id: string, vendorId: string, name: string, price: number, kind: Kind, from: string, to: string, opts: Partial<ResolvedProduct> & { categoryId?: string; mrp?: number; description?: string } = {}): ResolvedProduct {
  const { categoryId, mrp, description, ...rest } = opts;
  return {
    base: { id, name, price, category_id: categoryId ?? null, vendor_id: vendorId, available_from: null, available_until: null } as ResolvedProduct['base'],
    id,
    name,
    description: description ?? null,
    imageUrl: foodArt(kind, from, to),
    unit: null,
    vendorId,
    isFeatured: false,
    isActive: true,
    effectivePrice: price,
    effectiveMrp: mrp ?? null,
    effectiveStock: 99,
    effectiveIsAvailable: true,
    variants: [],
    ...rest,
  };
}

// Bawarchi's menu (the restaurant page in the screenshots).
const MENU_CATS: Category[] = [
  { id: 'c1', name: 'Biryani', image_url: dishCircle('biryani', '#ede9fe'), sort_order: 1 },
  { id: 'c2', name: 'Curries', image_url: dishCircle('curry', '#dcfce7'), sort_order: 2 },
  { id: 'c3', name: 'Rolls', image_url: dishCircle('rolls', '#ede9fe'), sort_order: 3 },
  { id: 'c4', name: 'Desserts', image_url: dishCircle('dessert', '#ede9fe'), sort_order: 4 },
  { id: 'c5', name: 'Chinese', image_url: dishCircle('noodles', '#f4f4f5'), sort_order: 5 },
];
export const MENU: ResolvedProduct[] = [
  product('p1', 'v5', 'Chicken Dum Biryani', 220, 'biryani', '#6d28d9', '#a21caf', { categoryId: 'c1', mrp: 260, isFeatured: true, isVeg: false, description: 'Slow-cooked basmati rice layered with tender chicken, saffron and fried onions. Serves 1.' }),
  product('p2', 'v5', 'Veg Dum Biryani', 160, 'biryani', '#15803d', '#16a34a', { categoryId: 'c1', isVeg: true, description: 'Fragrant rice with mixed vegetables, mint and spices, served with raita.' }),
  product('p3', 'v5', 'Mutton Biryani', 290, 'biryani', '#9a3412', '#c2410c', { categoryId: 'c1', isVeg: false, isFeatured: true, description: 'Hyderabadi style, with bone-in mutton pieces and boiled egg.' }),
  product('p4', 'v5', 'Paneer Biryani', 190, 'paneer', '#0e7490', '#0369a1', { categoryId: 'c1', isVeg: true, description: 'Soft paneer cubes and saffron rice, a house favourite.' }),
  product('p5', 'v5', 'Butter Chicken', 240, 'curry', '#b45309', '#d97706', { categoryId: 'c2', isVeg: false, isFeatured: true, description: 'Creamy tomato gravy with tandoori chicken.' }),
  product('p6', 'v5', 'Paneer Butter Masala', 200, 'paneer', '#b91c1c', '#dc2626', { categoryId: 'c2', isVeg: true }),
  product('p7', 'v5', 'Chicken Kathi Roll', 120, 'rolls', '#a16207', '#ca8a04', { categoryId: 'c3', isVeg: false }),
  product('p8', 'v5', 'Paneer Tikka Roll', 110, 'rolls', '#15803d', '#16a34a', { categoryId: 'c3', isVeg: true }),
  product('p9', 'v5', 'Gulab Jamun (2 pcs)', 60, 'dessert', '#be185d', '#db2777', { categoryId: 'c4', isVeg: true }),
  product('p10', 'v5', 'Veg Hakka Noodles', 140, 'noodles', '#27272a', '#3f3f46', { categoryId: 'c5', isVeg: true }),
];

const TOP_ITEMS: Record<string, TopItem[]> = {};

const COUPON: Coupon = {
  id: 'cp1',
  code: 'SND50',
  description: '50% off on your food order',
  discount_type: 'percent',
  discount_value: 50,
  min_order_amount: 299,
  max_discount_amount: 100,
  is_active: true,
  city_id: CITY,
  reward_type: 'instant',
};

const META: FoodHomeMeta = {
  lowThreshold: 120,
  highThreshold: 250,
  tierCounts: { luxury: 4, medium: 12, low_budget: 9 },
  topHotels: [],
};

const DISHES: DishCategory[] = (
  [
    ['biryani', 'Biryani', '#ede9fe'],
    ['pizza', 'Pizza', '#fee2e2'],
    ['burger', 'Burger', '#fce7f3'],
    ['dosa', 'Dosa', '#dcfce7'],
    ['noodles', 'Chinese', '#f4f4f5'],
    ['thali', 'Thali', '#fef3c7'],
    ['rolls', 'Rolls', '#ede9fe'],
    ['dessert', 'Desserts', '#fce7f3'],
    ['curry', 'North Indian', '#ffedd5'],
    ['idli', 'South Indian', '#e0f2fe'],
    ['kebab', 'Kebabs', '#fef3c7'],
    ['paneer', 'Paneer', '#dcfce7'],
  ] as [Kind, string, string][]
).map(([k, name, bg]) => ({ key: k, name, imageUrl: dishCircle(k, bg), vendorIds: VENDORS.map((v) => v.id), categoryIds: [] }));

const later = <T,>(v: T, ms = 30) => new Promise<T>((r) => setTimeout(() => r(v), ms));

export function getHotels(_c: string, q: string | null, limit = 20, offset = 0, _f = false, ids?: string[] | null, tier?: PriceTier | null) {
  let list = VENDORS;
  if (tier) list = list.filter((v) => v.effective_price_tier === tier);
  if (ids) list = list.filter((v) => ids.includes(v.id));
  if (q) list = list.filter((v) => v.name.toLowerCase().includes(q.toLowerCase()));
  return later(list.slice(offset, offset + limit));
}
export const peekHotels = () => null;
export const getHotelsByTier = (_c: string, tier: PriceTier) => later(VENDORS.filter((v) => v.effective_price_tier === tier));
export const getHotelExtras = (ids: string[]) =>
  later({
    slots: Object.fromEntries(ids.map((id) => [id, SLOTS[id] ?? []])),
    ratings: Object.fromEntries(ids.map((id) => [id, RATINGS[id] ?? 0])),
    topItems: Object.fromEntries(ids.map((id) => [id, TOP_ITEMS[id] ?? []])),
  });
export const peekHotelExtras = () => ({ slots: {}, ratings: {}, topItems: {} });
export const getFoodHomeMeta = () => later(META);
export const peekFoodHomeMeta = () => null;
export const getTopHotels = (): Promise<TopHotel[]> => later([]);
export const getTodaysDiscounts = () => later([]);
export const getAllTodaysDiscounts = () => later([]);
export const getTierPhotos = () => later({});
export const getHotelDishCategories = () => later(DISHES);
export const peekHotelDishCategories = () => null;
export const getPromoCoupon = () => later(COUPON);
export const getFreeDeliveryThreshold = () => later(199);
export const getPromoBanners = () => later([]);
export const peekPromoBanners = () => [];
export const getLocalAds = () => later([]);
export const peekLocalAds = () => [];
export const getTopSellingFoodProducts = () => later([] as ResolvedProduct[]);
export const peekTopSellingFoodProducts = () => null;
export const getBudgetFoodProducts = () => later([] as ResolvedProduct[]);
export const peekBudgetFoodProducts = () => null;
export const getHomeSectionSettings = () => later({ showMostSelling: true, showRecentlyViewed: true, foodBannerBeforeCategories: true });
export const getRecentlyViewedProducts = () => later({ grocery: [], food: [] });
export const peekRecentlyViewedProducts = () => null;
export const getCompletedOrderCount = () => later(0);
export const getMyPendingScratchCards = () => later([]);
export const getAddresses = () => later([{ id: 'a1', user_id: 'u', label: 'Home', recipient_name: 'You', phone: '', address_line: 'Sindhanur', lat: BASE.lat, lng: BASE.lng }]);
export const prefetchHotelMenu = () => undefined;
export const getHelperConfig = () => later(null);

// Restaurant page
export const getVendor = (id: string) => later(VENDORS.find((v) => v.id === id) ?? null);
export const getVendorOperatingSlots = (id: string) => later(SLOTS[id] ?? []);
export const getHotelCategories = () => later(MENU_CATS);
export const getHotelProducts = (p: { categoryId?: string | null }) => later(p.categoryId ? MENU.filter((m) => m.base.category_id === p.categoryId) : MENU);
export const getHotelMenuAvailability = () => later(MENU);
export const getVendorTopProducts = () => later([] as ResolvedProduct[]);
export const getHotelFeaturedItems = () => later([] as ResolvedProduct[]);
export const peekHotelMenu = () => ({ vendor: null, slots: null, categories: null, products: null, availability: null });
export const getVendorRatingSummary = () => later({ average: 4.3, count: 128 });
export const getLiveCartProducts = (ids: string[]) => later(new Map(MENU.filter((m) => ids.includes(m.id)).map((m) => [m.id, m])));
