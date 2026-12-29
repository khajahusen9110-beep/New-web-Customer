// Decides whether this page load is a hotel's own website (storefront mode) instead of the Sndmart web app.
// biryani-house.sndmart.in  -> storefront "biryani-house"
// any host with ?store=biryani-house (preview / testing before DNS is set up)
// a hotel's own domain (www.biryanihouse.in), unless VITE_CUSTOM_DOMAIN_STOREFRONTS=false for this deployment
// sndmart.in, www.sndmart.in, app.sndmart.in and every other host -> the normal Sndmart web app
// ?preview=<token> on any storefront shows the hotel's unpublished draft (the vendor app's Preview button).

export const STOREFRONT_BASE_DOMAIN =
  ((import.meta.env.VITE_STOREFRONT_BASE_DOMAIN as string | undefined)?.trim().toLowerCase() || 'sndmart.in').replace(/^\./, '');

/** Every host that is not Sndmart's own is a vendor's domain; a deployment can switch that off. */
const CUSTOM_DOMAINS_ON = (import.meta.env.VITE_CUSTOM_DOMAIN_STOREFRONTS as string | undefined)?.trim() !== 'false';
/** the Sndmart app's own public address, when it is not on the base domain */
const SITE_HOST = ((import.meta.env.VITE_SITE_URL as string | undefined) ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/:].*$/, '');

/** Sub-domains of the base domain that belong to Sndmart itself, never to a hotel. */
const RESERVED = new Set(['www', 'app', 'api', 'admin', 'm', 'web', 'partner', 'vendor', 'rider', 'cityadmin', 'superadmin', 'staging', 'dev', 'test', 'demo', 'stores', 'agent']);

const SLUG_RE = /^[a-z0-9]([a-z0-9-]{1,28}[a-z0-9])$/;
const DOMAIN_RE = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
/** Hosts that are always the Sndmart app (local work, Cloudflare preview hosts). */
const APP_HOST_RE = /(^localhost$)|(^\d+\.\d+\.\d+\.\d+$)|(\.workers\.dev$)|(\.pages\.dev$)|(\.vercel\.app$)|(\.netlify\.app$)/;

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
  if (customDomainsOn && bare !== STOREFRONT_BASE_DOMAIN && bare !== SITE_HOST && !host.endsWith(suffix) && !APP_HOST_RE.test(host) && DOMAIN_RE.test(bare)) return bare;
  return null;
}

/** Names that belong to Sndmart itself, never to a shop. */
export const isReservedName = (name: string) => RESERVED.has(name);

/** "biryani-house" for biryani-house.sndmart.in; null for sndmart.in, Sndmart's own names and every other host. */
export function storefrontSlugOfHost(hostname: string): string | null {
  const key = storefrontKeyFrom(hostname, '', false);
  return key ? slugFromKey(key) : null;
}

/** true for a vendor's own domain (not its Sndmart address and not a ?store= preview). */
export const isOwnDomain = (key: string) => key.includes('.') && !key.endsWith(`.${STOREFRONT_BASE_DOMAIN}`);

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
