import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CenterSpinner, ErrorCard } from '../components/ui';
import { rupees } from '../lib/utils';
import { getStorefrontMenu, type MenuCategory, type MenuItem } from './api';
import { cartCount, cartSubtotal, lineKey, useSfCart } from './cart';
import { SfHeader, SfPage, useStorefront } from './StorefrontApp';

/** "18:00:00" -> "6:00 PM" */
function clock(t: string | null): string {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Digits for tel: / wa.me links (an Indian 10-digit number gets 91 in front for WhatsApp). */
const digits = (p: string) => p.replace(/\D/g, '');
const waNumber = (p: string) => (digits(p).length === 10 ? `91${digits(p)}` : digits(p));

function VegMark({ veg }: { veg: boolean | null }) {
  if (veg === null) return null;
  return <span className={`sf-veg ${veg ? 'veg' : 'nonveg'}`} aria-label={veg ? 'Veg' : 'Non-veg'} />;
}

function ItemRow({ item, canOrder }: { item: MenuItem; canOrder: boolean }) {
  const lines = useSfCart((s) => s.lines);
  const add = useSfCart((s) => s.add);
  const setQuantity = useSfCart((s) => s.setQuantity);
  const [variantId, setVariantId] = useState<string | null>(item.variants[0]?.id ?? null);
  const variant = item.variants.find((v) => v.id === variantId) ?? null;
  const price = variant ? variant.price : item.price;
  const key = lineKey(item.id, variant?.id ?? null);
  const qty = lines.find((l) => l.key === key)?.quantity ?? 0;
  if (price == null) return null;
  return (
    <div className="sf-item">
      <div className="sf-item-text">
        <div className="sf-item-name">
          <VegMark veg={item.is_veg} /> {item.name}
        </div>
        <div className="sf-item-price">{rupees(price)}</div>
        {item.description && <div className="sf-item-desc">{item.description}</div>}
        {item.variants.length > 1 && (
          <select className="sf-select" value={variantId ?? ''} onChange={(e) => setVariantId(e.target.value)} aria-label={`${item.name} size`}>
            {item.variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label} - {rupees(v.price)}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="sf-item-side">
        {item.image_url && <img src={item.image_url} alt="" loading="lazy" className="sf-item-img" />}
        {canOrder &&
          (qty === 0 ? (
            <button
              className="sf-add"
              onClick={() => add({ productId: item.id, variantId: variant?.id ?? null, name: item.name, label: variant?.label ?? '', price })}
            >
              ADD
            </button>
          ) : (
            <div className="sf-stepper">
              <button onClick={() => setQuantity(key, qty - 1)} aria-label="Less">
                −
              </button>
              <span>{qty}</span>
              <button onClick={() => setQuantity(key, qty + 1)} aria-label="More">
                +
              </button>
            </div>
          ))}
      </div>
    </div>
  );
}

export default function MenuPage() {
  const sf = useStorefront();
  const [menu, setMenu] = useState<MenuCategory[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const lines = useSfCart((s) => s.lines);

  const load = () => {
    setError(null);
    getStorefrontMenu(sf.id).then(setMenu).catch((e: Error) => setError(e.message));
  };
  useEffect(load, [sf.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!menu || !q) return menu;
    return menu.map((c) => ({ ...c, items: c.items.filter((i) => i.name.toLowerCase().includes(q)) })).filter((c) => c.items.length > 0);
  }, [menu, query]);

  const d = sf.delivery;
  const deliveryText =
    d.mode === 'free' ? 'Free delivery' : d.mode === 'free_above' ? `Free delivery above ${rupees(d.free_above)}, else ${rupees(d.fee)}` : `Delivery ${rupees(d.fee)}`;

  return (
    <>
      <SfHeader />
      {sf.announcement && <div className="sf-announce">{sf.announcement}</div>}
      {sf.vendor.banner_url && <img src={sf.vendor.banner_url} alt="" className="sf-banner" />}
      <SfPage>
        <section className="sf-hero">
          <h1>{sf.vendor.name}</h1>
          {sf.tagline && <p>{sf.tagline}</p>}
          {sf.vendor.address && <p className="sf-muted">{sf.vendor.address}</p>}
          <div className="sf-chips">
            <span className="sf-chip">Direct rate</span>
            <span className="sf-chip">{deliveryText}</span>
            {sf.rules.min_order > 0 && <span className="sf-chip">Minimum order {rupees(sf.rules.min_order)}</span>}
            {sf.rules.radius_km != null && <span className="sf-chip">Delivers up to {sf.rules.radius_km} km</span>}
            {sf.rules.open_time && (
              <span className="sf-chip">
                Orders {clock(sf.rules.open_time)} to {clock(sf.rules.close_time)}
              </span>
            )}
            {!sf.rules.cash && <span className="sf-chip">UPI only</span>}
            {!sf.rules.upi && <span className="sf-chip">Cash on delivery only</span>}
          </div>
          {(sf.contact.phone || sf.contact.whatsapp || sf.contact.instagram || sf.contact.facebook) && (
            <div className="sf-contact">
              {sf.contact.phone && <a href={`tel:${digits(sf.contact.phone)}`}>Call</a>}
              {sf.contact.whatsapp && (
                <a href={`https://wa.me/${waNumber(sf.contact.whatsapp)}`} target="_blank" rel="noopener noreferrer">
                  WhatsApp
                </a>
              )}
              {sf.contact.instagram && (
                <a href={sf.contact.instagram} target="_blank" rel="noopener noreferrer">
                  Instagram
                </a>
              )}
              {sf.contact.facebook && (
                <a href={sf.contact.facebook} target="_blank" rel="noopener noreferrer">
                  Facebook
                </a>
              )}
            </div>
          )}
          {!sf.accepting_orders && <div className="sf-closed">{sf.closed_reason ?? 'Not taking orders right now.'}</div>}
        </section>
        <input className="sf-search" placeholder="Search the menu" value={query} onChange={(e) => setQuery(e.target.value)} />
        {error ? (
          <ErrorCard message={error} onRetry={load} />
        ) : !shown ? (
          <CenterSpinner />
        ) : shown.length === 0 ? (
          <p className="sf-muted">No items found.</p>
        ) : (
          shown.map((c) => (
            <section key={c.category_id ?? c.category} className="sf-cat">
              <h2>{c.category}</h2>
              {c.items.map((i) => (
                <ItemRow key={i.id} item={i} canOrder={sf.accepting_orders} />
              ))}
            </section>
          ))
        )}
        {sf.about && (
          <section className="sf-card sf-about">
            <h3>About {sf.vendor.name}</h3>
            <p>{sf.about}</p>
          </section>
        )}
      </SfPage>
      {cartCount(lines) > 0 && (
        <Link to="/checkout" className="sf-cartbar">
          <span>
            {cartCount(lines)} item{cartCount(lines) > 1 ? 's' : ''} • {rupees(cartSubtotal(lines))}
          </span>
          <b>Checkout ›</b>
        </Link>
      )}
    </>
  );
}
