// The public reads of a website: what is shown to every visitor alike. They are GET requests, first to this website's own address
// (/api/..., answered near the visitor and kept there for a moment, see worker/index.ts), and straight to the database when that is not there.
// Plain fetch: the first read starts in the page's head, long before the app's code has arrived.
import type { Storefront } from './api';
import type { BranchSite } from './branchSites';
import type { Translations } from './language';
import type { MenuPart } from './menuParts';
import type { StorefrontExtras } from './offers';

/** Everything the first screen shows, from one call. */
export interface OpenAnswer {
  site: Storefront;
  menu: MenuPart;
  extras: Partial<StorefrontExtras> | null;
  bulk: StorefrontExtras['bulk'] | null;
  branches: BranchSite[] | null;
  /** the shop sends offer notifications */
  offers_on: boolean;
  ai_chat: boolean;
  /** the shop gave Kannada names; tr = the names, when the whole menu is here */
  has_kn: boolean;
  tr: Translations | null;
}

const DB = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '').trim().replace(/\/+$/, '');
const KEY = ((import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '').trim();

/** false once this address answered without our data (a test server, or the day's free requests are used up) */
let near = true;

async function json(url: string, headers?: Record<string, string>): Promise<{ data: unknown } | null> {
  const r = await fetch(url, headers ? { headers } : undefined);
  if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return null;
  return { data: await r.json() };
}

export async function readPublic(path: string, query: Record<string, string>, fn: string, args: Record<string, string>, failed: string): Promise<unknown> {
  if (near) {
    const hit = await json(`/api/${path}?${new URLSearchParams(query)}`).catch(() => null);
    if (hit) return hit.data;
    near = false;
  }
  const hit = await json(`${DB}/rest/v1/rpc/${fn}?${new URLSearchParams(args)}`, { apikey: KEY }).catch(() => null);
  if (!hit) throw new Error(failed);
  return hit.data;
}

/** Finds the website for this host (or name) with its menu and offers; null when there is none or it is switched off. */
export const openWebsite = (key: string) =>
  readPublic('open', { host: key }, 'storefront_open', { p_host: key }, 'Could not open this website. Please check your internet and try again.') as Promise<OpenAnswer | null>;

/** One more part of the menu. */
export const readMenu = (id: string, from: number, size: number) =>
  readPublic('menu', { id, from: String(from), size: String(size) }, 'storefront_menu', { p_storefront_id: id, p_from: String(from), p_size: String(size) }, 'Could not load the menu. Please check your internet and try again.') as Promise<MenuPart>;

/** What the page's head has started already (early.ts). */
export interface EarlyOpen { key: string; open: Promise<OpenAnswer | null> }
declare global { interface Window { __sf?: EarlyOpen } }

export function takeEarly(key: string): Promise<OpenAnswer | null> {
  const e = window.__sf;
  window.__sf = undefined; // once: a second read must be fresh
  return e?.key === key ? e.open : openWebsite(key);
}
