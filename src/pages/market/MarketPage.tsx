import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeftRight, Briefcase, ChartColumn, Check, Heart, Home, MapPinned, Play, Search, Smartphone } from 'lucide-react';
import { useSession } from '../../store/session';
import { EmptyState, ErrorCard, ListSkeleton, PageHeader, toast } from '../../components/ui';
import { errorMessage } from '../../lib/utils';
import { BadgeRow, GoldKey, RadarTag, SafetyTicker, TrustTemp } from '../../components/MarketBits';
import {
  favoriteIds, getCategoryCounts, getMarketCategories, getMarketSettings, nearbyListings, ratingLabel, rupeesText, saveSearch, setFavorite, trustTemperature,
  type MarketCategory, type MarketListing,
} from '../../lib/market';

const QUICK: Record<string, string[]> = { property: ['1 BHK', '2 BHK', '3 BHK', 'Shop'], job: ['Hotel', 'Shop', 'Driver', 'Delivery'] };

export default function MarketPage() {
  const navigate = useNavigate();
  const city = useSession((s) => s.selectedCity);
  const cityId = city?.id ?? null;
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [banner, setBanner] = useState<{ title: string | null; sub: string | null }>({ title: null, sub: null });
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [cats, setCats] = useState<MarketCategory[]>([]);
  const [catId, setCatId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [quick, setQuick] = useState<string | null>(null);
  const [cheap, setCheap] = useState(false);
  const [fix, setFix] = useState<{ lat: number; lng: number } | null>(null);
  const [items, setItems] = useState<MarketListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const userId = useSession((s) => s.userId);
  const [favs, setFavs] = useState<Set<string>>(new Set());
  // 2 or 3 posts picked for "Compare"
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const toggleCompare = (id: string) => setCompareIds((c) => {
    if (c.includes(id)) return c.filter((x) => x !== id);
    if (c.length >= 3) { toast('You can compare up to 3 posts.'); return c; }
    return [...c, id];
  });
  const openCompare = () => {
    const km = compareIds.map((id) => items.find((l) => l.id === id)?.distanceKm ?? '').join(',');
    navigate(`/market/compare?ids=${compareIds.join(',')}${fix ? `&km=${km}` : ''}`);
  };
  useEffect(() => { if (userId) void favoriteIds().then(setFavs); else setFavs(new Set()); }, [userId]);
  const toggleFav = async (id: string) => {
    if (!userId) { toast('Please log in first.'); navigate('/auth'); return; }
    const on = !favs.has(id);
    setFavs((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
    try { await setFavorite(id, on); } catch (e) {
      setFavs((s) => { const n = new Set(s); if (on) n.delete(id); else n.add(id); return n; });
      toast(errorMessage(e, 'Could not save.'));
    }
  };

  useEffect(() => {
    if (!cityId) return;
    void getMarketSettings(cityId).then((s) => { setEnabled(s.enabled); setBanner({ title: s.bannerTitle, sub: s.bannerSubtitle }); });
    void getCategoryCounts(cityId).then(setCounts);
    void getMarketCategories().then((all) => setCats(all.filter((c) => !c.parentId))).catch(() => undefined);
  }, [cityId]);

  const askLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((p) => setFix({ lat: p.coords.latitude, lng: p.coords.longitude }), () => undefined, { timeout: 8000, maximumAge: 120000 });
  };
  useEffect(askLocation, []);

  const search = [text.trim(), quick ?? ''].filter(Boolean).join(' ');
  useEffect(() => {
    if (!cityId || enabled !== true) { if (enabled === false) setLoading(false); return; }
    let cancelled = false;
    setLoading(true); setError(null);
    nearbyListings({ cityId, lat: fix?.lat ?? null, lng: fix?.lng ?? null, categoryId: catId, query: search, sort: cheap ? 'price_low' : fix ? 'nearest' : 'newest' })
      .then((r) => !cancelled && setItems(r))
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [cityId, enabled, catId, search, cheap, fix, tick]);

  // a category with no live post is not shown to buyers (sellers still see every category when they post)
  const shown = cats.filter((c) => counts == null || (counts[c.id] ?? 0) > 0);
  const property = shown.find((c) => /propert/i.test(c.name));
  const jobs = shown.find((c) => /job/i.test(c.name));
  const others = shown.filter((c) => c !== property && c !== jobs);
  const quickWords = catId && catId === property?.id ? QUICK.property : catId && catId === jobs?.id ? QUICK.job : [];
  const filtering = catId != null || search !== '';
  const top = [...items].sort((a, b) => trustTemperature(b).value - trustTemperature(a).value || (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9)).slice(0, 8);
  const showTop = !filtering && !showAll && items.length > 0 && !loading;
  const rest = showTop ? items.filter((l) => !top.some((t) => t.id === l.id)) : items;
  const pick = (id: string) => { setCatId(catId === id ? null : id); setQuick(null); };

  const tiles = useMemo(() => [
    ...(property ? [{ c: property, title: 'Property', sub: 'Houses & shops for rent', icon: <Home size={26} />, tone: 'green' }] : []),
    ...(jobs ? [{ c: jobs, title: 'Jobs', sub: 'Work near you', icon: <Briefcase size={26} />, tone: 'purple' }] : []),
    ...others.map((c, i) => ({ c, title: c.name, sub: c.kind === 'item' ? 'Buy & sell' : 'Near you', icon: <Smartphone size={26} />, tone: ['blue', 'orange', 'pink', 'gold'][i % 4] })),
  ], [property, jobs, others]);

  return (
    <div className="mk-page">
      <PageHeader title="Marketplace" actions={<span><button className="mk-link" onClick={() => navigate('/market/saved')}>♥ Saved</button> <button className="mk-link" onClick={() => navigate('/market/offers')}>My offers</button></span>} />
      {enabled === false ? (
        <div className="content-pad narrow">
          <EmptyState icon={<Home size={32} />} title="Marketplace is coming soon" text={`Houses for rent and local jobs in ${city?.name ?? 'your city'}, from people you can trust. It opens here very soon.`} />
        </div>
      ) : (
        <div className="content-pad narrow stack">
          <section className="mk-banner">
            <span className="mk-banner-pill">🛡️ Sndmart Marketplace</span>
            <h1>{banner.title ?? 'Rent a house. Find a job. Safe and local.'}</h1>
            <p>{banner.sub ?? `Verified sellers${city?.name ? ` in ${city.name}` : ' near you'}. You see the real place before you pay anything.`}</p>
          </section>
          <SafetyTicker />
          <div className="mk-quick">
            <button onClick={() => navigate('/market/map')}><MapPinned size={20} /><span>City map</span></button>
            <button onClick={() => (userId ? navigate('/market/dashboard') : (toast('Please log in first.'), navigate('/auth')))}><ChartColumn size={20} /><span>My dashboard</span></button>
          </div>
          <section className="mk-stage">
            <h2>Buy · Rent · Hire in {city?.name ?? 'your city'}</h2>
            <label className="mk-search"><Search size={18} />
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search a house or a job" aria-label="Search the Marketplace" />
            </label>
            <div className="mk-tiles">
              {tiles.map((t, i) => (
                <button key={t.c.id} className={`mk-tile ${t.tone}${catId === t.c.id ? ' on' : ''}`} style={{ animationDelay: `${i * 0.35}s` }} onClick={() => pick(t.c.id)} aria-pressed={catId === t.c.id}>
                  <span className="mk-tile-icon">{t.c.imageUrl ? <img src={t.c.imageUrl} alt="" /> : t.icon}</span>
                  <b>{t.title}</b><small>{t.sub}</small>
                </button>
              ))}
            </div>
          </section>
          {quickWords.length > 0 && (
            <div className="mk-chips">{quickWords.map((w) => <button key={w} className={quick === w ? 'on' : ''} onClick={() => setQuick(quick === w ? null : w)}>{w}</button>)}</div>
          )}
          {filtering && cityId && (
            <div className="mk-chips">
              <button onClick={() => {
                if (!userId) { toast('Please log in first.'); navigate('/auth'); return; }
                const label = [cats.find((c) => c.id === catId)?.name, search].filter(Boolean).join(' · ');
                saveSearch(cityId, catId, search, label).then(() => toast('Done. We will notify you when a new post matches.')).catch((e) => toast(errorMessage(e, 'Could not save the alert.')));
              }}>🔔 Alert me</button>
            </div>
          )}
          {showTop && (
            <>
              <div className="mk-head">
                <h3>Today's top posts</h3>
                <button className="mk-link" onClick={() => setShowAll(true)}>View all</button>
              </div>
              <div className="mk-toprow">
                {top.map((l) => <div key={l.id} className="mk-topcard"><ListingCard l={l} fav={favs.has(l.id)} onFav={() => void toggleFav(l.id)} onOpen={() => navigate(`/market/${l.id}`)} compared={compareIds.includes(l.id)} onCompare={() => toggleCompare(l.id)} /></div>)}
              </div>
              <div className="mk-splash"><span>🔑</span><span><b>Have a house to rent or a job to give?</b><small>Post it free in 2 minutes in the Sndmart Android app</small></span></div>
            </>
          )}
          {(!showTop || rest.length > 0) && (
            <div className="mk-head">
              <h3>{showAll ? 'All posts' : filtering ? 'Results' : fix ? 'Near you' : 'Latest'}</h3>
              <span>
                {showAll && <button className="mk-link" onClick={() => setShowAll(false)}>Back</button>}
                <button className={`mk-chip${cheap ? ' on' : ''}`} onClick={() => setCheap(!cheap)}>Lowest price first</button>
              </span>
            </div>
          )}
          {!fix && <button className="mk-link small" onClick={askLocation}>Turn on location to see what is near you</button>}
          {error ? <ErrorCard message={error} onRetry={() => setTick(tick + 1)} />
            : loading ? <ListSkeleton count={3} height={250} />
            : items.length === 0 ? <EmptyState icon={<Search size={30} />} title="Nothing here yet" text="Be the first to post! Posting is done in the Sndmart Android app." />
            : rest.map((l) => <ListingCard key={l.id} l={l} fav={favs.has(l.id)} onFav={() => void toggleFav(l.id)} onOpen={() => navigate(`/market/${l.id}`)} compared={compareIds.includes(l.id)} onCompare={() => toggleCompare(l.id)} />)}
          <div className="mk-sell">
            <p><b>Want to sell, rent out or hire?</b><br />Posting needs a live selfie video and your location, so it is done in the Sndmart Android app.</p>
          </div>
          {compareIds.length > 0 && (
            <div className="mk-comparebar" role="region" aria-label="Compare posts">
              <span><b>{compareIds.length} selected</b><small>{compareIds.length < 2 ? 'Pick 1 more post to compare' : 'You can compare up to 3'}</small></span>
              <button className="mk-cb-clear" onClick={() => setCompareIds([])}>Clear</button>
              <button className="mk-cb-go" disabled={compareIds.length < 2} onClick={openCompare}><ArrowLeftRight size={16} /> Compare ({compareIds.length})</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ListingCard({ l, onOpen, fav, onFav, compared, onCompare }: {
  l: MarketListing; onOpen: () => void; fav?: boolean; onFav?: () => void;
  /** Shows a "Compare" switch when given. */
  compared?: boolean; onCompare?: () => void;
}) {
  return (
    <article className="mk-card" onClick={onOpen} role="link" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen()}>
      <div className="mk-photo" style={l.coverUrl ? { backgroundImage: `url(${l.coverUrl})` } : undefined}>
        {l.sellerVerified && <RadarTag />}
        {l.featured && <span className="mk-featured">⭐ Featured</span>}
        {onFav && <button className="mk-heart" aria-label={fav ? 'Remove from saved' : 'Save'} aria-pressed={fav} onClick={(e) => { e.stopPropagation(); onFav(); }}><Heart size={18} fill={fav ? '#e11d48' : 'none'} color={fav ? '#e11d48' : '#fff'} /></button>}
        {l.distanceKm != null && <span className="mk-km">📍 {l.distanceKm} km</span>}
        {l.hasVideo && <span className="mk-play" aria-label="Has video"><Play size={18} fill="#fff" /></span>}
        <b className="mk-price">{rupeesText(l.price, l.period)}</b>
      </div>
      <div className="mk-body">
        <h4>{l.title}</h4>
        <p className="muted small">{[l.locality, l.categoryName].filter(Boolean).join(' · ')}</p>
        <div className="mk-row"><span>{(l.sellerName ?? 'Seller') + (l.sellerVerified ? ' ✓' : '')} {ratingLabel(l.rating, l.ratingCount) && <b className="mk-rate">{ratingLabel(l.rating, l.ratingCount)}</b>}</span><TrustTemp listing={l} /></div>
        <BadgeRow badges={l.badges} />
        {onCompare && (
          <button className={`mk-cmp${compared ? ' on' : ''}`} role="checkbox" aria-checked={!!compared} onClick={(e) => { e.stopPropagation(); onCompare(); }}>
            {compared ? <Check size={15} /> : <ArrowLeftRight size={15} />} {compared ? 'Added to compare' : 'Compare'}
          </button>
        )}
        <GoldKey onClick={onOpen} />
      </div>
    </article>
  );
}
