// Screenshot preview only: the real pages in a memory router (server calls are answered by the shoot script).
import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import '../../src/styles.css';
import { useSession } from '../../src/store/session';
import { TabLayout } from '../../src/components/Layout';
import HubPage from '../../src/pages/hub/HubPage';
import HubSearchPage from '../../src/pages/hub/HubSearchPage';
import ProfilePage from '../../src/pages/ProfilePage';
import SectionRoute from '../../src/pages/market/SectionRoute';
import MarketPostPage from '../../src/pages/market/MarketPostPage';
import MarketSellPage from '../../src/pages/market/MarketSellPage';

useSession.setState({ selectedCity: { id: 'a5cd2248-f0f9-41b4-ad54-a31293a8257f', name: 'Sindhanur', state: 'Karnataka', service_mode: 'both' } as never, isLoggedIn: true, userId: '11111111-1111-4111-8111-111111111111', userName: 'Basavaraj', userPhone: '9876543210', defaultAddressLabel: 'Home, Ward 3' } as never);
const path = new URLSearchParams(location.search).get('p') ?? '/';
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<TabLayout />}>
          <Route path="/" element={<HubPage />} />
          <Route path="/profile" element={<ProfilePage />} />
        </Route>
        <Route path="/search" element={<HubSearchPage />} />
        <Route path="/market/s/:section" element={<SectionRoute />} />
        <Route path="/market/post" element={<MarketPostPage />} />
        <Route path="/market/sell" element={<MarketSellPage />} />
      </Routes>
    </MemoryRouter>
  </React.StrictMode>,
);
