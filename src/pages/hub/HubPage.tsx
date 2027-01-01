// The all-in-one home: one search over everything, the section tiles, offers, "For you" and a short look at each
// section. Tapping a tile opens that section in full. Same screen as the Android app's HubHomeScreen.
// Each preview loads on its own, so a slow section never holds up the rest.
import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Bell, ChevronDown, ChevronRight, MapPin, Mic, Plus, RotateCcw, Search, User } from 'lucide-react';
import { useSession } from '../../store/session';
import { getOrders, getPromoBanners, getVendorNames, getHotels } from '../../lib/repository';
import { getStoresConfig, getCustomerLocation, listStores, type StoreListItem } from '../../lib/stores';
import { getHelperConfig } from '../../lib/helper';
import { isStoreVendor } from '../../lib/storeVendor';
import { getMarketSettings, getNearby } from '../../lib/marketApi';
import { distanceText, marketRupees, type MarketListing } from '../../lib/market';
import { getHubTilePhotos } from '../../lib/sections';
import { useSections } from '../../lib/useSections';
import { tilePhotoKey } from '../../lib/hubTiles';
import type { PromoBanner, Vendor } from '../../lib/types';
import { ListingImage } from '../market/parts';
import { lastFix } from '../market/location';
import '../../market.css';
import './hub.css';

type Section = 'food' | 'stores' | 'property' | 'second' | 'helper';

interface Tiles { food: boolean; stores: boolean; storesAreShops: boolean; market: boolean; helper: boolean }

export default function HubPage() {
  const [params] = useSearchParams();
  // old links such as /?mode=hotels still open the Food (or Grocery) page
  if (params.get('mode')) return <Navigate to={`/home?${params.toString()}`} replace />;
  return <Hub />;
}

