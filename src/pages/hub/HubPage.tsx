// The all-in-one home: one search over everything, the section tiles, offers, "For you" and a short look at each
// section. Tapping a tile opens that section in full. Same screen as the Android app's HubHomeScreen.
// Each preview loads on its own, so a slow section never holds up the rest.
import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Bell, ChevronDown, ChevronRight, MapPin, Mic, RotateCcw, Search, User } from 'lucide-react';
import { useSession } from '../../store/session';
import { getOrders, getPromoBanners, getVendorNames, getHotels } from '../../lib/repository';
import { getStoresConfig, getCustomerLocation, listStores, type StoreListItem } from '../../lib/stores';
import { getHelperConfig } from '../../lib/helper';
import { isStoreVendor } from '../../lib/storeVendor';
import { getCategories, getMarketSettings, getMyApplications, getNearby } from '../../lib/marketApi';
import { distanceText, marketRupees, type MarketApplication, type MarketListing } from '../../lib/market';
import { getGovtJobs, getHubTilePhotos, getJobTypes, fmtDay, type GovtJob } from '../../lib/sections';
import { tilePhotoKey } from '../../lib/hubTiles';
import { isDealsEnabled } from '../../lib/deals';
import type { PromoBanner, Vendor } from '../../lib/types';
import { ListingImage, Tag } from '../market/parts';
import { lastFix } from '../market/location';
import '../../market.css';
import './hub.css';

type Section = 'food' | 'stores' | 'jobs' | 'property' | 'second' | 'helper' | 'deals';

