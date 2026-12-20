// Saved posts + alerts + blocked sellers, compare, the city map and the seller dashboard with boost.
// Same as the app's MarketGrowth screens.
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, BarChart3, Bell, BellRing, Check, Eye, Heart, Rocket, Star, Tag as TagIcon, X } from 'lucide-react';
import { useSession } from '../../store/session';
import {
  attrLabel, attrValue, listingStatusTag, marketRupees, ratingText, trustTemperature,
  type MarketBlocked, type MarketDetail, type MarketListing, type MarketSaved, type MarketSettings, type MarketStat,
} from '../../lib/market';
import {
  createBoostOrder, deleteSavedSearch, getDetail, getFavorites, getMarketSettings, getMyBlocks, getNearby, getSavedSearches, getSellerStats, removeFavorite,
  syncBoost, unblockSeller, verifyBoost,
} from '../../lib/marketApi';
import { openUpiCheckout } from '../../lib/razorpay';
import { Avatar, EmptyState, HeartButton, ListingImage, MarketNav, Notice, PostRow, PriceText, SectionHead, Sheet, Skeleton, Tag, TopBar } from './parts';
import { currentFix } from './location';

const MarketMap = lazy(() => import('./MarketMap'));

// ------------------------------------------------------------------------------------------------ saved

