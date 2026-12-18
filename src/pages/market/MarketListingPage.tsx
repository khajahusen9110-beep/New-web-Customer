import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Heart, Play, Share2, Smartphone } from 'lucide-react';
import { useSession } from '../../store/session';
import { ErrorCard, ListSkeleton, PageHeader, toast } from '../../components/ui';
import { BadgeRow, GoldKey, RadarTag, SafetySheet, TrustTemp } from '../../components/MarketBits';
import {
  blockSeller, favoriteIds, getListingDetail, isKannada, makeOffer, ratingLabel, reportListing, reportSeller, rupeesText, setFavorite, trackView,
  translateListing, type MarketDetail,
} from '../../lib/market';
import { errorMessage } from '../../lib/utils';

const REPORT_REASONS: [string, string][] = [
  ['scam', 'Looks like a scam'], ['fake', 'Fake or not real'], ['wrong_info', 'Wrong information'],
  ['sold', 'Already sold'], ['banned_item', 'Not allowed item'], ['abusive', 'Abusive'], ['other', 'Other'],
];

const SELLER_REASONS: [string, string][] = [
  ['scam', 'Asked me for money or advance'], ['fake', 'Fake or not real seller'], ['abusive', 'Rude or abusive'],
  ['wrong_info', 'Posts wrong information'], ['other', 'Other'],
];

const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=in.sndmart.app';
const isAndroid = () => typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);
// Chrome on Android opens sndmart://market/<id> in the Sndmart app; without the app (or with an old one) it goes to the Play Store.
const appLink = (id: string) =>
  `intent://market/${id}#Intent;scheme=sndmart;package=in.sndmart.app;S.browser_fallback_url=${encodeURIComponent(PLAY_STORE_URL)};end`;

