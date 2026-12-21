import { supabase } from './supabase';

// Online Deals: offers from Ajio, Myntra, Amazon and other online stores. Sndmart earns a commission on each sale
// made through these links; the customer pays the store's own price. The server (aff_* functions) sends only deals
// that a City Admin approved and that are still valid; the store link itself is built at the moment of the tap.

export * from './dealsCore';
import { type DealCard, type DealDetail, type DealsHome, type DealSort, DEFAULT_DISCLOSURE, cards, parseHome, toCard } from './dealsCore';

export async function getDealsHome(perShelf = 10): Promise<DealsHome> {
  const { data, error } = await supabase.rpc('aff_public_home', { p_per_shelf: perShelf });
  if (error) throw new Error('Could not load deals. Please try again.');
  return parseHome(data);
}

let enabledCache: { at: number; on: boolean } | null = null;
/** Is the Deals section switched on? Checked at most every 10 minutes. */
export async function isDealsEnabled(): Promise<boolean> {
  if (enabledCache && Date.now() - enabledCache.at < 10 * 60_000) return enabledCache.on;
  const on = await getDealsHome(1).then((h) => h.enabled).catch(() => false);
  enabledCache = { at: Date.now(), on };
  return on;
}

export interface DealsQuery { category?: string | null; store?: string | null; q?: string | null; sort?: DealSort; couponsOnly?: boolean; minDiscount?: number; limit?: number; offset?: number }

export async function getDeals(f: DealsQuery): Promise<{ total: number; deals: DealCard[] }> {
  const { data, error } = await supabase.rpc('aff_public_deals', {
    p_category: f.category ?? null, p_store: f.store ?? null, p_q: f.q?.trim() || null, p_sort: f.sort ?? 'top',
    p_coupons_only: !!f.couponsOnly, p_min_discount: f.minDiscount ?? 0, p_limit: f.limit ?? 30, p_offset: f.offset ?? 0,
  });
  if (error) throw new Error('Could not load deals. Please try again.');
  const o = (data ?? {}) as Record<string, unknown>;
  return { total: Number(o.total ?? 0), deals: cards(o.deals) };
}

export async function getDeal(id: string): Promise<DealDetail | null> {
  const { data, error } = await supabase.rpc('aff_public_deal', { p_id: id });
  if (error) throw new Error('Could not load this deal.');
  if (!data) return null;
  const o = data as Record<string, unknown>;
  return { ...toCard(o), description: (o.description as string) ?? null, terms: (o.terms as string) ?? null,
    disclosure: (o.disclosure as string) || DEFAULT_DISCLOSURE, similar: cards(o.similar) };
}

function deviceId(): string {
  try {
    let id = localStorage.getItem('sndmart_deals_device');
    if (!id) { id = crypto.randomUUID(); localStorage.setItem('sndmart_deals_device', id); }
    return id;
  } catch { return ''; }
}

/** The tap on "Get deal": the server saves the click and returns the store link that carries our click id. */
export async function clickDeal(id: string): Promise<string> {
  const { data, error } = await supabase.rpc('aff_click', { p_deal_id: id, p_platform: 'web', p_device_id: deviceId() || null });
  if (error) throw new Error(/DEAL_NOT_AVAILABLE/.test(error.message) ? 'This deal has ended.' : 'Could not open the store. Try again.');
  const url = (data as { url?: string })?.url ?? '';
  if (!/^https:\/\//.test(url)) throw new Error('Could not open the store. Try again.');
  return url;
}

