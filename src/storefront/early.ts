// This small script stands in the head of index.html (vite.config.ts puts it there) and runs before the app's code is there.
// It knows whether this address is a vendor's website or the Sndmart app, starts the download of the right code, and for a website also its data.
import { currentPreviewToken, currentStorefrontKey } from './detect';
import { openWebsite } from './open';

/** the files of each app, filled in by the build: [vendor website, Sndmart app] */
declare const __EARLY_FILES__: [string[], string[]];

const key = location.pathname === '/pay' ? null : currentStorefrontKey();
for (const file of __EARLY_FILES__[key ? 0 : 1]) {
  const link = document.createElement('link');
  link.href = file;
  link.rel = file.endsWith('.css') ? 'stylesheet' : 'modulepreload';
  if (link.rel === 'modulepreload') link.crossOrigin = '';
  document.head.appendChild(link);
}
if (key) {
  // the words of the Sndmart app do not belong on a shop's own website
  document.documentElement.classList.add('sf-site');
  document.title = key.includes('.') ? key : 'Loading…';
  if (!currentPreviewToken()) {
    const open = openWebsite(key);
    open.catch(() => undefined); // the app shows the problem
    window.__sf = { key, open };
  }
}
