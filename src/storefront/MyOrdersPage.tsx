import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CenterSpinner, ErrorCard } from '../components/ui';
import { indiaTime, rupees } from './format';
import { useSession } from '../store/session';
import { getMenuItems, getMyWebsiteOrders, getWebsiteOrder, type WebsiteOrder } from './api';
import { useNavigate } from 'react-router-dom';
import { toast } from '../components/ui';
import { useSfCart } from './cart';
import { linesFromMenu } from './handoff';
import { PointsLink } from './OffersUi';
import SfLogin from './SfLogin';
import { SfHeader, SfPage, useStorefront } from './StorefrontApp';
import { useMyTable } from './table';
import { tableBill } from './tableInfo';

export default function MyOrdersPage() {
  const sf = useStorefront();
  const isLoggedIn = useSession((s) => s.isLoggedIn);
  const userId = useSession((s) => s.userId);
  const [orders, setOrders] = useState<WebsiteOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const table = useMyTable();
  const bill = table && orders ? tableBill(orders, table.name, Date.now()) : null;
  const [again, setAgain] = useState<string | null>(null);
  // the same items again, at today's prices; what is gone is left out
  const orderAgain = async (o: WebsiteOrder) => {
    setAgain(o.id);
    try {
      const full = await getWebsiteOrder(o.id);
      const menu = await getMenuItems(sf.id, (full?.order_items ?? []).map((l) => l.product_id).filter(Boolean));
      const lines = linesFromMenu(menu, { l: (full?.order_items ?? []).filter((l) => l.product_id).map((l) => [l.product_id, l.variant_id ?? null, Math.min(Math.max(Math.round(l.quantity), 1), 50)]) });
      if (lines.length === 0) return toast('These items are not on the website any more.');
      useSfCart.getState().useStorefront(sf.id);
      useSfCart.getState().replace(lines, '');
      if (lines.length < (full?.order_items.length ?? 0)) toast('Some items are not available any more.');
      navigate('/checkout');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setAgain(null);
    }
  };

  useEffect(() => {
    if (!isLoggedIn || !userId) return;
    getMyWebsiteOrders(sf.id, userId).then(setOrders).catch((e: Error) => setError(e.message));
  }, [isLoggedIn, userId, sf.id]);

  return (
    <>
      <SfHeader title="My orders" back="/" />
      <SfPage>
        {!isLoggedIn ? (
          <SfLogin onDone={() => undefined} />
        ) : error ? (
          <ErrorCard message={error} />
        ) : orders === null ? (
          <CenterSpinner />
        ) : orders.length === 0 ? (
          <p className="sf-muted">No orders from this website yet.</p>
        ) : (
          <>
          {table && bill && bill.count > 0 && (
            <div className="sf-card">
              <h3>Your bill at {table.name}</h3>
              <div className="sf-line">
                <b>To pay at the counter</b>
                <b>{rupees(bill.due, 2)}</b>
              </div>
              {bill.paid > 0 && (
                <div className="sf-line">
                  <span>Already paid by UPI</span>
                  <span>{rupees(bill.paid, 2)}</span>
                </div>
              )}
            </div>
          )}
          <PointsLink />
          {orders.map((o) => (
            <div key={o.id}>
            <Link to={`/order/${o.id}`} className="sf-card sf-order-row">
              <span>
                <b>#{o.order_number}</b>
                <br />
                <span className="sf-muted sf-small">{o.table_name ? `${o.table_name} • ` : ''}{indiaTime(o.created_at)}</span>
              </span>
              <span>
                {rupees(o.advance_total ?? o.total_amount, 2)}
                <br />
                <span className="sf-muted sf-small">{o.table_check === 'waiting' && o.status === 'pending' ? 'the staff come to your table' : o.table_name && o.status === 'delivered' ? 'served' : o.fulfilment === 'pickup' && o.status === 'delivered' ? 'collected' : o.status.replace(/_/g, ' ')}</span>
              </span>
            </Link>
            {['delivered', 'cancelled', 'rejected'].includes(o.status) && sf.accepting_orders && (
              <button className="sf-link-btn sf-again" disabled={again !== null} onClick={() => orderAgain(o)}>
                {again === o.id ? 'Adding…' : 'Order again'}
              </button>
            )}
            </div>
          ))}
          </>
        )}
      </SfPage>
    </>
  );
}
