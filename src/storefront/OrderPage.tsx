import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CenterSpinner, ErrorCard, toast } from '../components/ui';
import { errorMessage } from '../lib/utils';
import { indiaTime, rupees } from './format';
import { useSession } from '../store/session';
import { getOwnDeliveryOtp, syncRazorpayPayment } from '../lib/repository';
import { getWebsiteOrder, type QuoteLine, type WebsiteOrder } from './api';
import { payWebsiteOrder } from './pay';
import { orderPollMs, usePoll } from './poll';
import { PAID_PARAM } from './payHome';
import { bookedLabel } from './categories';
import { SfHeader, SfPage, useStorefront } from './StorefrontApp';
import { ReviewForm } from './OffersUi';
import { canAskReturn, getReturn, refundText, requestReturn, RETURN_STATUS, type ReturnKind, type ReturnRequest } from './business';
import { useExtras } from './marketing';
import { useTable } from './table';
import TableCode from './TableCode';

/** What each order status means to the customer. who = "hotel" or "shop"; own = the seller delivers it itself; table = ordered at a table. */
function stepText(status: string, who: string, own: boolean, pickup: boolean, table: boolean, check?: string | null, served?: boolean): string {
  if (table && status === 'pending' && check === 'waiting') return 'The staff come to your table first';
  if (table && status === 'rejected' && check === 'fake') return 'Cancelled: the staff found nobody at the table';
  if (table && status === 'ready' && served) return 'Served. Enjoy your meal!';
  if (table && status === 'ready') return 'Ready! It comes to your table now';
  if (table && status === 'delivered') return 'Served. Thank you!';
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

/** "Something wrong?": a return, refund or replacement request in the 48 hours after delivery, and the shop's answer. */
function ReturnBox({ order }: { order: WebsiteOrder }) {
  const [req, setReq] = useState<ReturnRequest | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ReturnKind>('refund');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    getReturn(order.id).then(setReq);
  }, [order.id]);
  if (req === undefined) return null;
  if (req)
    return (
      <div className="sf-rate">
        <h3>Your {req.kind === 'replace' ? 'replacement' : req.kind} request</h3>
        <p className="sf-tight">{RETURN_STATUS[req.status]}</p>
        {refundText(req) && <p className="sf-tight">{refundText(req)}</p>}
        {req.vendor_note && <p className="sf-review-reply">{req.vendor_note}</p>}
      </div>
    );
  if (!canAskReturn(order.delivered_at)) return null;
  if (!open)
    return (
      <button className="sf-link-btn" onClick={() => setOpen(true)}>
        Something wrong with this order?
      </button>
    );
  const send = async () => {
    setBusy(true);
    try {
      setReq(await requestReturn(order.id, kind, reason));
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="sf-rate">
      <h3>Something wrong?</h3>
      <div className="sf-seg" role="group" aria-label="What you want">
        {(['refund', 'return', 'replace'] as ReturnKind[]).map((k) => (
          <button key={k} className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>
            {k === 'refund' ? 'Refund' : k === 'return' ? 'Return' : 'Replace'}
          </button>
        ))}
      </div>
      <textarea className="sf-input" rows={3} maxLength={500} placeholder="What went wrong?" value={reason} onChange={(e) => setReason(e.target.value)} />
      <button className="sf-btn" disabled={busy || reason.trim().length < 5} onClick={send}>
        {busy ? 'Sending…' : 'Send to the shop'}
      </button>
      <p className="sf-muted sf-small">The shop decides and gives the money back itself. You can ask within 48 hours of delivery.</p>
    </div>
  );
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
  const tableCode = useTable((s) => s.code);
  const [params, setParams] = useSearchParams();
  const back = params.has(PAID_PARAM);
  const waiting = order?.status === 'pending' && order.table_check === 'waiting';

  // the order's page follows the order
  usePoll(() => setReload((n) => n + 1), orderPollMs(order));
  useEffect(() => {
    let alive = true;
    getWebsiteOrder(id)
      .then(async (o) => {
        const code = o?.delivery_by === 'vendor' && !o.table_name && ['confirmed', 'preparing', 'ready', 'out_for_delivery'].includes(o.status) ? await getOwnDeliveryOtp(id) : null;
        if (alive) {
          setError(null);
          setOrder(o);
          setOtp(code);
        }
      })
      // a look that fails (no signal for a moment) does not wipe the order from the page
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [id, reload]);

  // back from sndmart.in/pay: Razorpay is asked once, the answer is on the page right away
  useEffect(() => {
    if (!back) return;
    let alive = true;
    setPaying('Checking payment…');
    syncRazorpayPayment(id).then((status) => {
      if (!alive) return;
      setPaying(null);
      if (status === 'paid') toast('Payment received. Thank you!');
      setReload((n) => n + 1);
      setParams((q) => { q.delete(PAID_PARAM); return q; }, { replace: true });
    });
    return () => {
      alive = false;
    };
  }, [back, id, setParams]);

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
  const table = order?.table_name ?? null;
  const unpaid = !!order && order.payment_method === 'upi' && order.payment_status !== 'paid' && ['pending', 'confirmed'].includes(order.status);

  return (
    <>
      <SfHeader title="Your order" back="/" />
      <SfPage>
        {error && !order ? (
          <ErrorCard message={error} onRetry={() => setReload((n) => n + 1)} />
        ) : order === undefined ? (
          <CenterSpinner />
        ) : order === null ? (
          <p className="sf-muted">Order not found. Please sign in with the number you ordered from.</p>
        ) : (
          <div className="sf-card">
            <h3>Order #{order.order_number}</h3>
            <p className="sf-status">{stepText(order.status, who, order.delivery_by === 'vendor', pickup, !!table, order.table_check, !!order.table_served_at)}</p>
            {table && (
              <p className="sf-tight">
                For <b>{table}</b>
              </p>
            )}
            {waiting && (
              <div className="sf-gate" role="status">
                <p className="sf-tight">They look at your table once, then your order is cooked. Your next orders go to the kitchen at once.</p>
                {tableCode && <TableCode storefrontId={sf.id} onOk={() => setReload((n) => n + 1)} />}
              </div>
            )}
            {order.status === 'rejected' && order.table_check === 'fake' && <p className="sf-tight">If you sit at {table}, please talk to the staff and order again with the table code.</p>}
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
            {pickup && !table && !['delivered', 'cancelled', 'rejected'].includes(order.status) && (
              <p className="sf-tight">
                Collect from <b>{sf.vendor.name}</b>
                {sf.vendor.address ? `, ${sf.vendor.address}` : ''}
                {sf.fulfilment?.pickup_note ? ` (${sf.fulfilment.pickup_note})` : ''}
              </p>
            )}
            {unpaid && (
              <>
                {!back && <p className="sf-error">Payment not received yet. If money left your account, it will update here in a few minutes.</p>}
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
            {!table && (
              <div className="sf-line">
                <span>{pickup ? 'Pickup' : 'Delivery'}</span>
                <span>{order.delivery_fee > 0 ? rupees(order.delivery_fee, 2) : 'Free'}</span>
              </div>
            )}
            <div className="sf-line">
              <b>Total</b>
              <b>{rupees(order.advance_total ?? order.total_amount, 2)}</b>
            </div>
            {order.status === 'delivered' && (
              <Link to={`/bill/${order.id}`} className="sf-link-btn">
                View bill
              </Link>
            )}
            {order.status === 'delivered' && <ReturnBox order={order} />}
            {order.status === 'delivered' && Date.now() - Date.parse(order.created_at) < 30 * 86_400_000 && <RateOrder order={order} />}
            <p className="sf-muted sf-small">
              {indiaTime(order.created_at)} • {order.payment_method === 'cash' ? (table ? 'Pay in the hotel' : pickup ? `Cash at the ${who}` : 'Cash on delivery') : 'UPI'}
            </p>
          </div>
        )}
        <Link to="/" className="sf-link-btn">
          {table && order?.status !== 'delivered' ? 'Order something more' : who === 'shop' ? 'Back to the shop' : 'Back to the menu'}
        </Link>
      </SfPage>
    </>
  );
}
