// Decides whether this page load is a hotel's own website (storefront mode) instead of the Sndmart web app.
// biryani-house.sndmart.in  -> storefront "biryani-house"
// any host with ?store=biryani-house (preview / testing before DNS is set up)
// sndmart.in, www.sndmart.in, app.sndmart.in and every other host -> the normal Sndmart web app

export const STOREFRONT_BASE_DOMAIN =
  ((import.meta.env.VITE_STOREFRONT_BASE_DOMAIN as string | undefined)?.trim().toLowerCase() || 'sndmart.in').replace(/^\./, '');

/** Sub-domains of the base domain that belong to Sndmart itself, never to a hotel. */
const RESERVED = new Set(['www', 'app', 'api', 'admin', 'm', 'web', 'partner', 'vendor', 'rider', 'cityadmin', 'superadmin', 'staging', 'dev', 'test', 'demo']);

const SLUG_RE = /^[a-z0-9]([a-z0-9-]{1,28}[a-z0-9])$/;

export function storefrontKeyFrom(hostname: string, search: string): string | null {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  const suffix = `.${STOREFRONT_BASE_DOMAIN}`;
  if (host.endsWith(suffix)) {
    const sub = host.slice(0, -suffix.length);
    if (!sub.includes('.') && !RESERVED.has(sub) && SLUG_RE.test(sub)) return host;
  }
  const preview = new URLSearchParams(search).get('store')?.trim().toLowerCase();
  if (preview && SLUG_RE.test(preview)) return preview;
  return null;
}

/** The storefront key for this browser tab, remembered for the tab so ?store= survives in-site navigation. */
export function currentStorefrontKey(): string | null {
  const fromUrl = storefrontKeyFrom(window.location.hostname, window.location.search);
  try {
    if (fromUrl) sessionStorage.setItem('sf-key', fromUrl);
    return fromUrl ?? sessionStorage.getItem('sf-key');
  } catch {
    return fromUrl;
  }
}
