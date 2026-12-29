import { createContext, lazy, Suspense, useContext, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Home, ReceiptText, Search, ShoppingBag } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { useSession } from '../store/session';
import { CenterSpinner, ErrorCard, ToastHost } from '../components/ui';
import { rupees } from './format';
import { getMenuItems, getStorefrontPreview, type Storefront, type WebsiteDesign } from './api';
import { safeBranches } from './branchSites';
import { cartCount, cartSubtotal, useSfCart } from './cart';
import { currentPreviewToken, isOwnDomain, slugFromKey } from './detect';
import { handoffUrl, linesFromMenu, needsHomeAddress, readHandoff, type HandoffLine } from './handoff';
import MenuPage from './MenuPage';
import { Pic } from './Pic';
import { buildTheme, type Theme } from './theme';
import { trackVisit } from './track';
import { getCartCopy, saveCartCopy, useExtras } from './marketing';
import AiHelper from './AiHelper';
import Branches from './Branches';
import OfferFollow from './OfferFollow';
import { hasKannada, useLang, type Translations } from './language';
import { useMenuStore } from './menuStore';
import { takeEarly, type OpenAnswer } from './open';
import { useCompare } from './compare';
import { useTable } from './table';
import TableBar from './TableBar';
import 'virtual:storefront-base.css';
import './storefront.css';

const CheckoutPage = lazy(() => import('./CheckoutPage'));
const OrderPage = lazy(() => import('./OrderPage'));
const MyOrdersPage = lazy(() => import('./MyOrdersPage'));
const PosterPage = lazy(() => import('./PosterPage'));
const ProductPage = lazy(() => import('./ProductPage'));
const AccountPage = lazy(() => import('./AccountPage'));
const BillPage = lazy(() => import('./BillPage'));
const ComparePage = lazy(() => import('./ComparePage'));

export const SNDMART_APP_URL = 'https://play.google.com/store/apps/details?id=in.sndmart.app';

const StorefrontContext = createContext<Storefront | null>(null);
const PreviewContext = createContext<string | null>(null);
/** The website being shown (always set inside StorefrontApp's routes). */
export function useStorefront(): Storefront {
  const sf = useContext(StorefrontContext);
  if (!sf) throw new Error('useStorefront outside StorefrontApp');
  return sf;
}
/** The secret preview token when the hotel is looking at its draft, else null. */
export function usePreviewToken(): string | null {
  return useContext(PreviewContext);
}
/** "hotel" or "shop", for sentences the customer reads. */
export const sellerWord = (sf: Storefront) => (sf.kind === 'shop' ? 'shop' : 'hotel');
/** Who brings the order: the seller itself, or a Sndmart rider. */
export const deliveredByText = (sf: Storefront) => (sf.delivery_by === 'vendor' ? `Delivered by ${sf.vendor.name}.` : 'Delivered by Sndmart riders.');
/** Ordering is off in preview (the hotel is only looking) and when the website is not taking orders. */
export function useCanOrder(): boolean {
  const sf = useStorefront();
  return sf.accepting_orders && !sf.preview;
}
export const canPickup = (sf: Storefront) => sf.fulfilment?.pickup === true;
export const canDeliver = (sf: Storefront) => sf.fulfilment?.delivery !== false;

const FONTS: Record<WebsiteDesign['font'], { family: string; google?: string }> = {
  system: { family: 'inherit' },
  poppins: { family: "'Poppins', sans-serif", google: 'Poppins:wght@400;600;800' },
  playfair: { family: "'Playfair Display', serif", google: 'Playfair+Display:wght@400;700;900' },
  lora: { family: "'Lora', serif", google: 'Lora:wght@400;600;700' },
  montserrat: { family: "'Montserrat', sans-serif", google: 'Montserrat:wght@400;600;800' },
  nunito: { family: "'Nunito', sans-serif", google: 'Nunito:wght@400;700;800' },
};
const RADIUS: Record<WebsiteDesign['button_style'], string> = { rounded: '12px', pill: '999px', square: '4px' };

