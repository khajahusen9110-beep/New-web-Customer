import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CenterSpinner } from '../components/ui';
import { toast } from '../components/ui';
import { useSession } from '../store/session';
import { rupees } from './format';
import { ItemRow } from './Items';
import { pickItems, useExtras } from './marketing';
import { useMenu } from './menuStore';
import SfLogin from './SfLogin';
import { CartBar, SfHeader, SfPage, usePreviewToken, useStorefront } from './StorefrontApp';

const KIND_TEXT: Record<string, string> = { earn: 'Order delivered', redeem: 'Spent on an order', refund: 'Order cancelled, points back', referral: 'A friend ordered with your code', adjust: 'From the shop' };

/** The customer's points, referral code, wishlist and orders to rate, on this website. */
export default function AccountPage() {
  const sf = useStorefront();
  const isLoggedIn = useSession((s) => s.isLoggedIn);
  const account = useExtras((s) => s.account);
  const loadAccount = useExtras((s) => s.loadAccount);
  const { menu } = useMenu(sf.id, usePreviewToken());
  const items = useMemo(() => (menu ?? []).flatMap((c) => c.items), [menu]);

  useEffect(() => {
    if (isLoggedIn) loadAccount(sf.id);
  }, [isLoggedIn, sf.id, loadAccount]);

  const share = async (code: string, discount: number) => {
    const text = `Order from ${sf.vendor.name} and get ${rupees(discount)} off your first order with my code ${code}: ${sf.url}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        toast('Copied. Paste it in WhatsApp.');
      }
    } catch {
      // the customer closed the share sheet
    }
  };

  return (
    <>
      <SfHeader title="My account" back="/" />
      <SfPage>
        {!isLoggedIn ? (
          <SfLogin onDone={() => undefined} />
        ) : !account ? (
          <CenterSpinner />
        ) : (
          <>
            {account.points && (
              <div className="sf-card">
                <h3>Your points: {account.points.balance}</h3>
                <p className="sf-tight">
                  Worth {rupees(account.points.balance * account.points.point_value, 2)}. You earn {Number(account.points.earn_per_100)} points on every {rupees(100)} when an order is delivered,
                  and can spend them at the checkout from {account.points.min} points.
                </p>
                {account.points.history.map((h, i) => (
                  <div key={i} className="sf-line sf-small">
                    <span>
                      {h.on} • {KIND_TEXT[h.kind] ?? h.note}
                    </span>
                    <span>{h.points > 0 ? `+${h.points}` : h.points}</span>
                  </div>
                ))}
              </div>
            )}
            {account.referral && (
              <div className="sf-card">
                <h3>Invite a friend</h3>
                {account.referral.code ? (
                  <>
                    <p className="sf-tight">
                      Your friend gets {rupees(account.referral.discount)} off the first order with your code{account.referral.reward_points > 0 ? `, and you get ${account.referral.reward_points} points when it is delivered` : ''}.
                    </p>
                    <p className="sf-otp-code">{account.referral.code}</p>
                    <button className="sf-btn" onClick={() => share(account.referral!.code!, account.referral!.discount)}>
                      Share my code
                    </button>
                    {account.referral.joined > 0 && <p className="sf-muted sf-small">{account.referral.joined} friend(s) ordered with your code.</p>}
                  </>
                ) : (
                  <p className="sf-tight">You get your own code to share after your first order is delivered.</p>
                )}
              </div>
            )}
            {account.to_review.some((o) => (o.items ?? []).length > o.reviewed.filter((r) => r !== 'shop').length) && (
              <div className="sf-card">
                <h3>Rate your orders</h3>
                {account.to_review.map((o) => (
                  <Link key={o.order_id} to={`/order/${o.order_id}`} className="sf-line">
                    <span>
                      {o.on} • {(o.items ?? []).map((x) => x.name).slice(0, 2).join(', ')}
                    </span>
                    <span className="sf-link-btn">Rate ›</span>
                  </Link>
                ))}
              </div>
            )}
            <h3>Your wishlist</h3>
            {account.wishlist.length === 0 ? (
              <p className="sf-muted">Tap the heart on an item to keep it here.</p>
            ) : !menu ? (
              <CenterSpinner />
            ) : (
              pickItems(items, account.wishlist).map((i) => <ItemRow key={i.id} item={i} />)
            )}
          </>
        )}
      </SfPage>
      <CartBar />
    </>
  );
}
