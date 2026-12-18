import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPinned, Star } from 'lucide-react';
import { useSession } from '../../store/session';
import { EmptyState, ErrorCard, ListSkeleton, PageHeader } from '../../components/ui';
import { MarketPinsMap } from '../../components/MapView';
import { getMarketSettings, nearbyListings, rupeesText, type MarketListing } from '../../lib/market';
import { errorMessage } from '../../lib/utils';

// Live city map: every post near you as a price bubble. Same server call as the Marketplace home.
// Tap a bubble to find the post in the list, tap a row to open the post.

const SINDHANUR: [number, number] = [15.77, 76.76];

export default function MarketMapPage() {
  const navigate = useNavigate();
  const city = useSession((s) => s.selectedCity);
  const cityId = city?.id ?? null;
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [fix, setFix] = useState<{ lat: number; lng: number } | null>(null);
  const [items, setItems] = useState<MarketListing[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const rows = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((p) => setFix({ lat: p.coords.latitude, lng: p.coords.longitude }), () => undefined, { timeout: 8000, maximumAge: 120000 });
  }, []);

  useEffect(() => {
    if (!cityId) return;
    void getMarketSettings(cityId).then((s) => setEnabled(s.enabled)).catch(() => setEnabled(false));
  }, [cityId]);

  useEffect(() => {
    if (!cityId || enabled !== true) return;
    let cancelled = false;
    setError(null);
    nearbyListings({ cityId, lat: fix?.lat ?? null, lng: fix?.lng ?? null, categoryId: null, query: '', sort: fix ? 'nearest' : 'newest' })
      .then((r) => !cancelled && setItems(r))
      .catch((e) => !cancelled && setError(errorMessage(e, 'Could not load the map.')));
    return () => { cancelled = true; };
  }, [cityId, enabled, fix, tick]);

  const pins = useMemo(() => (items ?? [])
    .filter((l) => l.lat != null && l.lng != null && l.lat !== 0 && l.lng !== 0)
    .map((l) => ({ id: l.id, lat: l.lat as number, lng: l.lng as number, label: rupeesText(l.price, l.period), title: l.title, featured: !!l.featured })), [items]);

  const center: [number, number] = fix ? [fix.lat, fix.lng]
    : pins[0] ? [pins[0].lat, pins[0].lng]
    : city?.center_lat && city?.center_lng ? [city.center_lat, city.center_lng] : SINDHANUR;

  const pick = (id: string) => {
    setSelected(id);
    rows.current[id]?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
  };

  return (
    <div className="mk-page">
      <PageHeader title="City bazaar map" subtitle={city?.name} />
      <div className="content-pad narrow stack">
        {enabled === false ? (
          <EmptyState icon={<MapPinned size={32} />} title="Marketplace is coming soon" text={`The map opens when the Marketplace starts in ${city?.name ?? 'your city'}.`} />
        ) : error ? (
          <ErrorCard message={error} onRetry={() => setTick(tick + 1)} />
        ) : items == null ? (
          <><div className="map-box mk-mapbig" /><ListSkeleton count={3} height={84} /></>
        ) : (
          <>
            <MarketPinsMap pins={pins} center={center} selected={selected} onSelect={pick} height={Math.max(280, Math.min(460, Math.round(window.innerHeight * 0.5)))} />
            <div>
              <h3 className="mk-maptitle">{pins.length} {pins.length === 1 ? 'post' : 'posts'} on the map</h3>
              <p className="muted small">Tap a price on the map to find the post. Tap a row to open it.{!fix && ' Turn on location to see the nearest first.'}</p>
            </div>
            {items.length === 0 ? (
              <EmptyState icon={<MapPinned size={30} />} title="No posts yet" text="New houses, jobs and items near you will show here." />
            ) : items.map((l) => (
              <article
                key={l.id}
                ref={(el) => { rows.current[l.id] = el; }}
                className={`mk-maprow${selected === l.id ? ' on' : ''}`}
                role="link" tabIndex={0}
                onClick={() => navigate(`/market/${l.id}`)}
                onKeyDown={(e) => e.key === 'Enter' && navigate(`/market/${l.id}`)}
                onMouseEnter={() => setSelected(l.id)}
                onFocus={() => setSelected(l.id)}
              >
                <span className="mk-maprow-img" style={l.coverUrl ? { backgroundImage: `url(${l.coverUrl})` } : undefined} />
                <span className="mk-maprow-text">
                  <b>{l.title}</b>
                  <small>{[l.locality, l.distanceKm != null ? `${l.distanceKm} km` : null].filter(Boolean).join(' · ') || l.categoryName}</small>
                  {l.featured && <span className="mk-featured small"><Star size={11} fill="currentColor" /> Featured</span>}
                  {(l.lat == null || l.lat === 0) && <small className="muted">No map location</small>}
                </span>
                <b className="mk-maprow-price">{rupeesText(l.price, l.period)}</b>
              </article>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
