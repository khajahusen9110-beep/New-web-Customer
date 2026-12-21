import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { IosInstallPrompt } from './components/IosInstallPrompt';
import { AndroidAppPrompt } from './components/AndroidAppPrompt';
import { useRouteSeo } from './lib/seo';
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import {
  applyAgentCode,
  checkMaintenanceMode,
  checkStillActiveDevice,
  getAddresses,
  getCity,
  refreshUnreadNotificationCount,
  resolveUserCity,
  syncPendingUpiOrders,
} from './lib/repository';
import { takePendingAgentCode, peekPendingAgentCode } from './lib/agentCode';
import {
  enableNotifications,
  getNotificationPermissionStatus,
  hasDismissedNotificationPrompt,
  isFirebaseConfigured,
  isNotificationSupported,
  setDismissedNotificationPrompt,
} from './lib/webPush';
import { initAnalyticsSession, trackPageView, trackEvent } from './lib/analytics';
import { useSession } from './store/session';
import { useCart } from './store/cart';
import { BrandSplash, CenterSpinner, OrderSuccessOverlay, ToastHost, toast } from './components/ui';
import { PlainLayout, TabLayout } from './components/Layout';
import { CityPickerModal, LocationDetectDialog } from './components/CityPicker';
import AuthPage from './pages/AuthPage';
import HomePage from './pages/HomePage';

// Login and home load with the app; every other page is downloaded the first time it is opened
// (and the main tabs are prefetched once the browser is idle, see prefetchTabs).
const HubPage = lazy(() => import('./pages/hub/HubPage'));
const HubSearchPage = lazy(() => import('./pages/hub/HubSearchPage'));
const JobsPage = lazy(() => import('./pages/market/JobsPage'));
const LocationOnboardingPage = lazy(() => import('./pages/LocationOnboardingPage'));
const HotelMenuPage = lazy(() => import('./pages/HotelMenuPage'));
const CartPage = lazy(() => import('./pages/CartPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const OrdersPage = lazy(() => import('./pages/OrdersPage'));
const OrderDetailPage = lazy(() => import('./pages/OrderDetailPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const WalletPage = lazy(() => import('./pages/WalletPage'));
const HelperPage = lazy(() => import('./pages/HelperPage'));
const StoresPage = lazy(() => import('./pages/stores/StoresPage'));
const StoreCategoryPage = lazy(() => import('./pages/stores/StoreCategoryPage'));
const StorePage = lazy(() => import('./pages/stores/StorePage'));
const QuotesPage = lazy(() => import('./pages/stores/QuotesPage'));
const ReferEarnPage = lazy(() => import('./pages/ReferEarnPage'));
const AgentCodePage = lazy(() => import('./pages/AgentCodePage'));
const MyReviewsPage = lazy(() => import('./pages/MyReviewsPage'));
const AddressBookPage = lazy(() => import('./pages/AddressBookPage'));
const EditProfilePage = lazy(() => import('./pages/EditProfilePage'));
const HelpSupportPage = lazy(() => import('./pages/HelpSupportPage'));
const PayPage = lazy(() => import('./pages/PayPage'));
const PrivacyPage = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.TermsPage })));
const DeleteAccountPage = lazy(() => import('./pages/DeleteAccountPage'));
const MarketHomePage = lazy(() => import('./pages/market/MarketHomePage'));
// Property and Second-hand have their own pages; /market/s/job and others keep the Marketplace page
const MarketSectionPage = lazy(() => import('./pages/market/SectionRoute'));
const DealsHomePage = lazy(() => import('./pages/deals/DealsPages').then((m) => ({ default: m.DealsHomePage })));
const DealsListPage = lazy(() => import('./pages/deals/DealsPages').then((m) => ({ default: m.DealsListPage })));
const DealDetailPage = lazy(() => import('./pages/deals/DealsPages').then((m) => ({ default: m.DealDetailPage })));
const MarketDetailPage = lazy(() => import('./pages/market/MarketDetailPage'));
const MarketOffersPage = lazy(() => import('./pages/market/MarketOffersPage'));
const MarketSellPage = lazy(() => import('./pages/market/MarketSellPage'));
const MarketPostPage = lazy(() => import('./pages/market/MarketPostPage'));
const MarketSavedPage = lazy(() => import('./pages/market/MarketMorePages').then((m) => ({ default: m.MarketSavedPage })));
const MarketComparePage = lazy(() => import('./pages/market/MarketMorePages').then((m) => ({ default: m.MarketComparePage })));
const MarketMapPage = lazy(() => import('./pages/market/MarketMorePages').then((m) => ({ default: m.MarketMapPage })));
const MarketDashboardPage = lazy(() => import('./pages/market/MarketMorePages').then((m) => ({ default: m.MarketDashboardPage })));

