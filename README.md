# Sndmart Customer Web

Web version of the **Sndmart** Android customer app (Kotlin + Jetpack Compose), rebuilt in
**React 18 + TypeScript + Vite**. It talks to the **same Supabase backend** (same tables, RPCs and
edge functions), so customers, carts, addresses and orders are shared with the mobile app.

## Run locally

```bash
npm install
cp .env.example .env      # Supabase URL + public anon key
npm run dev               # http://localhost:5173
```

| Script              | What it does                          |
| ------------------- | ------------------------------------- |
| `npm run dev`       | Dev server with hot reload            |
| `npm run typecheck` | TypeScript check                      |
| `npm run build`     | Type check + production build → `dist/` |
| `npm run preview`   | Serve the production build locally    |

## Deploy

It is a static single-page app. Build with `npm run build` and host `dist/` anywhere.

- **Vercel**: import the repo, set the two `VITE_SUPABASE_*` env vars. `vercel.json` already
  rewrites all routes to `index.html`.
- **Netlify**: build command `npm run build`, publish directory `dist`, same env vars, plus a
  redirect rule `/*  /index.html  200` for SPA routing.

**Google Maps:** set `VITE_GOOGLE_MAPS_API_KEY` (a restricted browser key, see SECURITY.md) to use Google Maps
for maps, place search and address lookup everywhere; without it the site uses OpenStreetMap.

**Security / paid APIs:** see [SECURITY.md](SECURITY.md) for the kill switch, usage dashboard, limits and
provider settings (MSG91, Razorpay, Firebase, Supabase spend cap, CAPTCHA).

**SEO**

Set `VITE_SITE_URL` (e.g. `https://sndmart.in`) in the hosting env vars. The build then fills the
canonical, Open Graph and structured-data URLs in `index.html` and writes `robots.txt` and
`sitemap.xml` (the Vercel/Netlify production URL is used if it is not set). Only the home/login
page is indexed; pages behind login are blocked in `robots.txt` and marked `noindex`. After going
live, add the site in Google Search Console and submit `/sitemap.xml`.

- **Cloudflare Workers** (Workers & Pages → Create → Import a repository): build command
  `npm run build`, deploy command `npx wrangler deploy`. `wrangler.jsonc` serves `dist/` with SPA
  routing; its `name` must match the Worker's name in the dashboard. Add the `VITE_*` variables
  under Settings → Build → Variables and secrets (they are needed at build time).
- **Cloudflare Pages**: Workers & Pages → Create → Pages → Connect to Git → pick this repo, branch
  `main`. Framework preset **Vite** (or None), build command `npm run build`, output directory
  `dist`. Environment variables (Production): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`,
  `VITE_SITE_URL` (your domain), `NODE_VERSION=22`, plus optional `VITE_GOOGLE_MAPS_API_KEY` /
  `VITE_TURNSTILE_SITE_KEY`. SPA routing works out of the box (no `404.html`); `public/_headers`
  sets caching and security headers.

**Supabase settings to check before going live**

1. *Authentication → URL Configuration*: add your web domain to the allowed site / redirect URLs.
2. Phone OTP (SMS provider) must stay enabled — the web app logs in with the same phone + OTP flow.
3. UPI payments call the existing `create-razorpay-order` / `verify-razorpay-payment` edge
   functions from the browser; they already send `Access-Control-Allow-Origin: *`, so no change
   is needed (keep it that way if you edit them).

## Speed

- **Instant start:** returning customers see the app at once; profile, cart and maintenance checks
  finish in the background. The last-seen home lists (categories, first page of products and
  hotels, featured rows, hotel hours, menus) are kept on the device and shown immediately, then
  replaced by fresh data (stale-while-revalidate). Cart and checkout always re-check live prices.
- **Smart pagination:** the next page is fetched while the browser is idle, and the list asks for
  more 1200 px before the end, so scrolling does not wait. The other grocery category is
  prefetched; a hotel's menu starts loading when the finger touches its card.
- **Images:** Supabase Storage images are served resized as WebP through Supabase image
  transformation (Pro plan; billed per distinct source image after the included quota). Set
  `VITE_IMAGE_TRANSFORM=false` to serve originals; a resized image that fails falls back to the original.
- **Database:** customer RLS checks run once per query (`20261005120000_faster_customer_rls.sql`).

## Screens (mobile → web)

| Android screen                 | Web route            |
| ------------------------------ | -------------------- |
| AuthScreen (phone → OTP → name) | `/auth`             |
| LocationOnboardingScreen       | `/onboarding`        |
| HomeScreen (groceries / hotels) | `/` and `/?mode=hotels` |
| HotelMenuScreen                | `/hotel/:vendorId`   |
| CartScreen                     | `/cart`              |
| CheckoutScreen                 | `/checkout/grocery`, `/checkout/hotel` |
| OrdersScreen                   | `/orders`            |
| OrderDetailScreen (live tracking) | `/orders/:orderId` |
| ProfileScreen                  | `/profile`           |
| EditProfileScreen              | `/profile/edit`      |
| AddressBookScreen              | `/addresses`         |
| NotificationsScreen            | `/notifications`     |
| WalletScreen                   | `/wallet`            |
| MyReviewsScreen                | `/reviews`           |
| HelpSupportScreen              | `/help`              |
| MaintenanceScreen              | shown automatically  |
| CityPickerModal / LocationRequirementDialog | global modals |

Business rules kept from the app: fresh city prices on every cart render, single-hotel cart,
backend-authoritative checkout RPCs (`checkout_grocery_order` / `checkout_food_order`), coupon
validation, scheduled vs express delivery fees, maintenance-mode check before checkout, single-device
login (logging in on the web signs the account out on other devices, just like the app), order
polling every 18 s with live rider map, reorder, ratings, wallet and notifications.

## Web-specific differences

- **Maps**: OpenStreetMap + Leaflet (map, pin drag) and Nominatim (search / reverse geocoding) —
  no Google Maps API key needed.
- **Location**: browser Geolocation API; if permission is denied the user can still set the
  address manually.
- **Payments**: Razorpay Checkout.js (UPI only, same edge functions).
  Shop websites (`<shop>.sndmart.in`) open the payment on `sndmart.in/pay` and come back to the order page, because Razorpay
  accepts no wildcard address: only `sndmart.in` has to be registered there (`src/storefront/payHome.ts`).
- **Push notifications**: FCM device tokens are not registered from the web; the unread count is
  refreshed when the tab regains focus and on the notifications page.
- **App-version force update** is not applied to the web (it only makes sense for store builds).
- **Cart**: also cached in `localStorage`, so a page refresh never loses cart changes.

## Project structure

```
src/
  lib/          supabase client, repository (all queries/RPCs), types, utils, geo, razorpay, hooks
  store/        session + cart state (zustand)
  components/   UI kit, layout/nav, map, address picker, city picker
  pages/        one file per screen
