// Screenshot preview only: the real Deals pages in a memory router (the server calls are answered by the shoot script).
import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import '../../src/styles.css';
import { DealDetailPage, DealsHomePage, DealsListPage } from '../../src/pages/deals/DealsPages';

const path = new URLSearchParams(location.search).get('p') ?? '/deals';
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/deals" element={<DealsHomePage />} />
        <Route path="/deals/c/:category" element={<DealsListPage mode="category" />} />
        <Route path="/deals/:dealId" element={<DealDetailPage />} />
      </Routes>
    </MemoryRouter>
  </React.StrictMode>,
);
