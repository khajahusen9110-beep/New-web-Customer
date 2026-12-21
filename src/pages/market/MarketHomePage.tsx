// Marketplace home: search, categories, the city banner, today's top posts and the list near you.
// Same screen as the Android app's MarketScreen.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BarChart3, Bell, Briefcase, Home, LocateFixed, Map as MapIcon, MapPin, Plus, Search, SearchX, SlidersHorizontal, Store, X, ArrowRight, ArrowLeft } from 'lucide-react';
import { useSession } from '../../store/session';
import { getCurrentPosition } from '../../lib/geo';
import {
  emptyFilter, filterCount, marketRupees, serverSort, SEARCH_IDEAS, trustTemperature,
  type MarketCategory, type MarketFilter, type MarketListing, type MarketSettings,
} from '../../lib/market';
import { getCategories, getCategoryCounts, getMarketSettings, getNearby, saveSearch } from '../../lib/marketApi';
import { toast } from '../../components/ui';
import {
  CategoryCard, CompactCard, EmptyState, FilterSheet, ListingCard, MarketNav, Notice, SafetySheet, SafetyStrip, SectionHead, Skeleton, useFavorites,
} from './parts';
import { lastFix, type Fix } from './location';

/** Title of a section opened from its own tile on the home (/market/s/property, /market/s/item). */
const SECTION_TITLE: Record<string, string> = { property: 'Property', item: 'Second-hand', job: 'Jobs' };

