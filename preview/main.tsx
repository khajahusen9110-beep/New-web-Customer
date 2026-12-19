// Screenshot preview only: the real Home (Food tab) and restaurant pages on sample data.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import '../src/styles.css';
import '../src/food.css';
import { armFoodSounds } from '../src/lib/foodSounds';
import { useSession } from '../src/store/session';
import { PromoProvider } from '../src/lib/promo';
import { ThemeProvider } from '../src/lib/theme';
import { ToastHost } from '../src/components/ui';
import { PlainLayout, TabLayout } from '../src/components/Layout';
import HomePage from '../src/pages/HomePage';
import HotelMenuPage from '../src/pages/HotelMenuPage';

localStorage.setItem('sndmart-tour-v1', 'done');
useSession.setState({
  isLoggedIn: true,
  userId: 'preview-user',
  userName: 'Preview',
  hasSavedAddress: true,
  defaultAddressLabel: 'Home',
  selectedCity: { id: 'city-snd', name: 'Sindhanur', service_mode: 'both', open_time: null, close_time: null, emergency_closed: false },
});
armFoodSounds();

const q = new URLSearchParams(location.search);
const screen = q.get('screen') ?? 'home';
const entry =
  screen === 'menu' ? '/hotel/v5?name=Bawarchi%20Family%20Restaurant' : screen === 'tier' ? `/?mode=hotels&tier=${q.get('tier') ?? 'luxury'}` : '/?mode=hotels';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MemoryRouter initialEntries={[entry]}>
      <PromoProvider>
        <ThemeProvider>
          <Routes>
            <Route element={<TabLayout />}>
              <Route path="/" element={<HomePage />} />
            </Route>
            <Route element={<PlainLayout />}>
              <Route path="/hotel/:vendorId" element={<HotelMenuPage />} />
            </Route>
          </Routes>
        </ThemeProvider>
      </PromoProvider>
      <ToastHost />
    </MemoryRouter>
  </StrictMode>,
);
