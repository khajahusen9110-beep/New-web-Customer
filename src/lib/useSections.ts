// City Admin's Food and Stores switches for the chosen city, for every page (home, bottom bar, search, account).
// Starts hidden, so nobody sees food for a moment before the switches load. Same rule as the app's AppSections.
import { useEffect, useState } from 'react';
import { useSession } from '../store/session';
import { getCitySections } from './marketApi';
import type { CitySections } from './market';

export interface Sections extends CitySections {
  /** Food or Stores is on. Off = only Property and Second-hand, with nothing about orders or delivery. */
  shopping: boolean;
}

export function useSections(): Sections {
  const cityId = useSession((s) => s.selectedCity?.id ?? null);
  const [value, setValue] = useState<CitySections>({ food: false, stores: false });
  useEffect(() => {
    let alive = true;
    void getCitySections(cityId).then((v) => { if (alive) setValue(v); }, () => { if (alive) setValue({ food: false, stores: false }); });
    return () => { alive = false; };
  }, [cityId]);
  return { ...value, shopping: value.food || value.stores };
}
