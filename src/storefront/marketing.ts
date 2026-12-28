import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/utils';

// The vendor's own ways to bring orders back: flash sales, buy-X-get-Y offers, points, referral codes, reviews and the wishlist.
// The server works out every discount again at the checkout; what is here only shows it.

export type { BulkTier, Bundle, CustomerAccount, FlashSale, PublicReview, Rating, StorefrontExtras } from './offers';
export { bulkText, bulkUnit, bundleFor, bundleText, flashFor, lineOffer, pickItems, pushRecent, ratingText, readRecent, rememberViewed, salePrice, timeLeft } from './offers';
import type { CustomerAccount, PublicReview, StorefrontExtras } from './offers';

const EMPTY: StorefrontExtras = { flash_sales: [], bundles: [], ratings: {}, store_rating: null, reviews: [], loyalty: null, referral: null };

export async function getStorefrontExtras(storefrontId: string): Promise<StorefrontExtras> {
  const [{ data, error }, bulk] = await Promise.all([
    supabase.rpc('get_storefront_extras', { p_storefront_id: storefrontId }),
    supabase.rpc('get_storefront_bulk_prices', { p_storefront_id: storefrontId }).then((r) => (r.error ? {} : (r.data ?? {})), () => ({})),
  ]);
  // the offers are extra: the website works without them
  if (error || !data) return { ...EMPTY, bulk: bulk as StorefrontExtras['bulk'] };
  return { ...EMPTY, ...(data as Partial<StorefrontExtras>), bulk: bulk as StorefrontExtras['bulk'] };
}

export async function getProductReviews(storefrontId: string, productId: string): Promise<PublicReview[]> {
  const { data, error } = await supabase.rpc('get_storefront_product_reviews', { p_storefront_id: storefrontId, p_product_id: productId });
  if (error) return [];
  return (data as PublicReview[] | null) ?? [];
}

export async function getCustomerAccount(storefrontId: string): Promise<CustomerAccount> {
  const { data, error } = await supabase.rpc('customer_website_account', { p_storefront_id: storefrontId });
  if (error) throw new Error(errorMessage(error, 'Could not load your account.'));
  return data as CustomerAccount;
}

export async function toggleWishlist(storefrontId: string, productId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('customer_toggle_wishlist', { p_storefront_id: storefrontId, p_product_id: productId });
  if (error) throw new Error(errorMessage(error, 'Could not save it.'));
  return data === true;
}

export async function saveReview(orderId: string, productId: string | null, rating: number, comment: string): Promise<void> {
  const { error } = await supabase.rpc('customer_save_review', { p_order_id: orderId, p_product_id: productId, p_rating: rating, p_comment: comment.trim() || null });
  if (error) throw new Error(errorMessage(error, 'Could not save your review.'));
}

export async function saveCartCopy(storefrontId: string, items: { product_id: string; variant_id: string | null; quantity: number }[]): Promise<void> {
  await supabase.rpc('customer_save_website_cart', { p_storefront_id: storefrontId, p_items: items });
}

export async function getCartCopy(storefrontId: string): Promise<{ product_id: string; variant_id: string | null; quantity: number }[] | null> {
  const { data, error } = await supabase.rpc('customer_get_website_cart', { p_storefront_id: storefrontId });
  if (error || !Array.isArray(data)) return null;
  return data as { product_id: string; variant_id: string | null; quantity: number }[];
}

// ---------------------------------------------------------------- shared state

interface ExtrasState {
  storefrontId: string | null;
  extras: StorefrontExtras;
  account: CustomerAccount | null;
  load: (storefrontId: string) => void;
  loadAccount: (storefrontId: string) => void;
  setWish: (productId: string, on: boolean) => void;
  resetAccount: () => void;
}

export const useExtras = create<ExtrasState>()((set, get) => ({
  storefrontId: null,
  extras: EMPTY,
  account: null,
  load: (id) => {
    if (get().storefrontId === id) return;
    set({ storefrontId: id, extras: EMPTY, account: null });
    getStorefrontExtras(id).then((extras) => get().storefrontId === id && set({ extras }));
  },
  loadAccount: (id) => {
    getCustomerAccount(id)
      .then((account) => get().storefrontId === id && set({ account }))
      .catch(() => undefined);
  },
  setWish: (productId, on) => {
    const a = get().account;
    if (!a) return;
    set({ account: { ...a, wishlist: on ? [productId, ...a.wishlist.filter((x) => x !== productId)] : a.wishlist.filter((x) => x !== productId) } });
  },
  resetAccount: () => set({ account: null }),
}));
