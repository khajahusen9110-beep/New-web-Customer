// Screenshot preview only: renders the food screens on phone and desktop sizes.
import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'http://localhost:5199/preview.html';
const OUT = 'web-shots';
fs.mkdirSync(OUT, { recursive: true });
const log = [];

const browser = await chromium.launch();

async function setup(context) {
  await context.route('**/preview.supabase.co/**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' }),
  );
}
const pause = (p, ms) => p.waitForTimeout(ms);
async function shot(page, name) {
  await pause(page, 450);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  log.push(`ok ${name}`);
}
async function into(page, selector, offset = 74) {
  await page.locator(selector).first().evaluate((el, off) => {
    const top = el.getBoundingClientRect().top + window.scrollY - off;
    window.scrollTo({ top, behavior: 'instant' });
  }, offset);
  await pause(page, 500);
}
async function step(name, fn) {
  try {
    await fn();
  } catch (e) {
    log.push(`FAIL ${name}: ${e.message.split('\n')[0]}`);
  }
}
async function openHome(page, query = '') {
  await page.goto(`${BASE}${query}`);
  await page.waitForSelector('.offer-pop', { timeout: 15000 });
}
async function closePopup(page) {
  await page.locator('.offer-pop [aria-label="Close"]').click();
  await page.waitForSelector('.offer-pop', { state: 'detached' });
  await pause(page, 300);
}

// ---------- Phone ----------
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'] });
  await setup(context);
  const page = await context.newPage();
  page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));
  await step('popup', async () => {
    await openHome(page);
    await pause(page, 900);
    await shot(page, 'phone_08_offer_popup');
    await page.locator('.offer-ticket').click();
    await pause(page, 200);
    await shot(page, 'phone_08b_offer_popup_copied');
    await closePopup(page);
    await page.waitForSelector('.toast', { state: 'detached', timeout: 8000 }).catch(() => undefined);
  });
  await step('home', async () => {
    await page.waitForSelector('.budget-shelves');
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, 'phone_01_food_home');
    await into(page, '.mind-section', 70);
    await shot(page, 'phone_01b_whats_on_your_mind');
  });
  await step('shelves', async () => {
    await into(page, '.budget-shelves');
    await shot(page, 'phone_02_budget_luxury');
    await into(page, '.budget-shelf >> nth=1');
    await shot(page, 'phone_03_budget_medium_low');
  });
  await step('list', async () => {
    await into(page, '.hotels-heading', 70);
    await shot(page, 'phone_04_restaurant_list');
    await page.getByRole('button', { name: 'Rating 4.0+' }).click();
    await page.getByRole('button', { name: 'Open now' }).click();
    await into(page, '.hotels-heading', 70);
    await shot(page, 'phone_05_filters_on');
    await page.locator('.food-filter-chip.sort').click();
    await page.waitForSelector('.food-sort-list');
    await shot(page, 'phone_06_sort_sheet');
    await page.getByRole('radio', { name: 'Distance: Nearest first' }).click();
    await into(page, '.hotels-heading', 70);
    await shot(page, 'phone_06b_sorted_by_distance');
  });
  await step('veg', async () => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole('switch').click();
    await shot(page, 'phone_07_veg_mode_on');
    await page.getByRole('switch').click();
  });
  await step('tier', async () => {
    await openHome(page, '?screen=tier&tier=luxury');
    await closePopup(page);
    await shot(page, 'phone_09_see_all_luxury');
  });
  await step('menu', async () => {
    await page.goto(`${BASE}?screen=menu`);
    await page.waitForSelector('.rest-info-card');
    await page.waitForSelector('.dish-row');
    await shot(page, 'phone_10_restaurant_page');
    await into(page, '.hotel-block .search-bar', 70);
    await shot(page, 'phone_11_menu_dishes');
    await page.locator('.dish-row .stepper-add').first().click();
    await page.waitForSelector('.unlock-banner-wrap.show', { timeout: 5000 });
    await pause(page, 350);
    await shot(page, 'phone_12_free_delivery_unlocked');
    await pause(page, 4200);
    await shot(page, 'phone_13_unlock_nudge');
    await page.locator('.menu-fab').click();
    await page.waitForSelector('.menu-sheet-list');
    await shot(page, 'phone_14_menu_sheet');
    await page.keyboard.press('Escape');
    await page.locator('.menu-chip.veg').click();
    await shot(page, 'phone_15_veg_chip');
    await page.locator('.menu-chip.veg').click();
    await page.getByPlaceholder('Search for dishes').fill('paneer');
    await pause(page, 300);
    await shot(page, 'phone_16_menu_search');
  });
  await context.close();
}

// ---------- Desktop ----------
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
  await setup(context);
  const page = await context.newPage();
  page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));
  await step('d-popup', async () => {
    await openHome(page);
    await pause(page, 900);
    await shot(page, 'desktop_05_offer_popup');
    await closePopup(page);
  });
  await step('d-home', async () => {
    await page.waitForSelector('.budget-shelves');
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, 'desktop_01_food_home');
    await into(page, '.budget-shelves', 80);
    await shot(page, 'desktop_02_budget_shelves');
    await into(page, '.hotels-heading', 80);
    await shot(page, 'desktop_03_restaurant_list');
  });
  await step('d-menu', async () => {
    await page.goto(`${BASE}?screen=menu`);
    await page.waitForSelector('.dish-row');
    await shot(page, 'desktop_04_restaurant_page');
    await into(page, '.hotel-block .search-bar', 70);
    await page.locator('.dish-row .stepper-add').first().click();
    await page.waitForSelector('.unlock-banner-wrap.show', { timeout: 5000 });
    await pause(page, 350);
    await shot(page, 'desktop_06_free_delivery_unlocked');
  });
  await context.close();
}

await browser.close();
fs.writeFileSync(`${OUT}/log.txt`, log.join('\n') + '\n');
console.log(log.join('\n'));
