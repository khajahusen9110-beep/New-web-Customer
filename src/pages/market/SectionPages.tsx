// Property and Second-hand: each has its own page, opened from its tile on the home (/market/s/property, /market/s/item).
// Same pages as the Android app's PropertyScreen and SecondHandScreen.
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Heart, Home, LocateFixed, Map as MapIcon, MapPin, Play, Plus, Search, SearchX, SlidersHorizontal, Store, X } from 'lucide-react';
import { useSession } from '../../store/session';
import { getCurrentPosition } from '../../lib/geo';
import { distanceText, emptyFilter, filterCount, phoneNote, serverSort, type MarketCategory, type MarketFilter, type MarketListing, type MarketSettings } from '../../lib/market';
import { getCategories, getCategoryCounts, getMarketSettings, getNearby } from '../../lib/marketApi';
import {
  SECOND_HAND_QUICK, chipOn, itemFacts, lakhPrice, postedAgo, posterOf, propertyEmoji, propertyFacts, propertyLabel, propertyQuickChips,
  secondHandEmoji, secondHandLabel, toggleChip, type QuickChip,
} from '../../lib/marketSections';
import { toast } from '../../components/ui';
import { EmptyState, FilterSheet, HeartButton, ListingImage, Notice, PriceText, SafetySheet, SafetyStrip, Skeleton, Tag, TopBar, useFavorites } from './parts';
import { lastFix, type Fix } from './location';

const PAGE = 30;

