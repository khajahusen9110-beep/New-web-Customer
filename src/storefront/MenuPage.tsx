import { useDeferredValue, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { CenterSpinner, ErrorCard } from '../components/ui';
import { rupees } from './format';
import type { MenuCategory, MenuItem, SectionType, WebsiteOffer } from './api';
import { CategorySection, jumpTo, WHOLE } from './CategorySection';
import { useSfCart } from './cart';
import { brandList, HIGHLIGHT_ICONS, orderSteps, percentOff, sortItems, tileIcon, wordsFor, type CategoryWords, type SortBy } from './categories';
import { Icon } from './icons';
import { digits, ItemRow, waNumber } from './Items';
import { countOf } from './menuParts';
import { useMenu, useMenuItems } from './menuStore';
import { FlashBanner, ReviewsBlock, RewardsNote } from './OffersUi';
import { readRecent } from './marketing';
import { Pic } from './Pic';
import { CartBar, canDeliver, canPickup, SfHeader, SfPage, usePreviewToken, useStorefront } from './StorefrontApp';
import { useMyTable } from './table';

/** "18:00:00" -> "6:00 PM" */
function clock(t: string | null): string {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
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
function CategoryChips({ categories, go }: { categories: { id: string; name: string }[]; go: (id: string) => void }) {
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
        <button key={c.id} className={active === c.id ? 'on' : ''} onClick={() => go(c.id)}>
          {c.name}
        </button>
      ))}
    </div>
  );
}

/** The banner's picture when the shop has uploaded none: its own product photos, or a drawing that fits the category. */
function HeroArt({ photos, words }: { photos: string[]; words: CategoryWords }) {
  if (photos.length >= 3)
    return (
      <div className={`sf-collage sf-collage-${Math.min(photos.length, 4)}`} aria-hidden="true">
        {photos.slice(0, 4).map((src) => (
          <Pic key={src} src={src} width={220} now />
        ))}
      </div>
    );
  return (
    <div className="sf-art" aria-hidden="true">
      <span className="sf-art-main">
        <Icon name={words.icon} strokeWidth={1.1} />
      </span>
      {words.art.map((a, i) => (
        <span key={i} className={`sf-art-${i + 1}`}>
          <Icon name={a} strokeWidth={1.4} />
        </span>
      ))}
    </div>
  );
}

/** How many tiles stand side by side on a phone, so that no tile is left alone in the last row. */
const tileColumns = (n: number) => (n <= 4 ? n : n <= 6 || n === 9 ? 3 : 4);

const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
const photoOf = (c: MenuCategory) => c.photo ?? c.items.find((i) => i.image_url)?.image_url ?? null;
const sectionId = (c: MenuCategory) => `sf-c-${c.category_id ?? 'none'}`;

/** Parts of the home page that make no sense to somebody who sits in the hotel. */
const AT_HOME = new Set<SectionType>(['hero', 'highlights', 'steps', 'hours', 'map']);