interface Tiles { food: boolean; stores: boolean; storesAreShops: boolean; market: boolean; helper: boolean; deals?: boolean }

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
  const [tiles, setTiles] = useState<Tiles>({ food: mode !== 'grocery_only', stores: mode !== 'food_only', storesAreShops: false, market: true, helper: false });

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
      isDealsEnabled().catch(() => false),
    ]).then(([s, h, m, d]) => {
      if (!alive) return;
      setTiles({
        food: mode !== 'grocery_only',
        stores: mode !== 'food_only',
        storesAreShops: !!s?.stores_enabled,
        market: m?.enabled ?? true,
        helper: !!h?.enabled,
        deals: !!d,
      });
    });
    return () => { alive = false; };
  }, [cityId, mode]);

  const open = (s: Section) => {
    switch (s) {
      // from=hub: the section opens on its own, without the old Grocery/Food tabs, and its back arrow comes home
      case 'food': return navigate('/home?mode=hotels&from=hub');
      case 'stores': return navigate(tiles.storesAreShops ? '/stores?from=hub' : '/home?mode=grocery&from=hub');
      case 'jobs': return navigate('/jobs');
      case 'property': return navigate('/market/s/property');
      case 'second': return navigate('/market/s/item');
      case 'helper': return navigate('/helper');
      case 'deals': return navigate('/deals');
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
          <span className="mk-grow mk-clamp1">Search food, shops, jobs, homes</span>
          <Mic size={20} className="hub-mic" />
        </button>

        <SectionGrid tiles={tiles} photos={photos} onOpen={open} />
        <div className="hub-soon"><b>Coming soon</b><span>💊 Medicine · 🛺 Pickup &amp; Drop · 🌾 Kisan</span></div>

        <Offers cityId={cityId} onOpen={(b) => (b.link_type === 'hotel' && b.link_value ? navigate(`/hotel/${b.link_value}`) : open(b.placement === 'food' ? 'food' : 'stores'))} onWelcome={() => open('food')} />
        {userId && <ForYou userId={userId} />}
        {tiles.food && cityId && <FoodPreview cityId={cityId} onAll={() => open('food')} />}
        {tiles.stores && tiles.storesAreShops && cityId && <StoresPreview cityId={cityId} userId={userId} onAll={() => open('stores')} />}
        {tiles.market && cityId && (
          <>
            <JobsPreview cityId={cityId} onAll={() => open('jobs')} />
            <MarketPreview kind="property" cityId={cityId} onAll={() => open('property')} />
            <MarketPreview kind="item" cityId={cityId} onAll={() => open('second')} />
          </>
        )}
        <p className="hub-foot">Sndmart · made for {city?.name ?? 'your city'}</p>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------- tiles

function SectionGrid({ tiles, photos, onOpen }: { tiles: Tiles; photos: Record<string, string>; onOpen: (s: Section) => void }) {
  const list: { s: Section; emoji: string; title: string; sub: string; bg: string; tag?: string }[] = [];
  if (tiles.food) list.push({ s: 'food', emoji: '🍛', title: 'Food', sub: 'Hotels near you', bg: '#ffe6dc' });
  if (tiles.stores) list.push({ s: 'stores', emoji: '🛒', title: tiles.storesAreShops ? 'Stores' : 'Grocery', sub: 'Kirana, sabzi', bg: '#e3f5e8' });
  if (tiles.market) {
    list.push({ s: 'jobs', emoji: '💼', title: 'Jobs', sub: 'Work near you', bg: '#ddeffc', tag: 'NEW' });
    list.push({ s: 'property', emoji: '🏠', title: 'Property', sub: 'Rent, PG, plots', bg: '#fff2d6' });
    list.push({ s: 'second', emoji: '♻️', title: 'Second-hand', sub: 'Buy & sell', bg: '#e9e3ff' });
  }
  if (tiles.helper) list.push({ s: 'helper', emoji: '🧰', title: 'Helper', sub: 'Quick help', bg: '#e0e2ec' });
  // Online Deals (Ajio, Myntra, boAt ...): shows only once the team switches Deals on in City Admin
  if (tiles.deals) list.push({ s: 'deals', emoji: '🏷️', title: 'Deals', sub: 'Online sale', bg: '#fde4ef' });
  return (
    <div className="hub-grid">
      {list.map((t) => (
        <button key={t.s} className="hub-tile" onClick={() => onOpen(t.s)} data-testid={`hub-tile-${t.s}`}>
          <span className="hub-tile-ic" style={{ background: t.bg }}>
            {t.emoji}
            {photos[tilePhotoKey(t.s)] && (
              <img className="hub-tile-photo" src={photos[tilePhotoKey(t.s)]} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            )}
            {t.tag && <i className="hub-new">{t.tag}</i>}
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
        <b>Food, shops, jobs and homes near you</b>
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
  const [app, setApp] = useState<MarketApplication | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const [orders, apps] = await Promise.all([getOrders(userId, 15).catch(() => []), getMyApplications().catch(() => [] as MarketApplication[])]);
      const seen = new Set<string>();
      const last = orders.filter((o) => o.status === 'delivered' && o.vendor_id && (seen.has(o.vendor_id) ? false : (seen.add(o.vendor_id), true))).slice(0, 3);
      const names = last.length ? await getVendorNames(last.map((o) => o.vendor_id as string)).catch(() => ({} as Record<string, string>)) : {};
      const rows = await Promise.all(last.map(async (o) => ({ vendorId: o.vendor_id as string, name: names[o.vendor_id as string] ?? '', isStore: await isStoreVendor(o.vendor_id).catch(() => false), total: o.total_amount })));
      if (!alive) return;
      setReorders(rows.filter((r) => r.name));
      setApp(apps.find((a) => a.status !== 'withdrawn' && a.listingStatus === 'live') ?? null);
    })();
    return () => { alive = false; };
  }, [userId]);
  if (!reorders.length && !app) return null;
  return (
    <section>
      <Head title="For you" sub="Based on what you use most" />
      {reorders.length > 0 && (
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
      )}
      {app && (
        <button className="mk-card tight click hub-app" onClick={() => navigate('/market/offers?tab=applications')}>
          <span className="hub-sq sm" style={{ background: '#ddeffc' }}>💼</span>
          <span className="mk-grow">
            <b className="mk-clamp1">{app.title}{app.employerName ? ` at ${app.employerName}` : ''}</b>
            <span className="mk-cap">{applicationWords(app.status)}</span>
          </span>
          <ChevronRight size={20} />
        </button>
      )}
    </section>
  );
}

const applicationWords = (s: string) =>
  s === 'shortlisted' ? 'You are shortlisted. Their number is in My applications.'
    : s === 'hired' ? 'You are hired. Their number is in My applications.'
    : s === 'rejected' ? 'Not picked this time'
    : s === 'seen' || s === 'viewed' ? 'Your application was seen' : 'Application sent';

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

function JobsPreview({ cityId, onAll }: { cityId: string; onAll: () => void }) {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<{ items: MarketListing[]; total: number } | null>(null);
  const [govt, setGovt] = useState<GovtJob[]>([]);
  const [types, setTypes] = useState<Record<string, string>>({});
  useEffect(() => {
    let alive = true;
    void (async () => {
      const [cats, t, g] = await Promise.all([getCategories().catch(() => []), getJobTypes(), getGovtJobs(cityId).catch(() => [] as GovtJob[])]);
      const parent = cats.find((c) => !c.parentId && c.kind === 'job');
      const fix = lastFix.value;
      const r = parent ? await getNearby({ cityId, lat: fix?.lat ?? null, lng: fix?.lng ?? null, radiusKm: 30, categoryId: parent.id, query: '', sort: fix ? 'nearest' : 'newest', limit: 10 }).catch(() => ({ items: [], total: 0 })) : { items: [], total: 0 };
      if (!alive) return;
      setTypes(t); setGovt(g); setJobs({ items: r.items.slice(0, 2), total: r.total });
    })();
    return () => { alive = false; };
  }, [cityId]);
  if (jobs && jobs.items.length === 0 && govt.length === 0) {
    return (
      <section>
        <Head title="Jobs near you" action="Open" onAction={onAll} />
        <Invite emoji="💼" title="Need workers? Post a job free" body="Local work, shop jobs and government jobs, all in Jobs." onClick={onAll} />
      </section>
    );
  }
  return (
    <section>
      <Head title="Jobs near you" sub={jobs && jobs.total > 0 ? `${jobs.total} posts in your city` : null} action="See all" onAction={onAll} />
      {!jobs ? <SkRow /> : (
        <div className="mk-card flush hub-jobs">
          {jobs.items.map((l) => {
            const local = !!l.categoryId && types[l.categoryId] === 'local';
            return (
              <JobRow key={l.id} emoji={local ? '🧱' : '🧾'} bg={local ? '#fff2d6' : '#ddeffc'} title={l.title} pay={marketRupees(l.price, l.period)}
                meta={[l.locality, l.distanceKm != null ? distanceText(l.distanceKm) : null].filter(Boolean).join(' · ')}
                tag={<Tag text={local ? 'Local work' : 'Private'} tone={local ? 'warn' : 'info'} />} onClick={() => navigate(`/market/${l.id}`)} />
            );
          })}
          {govt[0] && (
            <JobRow emoji="🏛️" bg="#e3f5e8" title={govt[0].title} pay={`Last date ${fmtDay(govt[0].lastDate, false)}`} meta={govt[0].department}
              tag={<Tag text="Government" tone="success" />} onClick={() => navigate('/jobs?tab=government')} />
          )}
        </div>
      )}
    </section>
  );
}

function JobRow({ emoji, bg, title, pay, meta, tag, onClick }: { emoji: string; bg: string; title: string; pay: string; meta: string; tag: ReactNode; onClick: () => void }) {
  return (
    <button className="hub-job" onClick={onClick}>
      <span className="hub-sq sm" style={{ background: bg }}>{emoji}</span>
      <span className="mk-grow">
        <b className="mk-clamp1">{title}</b>
        <span className="mk-cap mk-clamp1"><em>{pay}</em>{meta ? ` · ${meta}` : ''}</span>
      </span>
      {tag}
    </button>
  );
}

function MarketPreview({ kind, cityId, onAll }: { kind: 'property' | 'item'; cityId: string; onAll: () => void }) {
  const navigate = useNavigate();
  const [list, setList] = useState<MarketListing[] | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const cats = await getCategories().catch(() => []);
      // Property has one main category; Second-hand has several (vehicles, mobiles, furniture...)
      const parents = cats.filter((c) => !c.parentId && c.kind === kind);
      const parent = parents.length === 1 ? parents[0] : null;
      const fix = lastFix.value;
      const r = await getNearby({ cityId, lat: fix?.lat ?? null, lng: fix?.lng ?? null, radiusKm: 30, categoryId: parent?.id ?? null, query: '', sort: fix ? 'nearest' : 'newest', limit: parent ? 10 : 30 }).catch(() => ({ items: [] as MarketListing[], total: 0 }));
      if (alive) setList(r.items.filter((l) => l.kind === kind).slice(0, 6));
    })();
    return () => { alive = false; };
  }, [cityId, kind]);
  const isProp = kind === 'property';
  return (
    <section>
      <Head title={isProp ? 'Property' : 'Second-hand'} sub={isProp ? 'Rent, PG, plots and houses' : 'Buy and sell in your city'} action="See all" onAction={onAll} />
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
