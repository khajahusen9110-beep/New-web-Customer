import { attachOrderLocation, recordCheckoutLocation, startOrderLocation, type LiveFix } from '../lib/orderLocation';
import { getPermissionState } from '../lib/geo';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WhatsAppOffersCheck } from '../components/WhatsAppOffersCheck';
import { fetchOffersChoice, saveOffersChoice } from '../lib/offersChoice';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, CalendarDays, CheckCircle2, ChevronDown, Info, LocateFixed, MapPin, Navigation, Plus, Wallet as WalletIcon, Zap } from 'lucide-react';
import { AddressPickerModal } from '../components/AddressPickerModal';
import { BillRow, ErrorCard, FeesBreakdownRow, Modal, PageHeader, Spinner, celebrateOrder, toast } from '../components/ui';
import MaintenancePage from './MaintenancePage';
import {
  checkMaintenanceMode,
  MaintenanceError,
  createRazorpayOrder,
  getAddresses,
  getCityDeliverySettings,
  getDeliverySlots,
  getDeliveryEtaConfig,
  getCodAdvanceQuote,
  getExpressDeliverySettings,
  getMyCodAllowed,
  multiOrderEta,
  placeOrder,
  syncRazorpayPayment,
  resolveDeliveryDistanceKm,
  previewCheckoutRewards,
  verifyRazorpayPayment,
} from '../lib/repository';
import { openUpiCheckout } from '../lib/razorpay';
import { getCheckoutFees, type CheckoutFees } from '../lib/fees';
import type { CustomerAddress, DeliverySlot, ExpressDeliverySettings, Order, RewardsPreview } from '../lib/types';
import { useCartCheck } from '../lib/hooks';
import { usePromoFor, cartPromoDiscount } from '../lib/promo';
import type { CartNavState } from './CartPage';
import {
  errorMessage,
  isItemAvailabilityError,
  expressCharge,
  expressEstimatedMinutes,
  haversineKm,
  rupees,
  shortTime,
  slotAmountNeededForFree,
  slotFee,
  slotIsFreeEligible,
} from '../lib/utils';
import { useSession } from '../store/session';
import { supabase } from '../lib/supabase';
import { isStoreVendor } from '../lib/storeVendor';
import { getStoresConfig, type StoreDeliveryCfg } from '../lib/stores';
import { StoreDeliveryPicker, type StoreDeliveryChoice } from './stores/StoreDeliveryPicker';
import { MissingItemChoiceCard } from './stores/v2';
import { noteWithMissingChoice, type MissingItemChoice } from '../lib/storesRules';
import { useCart } from '../store/cart';
import { trackEvent } from '../lib/analytics';

const PAYMENT_METHODS = [
  { key: 'cod', label: 'Cash on Delivery (COD)' },
  { key: 'upi', label: 'UPI / Instant Pay' },
] as const;
type PaymentKey = (typeof PAYMENT_METHODS)[number]['key'];
type DeliveryType = 'scheduled' | 'express' | 'none';

const DEFAULT_HANDLING_FEE = 5;
// "Use wallet balance" is remembered for this visit only (default: unchecked).
let walletChoice = false;
const PAYMENT_VERIFY_FAILED =
  'Payment could not be verified. If money was deducted, it will be refunded shortly - contact support if this persists.';

