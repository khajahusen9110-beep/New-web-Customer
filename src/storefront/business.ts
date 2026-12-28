import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/utils';

// The bill of a delivered website order, and the customer's return or refund request. The shop decides and gives the money back itself.

export interface BillLine { name: string; hsn?: string | null; qty: number; rate: number; amount: number; discount: number; taxable: number; gst_rate: number; cgst: number; sgst: number }
export interface Bill {
  invoice_no: string;
  issued_on: string;
  gst: boolean;
  order_number: string;
  order_date: string;
  seller: { name: string; shop: string; address: string | null; gstin: string | null; state_code: string | null };
  buyer: { name: string; address: string | null };
  lines: BillLine[];
  taxable: number;
  cgst: number;
  sgst: number;
  tax: number;
  prices_include_tax: boolean;
  total: number;
  payment: string;
  paid: boolean;
}
export type ReturnKind = 'return' | 'refund' | 'replace';
export interface ReturnRequest { id: string; kind: ReturnKind; reason: string; status: 'requested' | 'approved' | 'rejected' | 'refunded'; vendor_note: string | null; refund_amount: number | null; refund_method: string | null; on: string }

export async function getBill(orderId: string): Promise<Bill> {
  const { data, error } = await supabase.rpc('customer_get_bill', { p_order_id: orderId });
  if (error) throw new Error(errorMessage(error, 'Could not load the bill.'));
  return data as Bill;
}

export async function getReturn(orderId: string): Promise<ReturnRequest | null> {
  const { data, error } = await supabase.rpc('customer_get_return', { p_order_id: orderId });
  if (error) return null;
  return (data as ReturnRequest | null) ?? null;
}

export async function requestReturn(orderId: string, kind: ReturnKind, reason: string): Promise<ReturnRequest> {
  const { data, error } = await supabase.rpc('customer_request_return', { p_order_id: orderId, p_kind: kind, p_reason: reason.trim() });
  if (error) throw new Error(errorMessage(error, 'Could not send your request.'));
  return data as ReturnRequest;
}

/** Returns can be asked for in the 48 hours after delivery (the server checks again). */
export const canAskReturn = (deliveredAt: string | null | undefined, now = Date.now()) => !!deliveredAt && now - Date.parse(deliveredAt) < 48 * 3_600_000;

export const RETURN_STATUS: Record<ReturnRequest['status'], string> = {
  requested: 'Sent to the shop. You will see its answer here.',
  approved: 'The shop accepted your request.',
  rejected: 'The shop declined your request.',
  refunded: 'Done.',
};
export const refundText = (r: ReturnRequest) =>
  r.status === 'refunded' && r.refund_method
    ? r.refund_method === 'replaced'
      ? 'The shop replaced the item.'
      : `₹${Number(r.refund_amount ?? 0).toLocaleString('en-IN')} returned by ${r.refund_method === 'upi' ? 'UPI' : r.refund_method === 'cash' ? 'cash' : 'points'}.`
    : null;
