// Visitor counters for the vendor's own website: only "one more visit from WhatsApp", nothing about the person.
import { supabase } from '../lib/supabase';
import { visitSourceFrom, type VisitSource } from './visits';

export type VisitEvent = 'visit' | 'visitor' | 'product' | 'cart' | 'checkout';
/** true the first time this key is used in the given storage (a day for visitors, a tab for the rest). */
function first(storage: () => Storage, key: string, value: string): boolean {
  try {
    if (storage().getItem(key) === value) return false;
    storage().setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function send(storefrontId: string, event: VisitEvent) {
  let source: VisitSource = 'direct';
  try {
    source = (sessionStorage.getItem('sf-source') as VisitSource | null) ?? 'direct';
  } catch {
    // private mode: counted as direct
  }
  // counting must never slow down or break the page
  void supabase.rpc('storefront_track', { p_storefront_id: storefrontId, p_event: event, p_source: source }).then(undefined, () => undefined);
}

/** One visit per tab, one visitor per phone and day. */
export function trackVisit(storefrontId: string) {
  if (!first(() => sessionStorage, 'sf-visit', storefrontId)) return;
  try {
    sessionStorage.setItem('sf-source', visitSourceFrom(window.location.search, document.referrer, window.location.hostname));
  } catch {
    // counted as direct
  }
  send(storefrontId, 'visit');
  if (first(() => localStorage, `sf-visitor-${storefrontId}`, new Date().toDateString())) send(storefrontId, 'visitor');
}

/** Cart and checkout: once per tab, so the numbers read as "people who did this". */
export function trackStep(storefrontId: string, event: 'product' | 'cart' | 'checkout') {
  if (first(() => sessionStorage, `sf-${event}`, storefrontId)) send(storefrontId, event);
}
