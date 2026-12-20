import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { storeFeedback } from '../lib/storeFeedback';
import {
  Bike,
  Check,
  Clock,
  CreditCard,
  LocateFixed,
  Hourglass,
  Map as MapIcon,
  MessageCircle,
  Phone,
  RefreshCw,
  ShieldCheck,
  Star,
  XCircle,
} from 'lucide-react';
import { BillRow, CenterSpinner, ErrorCard, FeesBreakdownRow, Modal, PageHeader, Spinner, toast } from '../components/ui';
import { TrackingMap } from '../components/MapView';
import { CashbackNote } from '../components/CashbackNote';
import {
  createRazorpayOrder,
  getAddressById,
  getDeliveryAssignment,
  getOwnDeliveryOtp,
  getDeliveryPartner,
  getOrderById,
  getOrderItems,
  getOrderStatusHistory,
  getReviewedOrderIds,
  isAssignmentAccepted,
  submitDeliveryPartnerReview,
  submitVendorReview,
  verifyRazorpayPayment,
  getOrderCancellationReason,
  isAwaitingUpiPayment,
  syncRazorpayPayment,
  UPI_PAYMENT_WINDOW_MIN,
  UPI_TIMEOUT_REASON,
  getMyScratchCard,
  scratchMyCard,
  reorder,
} from '../lib/repository';
import { openUpiCheckout } from '../lib/razorpay';
import { ScratchCard } from '../components/ScratchCard';
import type { CustomerAddress, DeliveryAssignment, DeliveryPartner, Order, OrderItem, OrderStatusHistory } from '../lib/types';
import { capitalize, errorMessage, rupees, shortDateTime } from '../lib/utils';
import { useSession } from '../store/session';
import { MASKED_CALL_NUMBER, MASKED_CALL_HINT_EN, MASKED_CALL_HINT_KN, MASKED_CALL_CLOSED_EN, MASKED_CALL_CLOSED_KN, isOrderCallable } from '../lib/maskedCall';

const ACTIVE = ['pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery'];
const POLL_MS = 30_000;
const RIDER_POLL_MS = 120_000; // the server keeps the rider's location at most once per 5 minutes
const PAYMENT_POLL_MS = 20_000;
// Sndmart's WhatsApp Business number: its bot answers with the order details and help options.
const SUPPORT_BOT_WHATSAPP = '917899787976';

const STEPS: [string, string][] = [
  ['pending', 'Order Placed'],
  ['confirmed', 'Order Confirmed'],
  ['preparing', 'Preparing Food / Packing'],
  ['ready', 'Ready for Dispatch'],
  ['out_for_delivery', 'Out for Delivery'],
  ['delivered', 'Delivered'],
];