let tabsPrefetched = false;
/** Downloads the bottom-tab pages' code in the background so switching tabs stays instant. */
function prefetchTabs() {
  if (tabsPrefetched) return;
  tabsPrefetched = true;
  const run = () => {
    void import('./pages/CartPage');
    void import('./pages/OrdersPage');
    void import('./pages/ProfilePage');
    void import('./pages/HotelMenuPage');
  };
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
  if (idle) idle(run);
  else setTimeout(run, 2000);
}
import MaintenancePage from './pages/MaintenancePage';
import { PromoProvider } from './lib/promo';
import { ThemeProvider } from './lib/theme';

/** Keeps the local session store in sync with the Supabase auth session. */
function useAuthSync() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      const s = useSession.getState();
      if (!data.session) {
        if (s.isLoggedIn) s.logout();
      } else if (!s.userId || s.userId !== data.session.user.id) {
        s.saveSession({
          userId: data.session.user.id,
          email: data.session.user.email ?? null,
          phone: data.session.user.phone ? `+${data.session.user.phone.replace(/^\+/, '')}` : null,
        });
      }
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      // A refresh-token failure or remote sign-out ends the session here too.
      if (event === 'SIGNED_OUT' && useSession.getState().isLoggedIn) {
        useCart.getState().clearLocal();
        useSession.getState().notifySessionExpired();
      }
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);
  return ready;
}

/** Post-login bootstrap: profile city, saved-address flag, cart, unread count, device checks. */
function useLoggedInEffects() {
  const userId = useSession((s) => s.userId);
  const [verified, setVerified] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    setVerified(false);
    if (!userId) {
      setVerified(true);
      return;
    }
    (async () => {
      const s = useSession.getState();
      if (!s.selectedCity) {
        const city = await resolveUserCity(userId);
        if (city) s.setSelectedCity(city);
      } else {
        // A returning session's selectedCity is persisted to localStorage and would
        // otherwise never pick up admin changes (service_mode, operating hours,
        // emergency_closed) made after it was first cached — refresh it from the server.
        try {
          const fresh = await getCity(s.selectedCity.id, true);
          if (fresh) useSession.getState().setSelectedCity(fresh);
        } catch {
          /* keep the cached city when offline */
        }
      }
      try {
        const addresses = await getAddresses(userId);
        if (addresses.length) {
          const def = addresses.find((a) => a.is_default) ?? addresses[0];
          s.setHasSavedAddress(true, def.label);
        } else {
          s.setHasSavedAddress(false);
        }
      } catch {
        /* keep the cached flag when offline */
      }
      await useCart.getState().hydrateForUser(userId);
      void refreshUnreadNotificationCount(userId);
      // A UPI payment whose success callback was lost (tab closed in the UPI app switch).
      void syncPendingUpiOrders(userId);
      // Order-status and re-engagement pushes need a registered web-push token. Only ask
      // once: skip silently if unsupported, not configured yet, already decided (granted,
      // denied, or previously dismissed), so this never nags a returning customer.
      if (
        isFirebaseConfigured() &&
        isNotificationSupported() &&
        getNotificationPermissionStatus() === 'default' &&
        !hasDismissedNotificationPrompt()
      ) {
        enableNotifications()
          .catch(() => undefined)
          .finally(() => setDismissedNotificationPrompt(true));
      }
      // An agent's shared link (?agent=CODE) was captured before login — apply it now that
      // we have a signed-in user. Silently ignored if invalid/already-linked/self-code.
      const pendingAgentCode = takePendingAgentCode();
      if (pendingAgentCode) void applyAgentCode(pendingAgentCode).catch(() => undefined);
      if (!cancelled) setVerified(true);
    })();

    // Single-device session check every 5 minutes while the tab is visible, plus on tab focus.
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') void checkStillActiveDevice();
    }, 5 * 60 * 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void checkStillActiveDevice();
        void refreshUnreadNotificationCount(userId);
        void syncPendingUpiOrders(userId);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [userId]);

  return verified;
}

