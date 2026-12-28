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
  /** the most one order can take (shops: what is in stock) */
  maxQty?: number;
  /** cakes, gifts: the customer's message (name on the cake) */
  note?: string;
  /** what the shop adds when there is a message or a photo */
  extra?: number;
  /** "Name on cake"; set when the item takes a message */
  noteLabel?: string;
  /** the item takes a photo (added at the checkout, after signing in) */
  photo?: boolean;
  /** a message or photo must be given */
  required?: boolean;
  /** the customer's uploaded photo: "<user id>/<file>.jpg" */
  photoPath?: string;
}

interface SfCartState {
  storefrontId: string | null;
  lines: SfCartLine[];
  /** the coupon the customer picked on the home page or typed at checkout */
  coupon: string;
  /** Switches the cart to another website (a cart never mixes hotels or shops). */
  useStorefront: (id: string) => void;
  add: (line: Omit<SfCartLine, 'key' | 'quantity'>) => void;
  setQuantity: (key: string, quantity: number) => void;
  setNote: (key: string, note: string) => void;
  setPhoto: (key: string, path: string | undefined) => void;
  /** puts a whole cart in place (it came from the vendor's own domain) */
  replace: (lines: SfCartLine[], coupon: string) => void;
  setCoupon: (code: string) => void;
  clear: () => void;
}

export const lineKey = (productId: string, variantId: string | null) => (variantId ? `${productId}:${variantId}` : productId);
const MAX_QTY = 50;
const maxOf = (l: { maxQty?: number }) => Math.min(l.maxQty ?? MAX_QTY, MAX_QTY);

/** One item's price in the cart: the website price, plus the shop's charge when a message or photo is added. */
export const linePrice = (l: SfCartLine) => l.price + (l.note?.trim() || l.photoPath ? l.extra ?? 0 : 0);

export const useSfCart = create<SfCartState>()(
  persist(
    (set, get) => ({
      storefrontId: null,
      lines: [],
      coupon: '',
      useStorefront: (id) => {
        if (get().storefrontId !== id) set({ storefrontId: id, lines: [], coupon: '' });
      },
      add: (line) => {
        const key = lineKey(line.productId, line.variantId);
        const lines = get().lines;
        const hit = lines.find((l) => l.key === key);
        const min = Math.max(1, line.minQty ?? 1);
        set({
          lines: hit
            ? lines.map((l) => (l.key === key ? { ...l, maxQty: line.maxQty, quantity: Math.min(l.quantity + 1, maxOf(line)) } : l))
            : [...lines, { ...line, key, quantity: Math.min(min, maxOf(line)) }],
        });
      },
      setQuantity: (key, quantity) =>
        set({
          lines: get()
            .lines.filter((l) => l.key !== key || quantity >= Math.max(1, l.minQty ?? 1))
            .map((l) => (l.key === key ? { ...l, quantity: Math.min(quantity, maxOf(l)) } : l)),
        }),
      setNote: (key, note) => set({ lines: get().lines.map((l) => (l.key === key ? { ...l, note: note.slice(0, 300) } : l)) }),
      setPhoto: (key, path) => set({ lines: get().lines.map((l) => (l.key === key ? { ...l, photoPath: path } : l)) }),
      replace: (lines, coupon) => set({ lines, coupon }),
      setCoupon: (code) => set({ coupon: code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15) }),
      clear: () => set({ lines: [], coupon: '' }),
    }),
    { name: 'sndmart-storefront-cart' },
  ),
);

/** What the cart keeps about an item that is made for the customer. */
export const customParts = (c: { note_label: string; required: boolean; extra_charge: number; note?: boolean; photo?: boolean } | null | undefined) =>
  c ? { extra: c.extra_charge, noteLabel: c.note === false ? undefined : c.note_label, photo: c.photo === true, required: c.required } : { extra: 0 };

export const cartCount = (lines: SfCartLine[]) => lines.reduce((n, l) => n + l.quantity, 0);
export const cartSubtotal = (lines: SfCartLine[]) => lines.reduce((n, l) => n + linePrice(l) * l.quantity, 0);
