import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BadgeCheck, Check, Copy, ExternalLink, ArrowDownUp, Ticket } from 'lucide-react';
import {
  type DealCard, type DealCategory, type DealDetail, type DealSort, type DealsHome,
  SORT_LABELS, clickDeal, colorFor, getDeal, getDeals, getDealsHome,
} from '../../lib/deals';
import { feedback } from '../../lib/feedback';
import { foodSounds } from '../../lib/foodSounds';
import {
  CategoryGrid, DealArt, DealCardView, Disclosure, Empty, FeaturedCard, Price, SearchBox, SectionHead, StoreLogo, StoreRow, Tags, TopBar,
} from './parts';
import { endsLabel } from '../../lib/deals';

// =====================================================================================================================
// Online Deals pages, same screens as the app: /deals (home), /deals/c/:category, /deals/store/:storeId,
// /deals/search?q=, /deals/ending and /deals/:dealId. Each page is a loader around a plain view, so the preview
// harness can draw the same views with sample deals.
// =====================================================================================================================

// ------------------------------------------------------------------------------------------------ home

export function DealsHomeView({ home, onOpen, onList }: {
  home: DealsHome; onOpen: (d: DealCard) => void; onList: (path: string) => void;
}) {
  const [q, setQ] = useState('');
  return (
    <div className="dl-wrap" data-testid="deals-home">
      <div style={{ paddingTop: 12 }}>
        <SearchBox value={q} onChange={setQ} onSubmit={(v) => v && onList(`/deals/search?q=${encodeURIComponent(v)}`)} />
        <div className="dl-trust"><BadgeCheck size={16} color="#15803d" />{home.total} live deals · prices from the store's own site</div>
      </div>
      {home.featured.length > 0 && (
        <div className="dl-sec"><div className="dl-row">{home.featured.map((d) => <FeaturedCard key={d.id} d={d} categories={home.categories} onOpen={onOpen} />)}</div></div>
      )}
      {home.categories.length > 0 && (
        <div className="dl-sec">
          <SectionHead title="Shop by category" action={null} />
          <CategoryGrid categories={home.categories} onPick={(c) => onList(`/deals/c/${c.id}`)} />
        </div>
      )}
      {home.stores.length > 0 && (
        <div className="dl-sec">
          <SectionHead title="Top stores" sub="Tap a store to see all its offers" action={null} />
          <StoreRow stores={home.stores} onPick={(s) => onList(`/deals/store/${s.id}?name=${encodeURIComponent(s.name)}`)} />
        </div>
      )}
      {home.ending_soon.length > 0 && (
        <div className="dl-sec">
          <SectionHead title="Ending soon" sub="Grab these before they go" onAction={() => onList('/deals/ending')} />
          <div className="dl-row">{home.ending_soon.map((d) => <DealCardView key={d.id} d={d} categories={home.categories} kind="tile" onOpen={onOpen} />)}</div>
        </div>
      )}
      {home.shelves.map((s) => {
        const count = home.categories.find((c) => c.id === s.category_id)?.count;
        return (
          <div className="dl-sec" key={s.category_id}>
            <SectionHead title={s.name} sub={count ? `${count} deals` : undefined} onAction={() => onList(`/deals/c/${s.category_id}`)} />
            <div className="dl-row">{s.deals.map((d) => <DealCardView key={d.id} d={d} categories={home.categories} kind="tile" onOpen={onOpen} />)}</div>
          </div>
        );
      })}
      <div className="dl-sec"><Disclosure text={home.disclosure} /></div>
    </div>
  );
}

