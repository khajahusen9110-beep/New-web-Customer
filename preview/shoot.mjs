// Screenshot preview only: renders the Marketplace pages on phone and desktop sizes.
import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'http://localhost:5199/preview.html';
const OUT = 'web-shots';
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const browser = await chromium.launch();
const pause = (p, ms) => p.waitForTimeout(ms);

async function setup(context) {
  await context.route('**/preview.supabase.co/**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' }));
  await context.route('**/tile.openstreetmap.org/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.alloc(0) }));
}
async function shot(page, name, full = false) {
  await pause(page, 500);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
  log.push(`ok ${name}`);
}
async function step(name, fn) {
  try { await fn(); } catch (e) { log.push(`FAIL ${name}: ${e.message.split('\n')[0]}`); }
}
async function open(page, path, wait) {
  await page.goto(`${BASE}?path=${encodeURIComponent(path)}`);
  await page.waitForSelector(wait, { timeout: 15000 });
  await pause(page, 600);
}
async function scrollTo(page, selector, off = 70) {
  await page.locator(selector).first().evaluate((el, o) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - o, behavior: 'instant' }), off);
  await pause(page, 400);
}

for (const [prefix, viewport, mobile] of [['phone', { width: 390, height: 844 }, true], ['desktop', { width: 1280, height: 860 }, false]]) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 3 : 1.5, isMobile: mobile, hasTouch: mobile, geolocation: { latitude: 15.7705, longitude: 76.7558 }, permissions: ['geolocation'] });
  await setup(context);
  const page = await context.newPage();
  page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));
  await step(`${prefix} home`, async () => {
    await open(page, '/market', '[data-testid="mk-listing-card"], .mk-ccard');
    await shot(page, `${prefix}_50_market_home`);
    await scrollTo(page, '.mk-ccard');
    await shot(page, `${prefix}_51_top_posts`);
    await scrollTo(page, '[data-testid="mk-listing-card"]', 150);
    await shot(page, `${prefix}_52_near_you_with_distance`);
  });
  await step(`${prefix} detail`, async () => {
    await open(page, '/market/11111111-1111-4111-8111-111111111111', '[data-testid="market-detail"]');
    await shot(page, `${prefix}_55_post_page`);
    await scrollTo(page, '.mk-facts', 20);
    await shot(page, `${prefix}_56_post_details_seller`);
  });
  if (!mobile) { await context.close(); continue; }
  await step('tabs', async () => {
    await open(page, '/tabs', '[data-testid="toggle-market"]');
    await page.locator('[data-testid="home-mode-tabs"]').screenshot({ path: `${OUT}/phone_49_home_market_tab.png` });
    log.push('ok phone_49_home_market_tab');
  });
  await step('filters', async () => {
    await open(page, '/market', '[data-testid="mk-listing-card"]');
    await page.locator('.mk-cat').first().click();
    await pause(page, 500);
    await page.getByRole('button', { name: /^Filters/ }).click();
    await shot(page, 'phone_53_filters');
  });
  await step('compare', async () => {
    await open(page, '/market', '[data-testid="mk-listing-card"]');
    const toggles = page.locator('.mk-compare-tog');
    await toggles.nth(0).click();
    await toggles.nth(1).click();
    await shot(page, 'phone_54_compare_bar');
    await open(page, '/market/compare?ids=22222222-2222-4222-8222-222222222222~1.6,33333333-3333-4333-8333-333333333333~2.4', '.mk-cmp');
    await shot(page, 'phone_63_compare');
  });
  await step('safety + offer', async () => {
    await open(page, '/market/11111111-1111-4111-8111-111111111111', '[data-testid="market-detail"]');
    await page.getByRole('button', { name: 'Make an offer' }).click();
    await shot(page, 'phone_57_safety_kannada_english');
    await page.locator('.mk-check input').check();
    await page.getByRole('button', { name: 'I agree, make an offer' }).click();
    await page.locator('.mk-pill').nth(1).click();
    await shot(page, 'phone_58_make_offer');
  });
  await step('job apply', async () => {
    await open(page, '/market/44444444-4444-4444-8444-444444444444', '[data-testid="market-detail"]');
    await page.getByRole('button', { name: 'Apply' }).click();
    await shot(page, 'phone_59_job_apply');
  });
  await step('offers', async () => {
    await open(page, '/market/offers', '[data-testid="mk-offer-card"]');
    await shot(page, 'phone_60_my_offers');
    await page.getByRole('tab', { name: /Job applications/ }).click();
    await pause(page, 500);
    await shot(page, 'phone_61_my_applications');
  });
  await step('sell', async () => {
    await open(page, '/market/sell', '[data-testid="mk-my-listing"]');
    await shot(page, 'phone_62_sell_my_listings');
  });
  await step('post', async () => {
    await open(page, '/market/post', '.mk-cat');
    await page.locator('.mk-cat').first().click();
    await pause(page, 300);
    await shot(page, 'phone_64_post_step1');
    await page.getByRole('button', { name: /Houses for rent/ }).click();
    await pause(page, 600);
    await page.getByPlaceholder('Example: 2 BHK house near bus stand').fill('2 BHK house near bus stand');
    await page.locator('.mk-input input').nth(1).fill('7000');
    await shot(page, 'phone_65_post_step2');
  });
  await step('saved', async () => {
    await open(page, '/market/saved', '[data-testid="market-saved"] .mk-rowpost');
    await shot(page, 'phone_66_saved_alerts');
  });
  await step('dashboard', async () => {
    await open(page, '/market/dashboard', '[data-testid="market-dashboard"] .mk-card.click');
    await shot(page, 'phone_67_dashboard');
  });
  await context.close();
}
await browser.close();
fs.writeFileSync(`${OUT}/log.txt`, log.join('\n') + '\n');
console.log(log.join('\n'));