```

## Hotel websites (storefront mode)

The same build also serves each hotel's own website. A request to `<slug>.sndmart.in` (or any host with
`?store=<slug>` for a preview) opens the small storefront app in `src/storefront/` instead of the Sndmart app:
the hotel's menu at its website rates, cart, phone-OTP sign-in, checkout (`checkout_website_order`), order
status, "My orders", and a printable QR poster at `/poster`. A "Powered by Sndmart" badge is always shown.

Needs the database migrations `20261219100000_vendor_website_phase1.sql` and `20261219110000_vendor_website_design.sql`
(in the Sndmart-vendor- repo).

Design: each website draws its published design (template layout `classic` / `modern` / `minimal` / `bold`, colours,
font, button shape, banner, sections and their order, specials, gallery, menu style). `?preview=<token>` (the vendor
app's Preview button) shows the hotel's unpublished draft, also before the website is live; ordering is off there.

To go live:
- point a wildcard DNS record `*.sndmart.in` at the host that serves this build, and add the wildcard
  domain (with SSL) in Vercel / Cloudflare;
- on Cloudflare Workers: a proxied `AAAA *` record to `100::` and the routes `*.sndmart.in/*` and `*/*` to this Worker. **First** add
  a route without a Worker for every other live name (`cityadmin.sndmart.in/*`, `agent.sndmart.in/*`): the more specific route
  wins, otherwise those panels would open this website;
- optional: `VITE_STOREFRONT_BASE_DOMAIN` if the hotel sites use another base domain (default `sndmart.in`);
- vendors' own domains (monthly plan): the `website-domain` edge function registers them in Cloudflare for SaaS. Every host
  that is not `sndmart.in`, `*.sndmart.in`, `VITE_SITE_URL` or a preview host opens as a vendor's own domain;
  `VITE_CUSTOM_DOMAIN_STOREFRONTS=false` switches that off for a deployment. On an own domain the website is shown there, but
  sign-in, checkout and orders open on the website's `sndmart.in` address (see `src/storefront/handoff.ts`).

### Speed of the vendors' websites

- `src/storefront/early.ts` stands in the page's head: it starts the right download (website or Sndmart app) and the website's data at once.
- One call opens a website (`storefront_open`); a big menu comes in parts of 60 to 120 items while the customer scrolls.
- `worker/index.ts` answers `/api/open` and `/api/menu` from Cloudflare's memory (30 seconds, up to 2 minutes while a new answer is fetched). Only `/api/*`
  runs code and counts as a Worker request; when the free 100,000 requests of a day are used up, the page asks Supabase itself.
- Everything public is read with GET; POST is only for orders, calls and counters.
- `virtual:storefront-base.css` (tools/storefrontPlugin.ts) holds only the rules of `styles.css` that a vendor's website can use.
