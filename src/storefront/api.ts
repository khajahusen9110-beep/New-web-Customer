import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/utils';

export interface StorefrontVendor {
  id: string;
  name: string;
  logo_url: string | null;
  banner_url: string | null;
  address: string | null;
  city_id: string | null;
  is_open: boolean;
  opening_time: string | null;
  closing_time: string | null;
}

export interface Storefront {
  id: string;
  slug: string;
  status: 'live' | 'paused';
  url: string;
  tagline: string | null;
  theme: { primary_color?: string } | null;
  badge_enabled: boolean;
  accepting_orders: boolean;
  closed_reason: string | null;
  delivery: { mode: 'free' | 'fixed' | 'free_above'; fee: number; free_above: number | null };
  vendor: StorefrontVendor;
  about: string | null;
  announcement: string | null;
  seo_title: string | null;
  seo_description: string | null;
  contact: { phone: string | null; whatsapp: string | null; instagram: string | null; facebook: string | null };
  rules: { min_order: number; radius_km: number | null; cash: boolean; upi: boolean; open_time: string | null; close_time: string | null };
}

export interface MenuVariant { id: string; label: string; price: number }
export interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  is_veg: boolean | null;
  food_type: string | null;
  price: number | null;
  variants: MenuVariant[];
}
export interface MenuCategory { category_id: string | null; category: string; items: MenuItem[] }

export interface QuoteLine { product_id: string; variant_id: string | null; product_name: string; variant_label: string; quantity: number; unit_price: number }
export interface Quote {
  lines: QuoteLine[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  distance_km: number;
  accepting_orders: boolean;
  closed_reason: string | null;
  /** The hotel's own limit this cart does not meet yet (minimum order, km limit), or null. */
  problem: string | null;
  min_order: number;
  cash: boolean;
  upi: boolean;
}

export interface WebsiteOrder {
  id: string;
  customer_id: string;
  order_number: string;
  status: string;
  payment_method: string;
  payment_status: string;
  total_amount: number;
  subtotal: number;
  delivery_fee: number;
  advance_state: string | null;
  advance_total: number | null;
  created_at: string;
}

export interface CartLineInput { product_id: string; variant_id: string | null; quantity: number }

/** Finds the website for this host (or preview slug); null when there is none or it is switched off. */
export async function getStorefront(hostOrSlug: string): Promise<Storefront | null> {
  const { data, error } = await supabase.rpc('get_storefront', { p_host: hostOrSlug });
  if (error) throw new Error(errorMessage(error, 'Could not open this website. Please try again.'));
  return (data as Storefront | null) ?? null;
}

export async function getStorefrontMenu(storefrontId: string): Promise<MenuCategory[]> {
  const { data, error } = await supabase.rpc('get_storefront_menu', { p_storefront_id: storefrontId });
  if (error) throw new Error(errorMessage(error, 'Could not load the menu.'));
  return (data as MenuCategory[] | null) ?? [];
}

export async function getWebsiteQuote(storefrontId: string, addressId: string | null, items: CartLineInput[]): Promise<Quote> {
  const { data, error } = await supabase.rpc('get_website_quote', { p_storefront_id: storefrontId, p_address_id: addressId, p_items: items });
  if (error) throw new Error(errorMessage(error, 'Could not work out the total.'));
  return data as Quote;
}

/** Places the order; prices, delivery fee and total are worked out on the server. */
export async function placeWebsiteOrder(p: {
  storefrontId: string;
  addressId: string;
  paymentMethod: 'cash' | 'upi';
  items: CartLineInput[];
  notes?: string | null;
}): Promise<WebsiteOrder> {
  const { data, error } = await supabase.rpc('checkout_website_order', {
    p_storefront_id: p.storefrontId,
    p_address_id: p.addressId,
    p_payment_method: p.paymentMethod,
    p_items: p.items,
    p_notes: p.notes?.trim() || null,
  });
  if (error) throw new Error(errorMessage(error, 'Could not place the order.'));
  const row = (Array.isArray(data) ? data[0] : data) as WebsiteOrder | null;
  if (!row?.id) throw new Error('Order status unknown. Please check your order before trying again.');
  return row;
}

const ORDER_COLS = 'id,customer_id,order_number,status,payment_method,payment_status,total_amount,subtotal,delivery_fee,advance_state,advance_total,created_at';

export async function getWebsiteOrder(orderId: string): Promise<(WebsiteOrder & { order_items: QuoteLine[] }) | null> {
  const { data, error } = await supabase
    .from('orders')
    .select(`${ORDER_COLS},order_items(product_name,variant_label,quantity,unit_price)`)
    .eq('id', orderId)
    .maybeSingle();
  if (error) throw new Error(errorMessage(error, 'Could not load the order.'));
  return (data as (WebsiteOrder & { order_items: QuoteLine[] }) | null) ?? null;
}

/** This customer's orders from this website, newest first. */
export async function getMyWebsiteOrders(storefrontId: string, customerId: string): Promise<WebsiteOrder[]> {
  // Filter by customer as well: a signed-in hotel owner or admin can read other people's orders, which are not "mine".
  const { data, error } = await supabase
    .from('orders')
    .select(ORDER_COLS)
    .eq('storefront_id', storefrontId)
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw new Error(errorMessage(error, 'Could not load your orders.'));
  return (data as WebsiteOrder[] | null) ?? [];
}
