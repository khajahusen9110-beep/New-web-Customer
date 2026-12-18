import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Play } from 'lucide-react';
import { useSession } from '../../store/session';
import { ErrorCard, ListSkeleton, PageHeader, toast } from '../../components/ui';
import { BadgeRow, GoldKey, RadarTag, SafetySheet, TrustTemp } from '../../components/MarketBits';
import { getListingDetail, makeOffer, reportListing, rupeesText, type MarketDetail } from '../../lib/market';
import { errorMessage } from '../../lib/utils';

const REPORT_REASONS: [string, string][] = [
  ['scam', 'Looks like a scam'], ['fake', 'Fake or not real'], ['wrong_info', 'Wrong information'],
  ['sold', 'Already sold'], ['banned_item', 'Not allowed item'], ['abusive', 'Abusive'], ['other', 'Other'],
];

export default function MarketListingPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const userId = useSession((s) => s.userId);
  const [d, setD] = useState<MarketDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [video, setVideo] = useState(false);
  const [dialog, setDialog] = useState<'safety' | 'offer' | 'report' | null>(null);
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState('');
  const [msg, setMsg] = useState('');
  const [reason, setReason] = useState('scam');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    getListingDetail(id).then((r) => !cancelled && setD(r)).catch((e) => !cancelled && setError(errorMessage(e, 'Could not load this listing.')));
    return () => { cancelled = true; };
  }, [id, tick]);

  const mine = !!d && d.sellerId === userId;
  const live = d?.listing.status === 'live';
  const needLogin = () => { toast('Please log in first.'); navigate('/auth'); };
  const openOffer = () => (userId ? setDialog('safety') : needLogin());

  const sendOffer = async () => {
    if (!d) return;
    setBusy(true);
    try { await makeOffer(d.listing.id, Number(amount), msg); toast('Offer sent. You will see the answer in My offers.'); setDialog(null); setAmount(''); setMsg(''); }
    catch (e) { toast(errorMessage(e, 'Could not send the offer.')); }
    setBusy(false);
  };
  const sendReport = async () => {
    if (!d) return;
    setBusy(true);
    try { await reportListing(d.listing.id, reason, msg); toast('Thank you. We will check this listing.'); setDialog(null); setMsg(''); }
    catch (e) { toast(errorMessage(e, 'Could not send the report.')); }
    setBusy(false);
  };

  return (
    <div className="mk-page">
      <PageHeader title="Listing" />
      <div className="content-pad narrow stack">
        {error ? <ErrorCard message={error} onRetry={() => setTick(tick + 1)} /> : !d ? <ListSkeleton count={3} height={180} /> : (
          <>
            <div className="mk-gallery">
              {d.photos.length ? d.photos.map((u) => <img key={u} src={u} alt="" loading="lazy" />) : <div className="mk-nophoto" />}
              {d.listing.sellerVerified && <RadarTag />}
            </div>
            {d.videoUrl && (video
              ? <video src={d.videoUrl} controls playsInline autoPlay className="mk-video" />
              : <button className="mk-videobtn" onClick={() => setVideo(true)}><span className="mk-play"><Play size={18} fill="#fff" /></span><span><b>Watch the seller's video</b><small>See the real place before you go</small></span></button>)}
            <h2 className="mk-title">{d.listing.title}</h2>
            <div className="mk-bigprice">{rupeesText(d.listing.price, d.listing.period)}</div>
            {d.deposit != null && d.deposit > 0 && <p>Deposit: {rupeesText(d.deposit)}</p>}
            <p className="muted small">{[d.listing.categoryName, d.listing.locality].filter(Boolean).join(' · ')}</p>
            <div><TrustTemp listing={d.listing} /></div>
            <BadgeRow badges={d.listing.badges} />
            {!mine && live && <GoldKey onClick={openOffer} />}
            {d.listing.needsConfirmation && <div className="mk-note">The seller has not confirmed lately that this is still available. Ask before you go.</div>}
            {d.description && <p className="mk-desc">{d.description}</p>}
            {Object.keys(d.attributes).length > 0 && (
              <div className="mk-box">{Object.entries(d.attributes).map(([k, v]) => (
                <div key={k} className="mk-kv"><span className="muted">{k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())}</span><b>{v}</b></div>
              ))}</div>
            )}
            {d.lat != null && d.lng != null && d.lat !== 0 && (
              <div className="mk-box">
                <b>📍 Where is it</b>
                {d.listing.locality && <p className="muted small">{d.listing.locality}</p>}
                <iframe
                  className="mk-map" title="Map of the item" loading="lazy"
                  src={`https://www.openstreetmap.org/export/embed.html?bbox=${d.lng - 0.006},${d.lat - 0.004},${d.lng + 0.006},${d.lat + 0.004}&layer=mapnik&marker=${d.lat},${d.lng}`}
                />
                <a className="btn" href={`https://www.google.com/maps?q=${d.lat},${d.lng}`} target="_blank" rel="noopener noreferrer">Open in Maps</a>
              </div>
            )}
            <div className="mk-box">
              <b>Seller</b>
              <p>{(d.listing.sellerName ?? 'Seller') + (d.listing.sellerVerified ? '  ✓ Verified by Sndmart' : '')}</p>
              <p className="muted small">🔒 The seller's WhatsApp number is hidden. It opens only after the seller accepts your offer.</p>
              <p className="mk-warn">Never pay any advance before you see the place and meet the seller. Sndmart never asks for OTP or UPI PIN.</p>
            </div>
            {d.history.length > 0 && <div className="mk-box"><b>Listing history</b>{d.history.map((h) => <p key={h} className="muted small">{h}</p>)}</div>}
            {mine ? <p className="muted">This is your listing.</p>
              : userId && <button className="mk-link danger" onClick={() => setDialog('report')}>Report this listing</button>}
            {!mine && live && <div className="mk-stickybar"><button className="mk-offerbtn" onClick={openOffer}>🔑  Make an offer</button></div>}
          </>
        )}
      </div>
      {dialog === 'safety' && d && (
        <SafetySheet
          intro="Your offer goes to the seller. If they accept, you can open their WhatsApp. Please read this first."
          confirmLabel="I agree, make an offer" onAgree={() => setDialog('offer')} onCancel={() => setDialog(null)}
        />
      )}
      {(dialog === 'offer' || dialog === 'report') && d && (
        <div className="menu-sheet-backdrop" onClick={() => setDialog(null)} role="presentation">
          <div className="menu-sheet mk-why" role="dialog" aria-label={dialog === 'offer' ? 'Make an offer' : 'Report this listing'} onClick={(e) => e.stopPropagation()}>
            {dialog === 'offer' ? (
              <>
                <h3>Make an offer</h3>
                <p className="muted small">Asking price: {rupeesText(d.listing.price)}</p>
                <input className="mk-input" inputMode="numeric" placeholder="Your offer (₹)" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 9))} />
                <textarea className="mk-input" rows={2} maxLength={300} placeholder="Message (optional)" value={msg} onChange={(e) => setMsg(e.target.value)} />
                <button className="btn btn-primary" disabled={busy || !(Number(amount) > 0)} onClick={() => void sendOffer()}>Send offer</button>
              </>
            ) : (
              <>
                <h3>Report this listing</h3>
                {REPORT_REASONS.map(([k, label]) => (
                  <label key={k} className="mk-radio"><input type="radio" name="reason" checked={reason === k} onChange={() => setReason(k)} /> {label}</label>
                ))}
                <textarea className="mk-input" rows={2} maxLength={500} placeholder="Details (optional)" value={msg} onChange={(e) => setMsg(e.target.value)} />
                <button className="btn btn-primary" disabled={busy} onClick={() => void sendReport()}>Report</button>
              </>
            )}
            <button className="mk-link" onClick={() => setDialog(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
