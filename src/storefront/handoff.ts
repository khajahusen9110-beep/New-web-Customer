// A vendor's own domain (www.biryanihouse.in) shows the website; sign-in, checkout and orders open on the same website's
// Sndmart address (biryani-house.sndmart.in). OTP bot protection, Google Maps and Razorpay only work on addresses that
// Sndmart registered with them, and a new domain per vendor cannot be registered there.
// The cart travels in the part of the link after "#", which browsers never send to a server. Only ids, numbers and the
// customer's own note are in it; names and prices are read again from the menu.
import type { MenuCategory } from './api';
import { customParts, lineKey, type SfCartLine } from './cart';

export type HandoffLine = [productId: string, variantId: string | null, quantity: number, note?: string];
export interface Handoff { l: HandoffLine[]; c?: string }

const ID = /^[0-9a-f-]{36}$/i;
const PREFIX = '#cart=';

/** Pages that must open on the Sndmart address. */
export const needsHomeAddress = (pathname: string) => /^\/(checkout|orders|order\/|account|bill\/)/.test(pathname);

export function handoffUrl(homeUrl: string, path: string, lines: SfCartLine[], coupon: string): string {
  const base = homeUrl.replace(/\/$/, '') + path;
  if (lines.length === 0) return base;
  const data: Handoff = { l: lines.map((l) => [l.productId, l.variantId, l.quantity, ...(l.note?.trim() ? [l.note.trim()] : [])] as HandoffLine), ...(coupon ? { c: coupon } : {}) };
  return base + PREFIX + encodeURIComponent(JSON.stringify(data));
}

/** What is in the link, or null. Anything that does not look like a cart is dropped. */
export function readHandoff(hash: string): Handoff | null {
  if (!hash.startsWith(PREFIX) || hash.length > 60_000) return null;
  try {
    const d = JSON.parse(decodeURIComponent(hash.slice(PREFIX.length))) as Handoff;
    const l = (Array.isArray(d?.l) ? d.l : []).filter(
      (x) => Array.isArray(x) && typeof x[0] === 'string' && ID.test(x[0]) && (x[1] === null || (typeof x[1] === 'string' && ID.test(x[1]))) && Number.isInteger(x[2]) && x[2] > 0 && x[2] <= 50,
    );
    return { l: l.slice(0, 100).map((x) => [x[0], x[1], x[2], typeof x[3] === 'string' ? x[3].slice(0, 300) : undefined]), c: typeof d.c === 'string' ? d.c.slice(0, 15) : undefined };
  } catch {
    return null;
  }
}

/** The cart again, with today's names and prices; items that are gone or sold out are left out. */
export function linesFromMenu(menu: MenuCategory[], h: Handoff): SfCartLine[] {
  const items = new Map(menu.flatMap((c) => c.items).map((i) => [i.id, i] as const));
  return h.l.flatMap(([productId, variantId, quantity, note]) => {
    const item = items.get(productId);
    const variant = item?.variants.find((v) => v.id === variantId) ?? null;
    const price = variant ? variant.price : item?.price;
    if (!item || price == null || item.ask_price || (variantId && !variant) || (!variant && item.sold_out)) return [];
    const maxQty = variant ? undefined : item.max_qty ?? undefined;
    return [{
      key: lineKey(productId, variant?.id ?? null), productId, variantId: variant?.id ?? null, name: item.name, label: variant?.label ?? '', price,
      quantity: Math.min(quantity, maxQty ?? 50), minQty: Math.max(1, item.min_qty ?? 1), maxQty, ...customParts(item.custom), ...(note ? { note } : {}),
    }];
  });
}
