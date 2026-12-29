import { StrictMode, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ErrorBoundary, installNewVersionReload } from './components/ErrorBoundary';
import { installTapFeedback } from './lib/feedback';
import { probeImageResizing } from './lib/images';
import { currentStorefrontKey } from './storefront/detect';

// A hotel's own website (biryani-house.sndmart.in, or ?store=biryani-house to preview) runs the small
// storefront app instead of the Sndmart web app. Same build, same Supabase backend; each loads only its own code and styles
// (the page's head has started that download already, see storefront/early.ts).
// sndmart.in/pay takes the payments of every website, so it is always the Sndmart app.
const storefrontKey = window.location.pathname === '/pay' ? null : currentStorefrontKey();

// An open tab that asks for a page file from before the latest deploy reloads once instead of breaking.
installNewVersionReload();
installTapFeedback();
probeImageResizing();

async function load(): Promise<ComponentType> {
  if (!storefrontKey) return (await import('./SndmartApp')).default;
  const { default: StorefrontApp } = await import('./storefront/StorefrontApp');
  return () => (
    <BrowserRouter>
      <StorefrontApp storefrontKey={storefrontKey} />
    </BrowserRouter>
  );
}

// until the code is here the page keeps showing what index.html brought
load()
  .catch((error: unknown): ComponentType => () => {
    throw error;
  })
  .then((Page) =>
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <ErrorBoundary>
          <Page />
        </ErrorBoundary>
      </StrictMode>,
    ),
  );
