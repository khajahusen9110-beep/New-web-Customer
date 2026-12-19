import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AddressPickerModal } from '../components/AddressPickerModal';
import { BillRow, Spinner, toast } from '../components/ui';
import { createRazorpayOrder, getAddresses, getCity, syncRazorpayPayment, verifyRazorpayPayment } from '../lib/repository';
import { openUpiCheckout } from '../lib/razorpay';
import type { CustomerAddress } from '../lib/types';
import { errorMessage, rupees } from '../lib/utils';
import { useSession } from '../store/session';
import { getWebsiteQuote, placeWebsiteOrder, type Quote } from './api';
import { cartSubtotal, useSfCart } from './cart';
import SfLogin from './SfLogin';
import { SfHeader, SfPage, useStorefront } from './StorefrontApp';

export default function CheckoutPage() {
  const sf = useStorefront();
  const navigate = useNavigate();
  const { isLoggedIn, userId, userPhone, userEmail } = useSession();
  const lines = useSfCart((s) => s.lines);
  const setQuantity = useSfCart((s) => s.setQuantity);
  const clearCart = useSfCart((s) => s.clear);
  const [addresses, setAddresses] = useState<CustomerAddress[] | null>(null);
  const [addressId, setAddressId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [payment, setPayment] = useState<'upi' | 'cash'>(sf.rules.upi ? 'upi' : 'cash');
  const [notes, setNotes] = useState('');
  const [placing, setPlacing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const items = useMemo(() => lines.map((l) => ({ product_id: l.productId, variant_id: l.variantId, quantity: l.quantity })), [lines]);

  // The address map starts in the hotel's city, and new addresses belong to it.
  useEffect(() => {
    if (!sf.vendor.city_id) return;
    getCity(sf.vendor.city_id).then((c) => c && useSession.getState().setSelectedCity(c)).catch(() => undefined);
  }, [sf.vendor.city_id]);

  useEffect(() => {
    if (!isLoggedIn || !userId) return;
    getAddresses(userId, true)
      .then((list) => {
        setAddresses(list);
        setAddressId((cur) => cur ?? (list.find((a) => a.is_default) ?? list[0])?.id ?? null);
      })
      .catch((e: Error) => setError(e.message));
  }, [isLoggedIn, userId]);

  useEffect(() => {
    if (!isLoggedIn || items.length === 0) return;
    let alive = true;
    setQuoteError(null);
    getWebsiteQuote(sf.id, addressId, items)
      .then((q) => alive && setQuote(q))
      .catch((e: Error) => alive && (setQuote(null), setQuoteError(e.message)));
    return () => {
      alive = false;
    };
  }, [isLoggedIn, sf.id, addressId, items]);

  async function payUpi(orderId: string, orderNumber: string) {
    setPlacing('Opening UPI payment…');
    const rp = await createRazorpayOrder(orderId);
    const result = await openUpiCheckout({ order: rp, orderNumber, phone: userPhone, email: userEmail });
    if (result.kind === 'success') {
      setPlacing('Checking payment…');
      await verifyRazorpayPayment({ orderId, razorpayOrderId: result.orderId, razorpayPaymentId: result.paymentId, razorpaySignature: result.signature });
    }
    // Ask Razorpay as well: the payment may have gone through even if the window was closed.
    const status = await syncRazorpayPayment(orderId);
    if (result.kind !== 'success' && status !== 'paid') toast(result.kind === 'error' ? result.message : 'Payment not finished. You can pay from the order page.');
  }

  async function place() {
    if (!addressId) return setError('Please add a delivery address.');
    setError(null);
    setPlacing('Placing your order…');
    try {
      const order = await placeWebsiteOrder({ storefrontId: sf.id, addressId, paymentMethod: payment, items, notes });
      clearCart();
      // UPI orders, and cash orders that need an advance paid online, are paid now.
      if (order.payment_method === 'upi' && order.payment_status !== 'paid') {
        try {
          await payUpi(order.id, order.order_number);
        } catch (e) {
          toast(errorMessage(e, 'Could not start the payment. You can pay from the order page.'));
        }
      }
      navigate(`/order/${order.id}`, { replace: true });
    } catch (e) {
      setError(errorMessage(e, 'Could not place the order.'));
    } finally {
      setPlacing(null);
    }
  }

  if (lines.length === 0)
    return (
      <>
        <SfHeader title="Checkout" back="/" />
        <SfPage>
          <p className="sf-muted">Your cart is empty.</p>
          <Link to="/" className="sf-btn">
            See the menu
          </Link>
        </SfPage>
      </>
    );

  const subtotal = quote?.subtotal ?? cartSubtotal(lines);
  return (
    <>
      <SfHeader title="Checkout" back="/" />
      <SfPage>
        <div className="sf-card">
          <h3>Your order</h3>
          {lines.map((l) => (
            <div key={l.key} className="sf-line">
              <span>
                {l.name}
                {l.label ? ` (${l.label})` : ''}
              </span>
              <div className="sf-stepper small">
                <button onClick={() => setQuantity(l.key, l.quantity - 1)} aria-label="Less">
                  −
                </button>
                <span>{l.quantity}</span>
                <button onClick={() => setQuantity(l.key, l.quantity + 1)} aria-label="More">
                  +
                </button>
              </div>
              <span>{rupees(l.price * l.quantity)}</span>
            </div>
          ))}
          <textarea className="sf-input" rows={2} placeholder="Note for the hotel (optional)" value={notes} maxLength={200} onChange={(e) => setNotes(e.target.value)} />
        </div>

        {!isLoggedIn ? (
          <SfLogin onDone={() => undefined} />
        ) : (
          <>
            <div className="sf-card">
              <h3>Deliver to</h3>
              {addresses === null ? (
                <Spinner size={20} />
              ) : (
                addresses.map((a) => (
                  <label key={a.id ?? ''} className="sf-radio">
                    <input type="radio" name="address" checked={addressId === a.id} onChange={() => setAddressId(a.id ?? null)} />
                    <span>
                      <b>{a.label}</b> {a.address_line}
                    </span>
                  </label>
                ))
              )}
              <button className="sf-link-btn" onClick={() => setPickerOpen(true)}>
                + Add a new address
              </button>
            </div>

            <div className="sf-card">
              <h3>Payment</h3>
              {sf.rules.upi && (
                <label className="sf-radio">
                  <input type="radio" name="pay" checked={payment === 'upi'} onChange={() => setPayment('upi')} /> <span>UPI (pay now)</span>
                </label>
              )}
              {sf.rules.cash && (
                <label className="sf-radio">
                  <input type="radio" name="pay" checked={payment === 'cash'} onChange={() => setPayment('cash')} /> <span>Cash on delivery</span>
                </label>
              )}
            </div>

            <div className="sf-card">
              <BillRow label="Items" value={rupees(subtotal, 2)} />
              <BillRow label="Delivery" value={quote ? (quote.delivery_fee > 0 ? rupees(quote.delivery_fee, 2) : 'Free') : '…'} />
              <BillRow label="To pay" value={quote ? rupees(quote.total, 2) : '…'} bold />
              {quote && quote.lines.some((ql) => lines.find((l) => l.productId === ql.product_id && (l.variantId ?? null) === (ql.variant_id ?? null))?.price !== ql.unit_price) && (
                <p className="sf-muted sf-small">Some rates changed since you added them; the total above has today's rates.</p>
              )}
              {quoteError && <p className="sf-error">{quoteError}</p>}
              {quote && !quote.accepting_orders && <p className="sf-error">{quote.closed_reason}</p>}
              {quote?.problem && <p className="sf-error">{quote.problem}</p>}
              {error && <p className="sf-error">{error}</p>}
              <button className="sf-btn" disabled={!!placing || !quote || !quote.accepting_orders || !!quote.problem || !addressId} onClick={place}>
                {placing ?? (quote ? `Place order • ${rupees(quote.total, 2)}` : 'Place order')}
              </button>
              <p className="sf-muted sf-small">Delivered by Sndmart riders.</p>
            </div>
          </>
        )}
      </SfPage>
      <AddressPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSaved={(a) => {
          setPickerOpen(false);
          setAddresses((cur) => [a, ...(cur ?? []).filter((x) => x.id !== a.id)]);
          setAddressId(a.id ?? null);
        }}
      />
    </>
  );
}
