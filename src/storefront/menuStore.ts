import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { getMenuItems, getPreviewMenu, type MenuCategory, type MenuItem } from './api';
import { translateMenu, useLang } from './language';
import { addPart, ALL, countOf, firstPart, knownItems, loadedCount, partSize, STEP, type MenuData, type MenuPart } from './menuParts';
import { readMenu } from './open';

// The menu is shared by the home page and the product pages. A big menu comes in parts, when somebody gets near them.
// Prices are checked again at the checkout.
const FRESH_MS = 60_000;
const FIRST = 60;

interface MenuState {
  key: string;
  at: number;
  data: MenuData | null;
  error: string | null;
  /** goes up some seconds after a part did not arrive: whoever needs it asks again */
  tries: number;
  /** the first part, from the call that opened the website */
  put: (storefrontId: string, token: string | null, part: MenuPart) => void;
  load: (storefrontId: string, token: string | null) => Promise<void>;
  /** loads on until the item at this place of the menu is here (Infinity = everything) */
  upTo: (storefrontId: string, token: string | null, place: number) => Promise<void>;
}
const keyOf = (id: string, token: string | null) => `${id}|${token ?? ''}`;
const read = (id: string, token: string | null, from: number, size: number) => (token ? getPreviewMenu(id, from, size, token) : readMenu(id, from, size));
let running: Promise<void> | null = null;
let loading: { key: string; done: Promise<void> } | null = null;

export const useMenuStore = create<MenuState>()((set, get) => ({
  key: '',
  at: 0,
  data: null,
  error: null,
  tries: 0,
  put: (id, token, part) => set({ key: keyOf(id, token), at: Date.now(), data: firstPart(part), error: null }),
  load: (id, token) => {
    const key = keyOf(id, token);
    // two parts of a page may ask at the same moment
    if (loading?.key === key) return loading.done;
    const old = get().key === key ? get().data : null;
    set({ key, data: old, error: null });
    const go = async () => {
      try {
        // as much as was here before, so the page keeps its length
        const have = old ? loadedCount(old) : 0;
        const part = await read(id, token, 0, have <= FIRST ? FIRST : have <= FIRST + STEP ? FIRST + STEP : ALL);
        if (get().key === key) set({ data: firstPart(part), at: Date.now() });
      } catch (e) {
        if (get().key === key && !get().data) set({ error: (e as Error).message });
      }
      if (loading?.key === key) loading = null;
    };
    loading = { key, done: go() };
    return loading.done;
  },
  upTo: async (id, token, place) => {
    const key = keyOf(id, token);
    while (running) await running;
    const d = get().data;
    if (get().key !== key || !d || d.next === null || place < d.next) return;
    running = (async () => {
      try {
        const part = await read(id, token, d.next!, partSize(d.next!, place));
        const now = get();
        if (now.key !== key || now.data !== d) return;
        const joined = addPart(d, part);
        if (joined) set({ data: joined });
        else await now.load(id, token);
      } catch {
        setTimeout(() => set({ tries: get().tries + 1 }), 4000);
      }
    })();
    await running;
    running = null;
  },
}));

export function useMenu(storefrontId: string, previewToken: string | null) {
  const key = keyOf(storefrontId, previewToken);
  const s = useMenuStore();
  const data = s.key === key ? s.data : null;
  useEffect(() => {
    const now = useMenuStore.getState();
    if (now.key !== key || !now.data || Date.now() - now.at > (loadedCount(now.data) > 150 ? 5 : 1) * FRESH_MS) void now.load(storefrontId, previewToken);
  }, [key, storefrontId, previewToken]);
  const lang = useLang((x) => x.lang);
  const tr = useLang((x) => x.tr);
  const menu = useMemo(() => (data ? translateMenu(data.categories, tr, lang) : null), [data, tr, lang]);
  const known = useMemo(() => {
    const all = knownItems(data);
    return lang === 'kn' && tr ? translateMenu([{ category: '', items: all }], tr, lang)[0].items : all;
  }, [data, tr, lang]);
  return {
    menu,
    /** every item that is here, also picks from further down */
    known,
    data,
    complete: !!data && data.next === null,
    error: s.key === key ? s.error : null,
    load: () => void s.load(storefrontId, previewToken),
    upTo: (place: number) => s.upTo(storefrontId, previewToken, place),
  };
}

/** Some products by id: from the menu when they are here, else asked for. ready = the answer is final. */
export function useMenuItems(storefrontId: string, previewToken: string | null, ids: string[]): { items: MenuItem[]; ready: boolean } {
  const { known, data, complete } = useMenu(storefrontId, previewToken);
  const lang = useLang((x) => x.lang);
  const tr = useLang((x) => x.tr);
  const [asked, setAsked] = useState<{ key: string; items: MenuItem[] } | null>(null);
  const by = useMemo(() => new Map(known.map((i) => [i.id, i] as const)), [known]);
  const missing = data && !complete ? ids.filter((id) => !by.has(id)).sort().join() : '';
  useEffect(() => {
    if (!missing) return;
    let live = true;
    getMenuItems(storefrontId, missing.split(','), 0, previewToken).then(
      (cats) => live && setAsked({ key: missing, items: cats.flatMap((c) => c.items) }),
      () => live && setAsked({ key: missing, items: [] }),
    );
    return () => {
      live = false;
    };
  }, [storefrontId, previewToken, missing]);
  return useMemo(() => {
    const more = translateMenu([{ category: '', items: asked?.items ?? [] }], tr, lang)[0].items;
    const all = new Map([...more.map((i) => [i.id, i] as const), ...by]);
    return { items: ids.map((id) => all.get(id)).filter((i): i is MenuItem => !!i), ready: !!data && (!missing || asked?.key === missing) };
  }, [ids, by, asked, missing, data, tr, lang]);
}

/** One product with others of its category. */
export function useProduct(storefrontId: string, previewToken: string | null, id: string): { item: MenuItem | null; more: MenuItem[]; ready: boolean; error: string | null; load: () => void } {
  const { menu, known, data, complete, error, load } = useMenu(storefrontId, previewToken);
  const lang = useLang((x) => x.lang);
  const tr = useLang((x) => x.tr);
  const [asked, setAsked] = useState<{ id: string; cat: MenuCategory | null } | null>(null);
  const cat = menu?.find((c) => c.items.some((i) => i.id === id));
  const whole = complete || (!!cat && (cat.items.length > 8 || cat.items.length >= countOf(cat)));
  const wanted = !!data && !whole;
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    getMenuItems(storefrontId, [id], 8, previewToken).then((c) => live && setAsked({ id, cat: c[0] ?? null }), () => live && setAsked({ id, cat: null }));
    return () => {
      live = false;
    };
  }, [storefrontId, previewToken, id, wanted]);
  return useMemo(() => {
    const answer = asked?.id === id && asked.cat ? translateMenu([asked.cat], tr, lang)[0] : null;
    const from = whole ? cat : answer ?? cat;
    return {
      item: known.find((i) => i.id === id) ?? answer?.items.find((i) => i.id === id) ?? null,
      more: (from?.items ?? []).filter((i) => i.id !== id).slice(0, 8),
      ready: !!data && (!wanted || asked?.id === id),
      error, load,
    };
  }, [asked, id, whole, cat, known, data, wanted, error, load, tr, lang]);
}
