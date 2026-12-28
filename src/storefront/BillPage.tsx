import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CenterSpinner, ErrorCard } from '../components/ui';
import { useSession } from '../store/session';
import { rupees } from './format';
import { getBill, type Bill } from './business';
import SfLogin from './SfLogin';
import { SfHeader, SfPage } from './StorefrontApp';

/** The bill (GST tax invoice when the shop has a GSTIN) of a delivered order, ready to print or save as PDF. */
export default function BillPage() {
  const { id = '' } = useParams();
  const isLoggedIn = useSession((s) => s.isLoggedIn);
  const [bill, setBill] = useState<Bill | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (isLoggedIn) getBill(id).then(setBill).catch((e: Error) => setError(e.message));
  }, [id, isLoggedIn]);
  return (
    <>
      <SfHeader title="Bill" back={`/order/${id}`} />
      <SfPage>
        {!isLoggedIn ? (
          <SfLogin onDone={() => undefined} />
        ) : error ? (
          <ErrorCard message={error} />
        ) : !bill ? (
          <CenterSpinner />
        ) : (
          <div className="sf-card sf-bill">
            <h2>{bill.gst ? 'Tax invoice' : 'Bill'}</h2>
            <p className="sf-tight">
              <b>{bill.seller.name}</b>
              {bill.seller.name !== bill.seller.shop ? ` (${bill.seller.shop})` : ''}
              {bill.seller.address ? <><br />{bill.seller.address}</> : null}
              {bill.seller.gstin ? <><br />GSTIN {bill.seller.gstin}</> : null}
            </p>
            <p className="sf-tight sf-small">
              Bill no <b>{bill.invoice_no}</b> • {bill.issued_on} • Order #{bill.order_number}
              <br />
              To: {bill.buyer.name}
              {bill.buyer.address ? `, ${bill.buyer.address}` : ''}
            </p>
            <table className="sf-bill-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Qty</th>
                  <th>Amount</th>
                  {bill.gst && <th>GST</th>}
                </tr>
              </thead>
              <tbody>
                {bill.lines.map((l, i) => (
                  <tr key={i}>
                    <td>
                      {l.name}
                      {l.hsn ? <span className="sf-muted sf-small"> HSN {l.hsn}</span> : null}
                      {l.discount > 0 ? <div className="sf-muted sf-small">less {rupees(l.discount, 2)}</div> : null}
                    </td>
                    <td>{l.qty}</td>
                    <td>{rupees(l.amount - l.discount, 2)}</td>
                    {bill.gst && <td>{l.gst_rate}%</td>}
                  </tr>
                ))}
              </tbody>
            </table>
            {bill.gst && (
              <p className="sf-small sf-tight">
                Taxable value {rupees(bill.taxable, 2)} • CGST {rupees(bill.cgst, 2)} • SGST {rupees(bill.sgst, 2)}
                {bill.prices_include_tax ? ' (included in the prices)' : ''}
              </p>
            )}
            <div className="sf-line">
              <b>Total</b>
              <b>{rupees(bill.total, 2)}</b>
            </div>
            <p className="sf-muted sf-small">
              {bill.payment === 'cash' ? 'Cash' : 'UPI'}
              {bill.paid ? ', paid' : ''}
            </p>
            <button className="sf-btn sf-noprint" onClick={() => window.print()}>
              Print or save as PDF
            </button>
          </div>
        )}
        <Link to={`/order/${id}`} className="sf-link-btn sf-noprint">
          Back to the order
        </Link>
      </SfPage>
    </>
  );
}
