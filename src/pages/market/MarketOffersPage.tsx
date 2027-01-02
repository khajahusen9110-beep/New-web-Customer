// My offers: on my posts, and the ones I made. Same as the app's MarketOffersScreen.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, MessageCircle, Phone, Star, Tag as TagIcon } from 'lucide-react';
import { useSession } from '../../store/session';
import { marketRupees, offerTag, shortDate, whatsAppUrl, type MarketOffer, type MarketUnlock } from '../../lib/market';
import {
  createUnlockOrder, getContact, getMyOffers, getOfferLocation, getUnlockInfo, rateSeller, respondOffer, syncUnlock, verifyUnlock,
  withdrawOffer,
} from '../../lib/marketApi';
import { openUpiCheckout } from '../../lib/razorpay';
import { EmptyState, Field, MarketNav, Notice, RateDialog, SafetyDialog, SectionHead, Sheet, Skeleton, Tag, TopBar } from './parts';

export default function MarketOffersPage() {
  const navigate = useNavigate();
  const { userId, userPhone, userEmail } = useSession();
  const [offers, setOffers] = useState<MarketOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [numbers, setNumbers] = useState<Record<string, string>>({});
  const [safetyFor, setSafetyFor] = useState<[MarketOffer, MarketUnlock] | null>(null);
  const [counterFor, setCounterFor] = useState<MarketOffer | null>(null);
  const [counter, setCounter] = useState('');
  const [rateFor, setRateFor] = useState<MarketOffer | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userId) return;
    getMyOffers(userId).then(setOffers).catch((e: Error) => setError(e.message)).finally(() => setLoading(false));
  }, [userId, reload]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      setMessage(ok);
      setError(null);
      setReload((r) => r + 1);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  /** Gets the number from the server and opens WhatsApp with a first message. */
  const reveal = async (o: MarketOffer, win: Window | null) => {
    try {
      const number = (await getContact(o.id))?.replace(/\D/g, '') ?? '';
      if (!number) { win?.close(); return setError('The number is not available.'); }
      setNumbers((n) => ({ ...n, [o.id]: number }));
      setError(null);
      const url = whatsAppUrl(number, `Hi, I saw your listing "${o.listingTitle}" on Sndmart.`);
      if (win) win.location.href = url;
      else window.open(url, '_blank', 'noopener');
    } catch (e) {
      win?.close();
      setError((e as Error).message);
    }
  };

  const pay = async (o: MarketOffer) => {
    setBusy(true);
    try {
      const order = await createUnlockOrder(o.id);
      const r = await openUpiCheckout({ order, orderNumber: 'Sndmart Marketplace', phone: userPhone, email: userEmail });
      if (r.kind === 'success') {
        const ok = await verifyUnlock(o.id, r.orderId, r.paymentId, r.signature).then(() => true, () => false);
        if (!ok) await syncUnlock(o.id);
        if (ok) { setMessage('Payment received.'); await reveal(o, null); }
        else setError('We are confirming your payment. Tap the WhatsApp button again in a minute.');
      } else {
        // the payment may still have gone through in the UPI app: the server checks with Razorpay
        await syncUnlock(o.id);
        setError(r.kind === 'error' ? r.message : 'Payment not completed. You can try again.');
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const begin = (o: MarketOffer) => getUnlockInfo(o.id).then((u) => { setSafetyFor([o, u]); setError(null); }).catch((e: Error) => setError(e.message));

  const openPlace = (o: MarketOffer) =>
    getOfferLocation(o.id)
      .then(([lat, lng]) => window.open(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`, '_blank', 'noopener'))
      .catch((e: Error) => setError(e.message));

  const selling = offers.filter((o) => o.sellerSide);
  const buying = offers.filter((o) => !o.sellerSide);
  const card = (o: MarketOffer) => (
    <OfferCard key={o.id} o={o} number={numbers[o.id]} busy={busy}
      onOpen={() => navigate(`/market/${o.listingId}`)}
      onAccept={() => run(() => respondOffer(o.id, 'accept'), 'Offer accepted. The buyer can now open your WhatsApp.')}
      onReject={() => run(() => respondOffer(o.id, 'reject'), 'Offer rejected.')}
      onCounter={() => { setCounter(''); setCounterFor(o); }}
      onWithdraw={() => run(() => withdrawOffer(o.id), 'Offer withdrawn.')}
      onWhatsApp={() => begin(o)} onRate={() => setRateFor(o)} onPlace={() => openPlace(o)} />
  );
  const fee = safetyFor && safetyFor[1].required && !safetyFor[1].paid ? safetyFor[1].amount : null;

  return (
    <div className="mk" data-testid="market-offers">
      <TopBar title="My offers" onBack={() => navigate('/market')} />
      <div className="mk-wrap">
        <div className="mk-stack">
          {message && <Notice tone="success" text={message} />}
          {error && <Notice text={error} />}
          {loading ? <><Skeleton height={140} /><Skeleton height={140} /></> : offers.length === 0 ? (
            <EmptyState icon={<TagIcon size={28} />} title="Nothing here yet" body="Numbers you asked for and second-hand offers show here, and buyers of your own posts too." />
          ) : null}
          {selling.length > 0 && <SectionHead title="On your posts" sub={`${selling.length} ${selling.length === 1 ? 'buyer' : 'buyers'}`} />}
          {selling.map(card)}
          {buying.length > 0 && <SectionHead title="Posts you asked about" sub={`${buying.length} ${buying.length === 1 ? 'post' : 'posts'}`} />}
          {buying.map(card)}
        </div>
      </div>
      <MarketNav selected="offers" />

      <SafetyDialog open={!!safetyFor} fee={fee}
        intro={safetyFor?.[0].sellerSide ? 'Before you talk to the buyer, please read this.' : safetyFor?.[0].isContact ? 'Before you talk to the owner, please read this.' : 'The seller accepted your offer. Before you talk to the seller, please read this.'}
        confirmLabel={fee != null ? `I agree, pay ${marketRupees(fee)}` : 'I agree, open WhatsApp'}
        onClose={() => setSafetyFor(null)}
        onAgree={() => {
          const o = safetyFor![0];
          setSafetyFor(null);
          if (fee != null) void pay(o);
          // a tab is opened at the tap, so the browser does not block it as a pop-up
          else void reveal(o, window.open('about:blank', '_blank'));
        }} />
      <RateDialog open={!!rateFor} busy={busy} onClose={() => setRateFor(null)}
        onSend={(stars, note) => { const o = rateFor!; setRateFor(null); void run(() => rateSeller(o.id, stars, note), 'Thank you for rating.'); }} />
      <Sheet open={!!counterFor} onClose={() => setCounterFor(null)} title="Your counter offer"
        footer={<><button className="mk-btn secondary" onClick={() => setCounterFor(null)}>Cancel</button>
          <button className="mk-btn primary" disabled={!(Number(counter) > 0)} onClick={() => { const o = counterFor!; setCounterFor(null); void run(() => respondOffer(o.id, 'counter', Number(counter)), 'Counter offer sent.'); }}>Send</button></>}>
        <div className="mk-sm">The buyer offered {marketRupees(counterFor?.amount ?? 0)}. Send the price you want.</div>
        <Field label="Amount" value={counter} onChange={(v) => setCounter(v.replace(/\D/g, '').slice(0, 9))} prefix="₹" number />
      </Sheet>
    </div>
  );
}

function OfferCard({ o, number, busy, onOpen, onAccept, onReject, onCounter, onWithdraw, onWhatsApp, onRate, onPlace }: {
  o: MarketOffer; number?: string; busy: boolean; onOpen: () => void; onAccept: () => void; onReject: () => void; onCounter: () => void;
  onWithdraw: () => void; onWhatsApp: () => void; onRate: () => void; onPlace: () => void;
}) {
  const [tag, tone] = offerTag(o);
  return (
    <div className="mk-card" data-testid="mk-offer-card">
      <div className="mk-row" style={{ alignItems: 'flex-start' }}>
        <button className="mk-grow mk-title mk-clamp2" style={{ textAlign: 'left', background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'inherit' }} onClick={onOpen}>{o.listingTitle}</button>
        <Tag text={tag} tone={tone} />
      </div>
      {o.isContact ? <div className="mk-sm" style={{ marginTop: 10 }}>{o.sellerSide ? 'A buyer asked for your number.' : "You asked for the owner's number."}</div> : (
        <div className="mk-row" style={{ marginTop: 10, alignItems: 'baseline' }}>
          <span className="mk-sm">{o.isMine ? 'You offered' : o.sellerSide ? 'Buyer offered' : 'Seller replied'}</span>
          <span className="mk-price">{marketRupees(o.amount)}</span>
        </div>
      )}
      {o.message?.trim() && <div className="mk-sm" style={{ marginTop: 8, padding: 10, borderRadius: 12, background: 'var(--mk-canvas)', color: 'var(--mk-ink)' }}>"{o.message}"</div>}
      {shortDate(o.createdAt) && <div className="mk-cap" style={{ marginTop: 6 }}>{shortDate(o.createdAt)}</div>}
      {o.status === 'pending' && !o.isMine && (
        <div className="mk-row" style={{ marginTop: 14 }}>
          <button className="mk-btn primary compact mk-grow" onClick={onAccept}>Accept</button>
          {o.sellerSide && <button className="mk-btn secondary compact mk-grow" onClick={onCounter}>Counter</button>}
          <button className="mk-btn secondary danger compact mk-grow" onClick={onReject}>Reject</button>
        </div>
      )}
      {o.status === 'pending' && o.isMine && <button className="mk-btn secondary compact" style={{ marginTop: 12 }} onClick={onWithdraw}>Withdraw offer</button>}
      {o.status === 'accepted' && (
        <>
          <button className="mk-btn primary block" style={{ marginTop: 14 }} disabled={busy} onClick={onWhatsApp}>
            <MessageCircle size={18} />{busy ? 'Please wait...' : o.sellerSide ? 'WhatsApp the buyer' : o.isContact ? 'WhatsApp the owner' : 'WhatsApp the seller'}
          </button>
          {number && <div className="mk-row" style={{ marginTop: 10 }}><Phone size={16} color="var(--mk-ink2)" /><b style={{ fontSize: 14 }}>Number: {number}</b></div>}
          {!o.sellerSide && (
            <div className="mk-row" style={{ marginLeft: -10, flexWrap: 'wrap' }}>
              <button className="mk-btn text" onClick={onPlace}><MapPin size={18} />See exact place</button>
              <button className="mk-btn text" onClick={onRate}><Star size={18} />Rate this seller</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
