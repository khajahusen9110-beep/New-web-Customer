// Small pure rules of the Stores pages (opening-time text, delivery time, shop filters, free-delivery progress,
// recent searches, the "if an item is not available" note). No imports at run time, so `npm test` can check them.
// Same rules as the Android app's StoresRules.kt.
import type { StoreCardInfo, StoreDeliveryCfg, StoreListItem, StoreSlotDay, StoreSlot } from './stores';

const IST_MS = 5.5 * 3600_000;
const pad2 = (n: number) => String(n).padStart(2, '0');
const hm = (mins: number) => {
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  return `${h % 12 === 0 ? 12 : h % 12}${m ? ':' + pad2(m) : ''} ${h < 12 ? 'AM' : 'PM'}`;
};

/** Day + time windows the customer can pick (India time). The server checks the same rules again. */
export function buildStoreSlots(cfg: StoreDeliveryCfg, now: number = Date.now(), minLeadMinutes = 0): StoreSlotDay[] {
  const lead = Math.max(cfg.lead_minutes, minLeadMinutes);
  const maxDays = Math.max(cfg.max_days, Math.ceil(minLeadMinutes / 1440) + 1);
  const out: StoreSlotDay[] = [];
  const ist = new Date(now + IST_MS);
  for (let d = 0; d <= maxDays; d++) {
    const day = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + d));
    const slots: StoreSlot[] = [];
    for (let m = cfg.slot_first_hour * 60; m + cfg.slot_minutes <= cfg.slot_last_hour * 60; m += cfg.slot_minutes) {
      const startMs = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 0, m) - IST_MS;
      if (startMs < now + lead * 60_000) continue;
      slots.push({ startIso: new Date(startMs).toISOString(), label: `${hm(m)} - ${hm(m + cfg.slot_minutes)}` });
    }
    if (!slots.length) continue;
    const label = d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : day.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
    out.push({ key: `${day.getUTCFullYear()}-${pad2(day.getUTCMonth() + 1)}-${pad2(day.getUTCDate())}`, label, slots });
  }
  return out;
}

/** Open / closed state from the server: "open", "closed" (with the next opening time when known) or "city_closed". */
export interface StoreOpenInfo { open_state?: string | null; opens_at?: string | null; opens_usual?: boolean }

const istDay = (ms: number) => Math.floor((ms + IST_MS) / 86_400_000);
const clock = (ms: number) => { const d = new Date(ms + IST_MS); return hm(d.getUTCHours() * 60 + d.getUTCMinutes()); };

/** "Opens at 7 AM", "Opens tomorrow at 7 AM", "Opens Mon at 7 AM", "Usually opens at 7 AM"; null when the time is not known. */
export function opensLabel(info: StoreOpenInfo | null | undefined, now: number = Date.now()): string | null {
  if (!info) return null;
  if (info.open_state === 'city_closed') return 'Shops are closed in your city right now';
  if (info.open_state !== 'closed' || !info.opens_at) return null;
  const at = Date.parse(info.opens_at);
  if (Number.isNaN(at)) return null;
  const days = istDay(at) - istDay(now);
  const day = days === 0 ? `at ${clock(at)}` : days === 1 ? `tomorrow at ${clock(at)}`
    : `${new Date(at + IST_MS).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })} at ${clock(at)}`;
  return `${info.opens_usual ? 'Usually opens' : 'Opens'} ${day}`;
}

/** A closed shop still takes orders for later when the city has Scheduled delivery on and the city is not closed. */
export function canOrderWhileClosed(cfg: StoreDeliveryCfg | null | undefined, info: StoreOpenInfo | null | undefined, now: number = Date.now()): boolean {
  return !!cfg && cfg.scheduled_enabled && info?.open_state !== 'city_closed' && buildStoreSlots(cfg, now).length > 0;
}

/** The first delivery window a closed shop can take now ("Tomorrow, 8 AM - 10 AM"), or null. */
export function scheduledHint(cfg: StoreDeliveryCfg | null | undefined, info: StoreOpenInfo | null | undefined, now: number = Date.now()): string | null {
  if (!cfg || !canOrderWhileClosed(cfg, info, now)) return null;
  const opens = info?.opens_at ? Date.parse(info.opens_at) : NaN;
  for (const d of buildStoreSlots(cfg, now)) for (const s of d.slots) {
    if (Number.isNaN(opens) || Date.parse(s.startIso) >= opens) return `${d.label}, ${s.label}`;
  }
  return null;
}

