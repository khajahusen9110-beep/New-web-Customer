import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AddressPickerModal } from '../components/AddressPickerModal';
import { BillRow, Spinner, toast } from '../components/ui';
import { getAddresses, getCity, getCodAdvanceQuote } from '../lib/repository';
import type { CustomerAddress } from '../lib/types';
import { errorMessage } from '../lib/utils';
import { rupees } from './format';
import { useSession } from '../store/session';
import { uploadCustomPhoto } from '../lib/stores';
import { getWebsiteQuote, placeWebsiteOrder, type Fulfilment, type Quote } from './api';
import { cartSubtotal, linePrice, useSfCart, type SfCartLine } from './cart';
import { bookingDays } from './categories';
import { payWebsiteOrder } from './pay';
import SfLogin from './SfLogin';
import { offerText } from './MenuPage';
import { canDeliver, canPickup, deliveredByText, sellerWord, SfHeader, SfPage, useStorefront } from './StorefrontApp';
import { trackStep } from './track';
import { useExtras } from './marketing';
import { useMyTable, useTable } from './table';
import { gateLine } from './tableInfo';
import TableCode from './TableCode';

/** Message and photo of an item that is made for the customer (a cake, a mug, a card). */
function Personal({ line, userId }: { line: SfCartLine; userId: string | null }) {
  const setNote = useSfCart((s) => s.setNote);
  const setPhoto = useSfCart((s) => s.setPhoto);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seen, setSeen] = useState<string | null>(null);
  const pick = async (file: File | undefined) => {
    if (!file || !userId) return;
    setBusy(true);
    setError(null);
    try {
      setPhoto(line.key, await uploadCustomPhoto(userId, file));
      setSeen(URL.createObjectURL(file));
    } catch (e) {
      setError(errorMessage(e, 'This photo could not be added. Please try another one.'));
    } finally {
      setBusy(false);
    }
  };
  if (!line.noteLabel && !line.photo) return null;
  const must = line.required ? '' : ' (optional)';
  return (
    <div className="sf-personal">
      {line.noteLabel && <input className="sf-input sf-note" maxLength={300} placeholder={`${line.noteLabel}${must}`} aria-label={`${line.noteLabel} for ${line.name}`} value={line.note ?? ''} onChange={(e) => setNote(line.key, e.target.value)} />}
      {line.photo &&
        (userId ? (
          <div className="sf-photo-pick">
            {seen && line.photoPath && <img src={seen} alt="Your photo" />}
            <label className="sf-link-btn">
              {busy ? 'Adding your photo…' : line.photoPath ? 'Change photo' : `Add your photo${must}`}
              <input type="file" accept="image/*" hidden disabled={busy} onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ''))} />
            </label>
            {line.photoPath && !busy && <span className="sf-off">Photo added ✓</span>}
          </div>
        ) : (
          <p className="sf-muted sf-small sf-tight">Sign in below, then add your photo here.</p>
        ))}
      {error && <p className="sf-error sf-small">{error}</p>}
    </div>
  );
}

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
  const quoteWait = useRef(0);
  const [payment, setPayment] = useState<'upi' | 'cash'>(sf.rules.upi ? 'upi' : 'cash');
  const [fulfilment, setFulfilment] = useState<Fulfilment>(canDeliver(sf) ? 'delivery' : 'pickup');
  // at a table: no address, no delivery, no booking
  const table = useMyTable();
  const tableCode = useTable((s) => (s.table?.on ? s.code : null));
  const pickup = fulfilment === 'pickup' || !!table;
  const upiOk = table ? table.upi : sf.rules.upi;
  const cashOk = table ? table.counter : sf.rules.cash;
  const counterFirst = table?.counter;
  // paid later: at the counter or to the waiter (an older server knows only the counter)
  const desk = table ? table.desk ?? table.counter : false;
  const [payAt, setPayAt] = useState<'counter' | 'waiter'>('counter');
  const payTo = desk && (payAt === 'counter' || !table?.waiter) ? 'counter' : 'waiter';
  const checkin = useTable((s) => s.checkin);
  // where is this phone? Asked when the page opens, and again when the order is placed
  const [looking, setLooking] = useState(false);
  const looked = useRef(false);
  const mustLook = isLoggedIn && !!table && table.gate !== undefined && payment === 'cash';
  const look = async () => {
    setLooking(true);
    await checkin(sf.id, { pay: payTo }).catch(() => undefined);
    setLooking(false);
  };
  useEffect(() => {
    if (!mustLook || looked.current) return;
    looked.current = true;
    look();
  });
  const payLine = table && payment === 'cash' ? gateLine(table) : null;
  const refused = payment === 'cash' && table?.gate === 'refuse';
  // most people at a table pay when they leave
  useEffect(() => {
    if (counterFirst !== undefined) setPayment(counterFirst ? 'cash' : 'upi');
  }, [counterFirst]);
  const coupon = useSfCart((s) => s.coupon);
  const setCoupon = useSfCart((s) => s.setCoupon);
  const [typed, setTyped] = useState(coupon);
  // points and a friend's code: only when the shop runs them
  const ex = useExtras((s) => s.extras);
  const [usePoints, setUsePoints] = useState(false);
  const [refTyped, setRefTyped] = useState('');
  const [referral, setReferral] = useState('');
  const [notes, setNotes] = useState('');
  const [placing, setPlacing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const items = useMemo(
    () =>
      lines.map((l) => ({
        product_id: l.productId,
        variant_id: l.variantId,
        quantity: l.quantity,
        custom_note: l.note?.trim() || null,
        // a photo belongs to the account that uploaded it
        ...(l.photoPath && userId && l.photoPath.startsWith(`${userId}/`) ? { custom_photo_path: l.photoPath } : {}),
      })),
    [lines, userId],
  );
  // a day and time: needed for made-to-order items, a choice for cakes, flowers and printing
  const lead = quote?.lead_hours ?? 0;
  const [later, setLater] = useState(false);
  const [dayKey, setDayKey] = useState('');
  const [slot, setSlot] = useState('');
  const booking = !table && (lead > 0 || (later && !!sf.fulfilment?.schedule));
  const days = useMemo(() => bookingDays(sf.rules.open_time ?? sf.vendor.opening_time, sf.rules.close_time ?? sf.vendor.closing_time, lead), [sf, lead]);
  const day = days.find((d) => d.key === dayKey) ?? days[0];
  const time = booking && day?.slots.some((x) => x.iso === slot) ? slot : null;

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
    // a short wait, so that writing a message does not ask for the total at every letter
    const wait = setTimeout(
      () =>
        getWebsiteQuote(sf.id, pickup ? null : addressId, items, fulfilment, referral ? null : coupon, { usePoints, referral, table: tableCode })
          .then((q) => alive && setQuote(q))
          .catch((e: Error) => alive && (setQuote(null), setQuoteError(e.message))),
      quoteWait.current,
    );
    quoteWait.current = 400;
    return () => {
      alive = false;
      clearTimeout(wait);
    };
  }, [isLoggedIn, sf.id, addressId, items, fulfilment, pickup, coupon, usePoints, referral, tableCode]);

  // Cash on Delivery can need an advance paid online (same city rule as the Sndmart app): show it before the order is placed.
  const [codAdvance, setCodAdvance] = useState({ advance: 0, rest: 0 });
  useEffect(() => {
    const total = quote?.total ?? 0;
    if (payment !== 'cash' || tableCode || total <= 1 || !sf.vendor.city_id) {
      setCodAdvance({ advance: 0, rest: 0 });
      return;
    }
    let alive = true;
    getCodAdvanceQuote(sf.vendor.city_id, total).then((a) => alive && setCodAdvance(a));
    return () => {
      alive = false;
    };
  }, [payment, quote?.total, sf.vendor.city_id, tableCode]);

  async function place() {
    if (!pickup && !addressId) return setError('Please add a delivery address.');
    if (booking && !time) return setError('Please choose a day and time.');
    setError(null);
    setPlacing('Placing your order…');
    try {
      if (table && table.gate !== undefined && payment === 'cash') {
        if (table.locate) setPlacing('Checking that you are in the hotel…');
        const t = await checkin(sf.id, { pay: payTo });
        // the reason is shown at the payment
        if (t?.gate === 'refuse') return setError(t.gate_text ?? 'Please ask the staff for the table code.');
        setPlacing('Placing your order…');
      }
      const okReferral = !!referral && !!quote?.referral && !quote.referral.problem;
      const order = await placeWebsiteOrder({
        storefrontId: sf.id, addressId: pickup ? null : addressId, paymentMethod: payment, items, notes, fulfilment,
        coupon: !okReferral && quote?.coupon && !quote.coupon.problem ? coupon : null, scheduledFor: time,
        usePoints: usePoints && (quote?.points?.used ?? 0) > 0, referral: okReferral ? referral : null,
        // the check can bring a new code: the staff moved this guest to another table
        table: tableCode && useTable.getState().code,
      });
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
            <div key={l.key}>
              <div className="sf-line">
                <span>
                  {l.name}
                  {l.label ? ` (${l.label})` : ''}
                  {l.note?.trim() && !l.noteLabel ? <span className="sf-muted sf-small"> “{l.note.trim()}”</span> : null}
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
              <Personal line={l} userId={isLoggedIn ? userId : null} />
            </div>
          ))}
          <textarea className="sf-input" rows={2} placeholder={sf.kind === 'shop' ? 'Note for the shop (optional)' : 'Note for the hotel (optional)'} value={notes} maxLength={200} onChange={(e) => setNotes(e.target.value)} />
        </div>

        {!isLoggedIn ? (
          <SfLogin onDone={() => undefined} />
        ) : (
          <>
            {!table && canPickup(sf) && canDeliver(sf) && (
              <div className="sf-seg" role="group" aria-label="Delivery or pickup">
                <button className={pickup ? '' : 'on'} aria-pressed={!pickup} onClick={() => setFulfilment('delivery')}>
                  Home delivery
                </button>
                <button className={pickup ? 'on' : ''} aria-pressed={pickup} onClick={() => setFulfilment('pickup')}>
                  Pickup
                </button>
              </div>
            )}
            {table ? (
              <div className="sf-card">
                <h3>{table.name}</h3>
                <p className="sf-tight">We bring your order to this table. You can order again as often as you like.</p>
              </div>
            ) : pickup ? (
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

            {!table && (lead > 0 || sf.fulfilment?.schedule) && (
              <div className="sf-card">
                <h3>{pickup ? 'When will you collect it?' : 'When do you need it?'}</h3>
                {lead > 0 ? (
                  <p className="sf-muted sf-tight">Something in your cart is made to order and needs {lead} hour{lead > 1 ? 's' : ''} notice.</p>
                ) : (
                  <div className="sf-seg" role="group" aria-label="When">
                    <button className={later ? '' : 'on'} aria-pressed={!later} onClick={() => setLater(false)}>
                      As soon as possible
                    </button>
                    <button className={later ? 'on' : ''} aria-pressed={later} onClick={() => setLater(true)}>
                      Choose a time
                    </button>
                  </div>
                )}
                {booking && day && (
                  <>
                    <div className="sf-days" role="group" aria-label="Day">
                      {days.map((d) => (
                        <button key={d.key} className={d.key === day.key ? 'on' : ''} aria-pressed={d.key === day.key} onClick={() => (setDayKey(d.key), setSlot(''))}>
                          {d.label}
                        </button>
                      ))}
                    </div>
                    <select className="sf-input" value={time ?? ''} onChange={(e) => (setDayKey(day.key), setSlot(e.target.value), setError(null))} aria-label="Time">
                      <option value="">Choose a time</option>
                      {day.slots.map((x) => (
                        <option key={x.iso} value={x.iso}>
                          {x.label}
                        </option>
                      ))}
                    </select>
                  </>
                )}
                {booking && !day && <p className="sf-error">No time is open in the next days. Please call the shop.</p>}
              </div>
            )}

            <div className="sf-card">
              <h3>Payment</h3>
              {upiOk && (
                <label className="sf-radio">
                  <input type="radio" name="pay" checked={payment === 'upi'} onChange={() => setPayment('upi')} /> <span>UPI (pay now)</span>
                </label>
              )}
              {table && cashOk && desk && (
                <label className="sf-radio">
                  <input type="radio" name="pay" checked={payment === 'cash' && payTo === 'counter'} onChange={() => (setPayment('cash'), setPayAt('counter'))} /> <span>Pay at the counter when you leave</span>
                </label>
              )}
              {table && cashOk && table.waiter && (
                <label className="sf-radio">
                  <input type="radio" name="pay" checked={payment === 'cash' && payTo === 'waiter'} onChange={() => (setPayment('cash'), setPayAt('waiter'))} /> <span>Cash to the waiter at the table</span>
                </label>
              )}
              {payLine &&
                (looking ? (
                  <p className="sf-muted sf-small sf-tight" role="status">Checking that you are in the hotel… Please allow the location. Only the distance is kept, never your position.</p>
                ) : (
                  <div className={payLine.good ? 'sf-gate' : 'sf-gate sf-gate-no'} role="status">
                    <p className="sf-tight">{payLine.text}</p>
                    {table?.gate !== 'go' && <TableCode storefrontId={sf.id} onOk={() => setError(null)} />}
                    {refused && table?.locate && (
                      <button className="sf-link-btn" onClick={() => (setError(null), look())}>
                        Check my location again
                      </button>
                    )}
                    {refused && upiOk && (
                      <button className="sf-link-btn" onClick={() => (setError(null), setPayment('upi'))}>
                        Pay by UPI instead
                      </button>
                    )}
                  </div>
                ))}
              {!table && cashOk && (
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

            {quote?.points?.enabled && (
              <div className="sf-card">
                <h3>Your points: {quote.points.balance}</h3>
                {quote.points.balance >= quote.points.min ? (
                  <label className="sf-radio">
                    <input type="checkbox" checked={usePoints} onChange={(e) => setUsePoints(e.target.checked)} />
                    <span>
                      {usePoints && quote.points.used > 0
                        ? `Using ${quote.points.used} points: ${rupees(quote.points.value, 2)} off`
                        : `Use points (up to ${quote.points.max_percent}% of this order)`}
                    </span>
                  </label>
                ) : (
                  <p className="sf-muted sf-small sf-tight">You can spend points from {quote.points.min} points.</p>
                )}
                {quote.points.will_earn > 0 && <p className="sf-muted sf-small sf-tight">You earn {quote.points.will_earn} points when this order is delivered.</p>}
              </div>
            )}

            {ex.referral && !coupon && (
              <div className="sf-card">
                <h3>Friend's code</h3>
                {referral && quote?.referral && !quote.referral.problem ? (
                  <div className="sf-line sf-coupon-on">
                    <span>
                      <b>{quote.referral.code}</b>: {rupees(quote.referral.discount, 2)} off your first order
                    </span>
                    <button className="sf-link-btn" onClick={() => (setReferral(''), setRefTyped(''))}>
                      Remove
                    </button>
                  </div>
                ) : (
                  <>
                    <form
                      className="sf-coupon"
                      onSubmit={(e) => {
                        e.preventDefault();
                        setReferral(refTyped.trim());
                      }}
                    >
                      <input className="sf-input" placeholder={`Code for ${rupees(ex.referral.discount)} off`} value={refTyped} maxLength={12} autoCapitalize="characters" onChange={(e) => setRefTyped(e.target.value.toUpperCase())} aria-label="Friend's code" />
                      <button className="sf-add" type="submit" disabled={!refTyped.trim()}>
                        Apply
                      </button>
                    </form>
                    {referral && quote?.referral?.problem && <p className="sf-error sf-small">{quote.referral.problem}</p>}
                  </>
                )}
              </div>
            )}

            {!(referral && quote?.referral && !quote.referral.problem) && (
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
            )}

            <div className="sf-card">
              <BillRow label="Items" value={rupees(subtotal, 2)} />
              {!!quote?.offer_discount && <BillRow label="Offers" value={`− ${rupees(quote.offer_discount, 2)}`} accent />}
              {!!quote?.coupon?.discount && !quote.coupon.problem && <BillRow label={`Coupon ${quote.coupon.code}`} value={`− ${rupees(quote.coupon.discount, 2)}`} accent />}
              {!!quote?.referral?.discount && <BillRow label={`Friend's code ${quote.referral.code}`} value={`− ${rupees(quote.referral.discount, 2)}`} accent />}
              {!!quote?.points?.value && <BillRow label={`${quote.points.used} points`} value={`− ${rupees(quote.points.value, 2)}`} accent />}
              {!!quote?.discount && quote.offer_discount == null && <BillRow label={`Coupon ${quote.coupon?.code ?? ''}`} value={`− ${rupees(quote.discount, 2)}`} accent />}
              {!table && <BillRow label={pickup ? 'Pickup' : 'Delivery'} value={quote ? (quote.delivery_fee > 0 ? rupees(quote.delivery_fee, 2) : 'Free') : '…'} />}
              <BillRow label="To pay" value={quote ? rupees(quote.total, 2) : '…'} bold />
              {quote && quote.lines.some((ql) => (() => { const l = lines.find((x) => x.productId === ql.product_id && (x.variantId ?? null) === (ql.variant_id ?? null)); return !l || linePrice(l) !== ql.unit_price; })()) && (
                <p className="sf-muted sf-small">Some rates changed since you added them; the total above has today's rates.</p>
              )}
              {quoteError && <p className="sf-error">{quoteError}</p>}
              {quote && !quote.accepting_orders && <p className="sf-error">{quote.closed_reason}</p>}
              {quote?.problem && <p className="sf-error">{quote.problem}</p>}
              {error && <p className="sf-error">{error}</p>}
              {sf.preview && <p className="sf-error">This is a preview. Ordering is off here.</p>}
              <button className="sf-btn" disabled={sf.preview || !!placing || looking || refused || !quote || !quote.accepting_orders || !!quote.problem || (!pickup && !addressId) || (booking && !time)} onClick={place}>
                {placing ??
                  (!quote
                    ? 'Place order'
                    : payment === 'cash' && codAdvance.advance > 0
                      ? `Pay ${rupees(codAdvance.advance, 2)} advance & place order`
                      : `Place order • ${rupees(quote.total, 2)}`)}
              </button>
              <p className="sf-muted sf-small">{table ? `We bring it to ${table.name}.` : pickup ? `You collect this order at ${sf.vendor.name}.` : deliveredByText(sf)}</p>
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