export function DealsHomePage() {
  const navigate = useNavigate();
  const [home, setHome] = useState<DealsHome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => { setError(null); getDealsHome().then(setHome).catch((e: Error) => setError(e.message)); }, []);
  useEffect(() => { load(); document.title = 'Online Deals | Sndmart'; }, [load]);
  return (
    <div className="dl">
      <TopBar title="Online Deals" sub="Best offers from top stores, checked by Sndmart" />
      {home?.enabled ? <DealsHomeView home={home} onOpen={(d) => navigate(`/deals/${d.id}`)} onList={(p) => navigate(p)} />
        : home ? <Empty title="Deals are coming soon" text="Online store offers will show here soon." />
        : error ? <Empty title="Could not load deals" text={error} action="Try again" onAction={load} />
        : <div className="dl-spin" />}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ list

export function DealsListView({
  deals, total, categories, loading, error, query, onQuery, onSearch, sort, onSort, couponsOnly, onCouponsOnly, minDiscount, onMinDiscount, onOpen, onMore,
}: {
  deals: DealCard[]; total: number; categories: DealCategory[]; loading: boolean; error: string | null;
  query: string; onQuery: (v: string) => void; onSearch: (v: string) => void;
  sort: DealSort; onSort: (s: DealSort) => void; couponsOnly: boolean; onCouponsOnly: (v: boolean) => void;
  minDiscount: number; onMinDiscount: (v: number) => void; onOpen: (d: DealCard) => void; onMore: () => void;
}) {
  const sentinel = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((e) => { if (e[0]?.isIntersecting) onMore(); }, { rootMargin: '400px' });
    io.observe(el);
    return () => io.disconnect();
  }, [onMore]);
  return (
    <div className="dl-wrap" data-testid="deals-list" style={{ paddingTop: 12 }}>
      <SearchBox value={query} onChange={onQuery} onSubmit={onSearch} hint="Search in these deals" />
      <div className="dl-chips">
        <label className={`dl-chip${sort !== 'top' ? ' on' : ''}`}>
          <ArrowDownUp size={14} />
          <select value={sort} onChange={(e) => onSort(e.target.value as DealSort)} aria-label="Sort deals">
            {(Object.keys(SORT_LABELS) as DealSort[]).map((k) => <option key={k} value={k} style={{ color: '#17161c' }}>Sort: {SORT_LABELS[k]}</option>)}
          </select>
        </label>
        <button className={`dl-chip${couponsOnly ? ' on' : ''}`} onClick={() => onCouponsOnly(!couponsOnly)}><Ticket size={14} />Coupons</button>
        {[30, 50, 70].map((n) => (
          <button key={n} className={`dl-chip${minDiscount === n ? ' on' : ''}`} onClick={() => onMinDiscount(minDiscount === n ? 0 : n)}>{n}% off +</button>
        ))}
      </div>
      {error && deals.length === 0 ? <Empty title="Could not load deals" text={error} />
        : !loading && deals.length === 0 ? <Empty title="No deals match" text={couponsOnly || minDiscount ? 'Try removing a filter.' : 'New deals arrive every hour. Check back soon.'} />
        : (
          <>
            <p style={{ fontSize: 12, color: 'var(--dl-muted)', margin: '6px 0 10px' }}>{total} deals</p>
            <div className="dl-grid">{deals.map((d) => <DealCardView key={d.id} d={d} categories={categories} kind="grid" onOpen={onOpen} />)}</div>
          </>
        )}
      {loading && <div className="dl-spin" />}
      <div ref={sentinel} style={{ height: 1 }} />
    </div>
  );
}

