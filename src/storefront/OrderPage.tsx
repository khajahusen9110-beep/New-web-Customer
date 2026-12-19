import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CenterSpinner, ErrorCard, toast } from '../components/ui';
import { errorMessage, rupees, shortDateTime } from '../lib/utils';
import { useSession } from '../store/session';
import { getWebsiteOrder, type QuoteLine, type WebsiteOrder } from './api';
import { payWebsiteOrder } from './pay';
import { SfHeader, SfPage } from './StorefrontApp';

const STEPS: Record<string, string> = {
  pending: 'Waiting for the hotel to accept',
  confirmed: 'Accepted by the hotel',
  preparing: 'Being prepared',
  ready: 'Ready, a rider is on the way to the hotel',
  out_for_delivery: 'On the way to you',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  rejected: 'The hotel could not take this order',
};

export default function OrderPage() {
  const { id = '' } = useParams();
  const [order, setOrder] = useState<(WebsiteOrder & { order_items: QuoteLine[] }) | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const { userPhone, userEmail } = useSession();

  useEffect(() => {
    let alive = true;
    const load = () =>
      getWebsiteOrder(id)
        .then((o) => alive && setOrder(o))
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
            <p className="sf-status">{STEPS[order.status] ?? order.status}</p>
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
            <div className="sf-line">
              <span>Delivery</span>
              <span>{order.delivery_fee > 0 ? rupees(order.delivery_fee, 2) : 'Free'}</span>
            </div>
            <div className="sf-line">
              <b>Total</b>
              <b>{rupees(order.advance_total ?? order.total_amount, 2)}</b>
            </div>
            <p className="sf-muted sf-small">
              {shortDateTime(order.created_at)} • {order.payment_method === 'cash' ? 'Cash on delivery' : 'UPI'}
            </p>
          </div>
        )}
        <Link to="/" className="sf-link-btn">
          Back to the menu
        </Link>
      </SfPage>
    </>
  );
}
