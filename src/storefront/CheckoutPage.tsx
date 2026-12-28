import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AddressPickerModal } from '../components/AddressPickerModal';
import { BillRow, Spinner, toast } from '../components/ui';
import { getAddresses, getCity, getCodAdvanceQuote } from '../lib/repository';
import type { CustomerAddress } from '../lib/types';
import { errorMessage, rupees } from '../lib/utils';
import { useSession } from '../store/session';
import { getWebsiteQuote, placeWebsiteOrder, type Fulfilment, type Quote } from './api';
import { cartSubtotal, linePrice, useSfCart } from './cart';
import { payWebsiteOrder } from './pay';
import SfLogin from './SfLogin';
import { offerText } from './MenuPage';
import { canDeliver, canPickup, deliveredByText, sellerWord, SfHeader, SfPage, useStorefront } from './StorefrontApp';
import { trackStep } from './track';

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
  const [fulfilment, setFulfilment] = useState<Fulfilment>(canDeliver(sf) ? 'delivery' : 'pickup');
  const pickup = fulfilment === 'pickup';
  const coupon = useSfCart((s) => s.coupon);
  const setCoupon = useSfCart((s) => s.setCoupon);
  const [typed, setTyped] = useState(coupon);
  const [notes, setNotes] = useState('');
  const [placing, setPlacing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const items = useMemo(
    () => lines.map((l) => ({ product_id: l.productId, variant_id: l.variantId, quantity: l.quantity, custom_note: l.note?.trim() || null })),
    [lines],
  );

  useEffect(() => {
    if (!sf.preview && items.length > 0) trackStep(sf.id, 'checkout');
  }, [sf.id, sf.preview, items.length]);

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
    getWebsiteQuote(sf.id, pickup ? null : addressId, items, fulfilment, coupon)
      .then((q) => alive && setQuote(q))
      .catch((e: Error) => alive && (setQuote(null), setQuoteError(e.message)));
    return () => {
      alive = false;
    };
  }, [isLoggedIn, sf.id, addressId, items, fulfilment, pickup, coupon]);

  // Cash on Delivery can need an advance paid online (same city rule as the Sndmart app): show it before the order is placed.
  const [codAdvance, setCodAdvance] = useState({ advance: 0, rest: 0 });
  useEffect(() => {
    const total = quote?.total ?? 0;
    if (payment !== 'cash' || total <= 1 || !sf.vendor.city_id) {
      setCodAdvance({ advance: 0, rest: 0 });
      return;
    }
    let alive = true;
    getCodAdvanceQuote(sf.vendor.city_id, total).then((a) => alive && setCodAdvance(a));
    return () => {
      alive = false;
    };
  }, [payment, quote?.total, sf.vendor.city_id]);

  async function place() {
    if (!pickup && !addressId) return setError('Please add a delivery address.');
    setError(null);
    setPlacing('Placing your order…');
    try {
      const order = await placeWebsiteOrder({ storefrontId: sf.id, addressId: pickup ? null : addressId, paymentMethod: payment, items, notes, fulfilment, coupon: quote?.coupon && !quote.coupon.problem ? coupon : null });
      clearCart();
      // UPI orders, and cash orders that need an advance paid online, are paid now.
      if (order.payment_method === 'upi' && order.payment_status !== 'paid') {
        try {
          const paid = await payWebsiteOrder({ orderId: order.id, orderNumber: order.order_number, phone: userPhone, email: userEmail, onStep: setPlacing });
          if (paid !== true) toast(paid);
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
            {sf.kind === 'shop' ? 'See the products' : 'See the menu'}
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
                {l.note?.trim() ? <span className="sf-muted sf-small"> “{l.note.trim()}”</span> : null}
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
              <span>{rupees(linePrice(l) * l.quantity)}</span>
            </div>
          ))}
          <textarea className="sf-input" rows={2} placeholder={sf.kind === 'shop' ? 'Note for the shop (optional)' : 'Note for the hotel (optional)'} value={notes} maxLength={200} onChange={(e) => setNotes(e.target.value)} />
        </div>

        {!isLoggedIn ? (
          <SfLogin onDone={() => undefined} />
        ) : (
          <>
            {canPickup(sf) && canDeliver(sf) && (
              <div className="sf-seg" role="group" aria-label="Delivery or pickup">
                <button className={pickup ? '' : 'on'} aria-pressed={!pickup} onClick={() => setFulfilment('delivery')}>
                  Home delivery
                </button>
                <button className={pickup ? 'on' : ''} aria-pressed={pickup} onClick={() => setFulfilment('pickup')}>
                  Pickup
                </button>
              </div>
            )}
            {pickup ? (
              <div className="sf-card">
                <h3>Collect from</h3>
                <p className="sf-tight">
                  <b>{sf.vendor.name}</b>
                  {sf.vendor.address ? `, ${sf.vendor.address}` : ''}
                </p>
                {sf.fulfilment?.pickup_note && <p className="sf-tight">{sf.fulfilment.pickup_note}</p>}
                {sf.vendor.latitude != null && sf.vendor.longitude != null && (
                  <a className="sf-link-btn" href={`https://www.google.com/maps?q=${sf.vendor.latitude},${sf.vendor.longitude}`} target="_blank" rel="noopener noreferrer">
                    Open in maps
                  </a>
                )}
                <p className="sf-muted sf-small">We tell you when it is ready. The {sellerWord(sf)} gets your name and phone number for this order.</p>
              </div>
            ) : (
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
            )}

            <div className="sf-card">
              <h3>Payment</h3>
              {sf.rules.upi && (
                <label className="sf-radio">
                  <input type="radio" name="pay" checked={payment === 'upi'} onChange={() => setPayment('upi')} /> <span>UPI (pay now)</span>
                </label>
              )}
              {sf.rules.cash && (
                <label className="sf-radio">
                  <input type="radio" name="pay" checked={payment === 'cash'} onChange={() => setPayment('cash')} /> <span>{pickup ? `Cash at the ${sellerWord(sf)}` : 'Cash on delivery'}</span>
                </label>
              )}
              {payment === 'cash' && codAdvance.advance > 0 && (
                <p className="sf-muted sf-small">
                  This order needs {rupees(codAdvance.advance, 2)} paid now by UPI; the rest, {rupees(codAdvance.rest, 2)}, is paid in cash {pickup ? 'when you collect it' : 'on delivery'}.
                </p>
              )}
            </div>

            <div className="sf-card">
              <h3>Coupon</h3>
              {quote?.coupon && !quote.coupon.problem && coupon ? (
                <div className="sf-line sf-coupon-on">
                  <span>
                    <b>{quote.coupon.code}</b> applied, you save {rupees(quote.coupon.discount, 2)}
                  </span>
                  <button className="sf-link-btn" onClick={() => (setCoupon(''), setTyped(''))}>
                    Remove
                  </button>
                </div>
              ) : (
                <>
                  <form
                    className="sf-coupon"
                    onSubmit={(e) => {
                      e.preventDefault();
                      setCoupon(typed);
                    }}
                  >
                    <input className="sf-input" placeholder="Coupon code" value={typed} maxLength={15} autoCapitalize="characters" onChange={(e) => setTyped(e.target.value.toUpperCase())} aria-label="Coupon code" />
                    <button className="sf-add" type="submit" disabled={!typed.trim()}>
                      Apply
                    </button>
                  </form>
                  {quote?.coupon?.problem && coupon && <p className="sf-error sf-small">{quote.coupon.problem}</p>}
                  {(sf.offers ?? []).map((o) => (
                    <button key={o.code} className="sf-link-btn sf-offer-line" onClick={() => (setTyped(o.code), setCoupon(o.code))}>
                      {o.code}: {offerText(o)}
                    </button>
                  ))}
                </>
              )}
            </div>

            <div className="sf-card">
              <BillRow label="Items" value={rupees(subtotal, 2)} />
              {!!quote?.discount && <BillRow label={`Coupon ${quote.coupon?.code ?? ''}`} value={`− ${rupees(quote.discount, 2)}`} accent />}
              <BillRow label={pickup ? 'Pickup' : 'Delivery'} value={quote ? (quote.delivery_fee > 0 ? rupees(quote.delivery_fee, 2) : 'Free') : '…'} />
              <BillRow label="To pay" value={quote ? rupees(quote.total, 2) : '…'} bold />
              {quote && quote.lines.some((ql) => (() => { const l = lines.find((x) => x.productId === ql.product_id && (x.variantId ?? null) === (ql.variant_id ?? null)); return !l || linePrice(l) !== ql.unit_price; })()) && (
                <p className="sf-muted sf-small">Some rates changed since you added them; the total above has today's rates.</p>
              )}
              {quoteError && <p className="sf-error">{quoteError}</p>}
              {quote && !quote.accepting_orders && <p className="sf-error">{quote.closed_reason}</p>}
              {quote?.problem && <p className="sf-error">{quote.problem}</p>}
              {error && <p className="sf-error">{error}</p>}
              {sf.preview && <p className="sf-error">This is a preview. Ordering is off here.</p>}
              <button className="sf-btn" disabled={sf.preview || !!placing || !quote || !quote.accepting_orders || !!quote.problem || (!pickup && !addressId)} onClick={place}>
                {placing ??
                  (!quote
                    ? 'Place order'
                    : payment === 'cash' && codAdvance.advance > 0
                      ? `Pay ${rupees(codAdvance.advance, 2)} advance & place order`
                      : `Place order • ${rupees(quote.total, 2)}`)}
              </button>
              <p className="sf-muted sf-small">{pickup ? `You collect this order at ${sf.vendor.name}.` : deliveredByText(sf)}</p>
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
