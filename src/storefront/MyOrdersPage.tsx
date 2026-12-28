import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CenterSpinner, ErrorCard } from '../components/ui';
import { rupees, shortDateTime } from '../lib/utils';
import { useSession } from '../store/session';
import { getMyWebsiteOrders, type WebsiteOrder } from './api';
import SfLogin from './SfLogin';
import { SfHeader, SfPage, useStorefront } from './StorefrontApp';

export default function MyOrdersPage() {
  const sf = useStorefront();
  const isLoggedIn = useSession((s) => s.isLoggedIn);
  const userId = useSession((s) => s.userId);
  const [orders, setOrders] = useState<WebsiteOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);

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
          orders.map((o) => (
            <Link key={o.id} to={`/order/${o.id}`} className="sf-card sf-order-row">
              <span>
                <b>#{o.order_number}</b>
                <br />
                <span className="sf-muted sf-small">{shortDateTime(o.created_at)}</span>
              </span>
              <span>
                {rupees(o.advance_total ?? o.total_amount, 2)}
                <br />
                <span className="sf-muted sf-small">{o.fulfilment === 'pickup' && o.status === 'delivered' ? 'collected' : o.status.replace(/_/g, ' ')}</span>
              </span>
            </Link>
          ))
        )}
      </SfPage>
    </>
  );
}