export function MarketSavedPage() {
  const navigate = useNavigate();
  const [posts, setPosts] = useState<MarketListing[]>([]);
  const [searches, setSearches] = useState<MarketSaved[]>([]);
  const [blocked, setBlocked] = useState<MarketBlocked[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    void (async () => {
      try { setPosts(await getFavorites()); setError(null); } catch (e) { setError((e as Error).message); }
      setSearches(await getSavedSearches().catch(() => []));
      setBlocked(await getMyBlocks().catch(() => []));
      setLoading(false);
    })();
  }, [reload]);
  const again = () => setReload((r) => r + 1);
  return (
    <div className="mk" data-testid="market-saved">
      <TopBar title="Saved" onBack={() => navigate('/market')} />
      <div className="mk-wrap mk-stack">
        {error && <Notice text={error} action="Try again" onAction={again} />}
        <SectionHead title="Alerts" sub="We tell you when a new post matches" />
        {!loading && searches.length === 0 && (
          <div className="mk-card mk-row" style={{ gap: 12 }}>
            <Bell size={22} color="var(--mk-ink2)" />
            <span className="mk-sm">Search on the Marketplace home and tap "Alert me". We will send a notification when a new post matches.</span>
          </div>
        )}
        {searches.map((s) => (
          <div key={s.id} className="mk-card tight mk-row" style={{ gap: 12 }}>
            <span className="mk-avatar" style={{ width: 40, height: 40 }}><BellRing size={20} /></span>
            <div className="mk-grow">
              <div className="mk-clamp1" style={{ fontWeight: 600, fontSize: 14 }}>{s.label}</div>
              <div className="mk-cap">{[s.query ? `"${s.query}"` : null, s.maxPrice != null ? `up to ${marketRupees(s.maxPrice)}` : null].filter(Boolean).join(' · ') || 'Any new post'}</div>
            </div>
            <button className="mk-ibtn" aria-label="Remove alert" onClick={() => deleteSavedSearch(s.id).then(again, (e: Error) => setError(e.message))}><X size={20} /></button>
          </div>
        ))}
        <SectionHead title="Saved posts" sub={posts.length ? `${posts.length} saved` : null} />
        {loading ? <><Skeleton height={92} /><Skeleton height={92} /></> : posts.length === 0 ? (
          <EmptyState icon={<Heart size={28} />} title="No saved posts" body="Tap the heart on a post to keep it here." />
        ) : posts.map((l) => (
          <PostRow key={l.id} title={l.title} imageUrl={l.coverUrl} category={l.categoryName} onClick={() => navigate(`/market/${l.id}`)}
            middle={<>
              <PriceText price={l.price} period={l.period} />
              {l.status !== 'live' ? <span><Tag text={l.status === 'sold' ? 'Sold' : 'Not available now'} tone="warn" /></span> : l.locality ? <span className="mk-cap">{l.locality}</span> : null}
            </>}
            end={<HeartButton on onClick={() => removeFavorite(l.id).then(again, (e: Error) => setError(e.message))} />} />
        ))}
        {blocked.length > 0 && (
          <>
            <SectionHead title="Blocked sellers" sub="Their posts are hidden from you" />
            {blocked.map((b) => (
              <div key={b.id} className="mk-card tight mk-row" style={{ gap: 12 }}>
                <Avatar name={b.name} size={36} />
                <span className="mk-grow mk-clamp1" style={{ fontWeight: 600, fontSize: 14 }}>{b.name}</span>
                <button className="mk-btn text" onClick={() => unblockSeller(b.id).then(again, (e: Error) => setError(e.message))}>Unblock</button>
              </div>
            ))}
          </>
        )}
      </div>
      <MarketNav selected="saved" />
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ compare

/** 2 or 3 posts side by side, so every row lines up. The best price and the nearest are marked. */
export function MarketComparePage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const entries = (params.get('ids') ?? '').split(',').filter(Boolean).slice(0, 3).map((e) => {
    const [id, km] = e.split('~');
    return [id, km ? Number(km) : null] as [string, number | null];
  });
  const key = entries.map((e) => e[0]).join(',');
  const distances = Object.fromEntries(entries.filter(([, km]) => km != null && Number.isFinite(km)) as [string, number][]);
  const [rows, setRows] = useState<MarketDetail[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void Promise.all(entries.map(([id]) => getDetail(id).catch((e: Error) => { setError(e.message); return null; })))
      .then((r) => setRows(r.filter((x): x is MarketDetail => !!x)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const r = rows ?? [];
  const cheapest = r.length ? Math.min(...r.map((d) => d.listing.price)) : null;
  const near = Object.entries(distances).sort((a, b) => a[1] - b[1])[0]?.[0];
  const cols = { gridTemplateColumns: `repeat(${Math.max(1, r.length)}, 1fr)` };
  const lines: [string, string[]][] = [
    ['Deposit', r.map((d) => (d.deposit && d.deposit > 0 ? marketRupees(d.deposit) : '—'))],
    ['Distance', r.map((d) => (distances[d.listing.id] != null ? `${distances[d.listing.id]} km` : '—'))],
    ['Place', r.map((d) => d.listing.locality ?? '—')],
    ...(r.some((d) => d.listing.condition) ? [['Condition', r.map((d) => d.listing.condition?.replace(/_/g, ' ') ?? '—')] as [string, string[]]] : []),
    ['Seller', r.map((d) => (d.listing.sellerName ?? 'Seller') + (d.listing.sellerVerified ? ' ✓' : ''))],
    ['Rating', r.map((d) => ratingText(d.sellerRating, d.sellerRatingCount) ?? 'New')],
    ['Trust', r.map((d) => { const t = trustTemperature({ badges: d.badges, hasVideo: d.videoUrl != null, needsConfirmation: d.listing.needsConfirmation }); return `${t.value}° ${t.label}`; })],
    ['Video', r.map((d) => (d.videoUrl ? 'Yes' : 'No'))],
    ...Array.from(new Set(r.flatMap((d) => d.attributes.map(([k]) => k)))).slice(0, 12).map((k) => [
      r.map((d) => d.attrLabels[k]).find(Boolean) ?? attrLabel(k),
      r.map((d) => { const v = d.attributes.find(([kk]) => kk === k)?.[1]; return v ? attrValue(k, v) : '—'; }),
    ] as [string, string[]]),
  ];
  return (
    <div className="mk" data-testid="market-compare">
      <TopBar title="Compare" sub={rows ? `${rows.length} posts` : null} />
      <div className="mk-wrap mk-stack">
        {error && <Notice text={error} />}
        {rows == null ? <div className="mk-row"><div className="mk-grow"><Skeleton height={320} /></div><div className="mk-grow"><Skeleton height={320} /></div></div> : r.length === 0 ? (
          <EmptyState icon={<ArrowLeftRight size={28} />} title="Nothing to compare" body="These posts are not available any more." />
        ) : (
          <div className="mk-card tight">
            <div className="mk-cmp" style={cols}>
              {r.map((d) => (
                <button key={d.listing.id} style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer', color: 'inherit' }} onClick={() => navigate(`/market/${d.listing.id}`)}>
                  <div className="mk-cmp-img"><ListingImage url={d.photos[0] ?? null} name={d.listing.categoryName} kind={d.kind} /></div>
                  <div className="mk-clamp2" style={{ fontWeight: 600, fontSize: 14, marginTop: 6, minHeight: 36 }}>{d.listing.title}</div>
                  <div className="mk-title" style={{ color: d.listing.price === cheapest && r.length > 1 ? 'var(--mk-brand)' : undefined }}>{marketRupees(d.listing.price, d.listing.period)}</div>
                  <div className="mk-stack" style={{ gap: 4, minHeight: 46, marginTop: 4 }}>
                    {d.listing.price === cheapest && r.length > 1 && <span><Tag text="Lowest price" tone="brand" /></span>}
                    {d.listing.id === near && r.length > 1 && <span><Tag text="Nearest" tone="info" /></span>}
                  </div>
                </button>
              ))}
            </div>
            {lines.map(([label, values]) => (
              <div key={label}>
                <div className="mk-divider" />
                <div className="mk-cap" style={{ marginBottom: 4 }}>{label}</div>
                <div className="mk-cmp" style={cols}>{values.map((v, i) => <div key={i} className="mk-sm mk-clamp2" style={{ color: 'var(--mk-ink)' }}>{v}</div>)}</div>
              </div>
            ))}
          </div>
        )}
        <div className="mk-cap" style={{ textAlign: 'center' }}>Tap a photo to open the post and make an offer.</div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ city map

export function MarketMapPage() {
  const navigate = useNavigate();
  const city = useSession((s) => s.selectedCity);
  const [items, setItems] = useState<MarketListing[]>([]);
  const [center, setCenter] = useState<[number, number] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!city?.id) return;
    void (async () => {
      const fix = await currentFix(8000);
      if (fix) setCenter([fix.lat, fix.lng]);
      try {
        const r = await getNearby({ cityId: city.id, lat: fix?.lat ?? null, lng: fix?.lng ?? null, radiusKm: 25, categoryId: null, query: '', sort: fix ? 'nearest' : 'newest', limit: 50 });
        setItems(r.items);
      } catch (e) {
        setError((e as Error).message);
      }
      setLoading(false);
    })();
  }, [city?.id]);
  const pins = items.filter((l) => l.lat != null && l.lng != null && l.lat !== 0).map((l) => ({
    id: l.id, lat: l.lat!, lng: l.lng!, title: l.title, snippet: marketRupees(l.price, l.period), featured: l.featured,
  }));
  const c: [number, number] = center ?? (pins[0] ? [pins[0].lat, pins[0].lng] : [15.77, 76.76]);
  return (
    <div className="mk" data-testid="market-map">
      <TopBar title="City bazaar map" sub={city?.name} onBack={() => navigate('/market')} />
      <div className="mk-wrap mk-stack">
        {loading ? <Skeleton height={340} /> : (
          <Suspense fallback={<Skeleton height={340} />}>
            <MarketMap center={c} pins={pins} height={340} onOpen={(id) => navigate(`/market/${id}`)} />
          </Suspense>
        )}
        <div>
          <h2 className="mk-h2">{pins.length} posts on the map</h2>
          <div className="mk-cap">Tap a pin to see the price. Tap a row to open the post.</div>
        </div>
        {error && <Notice text={error} />}
        {items.map((l) => (
          <PostRow key={l.id} title={l.title} imageUrl={l.coverUrl} category={l.categoryName} onClick={() => navigate(`/market/${l.id}`)}
            middle={<>
              <span className="mk-cap mk-clamp1">{[l.locality, l.distanceKm != null ? `${l.distanceKm} km` : null].filter(Boolean).join(' · ')}</span>
              {l.featured && <span><Tag text="Featured" tone="gold" icon={<Star size={11} fill="currentColor" />} /></span>}
            </>}
            end={<b style={{ fontSize: 14 }}>{marketRupees(l.price, l.period)}</b>} />
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ seller dashboard + boost

export function MarketDashboardPage() {
  const navigate = useNavigate();
  const { selectedCity: city, userPhone, userEmail } = useSession();
  const [stats, setStats] = useState<MarketStat[]>([]);
  const [settings, setSettings] = useState<MarketSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [boostFor, setBoostFor] = useState<MarketStat | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void (async () => {
      if (city?.id) setSettings(await getMarketSettings(city.id).catch(() => null));
      try { setStats(await getSellerStats()); } catch (e) { setError((e as Error).message); }
      setLoading(false);
    })();
  }, [city?.id, reload]);

  const boost = async (s: MarketStat) => {
    setBusy(true);
    try {
      const order = await createBoostOrder(s.listingId);
      const r = await openUpiCheckout({ order, orderNumber: 'Sndmart Boost', phone: userPhone, email: userEmail });
      if (r.kind === 'success') {
        const ok = await verifyBoost(s.listingId, r.orderId, r.paymentId, r.signature).then(() => true, () => false);
        if (!ok) await syncBoost(s.listingId);
        if (ok) { setMessage('Done! Your post is featured now.'); setError(null); setReload((x) => x + 1); }
        else setError('We are confirming your payment. Check again in a minute.');
      } else {
        await syncBoost(s.listingId);
        setError(r.kind === 'error' ? r.message : 'Payment not completed. You can try again.');
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const days = settings?.boostDays ?? 7;
  return (
    <div className="mk" data-testid="market-dashboard">
      <TopBar title="My dashboard" sub="How your posts are doing" />
      <div className="mk-wrap mk-stack">
        {message && <Notice tone="success" text={message} />}
        {error && <Notice text={error} />}
        {!loading && stats.length > 0 && (
          <div className="mk-row" style={{ gap: 10, alignItems: 'stretch' }}>
            {([[<Eye size={18} />, stats.reduce((a, s) => a + s.views7d, 0), 'Views (7 days)'], [<Heart size={18} />, stats.reduce((a, s) => a + s.favourites, 0), 'Saved by'], [<TagIcon size={18} />, stats.reduce((a, s) => a + s.offers, 0), 'Offers']] as [ReactNode, number, string][]).map(([icon, v, label]) => (
              <div key={label} className="mk-card tight mk-grow">
                <span style={{ color: 'var(--mk-ink2)' }}>{icon}</span>
                <div className="mk-h1" style={{ marginTop: 8 }}>{v}</div>
                <div className="mk-cap mk-clamp1">{label}</div>
              </div>
            ))}
          </div>
        )}
        {loading ? <><Skeleton height={120} /><Skeleton height={120} /></> : stats.length === 0 ? (
          <EmptyState icon={<BarChart3 size={28} />} title="No posts yet" body="Post something and see here how many people look at it, save it and send offers." />
        ) : <SectionHead title="Your posts" />}
        {stats.map((s) => {
          const [tag, tone] = listingStatusTag(s.status);
          return (
            <div key={s.listingId} className="mk-card click" onClick={() => navigate(`/market/${s.listingId}`)}>
              <div className="mk-row" style={{ alignItems: 'flex-start' }}>
                <div className="mk-grow"><div className="mk-title mk-clamp2">{s.title}</div><div className="mk-sm">{marketRupees(s.price)}</div></div>
                <div className="mk-stack" style={{ gap: 4, alignItems: 'flex-end' }}>
                  <Tag text={tag} tone={tone} />
                  {s.featured && <Tag text="Featured" tone="gold" icon={<Star size={11} fill="currentColor" />} />}
                </div>
              </div>
              <div className="mk-divider" />
              <div className="mk-chips mk-cap" style={{ gap: 16, color: 'var(--mk-ink)' }}>
                <span>{s.viewsTotal} views · <span style={{ color: 'var(--mk-ink3)' }}>{s.views7d} this week</span></span>
                <span>{s.favourites} saved</span>
                <span>{s.offers} offers{s.offersPending > 0 && <span style={{ color: 'var(--mk-warn)' }}> · {s.offersPending} waiting</span>}</span>
              </div>
              {s.status === 'live' && settings?.boostEnabled && (
                <button className="mk-btn secondary gold block compact" style={{ marginTop: 12 }} disabled={busy} onClick={(e) => { e.stopPropagation(); setBoostFor(s); }}>
                  <Rocket size={16} />{s.featured ? 'Boost again' : 'Boost this post'}
                </button>
              )}
            </div>
          );
        })}
      </div>
      <Sheet open={!!boostFor} onClose={() => setBoostFor(null)} title="Boost this post"
        icon={<span className="mk-avatar mk-tone-gold" style={{ width: 44, height: 44 }}><Rocket size={22} /></span>}
        footer={<><button className="mk-btn secondary" onClick={() => setBoostFor(null)}>Cancel</button>
          <button className="mk-btn primary" onClick={() => { const s = boostFor!; setBoostFor(null); void boost(s); }}>Pay {marketRupees(settings?.boostPrice ?? 0)}</button></>}>
        {[`Shows at the top of the Marketplace for ${days} days`, 'Gets a ⭐ Featured tag', 'The safety checks stay the same'].map((line) => (
          <div key={line} className="mk-row mk-sm" style={{ color: 'var(--mk-ink)' }}><Check size={18} color="var(--mk-brand)" />{line}</div>
        ))}
        <div className="mk-title">Fee: {marketRupees(settings?.boostPrice ?? 0)} for {days} days</div>
      </Sheet>
    </div>
  );
}
