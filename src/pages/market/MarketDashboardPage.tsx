import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChartColumn, Eye, Heart, Rocket, Star, Tag } from 'lucide-react';
import { useSession } from '../../store/session';
import { EmptyState, ErrorCard, ListSkeleton, Modal, PageHeader } from '../../components/ui';
import {
  createBoostOrder, getMarketSettings, rupeesText, sellerStats, statusText, syncBoost, verifyBoost,
  type MarketSettings, type MarketStat,
} from '../../lib/market';
import { openUpiCheckout } from '../../lib/razorpay';
import { errorMessage } from '../../lib/utils';

// Seller dashboard: how each post is doing (views, saves, offers), and Boost (pay to show a post at the top).
// The numbers and the boost price come from the server. Posting and editing stay in the Android app.

export default function MarketDashboardPage() {
  const navigate = useNavigate();
  const userId = useSession((s) => s.userId);
  const city = useSession((s) => s.selectedCity);
  const phone = useSession((s) => s.userPhone);
  const email = useSession((s) => s.userEmail);
  const [stats, setStats] = useState<MarketStat[] | null>(null);
  const [settings, setSettings] = useState<MarketSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [boostFor, setBoostFor] = useState<MarketStat | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) { navigate('/auth'); return null; }
    try {
      const s = await sellerStats();
      setStats(s);
      return s;
    } catch (e) {
      setError(errorMessage(e, 'Could not load your dashboard.'));
      setStats((old) => old ?? []);
      return null;
    }
  }, [userId, navigate]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (city?.id) void getMarketSettings(city.id).then(setSettings).catch(() => undefined); }, [city?.id]);

  const canBoost = !!settings?.boostEnabled && (settings?.boostPrice ?? 0) >= 1;
  const days = settings?.boostDays ?? 7;
  const price = settings?.boostPrice ?? 0;

  /** After a payment we could not confirm: ask the server to check with Razorpay, then look again. */
  const checkAgain = async (listingId: string, otherwise: string) => {
    await syncBoost(listingId);
    const fresh = await load();
    if (fresh?.find((x) => x.listingId === listingId)?.featured) { setMessage('Done! Your post is featured now.'); setError(null); }
    else setError(otherwise);
  };

  const startBoost = async (s: MarketStat) => {
    setBoostFor(null); setBusy(s.listingId); setError(null); setMessage(null);
    try {
      const order = await createBoostOrder(s.listingId);
      const r = await openUpiCheckout({ order, orderNumber: 'Boost', description: `Boost a post for ${days} days`, phone, email });
      if (r.kind === 'success') {
        try {
          await verifyBoost(s.listingId, r.orderId, r.paymentId, r.signature);
          setMessage('Done! Your post is featured now.');
          await load();
        } catch {
          await checkAgain(s.listingId, 'We are confirming your payment. Check again in a minute.');
        }
      } else {
        await checkAgain(s.listingId, r.kind === 'error' ? `${r.message} You can try again.` : 'Payment not completed. You can try again.');
      }
    } catch (e) {
      setError(errorMessage(e, 'Could not start payment.'));
    } finally {
      setBusy(null);
    }
  };

  const total = (f: (s: MarketStat) => number) => (stats ?? []).reduce((a, s) => a + f(s), 0);

  return (
    <div className="mk-page">
      <PageHeader title="My dashboard" subtitle="How your posts are doing" />
      <div className="content-pad narrow stack">
        {message && <div className="mk-note" role="status"><Check size={16} /> {message}</div>}
        {error && <ErrorCard message={error} onRetry={() => { setError(null); void load(); }} retryLabel="Check again" />}
        {stats == null ? (
          <ListSkeleton count={3} height={150} />
        ) : stats.length === 0 ? (
          <EmptyState icon={<ChartColumn size={32} />} title="No posts yet" text="Post a house, a job or an item in the Sndmart Android app. Then see here how many people look at it, save it and send offers." />
        ) : (
          <>
            <div className="mk-stats">
              <StatTile icon={<Eye size={18} />} value={total((s) => s.views7d)} label="Views (7 days)" />
              <StatTile icon={<Heart size={18} />} value={total((s) => s.favourites)} label="Saved by" />
              <StatTile icon={<Tag size={18} />} value={total((s) => s.offers)} label="Offers" />
            </div>
            <h3 className="mk-maptitle">Your posts</h3>
            {stats.map((s) => {
              const st = statusText(s.status);
              return (
                <article key={s.listingId} className="mk-dash">
                  <button className="mk-dash-top" onClick={() => navigate(`/market/${s.listingId}`)}>
                    <span className="mk-dash-title"><b>{s.title}</b><small>{rupeesText(s.price)}</small></span>
                    <span className="mk-dash-tags">
                      <em className={`mk-tag ${st.tone}`}>{st.text}</em>
                      {s.featured && <em className="mk-tag gold"><Star size={11} fill="currentColor" /> Featured</em>}
                    </span>
                  </button>
                  <div className="mk-dash-metrics">
                    <span><Eye size={15} /> {plural(s.viewsTotal, 'view')} <i>· {s.views7d} this week</i></span>
                    <span><Heart size={15} /> {s.favourites} saved</span>
                    <span><Tag size={15} /> {plural(s.offers, 'offer')} {s.offersPending > 0 && <i className="wait">· {s.offersPending} waiting</i>}</span>
                  </div>
                  {s.offersPending > 0 && <button className="mk-link small" onClick={() => navigate('/market/offers')}>Answer offers</button>}
                  {s.status === 'live' && canBoost && (
                    <button className="mk-boost" disabled={busy != null} onClick={() => setBoostFor(s)}>
                      <Rocket size={17} /> {busy === s.listingId ? 'Opening payment…' : s.featured ? 'Boost again' : 'Boost this post'}
                    </button>
                  )}
                </article>
              );
            })}
            <p className="muted small center">To post, edit or mark as sold, use the Sndmart Android app.</p>
          </>
        )}
      </div>
      <Modal
        open={boostFor != null}
        onClose={() => setBoostFor(null)}
        title="Boost this post"
        footer={<>
          <button className="btn btn-text" onClick={() => setBoostFor(null)}>Cancel</button>
          <button className="btn btn-primary" onClick={() => boostFor && void startBoost(boostFor)}>Pay {rupeesText(price)}</button>
        </>}
      >
        <div className="mk-boostinfo">
          <span className="mk-boost-icon"><Rocket size={24} /></span>
          {boostFor && <b className="mk-boost-for">{boostFor.title}</b>}
          {[`Shows at the top of the Marketplace for ${days} days`, 'Gets a ⭐ Featured tag', 'The safety checks stay the same'].map((t) => (
            <p key={t}><Check size={16} /> {t}</p>
          ))}
          <p className="mk-boost-fee">Fee: {rupeesText(price)} for {days} days</p>
          <small className="muted">You pay by UPI on the next screen.</small>
        </div>
      </Modal>
    </div>
  );
}

const plural = (n: number, word: string) => `${n.toLocaleString('en-IN')} ${word}${n === 1 ? '' : 's'}`;

function StatTile({ icon, value, label }: { icon: ReactNode; value: number; label: string }) {
  return (
    <div className="mk-stat">
      {icon}
      <b>{value.toLocaleString('en-IN')}</b>
      <small>{label}</small>
    </div>
  );
}
