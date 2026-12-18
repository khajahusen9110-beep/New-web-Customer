import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, Home, Play, Search, Smartphone } from 'lucide-react';
import { useSession } from '../../store/session';
import { EmptyState, ErrorCard, ListSkeleton, PageHeader } from '../../components/ui';
import { BadgeRow, GoldKey, RadarTag, SafetyTicker, TrustTemp } from '../../components/MarketBits';
import {
  getMarketCategories, getMarketSettings, nearbyListings, rupeesText,
  type MarketCategory, type MarketListing,
} from '../../lib/market';

const QUICK: Record<string, string[]> = { property: ['1 BHK', '2 BHK', '3 BHK', 'Shop'], job: ['Hotel', 'Shop', 'Driver', 'Delivery'] };

export default function MarketPage() {
  const navigate = useNavigate();
  const city = useSession((s) => s.selectedCity);
  const cityId = city?.id ?? null;
  const [enabled, setEnabled] = useState<boolean | null>(null);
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

  useEffect(() => {
    if (!cityId) return;
    void getMarketSettings(cityId).then((s) => setEnabled(s.enabled));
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

  const property = cats.find((c) => /propert/i.test(c.name));
  const jobs = cats.find((c) => /job/i.test(c.name));
  const others = cats.filter((c) => c !== property && c !== jobs);
  const quickWords = catId && catId === property?.id ? QUICK.property : catId && catId === jobs?.id ? QUICK.job : [];
  const pick = (id: string) => { setCatId(catId === id ? null : id); setQuick(null); };

  const tiles = useMemo(() => [
    ...(property ? [{ c: property, title: 'Property', sub: 'Houses & shops for rent', icon: <Home size={26} />, tone: 'green' }] : []),
    ...(jobs ? [{ c: jobs, title: 'Jobs', sub: 'Work near you', icon: <Briefcase size={26} />, tone: 'purple' }] : []),
    ...others.map((c, i) => ({ c, title: c.name, sub: c.kind === 'item' ? 'Buy & sell' : 'Near you', icon: <Smartphone size={26} />, tone: ['blue', 'orange', 'pink', 'gold'][i % 4] })),
  ], [property, jobs, others]);

  return (
    <div className="mk-page">
      <PageHeader title="Marketplace" actions={<button className="mk-link" onClick={() => navigate('/market/offers')}>My offers</button>} />
      {enabled === false ? (
        <div className="content-pad narrow">
          <EmptyState icon={<Home size={32} />} title="Marketplace is coming soon" text={`Houses for rent and local jobs in ${city?.name ?? 'your city'}, from people you can trust. It opens here very soon.`} />
        </div>
      ) : (
        <div className="content-pad narrow stack">
          <SafetyTicker />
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
          <div className="mk-head">
            <h3>{fix ? 'Near you' : 'Latest'}</h3>
            <button className={`mk-chip${cheap ? ' on' : ''}`} onClick={() => setCheap(!cheap)}>Lowest price first</button>
          </div>
          {!fix && <button className="mk-link small" onClick={askLocation}>Turn on location to see what is near you</button>}
          {error ? <ErrorCard message={error} onRetry={() => setTick(tick + 1)} />
            : loading ? <ListSkeleton count={3} height={250} />
            : items.length === 0 ? <EmptyState icon={<Search size={30} />} title="Nothing here yet" text="Be the first to post! Posting is done in the Sndmart Android app." />
            : items.map((l) => <ListingCard key={l.id} l={l} onOpen={() => navigate(`/market/${l.id}`)} />)}
          <div className="mk-sell">
            <p><b>Want to sell, rent out or hire?</b><br />Posting needs a live selfie video and your location, so it is done in the Sndmart Android app.</p>
          </div>
        </div>
      )}
    </div>
  );
}

function ListingCard({ l, onOpen }: { l: MarketListing; onOpen: () => void }) {
  return (
    <article className="mk-card" onClick={onOpen} role="link" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen()}>
      <div className="mk-photo" style={l.coverUrl ? { backgroundImage: `url(${l.coverUrl})` } : undefined}>
        {l.sellerVerified && <RadarTag />}
        {l.distanceKm != null && <span className="mk-km">📍 {l.distanceKm} km</span>}
        {l.hasVideo && <span className="mk-play" aria-label="Has video"><Play size={18} fill="#fff" /></span>}
        <b className="mk-price">{rupeesText(l.price, l.period)}</b>
      </div>
      <div className="mk-body">
        <h4>{l.title}</h4>
        <p className="muted small">{[l.locality, l.categoryName].filter(Boolean).join(' · ')}</p>
        <div className="mk-row"><span>{(l.sellerName ?? 'Seller') + (l.sellerVerified ? ' ✓' : '')}</span><TrustTemp listing={l} /></div>
        <BadgeRow badges={l.badges} />
        <GoldKey onClick={onOpen} />
      </div>
    </article>
  );
}