export default function MenuPage() {
  const sf = useStorefront();
  const table = useMyTable();
  const design = sf.design;
  const labels = design.labels ?? {};
  const shop = sf.kind === 'shop';
  const words = wordsFor(shop ? sf.category_key : null);
  const token = usePreviewToken();
  const { menu: loaded, known: items, data, complete, error, load, upTo } = useMenu(sf.id, token);
  const total = data?.total ?? 0;
  // a shop's products without a category of their own
  const menu = useMemo(() => (shop ? loaded?.map((c) => (c.category_id ? c : { ...c, category: loaded.length > 1 ? 'More products' : 'All products' })) : loaded) ?? null, [loaded, shop]);
  const [query, setQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [brand, setBrand] = useState('');
  const [sort, setSort] = useState<SortBy>('shop');
  const brands = useMemo(() => (!shop ? [] : complete ? brandList(items) : data?.brands ?? []), [shop, items, complete, data]);
  const typed = useDeferredValue(query);
  // looking through the menu needs all of it
  const filtering = !!typed.trim() || vegOnly || !!brand || sort !== 'shop';
  const all = useRef(upTo);
  all.current = upTo;
  useEffect(() => {
    if (filtering && data && !complete) void all.current(Infinity);
  }, [filtering, data, complete]);

  const shown = useMemo(() => {
    const q = typed.trim().toLowerCase();
    if (!menu) return menu;
    if (!q && !vegOnly && !brand && sort === 'shop') return menu;
    const fits = (i: MenuItem) => (!q || `${i.name} ${i.brand ?? ''}`.toLowerCase().includes(q)) && (!vegOnly || i.is_veg === true) && (!brand || i.brand === brand);
    const left: MenuCategory[] = menu.map((c) => ({ ...c, items: c.items.filter(fits), count: undefined })).filter((c) => c.items.length > 0);
    // sorted by price or discount: one list, the shop's own order of categories would hide the cheapest
    if (sort === 'shop' || left.length === 0) return left;
    return [{ category_id: 'sorted', category: brand || 'All products', items: sortItems(left.flatMap((c) => c.items), sort) }];
  }, [menu, typed, vegOnly, brand, sort]);

  const featured = useMemo(() => {
    if (design.featured_product_ids.length === 0) return [];
    const by = new Map(items.map((i) => [i.id, i] as const));
    return design.featured_product_ids.map((id) => by.get(id)).filter((i): i is MenuItem => !!i);
  }, [items, design.featured_product_ids]);
  // the shop chose no specials: what it sells below the MRP right now
  const onOffer = useMemo(() => {
    if (!shop || featured.length > 0) return [];
    const list = sortItems(items.filter((i) => percentOff(i) >= 5 && !i.sold_out), 'offer').slice(0, 8);
    return list.length >= 3 ? list : [];
  }, [shop, featured, items]);
  const special = featured.length > 0 ? featured : onOffer;
  // what this phone looked at last (shops: their product pages)
  const viewed = useMemo(() => readRecent(sf.id), [sf.id]);
  const recent = useMenuItems(sf.id, token, viewed).items.slice(0, 4);
  const heroPhotos = useMemo(() => {
    if (!shop) return [];
    const one = (menu ?? []).map(photoOf);
    return [...new Set([...featured.map((i) => i.image_url), ...one, ...items.map((i) => i.image_url)].filter((x): x is string => !!x))].slice(0, 4);
  }, [shop, menu, featured, items]);

  const cats = useMemo(() => (shown ?? []).map((c) => ({ id: sectionId(c), name: c.category })), [shown]);
  const tiles = useMemo(() => (menu ?? []).map((c) => ({ id: sectionId(c), name: c.category, photo: photoOf(c) })), [menu]);
  // a short menu is drawn at once; of a long one only what is near the screen
  const whole = total <= WHOLE;
  const toCategory = (id: string) => (whole ? goTo(id) : jumpTo(id));
  const openTile = (id: string) => {
    setQuery('');
    setBrand('');
    setVegOnly(false);
    setSort('shop');
    // after the full list is back on the page
    setTimeout(() => toCategory(id), 60);
  };
  // a card without a photo gets a letter tile, but only next to cards that have photos
  const anyPhoto = useMemo(() => !!menu?.some(photoOf), [menu]);
  // the place of each category's first item in the menu, and how many are drawn right away
  const places = useMemo(() => {
    let n = 0;
    return (shown ?? []).map((c) => (n += countOf(c)) - countOf(c));
  }, [shown]);

  const d = sf.delivery;
  const deliveryText =
    d.mode === 'free' ? 'Free delivery' : d.mode === 'free_above' ? `Free delivery above ${rupees(d.free_above)}, else ${rupees(d.fee)}` : `Delivery ${rupees(d.fee)}`;
  const delivers = canDeliver(sf);
  const showImages = design.menu_style !== 'compact' && design.layout !== 'minimal';
  const heroImage = design.hero.image_url || sf.vendor.banner_url;
  const scrollToMenu = () => goTo('sf-menu');
  const tileStyle = design.look?.tiles ?? 'photo';

  const infoChips = table ? (
    <div className="sf-chips">
      {table.counter && <span className="sf-chip">{(table.desk ?? true) ? 'Pay at the counter' : 'Pay the waiter'}</span>}
      {table.upi && <span className="sf-chip">{table.counter ? 'or by UPI' : 'Pay by UPI'}</span>}
    </div>
  ) : (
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
        const title = design.hero.title || (shop && words.headline) || sf.vendor.name;
        const subtitle = design.hero.subtitle || sf.tagline || (shop ? words.line : null);
        const button = design.hero.button_text || (shop ? words.button : 'See the menu');
        // on a shop's website the banner is never empty
        const art = shop && !heroImage && menu ? <HeroArt photos={heroPhotos} words={words} /> : null;
        if (design.hero.style === 'banner')
          return (
            <section key={type} className={`sf-hero-banner${heroImage ? '' : ' sf-hero-drawn'}`} style={heroImage ? { backgroundImage: `url("${heroImage}")` } : undefined}>
              {art}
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
              {heroImage ? <Pic src={heroImage} width={600} now /> : shop ? <div className="sf-hero-side">{art}</div> : null}
            </section>
          );
        return heroImage ? <Pic key={type} src={heroImage} width={600} className="sf-banner" now /> : null;
      }
      case 'featured':
        return special.length > 0 ? (
          <section key={type} className="sf-featured">
            <h2>{featured.length === 0 ? 'On offer now' : labels.featured || (shop ? words.featured : 'Our specials')}</h2>
            <div className="sf-featured-row">
              {special.map((i) => {
                const inside = (
                  <>
                    {i.image_url ? (
                      <Pic src={i.image_url} width={160} />
                    ) : shop ? (
                      <div className="sf-item-tile sf-featured-tile" aria-hidden="true">
                        <Icon name={words.icon} size={34} strokeWidth={1.4} />
                      </div>
                    ) : null}
                    <div className="sf-featured-name">{i.name}</div>
                    <div className="sf-item-price">
                      {i.ask_price ? 'Price on request' : rupees(i.variants[0]?.price ?? i.price ?? 0)}
                      {percentOff(i) > 0 && <span className="sf-off"> {percentOff(i)}% off</span>}
                    </div>
                  </>
                );
                return shop ? (
                  <Link key={i.id} to={`/item/${i.id}`} className="sf-featured-card">
                    {inside}
                  </Link>
                ) : (
                  <div key={i.id} className="sf-featured-card">
                    {inside}
                  </div>
                );
              })}
            </div>
          </section>
        ) : null;
      case 'categories':
        return tiles.length > 1 ? (
          <section key={type} className={`sf-tiles sf-tiles-${tileStyle}`}>
            <h2>{labels.categories || (shop ? words.browse : 'Browse the menu')}</h2>
            <div className={`sf-tiles-grid${tiles.length % 2 ? ' sf-odd' : ''}`} style={{ '--cols': tileColumns(tiles.length) } as CSSProperties}>
              {tiles.map((t) => (
                <button key={t.id} onClick={() => openTile(t.id)}>
                  {tileStyle === 'photo' && t.photo ? (
                    <Pic src={t.photo} width={160} />
                  ) : (
                    <span className="sf-tile-icon">
                      <Icon name={tileIcon(t.name, shop ? words.icon : 'Utensils')} size={tileStyle === 'chip' ? 18 : 30} strokeWidth={1.6} />
                    </span>
                  )}
                  <span className="sf-tile-name">{t.name}</span>
                </button>
              ))}
            </div>
          </section>
        ) : null;
      case 'highlights':
        return sf.highlights?.length ? (
          <section key={type} className="sf-why">
            {labels.highlights && <h2>{labels.highlights}</h2>}
            <ul className="sf-highlights">
              {sf.highlights.map((h) => (
                <li key={h.key}>
                  <Icon name={HIGHLIGHT_ICONS[h.key] ?? 'BadgeCheck'} size={20} /> {h.text}
                </li>
              ))}
            </ul>
          </section>
        ) : null;
      case 'steps':
        return (
          <section key={type} className="sf-steps">
            <h2>{labels.steps || 'How to order'}</h2>
            <ol>
              {orderSteps(words.steps, { delivery: delivers, pickup: canPickup(sf), cash: sf.rules.cash, upi: sf.rules.upi, ask: !!sf.contact.whatsapp }).map((x) => (
                <li key={x.title}>
                  <span className="sf-tile-icon">
                    <Icon name={x.icon} size={24} strokeWidth={1.7} />
                  </span>
                  <b>{x.title}</b>
                  <span>{x.text}</span>
                </li>
              ))}
            </ol>
          </section>
        );
      case 'menu':
        return (
          <section key={type} id="sf-menu" className={`sf-menu sf-menu-${design.menu_style}`}>
            {labels.menu && <h2 className="sf-menu-title">{labels.menu}</h2>}
            {(design.show_search || (design.show_veg_filter && !shop)) && (
              <div className="sf-menu-tools">
                {design.show_search && <input id="sf-search" type="search" className="sf-search" placeholder={shop ? words.search : 'Search the menu'} value={query} onFocus={() => void upTo(Infinity)} onChange={(e) => setQuery(e.target.value)} />}
                {design.show_veg_filter && !shop && (
                  <label className="sf-veg-toggle">
                    <input type="checkbox" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} /> Veg only
                  </label>
                )}
              </div>
            )}
            {shop && total >= 6 && (
              <div className="sf-filters">
                {brands.length > 0 && (
                  <select className="sf-select" value={brand} onChange={(e) => setBrand(e.target.value)} aria-label="Brand">
                    <option value="">All brands</option>
                    {brands.map((b) => (
                      <option key={b}>{b}</option>
                    ))}
                  </select>
                )}
                <select className="sf-select" value={sort} onChange={(e) => setSort(e.target.value as SortBy)} aria-label="Sort by">
                  <option value="shop">Sort: shop’s order</option>
                  <option value="low">Price: low to high</option>
                  <option value="high">Price: high to low</option>
                  {(data?.hasOffer ?? items.some((i) => percentOff(i) > 0)) && <option value="offer">Biggest discount</option>}
                </select>
              </div>
            )}
            {cats.length > 1 && <CategoryChips categories={cats} go={toCategory} />}
            {filtering && !complete && !error && <p className="sf-muted" role="status">Looking through all {shop ? 'products' : 'items'}…</p>}
            {error ? (
              <ErrorCard message={error} onRetry={load} />
            ) : !shown ? (
              <CenterSpinner />
            ) : shown.length === 0 ? !complete ? null : (
              <p className="sf-muted">{menu?.length ? 'Nothing found. Try another word.' : shop ? 'The shop is adding its products. Please look in again soon.' : 'No items found.'}</p>
            ) : (
              shown.map((c, n) => (
                <CategorySection
                  key={c.category_id ?? c.category}
                  id={cats[n].id}
                  cat={c}
                  place={places[n]}
                  whole={whole}
                  need={upTo}
                  showImage={showImages}
                  tile={shop ? anyPhoto || design.menu_style === 'grid' : anyPhoto && design.menu_style === 'grid'}
                />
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
                <Pic key={src} src={src} width={320} />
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

  // at a table people want the menu: the big banner and the "how to order" steps are for visitors at home
  const visible = design.sections.filter((x) => x.visible && !(table && AT_HOME.has(x.type)));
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
      <SfPage wide={design.menu_style === 'grid' || design.layout === 'catalog'}>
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
          <FlashBanner />
          <RewardsNote />
          {!sf.accepting_orders && <div className="sf-closed">{sf.closed_reason ?? 'Not taking orders right now.'}</div>}
        </section>
        {rest.map((x) => (wide.has(x.type) ? <div key={x.type} className="sf-bleed">{section(x.type)}</div> : section(x.type)))}
        {recent.length > 0 && !query && (
          <section className="sf-section">
            <h2>Recently viewed</h2>
            {recent.map((i) => (
              <ItemRow key={i.id} item={i} showImage={showImages} />
            ))}
          </section>
        )}
        <ReviewsBlock />
      </SfPage>
      <CartBar />
    </>
  );
}