export default function MarketHomePage() {
  const navigate = useNavigate();
  const section = useParams().section ?? null;
  const city = useSession((s) => s.selectedCity);
  const favs = useFavorites();
  const [settings, setSettings] = useState<MarketSettings | null>(null);
  const [allCats, setAllCats] = useState<MarketCategory[]>([]);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [catId, setCatId] = useState<string | null>(null);
  const [subCat, setSubCat] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [searchText, setSearchText] = useState('');
  const [focused, setFocused] = useState(false);
  const [filter, setFilter] = useState<MarketFilter>(emptyFilter);
  const [showFilters, setShowFilters] = useState(false);
  const [fix, setFix] = useState<Fix | null>(lastFix.value);
  const [items, setItems] = useState<MarketListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [showSafety, setShowSafety] = useState(false);
  const [compare, setCompare] = useState<string[]>([]);

  const askLocation = () =>
    getCurrentPosition()
      .then((c) => { const f = { lat: c.lat, lng: c.lng }; lastFix.value = f; setFix(f); })
      .catch(() => toast('Location is off. Allow location for this site in your browser.'));

  useEffect(() => {
    const id = city?.id;
    if (!id) return;
    getMarketSettings(id).then(setSettings).catch(() => setSettings({ enabled: false } as MarketSettings));
    void getCategoryCounts(id).then(setCounts);
    getCategories().then(setAllCats).catch(() => undefined);
    // ask quietly: if the browser already allowed it, distances show at once
    if (!lastFix.value) {
      void navigator.permissions?.query({ name: 'geolocation' as PermissionName }).then((p) => { if (p.state === 'granted') void askLocation(); }).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city?.id]);

  useEffect(() => {
    const id = city?.id;
    if (!id || !settings) return;
    if (!settings.enabled) { setLoading(false); return; }
    let cancelled = false;
    setLoading(true);
    setError(null);
    getNearby({
      cityId: id, lat: fix?.lat ?? null, lng: fix?.lng ?? null, radiusKm: filter.radiusKm, categoryId: subCat ?? catId, query: searchText,
      sort: serverSort(filter, fix != null), limit: showAll ? 50 : 20, filter,
    })
      .then((r) => !cancelled && setItems(section ? r.items.filter((l) => !l.kind || l.kind === section) : r.items))
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [city?.id, settings, catId, subCat, searchText, filter, fix, showAll, reload, section]);

  const cats = allCats.filter((c) => !c.parentId && (!section || c.kind === section));
  // a section with one main category (Property) opens straight on it, so its types show at once
  useEffect(() => {
    if (section && catId == null && cats.length === 1) setCatId(cats[0].id);
  }, [section, cats.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const property = cats.find((c) => /propert/i.test(c.name));
  const jobs = cats.find((c) => /job/i.test(c.name));
  const tiles = cats
    .map((c) => ({ cat: c, title: c === property ? 'Property' : c === jobs ? 'Jobs' : c.name, sub: c === property ? 'Rent, PG, shops, plots' : c === jobs ? 'Work near you' : c.kind === 'item' ? 'Buy and sell' : 'Near you' }))
    .sort((a, b) => (a.cat === property ? 0 : a.cat === jobs ? 1 : 2) - (b.cat === property ? 0 : b.cat === jobs ? 1 : 2));
  const subTypes = allCats.filter((c) => c.parentId && c.parentId === catId);
  const filtering = catId != null || searchText.trim() !== '' || filterCount(filter) > 0;
  const top = useMemo(
    () => [...items].sort((a, b) => trustTemperature(b).value - trustTemperature(a).value || (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9)).slice(0, 8),
    [items],
  );
  const showTop = !filtering && !showAll && items.length > 0 && !loading;
  const rest = showTop ? items.filter((l) => !top.some((t) => t.id === l.id)) : items;

  const runSearch = (q = query) => { setSearchText(q.trim()); setFocused(false); };
  const clearFilters = () => { setQuery(''); setSearchText(''); setCatId(null); setSubCat(null); setFilter(emptyFilter()); setShowAll(false); };
  const alertMe = () => {
    if (!city) return;
    const catName = allCats.find((c) => c.id === (subCat ?? catId))?.name;
    const label = [catName, searchText || null, filter.maxPrice != null ? `up to ${marketRupees(filter.maxPrice)}` : null].filter(Boolean).join(' · ');
    saveSearch(city.id, subCat ?? catId, searchText, filter.maxPrice, label)
      .then(() => toast('Done. We will notify you when a new post matches.'))
      .catch((e: Error) => toast(e.message));
  };

  const topActions = (
    <>
      <button className="mk-ibtn" aria-label="City map" onClick={() => navigate('/market/map')}><MapIcon size={22} /></button>
      <button className="mk-ibtn" aria-label="My dashboard" onClick={() => navigate('/market/dashboard')}><BarChart3 size={22} /></button>
    </>
  );

  if (settings && !settings.enabled) {
    return (
      <div className="mk">
        <Top city={city?.name} actions={null} />
        <div className="mk-wrap">
          <EmptyState icon={<Store size={28} />} title="Marketplace is coming soon"
            body={`Houses for rent and local jobs in ${city?.name ?? 'your city'}, from people you can trust. It opens here very soon.`} />
        </div>
      </div>
    );
  }

  return (
    <div className="mk" data-testid="market-home">
      <Top city={city?.name} actions={topActions} />
      <div className="mk-wrap mk-stack lg">
        <div>
          <form className="mk-search" onSubmit={(e) => { e.preventDefault(); runSearch(); }}>
            <Search size={20} color="var(--mk-ink2)" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setTimeout(() => setFocused(false), 150)}
              placeholder="Search houses, shops, jobs"
              aria-label="Search the Marketplace"
              enterKeyHint="search"
            />
            {query && <button type="button" className="mk-ibtn" aria-label="Clear search" onClick={() => { setQuery(''); setSearchText(''); }}><X size={18} /></button>}
          </form>
          {focused && !query && (
            <div style={{ marginTop: 12 }}>
              <div className="mk-cap" style={{ marginBottom: 8 }}>Popular searches</div>
              <div className="mk-chips">
                {SEARCH_IDEAS.map((w) => <button key={w} className="mk-pill" onMouseDown={(e) => e.preventDefault()} onClick={() => { setQuery(w); runSearch(w); }}><Search size={14} />{w}</button>)}
              </div>
            </div>
          )}
        </div>

        {tiles.length > 0 && (
          <div className="mk-stack">
            <SectionHead title="Browse" action={catId ? 'Show all' : null} onAction={() => { setCatId(null); setSubCat(null); setFilter({ ...filter, attrs: {} }); }} />
            <div className="mk-cats">
              {tiles.map((t, i) => (
                <CategoryCard key={t.cat.id} cat={t.cat} title={t.title} sub={t.sub} count={counts ? counts[t.cat.id] ?? 0 : null} selected={catId === t.cat.id}
                  wide={tiles.length % 2 === 1 && i === tiles.length - 1}
                  onClick={() => { setCatId(catId === t.cat.id ? null : t.cat.id); setSubCat(null); setFilter({ ...filter, attrs: {} }); }} />
              ))}
            </div>
            {subTypes.length > 0 && (
              <div className="mk-hscroll">
                <button className={`mk-pill${subCat == null ? ' on' : ''}`} onClick={() => { setSubCat(null); setFilter({ ...filter, attrs: {} }); }}>All</button>
                {subTypes.map((c) => <button key={c.id} className={`mk-pill${subCat === c.id ? ' on' : ''}`} onClick={() => { setSubCat(subCat === c.id ? null : c.id); setFilter({ ...filter, attrs: {} }); }}>{c.name}</button>)}
              </div>
            )}
          </div>
        )}

        {!filtering && !showAll && (
          <section className="mk-hero">
            <span className="place"><MapPin size={14} />{city?.name ? `${city.name}, Karnataka` : 'Your city'}</span>
            <h2>{settings?.bannerTitle?.trim() || 'Rent a house. Find a job.\nSafe and local.'}</h2>
            <p>{settings?.bannerSubtitle?.trim() || `Verified sellers${city?.name ? ` in ${city.name}` : ' near you'}. See the real place before you pay anything.`}</p>
          </section>
        )}
        <SafetyStrip onTips={() => setShowSafety(true)} />

        {showTop && (
          <div className="mk-stack">
            <SectionHead title="Today's top posts" sub="Most trusted, closest first" action="View all" onAction={() => setShowAll(true)} />
            <div className="mk-hscroll">{top.map((l) => <CompactCard key={l.id} l={l} onOpen={() => navigate(`/market/${l.id}`)} />)}</div>
            <button className="mk-card click" onClick={() => navigate('/market/sell')}>
              <div className="mk-row" style={{ gap: 12 }}>
                <span className="mk-avatar mk-tone-gold" style={{ width: 44, height: 44, borderRadius: 12 }}><Home size={22} /></span>
                <div className="mk-grow"><div className="mk-title">Have a house to rent or a job to give?</div><div className="mk-sm">Post it free in 2 minutes. We check every post.</div></div>
                <ArrowRight size={20} />
              </div>
            </button>
          </div>
        )}

        {(!showTop || rest.length > 0) && (
          <div className="mk-stack" style={{ gap: 10 }}>
            <div className="mk-row">
              <div className="mk-grow">
                <h2 className="mk-h2">{showAll ? 'All posts' : filtering ? 'Results' : fix ? 'Near you' : 'Latest'}</h2>
                {!loading && <div className="mk-cap mk-clamp1">{items.length === 0 ? 'No posts' : `${items.length} ${items.length === 1 ? 'post' : 'posts'}`}{searchText ? ` for "${searchText}"` : ''}</div>}
              </div>
              {showAll && <button className="mk-btn text" onClick={() => setShowAll(false)}>Back</button>}
            </div>
            <div className="mk-hscroll">
              <button className={`mk-pill${filterCount(filter) > 0 ? ' on' : ''}`} onClick={() => setShowFilters(true)}>
                <SlidersHorizontal size={15} />{filterCount(filter) > 0 ? `Filters · ${filterCount(filter)}` : 'Filters'}
              </button>
              {filtering && <button className="mk-pill" onClick={alertMe}><Bell size={15} />Alert me</button>}
              {filtering && <button className="mk-pill" onClick={clearFilters}><X size={15} />Clear</button>}
            </div>
            {!fix && <Notice tone="info" icon={<LocateFixed size={18} />} text="Turn on location to see what is near you." action="Turn on" onAction={askLocation} />}
          </div>
        )}

        {error && <Notice text={error} action="Try again" onAction={() => setReload((r) => r + 1)} />}
        {loading ? (
          <div className="mk-stack">{[0, 1, 2].map((i) => <Skeleton key={i} />)}</div>
        ) : items.length === 0 && !error ? (
          filtering ? (
            <EmptyState icon={<SearchX size={28} />} title="No posts match" body="Try another word or category. Or tap Alert me and we will tell you when one is posted." action="Clear filters" onAction={clearFilters} />
          ) : (
            <ColdStart city={city?.name} onSell={() => navigate('/market/sell')} />
          )
        ) : (
          <div className="mk-stack">
            {rest.map((l) => (
              <ListingCard key={l.id} l={l} fav={favs.has(l.id)} onFav={() => favs.toggle(l.id)} compared={compare.includes(l.id)}
                onCompare={() => setCompare((c) => (c.includes(l.id) ? c.filter((x) => x !== l.id) : c.length < 3 ? [...c, l.id] : c))}
                onOpen={() => navigate(`/market/${l.id}`)} />
            ))}
          </div>
        )}
      </div>

      {compare.length > 0 && (
        <div className="mk-comparebar">
          <div className="mk-grow"><b>{compare.length} selected</b><small>{compare.length < 2 ? 'Pick 1 more post to compare' : 'You can compare up to 3'}</small></div>
          <button className="clear" onClick={() => setCompare([])}>Clear</button>
          <button className="mk-btn primary compact" disabled={compare.length < 2}
            onClick={() => navigate(`/market/compare?ids=${compare.map((id) => `${id}~${items.find((l) => l.id === id)?.distanceKm ?? ''}`).join(',')}`)}>
            Compare ({compare.length})
          </button>
        </div>
      )}
      {compare.length === 0 && settings?.enabled && (
        <div className="mk-fab"><button className="mk-btn primary" onClick={() => navigate('/market/sell')}><Plus size={20} />Post free</button></div>
      )}
      <MarketNav selected="home" />
      <SafetySheet open={showSafety} onClose={() => setShowSafety(false)} />
      <FilterSheet open={showFilters} start={filter} parent={cats.find((c) => c.id === catId) ?? null} subTypes={subTypes} startSubType={subCat}
        haveLocation={fix != null} onClose={() => setShowFilters(false)} onApply={(f, sub) => { setFilter(f); setSubCat(sub); setShowFilters(false); }} />
    </div>
  );
}

function Top({ city, actions }: { city?: string | null; actions: ReactNode }) {
  const navigate = useNavigate();
  const section = useParams().section;
  return (
    <header className="mk-top">
      <div className="mk-top-in">
        <button className="mk-ibtn" aria-label="Back to home" onClick={() => navigate('/')}><ArrowLeft size={22} /></button>
        <div className="mk-top-title"><b>{(section && SECTION_TITLE[section]) || 'Marketplace'}</b>{city && <span>{city}</span>}</div>
        {actions}
      </div>
    </header>
  );
}

/** What a brand-new city sees: no posts yet, so the screen explains what to post and makes the first post easy. */
function ColdStart({ city, onSell }: { city?: string | null; onSell: () => void }) {
  return (
    <div className="mk-card" data-testid="market-cold-start">
      <h2 className="mk-h2">Be the first in {city ?? 'your city'}</h2>
      <p className="mk-body" style={{ color: 'var(--mk-ink2)', margin: '4px 0 14px' }}>
        The Marketplace is new here. Post a house, room, shop or job for free and people near you will see it first.
      </p>
      {([[<Home size={18} />, 'A house or room for rent'], [<Store size={18} />, 'A shop or office space'], [<Briefcase size={18} />, 'A job at your shop or business']] as [ReactNode, string][]).map(([icon, text]) => (
        <div key={text} className="mk-row" style={{ gap: 12, padding: '5px 0' }}>
          <span className="mk-avatar" style={{ width: 32, height: 32 }}>{icon}</span>
          <span className="mk-sm" style={{ color: 'var(--mk-ink)' }}>{text}</span>
        </div>
      ))}
      <button className="mk-btn primary block" style={{ marginTop: 14 }} onClick={onSell}><Plus size={20} />Post free</button>
      <div className="mk-cap" style={{ marginTop: 6 }}>Every post is checked by Sndmart. Your phone number stays hidden until you accept an offer.</div>
    </div>
  );
}
