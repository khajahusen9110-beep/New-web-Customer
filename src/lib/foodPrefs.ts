import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// Food section choices kept on this device: Veg mode (shared by the food home and every
// restaurant menu), favourite restaurants (heart on a card) and the food sounds switch.
interface FoodPrefsState {
  vegMode: boolean;
  favourites: string[];
  soundsOn: boolean;
  setVegMode: (on: boolean) => void;
  toggleFavourite: (vendorId: string) => void;
  setSoundsOn: (on: boolean) => void;
}

export const useFoodPrefs = create<FoodPrefsState>()(
  persist(
    (set) => ({
      vegMode: false,
      favourites: [],
      soundsOn: true,
      setVegMode: (on) => set({ vegMode: on }),
      toggleFavourite: (id) =>
        set((s) => ({ favourites: s.favourites.includes(id) ? s.favourites.filter((x) => x !== id) : [...s.favourites, id] })),
      setSoundsOn: (on) => set({ soundsOn: on }),
    }),
    { name: 'sndmart-food-prefs' },
  ),
);