/** " sf-cards-shadow sf-header-brand ...": the CSS has one rule set per choice, anything unknown does nothing. */
const lookClasses = (look?: Record<string, string>) =>
  Object.entries(look ?? {})
    .filter(([k, v]) => /^[a-z_]+$/.test(k) && /^[a-z]+$/.test(v))
    .map(([k, v]) => ` sf-${k.replace('_', '-')}-${v}`)
    .join('');

/** When the customer last left this own domain for the checkout (0 = never). */
const readLeft = () => {
  try {
    return Number(localStorage.getItem('sf-left')) || 0;
  } catch {
    return 0;
  }
};
const writeLeft = (t: number) => {
  try {
    if (t) localStorage.setItem('sf-left', String(t));
    else localStorage.removeItem('sf-left');
  } catch {
    // private mode: the cart simply stays
  }
};

/** CSS variables for the website's colours, font and button shape. */
function designStyle(sf: Storefront | null | undefined, theme: Theme): CSSProperties {
  return {
    '--sf-primary': theme.primary,
    '--sf-on-primary': theme.onPrimary,
    '--sf-primary-text': theme.primaryText,
    '--sf-accent': theme.accent,
    '--sf-bg': theme.background,
    '--sf-text': theme.text,
    '--sf-muted': theme.muted,
    '--sf-surface': theme.surface,
    '--sf-line': theme.line,
    '--sf-radius': RADIUS[sf?.design?.button_style ?? 'rounded'] ?? '12px',
    fontFamily: FONTS[sf?.design?.font ?? 'system']?.family ?? 'inherit',
  } as CSSProperties;
}

