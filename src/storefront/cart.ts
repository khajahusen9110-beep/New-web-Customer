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
  /** the least the shop sells at once (for example 6 eggs); fewer removes the line */
  minQty?: number;
  /** cakes, gifts: the customer's message (name on the cake) */
  note?: string;
  /** what the shop adds when there is a message */
  extra?: number;
}

interface SfCartState {
  storefrontId: string | null;
  lines: SfCartLine[];
  /** Switches the cart to another website (a cart never mixes hotels or shops). */
  useStorefront: (id: string) => void;
  add: (line: Omit<SfCartLine, 'key' | 'quantity'>) => void;
  setQuantity: (key: string, quantity: number) => void;
  setNote: (key: string, note: string) => void;
  clear: () => void;
}

export const lineKey = (productId: string, variantId: string | null) => (variantId ? `${productId}:${variantId}` : productId);
const MAX_QTY = 50;

/** One item's price in the cart: the website price, plus the shop's charge when a message is written. */
export const linePrice = (l: SfCartLine) => l.price + (l.note?.trim() ? l.extra ?? 0 : 0);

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
        const min = Math.max(1, line.minQty ?? 1);
        set({
          lines: hit
            ? lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(l.quantity + 1, MAX_QTY) } : l))
            : [...lines, { ...line, key, quantity: Math.min(min, MAX_QTY) }],
        });
      },
      setQuantity: (key, quantity) =>
        set({
          lines: get()
            .lines.filter((l) => l.key !== key || quantity >= Math.max(1, l.minQty ?? 1))
            .map((l) => (l.key === key ? { ...l, quantity: Math.min(quantity, MAX_QTY) } : l)),
        }),
      setNote: (key, note) => set({ lines: get().lines.map((l) => (l.key === key ? { ...l, note: note.slice(0, 300) } : l)) }),
      clear: () => set({ lines: [] }),
    }),
    { name: 'sndmart-storefront-cart' },
  ),
);

export const cartCount = (lines: SfCartLine[]) => lines.reduce((n, l) => n + l.quantity, 0);
export const cartSubtotal = (lines: SfCartLine[]) => lines.reduce((n, l) => n + linePrice(l) * l.quantity, 0);
