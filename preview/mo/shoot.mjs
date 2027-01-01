import { chromium } from 'playwright';
const base = process.argv[2] ?? 'http://localhost:5173';
const out = process.argv[3] ?? '/tmp/webshots';
const c = (id, parent, name, kind, ord) => ({ id, parent_id: parent, slug: id, name_en: name, listing_kind: kind, min_price: 0, sort_order: ord, image_path: null });
const cats = [
  c('property', null, 'Property', 'property', 10), c('rent_house', 'property', 'Houses & Flats (Rent)', 'property', 11), c('pg_room', 'property', 'PG, Hostels & Single Rooms', 'property', 12),
  c('rent_commercial', 'property', 'Commercial Spaces (Rent)', 'property', 13), c('sale_house', 'property', 'Houses & Flats (Sale)', 'property', 14),
  c('sale_commercial', 'property', 'Commercial Spaces (Sale)', 'property', 15), c('plots_land', 'property', 'Plots & Land', 'property', 16),

  c('veh_two', null, 'Bikes & Scooters', 'item', 30), c('vehicles', null, 'Cars & Autos', 'item', 32), c('veh_car', 'vehicles', 'Cars', 'item', 1), c('veh_commercial', 'vehicles', 'Auto, Tempo & Pickup', 'item', 2),
  c('farm', null, 'Tractor & Farm', 'item', 34), c('farm_tractor', 'farm', 'Tractors & Harvesters', 'item', 1), c('farm_tools', 'farm', 'Farm Machinery & Tools', 'item', 2),
  c('mob_phone', null, 'Mobiles & Tablets', 'item', 36), c('mobiles', null, 'Electronics', 'item', 38), c('mob_laptop', 'mobiles', 'Laptops & Computers', 'item', 1), c('mob_camera', 'mobiles', 'Cameras, Audio & Gadgets', 'item', 2),
  c('app_furniture', null, 'Furniture', 'item', 40), c('app_heavy', null, 'Appliances', 'item', 42),
  c('other_items', null, 'More items', 'item', 46), c('other_cycle', 'other_items', 'Bicycles', 'item', 1), c('other_kids', 'other_items', 'Kids & Baby', 'item', 2), c('other_books', 'other_items', 'Books & Study', 'item', 3),
  c('other_sports', 'other_items', 'Sports & Fitness', 'item', 4), c('other_home', 'other_items', 'Kitchen & Home', 'item', 5), c('other_misc', 'other_items', 'Anything else', 'item', 6),
];
const now = Date.now();
const ago = (h) => new Date(now - h * 3600e3).toISOString();
const p = (id, title, price, period, cat, catName, kind, km, where, verified, attributes, condition = null, hours = 3) => ({
  id, title, price, price_period: period, condition, locality: where, category_id: cat, category_name: catName, seller_name: 'Seller', seller_verified: verified,
  distance_km: km, cover_bucket: 'mp-listing-media', cover_path: `${id}.jpg`, has_video: false, badges: [], needs_confirmation: false, total_count: 6, lat: 15.77, lng: 76.76,
  featured: false, seller_rating: null, seller_rating_count: 0, listing_kind: kind, photo_count: 3, published_at: ago(hours), attributes,
});
const items = [
  p('i1', 'Hero Splendor Plus, single owner', 38000, 'once', 'veh_two', 'Bikes & Scooters', 'item', 2.1, 'Station Road', true, { year: '2019', km_driven: '25000', owners: '1st owner' }, 'good', 26),
  p('i2', 'Sofa set 3+1, good condition', 6500, 'once', 'app_furniture', 'Furniture', 'item', 0.7, 'Gandhi Nagar', false, { furniture_type: 'Sofa' }, 'good', 3),
  p('i3', 'Redmi Note 12, 6/128', 8000, 'once', 'mob_phone', 'Mobiles & Tablets', 'item', 1.5, 'Bus Stand', true, { brand: 'Redmi / Xiaomi', storage: '128 GB' }, 'like_new', 5),
  p('i4', 'Rotavator 7 ft, Shaktiman', 240000, 'once', 'farm_tools', 'Farm Machinery & Tools', 'item', 9, 'Jawalagera', false, { item_type: 'Rotavator', size: '7 ft' }, null, 50),
  p('i5', 'Gear cycle for school kids', 2500, 'once', 'other_cycle', 'Bicycles', 'item', 1.1, 'KHB Colony', false, { item_type: 'Gear cycle' }, 'good', 8),
  p('i6', 'Swift VXI 2016 petrol', 395000, 'once', 'veh_car', 'Cars', 'item', 3.4, 'Raichur Road', true, { year: '2016', km_driven: '68000', owners: '2nd owner' }, null, 70),
];
const homes = [
  p('h1', '2 BHK house near Gandhi Circle', 6500, 'month', 'rent_house', 'Houses & Flats (Rent)', 'property', 0.9, 'Ward 3', true, { bhk: '2 BHK', area_sqft: '850', rent_to: 'Family', poster_type: 'Owner' }),
  p('h2', '2 BHK first floor with car parking', 8000, 'month', 'rent_house', 'Houses & Flats (Rent)', 'property', 2.4, 'Raichur Road', false, { bhk: '2 BHK', furnishing: 'Semi-furnished', poster_type: 'Broker' }, null, 20),
  p('h3', 'Boys PG with food, near college', 3500, 'month', 'pg_room', 'PG, Hostels & Single Rooms', 'property', 0.6, 'College Road', false, { for_whom: 'Boys', sharing: '2 sharing', food_included: 'Yes' }, null, 30),
  p('h4', 'Independent house, A Khata', 2800000, 'once', 'sale_house', 'Houses & Flats (Sale)', 'property', 3.0, 'Kushtagi Road', true, { property_type: 'Independent house', bhk: '3 BHK', built_area: '1400', khata: 'A Khata', poster_type: 'Owner' }, null, 60),
  p('h5', '30x40 corner site', 950000, 'once', 'plots_land', 'Plots & Land', 'property', 4.2, 'Ekta Nagar', false, { plot_type: 'Residential plot', area: '1200', area_unit: 'Sq ft', corner_plot: 'Yes', poster_type: 'Broker' }, null, 90),
];
const colors = ['#e0e7ff', '#fde68a', '#bbf7d0', '#fecaca', '#bae6fd', '#ddd6fe', '#fed7aa', '#a7f3d0', '#fbcfe8', '#c7d2fe', '#d9f99d'];
const emoji = { i1: '🏍️', i2: '🛋️', i3: '📱', i4: '🌾', i5: '🚲', i6: '🚗', h1: '🏠', h2: '🏢', h3: '🛏️', h4: '🏡', h5: '📐' };
async function wire(page) {
  await page.route('**/rest/v1/**', async (route) => {
    const url = route.request().url();
    const json = (d) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(d) });
    if (url.includes('/rpc/mp_nearby_listings')) {
      const b = JSON.parse(route.request().postData() || '{}');
      if (b.p_listing_kind === 'item') return json(b.p_category_id === 'veh_two' ? [items[0]] : items);
      if (b.p_listing_kind === 'property') return json(b.p_category_id === 'rent_house' ? homes.slice(0, 2) : homes);
const f = (key, label_en, field_type, is_required, options = null, placeholder_en = null) => ({ key, label_en, field_type, is_required, options, placeholder_en, sort_order: 0 });
const fields = {
  veh_two: [f('vehicle_type', 'Type', 'select', true, ['Bike', 'Scooter', 'Electric scooter']), f('brand', 'Brand', 'select', true, ['Hero', 'Honda', 'Bajaj', 'TVS', 'Other']),
    f('model', 'Model', 'text', false, null, 'Example: Splendor Plus'), f('year', 'Year', 'number', true, null, 'Example: 2019'), f('km_driven', 'KM driven', 'number', true, null, 'Example: 25000'),
    f('owners', 'Owner', 'select', false, ['1st owner', '2nd owner', '3rd owner or more']), f('rc_available', 'RC available', 'yesno', false), f('insurance', 'Insurance', 'select', false, ['Valid', 'Expired', 'Not sure'])],
  rent_house: [f('bhk', 'BHK / Type', 'select', true, ['1 BHK', '2 BHK', '3 BHK', '4+ BHK', 'Independent house']), f('furnishing', 'Furnishing', 'select', false, ['Unfurnished', 'Semi-furnished', 'Fully furnished']),
    f('area_sqft', 'Area (sq ft)', 'number', false), f('poster_type', 'Posted by', 'select', true, ['Owner', 'Broker']), f('rent_to', 'Rent to', 'select', false, ['Family', 'Bachelors (boys)', 'Bachelors (girls)', 'Anyone'])],
};
async function wire(page) {
  await page.route('**/rest/v1/**', async (route) => {
    const url = route.request().url();
    const json = (d) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(d) });
    if (url.includes('/rpc/mp_nearby_listings')) {
      const b = JSON.parse(route.request().postData() || '{}');
      if (b.p_listing_kind === 'item') return json(items);
      if (b.p_listing_kind === 'property') return json(homes);
      return json([...homes.slice(0, 2), ...items.slice(0, 2)]);
    }
    if (url.includes('/rpc/mp_category_counts')) return json([{ category_id: 'property', n: 5 }, { category_id: 'rent_house', n: 2 }, { category_id: 'veh_two', n: 1 }]);
    if (url.includes('/city_sections')) return json({ food_on: false, stores_on: false });
    if (url.includes('/mp_settings')) return json({ marketplace_enabled: true, post_radius_km: 5, banner_title: null, banner_subtitle: null, contact_unlock_enabled: false, contact_unlock_amount: 0, boost_enabled: false, boost_price: 0, boost_days: 7, seller_review_hours: 6, require_listing_video: true, require_place_selfie: false, show_seller_video: false, show_listing_video: false });
    if (url.includes('/mp_category_fields')) { const id = new URL(url).searchParams.get('category_id')?.replace('eq.', ''); return json(fields[id] ?? []); }
    if (url.includes('/mp_categories')) return json(cats);
    if (url.includes('/mp_seller_profiles')) return json({ status: 'verified', display_name: 'Basavaraj', rejection_reason: null });
    if (url.includes('/mp_listings')) return json([]);
    return json([]);
  });
  await page.route('**/storage/v1/object/public/**', async (route) => {
    const id = route.request().url().split('/').pop().replace('.jpg', '');
    const i = Object.keys(emoji).indexOf(id);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><rect width="300" height="300" fill="${colors[(i + 11) % 11]}"/><text x="150" y="190" font-size="130" text-anchor="middle">${emoji[id] ?? '📦'}</text></svg>`;
    await route.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg });
  });
  await page.route(/googletagmanager|google-analytics|firebase|gstatic|googleapis/, (r) => r.abort());
}
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, geolocation: { latitude: 15.77, longitude: 76.76 }, permissions: ['geolocation'] });
const page = await ctx.newPage();
await wire(page);
page.on('pageerror', (e) => console.log('pageerror', e.message));
const shot = async (name, full = false) => { await page.waitForTimeout(900); await page.screenshot({ path: `${out}/${name}.png`, fullPage: full }); console.log('shot', name); };
const go = async (path, text) => {
  await page.goto(base + '/preview-mo.html?p=' + encodeURIComponent(path), { waitUntil: 'load' });
  await page.getByText(text).first().waitFor({ timeout: 20000 }).catch(() => console.log('missing', text, 'on', path));
  await page.waitForTimeout(1200);
};
await go('/', 'Post free ad'); await shot('01_home', true);
await go('/search', 'Plot'); await shot('02_search');
await go('/market/s/property', '2 BHK house near Gandhi Circle'); await shot('03_property', true);
await go('/market/s/item', 'Hero Splendor'); await shot('04_second_hand', true);
await go('/market/post?section=item', 'What are you selling'); await shot('05_post_item_1_type', true);
await page.getByText('Bikes & Scooters').first().click(); await page.getByText('About it').first().waitFor().catch(() => console.log('no About it'));
await shot('06_post_item_2_details', true);
await page.getByPlaceholder('0', { exact: true }).first().fill('38000').catch((e) => console.log('price', e.message));
await page.getByRole('button', { name: 'Bike', exact: true }).click().catch((e) => console.log('bike', e.message));
await page.getByRole('button', { name: 'Honda', exact: true }).click().catch((e) => console.log('honda', e.message));
await page.getByPlaceholder('Example: 2019').fill('2019').catch((e) => console.log('year', e.message));
await page.getByPlaceholder('Example: 25000').fill('25000').catch((e) => console.log('km', e.message));
await page.getByRole('button', { name: 'Next', exact: true }).click().catch((e) => console.log('next', e.message));
await page.getByText('Your post').first().waitFor({ timeout: 10000 }).catch(() => console.log('no step 3'));
await shot('07_post_item_3_photos', true);
await go('/market/post?section=property', 'Houses & Flats (Rent)'); await shot('08_post_property_1_type', true);
await page.getByText('Houses & Flats (Rent)').first().click(); await page.getByText('About it').first().waitFor().catch(() => console.log('no About it'));
await shot('09_post_property_2_details', true);
await go('/market/sell', 'Post'); await shot('10_my_ads', true);
await go('/profile', 'My Ads'); await shot('11_account', true);
await ctx.close();
await browser.close();