function Hub() {
  const navigate = useNavigate();
  const city = useSession((s) => s.selectedCity);
  const userId = useSession((s) => s.userId);
  const addressLabel = useSession((s) => s.defaultAddressLabel);
  const unread = useSession((s) => s.unreadNotificationCount);
  const cityId = city?.id ?? null;
  const mode = city?.service_mode ?? 'both';
  // City Admin's Food and Stores switches; both off = only Property and Second-hand
  const sections = useSections();
  const [tiles, setTiles] = useState<Tiles>({ food: false, stores: false, storesAreShops: false, market: true, helper: false });

  // photos the city admin set for the tiles; the icon shows until they load, and when none is set
  const [photos, setPhotos] = useState<Record<string, string>>({});
  useEffect(() => {
    let alive = true;
    void getHubTilePhotos(cityId).then((p) => { if (alive) setPhotos(p); });
    return () => { alive = false; };
  }, [cityId]);

  useEffect(() => {
    if (!cityId) return;
    let alive = true;
    void Promise.all([
      getStoresConfig(cityId).catch(() => null),
      getHelperConfig(cityId).catch(() => null),
      getMarketSettings(cityId).catch(() => null),
    ]).then(([s, h, m]) => {
      if (!alive) return;
      setTiles({
        food: mode !== 'grocery_only' && sections.food,
        stores: mode !== 'food_only' && sections.stores,
        storesAreShops: !!s?.stores_enabled,
        market: m?.enabled ?? true,
        helper: !!h?.enabled,
      });
    });
    return () => { alive = false; };
  }, [cityId, mode, sections.food, sections.stores]);
  const shopping = tiles.food || tiles.stores;

  const open = (s: Section) => {
    switch (s) {
      case 'food': return navigate('/home?mode=hotels');
      case 'stores': return navigate(tiles.storesAreShops ? '/stores' : '/home?mode=grocery');
      case 'property': return navigate('/market/s/property');
      case 'second': return navigate('/market/s/item');
      case 'helper': return navigate('/helper');
    }
  };

  return (
    <div className="mk hub">
      <div className="mk-wrap">
        <header className="hub-head">
          <button className="hub-addr" onClick={() => navigate('/addresses')}>
            <MapPin size={24} className="hub-pin" />
            <span className="mk-grow">
              <b className="mk-clamp1">{addressLabel ?? 'Choose your address'} <ChevronDown size={18} /></b>
              {city && <span className="mk-cap mk-clamp1">{city.name}</span>}
            </span>
          </button>
          <button className="mk-ibtn hub-bell" aria-label="Notifications" onClick={() => navigate('/notifications')}>
            <Bell size={22} />
            {unread > 0 && <i className="hub-dot" />}
          </button>
          <button className="hub-avatar" aria-label="Account" onClick={() => navigate('/profile')}><User size={20} /></button>
        </header>

        <button className="hub-search" onClick={() => navigate('/search')}>
          <Search size={20} />
          <span className="mk-grow mk-clamp1">{shopping ? 'Search food, shops, homes, items' : 'Search homes, plots, bikes, mobiles'}</span>
          <Mic size={20} className="hub-mic" />
        </button>

        <SectionGrid tiles={tiles} photos={photos} onOpen={open} />
        {/* offers, "Coming soon" and "Order again" are all about orders and delivery */}
        {shopping ? (
          <>
            <div className="hub-soon"><b>Coming soon</b><span>💊 Medicine · 🛺 Pickup &amp; Drop · 🌾 Kisan</span></div>
            <Offers cityId={cityId} onOpen={(b) => (b.link_type === 'hotel' && b.link_value ? navigate(`/hotel/${b.link_value}`) : open(b.placement === 'food' ? 'food' : 'stores'))} onWelcome={() => open('food')} />
            {userId && <ForYou userId={userId} />}
          </>
        ) : tiles.market && (
          <EasyPost onPost={() => navigate(userId ? '/market/sell?auto=1' : '/auth')} cityName={city?.name ?? null} />
        )}
        {tiles.food && cityId && <FoodPreview cityId={cityId} onAll={() => open('food')} />}
        {tiles.stores && tiles.storesAreShops && cityId && <StoresPreview cityId={cityId} userId={userId} onAll={() => open('stores')} />}
        {tiles.market && cityId && (
          <>
            <MarketPreview kind="property" cityId={cityId} onAll={() => open('property')} />
            <MarketPreview kind="item" cityId={cityId} onAll={() => open('second')} />
          </>
        )}
        <p className="hub-foot">Sndmart · made for {city?.name ?? 'your city'}</p>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------- only Property and Second-hand

/** The top card while Food and Stores are off: what the site is for now, and one button to post. */
function EasyPost({ onPost, cityName }: { onPost: () => void; cityName: string | null }) {
  return (
    <section className="mk-card hub-easy" data-testid="hub-easy-post">
      <b className="hub-easy-title">Rent, buy or sell in {cityName ?? 'your town'}</b>
      <span className="mk-cap">Post free in 3 steps: type, price, photos.</span>
      <div className="hub-easy-steps">
        <span><i>1</i> Type</span><span><i>2</i> Price</span><span><i>3</i> Photos</span>
      </div>
      <button className="mk-btn primary block" onClick={onPost} data-testid="hub-post-ad"><Plus size={20} /> Post free ad</button>
    </section>
  );
}

// ----------------------------------------------------------------------------- tiles

function SectionGrid({ tiles, photos, onOpen }: { tiles: Tiles; photos: Record<string, string>; onOpen: (s: Section) => void }) {
  const list: { s: Section; emoji: string; title: string; sub: string; bg: string }[] = [];
  if (tiles.food) list.push({ s: 'food', emoji: '🍛', title: 'Food', sub: 'Hotels near you', bg: '#ffe6dc' });
  if (tiles.stores) list.push({ s: 'stores', emoji: '🛒', title: tiles.storesAreShops ? 'Stores' : 'Grocery', sub: 'Kirana, sabzi', bg: '#e3f5e8' });
  if (tiles.market) {
    list.push({ s: 'property', emoji: '🏠', title: 'Property', sub: 'Rent, buy, plots', bg: '#fff2d6' });
    list.push({ s: 'second', emoji: '♻️', title: 'Second-hand', sub: 'Buy & sell', bg: '#e9e3ff' });
  }
  if (tiles.helper) list.push({ s: 'helper', emoji: '🧰', title: 'Helper', sub: 'Quick help', bg: '#e0e2ec' });
  return (
    <div className="hub-grid">
      {list.map((t) => (
        <button key={t.s} className="hub-tile" onClick={() => onOpen(t.s)} data-testid={`hub-tile-${t.s}`}>
          <span className="hub-tile-ic" style={{ background: t.bg }}>
            {t.emoji}
            {photos[tilePhotoKey(t.s)] && (
              <img className="hub-tile-photo" src={photos[tilePhotoKey(t.s)]} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            )}
          </span>
          <b className="mk-clamp1">{t.title}</b>
          <span className="mk-clamp1">{t.sub}</span>
        </button>
      ))}
    </div>
  );
}

// ----------------------------------------------------------------------------- offers

function Offers({ cityId, onOpen, onWelcome }: { cityId: string | null; onOpen: (b: PromoBanner) => void; onWelcome: () => void }) {
  const [banners, setBanners] = useState<PromoBanner[] | null>(null);
  useEffect(() => {
    if (!cityId) return;
    let alive = true;
    // offers from every section in one row: food, grocery and stores banners together (each once)
    void Promise.all((['food', 'grocery', 'stores'] as const).map((p) => getPromoBanners(cityId, p).catch(() => [] as PromoBanner[]))).then((lists) => {
      if (!alive) return;
      const seen = new Set<string>();
      setBanners(lists.flat().filter((b) => (seen.has(b.id) ? false : (seen.add(b.id), true))).sort((a, b) => a.sort_order - b.sort_order).slice(0, 8));
    });
    return () => { alive = false; };
  }, [cityId]);
  if (banners == null) return <div className="hub-offers"><div className="hub-banner sk" /></div>;
  if (banners.length === 0) {
    return (
      <button className="hub-welcome" onClick={onWelcome}>
        <span className="mk-cap">One app for your city</span>
        <b>Food, shops and homes near you</b>
        <i>Order now →</i>
      </button>
    );
  }
  return (
    <div className="hub-offers mk-hscroll">
      {banners.map((b) => (
        <button key={b.id} className="hub-banner" onClick={() => onOpen(b)}>
          <img src={b.image_url} alt={b.title ?? ''} loading="lazy" />
          {b.show_text && b.title && (
            <span className="hub-banner-text">
              <b>{b.title}</b>
              {b.subtitle && <span>{b.subtitle}</span>}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

// ----------------------------------------------------------------------------- for you

interface Reorder { vendorId: string; name: string; isStore: boolean; total: number }

function ForYou({ userId }: { userId: string }) {
  const navigate = useNavigate();
  const [reorders, setReorders] = useState<Reorder[]>([]);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const orders = await getOrders(userId, 15).catch(() => []);
      const seen = new Set<string>();
      const last = orders.filter((o) => o.status === 'delivered' && o.vendor_id && (seen.has(o.vendor_id) ? false : (seen.add(o.vendor_id), true))).slice(0, 3);
      const names = last.length ? await getVendorNames(last.map((o) => o.vendor_id as string)).catch(() => ({} as Record<string, string>)) : {};
      const rows = await Promise.all(last.map(async (o) => ({ vendorId: o.vendor_id as string, name: names[o.vendor_id as string] ?? '', isStore: await isStoreVendor(o.vendor_id).catch(() => false), total: o.total_amount })));
      if (!alive) return;
      setReorders(rows.filter((r) => r.name));
    })();
    return () => { alive = false; };
  }, [userId]);
  if (!reorders.length) return null;
  return (
    <section>
      <Head title="For you" sub="Based on what you use most" />
      <div className="mk-hscroll">
        {reorders.map((r) => (
          <div key={r.vendorId} className="mk-card tight hub-reorder">
            <div className="mk-row">
              <span className="hub-sq" style={{ background: r.isStore ? '#e3f5e8' : '#ffe6dc' }}>{r.isStore ? '🛒' : '🍛'}</span>
              <span className="mk-grow">
                <b className="mk-clamp1">{r.name}</b>
                <span className="mk-cap">Last order {marketRupees(r.total)}</span>
              </span>
            </div>
            <button className="mk-btn secondary compact block" onClick={() => navigate(r.isStore ? `/stores/s/${r.vendorId}` : `/hotel/${r.vendorId}?name=${encodeURIComponent(r.name)}`)}>
              <RotateCcw size={16} /> Order again
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

// ----------------------------------------------------------------------------- previews

function Head({ title, sub, action, onAction }: { title: string; sub?: string | null; action?: string; onAction?: () => void }) {
  return (
    <div className="hub-sec-head">
      <div className="mk-grow">
        <h2 className="mk-h2">{title}</h2>
        {sub && <span className="mk-cap mk-clamp1">{sub}</span>}
      </div>
      {action && <button className="mk-btn text" onClick={onAction}>{action} <ChevronRight size={18} /></button>}
    </div>
  );
}

const SkRow = () => <div className="mk-hscroll">{[0, 1, 2].map((i) => <div key={i} className="hub-card sk" />)}</div>;

function MiniCard({ image, emoji, bg, title, sub, good, onClick }: { image: string | null | undefined; emoji: string; bg: string; title: string; sub: string; good?: boolean; onClick: () => void }) {
  return (
    <button className="mk-card flush click hub-card" onClick={onClick}>
      <span className="hub-card-img" style={{ background: bg }}>{image ? <img src={image} alt="" loading="lazy" /> : emoji}</span>
      <b className="mk-clamp1">{title}</b>
      <span className={`mk-cap mk-clamp1${good ? ' hub-good' : ''}`}>{sub}</span>
    </button>
  );
}

function FoodPreview({ cityId, onAll }: { cityId: string; onAll: () => void }) {
  const navigate = useNavigate();
  const [list, setList] = useState<Vendor[] | null>(null);
  useEffect(() => {
    let alive = true;
    getHotels(cityId, null, 10).then((v) => alive && setList(v.filter((h) => h.is_active !== false).sort((a, b) => Number(b.is_open !== false) - Number(a.is_open !== false)).slice(0, 6))).catch(() => alive && setList([]));
    return () => { alive = false; };
  }, [cityId]);
  if (list && list.length === 0) return null;
  return (
    <section>
      <Head title="Food near you" sub={list ? `${list.filter((v) => v.is_open !== false).length} open now` : null} action="See all" onAction={onAll} />
      {!list ? <SkRow /> : (
        <div className="mk-hscroll">
          {list.map((v) => <MiniCard key={v.id} image={v.banner_url} emoji="🍛" bg="#ffe6dc" title={v.name} sub={v.is_open !== false ? 'Open now' : 'Closed now'} good={v.is_open !== false} onClick={() => navigate(`/hotel/${v.id}?name=${encodeURIComponent(v.name)}`)} />)}
        </div>
      )}
    </section>
  );
}

function StoresPreview({ cityId, userId, onAll }: { cityId: string; userId: string | null; onAll: () => void }) {
  const navigate = useNavigate();
  const [list, setList] = useState<StoreListItem[] | null>(null);
  const [total, setTotal] = useState(0);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const loc = await getCustomerLocation(userId).catch(() => null);
      const all = await listStores(cityId, loc).catch(() => [] as StoreListItem[]);
      if (!alive) return;
      setTotal(all.length);
      setList([...all].sort((a, b) => Number(b.is_open) - Number(a.is_open) || (a.distance_km ?? 1e9) - (b.distance_km ?? 1e9)).slice(0, 6));
    })();
    return () => { alive = false; };
  }, [cityId, userId]);
  if (list && list.length === 0) return null;
  return (
    <section>
      <Head title="Shops near you" sub={list ? `${total} shops deliver to you` : null} action="See all" onAction={onAll} />
      {!list ? <SkRow /> : (
        <div className="mk-hscroll">
          {list.map((s) => <MiniCard key={s.store_id} image={s.banner_url} emoji="🛒" bg="#e3f5e8" title={s.name} sub={[s.category_name, s.distance_km != null ? distanceText(s.distance_km) : null].filter(Boolean).join(' · ')} onClick={() => navigate(`/stores/s/${s.store_id}`)} />)}
        </div>
      )}
    </section>
  );
}

function Invite({ emoji, title, body, onClick }: { emoji: string; title: string; body: string; onClick: () => void }) {
  return (
    <button className="mk-card tight click hub-app" onClick={onClick}>
      <span className="hub-invite-emoji">{emoji}</span>
      <span className="mk-grow"><b>{title}</b><span className="mk-cap">{body}</span></span>
      <ChevronRight size={20} />
    </button>
  );
}

function MarketPreview({ kind, cityId, onAll }: { kind: 'property' | 'item'; cityId: string; onAll: () => void }) {
  const navigate = useNavigate();
  const [list, setList] = useState<MarketListing[] | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      // only this section's posts (Property, or Second-hand with its many groups)
      const fix = lastFix.value;
      const r = await getNearby({ cityId, lat: fix?.lat ?? null, lng: fix?.lng ?? null, radiusKm: 30, categoryId: null, query: '', sort: fix ? 'nearest' : 'newest', limit: 10, kind }).catch(() => ({ items: [] as MarketListing[], total: 0 }));
      if (alive) setList(r.items.filter((l) => !l.kind || l.kind === kind).slice(0, 6));
    })();
    return () => { alive = false; };
  }, [cityId, kind]);
  const isProp = kind === 'property';
  return (
    <section>
      <Head title={isProp ? 'Property' : 'Second-hand'} sub={isProp ? 'Rent, buy, PG and plots' : 'Buy and sell in your city'} action="See all" onAction={onAll} />
      {!list ? <SkRow /> : list.length === 0 ? (
        <Invite
          emoji={isProp ? '🏠' : '♻️'}
          title={isProp ? 'Have a house or shop to rent?' : "Sell what you don't use"}
          body={isProp ? 'Post it free. People near you see it first.' : 'Bikes, mobiles, furniture. Post free, meet near home.'}
          onClick={onAll}
        />
      ) : (
        <div className="mk-hscroll">
          {list.map((l) => (
            <button key={l.id} className={`mk-card flush click hub-card${isProp ? ' wide' : ''}`} onClick={() => navigate(`/market/${l.id}`)}>
              <span className="hub-card-img"><ListingImage url={l.coverUrl} alt={l.title} name={l.categoryName} kind={l.kind} /></span>
              <b className="mk-clamp1">{marketRupees(l.price, l.period)}</b>
              <span className="mk-cap mk-clamp1">{l.title}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