function RequireAuth({ children }: { children: ReactNode }) {
  const isLoggedIn = useSession((s) => s.isLoggedIn);
  const location = useLocation();
  if (!isLoggedIn) return <Navigate to="/auth" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

/** Logged in AND has a city + saved address, otherwise go through onboarding. */
function RequireOnboarded({ children }: { children: ReactNode }) {
  const { isLoggedIn, selectedCity, hasSavedAddress } = useSession();
  if (!isLoggedIn) return <Navigate to="/auth" replace />;
  if (!selectedCity || !hasSavedAddress) return <Navigate to="/onboarding" replace />;
  return <>{children}</>;
}

function SessionExpiredRedirect() {
  const message = useSession((s) => s.sessionExpiredMessage);
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    if (message && location.pathname !== '/auth') {
      toast(message);
      navigate('/auth', { replace: true });
    }
  }, [message, location.pathname, navigate]);
  return null;
}

function ConfigMissing() {
  return (
    <div className="center-fill pad">
      <div className="card pad center">
        <h2>Configuration missing</h2>
        <p className="muted">
          Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> (see <code>.env.example</code>) and
          restart the app.
        </p>
      </div>
    </div>
  );
}

export default function App() {
  useRouteSeo();
  const authReady = useAuthSync();
  const verified = useLoggedInEffects();
  const isLoggedIn = useSession((s) => s.isLoggedIn);
  const location = useLocation();
  useEffect(() => {
    // A real visit via an agent's shared link (?agent=CODE, captured in main.tsx before the
    // router/analytics even existed yet). Peek, don't consume — the actual apply-on-login
    // flow below still needs takePendingAgentCode() to read the same value later.
    const clickedCode = peekPendingAgentCode();
    // trackEvent's insert has an FK on session_id — firing it before the session row actually
    // exists fails silently (fire-and-forget swallows the error) and the click is lost. Await
    // the session insert settling first; initAnalyticsSession() itself is still a no-op on
    // repeat calls, so this doesn't duplicate the session.
    void initAnalyticsSession().then(() => {
      if (clickedCode) trackEvent('referral_link_click', { agent_code: clickedCode });
    });
  }, []);
  useEffect(() => {
    trackPageView(location.pathname);
  }, [location.pathname]);
  useEffect(() => {
    if (isLoggedIn) prefetchTabs();
  }, [isLoggedIn]);
  const [maintenance, setMaintenance] = useState<string | null | undefined>(undefined);
  const [checking, setChecking] = useState(false);
  // Only the very first bootstrap blocks rendering; later logins bootstrap in the background
  // so the login screen is not unmounted mid-flow.
  const [initialDone, setInitialDone] = useState(false);
  useEffect(() => {
    if (authReady && verified) setInitialDone(true);
  }, [authReady, verified]);

  const runStartupChecks = async () => {
    setChecking(true);
    const m = await checkMaintenanceMode().catch(() => ({ enabled: false, message: null }));
    setMaintenance(m.enabled ? m.message ?? 'Service temporarily unavailable. Please try again shortly.' : null);
    setChecking(false);
  };

  useEffect(() => {
    if (isSupabaseConfigured) void runStartupChecks();
  }, []);

  if (!isSupabaseConfigured) return <ConfigMissing />;
  // Returning customers (city and address remembered on this device) see the app at once; the
  // profile/cart/address refresh and the maintenance check finish in the background. Only a
  // first visit waits, because routing needs to know the city and address.
  const knownCustomer = useSession.getState().selectedCity != null && useSession.getState().hasSavedAddress;
  const waitForBootstrap = isLoggedIn && !verified && !initialDone && !knownCustomer;
  if (!authReady || waitForBootstrap || (maintenance === undefined && !knownCustomer)) return <BrandSplash />;
  if (maintenance) return <MaintenancePage message={maintenance} isChecking={checking} onRetry={runStartupChecks} />;

  return (
    <>
      <SessionExpiredRedirect />
      <OrderSuccessOverlay />
      <Suspense fallback={<CenterSpinner />}>
        <PromoProvider>
        <ThemeProvider>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/pay" element={<PayPage />} />
          {/* Public legal pages: linked from the app, the login screen and the Play Store listing. */}
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          {/* Public: Play Store asks for a web address where customers can delete their account. */}
          <Route path="/delete-account" element={<DeleteAccountPage />} />
          <Route
            path="/onboarding"
            element={
              <RequireAuth>
                <LocationOnboardingPage />
              </RequireAuth>
            }
          />
          <Route
            element={
              <RequireOnboarded>
                <TabLayout />
              </RequireOnboarded>
            }
          >
            {/* the all-in-one home; Food and Grocery (the old home) open at /home?mode=... */}
            <Route path="/" element={<HubPage />} />
            <Route path="/home" element={<HomePage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/stores" element={<StoresPage />} />
          </Route>
          <Route
            element={
              <RequireOnboarded>
                <PlainLayout />
              </RequireOnboarded>
            }
          >
            <Route path="/hotel/:vendorId" element={<HotelMenuPage />} />
            <Route path="/checkout/:type" element={<CheckoutPage />} />
            <Route path="/orders/:orderId" element={<OrderDetailPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/wallet" element={<WalletPage />} />
            <Route path="/helper" element={<HelperPage />} />
            <Route path="/stores/c/:categoryId" element={<StoreCategoryPage />} />
            <Route path="/stores/s/:storeId" element={<StorePage />} />
            <Route path="/quotes" element={<QuotesPage />} />
            <Route path="/refer" element={<ReferEarnPage />} />
            <Route path="/agent-code" element={<AgentCodePage />} />
            <Route path="/reviews" element={<MyReviewsPage />} />
            <Route path="/addresses" element={<AddressBookPage />} />
            <Route path="/profile/edit" element={<EditProfilePage />} />
            <Route path="/help" element={<HelpSupportPage />} />
          </Route>
          {/* Online Deals: offers from Ajio, Myntra, Amazon and more (affiliate links). Open to everyone, no city needed. */}
          <Route path="/deals" element={<DealsHomePage />} />
          <Route path="/deals/c/:category" element={<DealsListPage mode="category" />} />
          <Route path="/deals/store/:storeId" element={<DealsListPage mode="store" />} />
          <Route path="/deals/search" element={<DealsListPage mode="search" />} />
          <Route path="/deals/ending" element={<DealsListPage mode="ending" />} />
          <Route path="/deals/:dealId" element={<DealDetailPage />} />
          {/* Marketplace: houses for rent, jobs and more, same as the app's Market tab. sndmart.in/market/<id> is the link people share. */}
          <Route
            element={
              <RequireOnboarded>
                <Outlet />
              </RequireOnboarded>
            }
          >
            <Route path="/market" element={<MarketHomePage />} />
            <Route path="/market/s/:section" element={<MarketSectionPage />} />
            <Route path="/jobs" element={<JobsPage />} />
            <Route path="/search" element={<HubSearchPage />} />
            <Route path="/market/offers" element={<MarketOffersPage />} />
            <Route path="/market/saved" element={<MarketSavedPage />} />
            <Route path="/market/sell" element={<MarketSellPage />} />
            <Route path="/market/post" element={<MarketPostPage />} />
            <Route path="/market/map" element={<MarketMapPage />} />
            <Route path="/market/dashboard" element={<MarketDashboardPage />} />
            <Route path="/market/compare" element={<MarketComparePage />} />
            <Route path="/market/:listingId" element={<MarketDetailPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </ThemeProvider>
        </PromoProvider>
      </Suspense>
      {isLoggedIn && (
        <>
          <CityPickerModal />
          <LocationDetectDialog />
        </>
      )}
      <ToastHost />
      <IosInstallPrompt loggedIn={isLoggedIn} />
      <AndroidAppPrompt loggedIn={isLoggedIn} />
    </>
  );
}
