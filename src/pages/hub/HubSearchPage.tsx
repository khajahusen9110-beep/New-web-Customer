// One search for the whole site: dishes, shop products, Market posts and government jobs, grouped by section.
// Each section is asked at the same time; a section that fails or has nothing is left out.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Mic, SearchX, X } from 'lucide-react';
import { useSession } from '../../store/session';
import { searchHotelDishes } from '../../lib/repository';
import { getCustomerLocation, getStoresConfig, searchStoreProducts } from '../../lib/stores';
import { getNearby } from '../../lib/marketApi';
import { distanceText, marketRupees } from '../../lib/market';
import { getGovtJobs } from '../../lib/sections';
import { EmptyState } from '../market/parts';
import { lastFix } from '../market/location';
import '../../market.css';
import './hub.css';

type Group = 'food' | 'stores' | 'market' | 'govt';
const LABEL: Record<Group, string> = { food: '🍛 Food', stores: '🛒 Stores', market: '🧭 Jobs, homes & items', govt: '🏛️ Government jobs' };
interface Hit { id: string; title: string; sub: string; price: string | null; image: string | null; emoji: string; go: string }

export default function HubSearchPage() {
  const navigate = useNavigate();
  const city = useSession((s) => s.selectedCity);
  const userId = useSession((s) => s.userId);
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Partial<Record<Group, Hit[]>>>({});
  const [loading, setLoading] = useState(false);
  const [only, setOnly] = useState<Group | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);

  useEffect(() => {
    const query = q.trim();
    const cityId = city?.id;
    if (query.length < 2 || !cityId) { setRes({}); setLoading(false); return; }
    let alive = true;
    const t = setTimeout(async () => {
      setLoading(true);
      const fix = lastFix.value;
      const words = query.toLowerCase();
      const [food, stores, market, govt] = await Promise.all([
        searchHotelDishes(cityId, query, 20).then((list) => list.filter((p) => p.vendorId).map<Hit>((p) => ({
          id: p.id, title: p.name, sub: [p.vendorName, p.hotelOpen === false ? 'closed now' : null].filter(Boolean).join(' · '), price: marketRupees(p.effectivePrice),
          image: p.imageUrl ?? null, emoji: '🍛', go: `/hotel/${p.vendorId}?name=${encodeURIComponent(p.vendorName ?? 'Hotel')}`,
        }))).catch(() => []),
        getStoresConfig(cityId).then(async (cfg) => {
          if (!cfg.stores_enabled) return [];
          const loc = await getCustomerLocation(userId).catch(() => null);
          return (await searchStoreProducts(cityId, loc, query, 'cheapest')).slice(0, 20).map<Hit>((h) => ({
            id: h.product_id, title: h.name, sub: [h.store_name, h.distance_km != null ? distanceText(h.distance_km) : null].filter(Boolean).join(' · '),
            price: marketRupees(h.price), image: h.image_url, emoji: '🛒', go: `/stores/s/${h.store_id}`,
          }));
        }).catch(() => []),
        getNearby({ cityId, lat: fix?.lat ?? null, lng: fix?.lng ?? null, radiusKm: 30, categoryId: null, query, sort: fix ? 'nearest' : 'newest', limit: 20 })
          .then((r) => r.items.map<Hit>((l) => ({
            id: l.id, title: l.title, sub: [l.categoryName, l.locality, l.distanceKm != null ? distanceText(l.distanceKm) : null].filter(Boolean).join(' · '),
            price: marketRupees(l.price, l.period), image: l.coverUrl, emoji: l.kind === 'job' ? '💼' : l.kind === 'property' ? '🏠' : '♻️', go: `/market/${l.id}`,
          }))).catch(() => []),
        getGovtJobs(cityId).then((g) => g.filter((x) => [x.title, x.department, x.scope].some((s) => s.toLowerCase().includes(words))).map<Hit>((x) => ({
          id: x.id, title: x.title, sub: `${x.department} · last date ${x.lastDate}`, price: null, image: null, emoji: '🏛️', go: '/jobs?tab=government',
        }))).catch(() => []),
      ]);
      if (!alive) return;
      const next: Partial<Record<Group, Hit[]>> = {};
      if (food.length) next.food = food;
      if (stores.length) next.stores = stores;
      if (market.length) next.market = market;
      if (govt.length) next.govt = govt;
      setRes(next);
      setOnly((o) => (o && !next[o] ? null : o));
      setLoading(false);
    }, 350); // wait until the person stops typing
    return () => { alive = false; clearTimeout(t); };
  }, [q, city?.id, userId]);

  const listen = () => {
    const w = window as unknown as { SpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; start: () => void }; webkitSpeechRecognition?: typeof w.SpeechRecognition };
    const R = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!R) return;
    const r = new R();
    r.lang = 'en-IN';
    r.onresult = (e) => { const t = e.results[0]?.[0]?.transcript; if (t) setQ(t); };
    r.start();
  };

  const groups = (Object.keys(res) as Group[]).filter((g) => !only || g === only);
  const total = Object.values(res).reduce((n, l) => n + (l?.length ?? 0), 0);
  return (
    <div className="mk">
      <div className="mk-wrap">
        <div className="hs-top">
          <button className="mk-ibtn" aria-label="Back" onClick={() => navigate(-1)}><ArrowLeft size={22} /></button>
          <div className="hs-box">
            <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search food, shops, jobs, homes" enterKeyHint="search" aria-label="Search everything" />
            {q ? <button className="mk-ibtn" aria-label="Clear" onClick={() => setQ('')}><X size={18} /></button>
              : <button className="mk-ibtn" aria-label="Speak" onClick={listen}><Mic size={20} color="var(--mk-brand)" /></button>}
          </div>
        </div>
        {total > 0 && (
          <div className="mk-hscroll">
            <button className={`mk-pill${only == null ? ' on' : ''}`} onClick={() => setOnly(null)}>All {total}</button>
            {(Object.keys(res) as Group[]).map((g) => <button key={g} className={`mk-pill${only === g ? ' on' : ''}`} onClick={() => setOnly(g)}>{LABEL[g]} {res[g]?.length}</button>)}
          </div>
        )}
        {q.trim().length < 2 ? (
          <div style={{ marginTop: 12 }}>
            <p className="mk-cap">Try</p>
            <div className="mk-chips">{['Biryani', 'Milk', 'Driver', '2 BHK', 'Bike'].map((w) => <button key={w} className="mk-pill" onClick={() => setQ(w)}>{w}</button>)}</div>
          </div>
        ) : loading && total === 0 ? (
          [0, 1, 2, 3].map((i) => <div key={i} className="hub-card sk" style={{ height: 64, marginTop: 10 }} />)
        ) : total === 0 ? (
          <EmptyState icon={<SearchX size={28} />} title={`Nothing found for "${q.trim()}"`} body="Try another word, or open a section from the home." />
        ) : (
          groups.map((g) => {
            const hits = res[g] ?? [];
            return (
              <section key={g}>
                <div className="hs-group-head">
                  <b className="mk-title mk-grow">{LABEL[g]}</b>
                  {!only && hits.length > 3 && <button className="mk-btn text" onClick={() => setOnly(g)}>See {hits.length}</button>}
                </div>
                <div className="mk-card flush" style={{ padding: 0 }}>
                  {(only ? hits : hits.slice(0, 3)).map((h) => (
                    <button key={h.id + h.go} className="hs-hit" onClick={() => navigate(h.go)}>
                      <span className="hs-thumb">{h.image ? <img src={h.image} alt="" loading="lazy" /> : h.emoji}</span>
                      <span className="mk-grow"><b className="mk-clamp1">{h.title}</b>{h.sub && <span className="mk-cap mk-clamp1">{h.sub}</span>}</span>
                      {h.price && <b>{h.price}</b>}
                    </button>
                  ))}
                </div>
              </section>
            );
          })
        )}
      </div>
    </div>
  );
}
