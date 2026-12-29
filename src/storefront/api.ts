import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/utils';
import type { MenuPart } from './menuParts';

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
  latitude: number | null;
  longitude: number | null;
}

export type Fulfilment = 'delivery' | 'pickup';

export interface WebsiteOffer {
  code: string;
  kind: 'percent' | 'flat';
  value: number;
  max_discount: number | null;
  min_order: number;
  first_order_only: boolean;
  ends_at: string | null;
}

export type SectionType = 'announcement' | 'hero' | 'featured' | 'menu' | 'gallery' | 'about' | 'hours' | 'contact' | 'map' | 'categories' | 'highlights' | 'steps';

/** How the website looks: the template's layout plus the hotel's published design (or the draft, in preview). */
export interface WebsiteDesign {
  layout: 'classic' | 'modern' | 'minimal' | 'bold' | 'market' | 'boutique' | 'catalog' | 'studio';
  template: string | null;
  colors: { primary?: string; accent?: string; background?: string; text?: string };
  font: 'system' | 'poppins' | 'playfair' | 'lora' | 'montserrat' | 'nunito';
  button_style: 'rounded' | 'pill' | 'square';
  menu_style: 'list' | 'grid' | 'compact';
  show_search: boolean;
  show_veg_filter: boolean;
  hero: { style: 'banner' | 'split' | 'compact' | 'none'; title?: string; subtitle?: string; button_text?: string; image_url?: string };
  sections: { type: SectionType; visible: boolean }[];
  featured_product_ids: string[];
  gallery: string[];
  /** finer choices from fixed lists (see website_clean_design); a missing one looks as before */
  look?: Partial<Record<'header' | 'cards' | 'headings' | 'bands' | 'spacing' | 'hero_align' | 'hero_tone' | 'photos' | 'motion' | 'tiles' | 'photo_shape' | 'photo_fit', string>>;
  /** the vendor's own section headings */
  labels?: Partial<Record<Exclude<SectionType, 'announcement' | 'hero'>, string>>;
}

export interface Storefront {
  id: string;
  slug: string;
  status: 'live' | 'paused' | 'draft';
  /** true when this is the hotel's secret preview of its draft */
  preview: boolean;
  /** 'hotel' sells food (menu, veg marks); 'shop' sells products (MRP, pack size, brand) */
  kind?: 'hotel' | 'shop';
  /** the shop's Sndmart category, e.g. "Kirana & Grocery" (null for a hotel) */
  category?: string | null;
  /** its key, e.g. "kirana": decides the words and icons (categories.ts) */
  category_key?: string | null;
  /** promises the shop picked for its customers, e.g. "GST bill" */
  highlights?: { key: string; text: string }[];
  /** who brings the orders: 'vendor' (the hotel or shop itself) or 'sndmart' (a Sndmart rider) */
  delivery_by?: 'vendor' | 'sndmart';
  design: WebsiteDesign;
  url: string;
  /** its Sndmart address (slug.sndmart.in), also when url is the vendor's own domain */
  home_url?: string;
  tagline: string | null;
  theme: { primary_color?: string } | null;
  badge_enabled: boolean;
  accepting_orders: boolean;
  closed_reason: string | null;
  delivery: { mode: 'free' | 'fixed' | 'free_above'; fee: number; free_above: number | null };
  vendor: StorefrontVendor;
  /** home delivery and/or collecting at the shop */
  fulfilment?: { delivery: boolean; pickup: boolean; pickup_note: string | null; /** cakes, flowers, printing: the customer can book a day and time */ schedule?: boolean | null };
  /** the vendor's coupons that are open now */
  offers?: WebsiteOffer[];
  about: string | null;
  announcement: string | null;
  seo_title: string | null;
  seo_description: string | null;
  contact: { phone: string | null; whatsapp: string | null; instagram: string | null; facebook: string | null };
  rules: { min_order: number; radius_km: number | null; cash: boolean; upi: boolean; open_time: string | null; close_time: string | null };
}

