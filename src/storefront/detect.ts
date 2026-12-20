// Decides whether this page load is a hotel's own website (storefront mode) instead of the Sndmart web app.
// biryani-house.sndmart.in  -> storefront "biryani-house"
// any host with ?store=biryani-house (preview / testing before DNS is set up)
// a hotel's own domain (biryanihouse.in), only when VITE_CUSTOM_DOMAIN_STOREFRONTS=true for this deployment
// sndmart.in, www.sndmart.in, app.sndmart.in and every other host -> the normal Sndmart web app
// ?preview=<token> on any storefront shows the hotel's unpublished draft (the vendor app's Preview button).

export const STOREFRONT_BASE_DOMAIN =
  ((import.meta.env.VITE_STOREFRONT_BASE_DOMAIN as string | undefined)?.trim().toLowerCase() || 'sndmart.in').replace(/^\./, '');

/** Custom domains are switched on per deployment, so the Sndmart app on its own hosts is never mistaken for a hotel. */
const CUSTOM_DOMAINS_ON = (import.meta.env.VITE_CUSTOM_DOMAIN_STOREFRONTS as string | undefined)?.trim() === 'true';

/** Sub-domains of the base domain that belong to Sndmart itself, never to a hotel. */
const RESERVED = new Set(['www', 'app', 'api', 'admin', 'm', 'web', 'partner', 'vendor', 'rider', 'cityadmin', 'superadmin', 'staging', 'dev', 'test', 'demo', 'stores']);

const SLUG_RE = /^[a-z0-9]([a-z0-9-]{1,28}[a-z0-9])$/;
const DOMAIN_RE = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
/** Hosts that are always the Sndmart app (local work, Cloudflare preview hosts). */
const APP_HOST_RE = /(^localhost$)|(^\d+\.\d+\.\d+\.\d+$)|(\.workers\.dev$)|(\.pages\.dev$)/;

export function storefrontKeyFrom(hostname: string, search: string, customDomainsOn = CUSTOM_DOMAINS_ON): string | null {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  const suffix = `.${STOREFRONT_BASE_DOMAIN}`;
  if (host.endsWith(suffix)) {
    const sub = host.slice(0, -suffix.length);
    if (!sub.includes('.') && !RESERVED.has(sub) && SLUG_RE.test(sub)) return host;
  }
  const preview = new URLSearchParams(search).get('store')?.trim().toLowerCase();
  if (preview && SLUG_RE.test(preview)) return preview;
  const bare = host.replace(/^www\./, '');
  if (customDomainsOn && bare !== STOREFRONT_BASE_DOMAIN && !host.endsWith(suffix) && !APP_HOST_RE.test(host) && DOMAIN_RE.test(bare)) return bare;
  return null;
}

/** The website name (slug) inside a storefront key: "biryani-house.sndmart.in" or "biryani-house" -> "biryani-house"; a custom domain has none. */
export function slugFromKey(key: string): string | null {
  const suffix = `.${STOREFRONT_BASE_DOMAIN}`;
  if (key.endsWith(suffix)) return key.slice(0, -suffix.length);
  return SLUG_RE.test(key) ? key : null;
}

const PREVIEW_RE = /^[0-9a-f]{16,64}$/;
export function previewTokenFrom(search: string): string | null {
  const t = new URLSearchParams(search).get('preview')?.trim().toLowerCase();
  return t && PREVIEW_RE.test(t) ? t : null;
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

/** The preview token for this tab (kept while the hotel moves around its preview). */
export function currentPreviewToken(): string | null {
  const fromUrl = previewTokenFrom(window.location.search);
  try {
    if (fromUrl) sessionStorage.setItem('sf-preview', fromUrl);
    return fromUrl ?? sessionStorage.getItem('sf-preview');
  } catch {
    return fromUrl;
  }
}
