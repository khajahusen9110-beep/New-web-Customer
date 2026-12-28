import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { toast } from '../components/ui';
import { useSession } from '../store/session';
import { rupees } from './format';
import type { MenuItem } from './api';
import { bundleFor, bundleText, flashFor, ratingText, saveReview, timeLeft, toggleWishlist, useExtras, type PublicReview } from './marketing';
import { useStorefront } from './StorefrontApp';

/** "-10% Flash sale", "Buy 2 get 1 free", "★ 4.5 (8)" under an item's name. */
export function ItemBadges({ item }: { item: MenuItem }) {
  const ex = useExtras((s) => s.extras);
  const f = flashFor(ex, item.id);
  const b = bundleFor(ex, item.id);
  const r = ratingText(ex.ratings[item.id]);
  if (!f && !b && !r) return null;
  return (
    <div className="sf-badges">
      {f && <span className="sf-tag sf-tag-sale">{Number(f.percent)}% off</span>}
      {b && <span className="sf-tag sf-tag-bundle">{bundleText(b)}</span>}
      {r && <span className="sf-stars">{r}</span>}
    </div>
  );
}

/** The flash-sale price next to the normal one. */
export function SalePrice({ item, price }: { item: MenuItem; price: number | null }) {
  const ex = useExtras((s) => s.extras);
  const f = flashFor(ex, item.id);
  if (!f || price == null) return null;
  return <span className="sf-sale-price"> {rupees(Math.round(price * (100 - f.percent)) / 100, 2)} in the sale</span>;
}

/** Heart: keeps the item on the customer's wishlist (signed in), else opens the sign-in. */
export function WishHeart({ itemId }: { itemId: string }) {
  const sf = useStorefront();
  const navigate = useNavigate();
  const isLoggedIn = useSession((s) => s.isLoggedIn);
  const on = useExtras((s) => s.account?.wishlist.includes(itemId) ?? false);
  const setWish = useExtras((s) => s.setWish);
  const [busy, setBusy] = useState(false);
  if (sf.preview) return null;
  const tap = async () => {
    if (!isLoggedIn) return navigate('/account');
    setBusy(true);
    try {
      const now = await toggleWishlist(sf.id, itemId);
      setWish(itemId, now);
      toast(now ? 'Saved to your wishlist' : 'Removed from your wishlist');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <button className={`sf-heart${on ? ' on' : ''}`} onClick={tap} disabled={busy} aria-pressed={on} aria-label={on ? 'Remove from wishlist' : 'Save to wishlist'}>
      <Heart size={18} fill={on ? 'currentColor' : 'none'} />
    </button>
  );
}

/** The sales running now, with the time left. */
export function FlashBanner() {
  const ex = useExtras((s) => s.extras);
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, []);
  const live = ex.flash_sales.filter((f) => Date.parse(f.ends_at) > Date.now());
  if (live.length === 0 && ex.bundles.length === 0) return null;
  return (
    <div className="sf-flash" role="region" aria-label="Offers">
      {live.map((f) => (
        <div key={f.id} className="sf-flash-row">
          <b>{f.title}</b>
          <span>
            {Number(f.percent)}% off {f.product_ids.length ? 'on selected items' : 'on everything'}
          </span>
          <span className="sf-flash-time">{timeLeft(f.ends_at)}</span>
        </div>
      ))}
      {ex.bundles.map((b) => (
        <div key={b.id} className="sf-flash-row">
          <b>{b.title}</b>
          <span>{b.product_ids.length ? 'on selected items' : 'on everything'}</span>
        </div>
      ))}
    </div>
  );
}

/** "Earn points" and "Have a friend's code?" on the home page. */
export function RewardsNote() {
  const ex = useExtras((s) => s.extras);
  if (!ex.loyalty && !ex.referral) return null;
  return (
    <div className="sf-chips">
      {ex.loyalty && <span className="sf-chip">Earn {Number(ex.loyalty.earn_per_100)} points on every {rupees(100)}</span>}
      {ex.referral && <span className="sf-chip">New here? A friend's code gives {rupees(ex.referral.discount)} off</span>}
    </div>
  );
}

function Stars({ n }: { n: number }) {
  return (
    <span className="sf-stars" aria-label={`${n} of 5 stars`}>
      {'★'.repeat(n)}
      <span className="sf-stars-off">{'★'.repeat(5 - n)}</span>
    </span>
  );
}

export function ReviewList({ reviews }: { reviews: PublicReview[] }) {
  const sf = useStorefront();
  if (reviews.length === 0) return null;
  return (
    <ul className="sf-reviews">
      {reviews.map((r) => (
        <li key={r.id}>
          <div>
            <Stars n={r.rating} /> <b>{r.name}</b> <span className="sf-muted sf-small">{r.on}</span>
          </div>
          {r.comment && <p className="sf-tight">{r.comment}</p>}
          {r.reply && (
            <p className="sf-review-reply">
              <b>{sf.vendor.name}:</b> {r.reply}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

/** What customers say, on the home page. */
export function ReviewsBlock() {
  const ex = useExtras((s) => s.extras);
  if (!ex.store_rating && ex.reviews.length === 0) return null;
  return (
    <section className="sf-section" id="sf-reviews">
      <h2>What customers say {ex.store_rating && <span className="sf-stars">{ratingText(ex.store_rating)}</span>}</h2>
      <ReviewList reviews={ex.reviews.slice(0, 6)} />
    </section>
  );
}

/** Stars and a few words for one item (or the shop as a whole) of a delivered order. */
export function ReviewForm({ orderId, productId, name, done }: { orderId: string; productId: string | null; name: string; done: boolean }) {
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [saved, setSaved] = useState(done);
  const [busy, setBusy] = useState(false);
  if (saved) return <p className="sf-muted sf-small">Thank you for rating {name}.</p>;
  const send = async () => {
    setBusy(true);
    try {
      await saveReview(orderId, productId, rating, text);
      setSaved(true);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="sf-review-form">
      <div>
        <b>{name}</b>
      </div>
      <div className="sf-star-pick" role="radiogroup" aria-label={`Rate ${name}`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} role="radio" aria-checked={rating === n} className={n <= rating ? 'on' : ''} onClick={() => setRating(n)} aria-label={`${n} star${n > 1 ? 's' : ''}`}>
            ★
          </button>
        ))}
      </div>
      {rating > 0 && (
        <>
          <textarea className="sf-input" rows={2} maxLength={500} placeholder="A few words (optional)" value={text} onChange={(e) => setText(e.target.value)} />
          <button className="sf-add" disabled={busy} onClick={send}>
            {busy ? 'Saving…' : 'Send'}
          </button>
        </>
      )}
    </div>
  );
}

/** "Your points: 120 (₹120)" with a link to the account page. */
export function PointsLink() {
  const account = useExtras((s) => s.account);
  if (!account?.points) return null;
  return (
    <Link to="/account" className="sf-card sf-order-row">
      <span>
        <b>Your points</b>
        <br />
        <span className="sf-muted sf-small">Spend them at the checkout</span>
      </span>
      <b>{account.points.balance}</b>
    </Link>
  );
}