function StatusStepper({ status, history }: { status: string; history: OrderStatusHistory[] }) {
  const current = status.toLowerCase();
  if (current === 'cancelled' || current === 'rejected') {
    const entry = history.find((h) => ['cancelled', 'rejected'].includes(h.status.toLowerCase()));
    return (
      <div className="alert alert-danger">
        <XCircle size={20} />
        <span>
          <strong className="block">This order was {current}.</strong>
          {entry?.created_at && <span className="small">{shortDateTime(entry.created_at)}</span>}
        </span>
      </div>
    );
  }
  // Done-state comes only from order_status_history rows (never inferred from orders.status).
  const byStatus = new Map(history.map((h) => [h.status.toLowerCase(), h]));
  const latest = history.length ? history[history.length - 1].status.toLowerCase() : current;
  return (
    <ol className="stepper-list">
      {STEPS.map(([key, label], i) => {
        const h = byStatus.get(key);
        const done = !!h;
        const nextDone = i < STEPS.length - 1 && byStatus.has(STEPS[i + 1][0]);
        return (
          <li key={key} className={done ? 'done' : ''}>
            <div className="step-rail">
              <span className="step-dot">{done ? <Check size={14} /> : i + 1}</span>
              {i < STEPS.length - 1 && <span className={`step-line${nextDone ? ' done' : ''}`} />}
            </div>
            <div className="step-text">
              <span className={key === latest ? 'bold' : ''}>{label}</span>
              {h?.created_at && <span className="muted small block">{shortDateTime(h.created_at)}</span>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function EtaBanner({ at, minutes, delivered }: { at?: string | null; minutes?: number | null; delivered: boolean }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  let label = 'Calculating arrival time...';
  if (delivered) label = 'Delivered';
  else if (at && !Number.isNaN(Date.parse(at))) {
    const remaining = Date.parse(at) - now;
    if (remaining <= 0) label = 'Arriving any moment';
    else {
      const mins = Math.max(1, Math.ceil(remaining / 60000));
      const h = Math.floor(mins / 60);
      label = h > 0 ? `Arriving in ~${h}h ${mins % 60}m` : `Arriving in ~${mins} min`;
    }
  } else if (minutes && minutes > 0) label = `Arriving in ~${minutes} min`;
  return (
    <div className="eta-banner">
      <span className="row gap-8">
        <span className="eta-icon">
          <Clock size={18} />
        </span>
        <span>
          <span className="label-caps">Estimated arrival</span>
          <strong className="block">{label}</strong>
        </span>
      </span>
      <span className="live-pill">
        <span className="live-dot" /> LIVE
      </span>
    </div>
  );
}

/** "Payment pending" banner with the time left before the backend cancels the unpaid UPI order. */
function PaymentPendingBanner({
  createdAt,
  busy,
  busyLabel,
  onPay,
  onCheck,
}: {
  createdAt?: string | null;
  busy: 'pay' | 'check' | null;
  busyLabel: string;
  onPay: () => void;
  onCheck: () => void;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const start = createdAt ? Date.parse(createdAt) : NaN;
  const left = Number.isNaN(start) ? 0 : Math.max(0, start + UPI_PAYMENT_WINDOW_MIN * 60_000 - now);
  const mmss = `${String(Math.floor(left / 60_000)).padStart(2, '0')}:${String(Math.floor((left % 60_000) / 1000)).padStart(2, '0')}`;
  return (
    <section className="payment-pending" role="status">
      <div className="row gap-8 align-start">
        <Hourglass size={20} />
        <span>
          <strong>Payment pending</strong> - complete payment within <strong className="countdown">{mmss}</strong> or the order
          will be cancelled automatically.
        </span>
      </div>
      <div className="row gap-8 wrap">
        <button className="btn btn-primary btn-sm" disabled={!!busy} onClick={onPay}>
          {busy === 'pay' ? (
            <>
              <Spinner size={16} light /> {busyLabel}
            </>
          ) : (
            <>
              <CreditCard size={16} /> Pay now
            </>
          )}
        </button>
        <button className="btn btn-outline btn-sm" disabled={!!busy} onClick={onCheck}>
          {busy === 'check' ? <Spinner size={16} /> : <RefreshCw size={16} />} I've paid - check status
        </button>
      </div>
    </section>
  );
}

function Stars({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="row gap-4">
      {[1, 2, 3, 4, 5].map((s) => (
        <button key={s} className="star-btn" aria-label={`${s} stars`} onClick={() => onChange(s)}>
          <Star size={30} className="text-warning" fill={s <= value ? 'currentColor' : 'none'} />
        </button>
      ))}
    </div>
  );
}

export default function OrderDetailPage() {
  const { orderId = '' } = useParams();
  const [order, setOrder] = useState<Order | null>(null);
  const [items, setItems] = useState<OrderItem[]>([]);
  // "Reorder": the same items back in the cart (what is no longer available is skipped and named)
  const navigateTo = useNavigate();
  const reorderCityId = useSession((x) => x.selectedCity?.id ?? null);
  const [reordering, setReordering] = useState(false);
  const doReorder = async () => {
    const cid = order?.city_id ?? reorderCityId;
    if (!cid || reordering) return;
    setReordering(true);
    try {
      const msg = await reorder(items, cid);
      storeFeedback.add();
      toast(msg);
      navigateTo(order?.vendor_id ? '/checkout/hotel' : '/cart');
    } catch (e) { storeFeedback.error(); toast(errorMessage(e) || 'Could not reorder. Please try again.'); } finally { setReordering(false); }
  };
  const [history, setHistory] = useState<OrderStatusHistory[]>([]);
  const [assignment, setAssignment] = useState<DeliveryAssignment | null>(null);
  const [partner, setPartner] = useState<DeliveryPartner | null>(null);
  const [ownOtp, setOwnOtp] = useState<string | null>(null);
  const [address, setAddress] = useState<CustomerAddress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reviewedIds, setReviewedIds] = useState<Set<string>>(new Set());
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [vendorRating, setVendorRating] = useState(5);
  const [vendorComment, setVendorComment] = useState('');
  const [partnerRating, setPartnerRating] = useState(5);
  const [partnerComment, setPartnerComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [paying, setPaying] = useState(false);
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [cancelReason, setCancelReason] = useState<string | null>(null);
  const [payMsg, setPayMsg] = useState('Starting payment...');
  const [scratchCard, setScratchCard] = useState<{ amount: number; is_scratched: boolean } | null>(null);
  const orderRef = useRef<Order | null>(null);

  const partnerRef = useRef<DeliveryPartner | null>(null);
  partnerRef.current = partner;

  // Full load: everything the page shows. Silent polls (every 18s while active) only re-read what
  // changes during delivery: order status, status history and the rider assignment. Items,
  // address and review state do not change while polling, so they are loaded once.
  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const [o, hist, asg, once] = await Promise.all([
          getOrderById(orderId),
          getOrderStatusHistory(orderId),
          getDeliveryAssignment(orderId),
          silent ? null : getOrderItems(orderId),
        ]);
        setOrder(o);
        orderRef.current = o;
        setHistory(hist);
        setAssignment(asg);
        // The shop delivers this order itself: no rider, only an OTP for the shop's delivery person.
        setOwnOtp(
          o.delivery_by === 'vendor' && ['confirmed', 'preparing', 'ready', 'out_for_delivery'].includes(o.status.toLowerCase())
            ? await getOwnDeliveryOtp(orderId)
            : null,
        );
        if (once) setItems(once);
        // Privacy: partner details only once the assignment is genuinely accepted.
        if (isAssignmentAccepted(asg)) {
          const pid = asg?.delivery_partner_id ?? o.delivery_partner_id;
          // The rider-location poll keeps a known partner fresh; only fetch a new/changed one here.
          if (!pid) setPartner(o.delivery_partners ?? null);
          else if (partnerRef.current?.id !== pid) setPartner((await getDeliveryPartner(pid, orderId)) ?? o.delivery_partners ?? null);
        } else setPartner(null);
        if (!silent) {
          const [addr, reviewed] = await Promise.all([
            o.address_id ? getAddressById(o.address_id) : null,
            o.customer_id ? getReviewedOrderIds(o.customer_id, [orderId]) : new Set<string>(),
          ]);
          setAddress(addr);
          setReviewedIds(reviewed);
        }
      } catch (e) {
        if (!silent) setError(errorMessage(e, 'Failed to load order'));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [orderId],
  );

  // Poll while the order is active and the tab is visible; reload at once when the tab comes back.
  useEffect(() => {
    void load();
    const isActiveNow = () => {
      const st = orderRef.current?.status?.toLowerCase();
      return !st || ACTIVE.includes(st);
    };
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible' || !isActiveNow()) return;
      void load(true);
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible' && isActiveNow()) void load(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  // One-time per order: show the scratch-card reward if one was generated at checkout and
  // hasn't been scratched yet.
  useEffect(() => {
    let cancelled = false;
    getMyScratchCard(orderId)
      .then((c) => {
        if (!cancelled && c && !c.is_scratched) setScratchCard({ amount: c.amount, is_scratched: false });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  const awaitingPayment = !!order && isAwaitingUpiPayment(order);

  // Unpaid UPI order: ask Razorpay right away and then every 20 s while the banner shows
  // (stops once paid or cancelled, or when the page closes).
  useEffect(() => {
    if (!awaitingPayment) return;
    let stopped = false;
    const check = async () => {
      await syncRazorpayPayment(orderId);
      if (!stopped) await load(true);
    };
    void check();
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void check();
    }, PAYMENT_POLL_MS);
    return () => {
      stopped = true;
      clearInterval(t);
    };
  }, [awaitingPayment, orderId, load]);

  // Why a cancelled order was cancelled (shown for the UPI timeout).
  const cancelled = order?.status?.toLowerCase() === 'cancelled';
  useEffect(() => {
    if (!cancelled) return setCancelReason(null);
    let stop = false;
    getOrderCancellationReason(orderId).then((r) => !stop && setCancelReason(r));
    return () => {
      stop = true;
    };
  }, [cancelled, orderId]);

  async function checkPayment() {
    setCheckingPayment(true);
    try {
      const st = await syncRazorpayPayment(orderId);
      await load(true);
      if (st === 'paid') toast('Payment received!');
      else if (st === null) toast('Could not check payment right now. Please try again.');
      else toast('Payment not received yet. If you just paid, please wait a few seconds.');
    } finally {
      setCheckingPayment(false);
    }
  }

  const accepted = isAssignmentAccepted(assignment);
  const isActive = !!order && ACTIVE.includes(order.status.toLowerCase());
  const liveTracking = isActive && accepted && !!partner;

  // Rider location polling while tracking.
  useEffect(() => {
    if (!liveTracking || !partner?.id) return;
    const pid = partner.id;
    const t = setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      const p = await getDeliveryPartner(pid, orderId);
      if (p) setPartner(p);
    }, RIDER_POLL_MS);
    return () => clearInterval(t);
  }, [liveTracking, partner?.id]);

  async function payNow() {
    if (!order) return;
    setPaying(true);
    setPayMsg('Initiating UPI payment...');
    try {
      const rp = await createRazorpayOrder(order.id);
      const s = useSession.getState();
      const r = await openUpiCheckout({ order: rp, orderNumber: order.order_number || order.id, phone: s.userPhone, email: s.userEmail });
      if (r.kind !== 'success') {
        // The UPI app may have taken the money even if this screen did not hear back.
        setPayMsg('Checking payment...');
        const st = await syncRazorpayPayment(order.id);
        await load(true);
        if (st === 'paid') toast('Payment received!');
        else toast(r.kind === 'cancelled' ? 'Payment cancelled.' : r.message);
      } else {
        setPayMsg('Verifying payment...');
        const ok = await verifyRazorpayPayment({
          orderId: order.id,
          razorpayOrderId: r.orderId,
          razorpayPaymentId: r.paymentId,
          razorpaySignature: r.signature,
        });
        const st = await syncRazorpayPayment(order.id);
        await load(true);
        if (ok || st === 'paid') {
          toast('Payment successful and verified!');
        } else {
          toast('Payment could not be verified. If money was deducted, it will be refunded shortly - contact support if this persists.');
        }
      }
    } catch (e) {
      toast(errorMessage(e, 'Could not start payment. Please try again.'));
    } finally {
      setPaying(false);
    }
  }

  async function submitReview() {
    if (!order) return;
    setSubmitting(true);
    try {
      if (order.vendor_id) {
        await submitVendorReview({
          vendor_id: order.vendor_id,
          customer_id: order.customer_id,
          order_id: order.id,
          rating: vendorRating,
          comment: vendorComment.trim() || null,
        });
      }
      if (order.delivery_partner_id) {
        await submitDeliveryPartnerReview({
          delivery_partner_id: order.delivery_partner_id,
          customer_id: order.customer_id,
          order_id: order.id,
          rating: partnerRating,
          comment: partnerComment.trim() || null,
        });
      }
      setShowReview(false);
      setReviewSubmitted(true);
      toast('Thank you for your rating!');
    } catch (e) {
      toast(errorMessage(e, 'Failed to submit review'));
    } finally {
      setSubmitting(false);
    }
  }

  const paymentLabel = (o: Order) => {
    switch (o.payment_method.toLowerCase()) {
      case 'cash':
        return o.payment_status.toLowerCase() === 'cod' ? 'Cash on Delivery (COD)' : 'Cash';
      case 'upi':
        return 'UPI';
      case 'card':
        return 'Card';
      case 'online':
        return 'Online';
      default:
        return o.payment_method.toUpperCase();
    }
  };

  const hasReviewed = reviewSubmitted || reviewedIds.has(orderId);
  const riderPos: [number, number] | null =
    partner?.latitude != null && partner.longitude != null ? [Number(partner.latitude), Number(partner.longitude)] : null;
  const destPos: [number, number] | null =
    address?.lat != null && address.lng != null && Number(address.lat) !== 0 ? [Number(address.lat), Number(address.lng)] : null;

  return (
    <div className="page">
      <PageHeader
        title={order?.order_number || 'Order Details'}
        actions={
          <button className="icon-btn" aria-label="Refresh" onClick={() => void load()}>
            <RefreshCw size={20} />
          </button>
        }
      />
      {loading ? (
        <CenterSpinner />
      ) : error ? (
        <div className="content-pad">
          <ErrorCard message={error} onRetry={() => void load()} />
        </div>
      ) : !order ? (
        <p className="center-pad muted">Order details not found</p>
      ) : (
        <div className="content-pad narrow stack">
          {awaitingPayment && (
            <PaymentPendingBanner
              createdAt={order.created_at ?? order.placed_at}
              busy={paying ? 'pay' : checkingPayment ? 'check' : null}
              busyLabel={payMsg}
              onPay={() => void payNow()}
              onCheck={() => void checkPayment()}
            />
          )}
          {cancelled && cancelReason?.trim().toLowerCase() === UPI_TIMEOUT_REASON.toLowerCase() && (
            <div className="alert alert-danger" role="alert">
              <XCircle size={20} />
              <span>
                Order cancelled because the payment was not completed. If money was deducted, it will be refunded by your
                bank/UPI app automatically.
              </span>
            </div>
          )}
          {isActive && order.delivery_by === 'vendor' && ownOtp && (
            <div className="otp-card">
              <span className="row gap-6 label-caps text-primary">
                <ShieldCheck size={18} /> Delivery OTP
              </span>
              <div className="otp-code">{ownOtp}</div>
              <span className="muted small">Give this code to the shop's delivery person when you get your order. Do not share it before.</span>
            </div>
          )}
          {liveTracking && order.delivery_by !== 'vendor' && order.status.toLowerCase() === 'out_for_delivery' && assignment?.delivery_otp && (
            <div className="otp-card">
              <span className="row gap-6 label-caps text-primary">
                <ShieldCheck size={18} /> Delivery verification OTP
              </span>
              <div className="otp-code">{assignment.delivery_otp}</div>
              <span className="muted small">Share this code with your delivery partner to confirm delivery.</span>
            </div>
          )}

          {isActive && order.delivery_by === 'vendor' && (
            <div className="card pad row gap-12">
              <Bike size={24} className="text-primary" />
              <span>
                <strong className="block">The shop will deliver your order</strong>
                <span className="muted small">The shop's own delivery person will bring it to you. Keep the delivery OTP ready.</span>
              </span>
            </div>
          )}
          {isActive &&
            order.delivery_by !== 'vendor' &&
            (accepted ? (
              partner ? (
                <section className="card pad stack">
                  <EtaBanner
                    at={assignment?.estimated_delivery_at}
                    minutes={assignment?.estimated_delivery_minutes}
                    delivered={order.status.toLowerCase() === 'delivered'}
                  />
                  <div className="partner-card">
                    <span className="row gap-12">
                      <span className="icon-circle lg">
                        <Bike size={26} />
                      </span>
                      <span>
                        <strong className="block">{partner.name || 'Delivery Partner'}</strong>
                        <span className="muted small">
                          {[partner.vehicle_type && capitalize(partner.vehicle_type), partner.vehicle_number].filter(Boolean).join(' • ') ||
                            'Delivery Partner'}
                        </span>
                      </span>
                    </span>
                    {isOrderCallable(order.status) && (
                      <a className="btn btn-primary btn-sm" href={`tel:${MASKED_CALL_NUMBER}`}>
                        <Phone size={16} /> Call
                      </a>
                    )}
                  </div>
                  <p className="muted small" style={{ margin: '4px 0 0' }} data-testid="masked-call-hint">
                    {isOrderCallable(order.status)
                      ? `${MASKED_CALL_HINT_KN} ${MASKED_CALL_HINT_EN}`
                      : `${MASKED_CALL_CLOSED_KN} ${MASKED_CALL_CLOSED_EN}`}
                  </p>
                  {riderPos ? (
                    <div className="stack-sm">
                      <div className="row between">
                        <strong className="row gap-6">
                          <span className="live-dot" /> Live Delivery Tracking
                        </strong>
                        <span className="live-pill">Live GPS</span>
                      </div>
                      <TrackingMap
                        rider={riderPos}
                        destination={destPos}
                        riderLabel={`Delivery Partner: ${partner.name}`}
                        destinationLabel={`Delivery Address (${address?.label ?? 'Home'})`}
                      />
                      <div className="row between">
                        <span className="small">
                          <strong className="block">Rider: {partner.name}</strong>
                          {address?.address_line && <span className="muted ellipsis block">To: {address.address_line}</span>}
                        </span>
                        <a
                          className="btn btn-outline btn-sm"
                          href={`https://maps.google.com/?q=${riderPos[0]},${riderPos[1]}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <MapIcon size={14} /> Open in Maps
                        </a>
                      </div>
                    </div>
                  ) : (
                    <div className="waiting-card">
                      <LocateFixed size={20} />
                      <span>
                        <strong className="block">Waiting for delivery partner to start sharing location...</strong>
                        <span className="muted small">Live GPS updates will appear automatically</span>
                      </span>
                    </div>
                  )}
                </section>
              ) : (
                <div className="card pad row gap-12">
                  <Spinner size={24} /> <span className="muted">Connecting with accepted delivery partner...</span>
                </div>
              )
            ) : (
              <div className="card pad row gap-12">
                <span className="finding">
                  <Spinner size={44} />
                  <Bike size={20} className="finding-icon" />
                </span>
                <span>
                  <strong className="block">Finding a delivery partner for your order...</strong>
                  <span className="muted small">
                    We are assigning the nearest available delivery partner. Driver details, live map, and arrival ETA
                    will appear once accepted.
                  </span>
                </span>
              </div>
            ))}

          <section className="card pad">
            <h3>Order Progress</h3>
            <StatusStepper status={order.status} history={history} />
          </section>

          <section className="card pad">
            <h3>Items Ordered ({items.filter((i) => i.item_status !== 'rejected').length})</h3>
            {items.length === 0 ? (
              <p className="muted small">No items recorded for this order.</p>
            ) : (
              items.map((it) => (
                <div key={it.id ?? it.product_id} className="row between item-line" style={it.item_status === 'rejected' ? { opacity: 0.6, textDecoration: 'line-through' } : undefined}>
                  <span>
                    <strong className="block">{it.product_name}</strong>
                    {it.item_status === 'rejected' && <span className="small block" style={{ color: '#b91c1c', fontWeight: 700, textDecoration: 'none', display: 'block' }}>Not available at the store. Removed from your bill.</span>}
                    {(it.custom_note || it.custom_photo_path) && (
                      <span className="muted small block">{it.custom_note ? `✏️ ${it.custom_note}` : ''}{it.custom_note && it.custom_photo_path ? ' · ' : ''}{it.custom_photo_path ? '📷 Photo sent to the shop' : ''}</span>
                    )}
                    <span className="muted small">
                      {it.quantity} x {rupees(it.unit_price)}
                      {it.variant_label ? ` (${it.variant_label})` : ''}
                    </span>
                  </span>
                  <strong>{rupees(it.total_price)}</strong>
                </div>
              ))
            )}
          </section>

          <section className="card pad">
            <h3>Payment Summary</h3>
            <BillRow label="Payment Method" value={paymentLabel(order)} />
            <BillRow label="Payment Status" value={capitalize(order.payment_status)} />
            <hr />
            <BillRow label="Subtotal" value={rupees(order.subtotal, 2)} />
            {order.discount_amount > 0 && <BillRow label="Discount" value={`-${rupees(order.discount_amount, 2)}`} accent />}
            <BillRow label="Delivery Fee" value={rupees(order.delivery_fee, 2)} />
            <FeesBreakdownRow handlingFee={Number(order.handling_fee ?? 0)} platformFee={Number(order.platform_fee ?? 0)} />
            {Number(order.wallet_used_amount ?? 0) > 0 && (
              <BillRow label="Wallet used" value={`−${rupees(order.wallet_used_amount, 2)}`} accent />
            )}
            <hr />
            {order.advance_state === 'awaiting' ? (
              <>
                <BillRow label="Order total" value={rupees(order.advance_total ?? order.total_amount, 2)} />
                <BillRow label="Advance to pay now" value={rupees(order.total_amount, 2)} bold accent />
              </>
            ) : order.advance_state === 'paid' || order.advance_state === 'forfeited' ? (
              <>
                <BillRow label="Order total" value={rupees(order.total_amount, 2)} bold />
                <BillRow label="Advance paid online" value={rupees(order.advance_amount ?? 0, 2)} />
                <BillRow label="Pay in cash on delivery" value={rupees(order.cod_amount ?? 0, 2)} bold accent />
              </>
            ) : (
              <BillRow label="Total Paid / Due" value={rupees(order.total_amount, 2)} bold accent />
            )}
            <CashbackNote order={order} />
            {!awaitingPayment &&
              order.payment_method.toLowerCase() === 'upi' &&
              order.payment_status.toLowerCase() !== 'paid' &&
              !['cancelled', 'rejected'].includes(order.status.toLowerCase()) && (
                <button className="btn btn-primary w-full mt-12" disabled={paying} onClick={() => void payNow()}>
                  {paying ? (
                    <>
                      <Spinner size={18} light /> {payMsg}
                    </>
                  ) : (
                    <>
                      <CreditCard size={18} /> Pay Now via UPI ({rupees(order.total_amount)})
                    </>
                  )}
                </button>
              )}
          </section>

          <section className="card pad">
            <h3>Need Help with this Order?</h3>
            <p className="muted small" style={{ margin: '4px 0 10px' }}>Chat with the Sndmart assistant on WhatsApp. It will show this order and help you.</p>
            <a
              className="btn btn-outline btn-sm"
              target="_blank"
              rel="noreferrer"
              href={`https://wa.me/${SUPPORT_BOT_WHATSAPP}?text=${encodeURIComponent(`Hi, I need help with my order ${order.order_number}`)}`}
            >
              <MessageCircle size={15} /> Chat on WhatsApp
            </a>
          </section>

          {order.status.toLowerCase() === 'delivered' && (items.length > 0 || !hasReviewed) && (
            <div className="sticky-bottom">
              {items.length > 0 && (order.city_id ?? reorderCityId) && (
                <button className="btn btn-primary btn-lg grow" disabled={reordering} data-testid="reorder-button" onClick={() => void doReorder()}>
                  <RefreshCw size={18} /> {reordering ? 'Adding...' : 'Reorder'}
                </button>
              )}
              {!hasReviewed && (
                <button className="btn btn-outline btn-lg grow" onClick={() => setShowReview(true)}>
                  <Star size={18} className="text-warning" /> Rate Order
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <Modal
        open={showReview}
        onClose={() => setShowReview(false)}
        title="Rate Your Experience"
        footer={
          <>
            <button className="btn btn-text" onClick={() => setShowReview(false)}>
              Cancel
            </button>
            <button className="btn btn-primary" disabled={submitting} onClick={() => void submitReview()}>
              {submitting ? <Spinner size={18} light /> : 'Submit Review'}
            </button>
          </>
        }
      >
        <div className="stack">
          <strong>Hotel / Shop Rating</strong>
          <Stars value={vendorRating} onChange={setVendorRating} />
          <label className="field">
            <span>Food / Item Feedback</span>
            <input value={vendorComment} onChange={(e) => setVendorComment(e.target.value)} />
          </label>
          <strong>Delivery Partner Rating</strong>
          <Stars value={partnerRating} onChange={setPartnerRating} />
          <label className="field">
            <span>Delivery Feedback</span>
            <input value={partnerComment} onChange={(e) => setPartnerComment(e.target.value)} />
          </label>
        </div>
      </Modal>

      {scratchCard && (
        <ScratchCard
          amount={scratchCard.amount}
          onReveal={() => {
            void scratchMyCard(orderId).catch(() => undefined);
          }}
          onClose={() => setScratchCard(null)}
        />
      )}
    </div>
  );
}