export default function MarketListingPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const userId = useSession((s) => s.userId);
  const [d, setD] = useState<MarketDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [video, setVideo] = useState(false);
  const [dialog, setDialog] = useState<'safety' | 'offer' | 'report' | 'sellerReport' | 'block' | null>(null);
  const [fav, setFav] = useState(false);
  const [tr, setTr] = useState<{ title: string; description: string | null } | null>(null);
  const [showTr, setShowTr] = useState(false);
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

  useEffect(() => { trackView(id); }, [id]);
  useEffect(() => { if (userId) void favoriteIds().then((s) => setFav(s.has(id))); else setFav(false); }, [id, userId]);

  const mine = !!d && d.sellerId === userId;
  const toggleFav = async () => {
    if (!userId) return needLogin();
    const next = !fav; setFav(next);
    try { await setFavorite(id, next); } catch (e) { setFav(!next); toast(errorMessage(e, 'Could not save.')); }
  };
  const share = async () => {
    if (!d) return;
    const url = `${window.location.origin}/market/${d.listing.id}`;
    const text = `${d.listing.title} · ${rupeesText(d.listing.price, d.listing.period)}`;
    try {
      if (navigator.share) await navigator.share({ title: d.listing.title, text, url });
      else { await navigator.clipboard.writeText(`${text}\n${url}`); toast('Link copied.'); }
    } catch { /* the person closed the share sheet */ }
  };
  const translate = async () => {
    if (!d) return;
    if (tr) { setShowTr(!showTr); return; }
    setBusy(true);
    try { setTr(await translateListing(d.listing.title, d.description, isKannada(d.listing.title + (d.description ?? '')) ? 'en' : 'kn')); setShowTr(true); }
    catch (e) { toast(errorMessage(e, 'Could not translate right now.')); }
    setBusy(false);
  };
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
  const sendSellerReport = async () => {
    if (!d) return;
    setBusy(true);
    try { await reportSeller(d.sellerId, reason, msg); toast('Thank you. We will look at this seller.'); setDialog(null); setMsg(''); }
    catch (e) { toast(errorMessage(e, 'Could not send the report.')); }
    setBusy(false);
  };
  const doBlock = async () => {
    if (!d) return;
    setBusy(true);
    try { await blockSeller(d.sellerId); toast('Seller blocked.'); navigate(-1); }
    catch (e) { toast(errorMessage(e, 'Could not block this seller.')); }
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
            <div className="mk-actionrow">
              {d.listing.featured && <span className="mk-featured">⭐ Featured</span>}
              <button className="mk-link" onClick={() => void share()}><Share2 size={16} /> Share</button>
              {isAndroid() && <a className="mk-link" href={appLink(d.listing.id)}><Smartphone size={16} /> Open in app</a>}
              {!mine && <button className="mk-link" onClick={() => void toggleFav()} aria-pressed={fav}><Heart size={16} fill={fav ? '#e11d48' : 'none'} color={fav ? '#e11d48' : 'currentColor'} /> {fav ? 'Saved' : 'Save'}</button>}
            </div>
            <h2 className="mk-title">{showTr && tr ? tr.title : d.listing.title}</h2>
            <div className="mk-bigprice">{rupeesText(d.listing.price, d.listing.period)}</div>
            {d.deposit != null && d.deposit > 0 && <p>Deposit: {rupeesText(d.deposit)}</p>}
            <p className="muted small">{[d.listing.categoryName, d.listing.locality].filter(Boolean).join(' · ')}</p>
            <div><TrustTemp listing={d.listing} /></div>
            <BadgeRow badges={d.listing.badges} />
            {!mine && live && <GoldKey onClick={openOffer} />}
            {d.listing.needsConfirmation && <div className="mk-note">The seller has not confirmed lately that this is still available. Ask before you go.</div>}
            {d.description && <p className="mk-desc">{showTr && tr?.description ? tr.description : d.description}</p>}
            <button className="mk-link" disabled={busy} onClick={() => void translate()}>
              {showTr ? 'Show original' : isKannada(d.listing.title + (d.description ?? '')) ? '🌐 Translate to English' : '🌐 ಕನ್ನಡದಲ್ಲಿ ನೋಡಿ (Kannada)'}
            </button>
            {d.facts.length > 0 && (
              <div className="mk-box">{d.facts.map((f) => (
                <div key={f.key} className="mk-kv"><span className="muted">{f.label}</span><b>{f.value}</b></div>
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
              <p className="small"><b>{ratingLabel(d.listing.rating, d.listing.ratingCount) ? `${ratingLabel(d.listing.rating, d.listing.ratingCount)} from buyers` : 'No ratings yet'}</b></p>
              <p className="muted small">🔒 The seller's WhatsApp number is hidden. It opens only after the seller accepts your offer.</p>
              <p className="mk-warn">Never pay any advance before you see the place and meet the seller. Sndmart never asks for OTP or UPI PIN.</p>
            </div>
            {d.history.length > 0 && <div className="mk-box"><b>Listing history</b>{d.history.map((h) => <p key={h} className="muted small">{h}</p>)}</div>}
            {mine ? <p className="muted">This is your listing.</p>
              : userId && (
                <div className="mk-actionrow">
                  <button className="mk-link danger" onClick={() => setDialog('report')}>Report listing</button>
                  <button className="mk-link danger" onClick={() => { setReason('scam'); setDialog('sellerReport'); }}>Report seller</button>
                  <button className="mk-link" onClick={() => setDialog('block')}>Block seller</button>
                </div>
              )}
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
      {dialog === 'block' && d && (
        <div className="menu-sheet-backdrop" onClick={() => setDialog(null)} role="presentation">
          <div className="menu-sheet mk-why" role="dialog" aria-label="Block this seller" onClick={(e) => e.stopPropagation()}>
            <h3>Block this seller?</h3>
            <p className="muted small">You will not see this seller's posts any more, and they cannot send you offers.</p>
            <button className="btn btn-primary" disabled={busy} onClick={() => void doBlock()}>Block</button>
            <button className="mk-link" onClick={() => setDialog(null)}>Cancel</button>
          </div>
        </div>
      )}
      {(dialog === 'offer' || dialog === 'report' || dialog === 'sellerReport') && d && (
        <div className="menu-sheet-backdrop" onClick={() => setDialog(null)} role="presentation">
          <div className="menu-sheet mk-why" role="dialog" aria-label={dialog === 'offer' ? 'Make an offer' : dialog === 'sellerReport' ? 'Report this seller' : 'Report this listing'} onClick={(e) => e.stopPropagation()}>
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
                <h3>{dialog === 'sellerReport' ? 'Report this seller' : 'Report this listing'}</h3>
                {(dialog === 'sellerReport' ? SELLER_REASONS : REPORT_REASONS).map(([k, label]) => (
                  <label key={k} className="mk-radio"><input type="radio" name="reason" checked={reason === k} onChange={() => setReason(k)} /> {label}</label>
                ))}
                <textarea className="mk-input" rows={2} maxLength={500} placeholder="Details (optional)" value={msg} onChange={(e) => setMsg(e.target.value)} />
                <button className="btn btn-primary" disabled={busy} onClick={() => void (dialog === 'sellerReport' ? sendSellerReport() : sendReport())}>Report</button>
              </>
            )}
            <button className="mk-link" onClick={() => setDialog(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
