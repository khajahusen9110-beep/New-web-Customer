import { memo, useState } from 'react';
import { Link } from 'react-router-dom';
import { rupees } from './format';
import type { MenuItem, MenuVariant, Storefront } from './api';
import { customParts, lineKey, useSfCart } from './cart';
import { percentOff, wordsFor } from './categories';
import { Icon } from './icons';
import { useCanOrder, useStorefront } from './StorefrontApp';
import { trackStep } from './track';
import { ItemBadges, SalePrice, WishHeart } from './OffersUi';
import { Pic } from './Pic';

/** Digits for tel: / wa.me links (an Indian 10-digit number gets 91 in front for WhatsApp). */
export const digits = (p: string) => p.replace(/\D/g, '');
export const waNumber = (p: string) => (digits(p).length === 10 ? `91${digits(p)}` : digits(p));
/** Opens a chat (or a call) with the shop about one item. */
export function askLink(sf: Storefront, item: { id: string; name: string }, price: boolean): string | null {
  const page = `${sf.url.replace(/\/$/, '')}/item/${item.id}`;
  if (sf.contact.whatsapp) return `https://wa.me/${waNumber(sf.contact.whatsapp)}?text=${encodeURIComponent(`Hello ${sf.vendor.name}, ${price ? 'what is the price of' : 'I have a question about'} "${item.name}"? ${page}`)}`;
  return sf.contact.phone ? `tel:${digits(sf.contact.phone)}` : null;
}

function VegMark({ veg }: { veg?: boolean | null }) {
  if (veg == null) return null;
  return <span className={`sf-veg ${veg ? 'veg' : 'nonveg'}`} aria-label={veg ? 'Veg' : 'Non-veg'} />;
}

export const noticeText = (h: number | undefined) => (h ? `Made to order, needs ${h >= 48 && h % 24 === 0 ? `${h / 24} days` : `${h} hour${h > 1 ? 's' : ''}`} notice` : null);

/** Everything about one item in the cart: price, how many, message. Shared by the list and the item's own page. */
export function useItem(item: MenuItem) {
  const sf = useStorefront();
  const canOrder = useCanOrder();
  const add = useSfCart((s) => s.add);
  const setQuantity = useSfCart((s) => s.setQuantity);
  const setNote = useSfCart((s) => s.setNote);
  const [variantId, setVariantId] = useState<string | null>(item.variants[0]?.id ?? null);
  const variant: MenuVariant | null = item.variants.find((v) => v.id === variantId) ?? null;
  const price = variant ? variant.price : item.price ?? null;
  const key = lineKey(item.id, variant?.id ?? null);
  // only this item's own line: adding one item must not draw the whole menu again
  const line = useSfCart((s) => s.lines.find((l) => l.key === key));
  const minQty = Math.max(1, item.min_qty ?? 1);
  const maxQty = variant ? null : item.max_qty ?? null;
  return {
    variant, setVariantId, price, line, qty: line?.quantity ?? 0, minQty, maxQty, canOrder,
    // the MRP only means something next to the item's own price (a size has its own price)
    mrp: !variant && price != null && item.mrp != null && item.mrp > price ? item.mrp : null,
    soldOut: !variant && item.sold_out === true,
    writeNote: (t: string) => setNote(key, t),
    change: (q: number) => setQuantity(key, q),
    buy: () => {
      if (price == null) return;
      add({ productId: item.id, variantId: variant?.id ?? null, name: item.name, label: variant?.label ?? '', price, minQty, maxQty: maxQty ?? undefined, ...customParts(item.custom) });
      trackStep(sf.id, 'cart');
    },
  };
}
export type ItemState = ReturnType<typeof useItem>;

/** ADD, the − 1 + buttons, "Sold out", or "Ask price". */
export function BuyButton({ item, s, big = false }: { item: MenuItem; s: ItemState; big?: boolean }) {
  const sf = useStorefront();
  if (item.ask_price) {
    const ask = askLink(sf, item, true);
    return ask ? (
      <a className="sf-add sf-ask" href={ask} target="_blank" rel="noopener noreferrer" aria-label={`Ask the price of ${item.name}`}>
        Ask price
      </a>
    ) : null;
  }
  if (s.soldOut) return <span className="sf-soldout-tag">Sold out</span>;
  if (!s.canOrder) return null;
  if (s.qty === 0)
    return (
      <button className="sf-add" aria-label={`Add ${item.name}`} onClick={s.buy}>
        {big ? 'Add to cart' : 'ADD'}
      </button>
    );
  return (
    <div className="sf-stepper">
      <button onClick={() => s.change(s.qty - 1)} aria-label="Less">
        −
      </button>
      <span>{s.qty}</span>
      <button onClick={() => s.change(s.qty + 1)} disabled={s.maxQty != null && s.qty >= s.maxQty} aria-label="More">
        +
      </button>
    </div>
  );
}

