import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { addRecentSearch } from './storesRules';

// Stores choices kept on this device: favourite shops (heart on a shop card, "My shops" row) and recent searches.
// Sounds use the same switch as Food (foodPrefs.soundsOn), so one toggle covers the whole site.
interface StorePrefsState {
  favourites: string[];
  recent: string[];
  toggleFavourite: (storeId: string) => boolean;
  addRecent: (term: string) => void;
  clearRecent: () => void;
}

export const useStorePrefs = create<StorePrefsState>()(
  persist(
    (set, get) => ({
      favourites: [],
      recent: [],
      toggleFavourite: (id) => {
        const on = !get().favourites.includes(id);
        set({ favourites: on ? [...get().favourites, id] : get().favourites.filter((x) => x !== id) });
        return on;
      },
      addRecent: (term) => set({ recent: addRecentSearch(get().recent, term) }),
      clearRecent: () => set({ recent: [] }),
    }),
    { name: 'sndmart-store-prefs' },
  ),
);
