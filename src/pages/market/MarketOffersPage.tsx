import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../../store/session';
import { EmptyState, ErrorCard, ListSkeleton, PageHeader, toast } from '../../components/ui';
import { getContact, myOffers, rateSeller, respondOffer, rupeesText, withdrawOffer, type MarketOffer } from '../../lib/market';
import { errorMessage } from '../../lib/utils';
import { SafetySheet } from '../../components/MarketBits';
import { Handshake } from 'lucide-react';

const STATUS: Record<string, string> = {
  pending: 'Waiting for answer', accepted: 'Accepted', rejected: 'Not accepted', countered: 'Counter offer sent', expired: 'Expired', withdrawn: 'Withdrawn',
};

export default function MarketOffersPage() {
  const navigate = useNavigate();
  const userId = useSession((s) => s.userId);
  const [offers, setOffers] = useState<MarketOffer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [contacts, setContacts] = useState<Record<string, { phone: string | null; whatsapp: string | null }>>({});
  const [counter, setCounter] = useState<{ id: string; value: string } | null>(null);
  const [safetyFor, setSafetyFor] = useState<string | null>(null);
  const [rating, setRating] = useState<{ id: string; stars: number; note: string } | null>(null);

  const load = useCallback(() => {
    if (!userId) { navigate('/auth'); return; }
    myOffers(userId).then(setOffers).catch((e) => setError(errorMessage(e, 'Could not load your offers.')));
  }, [userId, navigate]);
  useEffect(load, [load]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); toast(ok); load(); } catch (e) { toast(errorMessage(e, 'Something went wrong.')); }
  };
  const showContact = async (id: string) => {
    try { const c = await getContact(id); setContacts((m) => ({ ...m, [id]: c })); } catch (e) { toast(errorMessage(e, 'Could not load the contact.')); }
  };

  return (
    <div className="mk-page">
      <PageHeader title="My offers" />
      <div className="content-pad narrow stack">
        {error ? <ErrorCard message={error} onRetry={() => { setError(null); load(); }} />
          : !offers ? <ListSkeleton count={3} height={110} />
          : offers.length === 0 ? <EmptyState icon={<Handshake size={30} />} title="No offers yet" text="Open a listing and make an offer. The phone number is shown after the seller accepts." />
          : offers.map((o) => (
            <div key={o.id} className="mk-box">
              <button className="mk-link" onClick={() => navigate(`/market/${o.listingId}`)}><b>{o.listingTitle || 'Listing'}</b></button>
              <p><b>{rupeesText(o.amount)}</b> · {o.isMine ? 'Your offer' : o.sellerSide ? 'Buyer offered' : 'Seller countered'} · <span className={`mk-st ${o.status}`}>{STATUS[o.status] ?? o.status}</span></p>
              {o.message && <p className="muted small">“{o.message}”</p>}
              {o.status === 'pending' && !o.isMine && (
                <div className="mk-actions">
                  <button className="btn btn-primary" onClick={() => void run(() => respondOffer(o.id, 'accept'), 'Offer accepted.')}>Accept</button>
                  <button className="btn" onClick={() => void run(() => respondOffer(o.id, 'reject'), 'Offer rejected.')}>Reject</button>
                  <button className="btn" onClick={() => setCounter({ id: o.id, value: '' })}>Counter</button>
                </div>
              )}
              {o.status === 'pending' && o.isMine && <button className="btn" onClick={() => void run(() => withdrawOffer(o.id), 'Offer withdrawn.')}>Withdraw</button>}
              {o.status === 'accepted' && (contacts[o.id]
                ? <div className="mk-contact">
                    {contacts[o.id].phone && <a className="btn btn-primary" href={`tel:${contacts[o.id].phone}`}>Call {contacts[o.id].phone}</a>}
                    {contacts[o.id].whatsapp && <a className="btn" href={`https://wa.me/${String(contacts[o.id].whatsapp).replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
                    {!contacts[o.id].phone && !contacts[o.id].whatsapp && <p className="muted small">No contact number was shared.</p>}
                  </div>
                : <button className="mk-gold" onClick={() => setSafetyFor(o.id)}><span>🔑</span><span><b>Show phone number</b><small>Please read the safety words first</small></span></button>)}
              {o.status === 'accepted' && !o.sellerSide && (rating?.id === o.id
                ? <div className="mk-box">
                    <div>{[1, 2, 3, 4, 5].map((n) => <button key={n} className="mk-star" aria-label={`${n} stars`} onClick={() => setRating({ ...rating, stars: n })}>{n <= rating.stars ? '★' : '☆'}</button>)}</div>
                    <input className="mk-input" maxLength={300} placeholder="Comment (optional)" value={rating.note} onChange={(e) => setRating({ ...rating, note: e.target.value })} />
                    <div className="mk-actions">
                      <button className="btn btn-primary" onClick={() => void run(() => rateSeller(o.id, rating.stars, rating.note), 'Thank you for rating.').then(() => setRating(null))}>Submit</button>
                      <button className="btn" onClick={() => setRating(null)}>Cancel</button>
                    </div>
                  </div>
                : <button className="mk-link" onClick={() => setRating({ id: o.id, stars: 5, note: '' })}>★ Rate this seller</button>)}
              {counter?.id === o.id && (
                <div className="mk-actions">
                  <input className="mk-input" inputMode="numeric" placeholder="Counter amount (₹)" value={counter.value} onChange={(e) => setCounter({ id: o.id, value: e.target.value.replace(/\D/g, '').slice(0, 9) })} />
                  <button className="btn btn-primary" disabled={!(Number(counter.value) > 0)} onClick={() => void run(() => respondOffer(o.id, 'counter', Number(counter.value)), 'Counter offer sent.').then(() => setCounter(null))}>Send</button>
                </div>
              )}
            </div>
          ))}
      </div>
      {safetyFor && (
        <SafetySheet
          intro="The offer was accepted. Before you talk to the other person, please read this."
          confirmLabel="I agree, show the number"
          onAgree={() => { const id = safetyFor; setSafetyFor(null); void showContact(id); }}
          onCancel={() => setSafetyFor(null)}
        />
      )}
    </div>
  );
}