/** Rough delivery time: packing minutes + about 4 min per km + 6 min to pick up, as a 10-minute window ("25-35 min"). */
export function storeEtaLabel(prepMinutes: number | null | undefined, km: number | null | undefined): string | null {
  if (km == null || Number.isNaN(km) || km < 0) return null;
  const total = Math.min(120, Math.max(0, prepMinutes ?? 10)) + 6 + km * 4;
  const low = Math.min(120, Math.max(10, Math.round(total / 5) * 5));
  return `${low}-${low + 10} min`;
}

export type ShopFilter = 'open' | 'free' | 'rated4' | 'nearest' | 'mine';
export const SHOP_FILTERS: { key: ShopFilter; label: string }[] = [
  { key: 'open', label: 'Open now' }, { key: 'free', label: 'Free delivery' }, { key: 'rated4', label: '4★ & above' },
  { key: 'nearest', label: 'Nearest' }, { key: 'mine', label: 'My shops' },
];
const MIN_REVIEWS = 3;

/** Applies the chosen filters (all must match); "nearest" only changes the order. */
export function applyShopFilters(list: StoreListItem[], info: Record<string, StoreCardInfo>, filters: ShopFilter[], favourites: string[]): StoreListItem[] {
  let out = list.filter((s) => {
    const i = info[s.store_id];
    return (!filters.includes('open') || s.is_open)
      && (!filters.includes('free') || i?.free_delivery === true)
      && (!filters.includes('rated4') || (i?.avg_rating != null && i.review_count >= MIN_REVIEWS && i.avg_rating >= 4))
      && (!filters.includes('mine') || favourites.includes(s.store_id));
  });
  if (filters.includes('nearest')) out = out.slice().sort((a, b) => (a.distance_km ?? 999) - (b.distance_km ?? 999) || a.name.localeCompare(b.name));
  return out;
}

/** How much more to add for free delivery (null when there is no threshold or it is already reached). */
export function freeDeliveryLeft(cartTotal: number, threshold: number | null | undefined): number | null {
  return threshold == null || threshold <= 0 || cartTotal >= threshold ? null : threshold - cartTotal;
}

/** Recent searches: newest first, no repeats (case ignored), at most `max`. */
export function addRecentSearch(list: string[], term: string, max = 8): string[] {
  const t = term.trim();
  if (t.length < 2) return list;
  return [t, ...list.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, max);
}

/** Shops whose name (or category) matches the typed text. */
export function matchShops(list: StoreListItem[], query: string): StoreListItem[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  return list.filter((s) => s.name.toLowerCase().includes(q) || (s.category_name ?? '').toLowerCase().includes(q)).slice(0, 5);
}

/** In-shop search: product name, Kannada name or brand. */
export function productMatches(p: { name: string; name_kn?: string | null; brand?: string | null }, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return p.name.toLowerCase().includes(q) || (p.name_kn ?? '').toLowerCase().includes(q) || (p.brand ?? '').toLowerCase().includes(q);
}

export type MissingItemChoice = 'call' | 'similar' | 'remove';
export const MISSING_ITEM_CHOICES: { key: MissingItemChoice; label: string; note: string }[] = [
  { key: 'call', label: 'Call me', note: 'If an item is not available: please call me' },
  { key: 'similar', label: 'Give similar', note: 'If an item is not available: give a similar item at the same or lower price' },
  { key: 'remove', label: 'Remove it', note: 'If an item is not available: remove it from the order' },
];

/** The choice goes at the top of the order note the shop sees. */
export function noteWithMissingChoice(note: string | null | undefined, choice: MissingItemChoice | null): string | null {
  const n = (note ?? '').trim();
  const c = MISSING_ITEM_CHOICES.find((x) => x.key === choice);
  if (!c) return n || null;
  return n ? `${c.note}\n${n}` : c.note;
}

export const discountPercent = (price: number, mrp: number | null | undefined) => (mrp != null && mrp > price ? Math.round(((mrp - price) * 100) / mrp) : 0);
