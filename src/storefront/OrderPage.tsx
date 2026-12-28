import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CenterSpinner, ErrorCard, toast } from '../components/ui';
import { errorMessage } from '../lib/utils';
import { indiaTime, rupees } from './format';
import { useSession } from '../store/session';
import { getOwnDeliveryOtp } from '../lib/repository';
import { getWebsiteOrder, type QuoteLine, type WebsiteOrder } from './api';
import { payWebsiteOrder } from './pay';
import { bookedLabel } from './categories';
import { SfHeader, SfPage, useStorefront } from './StorefrontApp';
import { ReviewForm } from './OffersUi';
import { useExtras } from './marketing';

/** What each order status means to the customer. who = "hotel" or "shop"; own = the seller delivers it itself. */
function stepText(status: string, who: string, own: boolean, pickup: boolean): string {
  switch (status) {
    case 'pending': return `Waiting for the ${who} to accept`;
    case 'confirmed': return `Accepted by the ${who}`;
    case 'preparing': return who === 'shop' ? 'Being packed' : 'Being prepared';
    case 'ready': return pickup ? `Ready! Collect it at the ${who}` : own ? `Ready, the ${who} will bring it to you` : `Ready, a rider is on the way to the ${who}`;
    case 'out_for_delivery': return 'On the way to you';
    case 'delivered': return pickup ? 'Collected' : 'Delivered';
    case 'cancelled': return 'Cancelled';
    case 'rejected': return `The ${who} could not take this order`;
    default: return status;
  }
}

/** Stars for each item of a delivered order (once each; they can be changed from the account page). */
function RateOrder({ order }: { order: WebsiteOrder & { order_items: QuoteLine[] } }) {
  const sf = useStorefront();
  const account = useExtras((s) => s.account);
  const loadAccount = useExtras((s) => s.loadAccount);
  useEffect(() => {
    if (!account) loadAccount(sf.id);
  }, [account, loadAccount, sf.id]);
  const done = account?.to_review.find((x) => x.order_id === order.id)?.reviewed ?? [];
  const items = [...new Map(order.order_items.filter((l) => l.product_id).map((l) => [l.product_id, l.product_name] as const)).entries()];
  return (
    <div className="sf-rate">
      <h3>How was it?</h3>
      {items.map(([pid, name]) => (
        <ReviewForm key={pid} orderId={order.id} productId={pid} name={name} done={done.includes(pid)} />
      ))}
      <ReviewForm orderId={order.id} productId={null} name={sf.vendor.name} done={done.includes('shop')} />
    </div>
  );
}

export default function OrderPage() {
  const { id = '' } = useParams();
  const sf = useStorefront();
  const who = sf.kind === 'shop' ? 'shop' : 'hotel';
  const [order, setOrder] = useState<(WebsiteOrder & { order_items: QuoteLine[] }) | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [otp, setOtp] = useState<string | null>(null);
  const { userPhone, userEmail } = useSession();

  useEffect(() => {
    let alive = true;
    const load = () =>
      getWebsiteOrder(id)
        .then(async (o) => {
          const code = o?.delivery_by === 'vendor' && ['confirmed', 'preparing', 'ready', 'out_for_delivery'].includes(o.status) ? await getOwnDeliveryOtp(id) : null;
          if (alive) {
            setOrder(o);
            setOtp(code);
          }
        })
        .catch((e: Error) => alive && setError(e.message));
    load();
    const t = setInterval(load, 15_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [id, reload]);

  async function pay(o: WebsiteOrder) {
    setPaying('Opening UPI payment…');
    try {
      const paid = await payWebsiteOrder({ orderId: o.id, orderNumber: o.order_number, phone: userPhone, email: userEmail, onStep: setPaying });
      if (paid !== true) toast(paid);
    } catch (e) {
      toast(errorMessage(e, 'Could not start the payment. Please try again.'));
    } finally {
      setPaying(null);
      setReload((n) => n + 1);
    }
  }

  const pickup = order?.fulfilment === 'pickup';
  const unpaid = !!order && order.payment_method === 'upi' && order.payment_status !== 'paid' && ['pending', 'confirmed'].includes(order.status);

  return (
    <>
      <SfHeader title="Your order" back="/" />
      <SfPage>
        {error ? (
          <ErrorCard message={error} />
        ) : order === undefined ? (
          <CenterSpinner />
        ) : order === null ? (
          <p className="sf-muted">Order not found. Please sign in with the number you ordered from.</p>
        ) : (
          <div className="sf-card">
            <h3>Order #{order.order_number}</h3>
            <p className="sf-status">{stepText(order.status, who, order.delivery_by === 'vendor', pickup)}</p>
            {order.scheduled_for && !['delivered', 'cancelled', 'rejected'].includes(order.status) && (
              <p className="sf-tight">
                {pickup ? 'Ready for you' : 'Booked for'} <b>{bookedLabel(order.scheduled_for)}</b>
              </p>
            )}
            {otp && (
              <div className="sf-otp" role="status">
                <span className="sf-small sf-muted">{pickup ? 'Pickup OTP' : 'Delivery OTP'}</span>
                <b className="sf-otp-code">{otp}</b>
                <span className="sf-small sf-muted">{pickup ? `Tell this code at the ${who} when you take your order. Do not share it before.` : `Give this code to the ${who}'s delivery person when you get your order. Do not share it before.`}</span>
              </div>
            )}
            {pickup && !['delivered', 'cancelled', 'rejected'].includes(order.status) && (
              <p className="sf-tight">
                Collect from <b>{sf.vendor.name}</b>
                {sf.vendor.address ? `, ${sf.vendor.address}` : ''}
                {sf.fulfilment?.pickup_note ? ` (${sf.fulfilment.pickup_note})` : ''}
              </p>
            )}
            {unpaid && (
              <>
                <p className="sf-error">Payment not received yet. If money left your account, it will update here in a few minutes.</p>
                <button className="sf-btn" disabled={!!paying} onClick={() => pay(order)}>
                  {paying ?? `Pay ${rupees(order.total_amount, 2)} by UPI`}
                </button>
              </>
            )}
            {order.order_items.map((l, i) => (
              <div key={i} className="sf-line">
                <span>
                  {l.quantity} × {l.product_name}
                  {l.variant_label ? ` (${l.variant_label})` : ''}
                </span>
                <span>{rupees(l.quantity * l.unit_price, 2)}</span>
              </div>
            ))}
            {!!order.discount_amount && (
              <div className="sf-line">
                <span>Discount</span>
                <span>− {rupees(order.discount_amount, 2)}</span>
              </div>
            )}
            <div className="sf-line">
              <span>{pickup ? 'Pickup' : 'Delivery'}</span>
              <span>{order.delivery_fee > 0 ? rupees(order.delivery_fee, 2) : 'Free'}</span>
            </div>
            <div className="sf-line">
              <b>Total</b>
              <b>{rupees(order.advance_total ?? order.total_amount, 2)}</b>
            </div>
            {order.status === 'delivered' && Date.now() - Date.parse(order.created_at) < 30 * 86_400_000 && <RateOrder order={order} />}
            <p className="sf-muted sf-small">
              {indiaTime(order.created_at)} • {order.payment_method === 'cash' ? (pickup ? `Cash at the ${who}` : 'Cash on delivery') : 'UPI'}
            </p>
          </div>
        )}
        <Link to="/" className="sf-link-btn">
          {who === 'shop' ? 'Back to the shop' : 'Back to the menu'}
        </Link>
      </SfPage>
    </>
  );
}
