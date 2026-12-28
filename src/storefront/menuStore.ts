import { useCallback, useEffect, useMemo, useState } from 'react';
import { translateMenu, useLang } from './language';
import { getStorefrontMenu, type MenuCategory } from './api';

// The menu is loaded once and shared by the home page and the product pages. Prices are checked again at the checkout.
let kept: { key: string; at: number; menu: MenuCategory[] } | null = null;
const FRESH_MS = 60_000;

export function useMenu(storefrontId: string, previewToken: string | null) {
  const key = `${storefrontId}|${previewToken ?? ''}`;
  const [menu, setMenu] = useState<MenuCategory[] | null>(() => (kept?.key === key ? kept.menu : null));
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    getStorefrontMenu(storefrontId, previewToken)
      .then((m) => {
        kept = { key, at: Date.now(), menu: m };
        setMenu(m);
      })
      .catch((e: Error) => setError(e.message));
  }, [key, storefrontId, previewToken]);
  useEffect(() => {
    if (kept?.key !== key || Date.now() - kept.at > FRESH_MS) load();
  }, [key, load]);
  const lang = useLang((x) => x.lang);
  const tr = useLang((x) => x.tr);
  const shown = useMemo(() => (menu ? translateMenu(menu, tr, lang) : menu), [menu, tr, lang]);
  return { menu: shown, error, load };
}
