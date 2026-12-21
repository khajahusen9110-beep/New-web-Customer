import { chromium } from 'playwright';
import * as S from './sample.mjs';
const base = process.argv[2] ?? 'http://localhost:5173';
const out = process.argv[3] ?? '/tmp/webshots';
const logoColor = { Ajio: '#2c4152', Myntra: '#ff3f6c', Amazon: '#232f3e', Tata: '#8b1e5b', Pepperfry: '#f16521', FirstCry: '#1e88e5', Plum: '#5b2c83' };
const prodColors = ['#334155', '#0f766e', '#9333ea', '#b91c1c'];
async function wire(page) {
  await page.route('**/rest/v1/rpc/**', async (route) => {
    const fn = route.request().url().split('/rpc/')[1].split('?')[0];
    const body = JSON.parse(route.request().postData() || '{}');
    let data = null;
    if (fn === 'aff_public_home') data = S.home;
    else if (fn === 'aff_public_deals') data = { total: 41, deals: S.listMen };
    else if (fn === 'aff_public_deal') data = S.detail;
    else return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
    void body;
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });
  await page.route('https://img.test/**', async (route) => {
    const u = route.request().url();
    let svg;
    if (u.includes('/logo/')) {
      const name = decodeURIComponent(u.split('/logo/')[1].replace('.svg', ''));
      svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="${logoColor[name] ?? '#6236d9'}"/><text x="50" y="66" font-size="48" font-family="Arial" font-weight="bold" fill="#fff" text-anchor="middle">${name[0]}</text></svg>`;
    } else {
      const i = Number(u.match(/(\d+)\.svg/)?.[1] ?? 0) % 4;
      svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><rect width="240" height="240" fill="#f8fafc"/><rect x="70" y="30" width="100" height="180" rx="22" fill="${prodColors[i]}"/><rect x="80" y="45" width="80" height="135" rx="12" fill="#fff" opacity=".3"/></svg>`;
    }
    await route.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg });
  });
  await page.route(/googletagmanager|google-analytics|firebase|gstatic|googleapis/, (r) => r.abort());
}
const browser = await chromium.launch();
for (const [kind, vp] of [['phone', { width: 412, height: 915 }], ['desktop', { width: 1366, height: 900 }]]) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: kind === 'phone' ? 2 : 1, isMobile: kind === 'phone', hasTouch: kind === 'phone' });
  const page = await ctx.newPage();
  await wire(page);
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  const shots = [['01_home', '/deals', true], ['02_category', '/deals/c/fashion_men', false], ['03_deal', '/deals/d1', true]];
  for (const [name, path, full] of shots) {
    await page.goto(base + '/preview-deals.html?p=' + encodeURIComponent(path), { waitUntil: 'load' });
    await page.waitForSelector('.dl', { timeout: 20000 }).catch(() => console.log('no .dl on', path));
    await page.waitForTimeout(1200);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/${kind}_${name}.png`, fullPage: full });
    console.log('shot', kind, name);
  }
  if (kind === 'phone') {
    await page.goto(base + '/preview-deals.html?p=%2Fdeals', { waitUntil: 'load' });
    await page.waitForTimeout(1500);
    await page.evaluate(() => window.scrollTo(0, 1250));
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/${kind}_04_home_shelves.png` });
  }
  await ctx.close();
}
await browser.close();