/** Loads the website's Google font once. */
function useWebsiteFont(font: WebsiteDesign['font'] | undefined) {
  useEffect(() => {
    const g = font ? FONTS[font]?.google : undefined;
    if (!g) return;
    const id = `sf-font-${font}`;
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${g}&display=swap`;
    document.head.appendChild(link);
  }, [font]);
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

/** A signed-in customer's cart is kept on the server too: it comes back on another phone, and the shop sees what was left behind. */
function useCartCopy(storefrontId: string | null, isLoggedIn: boolean) {
  const lines = useSfCart((s) => s.lines);
  const cartFor = useSfCart((s) => s.storefrontId);
  const [restored, setRestored] = useState<string | null>(null);
  // an empty cart on this phone: bring back the one left on another phone
  useEffect(() => {
    if (!storefrontId || !isLoggedIn || restored === storefrontId) return;
    setRestored(storefrontId);
    if (useSfCart.getState().lines.length > 0) return;
    getCartCopy(storefrontId).then((copy) => {
      if (!copy?.length || useSfCart.getState().lines.length > 0) return;
      getMenuItems(storefrontId, copy.map((c) => c.product_id))
        .then((menu) => {
          const back = linesFromMenu(menu, { l: copy.map((c): HandoffLine => [c.product_id, c.variant_id || null, Math.min(Math.max(Math.round(Number(c.quantity) || 1), 1), 50)]) });
          if (back.length && useSfCart.getState().lines.length === 0) useSfCart.getState().replace(back, useSfCart.getState().coupon);
        })
        .catch(() => undefined);
    });
  }, [storefrontId, isLoggedIn, restored]);
  useEffect(() => {
    if (!storefrontId || !isLoggedIn || restored !== storefrontId || cartFor !== storefrontId) return;
    const t = setTimeout(() => {
      saveCartCopy(storefrontId, lines.map((l) => ({ product_id: l.productId, variant_id: l.variantId, quantity: l.quantity }))).catch(() => undefined);
    }, 3000);
    return () => clearTimeout(t);
  }, [storefrontId, isLoggedIn, restored, cartFor, lines]);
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

function LangSwitch() {
  const { lang, has, setLang } = useLang();
  if (!has) return null;
  return (
    <button className="sf-link sf-lang" onClick={() => setLang(lang === 'kn' ? 'en' : 'kn')} aria-label={lang === 'kn' ? 'Show in English' : 'ಕನ್ನಡದಲ್ಲಿ ತೋರಿಸಿ'}>
      {lang === 'kn' ? 'English' : 'ಕನ್ನಡ'}
    </button>
  );
}

function CompareLink() {
  const n = useCompare((c) => c.ids.length);
  if (n < 2) return null;
  return <Link to="/compare" className="sf-link">Compare ({n})</Link>;
}

export function SfHeader({ title, back }: { title?: string; back?: string }) {
  const sf = useStorefront();
  const count = useSfCart((s) => cartCount(s.lines));
  const { pathname } = useLocation();
  return (
    <header className="sf-header">
      {back ? (
        <Link to={back} className="sf-back" aria-label="Back">
          ‹
        </Link>
      ) : sf.vendor.logo_url ? (
        <Pic src={sf.vendor.logo_url} width={80} className="sf-logo" now />
      ) : null}
      <Link to="/" className="sf-title">
        {title ?? sf.vendor.name}
      </Link>
      <LangSwitch />
      <CompareLink />
      <Link to="/orders" className="sf-link">
        My orders
      </Link>
      {!sf.preview && (
        <Link to="/account" className="sf-link">
          Account
        </Link>
      )}
      {count > 0 && !sf.preview && !pathname.startsWith('/checkout') && (
        <Link to="/checkout" className="sf-cart" aria-label="Cart">
          <ShoppingBag size={18} />
          <span>{count}</span>
        </Link>
      )}
    </header>
  );
}

export function SfPage({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return <div className={`sf-page${wide ? ' sf-wide' : ''}`}>{children}</div>;
}

/** "2 items • ₹340  Checkout": above the tabs while there is something in the cart. */
export function CartBar() {
  const lines = useSfCart((s) => s.lines);
  const canOrder = useCanOrder();
  const n = cartCount(lines);
  if (!canOrder || n === 0) return null;
  return (
    <Link to="/checkout" className="sf-cartbar">
      <span>
        {n} item{n > 1 ? 's' : ''} • {rupees(cartSubtotal(lines))}
      </span>
      <b>Checkout ›</b>
    </Link>
  );
}

/** Phones: the four places a customer goes to, always under the thumb. Hidden on the checkout and on wide screens. */
function BottomBar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const sf = useStorefront();
  const count = useSfCart((s) => cartCount(s.lines));
  if (pathname.startsWith('/checkout') || pathname.startsWith('/poster')) return null;
  const home = !pathname.startsWith('/order') && !pathname.startsWith('/item/');
  const go = (id: string | null) => {
    const show = () => {
      if (!id) return window.scrollTo({ top: 0, behavior: 'smooth' });
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
      if (id === 'sf-menu') document.getElementById('sf-search')?.focus({ preventScroll: true });
    };
    if (home) return show();
    navigate('/');
    setTimeout(show, 350);
  };
  return (
    <nav className="sf-tabs" aria-label="Main">
      <button className={home ? 'on' : ''} onClick={() => go(null)}>
        <Home size={21} />
        <span>Home</span>
      </button>
      <button onClick={() => go('sf-menu')}>
        <Search size={21} />
        <span>{sf.kind === 'shop' ? 'Products' : 'Menu'}</span>
      </button>
      <button onClick={() => navigate('/checkout')}>
        <span className="sf-tab-icon">
          <ShoppingBag size={21} />
          {count > 0 && <i>{count}</i>}
        </span>
        <span>Cart</span>
      </button>
      <button className={pathname.startsWith('/order') ? 'on' : ''} onClick={() => navigate('/orders')}>
        <ReceiptText size={21} />
        <span>Orders</span>
      </button>
    </nav>
  );
}

export default function StorefrontApp({ storefrontKey }: { storefrontKey: string }) {
  const authReady = useStorefrontAuth();
  const [answer, setAnswer] = useState<Pick<OpenAnswer, 'site' | 'branches' | 'offers_on' | 'ai_chat'> | null | undefined>(undefined);
  const sf = answer?.site ?? (answer as null | undefined);
  const [error, setError] = useState<string | null>(null);
  const previewToken = useMemo(() => currentPreviewToken(), []);
  const previewSlug = slugFromKey(storefrontKey);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      if (previewToken && previewSlug) {
        // the vendor looks at the draft: read past every copy, the menu follows on the page
        const site = await getStorefrontPreview(previewSlug, previewToken);
        if (!alive) return;
        setAnswer(site && { site, branches: null, offers_on: false, ai_chat: false });
        if (site) supabase.rpc('get_storefront_translations', { p_storefront_id: site.id }, { get: true }).then(({ data }) => { if (alive) useLang.getState().put(hasKannada(data as Translations | null), data as Translations | null); }, () => undefined);
        return;
      }
      const a = await takeEarly(storefrontKey);
      if (!alive) return;
      if (a) {
        useMenuStore.getState().put(a.site.id, null, a.menu);
        useExtras.getState().put(a.site.id, a.extras, a.bulk);
        useLang.getState().put(a.has_kn, a.tr);
      }
      setAnswer(a);
    };
    load().catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [storefrontKey, previewToken, previewSlug]);

  // a cart that comes from the vendor's own domain is put in place before the checkout is shown
  const [arriving, setArriving] = useState(() => readHandoff(window.location.hash) !== null);
  useEffect(() => {
    if (!sf || !arriving) return;
    const h = readHandoff(window.location.hash);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    if (!h) return setArriving(false);
    useSfCart.getState().useStorefront(sf.id);
    getMenuItems(sf.id, h.l.map((x) => x[0]))
      .then((menu) => useSfCart.getState().replace(linesFromMenu(menu, h), h.c ?? ''))
      .catch(() => undefined)
      .finally(() => setArriving(false));
  }, [sf, arriving]);

  // on the vendor's own domain: sign-in, checkout and orders open on its Sndmart address
  const { pathname } = useLocation();
  const leaving = !!sf?.home_url && !sf.preview && isOwnDomain(storefrontKey) && needsHomeAddress(pathname);
  useEffect(() => {
    if (!leaving || !sf?.home_url) return;
    const cart = useSfCart.getState();
    writeLeft(Date.now());
    window.location.replace(handoffUrl(sf.home_url, pathname, cart.storefrontId === sf.id ? cart.lines : [], cart.coupon));
  }, [leaving, sf, pathname]);

  useEffect(() => {
    if (sf === null) document.title = 'Website not found';
    if (!sf) return;
    useSfCart.getState().useStorefront(sf.id);
    // the order was most likely placed on the Sndmart address: do not show the old cart here for days
    if (isOwnDomain(storefrontKey) && readLeft() > 0 && Date.now() - readLeft() > 30 * 60_000) {
      useSfCart.getState().clear();
      writeLeft(0);
    }
    document.title = (sf.preview ? 'Preview: ' : '') + (sf.seo_title || `${sf.vendor.name} - order online`);
    const meta = document.querySelector('meta[name="description"]');
    meta?.setAttribute('content', sf.seo_description || `Order from ${sf.vendor.name} directly${sf.tagline ? `: ${sf.tagline}` : ''}. ${deliveredByText(sf)}`);
    // search engines: one address per website, its own domain when it has one
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', sf.url.replace(/\/$/, '') + '/');
    // a preview is private: keep search engines away from it
    if (sf.preview && !document.querySelector('meta[name="robots"]')) {
      const robots = document.createElement('meta');
      robots.name = 'robots';
      robots.content = 'noindex';
      document.head.appendChild(robots);
    }
  }, [sf, storefrontKey]);

  useEffect(() => {
    // the poster page is opened by the vendor, the preview too: neither is a visitor
    if (sf && !sf.preview && sf.status === 'live' && !window.location.pathname.startsWith('/poster')) trackVisit(sf.id);
  }, [sf]);

  // scanned the QR on a table (after the visit above was counted: it reads the same link)
  useEffect(() => {
    if (sf && !sf.preview && sf.status === 'live') void useTable.getState().start(sf.id);
  }, [sf]);

  useEffect(() => {
    if (sf) useCompare.getState().load(sf.id);
  }, [sf]);
  // the Kannada names of a big menu: only for somebody who reads Kannada
  const wantsKannada = useLang((s) => s.lang === 'kn' && s.has && !s.tr);
  const siteId = sf?.id;
  useEffect(() => {
    if (!siteId || !wantsKannada) return;
    let live = true;
    supabase.rpc('get_storefront_translations', { p_storefront_id: siteId }, { get: true }).then(({ data }) => { if (live && data) useLang.getState().put(true, data as Translations); }, () => undefined);
    return () => { live = false; };
  }, [siteId, wantsKannada]);
  // the customer's own points and wishlist
  const isLoggedIn = useSession((s) => s.isLoggedIn);
  useEffect(() => {
    if (!sf || sf.preview) return;
    if (isLoggedIn) useExtras.getState().loadAccount(sf.id);
    else useExtras.getState().resetAccount();
  }, [sf, isLoggedIn]);
  useCartCopy(sf && !sf.preview && authReady ? sf.id : null, isLoggedIn);

  useWebsiteFont(sf?.design?.font);
  const theme = useMemo(() => buildTheme(sf?.design?.colors, sf?.theme?.primary_color), [sf]);
  const style = useMemo(() => designStyle(sf, theme), [sf, theme]);

  if (!isSupabaseConfigured) return <div className="sf-empty">This website is not set up yet.</div>;
  if (error) return <div className="sf-empty"><ErrorCard message={error} onRetry={() => window.location.reload()} /></div>;
  // the menu does not wait for the login check
  if (!sf && sf !== null) return <CenterSpinner />;
  if (sf && (arriving || leaving || (!authReady && needsHomeAddress(pathname)))) return <CenterSpinner />;
  if (sf === null)
    return (
      <div className="sf-empty">
        <h2>{previewToken ? 'Preview link not valid' : 'Website not found'}</h2>
        <p>{previewToken ? 'Open the preview again from the Sndmart vendor app.' : 'This website is not open right now.'}</p>
        <PoweredBySndmart />
      </div>
    );

  const layout = sf.design?.layout ?? 'classic';
  return (
    <StorefrontContext.Provider value={sf}>
      <PreviewContext.Provider value={sf.preview ? previewToken : null}>
        <div className={`sf sf-layout-${layout}${theme.dark ? ' sf-dark' : ''}${lookClasses(sf.design?.look)}`} style={style}>
          {sf.preview && (
            <div className="sf-preview-bar">
              Preview{sf.status === 'draft' ? ' (website not live yet)' : ''}: customers see this only after you tap Publish in the app. Ordering is off here.
            </div>
          )}
          {!sf.preview && <TableBar storefrontId={sf.id} />}
          <Suspense fallback={<CenterSpinner />}>
            <Routes>
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/order/:id" element={<OrderPage />} />
              <Route path="/orders" element={<MyOrdersPage />} />
              <Route path="/poster" element={<PosterPage />} />
              <Route path="/item/:id" element={<ProductPage />} />
              <Route path="/account" element={<AccountPage />} />
              <Route path="/bill/:id" element={<BillPage />} />
              <Route path="/compare" element={<ComparePage />} />
              <Route path="*" element={<MenuPage />} />
            </Routes>
          </Suspense>
          {answer?.offers_on && sf.status === 'live' && <OfferFollow storefrontId={sf.id} />}
          <Branches list={safeBranches(answer?.branches)} />
          {sf.badge_enabled && <PoweredBySndmart />}
          <BottomBar />
          {answer?.ai_chat && sf.status === 'live' && <AiHelper storefrontId={sf.id} kind={sf.kind} name={sf.vendor.name} />}
          <ToastHost />
        </div>
      </PreviewContext.Provider>
    </StorefrontContext.Provider>
  );
}
