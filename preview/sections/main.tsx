// Screenshot preview only: the real Property and Second-hand pages in a memory router (server calls are answered by the shoot script).
import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import '../../src/styles.css';
import { useSession } from '../../src/store/session';
import SectionRoute from '../../src/pages/market/SectionRoute';
import MarketPostPage from '../../src/pages/market/MarketPostPage';

useSession.setState({ selectedCity: { id: 'a5cd2248-f0f9-41b4-ad54-a31293a8257f', name: 'Sindhanur', state: 'Karnataka' } as never, isLoggedIn: true, userId: '11111111-1111-4111-8111-111111111111' } as never);
const path = new URLSearchParams(location.search).get('p') ?? '/market/s/item';
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/market/s/:section" element={<SectionRoute />} />
        <Route path="/market/post" element={<MarketPostPage />} />
      </Routes>
    </MemoryRouter>
  </React.StrictMode>,
);
