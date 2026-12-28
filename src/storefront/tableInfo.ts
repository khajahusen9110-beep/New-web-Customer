// Ordering at a table: the QR on the table opens the website with ?table=<code>. Pure helpers, `npm test` checks them.
import type { WebsiteOrder } from './api';

/** The table this phone scanned. */
export interface TableVisit { storefrontId: string; code: string; at: number }
/** What the server says about it. */
export type CallKind = 'waiter' | 'bill' | 'water' | 'clean';
export interface TableInfo {
  name: string; on: boolean; problem: string | null; upi: boolean;
  /** an order can be paid later: at the counter (desk) or in cash to the waiter */
  counter: boolean; desk?: boolean; waiter?: boolean;
  calls: CallKind[];
  // ---- from here on: only a server that checks the guests sends these
  /** called some minutes ago and nobody came */
  again?: CallKind[];
  /** the staff moved this guest: the code of the new table */
  code?: string | null;
  /** the location is asked before an order that is paid later */
  locate?: boolean;
  /** this guest is known to the staff (or typed the table code) */
  session?: boolean;
  /** an order that is paid later: goes to the kitchen, waits for a look by the staff, or is not possible */
  gate?: 'go' | 'staff' | 'refuse';
  why?: string | null;
  gate_text?: string | null;
  pin_problem?: string | null;
}
/** Where the phone is, as the browser says. */
export type Spot = { lat: number; lng: number; accuracy: number } | { state: 'denied' | 'unknown' };
/** What the server needs to judge an order that is paid later (it keeps the distance, never the position). */
export type Seen = Partial<{ lat: number; lng: number; accuracy: number; state: 'denied' | 'unknown'; device: string; phone: boolean; tz: string; bot: boolean; pay: 'waiter' | 'counter' }>;

/** The line under "pay later": what happens with the order. */
export function gateLine(t: TableInfo): { text: string; good: boolean } | null {
  if (t.gate === 'refuse') return { text: t.gate_text ?? 'Please ask the staff for the table code.', good: false };
  if (t.gate === 'go') return { text: 'Your order goes straight to the kitchen.', good: true };
  if (t.gate !== 'staff') return null;
  return { text: `${t.why === 'first' && t.locate ? 'You are in the hotel. ' : ''}The staff look at your table once, then your order is cooked. With the table code it goes to the kitchen at once.`, good: true };
}

const CODE = /^[0-9a-f]{12}$/;
/** A meal, with time to spare. After that the phone is no longer "at the table" (the next order from home must not go to it). */
export const VISIT_MS = 4 * 3_600_000;

/** The code in the link, "bad" when it is not a table code, null when the link has none. */
export function tableCodeFrom(search: string): string | 'bad' | null {
  const raw = new URLSearchParams(search).get('table');
  if (raw === null) return null;
  const code = raw.trim().toLowerCase();
  return CODE.test(code) ? code : 'bad';
}

/** The saved visit when it is of this website and not old. */
export function readVisit(raw: string | null, storefrontId: string, now: number): TableVisit | null {
  try {
    const v = JSON.parse(raw ?? 'null') as TableVisit | null;
    return v && v.storefrontId === storefrontId && CODE.test(v.code) && v.at <= now && now - v.at < VISIT_MS ? v : null;
  } catch {
    return null;
  }
}

const CLOSED = ['cancelled', 'rejected', 'delivered'];
/** This customer's running bill at a table: what is still to pay at the counter, and what is paid by UPI already. */
export function tableBill(orders: WebsiteOrder[], table: string, now: number): { count: number; due: number; paid: number } {
  const open = orders.filter((o) => o.table_name === table && !CLOSED.includes(o.status) && now - Date.parse(o.created_at) < 12 * 3_600_000);
  const cash = open.filter((o) => o.payment_method === 'cash');
  const paid = open.filter((o) => o.payment_method !== 'cash' && o.payment_status === 'paid');
  const sum = (l: WebsiteOrder[]) => Math.round(l.reduce((s, o) => s + Number(o.total_amount) * 100, 0)) / 100;
  return { count: cash.length + paid.length, due: sum(cash), paid: sum(paid) };
}

/** The tables whose QR cards are printed: they travel after "#" in the poster link that the vendor app opens. */
export function tablesFromHash(hash: string): { name: string; code: string }[] {
  if (!hash.startsWith('#tables=') || hash.length > 20_000) return [];
  try {
    const list = JSON.parse(decodeURIComponent(hash.slice(8))) as unknown;
    return (Array.isArray(list) ? list : [])
      .filter((x): x is [string, string] => Array.isArray(x) && typeof x[0] === 'string' && x[0].trim().length > 0 && typeof x[1] === 'string' && CODE.test(x[1]))
      .slice(0, 100)
      .map(([name, code]) => ({ name: name.trim().slice(0, 20), code }));
  } catch {
    return [];
  }
}

export const tableLink = (homeUrl: string, code: string) => `${homeUrl.replace(/\/$/, '')}/?table=${code}&s=qr`;
