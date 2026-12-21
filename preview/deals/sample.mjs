// the default category photos from the SQL (Unsplash, free licence)
export const PHOTOS = {
  mobiles: 'https://images.unsplash.com/photo-1555234466-2c12c906a901', electronics: 'https://images.unsplash.com/photo-1641961924002-913bd679ee1e',
  fashion_men: 'https://images.unsplash.com/photo-1629426958003-35a5583b2977', fashion_women: 'https://images.unsplash.com/photo-1761090617068-f1b3257d27ad',
  footwear: 'https://images.unsplash.com/photo-1608229751021-ed4bd8677753', watches: 'https://images.unsplash.com/photo-1521127376958-80338b32f37b',
  beauty: 'https://images.unsplash.com/photo-1598528738936-c50861cc75a9', home_kitchen: 'https://images.unsplash.com/photo-1556910602-38f53e68e15d',
  grocery: 'https://images.unsplash.com/photo-1765480953875-a7338f896e91', kids: 'https://images.unsplash.com/photo-1777351396220-9a3801de44df',
  health: 'https://images.unsplash.com/photo-1704223523501-aaac6f3a7971', books: 'https://images.unsplash.com/photo-1660593089599-f8e50f5204b6',
  travel: 'https://images.unsplash.com/reserve/GBjvTQTou2D0KTHomMoA_IMG_1568.JPG', other: 'https://images.unsplash.com/photo-1576072446584-4955dfe17b86',
};
const day = (n) => new Date(Date.now() + 5.5 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
export const categories = [
  ['mobiles', 'Mobiles', 'phone', '#2563EB', 18], ['electronics', 'Electronics', 'tv', '#0891B2', 26], ['fashion_men', "Men's Fashion", 'shirt', '#1D4ED8', 41],
  ['fashion_women', "Women's Fashion", 'dress', '#DB2777', 57], ['footwear', 'Footwear', 'shoe', '#B45309', 22], ['watches', 'Watches & Bags', 'watch', '#7C3AED', 15],
  ['beauty', 'Beauty', 'beauty', '#E11D48', 33], ['home_kitchen', 'Home & Kitchen', 'home', '#059669', 29], ['kids', 'Kids & Baby', 'baby', '#F59E0B', 12],
  ['health', 'Health & Fitness', 'health', '#DC2626', 9], ['books', 'Books & Courses', 'book', '#4F46E5', 7], ['travel', 'Travel', 'plane', '#0EA5E9', 6],
].map(([id, name, icon, color, count]) => ({ id, name, name_kn: null, icon, color, count, image_url: PHOTOS[id] }));
export const stores = [['ajio', 'Ajio', 64], ['myntra', 'Myntra', 52], ['amazon', 'Amazon', 47], ['tatacliq', 'Tata Cliq', 21], ['pepperfry', 'Pepperfry', 14], ['firstcry', 'FirstCry', 12], ['plum', 'Plum', 9]]
  .map(([id, name, count]) => ({ id, name, logo_url: `https://img.test/logo/${name.split(' ')[0]}.svg`, count }));
let n = 0;
const d = (store, cat, title, o = {}) => {
  const s = stores.find((x) => x.id === store); n++;
  return { id: `d${n}`, title, category_id: cat, store_id: s.id, store_name: s.name, store_logo: s.logo_url,
    image_url: null, store_cover: null, category_image: PHOTOS[cat] ?? null, offer_type: o.code ? 'coupon' : 'deal', coupon_code: o.code ?? null,
    original_price: o.mrp ?? null, deal_price: o.price ?? null, percent_off: o.pct ?? null, ends_on: o.ends != null ? day(o.ends) : null, featured: !!o.featured };
};
export const featured = [
  d('ajio', 'fashion_men', 'Flat 50-80% off on top brands. Extra 10% with code', { pct: 80, code: 'AJIO10', featured: true }),
  d('amazon', 'mobiles', 'Redmi Note 14 5G (8 GB, 128 GB) at its lowest price', { pct: 31, price: 13999, mrp: 20299, img: true, featured: true }),
  d('myntra', 'fashion_women', 'End of Reason Sale: up to 70% off on ethnic wear', { pct: 70, featured: true }),
];
export const ending = [
  d('myntra', 'footwear', 'Puma & Adidas running shoes, up to 60% off', { pct: 60, ends: 0 }),
  d('tatacliq', 'watches', 'Fossil & Titan watches, flat 40% off', { pct: 40, price: 4797, mrp: 7995, img: true, ends: 1 }),
  d('plum', 'beauty', 'Buy 2 get 2 free on all skincare', { code: 'B2G2', ends: 2 }),
  d('pepperfry', 'home_kitchen', 'Sofas from ₹14,999 + extra ₹2,000 off', { pct: 45, ends: 1 }),
  d('firstcry', 'kids', 'Kids winter wear, flat 50% off', { pct: 50, ends: 2 }),
];
export const mobiles = [featured[1], d('amazon', 'mobiles', 'Samsung Galaxy M35 5G (6 GB, 128 GB)', { pct: 28, price: 14499, mrp: 19999, img: true }),
  d('tatacliq', 'mobiles', 'iPhone 15 (128 GB) with bank offer', { pct: 12, price: 61999, mrp: 69900, img: true, ends: 4 }), d('amazon', 'mobiles', 'Up to ₹3,000 off on realme phones'),
  d('amazon', 'mobiles', 'OnePlus Nord CE4 Lite, ₹2,000 bank discount', { price: 17999, mrp: 19999, img: true })];
export const women = [featured[2], d('ajio', 'fashion_women', 'Kurtas & kurta sets under ₹599', { pct: 65, code: 'KURTA15' }), d('myntra', 'fashion_women', 'Biba, W & Aurelia: min. 50% off', { pct: 50 }),
  d('ajio', 'fashion_women', 'Save up to 70% on premium lingerie', { pct: 70, ends: 5 }), d('myntra', 'fashion_women', 'Sarees from ₹499', { pct: 60 })];
export const beauty = [d('plum', 'beauty', 'Vitamin C face serum 30 ml', { pct: 25, price: 486, mrp: 649, img: true }), ending[2], d('myntra', 'beauty', 'Lakme & Maybelline: up to 40% off', { pct: 40 })];
export const home = { enabled: true, disclosure: 'Sndmart earns a small commission when you buy through these links. Your price stays the same.', total: 275,
  categories, stores, featured, ending_soon: ending,
  shelves: [{ category_id: 'mobiles', name: 'Mobiles', deals: mobiles }, { category_id: 'fashion_women', name: "Women's Fashion", deals: women }, { category_id: 'beauty', name: 'Beauty', deals: beauty }] };
export const listMen = [featured[0], d('myntra', 'fashion_men', 'Roadster & HRX t-shirts, buy 3 for ₹999', { pct: 55, code: 'TEE3' }),
  d('ajio', 'fashion_men', "Levi's jeans, flat 40% off", { pct: 40, price: 1799, mrp: 2999, img: true }), d('tatacliq', 'fashion_men', 'Allen Solly formal shirts from ₹899', { pct: 45, ends: 3 }),
  d('ajio', 'fashion_men', "Men's winter jackets, 60-80% off", { pct: 80, ends: 0 }), d('amazon', 'fashion_men', 'US Polo Assn. polos, up to 60% off', { pct: 60, price: 699, mrp: 1749, img: true }),
  d('myntra', 'fashion_men', 'Jack & Jones: flat 50% off', { pct: 50 }), d('ajio', 'fashion_men', 'Ethnic kurtas for men under ₹799', { pct: 55, code: 'ETHNIC' }),
  d('tatacliq', 'fashion_men', 'Peter England blazers, 40% off', { pct: 40, price: 3599, mrp: 5999, img: true }), d('amazon', 'fashion_men', 'Track pants combo of 2 at ₹549', { pct: 63 })];
export const detail = { ...featured[0], description: "Shop top brands like Levi's, Puma, US Polo Assn. and more at 50 to 80% off. Use the code at checkout for an extra 10% off on orders above ₹1,499.",
  terms: 'Valid on select styles. Extra 10% off up to ₹500 on orders above ₹1,499. One use per customer.', disclosure: home.disclosure, similar: listMen.slice(1, 6) };
