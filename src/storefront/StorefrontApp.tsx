import { createContext, lazy, Suspense, useContext, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { useSession } from '../store/session';
import { CenterSpinner, ToastHost } from '../components/ui';
import { getStorefront, type Storefront } from './api';
import { cartCount, useSfCart } from './cart';
import MenuPage from './MenuPage';
import './storefront.css';

const CheckoutPage = lazy(() => import('./CheckoutPage'));
const OrderPage = lazy(() => import('./OrderPage'));
const MyOrdersPage = lazy(() => import('./MyOrdersPage'));
const PosterPage = lazy(() => import('./PosterPage'));

export const SNDMART_APP_URL = 'https://play.google.com/store/apps/details?id=in.sndmart.app';

const StorefrontContext = createContext<Storefront | null>(null);
/** The website being shown (always set inside StorefrontApp's routes). */
export function useStorefront(): Storefront {
  const sf = useContext(StorefrontContext);
  if (!sf) throw new Error('useStorefront outside StorefrontApp');
  return sf;
}

/** Keeps the shared session store in step with the Supabase login (same as the main app, without its extras). */
function useStorefrontAuth() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const s = useSession.getState();
      if (!data.session) {
        if (s.isLoggedIn) s.logout();
      } else if (s.userId !== data.session.user.id) {
        s.saveSession({
          userId: data.session.user.id,
          email: data.session.user.email ?? null,
          phone: data.session.user.phone ? `+${data.session.user.phone.replace(/^\+/, '')}` : null,
        });
      }
      setReady(true);
    });
  }, []);
  return ready;
}

function PoweredBySndmart() {
  return (
    <footer className="sf-badge">
      <span>
        Powered by <b>Sndmart</b>
      </span>
      <a href={SNDMART_APP_URL} target="_blank" rel="noopener noreferrer">
        Get the Sndmart app
      </a>
    </footer>
  );
}

export function SfHeader({ title, back }: { title?: string; back?: string }) {
  const sf = useStorefront();
  const count = useSfCart((s) => cartCount(s.lines));
  return (
    <header className="sf-header">
      {back ? (
        <Link to={back} className="sf-back" aria-label="Back">
          ‹
        </Link>
      ) : sf.vendor.logo_url ? (
        <img src={sf.vendor.logo_url} alt="" className="sf-logo" />
      ) : null}
      <Link to="/" className="sf-title">
        {title ?? sf.vendor.name}
      </Link>
      <Link to="/orders" className="sf-link">
        My orders
      </Link>
      {count > 0 && (
        <Link to="/checkout" className="sf-cart" aria-label="Cart">
          <ShoppingBag size={18} />
          <span>{count}</span>
        </Link>
      )}
    </header>
  );
}

export function SfPage({ children }: { children: ReactNode }) {
  return <div className="sf-page">{children}</div>;
}

export default function StorefrontApp({ storefrontKey }: { storefrontKey: string }) {
  const authReady = useStorefrontAuth();
  const [sf, setSf] = useState<Storefront | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getStorefront(storefrontKey)
      .then((s) => alive && setSf(s))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [storefrontKey]);

  useEffect(() => {
    if (!sf) return;
    useSfCart.getState().useStorefront(sf.id);
    document.title = sf.seo_title || `${sf.vendor.name} - order online`;
    const meta = document.querySelector('meta[name="description"]');
    meta?.setAttribute('content', sf.seo_description || `Order from ${sf.vendor.name} directly${sf.tagline ? `: ${sf.tagline}` : ''}. Delivered by Sndmart.`);
  }, [sf]);

  const style = useMemo(() => ({ '--sf-primary': sf?.theme?.primary_color || '#e23744' }) as CSSProperties, [sf]);

  if (!isSupabaseConfigured) return <div className="sf-empty">This website is not set up yet.</div>;
  if (error) return <div className="sf-empty">{error}</div>;
  if (sf === undefined || !authReady) return <CenterSpinner />;
  if (sf === null)
    return (
      <div className="sf-empty">
        <h2>Website not found</h2>
        <p>This website is not open right now.</p>
        <PoweredBySndmart />
      </div>
    );

  return (
    <StorefrontContext.Provider value={sf}>
      <div className="sf" style={style}>
        <Suspense fallback={<CenterSpinner />}>
          <Routes>
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/order/:id" element={<OrderPage />} />
            <Route path="/orders" element={<MyOrdersPage />} />
            <Route path="/poster" element={<PosterPage />} />
            <Route path="*" element={<MenuPage />} />
          </Routes>
        </Suspense>
        {sf.badge_enabled && <PoweredBySndmart />}
        <ToastHost />
      </div>
    </StorefrontContext.Provider>
  );
}
