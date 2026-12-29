// Razorpay only accepts payments on addresses that Sndmart registered with it, one by one: it takes no "*.sndmart.in", and only
// five extra addresses in total. So a shop's website never opens Razorpay itself: the payment opens on sndmart.in/pay, and the
// customer comes back to the order page of the shop. Only ids are in the link; the amount is in the Razorpay order the server made.
// The phone number (so that Razorpay does not ask for it) is after "#", which browsers never send to a server.
import { isReservedName, storefrontSlugOfHost, STOREFRONT_BASE_DOMAIN } from './detect';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
const PHONE = /^\+?\d{10,14}$/;

export interface ShopPayment { orderId: string; orderNumber: string; razorpayOrderId: string; keyId: string; phone: string | null }

/** The payment link on sndmart.in for a page on <shop>.sndmart.in; null on every other address (there Razorpay opens in the page). */
export function shopPayUrl(hostname: string, p: ShopPayment): string | null {
  const slug = storefrontSlugOfHost(hostname);
  if (!slug) return null;
  const q = new URLSearchParams({ o: p.razorpayOrderId, k: p.keyId, n: p.orderNumber, s: slug, i: p.orderId });
  const phone = (p.phone ?? '').replace(/[\s-]/g, '');
  return `https://${STOREFRONT_BASE_DOMAIN}/pay?${q}${PHONE.test(phone) ? `#c=${encodeURIComponent(phone)}` : ''}`;
}

/** Where sndmart.in/pay sends the customer back: only ever an order page of a shop's Sndmart address. */
export function shopReturnUrl(params: URLSearchParams): string | null {
  const slug = params.get('s') ?? '', order = params.get('i') ?? '';
  if (!SLUG.test(slug) || isReservedName(slug) || !UUID.test(order)) return null;
  return `https://${slug}.${STOREFRONT_BASE_DOMAIN}/order/${order.toLowerCase()}?${PAID_PARAM}=1`;
}

/** The phone number in the payment link, or null. */
export function phoneFromHash(hash: string): string | null {
  const v = new URLSearchParams(hash.replace(/^#/, '')).get('c') ?? '';
  return PHONE.test(v) ? v : null;
}

/** On the order page: the customer just came back from the payment. */
export const PAID_PARAM = 'paid';
