import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { captureAgentCodeFromUrl } from './lib/agentCode';
import { installTapFeedback } from './lib/feedback';
import { probeImageResizing } from './lib/images';
import './styles.css';
import './food.css';
import './stores.css';
import { armFoodSounds } from './lib/foodSounds';
import { currentStorefrontKey } from './storefront/detect';

// A hotel's own website (biryani-house.sndmart.in, or ?store=biryani-house to preview) runs the small
// storefront app instead of the Sndmart web app. Same build, same Supabase backend.
const storefrontKey = currentStorefrontKey();
const StorefrontApp = lazy(() => import('./storefront/StorefrontApp'));

// Must run before the router sees the URL: an agent's shared link (?agent=CODE) is stashed
// for apply after signup/login, then the ?agent= param is otherwise ignored by routing.
if (!storefrontKey) captureAgentCodeFromUrl();
installTapFeedback();
probeImageResizing();
// Browsers allow audio only after a tap: food sounds unlock on the first one.
if (!storefrontKey) armFoodSounds();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      {storefrontKey ? (
        <Suspense fallback={null}>
          <StorefrontApp storefrontKey={storefrontKey} />
        </Suspense>
      ) : (
        <App />
      )}
    </BrowserRouter>
  </StrictMode>,
);