export interface MenuVariant { id: string; label: string; price: number }
/** Fields without a value are left out by the server. */
export interface MenuItem {
  id: string;
  name: string;
  description?: string | null;
  image_url?: string | null;
  is_veg?: boolean | null;
  food_type?: string | null;
  price?: number | null;
  variants: MenuVariant[];
  /** shop items: the MRP, only when it is above the website price */
  mrp?: number | null;
  /** pack size such as "1 kg" or "500 g" */
  unit?: string | null;
  brand?: string | null;
  /** the least the shop sells at once (for example 6 eggs) */
  min_qty?: number;
  /** shops: no stock left */
  sold_out?: boolean;
  /** the most one order can take (shops: what is in stock) */
  max_qty?: number | null;
  /** cakes, gifts, printing: the customer can write a message (name on the cake) and / or send a photo */
  custom?: { note_label: string; required: boolean; extra_charge: number; note?: boolean; photo?: boolean } | null;
  /** made to order: how many hours before the shop must know */
  lead_hours?: number;
  /** the shop names the price itself: ask on WhatsApp or by phone, not orderable here */
  ask_price?: boolean;
  /** the shop marked it as featured */
  offer?: boolean;
  /** more photos of the item */
  photos?: string[] | null;
  /** details such as size, material, warranty */
  specs?: { k: string; v: string }[] | null;
}
export interface MenuCategory {
  category_id?: string | null;
  category: string;
  items: MenuItem[];
  /** big menus: how many items the category has, also those that are not loaded yet, and a photo of one of them */
  count?: number;
  photo?: string;
}

export interface QuoteLine { product_id: string; variant_id: string | null; product_name: string; variant_label: string; quantity: number; unit_price: number }
export interface Quote {
  lines: QuoteLine[];
  subtotal: number;
  delivery_fee: number;
  discount?: number;
  /** the coupon that was typed: problem = why it does not work */
  coupon?: { code: string; discount: number; problem: string | null } | null;
  /** flash sale and buy-X-get-Y, already inside discount */
  offer_discount?: number;
  offers?: { product_id: string; kind: 'flash' | 'bundle' | 'bulk'; title: string; amount: number }[];
  /** the customer's points on this website (null fields when the shop has no points) */
  points?: { enabled: boolean; balance: number; used: number; value: number; point_value: number; min: number; max_percent: number; will_earn: number } | null;
  /** a friend's referral code that was typed */
  referral?: { code: string; discount: number; problem: string | null } | null;
  total: number;
  distance_km: number;
  /** the longest notice an item in the cart needs, in hours */
  lead_hours?: number;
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
  /** 'vendor' when the hotel or shop delivers this order itself */
  delivery_by?: 'sndmart' | 'vendor' | null;
  fulfilment?: Fulfilment;
  /** "Table 5": ordered at a table of the hotel */
  table_name?: string | null;
  /** 'waiting' = the staff look at the table before this order is cooked; 'fake' = they found nobody there */
  table_check?: string | null;
  table_served_at?: string | null;
  discount_amount?: number | null;
  /** the day and time the customer booked */
  scheduled_for?: string | null;
  delivered_at?: string | null;
}

export interface CartLineInput { product_id: string; variant_id: string | null; quantity: number; custom_note?: string | null; custom_photo_path?: string | null }

/** The hotel's draft, from its secret preview link (also before the website is live). */
export async function getStorefrontPreview(slug: string, token: string): Promise<Storefront | null> {
  const { data, error } = await supabase.rpc('get_storefront_preview', { p_slug: slug, p_token: token });
  if (error) throw new Error(errorMessage(error, 'Could not open the preview. Please try again.'));
  return (data as Storefront | null) ?? null;
}

/** A part of the draft's menu (secret preview), read past every copy. */
export async function getPreviewMenu(storefrontId: string, from: number, size: number, previewToken: string): Promise<MenuPart> {
  const { data, error } = await supabase.rpc('storefront_menu', { p_storefront_id: storefrontId, p_from: from, p_size: size, p_preview_token: previewToken }, { get: true });
  if (error) throw new Error(errorMessage(error, 'Could not load the menu.'));
  return data as MenuPart;
}

/** Only these products with today's prices (a cart that comes back, a product page, the wishlist), and up to 12 others of the same category. */
export async function getMenuItems(storefrontId: string, ids: string[], more = 0, previewToken?: string | null): Promise<MenuCategory[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase.rpc('storefront_menu_items', { p_storefront_id: storefrontId, p_ids: [...new Set(ids)].slice(0, 100), p_more: more, ...(previewToken ? { p_preview_token: previewToken } : {}) }, { get: true });
  if (error) throw new Error(errorMessage(error, 'Could not load the menu.'));
  return (data as MenuCategory[] | null) ?? [];
}