/** What a section page loads: settings, its categories, and its posts near you. */
function useSection(kind: 'item' | 'property', categoryId: string | null, query: string, filter: MarketFilter) {
  const city = useSession((s) => s.selectedCity);
  const [settings, setSettings] = useState<MarketSettings | null>(null);
  const [cats, setCats] = useState<MarketCategory[]>([]);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [fix, setFix] = useState<Fix | null>(lastFix.value);
  const [items, setItems] = useState<MarketListing[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  const askLocation = () =>
    getCurrentPosition()
      .then((c) => { const f = { lat: c.lat, lng: c.lng }; lastFix.value = f; setFix(f); })
      .catch(() => toast('Location is off. Allow location for this site in your browser.'));

  useEffect(() => {
    const id = city?.id;
    if (!id) return;
    getMarketSettings(id).then(setSettings).catch(() => setSettings({ enabled: false } as MarketSettings));
    void getCategoryCounts(id).then(setCounts);
    getCategories().then((all) => setCats(all.filter((c) => c.kind === kind))).catch(() => undefined);
    if (!lastFix.value) {
      void navigator.permissions?.query({ name: 'geolocation' as PermissionName }).then((p) => { if (p.state === 'granted') void askLocation(); }).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city?.id, kind]);

  const args = (offset: number) => ({
    cityId: city?.id ?? '', lat: fix?.lat ?? null, lng: fix?.lng ?? null, radiusKm: filter.radiusKm, categoryId, query,
    sort: serverSort(filter, fix != null), offset, limit: PAGE, filter, kind,
  });

  useEffect(() => {
    if (!city?.id || !settings) return;
    if (!settings.enabled) { setLoading(false); return; }
    let cancelled = false;
    setLoading(true);
    setError(null);
    getNearby(args(0))
      .then((r) => { if (!cancelled) { setItems(r.items); setTotal(Math.max(r.total, r.items.length)); } })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city?.id, settings, categoryId, query, filter, fix, reload, kind]);

  const loadMore = () => {
    if (more || items.length >= total) return;
    setMore(true);
    getNearby(args(items.length))
      .then((r) => { setItems((now) => { const seen = new Set(now.map((l) => l.id)); return [...now, ...r.items.filter((l) => !seen.has(l.id))]; }); if (!r.items.length) setTotal(items.length); })
      .catch((e: Error) => toast(e.message))
      .finally(() => setMore(false));
  };

  return { city, settings, cats, counts, fix, items, total, loading, more, error, askLocation, loadMore, retry: () => setReload((r) => r + 1) };
}

function SearchBox({ value, onChange, hint, onSearch, onClear }: { value: string; onChange: (v: string) => void; hint: string; onSearch: () => void; onClear: () => void }) {
  return (
    <form className="mk-search" onSubmit={(e) => { e.preventDefault(); onSearch(); }}>
      <Search size={20} color="var(--mk-ink2)" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={hint} aria-label={hint} enterKeyHint="search" />
      {value && <button type="button" className="mk-ibtn" aria-label="Clear search" onClick={onClear}><X size={18} /></button>}
    </form>
  );
}

function Tile({ emoji, label, imageUrl, on, count, onClick }: { emoji: string; label: string; imageUrl?: string | null; on: boolean; count?: number | null; onClick: () => void }) {
  return (
    <button className={`sc-tile${on ? ' on' : ''}`} onClick={onClick} aria-pressed={on}>
      <span className="sc-tile-pic">{imageUrl ? <img src={imageUrl} alt="" /> : <span aria-hidden>{emoji}</span>}</span>
      <span className="sc-tile-label">{label}</span>
      {count ? <span className="sc-tile-count">{count}</span> : null}
    </button>
  );
}

function Chips({ filter, chips, onFilter, onFilters, clear }: { filter: MarketFilter; chips: QuickChip[]; onFilter: (f: MarketFilter) => void; onFilters: () => void; clear: (() => void) | null }) {
  const n = filterCount(filter);
  return (
    <div className="mk-hscroll">
      <button className={`mk-pill${n > 0 ? ' on' : ''}`} onClick={onFilters}><SlidersHorizontal size={15} />{n > 0 ? `Filters · ${n}` : 'Filters'}</button>
      {chips.map((q) => <button key={q.label} className={`mk-pill${chipOn(q, filter) ? ' on' : ''}`} onClick={() => onFilter(toggleChip(q, filter))}>{q.label}</button>)}
      {clear && <button className="mk-pill" onClick={clear}><X size={15} />Clear</button>}
    </div>
  );
}

function SellInvite({ emoji, title, body, button, section, onSell }: { emoji: string; title: string; body: string; button: string; section: string; onSell: () => void }) {
  return (
    <div className="mk-card" data-testid="section-invite">
      <div className="mk-row" style={{ gap: 12 }}>
        <span style={{ fontSize: 34 }} aria-hidden>{emoji}</span>
        <div className="mk-grow"><h2 className="mk-h2">{title}</h2><div className="mk-sm">{body}</div></div>
      </div>
      <button className="mk-btn primary block" style={{ marginTop: 14 }} onClick={onSell}><Plus size={20} />{button}</button>
      <div className="mk-cap" style={{ marginTop: 6 }}>Every post is checked by Sndmart. {phoneNote(section)}</div>
    </div>
  );
}

function ComingSoon({ title, icon, body }: { title: string; icon: ReactNode; body: string }) {
  return <div className="mk-wrap"><EmptyState icon={icon} title={title} body={body} /></div>;
}

// ================================================================================================ Second-hand

export function SecondHandPage() {
  const navigate = useNavigate();
  const { isLoggedIn } = useSession();
  const favs = useFavorites();
  const [group, setGroup] = useState<string | null>(null);
  const [type, setType] = useState<string | null>(null);
  const [typing, setTyping] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<MarketFilter>(emptyFilter);
  const [showFilters, setShowFilters] = useState(false);
  const [showSafety, setShowSafety] = useState(false);
  const s = useSection('item', type ?? group, query, filter);

  const sell = () => navigate(isLoggedIn ? '/market/sell?section=item&auto=1' : '/auth');
  const groups = s.cats.filter((c) => !c.parentId);
  const types = s.cats.filter((c) => c.parentId && c.parentId === group);
  const picked = s.cats.find((c) => c.id === (type ?? group));
  const filtering = group != null || query !== '' || filterCount(filter) > 0;
  const clearAll = () => { setGroup(null); setType(null); setTyping(''); setQuery(''); setFilter(emptyFilter()); };

  if (s.settings && !s.settings.enabled) {
    return <div className="mk"><TopBar title="Second-hand" sub={s.city?.name} onBack={() => navigate('/')} />
      <ComingSoon title="Second-hand is coming soon" icon={<Store size={28} />} body={`Buy and sell bikes, mobiles, furniture and more in ${s.city?.name ?? 'your city'}. It opens here very soon.`} /></div>;
  }
  return (
    <div className="mk" data-testid="second-hand">
      <TopBar title="Second-hand" sub={s.city?.name} onBack={() => navigate('/')}
        actions={<button className="mk-ibtn" aria-label="Saved" onClick={() => navigate(isLoggedIn ? '/market/saved' : '/auth')}><Heart size={22} /></button>} />
      <div className="mk-wrap mk-stack lg">
        <SearchBox value={typing} onChange={setTyping} hint="Search bikes, mobiles, sofa..." onSearch={() => setQuery(typing.trim())} onClear={() => { setTyping(''); setQuery(''); }} />
        {groups.length > 0 && (
          <div className="sc-grid4">
            {groups.map((c) => (
              <Tile key={c.id} emoji={secondHandEmoji(c.slug, c.name)} label={secondHandLabel(c.slug, c.name)} imageUrl={c.imageUrl} on={group === c.id} count={s.counts?.[c.id]}
                onClick={() => { setGroup(group === c.id ? null : c.id); setType(null); setFilter({ ...filter, attrs: {} }); }} />
            ))}
          </div>
        )}
        {types.length > 0 && (
          <div className="mk-hscroll" style={{ marginTop: -8 }}>
            <button className={`mk-pill${type == null ? ' on' : ''}`} onClick={() => { setType(null); setFilter({ ...filter, attrs: {} }); }}>All</button>
            {types.map((c) => <button key={c.id} className={`mk-pill${type === c.id ? ' on' : ''}`} onClick={() => { setType(type === c.id ? null : c.id); setFilter({ ...filter, attrs: {} }); }}>{secondHandEmoji(c.slug, c.name)} {c.name}</button>)}
          </div>
        )}
        <SafetyStrip offers onTips={() => setShowSafety(true)} />

        <div className="mk-stack" style={{ gap: 10 }}>
          <div>
            <h2 className="mk-h2">{query ? 'Results' : picked ? secondHandLabel(picked.slug, picked.name) : 'Fresh near you'}</h2>
            {!s.loading && <div className="mk-cap mk-clamp1">
              {s.items.length === 0 ? 'No items yet' : `${s.total} ${s.total === 1 ? 'item' : 'items'}${s.fix && filter.sort === 'auto' ? ', closest first' : ''}`}{query ? ` for "${query}"` : ''}
            </div>}
          </div>
          <Chips filter={filter} chips={SECOND_HAND_QUICK} onFilter={setFilter} onFilters={() => setShowFilters(true)} clear={filtering ? clearAll : null} />
          {!s.fix && <Notice tone="info" icon={<LocateFixed size={18} />} text="Turn on location to see what is near you." action="Turn on" onAction={s.askLocation} />}
        </div>

        {s.error && <Notice text={s.error} action="Try again" onAction={s.retry} />}
        {s.loading ? (
          <div className="sc-grid2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} height={240} />)}</div>
        ) : s.items.length === 0 && !s.error ? (
          filtering
            ? <EmptyState icon={<SearchX size={28} />} title="Nothing matches yet" body="Try another word or group. New things are posted every day." action="Show everything" onAction={clearAll} />
            : <SellInvite emoji="♻️" title="Sell what you don't use" body="Bikes, mobiles, furniture, farm tools. Post free and meet buyers near your home." button="Sell something" section="item" onSell={sell} />
        ) : (
          <>
            <div className="sc-grid2">
              {s.items.map((l) => <ItemCard key={l.id} l={l} fav={favs.has(l.id)} onFav={() => (isLoggedIn ? favs.toggle(l.id) : navigate('/auth'))} onOpen={() => navigate(`/market/${l.id}`)} />)}
            </div>
            {s.items.length < s.total && <button className="mk-btn secondary block" disabled={s.more} onClick={s.loadMore}>{s.more ? 'Loading...' : 'Show more'}</button>}
          </>
        )}
      </div>
      {s.settings?.enabled && <div className="mk-fab" style={{ bottom: 'calc(24px + env(safe-area-inset-bottom))' }}><button className="mk-btn primary" onClick={sell}><Plus size={20} />Sell</button></div>}
      <SafetySheet open={showSafety} onClose={() => setShowSafety(false)} />
      <FilterSheet open={showFilters} start={filter} parent={groups.find((c) => c.id === group) ?? groups[0] ?? null} subTypes={types} startSubType={type}
        haveLocation={s.fix != null} onClose={() => setShowFilters(false)} onApply={(f, sub) => { setFilter(f); setType(sub); setShowFilters(false); }} />
    </div>
  );
}

function ItemCard({ l, fav, onFav, onOpen }: { l: MarketListing; fav: boolean; onFav: () => void; onOpen: () => void }) {
  const facts = itemFacts(l);
  const where = [l.distanceKm != null ? distanceText(l.distanceKm) : l.locality, postedAgo(l.publishedAt) || null].filter(Boolean).join(' · ');
  return (
    <article className="sc-icard" onClick={onOpen} role="link" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen()} data-testid="sc-item-card">
      <div className="mk-media sq">
        <ListingImage url={l.coverUrl} alt={l.title} name={l.categoryName} kind="item" />
        <div className="tl" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
          {l.featured && <Tag text="Featured" tone="gold" />}
          {l.sellerVerified && <Tag text="Verified" tone="success" icon={<CheckCircle2 size={11} />} />}
        </div>
        <div className="tr"><HeartButton on={fav} onClick={onFav} light /></div>
        {l.hasVideo && <div className="bl"><Tag text="Video" tone="dark" icon={<Play size={11} fill="currentColor" />} /></div>}
      </div>
      <div className="sc-icard-body">
        {lakhPrice(l.price, l.period) ? <span className="mk-price">{lakhPrice(l.price, l.period)}</span> : <PriceText price={l.price} period={l.period} />}
        <span className="mk-clamp1" style={{ fontWeight: 600, fontSize: 14 }}>{l.title}</span>
        {facts && <span className="mk-sm mk-clamp1">{facts}</span>}
        {where && <span className="mk-cap mk-clamp1">{where}</span>}
      </div>
    </article>
  );
}

// ================================================================================================ Property

export function PropertyPage() {
  const navigate = useNavigate();
  const { isLoggedIn } = useSession();
  const favs = useFavorites();
  const [type, setType] = useState<string | null>(null);
  const [typing, setTyping] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<MarketFilter>(emptyFilter);
  const [showFilters, setShowFilters] = useState(false);
  const [showSafety, setShowSafety] = useState(false);
  const s = useSection('property', type, query, filter);

  const post = () => navigate(isLoggedIn ? '/market/sell?section=property&auto=1' : '/auth');
  const parent = s.cats.find((c) => !c.parentId) ?? null;
  const types = s.cats.filter((c) => c.parentId && c.parentId === parent?.id);
  const picked = types.find((c) => c.id === type);
  const filtering = type != null || query !== '' || filterCount(filter) > 0;
  const fresh = () => ({ ...emptyFilter(), radiusKm: filter.radiusKm, sort: filter.sort });
  const clearAll = () => { setType(null); setTyping(''); setQuery(''); setFilter(emptyFilter()); };
  const sortText = { nearest: 'Nearest first', price_low: 'Lowest price', price_high: 'Highest price' }[serverSort(filter, s.fix != null)] ?? 'Newest first';

  if (s.settings && !s.settings.enabled) {
    return <div className="mk"><TopBar title="Property" sub={s.city?.name} onBack={() => navigate('/')} />
      <ComingSoon title="Property is coming soon" icon={<Home size={28} />} body={`Houses, rooms, shops and plots in ${s.city?.name ?? 'your city'}, from people you can trust. It opens here very soon.`} /></div>;
  }
  return (
    <div className="mk" data-testid="property">
      <TopBar title="Property" sub={s.city?.name} onBack={() => navigate('/')}
        actions={<>
          <button className="mk-ibtn" aria-label="City map" onClick={() => navigate('/market/map')}><MapIcon size={22} /></button>
          <button className="mk-ibtn" aria-label="Saved" onClick={() => navigate(isLoggedIn ? '/market/saved' : '/auth')}><Heart size={22} /></button>
        </>} />
      <div className="mk-wrap mk-stack lg">
        <SearchBox value={typing} onChange={setTyping} hint="Area, road or landmark" onSearch={() => setQuery(typing.trim())} onClear={() => { setTyping(''); setQuery(''); }} />
        {types.length > 0 && (
          <div className="mk-hscroll sc-types">
            <Tile emoji={propertyEmoji(null)} label="All" on={type == null} count={parent ? s.counts?.[parent.id] : null} onClick={() => { setType(null); setFilter(fresh()); }} />
            {types.map((c) => (
              <Tile key={c.id} emoji={propertyEmoji(c.slug)} label={propertyLabel(c.slug, c.name)} imageUrl={c.imageUrl} on={type === c.id} count={s.counts?.[c.id]}
                onClick={() => { setType(type === c.id ? null : c.id); setFilter(fresh()); }} />
            ))}
          </div>
        )}
        <Chips filter={filter} chips={propertyQuickChips(picked?.slug)} onFilter={setFilter} onFilters={() => setShowFilters(true)} clear={filtering ? clearAll : null} />

        <div className="mk-stack" style={{ gap: 10 }}>
          <div className="mk-row" style={{ alignItems: 'flex-end' }}>
            <h2 className="mk-h2 mk-grow mk-clamp1">
              {s.loading ? (picked ? propertyLabel(picked.slug, picked.name) : 'Near you') : s.items.length === 0 ? 'No posts yet' : `${s.total} ${s.total === 1 ? 'post' : 'posts'}${s.fix ? ' near you' : ''}`}
              {query ? ` for "${query}"` : ''}
            </h2>
            <span className="mk-cap">{sortText}</span>
          </div>
          {!s.fix && <Notice tone="info" icon={<LocateFixed size={18} />} text="Turn on location to see houses near you first." action="Turn on" onAction={s.askLocation} />}
        </div>

        {s.error && <Notice text={s.error} action="Try again" onAction={s.retry} />}
        {s.loading ? (
          <div className="mk-stack">{[0, 1, 2].map((i) => <Skeleton key={i} height={140} />)}</div>
        ) : s.items.length === 0 && !s.error ? (
          filtering
            ? <EmptyState icon={<SearchX size={28} />} title="No posts match" body="Try another type or remove a filter. New houses are posted every week." action="Show all property" onAction={clearAll} />
            : <SellInvite emoji="🏠" title="Have a house, room or shop?" body="Rent it out or sell it. Post free and people near you see it first." button="Post property free" section="property" onSell={post} />
        ) : (
          <div className="mk-stack">
            {s.items.map((l) => <PropertyRow key={l.id} l={l} fav={favs.has(l.id)} onFav={() => (isLoggedIn ? favs.toggle(l.id) : navigate('/auth'))} onOpen={() => navigate(`/market/${l.id}`)} />)}
            {s.items.length < s.total && <button className="mk-btn secondary block" disabled={s.more} onClick={s.loadMore}>{s.more ? 'Loading...' : 'Show more'}</button>}
          </div>
        )}
        <SafetyStrip onTips={() => setShowSafety(true)} />
      </div>
      {s.settings?.enabled && <div className="mk-fab" style={{ bottom: 'calc(24px + env(safe-area-inset-bottom))' }}><button className="mk-btn primary" onClick={post}><Plus size={20} />Post property</button></div>}
      <SafetySheet open={showSafety} onClose={() => setShowSafety(false)} />
      <FilterSheet open={showFilters} start={filter} parent={parent} subTypes={types} startSubType={type}
        haveLocation={s.fix != null} onClose={() => setShowFilters(false)} onApply={(f, sub) => { setFilter(f); setType(sub); setShowFilters(false); }} />
    </div>
  );
}

function PropertyRow({ l, fav, onFav, onOpen }: { l: MarketListing; fav: boolean; onFav: () => void; onOpen: () => void }) {
  const facts = propertyFacts(l);
  const poster = posterOf(l);
  const where = [l.locality, l.distanceKm != null ? distanceText(l.distanceKm) : null].filter(Boolean).join(' · ');
  const ago = postedAgo(l.publishedAt);
  return (
    <article className="sc-prow" onClick={onOpen} role="link" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen()} data-testid="sc-property-row">
      <div className="sc-prow-pic">
        <ListingImage url={l.coverUrl} alt={l.title} name={l.categoryName} kind="property" />
        {l.photoCount > 1 ? <span className="bl"><Tag text={`${l.photoCount} photos`} tone="dark" /></span>
          : l.hasVideo ? <span className="bl"><Tag text="Video" tone="dark" icon={<Play size={11} fill="currentColor" />} /></span> : null}
      </div>
      <div className="mk-grow sc-prow-body">
        <div className="mk-row" style={{ alignItems: 'flex-start' }}>
          <div className="mk-grow">{lakhPrice(l.price, l.period) ? <span className="mk-price">{lakhPrice(l.price, l.period)}</span> : <PriceText price={l.price} period={l.period} />}</div>
          <HeartButton on={fav} onClick={onFav} />
        </div>
        <div className="mk-clamp2" style={{ fontWeight: 600, fontSize: 14 }}>{facts ?? l.title}</div>
        {facts && <div className="mk-sm mk-clamp1">{l.title}</div>}
        {where && <div className="mk-cap mk-row" style={{ gap: 3 }}><MapPin size={13} /><span className="mk-clamp1">{where}</span></div>}
        <div className="mk-chips" style={{ gap: 6, marginTop: 4 }}>
          {poster && <Tag text={poster} tone={poster === 'Owner' ? 'success' : poster === 'Broker' ? 'gold' : 'info'} />}
          {l.sellerVerified && <Tag text="Verified" tone="brand" icon={<CheckCircle2 size={11} />} />}
          {l.featured && <Tag text="Featured" tone="gold" />}
          {ago && <Tag text={ago} tone="neutral" />}
        </div>
      </div>
    </article>
  );
}
