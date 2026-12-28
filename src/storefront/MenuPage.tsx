import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CenterSpinner, ErrorCard } from '../components/ui';
import { rupees } from '../lib/utils';
import { getStorefrontMenu, type MenuCategory, type MenuItem, type SectionType, type WebsiteOffer } from './api';
import { cartCount, cartSubtotal, lineKey, useSfCart } from './cart';
import { canDeliver, canPickup, SfHeader, SfPage, useCanOrder, usePreviewToken, useStorefront } from './StorefrontApp';
import { trackStep } from './track';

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

function ItemRow({ item, canOrder, showImage = true, shop = false, tile = false }: { item: MenuItem; canOrder: boolean; showImage?: boolean; shop?: boolean; tile?: boolean }) {
  const sf = useStorefront();
  const lines = useSfCart((s) => s.lines);
  const add = useSfCart((s) => s.add);
  const setQuantity = useSfCart((s) => s.setQuantity);
  const setNote = useSfCart((s) => s.setNote);
  const [variantId, setVariantId] = useState<string | null>(item.variants[0]?.id ?? null);
  const variant = item.variants.find((v) => v.id === variantId) ?? null;
  const price = variant ? variant.price : item.price;
  const key = lineKey(item.id, variant?.id ?? null);
  const line = lines.find((l) => l.key === key);
  const qty = line?.quantity ?? 0;
  const minQty = Math.max(1, item.min_qty ?? 1);
  if (price == null) return null;
  // the MRP only means something next to the item's own price (a size has its own price)
  const mrp = !variant && item.mrp != null && item.mrp > price ? item.mrp : null;
  const facts = [item.brand, variant ? null : item.unit].filter(Boolean).join(' • ');
  const maxQty = variant ? null : item.max_qty ?? null;
  const soldOut = !variant && item.sold_out === true;
  return (
    <div className={`sf-item${soldOut ? ' sf-soldout' : ''}${item.image_url && showImage ? ' has-img' : ''}`}>
      {showImage && (item.image_url || tile) && (
        <div className="sf-item-media">
          {item.image_url ? <img src={item.image_url} alt="" loading="lazy" className="sf-item-img" /> : <div className="sf-item-img sf-item-tile" aria-hidden="true">{item.name.trim().charAt(0).toUpperCase()}</div>}
          {mrp != null && <span className="sf-off-tag">{Math.round(((mrp - price) / mrp) * 100)}% off</span>}
        </div>
      )}
      <div className="sf-item-text">
        <div className="sf-item-name">
          {!shop && <VegMark veg={item.is_veg} />} {item.name}
        </div>
        {facts && <div className="sf-item-facts">{facts}</div>}
        <div className="sf-item-price">
          {rupees(price)}
          {mrp != null && (
            <>
              {' '}
              <s className="sf-mrp">MRP {rupees(mrp)}</s>
              {(!showImage || !(item.image_url || tile)) && <span className="sf-off"> {Math.round(((mrp - price) / mrp) * 100)}% off</span>}
            </>
          )}
        </div>
        {minQty > 1 && <div className="sf-item-facts">Minimum {minQty}</div>}
        {!soldOut && maxQty != null && maxQty <= 5 && <div className="sf-item-few">Only {maxQty} left</div>}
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
        {item.custom && qty > 0 && (
          <input
            className="sf-input sf-note"
            maxLength={300}
            placeholder={`${item.custom.note_label}${item.custom.required ? '' : ' (optional)'}${item.custom.extra_charge > 0 ? `, +${rupees(item.custom.extra_charge)}` : ''}`}
            value={line?.note ?? ''}
            onChange={(e) => setNote(key, e.target.value)}
            aria-label={`${item.custom.note_label} for ${item.name}`}
          />
        )}
      </div>
      <div className="sf-item-action">
        {soldOut ? (
          <span className="sf-soldout-tag">Sold out</span>
        ) : !canOrder ? null : qty === 0 ? (
          <button
            className="sf-add"
            aria-label={`Add ${item.name}`}
            onClick={() => {
              add({
                productId: item.id,
                variantId: variant?.id ?? null,
                name: item.name,
                label: variant?.label ?? '',
                price,
                minQty,
                maxQty: maxQty ?? undefined,
                extra: item.custom?.extra_charge ?? 0,
              });
              trackStep(sf.id, 'cart');
            }}
          >
            ADD
          </button>
        ) : (
          <div className="sf-stepper">
            <button onClick={() => setQuantity(key, qty - 1)} aria-label="Less">
              −
            </button>
            <span>{qty}</span>
            <button onClick={() => setQuantity(key, qty + 1)} disabled={maxQty != null && qty >= maxQty} aria-label="More">
              +
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** "10% off up to ₹50" */
export function offerText(o: WebsiteOffer): string {
  return o.kind === 'percent' ? `${o.value}% off${o.max_discount ? ` up to ${rupees(o.max_discount)}` : ''}` : `${rupees(o.value)} off`;
}

/** The vendor's open coupons; a tap keeps the code for the checkout. */
function Offers({ offers }: { offers: WebsiteOffer[] }) {
  const coupon = useSfCart((s) => s.coupon);
  const setCoupon = useSfCart((s) => s.setCoupon);
  if (offers.length === 0) return null;
  return (
    <div className="sf-offers">
      {offers.map((o) => {
        const on = coupon === o.code;
        const rule = [o.first_order_only ? 'first order' : null, o.min_order > 0 ? `above ${rupees(o.min_order)}` : null].filter(Boolean).join(', ');
        return (
          <button key={o.code} className={`sf-offer${on ? ' on' : ''}`} onClick={() => setCoupon(on ? '' : o.code)} aria-pressed={on}>
            <b>{offerText(o)}</b>
            {rule && <span>{rule}</span>}
            <em>{on ? `${o.code} applied ✓` : `Use ${o.code}`}</em>
          </button>
        );
      })}
    </div>
  );
}

/** Jumps between categories; marks the one being read. */
function CategoryChips({ categories }: { categories: { id: string; name: string }[] }) {
  const [active, setActive] = useState(categories[0]?.id);
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const seen = new Set<string>();
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => (e.isIntersecting ? seen.add(e.target.id) : seen.delete(e.target.id)));
        const top = categories.find((c) => seen.has(c.id));
        if (top) setActive(top.id);
      },
      { rootMargin: '-130px 0px -55% 0px' },
    );
    categories.forEach((c) => {
      const el = document.getElementById(c.id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [categories]);
  useEffect(() => {
    // keeps the marked chip in view without moving the page
    const chip = row.current?.querySelector<HTMLElement>('.on');
    if (chip && row.current) row.current.scrollTo({ left: chip.offsetLeft - 60, behavior: 'smooth' });
  }, [active]);
  return (
    <div className="sf-catbar" ref={row}>
      {categories.map((c) => (
        <button key={c.id} className={active === c.id ? 'on' : ''} onClick={() => document.getElementById(c.id)?.scrollIntoView({ behavior: 'smooth' })}>
          {c.name}
        </button>
      ))}
    </div>
  );
}

export default function MenuPage() {
  const sf = useStorefront();
  const design = sf.design;
  const labels = design.labels ?? {};
  const shop = sf.kind === 'shop';
  const canOrder = useCanOrder();
  const previewToken = usePreviewToken();
  const [menu, setMenu] = useState<MenuCategory[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const lines = useSfCart((s) => s.lines);

  const load = () => {
    setError(null);
    getStorefrontMenu(sf.id, previewToken).then(setMenu).catch((e: Error) => setError(e.message));
  };
  useEffect(load, [sf.id, previewToken]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!menu) return menu;
    if (!q && !vegOnly) return menu;
    return menu
      .map((c) => ({ ...c, items: c.items.filter((i) => (!q || i.name.toLowerCase().includes(q)) && (!vegOnly || i.is_veg === true)) }))
      .filter((c) => c.items.length > 0);
  }, [menu, query, vegOnly]);

  const featured = useMemo(() => {
    if (!menu || design.featured_product_ids.length === 0) return [];
    const all = new Map(menu.flatMap((c) => c.items).map((i) => [i.id, i] as const));
    return design.featured_product_ids.map((id) => all.get(id)).filter((i): i is MenuItem => !!i);
  }, [menu, design.featured_product_ids]);

  const cats = useMemo(() => (shown ?? []).map((c, i) => ({ id: `sf-c-${c.category_id ?? i}`, name: c.category })), [shown]);
  // a card without a photo gets a letter tile, but only next to cards that have photos
  const anyPhoto = useMemo(() => !!menu?.some((c) => c.items.some((i) => i.image_url)), [menu]);

  const d = sf.delivery;
  const deliveryText =
    d.mode === 'free' ? 'Free delivery' : d.mode === 'free_above' ? `Free delivery above ${rupees(d.free_above)}, else ${rupees(d.fee)}` : `Delivery ${rupees(d.fee)}`;
  const delivers = canDeliver(sf);
  const showImages = design.menu_style !== 'compact' && design.layout !== 'minimal';
  const heroImage = design.hero.image_url || sf.vendor.banner_url;
  const scrollToMenu = () => document.getElementById('sf-menu')?.scrollIntoView({ behavior: 'smooth' });

  const infoChips = (
    <div className="sf-chips">
      <span className="sf-chip">Direct rate</span>
      {delivers && <span className="sf-chip">{deliveryText}</span>}
      {canPickup(sf) && <span className="sf-chip">{delivers ? 'Pickup available' : 'Pickup only'}</span>}
      {sf.rules.min_order > 0 && <span className="sf-chip">Minimum order {rupees(sf.rules.min_order)}</span>}
      {delivers && sf.rules.radius_km != null && <span className="sf-chip">Delivers up to {sf.rules.radius_km} km</span>}
      {!sf.rules.cash && <span className="sf-chip">UPI only</span>}
      {!sf.rules.upi && <span className="sf-chip">Cash only</span>}
    </div>
  );

  const hasContact = !!(sf.contact.phone || sf.contact.whatsapp || sf.contact.instagram || sf.contact.facebook);

  const section = (type: SectionType) => {
    switch (type) {
      case 'announcement':
        return sf.announcement ? <div key={type} className="sf-announce">{sf.announcement}</div> : null;
      case 'hero': {
        if (design.hero.style === 'none') return null;
        const title = design.hero.title || sf.vendor.name;
        const subtitle = design.hero.subtitle || sf.tagline;
        const button = design.hero.button_text || (shop ? 'Shop now' : 'See the menu');
        if (design.hero.style === 'banner')
          return (
            <section key={type} className="sf-hero-banner" style={heroImage ? { backgroundImage: `url("${heroImage}")` } : undefined}>
              <div className="sf-hero-shade">
                <h1>{title}</h1>
                {subtitle && <p>{subtitle}</p>}
                <button className="sf-btn sf-hero-btn" onClick={scrollToMenu}>
                  {button}
                </button>
              </div>
            </section>
          );
        if (design.hero.style === 'split')
          return (
            <section key={type} className="sf-hero-split">
              <div>
                <h1>{title}</h1>
                {subtitle && <p>{subtitle}</p>}
                <button className="sf-btn sf-hero-btn" onClick={scrollToMenu}>
                  {button}
                </button>
              </div>
              {heroImage && <img src={heroImage} alt="" />}
            </section>
          );
        return heroImage ? <img key={type} src={heroImage} alt="" className="sf-banner" /> : null;
      }
      case 'featured':
        return featured.length > 0 ? (
          <section key={type} className="sf-featured">
            <h2>{labels.featured || (shop ? 'Top picks' : 'Our specials')}</h2>
            <div className="sf-featured-row">
              {featured.map((i) => (
                <div key={i.id} className="sf-featured-card">
                  {i.image_url && <img src={i.image_url} alt="" loading="lazy" />}
                  <div className="sf-featured-name">{i.name}</div>
                  <div className="sf-item-price">{rupees(i.variants[0]?.price ?? i.price ?? 0)}</div>
                </div>
              ))}
            </div>
          </section>
        ) : null;
      case 'menu':
        return (
          <section key={type} id="sf-menu" className={`sf-menu sf-menu-${design.menu_style}`}>
            {labels.menu && <h2 className="sf-menu-title">{labels.menu}</h2>}
            {(design.show_search || (design.show_veg_filter && !shop)) && (
              <div className="sf-menu-tools">
                {design.show_search && <input id="sf-search" type="search" className="sf-search" placeholder={shop ? 'Search products' : 'Search the menu'} value={query} onChange={(e) => setQuery(e.target.value)} />}
                {design.show_veg_filter && !shop && (
                  <label className="sf-veg-toggle">
                    <input type="checkbox" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} /> Veg only
                  </label>
                )}
              </div>
            )}
            {cats.length > 1 && <CategoryChips categories={cats} />}
            {error ? (
              <ErrorCard message={error} onRetry={load} />
            ) : !shown ? (
              <CenterSpinner />
            ) : shown.length === 0 ? (
              <p className="sf-muted">No items found.</p>
            ) : (
              shown.map((c, n) => (
                <section key={c.category_id ?? c.category} id={cats[n].id} className="sf-cat">
                  <h2>{c.category}</h2>
                  <div className="sf-cat-items">
                    {c.items.map((i) => (
                      <ItemRow key={i.id} item={i} canOrder={canOrder} showImage={showImages} shop={shop} tile={anyPhoto && design.menu_style === 'grid'} />
                    ))}
                  </div>
                </section>
              ))
            )}
          </section>
        );
      case 'gallery':
        return design.gallery.length > 0 ? (
          <section key={type} className="sf-gallery">
            <h2>{labels.gallery || 'Gallery'}</h2>
            <div className="sf-gallery-grid">
              {design.gallery.map((src) => (
                <img key={src} src={src} alt="" loading="lazy" />
              ))}
            </div>
          </section>
        ) : null;
      case 'about':
        return sf.about ? (
          <section key={type} className="sf-card sf-about">
            <h3>{labels.about || `About ${sf.vendor.name}`}</h3>
            <p>{sf.about}</p>
          </section>
        ) : null;
      case 'hours':
        return sf.vendor.opening_time || sf.rules.open_time ? (
          <section key={type} className="sf-card">
            <h3>{labels.hours || 'Timings'}</h3>
            {sf.vendor.opening_time && sf.vendor.closing_time && (
              <p>
                {shop ? 'Shop' : 'Hotel'}: {clock(sf.vendor.opening_time)} to {clock(sf.vendor.closing_time)}
              </p>
            )}
            {sf.rules.open_time && (
              <p>
                Website orders: {clock(sf.rules.open_time)} to {clock(sf.rules.close_time)}
              </p>
            )}
          </section>
        ) : null;
      case 'contact':
        return hasContact ? (
          <section key={type} className="sf-card">
            <h3>{labels.contact || 'Contact us'}</h3>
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
          </section>
        ) : null;
      case 'map':
        return sf.vendor.latitude != null && sf.vendor.longitude != null ? (
          <section key={type} className="sf-card">
            <h3>{labels.map || 'Find us'}</h3>
            {sf.vendor.address && <p className="sf-muted">{sf.vendor.address}</p>}
            <a
              className="sf-link-btn"
              href={`https://www.google.com/maps?q=${sf.vendor.latitude},${sf.vendor.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open in maps
            </a>
          </section>
        ) : null;
      default:
        return null;
    }
  };

  const visible = design.sections.filter((x) => x.visible);
  // full-width parts sit outside the page column
  const wide = new Set<SectionType>(['announcement', 'hero']);
  const leading: SectionType[] = [];
  for (const x of visible) {
    if (wide.has(x.type)) leading.push(x.type);
    else break;
  }
  const rest = visible.filter((x) => !leading.includes(x.type));

  return (
    <>
      <SfHeader />
      {leading.map(section)}
      <SfPage wide={design.menu_style === 'grid'}>
        <section className="sf-hero">
          {(design.hero.style !== 'banner' && design.hero.style !== 'split') || !visible.some((x) => x.type === 'hero') ? (
            <>
              <h1>{sf.vendor.name}</h1>
              {sf.tagline && <p>{sf.tagline}</p>}
            </>
          ) : null}
          {sf.vendor.address && <p className="sf-muted">{sf.vendor.address}</p>}
          {infoChips}
          <Offers offers={sf.offers ?? []} />
          {!sf.accepting_orders && <div className="sf-closed">{sf.closed_reason ?? 'Not taking orders right now.'}</div>}
        </section>
        {rest.map((x) => (wide.has(x.type) ? <div key={x.type} className="sf-bleed">{section(x.type)}</div> : section(x.type)))}
      </SfPage>
      {canOrder && cartCount(lines) > 0 && (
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
