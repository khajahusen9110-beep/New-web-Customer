import { createRazorpayOrder, syncRazorpayPayment, verifyRazorpayPayment } from '../lib/repository';
import { openUpiCheckout } from '../lib/razorpay';

/**
 * Opens the UPI payment for a website order (or its Cash on Delivery advance) and checks the result with the server.
 * Returns true once the server says the order is paid, otherwise a message to show.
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