/** Only what differs from a plain home delivery is sent. */
const extras = (fulfilment?: Fulfilment, coupon?: string | null, money?: Money) => ({
  ...(fulfilment === 'pickup' ? { p_fulfilment: 'pickup' } : {}),
  ...(coupon ? { p_coupon: coupon } : {}),
  ...(money?.usePoints ? { p_use_points: true } : {}),
  ...(money?.referral ? { p_referral: money.referral } : {}),
  ...(money?.table ? { p_table: money.table } : {}),
});
/** points, a friend's code and the table's code (all left out when not used, so an older server still answers) */
export interface Money { usePoints?: boolean; referral?: string | null; table?: string | null }

export async function getWebsiteQuote(storefrontId: string, addressId: string | null, items: CartLineInput[], fulfilment?: Fulfilment, coupon?: string | null, money?: Money): Promise<Quote> {
  const { data, error } = await supabase.rpc('get_website_quote', { p_storefront_id: storefrontId, p_address_id: addressId, p_items: items, ...extras(fulfilment, coupon, money) });
  if (error) throw new Error(errorMessage(error, 'Could not work out the total.'));
  return data as Quote;
}

/** Places the order; prices, delivery fee and total are worked out on the server. */
export async function placeWebsiteOrder(p: {
  storefrontId: string;
  /** null when the customer collects the order */
  addressId: string | null;
  paymentMethod: 'cash' | 'upi';
  items: CartLineInput[];
  notes?: string | null;
  fulfilment?: Fulfilment;
  coupon?: string | null;
  /** ISO time; null = as soon as possible */
  scheduledFor?: string | null;
  usePoints?: boolean;
  referral?: string | null;
  /** the code of the table the customer sits at */
  table?: string | null;
}): Promise<WebsiteOrder> {
  const { data, error } = await supabase.rpc('checkout_website_order', {
    p_storefront_id: p.storefrontId,
    p_address_id: p.addressId,
    p_payment_method: p.paymentMethod,
    p_items: p.items,
    p_notes: p.notes?.trim() || null,
    ...extras(p.fulfilment, p.coupon, { usePoints: p.usePoints, referral: p.referral, table: p.table }),
    ...(p.scheduledFor ? { p_scheduled_for: p.scheduledFor } : {}),
  });
  if (error) throw new Error(errorMessage(error, 'Could not place the order.'));
  const row = (Array.isArray(data) ? data[0] : data) as WebsiteOrder | null;
  if (!row?.id) throw new Error('Order status unknown. Please check your order before trying again.');
  return row;
}

const ORDER_COLS = 'id,customer_id,order_number,status,payment_method,payment_status,total_amount,subtotal,delivery_fee,advance_state,advance_total,created_at,delivery_by,fulfilment,table_name,discount_amount,scheduled_for,delivered_at';
/** false once the server said that it does not know the guest check at the tables */
let knowsCheck = true;
/** The orders with their guest check; a server without it is asked again without these columns. */
async function withCheck<T extends { error: { code?: string; message?: string } | null }>(run: (cols: string) => PromiseLike<T>): Promise<T> {
  const r = await run(knowsCheck ? `${ORDER_COLS},table_check,table_served_at` : ORDER_COLS);
  if (!knowsCheck || !r.error || !/table_check|table_served_at/.test(r.error.message ?? '')) return r;
  knowsCheck = false;
  return run(ORDER_COLS);
}

export async function getWebsiteOrder(orderId: string): Promise<(WebsiteOrder & { order_items: QuoteLine[] }) | null> {
  const { data, error } = await withCheck((cols) =>
    supabase.from('orders').select(`${cols},order_items(product_id,variant_id,product_name,variant_label,quantity,unit_price)`).eq('id', orderId).maybeSingle(),
  );
  if (error) throw new Error(errorMessage(error, 'Could not load the order.'));
  return (data as unknown as (WebsiteOrder & { order_items: QuoteLine[] }) | null) ?? null;
}

/** This customer's orders from this website, newest first. */
export async function getMyWebsiteOrders(storefrontId: string, customerId: string): Promise<WebsiteOrder[]> {
  // Filter by customer as well: a signed-in hotel owner or admin can read other people's orders, which are not "mine".
  const { data, error } = await withCheck((cols) =>
    supabase.from('orders').select(cols).eq('storefront_id', storefrontId).eq('customer_id', customerId).order('created_at', { ascending: false }).limit(20),
  );
  if (error) throw new Error(errorMessage(error, 'Could not load your orders.'));
  return (data as unknown as WebsiteOrder[] | null) ?? [];
}
