import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { ErrorBoundary, installNewVersionReload } from './components/ErrorBoundary';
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
// sndmart.in/pay takes the payments of every website, so it is always the Sndmart app.
const storefrontKey = window.location.pathname === '/pay' ? null : currentStorefrontKey();
const StorefrontApp = lazy(() => import('./storefront/StorefrontApp'));

// Must run before the router sees the URL: an agent's shared link (?agent=CODE) is stashed
// for apply after signup/login, then the ?agent= param is otherwise ignored by routing.
if (!storefrontKey) captureAgentCodeFromUrl();
// An open tab that asks for a page file from before the latest deploy reloads once instead of breaking.
installNewVersionReload();
installTapFeedback();
probeImageResizing();
// Browsers allow audio only after a tap: food sounds unlock on the first one.
if (!storefrontKey) armFoodSounds();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        {storefrontKey ? (
          <Suspense fallback={null}>
            <StorefrontApp storefrontKey={storefrontKey} />
          </Suspense>
        ) : (
          <App />
        )}
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
);
