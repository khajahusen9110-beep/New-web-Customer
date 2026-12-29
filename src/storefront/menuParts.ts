// A menu that arrives in parts: the first part names every category (with how many items and a photo), the items follow in the same order.
// Small menus (up to 150 items) always come whole. No network here.
import type { MenuCategory, MenuItem } from './api';

/** What the server sends (empty fields are left out). */
export interface MenuPart {
  total: number;
  from: number;
  /** where the next part starts; missing = this was the last one */
  next?: number;
  categories: MenuCategory[];
  /** first part of a big menu: the vendor's own picks and the best offers, wherever they are in the menu */
  picks?: MenuItem[];
  has_offer?: boolean;
  brands?: string[];
}

export interface MenuData {
  total: number;
  /** null = everything is here */
  next: number | null;
  categories: MenuCategory[];
  picks: MenuItem[];
  hasOffer: boolean | null;
  brands: string[] | null;
}

export const firstPart = (p: MenuPart): MenuData => ({
  total: p.total, next: p.next ?? null, categories: p.categories, picks: p.picks ?? [], hasOffer: p.has_offer ?? null, brands: p.brands ?? null,
});

const same = (a: MenuCategory, b: MenuCategory) => (a.category_id ?? null) === (b.category_id ?? null);

/** The menu with one more part, or null when the shop changed its menu in between (then it is read again from the start). */
export function addPart(d: MenuData, p: MenuPart): MenuData | null {
  if (p.from !== d.next || p.total !== d.total || p.categories.some((c) => !d.categories.some((k) => same(k, c)))) return null;
  const known = new Set(d.categories.flatMap((c) => c.items.map((i) => i.id)));
  return {
    ...d,
    next: p.next ?? null,
    categories: d.categories.map((c) => {
      const more = p.categories.find((k) => same(k, c))?.items.filter((i) => !known.has(i.id));
      return more?.length ? { ...c, items: [...c.items, ...more] } : c;
    }),
  };
}

/** How many items a category has, also those that are not here yet. */
export const countOf = (c: MenuCategory) => Math.max(c.count ?? 0, c.items.length);

export const loadedCount = (d: MenuData) => d.categories.reduce((n, c) => n + c.items.length, 0);

/** Every item that is here, once. */
export function knownItems(d: MenuData | null): MenuItem[] {
  if (!d) return [];
  const all = d.categories.flatMap((c) => c.items);
  if (d.picks.length === 0) return all;
  const have = new Set(all.map((i) => i.id));
  return [...all, ...d.picks.filter((i) => !have.has(i.id))];
}

/** The size of the part to ask for, so that the item at this place of the menu is here afterwards: the next few, or all the rest for a jump far down. */
export const STEP = 120;
export const ALL = 5000;
export const partSize = (next: number, upTo: number) => (upTo <= next + STEP ? STEP : ALL);
