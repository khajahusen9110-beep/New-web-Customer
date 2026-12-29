import { create } from 'zustand';
import type { MenuCategory } from './api';

// The website in Kannada: product, size and group names the vendor gave (name_kn). Words of the website itself stay as they are.

export type Lang = 'en' | 'kn';
export interface Translations { products: Record<string, string>; variants: Record<string, string>; categories: Record<string, string> }

const KEY = 'sf-lang';

/** The language the customer picked before, on this phone. */
export function savedLang(): Lang {
  try { return localStorage.getItem(KEY) === 'kn' ? 'kn' : 'en'; } catch { return 'en'; }
}

/** True when the vendor gave at least one Kannada name. */
export function hasKannada(t: Translations | null | undefined): boolean {
  return !!t && (Object.keys(t.products ?? {}).length > 0 || Object.keys(t.categories ?? {}).length > 0);
}

/** The menu with Kannada names where the vendor gave one; other names stay. Nothing else changes. */
export function translateMenu(menu: MenuCategory[], t: Translations | null | undefined, lang: Lang): MenuCategory[] {
  if (lang !== 'kn' || !t) return menu;
  return menu.map((c) => ({
    ...c,
    category: (c.category_id && t.categories?.[c.category_id]) || c.category,
    items: c.items.map((i) => ({
      ...i,
      name: t.products?.[i.id] || i.name,
      variants: i.variants.map((v) => ({ ...v, label: t.variants?.[v.id] || v.label })),
    })),
  }));
}

interface LangState {
  lang: Lang;
  /** the shop gave Kannada names: the switch is shown */
  has: boolean;
  tr: Translations | null;
  setLang: (l: Lang) => void;
  put: (has: boolean, tr: Translations | null) => void;
}
export const useLang = create<LangState>()((set) => ({
  lang: savedLang(),
  has: false,
  tr: null,
  setLang: (lang) => { try { localStorage.setItem(KEY, lang); } catch { /* private mode */ } set({ lang }); },
  put: (has, tr) => set({ has, tr }),
}));
