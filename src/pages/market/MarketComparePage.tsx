import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, X } from 'lucide-react';
import { EmptyState, ErrorCard, PageHeader } from '../../components/ui';
import { getListingDetail, ratingLabel, rupeesText, trustTemperature, type MarketDetail } from '../../lib/market';

// 2 or 3 posts side by side, in one table so every row lines up. The lowest price and the nearest are marked.
// The posts come from the Marketplace home ("Compare" on each card): /market/compare?ids=a,b,c&km=1.2,,3

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function MarketComparePage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const idsParam = params.get('ids') ?? '';
  const kmParam = params.get('km') ?? '';
  const ids = useMemo(() => Array.from(new Set(idsParam.split(',').filter((x) => UUID.test(x)))).slice(0, 3), [idsParam]);
  const km = useMemo(() => {
    const all = idsParam.split(',');
    const vals = kmParam.split(',');
    return Object.fromEntries(all.map((id, i) => [id, vals[i] && Number.isFinite(Number(vals[i])) ? Number(vals[i]) : null]));
  }, [idsParam, kmParam]);
  const [rows, setRows] = useState<MarketDetail[] | null>(null);
  const [missing, setMissing] = useState(0);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    void Promise.allSettled(ids.map((id) => getListingDetail(id))).then((res) => {
      if (cancelled) return;
      setRows(res.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])));
      setMissing(res.filter((r) => r.status === 'rejected').length);
    });
    return () => { cancelled = true; };
  }, [ids, tick]);

  const remove = (id: string) => {
    const left = idsParam.split(',');
    const vals = kmParam.split(',');
    const keep = left.map((x, i) => [x, vals[i] ?? ''] as const).filter(([x]) => x !== id);
    const next: Record<string, string> = { ids: keep.map(([x]) => x).join(',') };
    if (kmParam) next.km = keep.map(([, k]) => k).join(',');
    setParams(next, { replace: true });
  };

  return (
    <div className="mk-page">
      <PageHeader title="Compare" subtitle={rows ? `${rows.length} posts` : undefined} />
      <div className="content-pad narrow stack">
        {ids.length === 0 ? (
          <EmptyState icon={<ArrowLeftRight size={30} />} title="Nothing to compare" text={'On the Marketplace, tap "Compare" on 2 or 3 posts.'} action={<button className="btn btn-primary" onClick={() => navigate('/market')}>Open Marketplace</button>} />
        ) : rows == null ? (
          <div className="mk-cmp-skel">{ids.map((id) => <div key={id} className="skeleton" />)}</div>
        ) : rows.length === 0 ? (
          <ErrorCard message="These posts are not available any more." onRetry={() => setTick(tick + 1)} />
        ) : (
          <>
            {missing > 0 && <p className="mk-warn">{missing === 1 ? '1 post is' : `${missing} posts are`} not available any more.</p>}
            <CompareTable rows={rows} km={km} onOpen={(id) => navigate(`/market/${id}`)} onRemove={rows.length > 1 ? remove : undefined} />
            <p className="muted small center">Tap a photo to open the post and make an offer.</p>
          </>
        )}
      </div>
    </div>
  );
}

function CompareTable({ rows, km, onOpen, onRemove }: {
  rows: MarketDetail[]; km: Record<string, number | null>; onOpen: (id: string) => void; onRemove?: (id: string) => void;
}) {
  const many = rows.length > 1;
  const cheapest = Math.min(...rows.map((d) => d.listing.price));
  const withKm = rows.filter((d) => km[d.listing.id] != null);
  const nearest = withKm.length ? withKm.reduce((a, b) => ((km[a.listing.id] as number) <= (km[b.listing.id] as number) ? a : b)).listing.id : null;
  const temps = rows.map((d) => trustTemperature({ ...d.listing, hasVideo: !!d.videoUrl }));

  // the details: the first post's questions first, then any others; up to 12
  const keys: { key: string; label: string }[] = [];
  rows.forEach((d) => d.facts.forEach((f) => { if (!keys.some((k) => k.key === f.key)) keys.push({ key: f.key, label: f.label }); }));

  const lines: [string, string[]][] = [
    ['Deposit', rows.map((d) => (d.deposit && d.deposit > 0 ? rupeesText(d.deposit) : '—'))],
    ['Distance', rows.map((d) => (km[d.listing.id] != null ? `${km[d.listing.id]} km` : '—'))],
    ['Place', rows.map((d) => d.listing.locality || '—')],
    ...(rows.some((d) => d.condition) ? [['Condition', rows.map((d) => (d.condition ? d.condition.replace('_', ' ') : '—'))] as [string, string[]]] : []),
    ['Seller', rows.map((d) => (d.listing.sellerName ?? 'Seller') + (d.listing.sellerVerified ? ' ✓' : ''))],
    ['Rating', rows.map((d) => ratingLabel(d.listing.rating, d.listing.ratingCount) ?? 'New')],
    ['Trust', temps.map((t) => `${t.value.toFixed(1)}° ${t.label}`)],
    ['Video', rows.map((d) => (d.videoUrl ? 'Yes' : 'No'))],
    ...keys.slice(0, 12).map(({ key, label }) => [label, rows.map((d) => d.facts.find((f) => f.key === key)?.value ?? '—')] as [string, string[]]),
  ];
  const cols = { gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` };

  return (
    <section className="mk-cmp-table">
      <div className="mk-cmp-grid" style={cols}>
        {rows.map((d) => {
          const l = d.listing;
          return (
            <div key={l.id} className="mk-cmp-head">
              <button className="mk-cmp-photo" style={d.photos[0] ? { backgroundImage: `url(${d.photos[0]})` } : undefined} onClick={() => onOpen(l.id)} aria-label={`Open ${l.title}`} />
              {onRemove && <button className="mk-cmp-x" onClick={() => onRemove(l.id)} aria-label={`Remove ${l.title} from compare`}><X size={14} /></button>}
              <b className="mk-cmp-title">{l.title}</b>
              <span className={`mk-cmp-price${many && l.price === cheapest ? ' best' : ''}`}>
                {rupeesText(l.price)}{l.period === 'month' ? <small>/month</small> : l.period === 'day' ? <small>/day</small> : null}
              </span>
              <span className="mk-cmp-tags">
                {many && l.price === cheapest && <em className="best">Lowest price</em>}
                {many && l.id === nearest && <em className="near">Nearest</em>}
              </span>
            </div>
          );
        })}
      </div>
      {lines.map(([label, values]) => (
        <div key={label} className="mk-cmp-line">
          <small>{label}</small>
          <div className="mk-cmp-grid" style={cols}>{values.map((v, i) => <span key={i}>{v}</span>)}</div>
        </div>
      ))}
    </section>
  );
}
