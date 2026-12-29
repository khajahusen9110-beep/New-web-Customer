import { createRazorpayOrder, syncRazorpayPayment, verifyRazorpayPayment } from '../lib/repository';
import { openUpiCheckout } from '../lib/razorpay';
import { PAID_PARAM, shopPayUrl } from './payHome';

/**
 * Opens the UPI payment for a website order (or its Cash on Delivery advance) and checks the result with the server.
 * Returns true once the server says the order is paid, otherwise a message to show.
 * On <shop>.sndmart.in the payment opens on sndmart.in/pay instead (see payHome.ts); the page is left and nothing is returned.
 */
export async function payWebsiteOrder(p: {
  orderId: string;
  orderNumber: string;
  phone: string | null;
  email: string | null;
  onStep?: (text: string) => void;
}): Promise<true | string> {
  p.onStep?.('Opening UPI payment…');
  const rp = await createRazorpayOrder(p.orderId);
  const payUrl = shopPayUrl(window.location.hostname, { orderId: p.orderId, orderNumber: p.orderNumber, razorpayOrderId: rp.razorpayOrderId, keyId: rp.keyId, phone: p.phone });
  if (payUrl) {
    // "back" from the payment opens the order, not the checkout; a page kept by the browser is loaded again
    window.history.replaceState(null, '', `/order/${p.orderId}?${PAID_PARAM}=1`);
    window.addEventListener('pageshow', (e) => e.persisted && window.location.reload(), { once: true });
    window.location.assign(payUrl);
    return new Promise<never>(() => {});
  }
  const result = await openUpiCheckout({ order: rp, orderNumber: p.orderNumber, phone: p.phone, email: p.email });
  if (result.kind === 'success') {
    p.onStep?.('Checking payment…');
    await verifyRazorpayPayment({ orderId: p.orderId, razorpayOrderId: result.orderId, razorpayPaymentId: result.paymentId, razorpaySignature: result.signature });
  }
  // Ask Razorpay as well: the payment may have gone through even if the window was closed.
  const status = await syncRazorpayPayment(p.orderId);
  if (status === 'paid' || result.kind === 'success') return true;
  return result.kind === 'error' ? result.message : 'Payment not finished. You can pay from the order page.';
}
