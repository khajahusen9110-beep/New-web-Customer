import { create } from 'zustand';
import type { MenuItem } from './api';

// Compare up to 3 products side by side (shops): price, MRP, pack size, rating and details. Kept only on this phone, per website.

export const MAX_COMPARE = 3;

/** Adds or removes a product; the oldest one goes when a fourth is added. */
export function toggleCompare(ids: string[], id: string): string[] {
  if (ids.includes(id)) return ids.filter((x) => x !== id);
  return [...ids, id].slice(-MAX_COMPARE);
}

export interface CompareRow { label: string; values: string[] }

/** The rows of the compare table: only rows where at least one product has a value. */
export function compareRows(items: MenuItem[], rupees: (n: number) => string, rating: (id: string) => string | null): CompareRow[] {
  const rows: CompareRow[] = [
    { label: 'Price', values: items.map((i) => (i.ask_price ? 'Ask' : i.price != null ? rupees(i.price) : '')) },
    { label: 'MRP', values: items.map((i) => (i.mrp != null ? rupees(i.mrp) : '')) },
    { label: 'Pack', values: items.map((i) => i.unit ?? '') },
    { label: 'Price per 100 g / ml', values: items.map((i) => perHundred(i, rupees)) },
    { label: 'Rating', values: items.map((i) => rating(i.id) ?? '') },
    { label: 'In stock', values: items.map((i) => (i.sold_out ? 'No' : 'Yes')) },
  ];
  const keys = [...new Set(items.flatMap((i) => (i.specs ?? []).map((s) => s.k)))];
  for (const k of keys) rows.push({ label: k, values: items.map((i) => i.specs?.find((s) => s.k === k)?.v ?? '') });
  return rows.filter((r) => r.values.some((v) => v !== ''));
}

/** "Rs 12.00" for 1 kg at Rs 120, from the pack size; empty when the pack size is not in g, kg, ml or l. */
export function perHundred(i: MenuItem, rupees: (n: number) => string): string {
  const m = (i.unit ?? '').toLowerCase().replace(/\s+/g, '').match(/^(\d+(?:\.\d+)?)(g|gm|gms|kg|ml|l|ltr|litre)$/);
  if (!m || i.price == null || i.ask_price) return '';
  const n = Number(m[1]) * (['kg', 'l', 'ltr', 'litre'].includes(m[2]) ? 1000 : 1);
  return n > 0 ? rupees(Math.round((i.price / n) * 100 * 100) / 100) : '';
}

const KEY = (sf: string) => `sf-compare-${sf}`;
interface CompareState { sf: string | null; ids: string[]; load: (sf: string) => void; toggle: (id: string) => void; clear: () => void }
export const useCompare = create<CompareState>()((set, get) => ({
  sf: null,
  ids: [],
  load: (sf) => {
    if (get().sf === sf) return;
    let ids: string[] = [];
    try { ids = JSON.parse(localStorage.getItem(KEY(sf)) ?? '[]'); } catch { ids = []; }
    set({ sf, ids: Array.isArray(ids) ? ids.filter((x) => typeof x === 'string').slice(-MAX_COMPARE) : [] });
  },
  toggle: (id) => {
    const { sf, ids } = get();
    const next = toggleCompare(ids, id);
    if (sf) try { localStorage.setItem(KEY(sf), JSON.stringify(next)); } catch { /* private mode */ }
    set({ ids: next });
  },
  clear: () => { const { sf } = get(); if (sf) try { localStorage.removeItem(KEY(sf)); } catch { /* */ } set({ ids: [] }); },
}));
