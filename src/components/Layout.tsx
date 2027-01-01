import { Suspense } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { CenterSpinner } from './ui';
import { PlusCircle, ReceiptText, ShoppingCart, Store, Tag, User } from 'lucide-react';
import { useCart, cartCount } from '../store/cart';
import { OfferRibbon } from './OfferBanner';
import { CityClosedBanner } from './CityClosedBanner';
import { AppTour } from './AppTour';
import { useSections } from '../lib/useSections';

const TABS = [
  { to: '/', label: 'Home', Icon: Store, end: true },
  { to: '/cart', label: 'Cart', Icon: ShoppingCart, end: false },
  { to: '/orders', label: 'Orders', Icon: ReceiptText, end: false },
  { to: '/profile', label: 'Profile', Icon: User, end: false },
];

/** City Admin turned Food and Stores off: no Cart or Orders tab, posting instead (past orders stay under Profile). */
const MARKET_TABS = [
  { to: '/', label: 'Home', Icon: Store, end: true },
  { to: '/market/sell?auto=1', label: 'Post ad', Icon: PlusCircle, end: true },
  { to: '/market/sell', label: 'My ads', Icon: Tag, end: true },
  { to: '/profile', label: 'Profile', Icon: User, end: false },
];

/** The tabs for this city: a cart that still holds items keeps the Cart tab. */
function useTabs() {
  const { shopping } = useSections();
  const count = useCart((s) => cartCount(s.groceryCart) + cartCount(s.hotelCart));
  return { tabs: shopping || count > 0 ? TABS : MARKET_TABS, shopping };
}

function CartBadge() {
  const count = useCart((s) => cartCount(s.groceryCart) + cartCount(s.hotelCart));
  return count > 0 ? <span className="badge">{count}</span> : null;
}

/** Shell for the four top-level tabs: bottom bar on phones, top bar on desktop. */
export function TabLayout() {
  const { tabs: TABS, shopping } = useTabs();
  return (
    <div className="tab-layout">
      <nav className="desktop-nav">
        <div className="desktop-nav-inner">
          <NavLink to="/" className="brand">
            <img src="/icon-192.png" alt="" />
            <span>Sndmart</span>
          </NavLink>
          <div className="desktop-links">
            {TABS.map(({ to, label, Icon, end }) => (
              <NavLink key={to} to={to} end={end} className="desktop-link">
                <span className="icon-wrap">
                  <Icon size={18} />
                  {to === '/cart' && <CartBadge />}
                </span>
                {label}
              </NavLink>
            ))}
          </div>
        </div>
      </nav>
      <main className="tab-content">
        <AppTour />
        {/* the closed notice and the offer ribbon are about orders and delivery */}
        {shopping && <CityClosedBanner />}
        {shopping && <OfferRibbon />}
        <Suspense fallback={<CenterSpinner />}>
          <Outlet />
        </Suspense>
      </main>
      <nav className="bottom-nav">
        {TABS.map(({ to, label, Icon, end }) => (
          <NavLink key={to} to={to} end={end} className="bottom-link">
            <span className="icon-wrap">
              <Icon size={22} />
              {to === '/cart' && <CartBadge />}
            </span>
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

/** Shell for detail pages (no tab bar). */
export function PlainLayout() {
  const { shopping } = useSections();
  return (
    <main className="plain-content">
      {shopping && <CityClosedBanner />}
      {shopping && <OfferRibbon />}
      <Suspense fallback={<CenterSpinner />}>
          <Outlet />
        </Suspense>
    </main>
  );
}