export function NoteInput({ item, s }: { item: MenuItem; s: ItemState }) {
  const c = item.custom;
  if (!c || c.note === false || s.qty === 0) return null;
  return (
    <input
      className="sf-input sf-note"
      maxLength={300}
      placeholder={`${c.note_label}${c.required ? '' : ' (optional)'}${c.extra_charge > 0 ? `, +${rupees(c.extra_charge)}` : ''}`}
      value={s.line?.note ?? ''}
      onChange={(e) => s.writeNote(e.target.value)}
      aria-label={`${c.note_label} for ${item.name}`}
    />
  );
}

/** One item in the list or grid. Shops: the photo and the name open the item's own page. */
export const ItemRow = memo(function ItemRow({ item, showImage = true, tile = false }: { item: MenuItem; showImage?: boolean; tile?: boolean }) {
  const sf = useStorefront();
  const shop = sf.kind === 'shop';
  const s = useItem(item);
  if (s.price == null && !item.ask_price) return null;
  const facts = [item.brand, s.variant ? null : item.unit].filter(Boolean).join(' • ');
  const media = showImage && (item.image_url || tile);
  const off = s.mrp != null ? percentOff(item) : 0;
  const picture = item.image_url ? (
    <Pic src={item.image_url} width={shop || tile ? 220 : 110} className="sf-item-img" />
  ) : (
    <div className="sf-item-img sf-item-tile" aria-hidden="true">
      {shop ? <Icon name={wordsFor(sf.category_key).icon} size={38} strokeWidth={1.4} /> : item.name.trim().charAt(0).toUpperCase()}
    </div>
  );
  return (
    <div className={`sf-item${s.soldOut ? ' sf-soldout' : ''}${item.image_url && showImage ? ' has-img' : ''}${media ? ' has-media' : ''}`}>
      {media && (
        <div className="sf-item-media">
          {shop ? (
            <Link to={`/item/${item.id}`} tabIndex={-1} aria-hidden="true">
              {picture}
            </Link>
          ) : (
            picture
          )}
          {off > 0 && <span className="sf-off-tag">{off}% off</span>}
        </div>
      )}
      <div className="sf-item-text">
        <div className="sf-item-name">{shop ? <Link to={`/item/${item.id}`}>{item.name}</Link> : <><VegMark veg={item.is_veg} /> {item.name}</>}</div>
        <ItemBadges item={item} />
        {facts && <div className="sf-item-facts">{facts}</div>}
        {!!item.specs?.length && (
          <ul className="sf-item-specs">
            {item.specs.slice(0, 3).map((x) => (
              <li key={x.k}>
                {x.k}: {x.v}
              </li>
            ))}
          </ul>
        )}
        <div className="sf-item-price">
          {item.ask_price ? <span className="sf-ask-text">Price on request</span> : rupees(s.price!)}
          {!item.ask_price && <SalePrice item={item} price={s.price} />}
          {s.mrp != null && (
            <>
              {' '}
              <s className="sf-mrp">MRP {rupees(s.mrp)}</s>
              {!media && off > 0 && <span className="sf-off"> {off}% off</span>}
            </>
          )}
        </div>
        {s.minQty > 1 && <div className="sf-item-facts">Minimum {s.minQty}</div>}
        {!s.soldOut && s.maxQty != null && s.maxQty <= 5 && !item.ask_price && <div className="sf-item-few">Only {s.maxQty} left</div>}
        {!!item.lead_hours && <div className="sf-item-facts">{noticeText(item.lead_hours)}</div>}
        {item.description && <div className="sf-item-desc">{item.description}</div>}
        {item.variants.length > 1 && (
          <select className="sf-select" value={s.variant?.id ?? ''} onChange={(e) => s.setVariantId(e.target.value)} aria-label={`${item.name} size`}>
            {item.variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label} - {rupees(v.price)}
              </option>
            ))}
          </select>
        )}
        <NoteInput item={item} s={s} />
        {item.custom?.photo && s.qty > 0 && <div className="sf-item-facts">You add your photo at the checkout</div>}
      </div>
      <div className="sf-item-action">
        <WishHeart itemId={item.id} />
        <BuyButton item={item} s={s} />
      </div>
    </div>
  );
});