export function DealsListPage({ mode }: { mode: 'category' | 'store' | 'search' | 'ending' }) {
  const navigate = useNavigate();
  const { category, storeId } = useParams();
  const [params] = useSearchParams();
  const [sort, setSort] = useState<DealSort>(mode === 'ending' ? 'ending' : 'top');
  const [couponsOnly, setCouponsOnly] = useState(false);
  const [minDiscount, setMinDiscount] = useState(0);
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [submitted, setSubmitted] = useState(params.get('q') ?? '');
  const [deals, setDeals] = useState<DealCard[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<DealCategory[]>([]);
  const busy = useRef(false);

  useEffect(() => { getDealsHome(1).then((h) => setCategories(h.categories)).catch(() => undefined); }, []);
  const filters = useMemo(() => ({ category: mode === 'category' ? category : null, store: mode === 'store' ? storeId : null, q: submitted || null, sort, couponsOnly, minDiscount }),
    [mode, category, storeId, submitted, sort, couponsOnly, minDiscount]);

  useEffect(() => {
    let off = false;
    setLoading(true); setError(null); busy.current = true;
    getDeals({ ...filters, limit: 30, offset: 0 })
      .then((p) => { if (!off) { setDeals(p.deals); setTotal(p.total); } })
      .catch((e: Error) => !off && setError(e.message))
      .finally(() => { if (!off) { setLoading(false); busy.current = false; } });
    return () => { off = true; };
  }, [filters]);

  const more = useCallback(() => {
    if (busy.current || deals.length >= total) return;
    busy.current = true; setLoading(true);
    getDeals({ ...filters, limit: 30, offset: deals.length })
      .then((p) => setDeals((d) => [...d, ...p.deals.filter((x) => !d.some((y) => y.id === x.id))]))
      .catch(() => undefined)
      .finally(() => { busy.current = false; setLoading(false); });
  }, [filters, deals.length, total]);

  const catName = categories.find((c) => c.id === category)?.name;
  const title = mode === 'category' ? catName ?? 'Deals' : mode === 'store' ? params.get('name') ?? 'Store deals' : mode === 'ending' ? 'Ending soon' : `"${submitted}"`;
  useEffect(() => { document.title = `${title} | Online Deals | Sndmart`; }, [title]);

  return (
    <div className="dl">
      <TopBar title={title} sub={total > 0 ? `${total} deals` : null} />
      <DealsListView deals={deals} total={total} categories={categories} loading={loading} error={error}
        query={query} onQuery={setQuery} onSearch={setSubmitted}
        sort={sort} onSort={setSort} couponsOnly={couponsOnly} onCouponsOnly={setCouponsOnly}
        minDiscount={minDiscount} onMinDiscount={setMinDiscount} onOpen={(d) => navigate(`/deals/${d.id}`)} onMore={more} />
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ one deal

export function DealDetailView({ detail, categories = [], opening, onBuy, onCopy, onOpen }: {
  detail: DealDetail; categories?: DealCategory[]; opening: boolean; onBuy: () => void; onCopy: (code: string) => void; onOpen: (d: DealCard) => void;
}) {
  const d = detail;
  const [copied, setCopied] = useState(false);
  const [terms, setTerms] = useState(false);
  const ends = endsLabel(d.ends_on);
  return (
    <div className="dl-wrap" data-testid="deal-detail">
      <div className="dl-detail">
        <DealArt d={d} color={colorFor(d.category_id, categories)} kind="hero" />
        <div className="dl-info">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <StoreLogo name={d.store_name} logo={d.store_logo} size={30} />
            <b style={{ flex: 1, fontSize: 14, color: 'var(--dl-ink2)' }}>{d.store_name}</b>
            {ends && <Tags d={{ ...d, coupon_code: null }} />}
          </div>
          <h2>{d.title}</h2>
          {d.deal_price != null && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Price d={d} big />{d.percent_off != null && <span className="dl-off big">{d.percent_off}% OFF</span>}
            </div>
          )}
          {d.coupon_code && (
            <div className="dl-coupon">
              <div style={{ flex: 1 }}><small>Use this code at checkout</small><b>{d.coupon_code}</b></div>
              <button className="dl-btn green" onClick={() => { onCopy(d.coupon_code!); setCopied(true); }} data-testid="copy-coupon">
                {copied ? <Check size={16} /> : <Copy size={16} />}{copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          )}
          <div className="dl-steps">
            <h3>How to get this deal</h3>
            <div className="dl-step"><i>1</i>Tap the button below. {d.store_name} opens in a new tab.</div>
            <div className="dl-step"><i>2</i>{d.coupon_code ? 'Add the item and paste the code at checkout.' : 'Add the item. The offer price shows on the store.'}</div>
            <div className="dl-step"><i>3</i>Pay on {d.store_name}. Delivery and returns are by {d.store_name}.</div>
          </div>
          {d.description && d.description !== d.title && <p style={{ fontSize: 13, lineHeight: '19px', color: 'var(--dl-ink2)' }}>{d.description}</p>}
          {d.terms && (
            <div>
              <button onClick={() => setTerms(!terms)} style={{ border: 0, background: 'none', color: 'var(--dl-brand)', fontWeight: 700, fontSize: 13, padding: '4px 0' }}>
                {terms ? 'Hide offer terms' : 'Offer terms'}
              </button>
              {terms && <p style={{ fontSize: 12, lineHeight: '17px', color: 'var(--dl-muted)' }}>{d.terms}</p>}
            </div>
          )}
          <Disclosure text={d.disclosure} />
          <div className="dl-buybar">
            <button className="dl-btn" onClick={onBuy} disabled={opening} data-testid="buy-on-store">
              {opening ? 'Opening…' : d.coupon_code ? `Copy code & go to ${d.store_name}` : `Get deal on ${d.store_name}`}<ExternalLink size={18} />
            </button>
          </div>
        </div>
      </div>
      {d.similar.length > 0 && (
        <div className="dl-sec">
          <SectionHead title="More like this" action={null} />
          <div className="dl-row">{d.similar.map((s) => <DealCardView key={s.id} d={s} categories={categories} kind="tile" onOpen={onOpen} />)}</div>
        </div>
      )}
    </div>
  );
}

async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); } catch { /* clipboard blocked: the code is on screen */ }
  feedback.add();
  foodSounds.pop();
}

export function DealDetailPage() {
  const { dealId = '' } = useParams();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<DealDetail | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    setDetail(undefined); setError(null);
    getDeal(dealId).then(setDetail).catch((e: Error) => setError(e.message));
  }, [dealId]);
  useEffect(() => { if (detail) document.title = `${detail.title} | ${detail.store_name} | Sndmart Deals`; }, [detail]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2200); return () => clearTimeout(t); }, [toast]);

  const buy = async () => {
    if (!detail) return;
    // open the tab first (in the tap itself) so the browser does not block it, then point it at the store
    const tab = window.open('', '_blank');
    setOpening(true);
    if (detail.coupon_code) { void copyText(detail.coupon_code); setToast(`Code ${detail.coupon_code} copied`); }
    try {
      const url = await clickDeal(detail.id);
      if (tab) { tab.opener = null; tab.location.href = url; } else window.location.href = url;
    } catch (e) {
      tab?.close();
      feedback.error();
      setToast((e as Error).message);
    } finally {
      setOpening(false);
    }
  };

  return (
    <div className="dl">
      <TopBar title={detail?.store_name ?? 'Deal'} />
      {detail ? <DealDetailView detail={detail} opening={opening} onBuy={() => void buy()}
          onCopy={(c) => { void copyText(c); setToast(`Code ${c} copied`); }} onOpen={(d) => navigate(`/deals/${d.id}`)} />
        : detail === null ? <Empty title="This deal has ended" text="Have a look at the other deals." action="See all deals" onAction={() => navigate('/deals')} />
        : error ? <Empty title="Could not load this deal" text={error} />
        : <div className="dl-spin" />}
      {toast && <div className="dl-toast" role="status">{toast}</div>}
    </div>
  );
}