export default function CheckoutPage() {
  const { type } = useParams();
  const isHotel = type === 'hotel';
  const navigate = useNavigate();
  const location = useLocation();
  // Carried from the Cart page, which already validated this coupon against the live cart
  // (same server RPC) — applied here too so the customer sees one continuous total, not a
  // discount that newly "appears" only now.
  const initialCouponCode = (location.state as { appliedCouponCode?: string | null } | null)?.appliedCouponCode ?? null;
  const { userId, isLoggedIn, selectedCity, userPhone, userEmail } = useSession();
  const cart = useCart((s) => (isHotel ? s.hotelCart : s.groceryCart));
  const hotelCart = useCart((s) => s.hotelCart);
  const cartHydrated = useCart((s) => s.hydrated);

  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [addressId, setAddressId] = useState<string | null>(null);
  const [loadingAddresses, setLoadingAddresses] = useState(true);
  const [showAddAddress, setShowAddAddress] = useState(false);
  const selectedAddress = addresses.find((a) => a.id === addressId) ?? null;
  const cityId = selectedAddress?.city_id || selectedCity?.id || null;

  const {
    lines: fresh,
    available,
    unavailable,
    subtotal,
    hotelClosed,
    allChecked,
    loading: loadingCart,
    removeUnavailable,
  } = useCartCheck(cart, cityId, isHotel);

  const [slots, setSlots] = useState<DeliverySlot[]>([]);
  const [express, setExpress] = useState<ExpressDeliverySettings | null>(null);
  const [handlingBase, setHandlingFee] = useState(DEFAULT_HANDLING_FEE);
  const [platformBase, setPlatformFee] = useState(0);
  const [feeInfo, setFeeInfo] = useState<CheckoutFees | null>(null);
  const [loadingDelivery, setLoadingDelivery] = useState(true);
  const [deliveryType, setDeliveryType] = useState<DeliveryType>('scheduled');
  const [slotId, setSlotId] = useState<string | null>(null);
  const [distanceKm, setDistanceKm] = useState<number | null>(null);
  // The phone's position is searched when checkout opens; the server keeps it for the fee and the fee is worked out again from it
  const [liveFix, setLiveFix] = useState<LiveFix | null>(null);
  // The phone's exact position is REQUIRED to place an order: the browser is asked for it as soon as checkout opens, and the order
  // button stays off until a position is found. "Try again" asks again.
  const [locSearching, setLocSearching] = useState(true);
  const [locDenied, setLocDenied] = useState(false);
  const [locTick, setLocTick] = useState(0);
  useEffect(() => {
    let on = true;
    setLocSearching(true);
    void startOrderLocation().then(async (f) => {
      if (!on) return;
      if (f) { void recordCheckoutLocation(f); setLiveFix(f); }
      else setLocDenied((await getPermissionState()) === 'denied');
      if (on) setLocSearching(false);
    });
    return () => { on = false; };
  }, [locTick]);

  const [couponInput, setCouponInput] = useState('');
  // Code the customer applied; the server preview says whether it is valid and what it gives.
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [preview, setPreview] = useState<RewardsPreview | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [useWallet, setUseWalletState] = useState(walletChoice);
  const setUseWallet = (v: boolean) => {
    walletChoice = v;
    setUseWalletState(v);
  };
  // Server amount differed from the estimate: shown before Razorpay opens.
  const [confirmPay, setConfirmPay] = useState<Order | null>(null);

  const [payment, setPayment] = useState<PaymentKey>('cod');
  // COD is hidden for customers blocked after repeated cancellations (server also enforces it).
  const [codAllowed, setCodAllowed] = useState(true);
  useEffect(() => {
    let active = true;
    void getMyCodAllowed().then((ok) => active && setCodAllowed(ok));
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!codAllowed && payment === 'cod') setPayment('upi');
  }, [codAllowed, payment]);
  // Several shops in the cart: one order per shop, one rider for all; cash on delivery for now
  const shopCount = isHotel ? new Set(hotelCart.map((i) => i.vendor_id).filter(Boolean)).size : 0;
  const multiShop = shopCount > 1;
  const [etaCfg, setEtaCfg] = useState({ base: 20, perShop: 10, max: 3 });
  useEffect(() => { if (cityId) void getDeliveryEtaConfig(cityId).then(setEtaCfg); }, [cityId]);
  useEffect(() => { if (multiShop) setPayment('cod'); }, [multiShop]);
  const paymentMethods = (codAllowed ? PAYMENT_METHODS : PAYMENT_METHODS.filter((m) => m.key !== 'cod')).filter((m) => !multiShop || m.key === 'cod');
  // Cooking (shown to the vendor) + delivery (shown to the delivery partner) instructions.
  const [cookingInstructions, setCookingInstructions] = useState('');
  // Shops: what to do when an item is not available (sent to the shop at the top of the order note)
  const [missingChoice, setMissingChoice] = useState<MissingItemChoice>('call');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [offersOn, setOffersOn] = useState(true);
  const offersTouched = useRef(false);
  const [billOpen, setBillOpen] = useState(false); // the bill is closed by default: only To Pay shows
  const [placing, setPlacing] = useState(false);
  const [placingMsg, setPlacingMsg] = useState('Placing Order...');
  const [placementError, setPlacementError] = useState<string | null>(null);
  const [maintenanceMsg, setMaintenanceMsg] = useState<string | null>(null);
  const [checkingMaintenance, setCheckingMaintenance] = useState(false);

  const hotelVendorId = isHotel
    ? hotelCart.find((i) => i.vendor_id)?.vendor_id ?? fresh.find((i) => i.product.vendorId)?.product.vendorId ?? null
    : null;

  // Shops (Stores): Express or Scheduled delivery. Food and Grocery never enter this.
  const [isStore, setIsStore] = useState(false);
  const [storeCfg, setStoreCfg] = useState<StoreDeliveryCfg | null>(null);
  const [storeChoice, setStoreChoice] = useState<StoreDeliveryChoice>({ type: 'express', scheduledFor: null });
  const [storeLeadHours, setStoreLeadHours] = useState(0);
  useEffect(() => {
    let off = false;
    if (!isHotel || !hotelVendorId) { setIsStore(false); return; }
    void (async () => {
      if (!(await isStoreVendor(hotelVendorId))) { if (!off) setIsStore(false); return; }
      const c = await getStoresConfig(cityId);
      if (off) return;
      const d: StoreDeliveryCfg = c.delivery ?? { express_enabled: true, express_extra_fee: 0, scheduled_enabled: false, scheduled_discount: 0, slot_first_hour: 8, slot_last_hour: 21, slot_minutes: 120, lead_minutes: 120, max_days: 2 };
      setStoreCfg(d);
      // made-to-order products need notice: the longest one decides the earliest Scheduled time
      const ids = hotelCart.map((i) => i.product_id);
      const { data: lead } = ids.length ? await supabase.from('products').select('custom_lead_hours,is_customizable').in('id', ids) : { data: [] };
      const hrs = Math.max(0, ...((lead ?? []) as { custom_lead_hours: number | null; is_customizable: boolean }[]).filter((r) => r.is_customizable).map((r) => r.custom_lead_hours ?? 0));
      if (off) return;
      setStoreLeadHours(hrs);
      setStoreChoice(d.express_enabled && hrs === 0 ? { type: 'express', scheduledFor: null } : { type: 'scheduled', scheduledFor: null });
      setIsStore(true);
    })();
    return () => { off = true; };
  }, [isHotel, hotelVendorId, cityId]);

  const loadAddresses = useCallback(
    async (selectId?: string | null) => {
      if (!userId) {
        setLoadingAddresses(false);
        return;
      }
      setLoadingAddresses(true);
      try {
        const list = await getAddresses(userId);
        setAddresses(list);
        setAddressId((cur) => selectId ?? cur ?? (list.find((a) => a.is_default) ?? list[0])?.id ?? null);
      } catch (e) {
        toast(errorMessage(e, 'Failed to load addresses'));
      } finally {
        setLoadingAddresses(false);
      }
    },
    [userId],
  );

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  // Distance from hotel (food) or city hub (grocery) to the chosen address.
  useEffect(() => {
    if (!selectedAddress) return;
    let cancelled = false;
    // several shops: the distance is to the farthest shop
    const vids = isHotel ? Array.from(new Set(hotelCart.map((i) => i.vendor_id).filter((v): v is string => !!v))) : [];
    const run = vids.length > 1
      ? Promise.all(vids.map((v) => resolveDeliveryDistanceKm(selectedAddress, cityId, v, true, liveFix))).then((ds) => Math.max(...ds))
      : resolveDeliveryDistanceKm(selectedAddress, cityId, hotelVendorId, isHotel, liveFix);
    run.then((d) => !cancelled && setDistanceKm(d));
    return () => {
      cancelled = true;
    };
  }, [selectedAddress, cityId, hotelVendorId, isHotel, liveFix, hotelCart]);

  // Food rule for one hotel, Stores rule (a fee for every shop) for shops; the platform fee only when a hotel is in the cart
  const [hasFoodShop, setHasFoodShop] = useState(false);
  useEffect(() => {
    let off = false;
    const vids = isHotel ? Array.from(new Set(hotelCart.map((i) => i.vendor_id).filter((v): v is string => !!v))) : [];
    void Promise.all(vids.map((v) => isStoreVendor(v))).then((r) => { if (!off) setHasFoodShop(r.some((x) => !x)); });
    return () => { off = true; };
  }, [isHotel, hotelCart]);

  // Delivery options for the effective city.
  useEffect(() => {
    if (!cityId) return;
    let cancelled = false;
    setLoadingDelivery(true);
    Promise.all([getDeliverySlots(cityId), getExpressDeliverySettings(cityId), getCityDeliverySettings(cityId)]).then(
      ([s, e, cds]) => {
        if (cancelled) return;
        setSlots(s);
        setExpress(e);
        if (cds?.handling_fee != null) setHandlingFee(Number(cds.handling_fee));
        setPlatformFee(cds?.platform_fee != null ? Number(cds.platform_fee) : 0);
        const hasSlots = s.length > 0;
        const hasExpress = !!e?.is_active;
        setDeliveryType((cur) =>
          hasSlots && hasExpress ? (cur === 'express' ? 'express' : 'scheduled') : hasSlots ? 'scheduled' : hasExpress ? 'express' : 'none',
        );
        setSlotId((cur) => (cur && s.some((x) => x.id === cur) ? cur : s[0]?.id ?? null));
        setLoadingDelivery(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [cityId]);

  // Coupon + wallet as the server sees them for this cart (the server calculates everything).
  const previewCoupon = preview?.coupon?.valid && appliedCode && preview.coupon.code === appliedCode ? preview.coupon : null;
  const isCashback = previewCoupon?.reward_type === 'cashback';
  const discount = previewCoupon && !isCashback ? Number(previewCoupon.discount ?? 0) : 0;
  const cashback = previewCoupon && isCashback ? Number(previewCoupon.cashback ?? 0) : 0;
  const lastPreviewKey = useRef('');

  const runPreview = useCallback(
    async (code: string | null, payableBeforeWallet: number, force = false) => {
      if (subtotal <= 0) return null;
      const key = `${subtotal}|${code ?? ''}|${payableBeforeWallet.toFixed(2)}`;
      if (!force && key === lastPreviewKey.current) return null;
      lastPreviewKey.current = key;
      try {
        const r = await previewCheckoutRewards({ subtotal, couponCode: code, payableBeforeWallet });
        if (key !== lastPreviewKey.current) return null; // a newer preview started
        setPreview(r);
        if (code && r.coupon && !r.coupon.valid) {
          // Invalid for this cart: show why and stop sending it.
          setCouponError(r.coupon.error || 'This coupon cannot be used on this order');
          setAppliedCode(null);
        }
        return r;
      } catch (e) {
        if (code) setCouponError(errorMessage(e, 'Could not check the coupon'));
        return null;
      }
    },
    [subtotal],
  );

  const applyCoupon = async (code: string) => {
    const c = code.trim().toUpperCase();
    if (!cityId || !c) return;
    setValidatingCoupon(true);
    setCouponError(null);
    setAppliedCode(c);
    await runPreview(c, payableEstimateRef.current, true);
    setValidatingCoupon(false);
  };

  // Auto-apply the coupon the Cart page already validated, once the cart/cityId are ready.
  const autoAppliedRef = useRef(false);
  useEffect(() => {
    if (autoAppliedRef.current || !initialCouponCode || !cityId || subtotal <= 0) return;
    autoAppliedRef.current = true;
    setCouponInput(initialCouponCode);
    void applyCoupon(initialCouponCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCouponCode, cityId, subtotal]);

  const distance = distanceKm ?? 1;
  const hasSlots = slots.length > 0;
  const hasExpress = !!express?.is_active;
  const deliveryAvailable = hasSlots || hasExpress;
  const matchedSlot = slots.find((s) => s.id === slotId) ?? slots[0] ?? null;
  const expressCalc = express ? expressCharge(express, distance, subtotal) : { fee: 0, isFree: false };

  // Promotional offer discount (Sndmart bears it; vendor is paid in full). 0 when no offer is live.
  const promoInfo = usePromoFor(isHotel ? 'food' : 'grocery');
  const promoDiscount = cartPromoDiscount(subtotal, promoInfo);

  // Fee rules by order amount (City Admin): the server gives the delivery, handling and platform fee and the "add Rs X more" nudges.
  const feeAmount = Math.max(subtotal - discount - promoDiscount, 0);
  useEffect(() => {
    if (!cityId || subtotal <= 0) { setFeeInfo(null); return; }
    let off = false;
    const kind = isHotel && shopCount <= 1 && hasFoodShop ? 'food' : 'store';
    const t = setTimeout(() => { void getCheckoutFees(cityId, distanceKm, feeAmount, kind, Math.max(shopCount, 1), hasFoodShop).then((f) => !off && setFeeInfo(f)); }, 250);
    return () => { off = true; clearTimeout(t); };
  }, [cityId, distanceKm, feeAmount, subtotal, isHotel, shopCount, hasFoodShop]);
  const rulesOn = feeInfo?.rules_enabled === true;
  const handlingFee = rulesOn ? feeInfo!.handling_fee : handlingBase;
  const platformFee = rulesOn ? feeInfo!.platform_fee : platformBase;

  const storeAdj = 0; // one delivery rule per kind: no extra Express / Scheduled adjustment any more
  const deliveryFee: number | null = isStore && storeCfg
    ? Math.max((rulesOn ? feeInfo!.delivery_fee : (expressCalc.fee ?? 0)) + storeAdj, 0)
    : !deliveryAvailable
    ? null
    : rulesOn
    ? feeInfo!.delivery_fee
    : deliveryType === 'express' && hasExpress
      ? expressCalc.fee
      : deliveryType === 'scheduled' && hasSlots && matchedSlot
        ? slotFee(matchedSlot, subtotal)
        : null;

  const expressMinNotMet =
    !isStore && deliveryType === 'express' && express?.min_order_amount != null && subtotal < Number(express.min_order_amount);


  // Items - instant discount - offer + delivery + handling + platform, before the wallet.
  // The delivery fee the server returns includes the store fee; the bill shows them as two lines
  const storeFee = rulesOn && deliveryFee != null ? Math.min(feeInfo!.store_fee ?? 0, deliveryFee) : 0;
  const deliveryOnly = deliveryFee != null ? Math.max(deliveryFee - storeFee, 0) : null;
  const payableBeforeWallet = Math.max(subtotal - discount - promoDiscount + (deliveryFee ?? 0) + handlingFee + platformFee, 0);
  const payableEstimateRef = useRef(payableBeforeWallet);
  payableEstimateRef.current = payableBeforeWallet;
  const wallet = preview?.wallet ?? null;
  const showWallet = !!wallet && wallet.enabled && wallet.balance > 0;
  const walletApplied = showWallet && useWallet ? Math.min(wallet.usable, payableBeforeWallet) : 0;
  // Estimate only: after placing, the server's order.total_amount is what is charged.
  const total = deliveryFee != null ? Math.max(payableBeforeWallet - walletApplied, 0) : null;
  // Cash on Delivery needs an advance for some orders (first order, big orders): what to pay now and the rest in cash.
  const [codAdvance, setCodAdvance] = useState({ advance: 0, rest: 0 });
  useEffect(() => {
    if (payment !== 'cod' || total == null || total <= 1 || !cityId) { setCodAdvance({ advance: 0, rest: 0 }); return; }
    let active = true;
    const t = window.setTimeout(() => { void getCodAdvanceQuote(cityId, total).then((q) => active && setCodAdvance(q)); }, 300);
    return () => { active = false; window.clearTimeout(t); };
  }, [payment, total, cityId]);
  const advanceDue = payment === 'cod' ? codAdvance.advance : 0;

  // Refresh the coupon/wallet preview when the cart, coupon or bill changes (debounced 400 ms).
  useEffect(() => {
    if (subtotal <= 0 || loadingDelivery) return;
    const t = setTimeout(() => void runPreview(appliedCode, payableBeforeWallet), 400);
    return () => clearTimeout(t);
  }, [subtotal, appliedCode, payableBeforeWallet, loadingDelivery, runPreview]);

  // Removing unavailable items is always possible; placing the order needs everything below.
  const removeMode = unavailable.length > 0 && !hotelClosed;
  const disabled = (removeMode
    ? placing || !allChecked
    : placing ||
    loadingDelivery ||
    loadingCart ||
    !allChecked ||
    !!hotelClosed ||
    !deliveryAvailable ||
    (deliveryType === 'scheduled' && !matchedSlot) ||
    expressMinNotMet ||
    !addressId ||
    !cityId ||
    subtotal <= 0 ||
    !liveFix);

  const bottomNotice = useMemo(() => {
    if (placementError) return placementError;
    if (hotelClosed) return hotelClosed;
    if (unavailable.length) {
      return `${unavailable.length} item${unavailable.length > 1 ? 's are' : ' is'} not available right now and will not be ordered`;
    }
    if (!deliveryAvailable && !loadingDelivery) return "Delivery isn't currently available in your area";
    if (expressMinNotMet) return `Minimum order ${rupees(express?.min_order_amount)} required for Express Delivery`;
    return null;
  }, [placementError, hotelClosed, unavailable.length, deliveryAvailable, loadingDelivery, expressMinNotMet, express]);

  async function runUpiPayment(orderId: string, orderNumber: string) {
    setPlacingMsg('Initiating UPI payment...');
    const rp = await createRazorpayOrder(orderId);
    const result = await openUpiCheckout({ order: rp, orderNumber, phone: userPhone, email: userEmail });
    if (result.kind !== 'success') {
      // The payment may still have gone through in the UPI app: ask Razorpay before saying it failed.
      setPlacingMsg('Checking payment status...');
      if ((await syncRazorpayPayment(orderId)) === 'paid') {
        celebrateOrder();
        navigate(`/orders/${orderId}`, { replace: true });
        return;
      }
    }
    if (result.kind === 'cancelled') {
      trackEvent('payment_failed', { method: 'upi', reason: 'upi_cancelled' });
      toast('Payment cancelled. You can retry from your Orders page.');
      navigate(`/orders/${orderId}`, { replace: true });
      return;
    }
    if (result.kind === 'error') {
      trackEvent('payment_failed', { method: 'upi', reason: 'upi_error' });
      toast(result.message);
      navigate(`/orders/${orderId}`, { replace: true });
      return;
    }
    setPlacingMsg('Verifying payment...');
    const ok = await verifyRazorpayPayment({
      orderId,
      razorpayOrderId: result.orderId,
      razorpayPaymentId: result.paymentId,
      razorpaySignature: result.signature,
    });
    // Also confirms with Razorpay directly, in case the verification request did not get through.
    const synced = await syncRazorpayPayment(orderId);
    if (!ok && synced !== 'paid') {
      trackEvent('payment_failed', { method: 'upi', reason: 'upi_verification_failed' });
      setPlacementError(PAYMENT_VERIFY_FAILED);
      toast(PAYMENT_VERIFY_FAILED);
    } else {
      celebrateOrder();
    }
    navigate(`/orders/${orderId}`, { replace: true });
  }

  // The WhatsApp offers box starts ticked; it shows unticked only if this customer already said STOP / unticked it before.
  useEffect(() => {
    if (!isLoggedIn) return;
    void fetchOffersChoice().then((c) => { if (!offersTouched.current) setOffersOn(c.checked); });
  }, [isLoggedIn]);

  async function onPlaceOrder() {
    if (!isLoggedIn || !userId) return navigate('/auth');
    if (hotelClosed) return toast(hotelClosed);
    if (unavailable.length) {
      // One tap removes them; the customer then sees the new total before placing the order.
      const n = unavailable.length;
      removeUnavailable();
      setPlacementError(null);
      toast(`Removed ${n} unavailable item${n > 1 ? 's' : ''}. Please check the new total.`);
      return;
    }
    if (!addressId) return toast('Please select or add a delivery address');
    if (!cityId) return toast('Please select a serviceable city');
    if (isStore && storeChoice.type === 'scheduled' && !storeChoice.scheduledFor) return toast('Please pick a delivery time window');
    if (!isStore && !deliveryAvailable) return toast("Delivery isn't currently available in your area");
    if (expressMinNotMet) return toast(`Minimum order ${rupees(express?.min_order_amount)} required for Express Delivery`);

    setPlacing(true);
    setPlacingMsg('Placing Order...');
    setPlacementError(null);
    try {
      // placeOrder checks maintenance mode itself right before checkout (no separate request here).
      // Only lines checked as available right now are sent.
      // the customer's exact position, searched while the order is created (never delays it)
      if (!liveFix) { setLocTick((t) => t + 1); toast("Your phone's location is needed to place the order"); setPlacing(false); return; }
      const liveSearch = startOrderLocation();
      // wait a moment for the newest position so the server measures the delivery distance from where the customer is now
      const fresh = await Promise.race([liveSearch, new Promise<null>((r) => window.setTimeout(() => r(null), 3000))]);
      if (fresh) await recordCheckoutLocation(fresh);
      const order = await placeOrder({
        userId,
        isHotel,
        vendorId: hotelVendorId,
        addressId,
        paymentMethod: payment,
        couponCode: previewCoupon ? appliedCode : null,
        items: available.map((l) => l.cartItem),
        useWallet: walletApplied > 0,
        cookingInstructions: isStore ? (noteWithMissingChoice(cookingInstructions.slice(0, 400), missingChoice) ?? '') : cookingInstructions,
        deliveryInstructions,
        storeDelivery: isStore ? storeChoice : null,
      });
      void attachOrderLocation(order.id, liveSearch);
      void saveOffersChoice(offersOn, 'checkout_web');
      if (multiOrderEta.minutes) { toast(`${shopCount} shops: delivery in about ${multiOrderEta.minutes} min`); multiOrderEta.minutes = null; }
      // Fired only here — after the server has genuinely created the order row — never on the
      // button click itself (a click can fail validation, payment, or server errors below).
      trackEvent('order_placed', {
        order_id: order.id,
        amount: order.total_amount,
        mode: isHotel ? 'hotel' : 'grocery',
        payment_method: payment,
      });
      // The server's total is the truth; if it differs from the estimate, show it before paying.
      const serverTotal = Number(order.total_amount ?? 0);
      const advanceHeld = order.advance_state === 'awaiting';
      const differs = !advanceHeld && total != null && serverTotal > 0 && Math.abs(serverTotal - total) > 1;
      if (differs) void runPreview(previewCoupon ? appliedCode : null, payableBeforeWallet, true);
      if (payment === 'upi' && differs) {
        setConfirmPay(order);
        return;
      }
      if (differs) toast(`Order placed. Amount to pay: ${rupees(serverTotal, 2)}`);
      if (payment === 'upi' || advanceHeld) {
        try {
          await runUpiPayment(order.id, order.order_number || order.id);
        } catch (e) {
          const msg = errorMessage(e, 'Could not start payment. Please try again.');
          toast(msg);
          navigate(`/orders/${order.id}`, { replace: true });
        }
      } else {
        celebrateOrder();
        navigate(`/orders/${order.id}`, { replace: true });
      }
    } catch (e) {
      if (e instanceof MaintenanceError) {
        setMaintenanceMsg(e.message);
        return;
      }
      const msg = errorMessage(e, 'Failed to place order');
      // An item changed in the last seconds: back to the cart, refreshed, with that item highlighted.
      if (isItemAvailabilityError(msg)) {
        toast(msg);
        navigate('/cart', { replace: true, state: { checkoutError: msg, isHotel } satisfies CartNavState });
        return;
      }
      // Server rejected the coupon (no order created): drop it so the order can be placed without it.
      if (appliedCode && /coupon|minimum order amount/i.test(msg)) {
        setAppliedCode(null);
        setCouponError(msg);
      }
      // Wallet balance changed (used elsewhere / expired): refresh what can be used.
      if (/wallet/i.test(msg)) void runPreview(previewCoupon ? appliedCode : null, payableBeforeWallet, true);
      // Order was never created — a short, non-PII reason tag only (never the raw message, which
      // can embed order/customer-specific text).
      const reason = appliedCode && /coupon|minimum order amount/i.test(msg)
        ? 'coupon_rejected'
        : /wallet/i.test(msg)
          ? 'wallet_mismatch'
          : 'order_creation_failed';
      trackEvent('payment_failed', { method: payment, reason });
      setPlacementError(msg);
      toast(msg);
    } finally {
      setPlacing(false);
    }
  }

  if (maintenanceMsg) {
    return (
      <MaintenancePage
        message={maintenanceMsg}
        isChecking={checkingMaintenance}
        onRetry={async () => {
          setCheckingMaintenance(true);
          const m = await checkMaintenanceMode();
          setCheckingMaintenance(false);
          setMaintenanceMsg(m.enabled ? m.message ?? 'Service temporarily unavailable. Please try again shortly.' : null);
        }}
        onDismiss={() => setMaintenanceMsg(null)}
      />
    );
  }

  if (type !== 'hotel' && type !== 'grocery') return <Navigate to="/cart" replace />;
  // Only once the saved cart is synced (a reloaded checkout starts with this device's copy).
  if (cartHydrated && cart.length === 0 && !placing) return <Navigate to="/cart" replace />;

  return (
    <div className="page">
      <PageHeader title="Checkout" subtitle={isHotel ? 'Hotel order' : 'Grocery order'} />
      <div className="content-pad checkout-layout">
        <div className="stack">
          {placementError && <ErrorCard message={placementError} onRetry={() => setPlacementError(null)} retryLabel="Dismiss" />}

          <div className="row gap-6">
            <MapPin size={18} className="text-primary" />
            <strong>Delivering in: {selectedCity?.name ?? 'Current City'}</strong>
            {distanceKm != null && distanceKm > 0 && <span className="muted small">(~{distanceKm.toFixed(1)} km away)</span>}
          </div>

          {/* Address */}
          <section className="card pad">
            <div className="row between">
              <h3>Delivery Address</h3>
              <div className="row gap-4">
                <button className="btn btn-text btn-sm" onClick={() => setShowAddAddress(true)}>
                  <LocateFixed size={15} /> Detect GPS
                </button>
                <button className="btn btn-text btn-sm" onClick={() => setShowAddAddress(true)}>
                  <Plus size={16} /> Add New
                </button>
              </div>
            </div>
            {loadingAddresses ? (
              <div className="center-pad">
                <Spinner />
              </div>
            ) : addresses.length === 0 ? (
              <div className="stack-sm">
                <p className="muted small">No address added yet. Use GPS to detect exact doorstep location.</p>
                <button className="btn btn-primary w-full" onClick={() => setShowAddAddress(true)}>
                  <LocateFixed size={18} /> Detect My Location
                </button>
              </div>
            ) : (
              <div className="stack-sm">
                {addresses.map((a) => (
                  <label key={a.id} className={`radio-card${addressId === a.id ? ' selected' : ''}`}>
                    <input type="radio" name="address" checked={addressId === a.id} onChange={() => setAddressId(a.id ?? null)} />
                    <span>
                      <span className="row gap-6">
                        <span className="pill">{a.label.toUpperCase()}</span>
                        <strong>{a.recipient_name}</strong>
                      </span>
                      <span className="small block">{a.address_line}</span>
                      {a.landmark && <span className="muted small block">Landmark: {a.landmark}</span>}
                      <span className="muted small block">Phone: {a.phone}</span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </section>

          {isStore && storeCfg && (
            <StoreDeliveryPicker cfg={storeCfg} shopOpen={true} leadHours={storeLeadHours} value={storeChoice} onChange={setStoreChoice} />
          )}
          {isStore && <MissingItemChoiceCard value={missingChoice} onChange={setMissingChoice} />}

          {/* Delivery option */}
          {!isStore && (
          <section className="card pad">
            <div className="row between">
              <h3>Delivery Option</h3>
              {loadingDelivery && (
                <span className="row gap-4 muted small">
                  <Spinner size={14} /> Updating...
                </span>
              )}
            </div>
            {loadingDelivery ? (
              <div className="stack-sm">
                <div className="skeleton" style={{ height: 56 }} />
                <div className="skeleton" style={{ height: 56 }} />
              </div>
            ) : !deliveryAvailable ? (
              <div className="alert alert-danger">
                <AlertTriangle size={20} /> Delivery isn't currently available in your area
              </div>
            ) : (
              <div className="stack-sm">
                {hasSlots && hasExpress && (
                  <div className="segmented">
                    <button
                      className={deliveryType === 'scheduled' ? 'active' : ''}
                      onClick={() => {
                        setDeliveryType('scheduled');
                        if (!slotId) setSlotId(slots[0]?.id ?? null);
                      }}
                    >
                      <CalendarDays size={15} /> Scheduled Delivery
                    </button>
                    <button className={deliveryType === 'express' ? 'active' : ''} onClick={() => setDeliveryType('express')}>
                      <Zap size={15} /> Express (~{express ? expressEstimatedMinutes(express) : 30} min)
                    </button>
                  </div>
                )}

                {deliveryType === 'scheduled' && hasSlots && (
                  <>
                    {!hasExpress && <strong className="small">Scheduled Delivery Slots</strong>}
                    {slots.map((s) => {
                      const picked = slotId === s.id;
                      const free = slotIsFreeEligible(s, subtotal);
                      const minOrder = Number(s.min_order_amount ?? 0);
                      const times = [shortTime(s.start_time), shortTime(s.end_time)].filter(Boolean).join(' - ');
                      return (
                        <label key={s.id} className={`radio-card${picked ? ' selected' : ''}`}>
                          <input type="radio" name="slot" checked={picked} onChange={() => setSlotId(s.id)} />
                          <span className="grow">
                            <strong className="block">{s.name}</strong>
                            {times && <span className="muted small block">{times}</span>}
                            {s.is_free_delivery && minOrder > 0 ? (
                              <span className={`small block ${free ? 'text-primary' : 'muted'}`}>
                                {free
                                  ? `Free delivery unlocked (Min order ${rupees(minOrder)})`
                                  : `Add ${rupees(slotAmountNeededForFree(s, subtotal))} more for free delivery (Min order ${rupees(minOrder)})`}
                              </span>
                            ) : (
                              minOrder > 0 && <span className="muted small block">Min order {rupees(minOrder)}</span>
                            )}
                          </span>
                          {free ? <span className="free-tag">FREE</span> : <strong>{rupees(slotFee(s, subtotal))}</strong>}
                        </label>
                      );
                    })}
                  </>
                )}

                {deliveryType === 'express' && hasExpress && express && (
                  <div className={`express-card${express.min_order_amount != null && subtotal < express.min_order_amount ? ' disabled' : ''}`}>
                    <div className="row between">
                      <span className="row gap-8">
                        <span className="icon-square orange">
                          <Zap size={20} />
                        </span>
                        <span>
                          <strong className="block">Express Delivery</strong>
                          <span className="muted small">Delivered within {expressEstimatedMinutes(express)} minutes</span>
                        </span>
                      </span>
                      {!expressMinNotMet &&
                        (expressCalc.isFree ? <span className="free-tag">FREE</span> : <strong className="text-orange">{rupees(expressCalc.fee)}</strong>)}
                    </div>
                    <div className="row gap-4 muted small mt-8">
                      <Navigation size={14} /> Distance: ~{distance.toFixed(1)} km from {isHotel ? 'hotel' : 'city dispatch hub'}
                    </div>
                    {expressMinNotMet ? (
                      <div className="alert alert-danger small mt-8">
                        <Info size={16} /> Minimum order {rupees(express.min_order_amount)} for Express Delivery
                      </div>
                    ) : expressCalc.isFree ? (
                      <div className="small text-primary mt-8">
                        Free delivery unlocked! (Order subtotal &gt; {rupees(express.free_delivery_min_order)} within{' '}
                        {Number(express.free_delivery_max_km ?? 0).toFixed(0)} km)
                      </div>
                    ) : (
                      express.base_km != null &&
                      express.base_charge != null && (
                        <div className="muted small mt-8">
                          {distance <= express.base_km
                            ? `Base fee ${rupees(express.base_charge)} up to ${Number(express.base_km).toFixed(0)} km`
                            : `Base ${rupees(express.base_charge)} + ${rupees(express.per_km_charge_beyond)}/km beyond ${Number(express.base_km).toFixed(0)} km`}
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
          )}

          {/* Coupon */}
          <section className="card pad">
            <h3>Have a Coupon?</h3>
            {previewCoupon ? (
              <div className="coupon-applied">
                <span className="row gap-8">
                  <CheckCircle2 size={20} className="text-primary" />
                  <span>
                    <strong className="block">Coupon {previewCoupon.code} Applied!</strong>
                    {isCashback ? (
                      <span className="small cashback-text">
                        🎁 {rupees(cashback, 2)} cashback after delivery
                        {previewCoupon.cashback_valid_days ? ` (valid ${previewCoupon.cashback_valid_days} days)` : ''}
                      </span>
                    ) : (
                      <span className="small text-primary">You save {rupees(discount, 2)}</span>
                    )}
                  </span>
                </span>
                <button
                  className="btn btn-text text-danger"
                  onClick={() => {
                    setAppliedCode(null);
                    setCouponInput('');
                    setCouponError(null);
                  }}
                >
                  Remove
                </button>
              </div>
            ) : null}
            {previewCoupon && isCashback && (
              // Kannada note so customers know the bill is not reduced now.
              <p className="cashback-kn" lang="kn">
                ನಿಮ್ಮ ಡಿಸ್ಕೌಂಟ್ ಕ್ಯಾಶ್‌ಬ್ಯಾಕ್ ಮೊತ್ತವನ್ನು ಆರ್ಡರ್ ಡೆಲಿವರಿ ಆದ ನಂತರ ನಿಮ್ಮ ವಾಲೆಟ್‌ಗೆ ಜಮಾ ಮಾಡಲಾಗುತ್ತದೆ.
                <br />
                ಮೊದಲಿಗೆ ಆರ್ಡರ್‌ನ ಪೂರ್ಣ ಮೊತ್ತವನ್ನು ಪಾವತಿಸಿ.
                <br />
                ಮುಂದಿನ ಆರ್ಡರ್‌ಗಳಿಗೆ ನಿಮ್ಮ ವಾಲೆಟ್‌ನಲ್ಲಿರುವ ಕ್ಯಾಶ್‌ಬ್ಯಾಕ್ ಮೊತ್ತವನ್ನು ಬಳಸಬಹುದು.
              </p>
            )}
            {previewCoupon ? null : (
              <>
                <div className="row gap-8">
                  <input
                    className="input grow"
                    placeholder="Enter Coupon Code"
                    value={couponInput}
                    onChange={(e) => {
                      setCouponInput(e.target.value.toUpperCase());
                      setCouponError(null);
                    }}
                  />
                  <button
                    className="btn btn-primary"
                    disabled={!couponInput.trim() || validatingCoupon || subtotal <= 0}
                    onClick={() => void applyCoupon(couponInput)}
                  >
                    {validatingCoupon ? <Spinner size={18} light /> : 'Apply'}
                  </button>
                </div>
                {couponError && <p className="text-danger small">{couponError}</p>}
              </>
            )}
          </section>

          {/* Instructions */}
          <section className="card pad">
            <h3>Instructions (optional)</h3>
            <div className="stack-sm" style={{ marginTop: 8 }}>
              <label className="field">
                <span>Cooking instructions (for the shop)</span>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={cookingInstructions}
                  onChange={(e) => setCookingInstructions(e.target.value)}
                  placeholder="e.g. kam teekha, pyaaz nahi"
                />
              </label>
              <label className="field">
                <span>Delivery instructions (for the delivery partner)</span>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={deliveryInstructions}
                  onChange={(e) => setDeliveryInstructions(e.target.value)}
                  placeholder="e.g. gate pe call karein, 2nd floor"
                />
              </label>
            </div>
          </section>

          {/* Payment */}
          <section className="card pad">
            {!liveFix && (
              <div className="card pad" style={{ background: '#ede9fe', marginBottom: 10 }} data-testid="location-required">
                <strong>📍 {locSearching ? 'Finding your exact location...' : 'Your location is needed to place the order'}</strong>
                <p className="small" style={{ margin: '4px 0 0' }}>
                  {locSearching
                    ? 'Please allow location if your browser asks. The delivery partner comes to where you are.'
                    : locDenied
                    ? 'Location is blocked for this site. Tap the lock icon next to the web address, set Location to Allow, then press Try again.'
                    : 'The delivery partner comes to where you are, and the delivery distance is measured from it. Switch on location and press Try again.'}
                </p>
                <p className="small" style={{ margin: '4px 0 0' }}>ಆರ್ಡರ್ ಮಾಡಲು ನಿಮ್ಮ ಲೊಕೇಶನ್ ಬೇಕು. ದಯವಿಟ್ಟು Allow ಒತ್ತಿ.</p>
                {!locSearching && <button type="button" className="btn btn-primary" style={{ marginTop: 8 }} onClick={() => setLocTick((t) => t + 1)}>Try again</button>}
              </div>
            )}
            {liveFix && (() => {
              const awayKm = selectedAddress?.lat != null && selectedAddress?.lng != null ? haversineKm(Number(selectedAddress.lat), Number(selectedAddress.lng), liveFix.lat, liveFix.lng) : 0;
              const far = awayKm > 0.3;
              return (
                <div className="card pad" style={{ background: far ? '#fff3e0' : '#e8f5e9', marginBottom: 10 }} data-testid="live-location-note">
                  <strong>📍 ಡೆಲಿವರಿ ದೂರ ಮತ್ತು ಶುಲ್ಕ ನಿಮ್ಮ ಫೋನ್‌ನ ಈಗಿನ ಸ್ಥಳದಿಂದ ಲೆಕ್ಕ ಹಾಕಲಾಗುತ್ತದೆ.</strong>
                  <p className="small" style={{ margin: '4px 0 0' }}>Delivery distance and fee are measured from your phone's current location, and the rider is sent there.</p>
                  {far && <p className="small" style={{ margin: '4px 0 0', color: '#b45309', fontWeight: 600 }}>You are {awayKm >= 1 ? `${awayKm.toFixed(1)} km` : `${Math.round(awayKm * 1000)} m`} away from the saved address. The order will come to where you are now.</p>}
                </div>
              );
            })()}
            <h3>Payment Method</h3>
            {multiShop && (
              <div className="card pad" style={{ background: '#ede9fe', marginBottom: 10 }}>
                <strong>{shopCount} shops · one delivery</strong>
                <p className="small" style={{ margin: '4px 0 0' }}>Delivery in about {etaCfg.base + etaCfg.perShop * shopCount} min. One rider brings everything once every shop has accepted. Cash on delivery for now. Delivery and handling are charged once.{!codAllowed ? ' Cash on delivery is not available for your account, so please order from one shop at a time.' : ''}</p>
              </div>
            )}
            <div className="stack-sm">
              {paymentMethods.map((m) => (
                <label key={m.key} className={`radio-card${payment === m.key ? ' selected' : ''}`}>
                  <input
                    type="radio"
                    name="payment"
                    checked={payment === m.key}
                    onChange={() => {
                      setPayment(m.key);
                      trackEvent('payment_method_selected', { method: m.key });
                    }}
                  />
                  <span>{m.label}</span>
                </label>
              ))}
            </div>
            {advanceDue > 0 && (
              <div className="card pad" style={{ background: '#e8f5e9', marginTop: 10 }} data-testid="cod-advance-note">
                <strong style={{ color: '#00796b' }}>ಮುಂಗಡ ಪಾವತಿ {rupees(advanceDue)} (ಉಳಿದ {rupees(codAdvance.rest)} ಡೆಲಿವರಿ ಸಮಯದಲ್ಲಿ ಕ್ಯಾಶ್)</strong>
                <p className="small" style={{ margin: '4px 0 0' }}>
                  ನಿಮ್ಮ ಹಣ ಸಂಪೂರ್ಣ ಸುರಕ್ಷಿತ. ತಪ್ಪುದಾರಿಗೆಳೆಯುವ (ನಕಲಿ) ಆರ್ಡರ್‌ಗಳಿಂದ ನಮ್ಮ ಹಣ ಮತ್ತು ಅಂಗಡಿಯವರ ಶ್ರಮ ಉಳಿಸಲು ನಾವು ಮುಂಗಡ ತೆಗೆದುಕೊಳ್ಳುತ್ತಿದ್ದೇವೆ. ಈ ಹಣ ನಿಮ್ಮ ಬಿಲ್‌ನಲ್ಲೇ ಸೇರುತ್ತದೆ. ಅಂಗಡಿ ಆರ್ಡರ್ ಒಪ್ಪದಿದ್ದರೆ ಅಥವಾ ವಸ್ತು ಇಲ್ಲದಿದ್ದರೆ ನಿಮ್ಮ ಮುಂಗಡ ಹಣ ವಾಲೆಟ್‌ಗೆ ಹಿಂತಿರುಗುತ್ತದೆ.
                </p>
              </div>
            )}
            {!codAllowed && (
              <p className="text-danger small" style={{ marginTop: 8 }}>
                ಕ್ಯಾಶ್ ಆನ್ ಡೆಲಿವರಿ ನಿಮ್ಮ ಖಾತೆಯಲ್ಲಿ ಸದ್ಯಕ್ಕೆ ಲಭ್ಯವಿಲ್ಲ (ಹಿಂದಿನ ರದ್ದಾದ ಆರ್ಡರ್‌ಗಳ ಕಾರಣದಿಂದ). ದಯವಿಟ್ಟು UPI ಮೂಲಕ ಪಾವತಿಸಿ.
              </p>
            )}
          </section>
        </div>

        {/* Bill */}
        <aside className="stack checkout-aside">
          {showWallet && wallet && (
            <section className="card pad wallet-use">
              <label className={`row gap-8 align-start${wallet.usable > 0 ? '' : ' disabled'}`}>
                <input
                  type="checkbox"
                  checked={useWallet && wallet.usable > 0}
                  disabled={wallet.usable <= 0}
                  onChange={(e) => setUseWallet(e.target.checked)}
                />
                <span>
                  <strong className="row gap-4">
                    <WalletIcon size={16} /> Use Wallet Balance
                  </strong>
                  <span className="small block">
                    {wallet.usable > 0
                      ? `Use ${rupees(wallet.usable, 2)} from wallet (Balance ${rupees(wallet.balance, 2)})`
                      : `Balance ${rupees(wallet.balance, 2)}`}
                  </span>
                  {wallet.usable <= 0 && wallet.reason && <span className="muted small block">{wallet.reason}</span>}
                  <span className="muted small block">Up to {Math.trunc(wallet.max_use_percent)}% of item total per order</span>
                </span>
              </label>
            </section>
          )}
          <section className="card pad">
            {/* Closed by default: only the full amount to pay shows. Tap to see every line (like Swiggy); To Pay always includes them all. */}
            <button type="button" className="bill-toggle" onClick={() => setBillOpen((o) => !o)} aria-expanded={billOpen} style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer' }}>
              <span>
                <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <b style={{ fontSize: 16 }}>To Pay</b>
                  {total != null && deliveryAvailable ? (
                    <>
                      {discount + promoDiscount > 0 && <s className="muted small">{rupees(total + discount + promoDiscount, 2)}</s>}
                      <b className="text-primary" style={{ fontSize: 20 }}>{rupees(total, 2)}</b>
                    </>
                  ) : <b>--</b>}
                </span>
                {total != null && deliveryAvailable && discount + promoDiscount > 0 && (
                  <span className="small cashback-text bold" style={{ display: 'block' }}>🎉 {rupees(discount + promoDiscount, 2)} saved on the total!</span>
                )}
                <span className="small text-primary bold" style={{ display: 'block' }}>{billOpen ? 'Hide bill' : 'View detailed bill'}</span>
              </span>
              <ChevronDown size={18} style={{ transform: billOpen ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }} />
            </button>
            {loadingCart && fresh.length === 0 ? (
              <div className="center-pad">
                <Spinner />
              </div>
            ) : (
              <>
                {rulesOn && feeInfo!.nudges.length > 0 && (
                  <button type="button" className="fee-nudge" onClick={() => navigate(-1)}>
                    <span className="fee-nudge-text">🎉 {feeInfo!.nudges[0].text}</span>
                    <span className="fee-nudge-save">Save ₹{Math.round(feeInfo!.nudges[0].saves)} · Add items</span>
                  </button>
                )}
                <BillRow label="Item total" value={rupees(subtotal, 2)} />
                {promoDiscount > 0 && <BillRow label={`Offer ${Math.round(promoInfo?.percent ?? 0)}% OFF`} value={`−${rupees(promoDiscount, 2)}`} accent />}
                {discount > 0 && <BillRow label={`Coupon discount (${previewCoupon?.code})`} value={`−${rupees(discount, 2)}`} accent />}
                {billOpen && (
                <>
                {fresh.map((i) =>
                  i.state === 'ok' && !hotelClosed ? (
                    <BillRow key={i.key} label={<>{`${i.displayName} × ${i.cartItem.quantity}`}{(i.cartItem.custom_note || i.cartItem.custom_photo_path) && <span className="muted small block">{i.cartItem.custom_note ? `✏️ ${i.cartItem.custom_note}` : ''}{i.cartItem.custom_note && i.cartItem.custom_photo_path ? ' · ' : ''}{i.cartItem.custom_photo_path ? '📷 Photo added' : ''}</span>}</>} value={rupees(i.totalPrice)} />
                  ) : (
                    <BillRow
                      key={i.key}
                      label={<span className="bill-unavailable">{`${i.displayName} × ${i.cartItem.quantity}`}</span>}
                      value={<span className="text-danger small">{hotelClosed ? 'Closed' : i.label}</span>}
                    />
                  ),
                )}
                <hr />
                {storeFee > 0 && <BillRow label={shopCount > 1 ? `Store fee (${shopCount} stores)` : 'Store fee'} value={rupees(storeFee)} />}
                <BillRow
                  label="Delivery Fee"
                  value={
                    loadingDelivery ? (
                      <span className="muted">Calculating...</span>
                    ) : !deliveryAvailable ? (
                      <span className="text-danger">Unavailable</span>
                    ) : deliveryOnly === 0 ? (
                      <span className="text-primary bold">FREE</span>
                    ) : deliveryOnly != null ? (
                      rupees(deliveryOnly)
                    ) : (
                      '--'
                    )
                  }
                />
                {/* Handling + platform fee sit under one "Fees & Other Charges" row; tap to see each (the To Pay total includes them) */}
                <FeesBreakdownRow handlingFee={handlingFee} platformFee={platformFee} />
                {walletApplied > 0 && <BillRow label="Wallet" value={`−${rupees(walletApplied, 2)}`} accent />}
                </>
                )}
                {cashback > 0 && <p className="small cashback-text bold">🎁 {rupees(cashback, 2)} cashback after delivery</p>}
              </>
            )}
          </section>
          <div className="checkout-cta">
            {bottomNotice && <p className="text-danger small bold">{bottomNotice}</p>}
            <WhatsAppOffersCheck checked={offersOn} onChange={(on) => { offersTouched.current = true; setOffersOn(on); }} />
            <button className="btn btn-primary btn-lg w-full" disabled={disabled} onClick={() => void onPlaceOrder()}>
              {placing || loadingDelivery ? (
                <>
                  <Spinner size={20} light /> {placing ? placingMsg : 'Loading Options...'}
                </>
              ) : hotelClosed ? (
                'Closed right now'
              ) : unavailable.length ? (
                'Remove unavailable items & continue'
              ) : !liveFix ? (
                locSearching ? 'Getting your location...' : 'Allow location to place order'
              ) : (
                advanceDue > 0
                  ? `Pay ${rupees(advanceDue)} advance & place order`
                  : `${payment === 'upi' ? 'Pay via UPI' : 'Confirm & Place Order'}${total != null ? ` • ${rupees(total)}` : ''}`
              )}
            </button>
          </div>
        </aside>
      </div>

      <Modal
        open={!!confirmPay}
        onClose={() => {
          const o = confirmPay;
          setConfirmPay(null);
          if (o) navigate(`/orders/${o.id}`, { replace: true });
        }}
        title="Amount to pay"
      >
        {confirmPay && (
          <div className="stack-sm center-col">
            <p className="center">
              Your order {confirmPay.order_number} is placed. The final amount to pay is{' '}
              <strong>{rupees(confirmPay.total_amount, 2)}</strong>.
            </p>
            <button
              className="btn btn-primary btn-lg w-full"
              onClick={async () => {
                const o = confirmPay;
                setConfirmPay(null);
                setPlacing(true);
                try {
                  await runUpiPayment(o.id, o.order_number || o.id);
                } catch (e) {
                  toast(errorMessage(e, 'Could not start payment. Please try again.'));
                  navigate(`/orders/${o.id}`, { replace: true });
                } finally {
                  setPlacing(false);
                }
              }}
            >
              Pay {rupees(confirmPay.total_amount, 2)} via UPI
            </button>
          </div>
        )}
      </Modal>

      {showAddAddress && (
        <AddressPickerModal
          open
          onClose={() => setShowAddAddress(false)}
          onSaved={(a) => {
            setShowAddAddress(false);
            void loadAddresses(a.id ?? null);
            useSession.getState().setHasSavedAddress(true);
          }}
        />
      )}
    </div>
  );
}
