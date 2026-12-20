// Screenshot preview only: the real Marketplace pages on sample data.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import '../src/styles.css';
import { useSession } from '../src/store/session';
import { ToastHost } from '../src/components/ui';
import { HomeModeTabs } from '../src/components/HomeTop';
import MarketHomePage from '../src/pages/market/MarketHomePage';
import MarketDetailPage from '../src/pages/market/MarketDetailPage';
import MarketOffersPage from '../src/pages/market/MarketOffersPage';
import MarketSellPage from '../src/pages/market/MarketSellPage';
import MarketPostPage from '../src/pages/market/MarketPostPage';
import { MarketComparePage, MarketDashboardPage, MarketSavedPage } from '../src/pages/market/MarketMorePages';

useSession.setState({
  isLoggedIn: true,
  userId: 'me',
  userName: 'Ravi Kumar',
  userPhone: '+919876543210',
  hasSavedAddress: true,
  selectedCity: { id: 'city-snd', name: 'Sindhanur', service_mode: 'both', open_time: null, close_time: null, emergency_closed: false } as never,
});
const geo = { latitude: 15.7705, longitude: 76.7558, accuracy: 10 };
Object.defineProperty(navigator, 'geolocation', {
  value: { getCurrentPosition: (ok: PositionCallback) => setTimeout(() => ok({ coords: geo, timestamp: Date.now() } as unknown as GeolocationPosition), 50) },
});

const entry = new URLSearchParams(location.search).get('path') ?? '/market';

function Tabs() {
  return (
    <div style={{ background: '#5b2fd0', paddingBottom: 12 }}>
      <div style={{ color: '#fff', padding: '14px 16px 0', fontWeight: 800, fontSize: 20 }}>SNDMart</div>
      <div style={{ background: '#fff', borderRadius: '18px 18px 0 0', marginTop: 12 }}>
        <HomeModeTabs foodSelected helperOn={false} onGrocery={() => undefined} onFood={() => undefined} onHelper={() => undefined} />
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/tabs" element={<Tabs />} />
        <Route path="/market" element={<MarketHomePage />} />
        <Route path="/market/offers" element={<MarketOffersPage />} />
        <Route path="/market/saved" element={<MarketSavedPage />} />
        <Route path="/market/sell" element={<MarketSellPage />} />
        <Route path="/market/post" element={<MarketPostPage />} />
        <Route path="/market/dashboard" element={<MarketDashboardPage />} />
        <Route path="/market/compare" element={<MarketComparePage />} />
        <Route path="/market/:listingId" element={<MarketDetailPage />} />
      </Routes>
      <ToastHost />
    </MemoryRouter>
  </StrictMode>,
);
