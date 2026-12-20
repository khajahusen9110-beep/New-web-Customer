// Screenshot preview only: renders the Stores v2 scenes on phone and desktop sizes.
import { chromium } from 'playwright';
import fs from 'node:fs';
const BASE = 'http://localhost:5199/preview-stores.html';
const OUT = 'web-shots';
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const browser = await chromium.launch();
for (const [kind, opts] of [['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }], ['desktop', { viewport: { width: 1280, height: 860 } }]]) {
  const ctx = await browser.newContext(opts);
  await ctx.route('**/invalid.supabase.co/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => log.push(`pageerror ${kind}: ${e.message}`));
  for (const s of ['home', 'shop', 'closed', 'sheet', 'aisle', 'misc']) {
    try {
      await page.goto(`${BASE}?s=${s}`);
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${OUT}/${kind}_${s}.png`, fullPage: kind === 'phone' && (s === 'home' || s === 'shop') });
      log.push(`ok ${kind}_${s}`);
    } catch (e) { log.push(`FAIL ${kind}_${s}: ${e.message.split('\n')[0]}`); }
  }
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${OUT}/log.txt`, log.join('\n'));
console.log(log.join('\n'));
