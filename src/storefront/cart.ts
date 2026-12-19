import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface SfCartLine {
  key: string; // productId or productId:variantId
  productId: string;
  variantId: string | null;
  name: string;
  label: string;
  price: number; // website price shown when added; the server prices the order again
  quantity: number;
}

interface SfCartState {
  storefrontId: string | null;
  lines: SfCartLine[];
  /** Switches the cart to another website (a cart never mixes hotels). */
  useStorefront: (id: string) => void;
  add: (line: Omit<SfCartLine, 'key' | 'quantity'>) => void;
  setQuantity: (key: string, quantity: number) => void;
  clear: () => void;
}

export const lineKey = (productId: string, variantId: string | null) => (variantId ? `${productId}:${variantId}` : productId);

export const useSfCart = create<SfCartState>()(
  persist(
    (set, get) => ({
      storefrontId: null,
      lines: [],
      useStorefront: (id) => {
        if (get().storefrontId !== id) set({ storefrontId: id, lines: [] });
      },
      add: (line) => {
        const key = lineKey(line.productId, line.variantId);
        const lines = get().lines;
        const hit = lines.find((l) => l.key === key);
        set({
          lines: hit
            ? lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(l.quantity + 1, 50) } : l))
            : [...lines, { ...line, key, quantity: 1 }],
        });
      },
      setQuantity: (key, quantity) =>
        set({ lines: quantity <= 0 ? get().lines.filter((l) => l.key !== key) : get().lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(quantity, 50) } : l)) }),
      clear: () => set({ lines: [] }),
    }),
    { name: 'sndmart-storefront-cart' },
  ),
);

export const cartCount = (lines: SfCartLine[]) => lines.reduce((n, l) => n + l.quantity, 0);
export const cartSubtotal = (lines: SfCartLine[]) => lines.reduce((n, l) => n + l.price * l.quantity, 0);
