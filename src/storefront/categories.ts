// What makes a website feel like THIS kind of shop: words, icons and the "how to order" steps for every Sndmart store
// category. Only words that are true for any shop of the category: a promise ("fresh every day", "BIS hallmarked") is
// never written here, the shop picks those itself in the vendor app (design.highlights).
// Pure data, no imports: `npm test` checks it.

export interface CategoryWords {
  /** banner heading and line while the shop has written none */
  headline: string;
  line: string;
  button: string;
  /** search box */
  search: string;
  featured: string;
  /** heading over the category tiles */
  browse: string;
  /** the shop's main icon, and more for the drawn banner */
  icon: string;
  art: [string, string, string, string];
  /** which "how to order" fits */
  steps: 'quick' | 'made' | 'browse';
}

export const GENERIC: CategoryWords = {
  headline: '', line: '', button: 'Shop now', search: 'Search products', featured: 'Top picks', browse: 'Shop by category',
  icon: 'ShoppingBasket', art: ['ShoppingBasket', 'Package', 'Gift', 'Star'], steps: 'quick',
};

const w = (headline: string, line: string, search: string, featured: string, browse: string, icons: string, o: Partial<CategoryWords> = {}): CategoryWords => {
  const [icon, ...art] = icons.split(' ');
  return { ...GENERIC, headline, line, search, featured, browse, icon, art: art as CategoryWords['art'], ...o };
};

/** Keys are store_categories.key. */
export const CATEGORIES: Record<string, CategoryWords> = {
  kirana: w('Your groceries, in one order', 'Rice, dal, oil, snacks and everything for the kitchen', 'Search rice, oil, biscuits…', 'Most needed at home', 'Shop by aisle', 'ShoppingBasket Wheat Egg Cookie Milk', { button: 'Start shopping' }),
  vegetables_fruits: w('Vegetables and fruits for your kitchen', 'Pick what you need, by the kilo or by the piece', 'Search tomato, onion, mango…', 'Picks of the day', 'What are you cooking?', 'Carrot Apple Banana Cherry Citrus', { button: 'Fill your basket' }),
  bakery_sweets: w('Cakes and bakes for every celebration', 'Choose a cake, write the name on it and pick your time', 'Search cakes, pastries, sweets…', 'Loved for parties', 'What are we celebrating?', 'CakeSlice Cake Cookie Croissant Candy', { button: 'Choose a cake', steps: 'made' }),
  dairy: w('Milk, curd and more for your morning', 'Order dairy for the day, straight from the shop', 'Search milk, curd, paneer…', 'On the table every day', 'Shop dairy', 'Milk Milk Egg Coffee IceCreamBowl', { button: 'Order dairy' }),
  dry_fruits: w('Dry fruits and nuts, for home and for gifts', 'Almonds, cashews, dates, mixes and gift boxes', 'Search almonds, cashews, dates…', 'Good to gift', 'Shop by type', 'Nut Nut Cherry Gift Cookie', { button: 'See the collection' }),
  meat_fish: w('Meat, chicken and fish for today’s meal', 'Choose the cut and the weight you need', 'Search chicken, mutton, fish…', 'Popular cuts', 'Choose your cut', 'Drumstick Beef Fish Drumstick Utensils', { button: 'Order now' }),
  ice_cream: w('Ice cream time', 'Cups, cones, tubs and frozen treats', 'Search flavours, tubs, frozen…', 'Favourite scoops', 'Pick your treat', 'IceCreamCone IceCreamBowl Snowflake Cherry Candy', { button: 'Pick a flavour' }),
  electronics: w('Mobiles, gadgets and appliances', 'Compare the details and order from your own shop', 'Search mobiles, earphones, TV…', 'Popular right now', 'Shop by device', 'Smartphone Laptop Headphones Tv Speaker', { button: 'See the range' }),
  stationery: w('Everything for school and office', 'Books, notebooks, pens and art supplies', 'Search books, pens, notebooks…', 'Back-to-school picks', 'Shop by shelf', 'BookOpen Pencil NotebookPen Ruler Backpack'),
  baby_kids: w('Little things for little ones', 'Clothes, toys and care for babies and kids', 'Search clothes, toys, diapers…', 'Parents pick these', 'Shop for your little one', 'Baby ToyBrick Shirt Star Heart'),
  pets: w('Everything your pet needs', 'Food, treats, toys and care', 'Search dog food, cat litter, toys…', 'Pets love these', 'Who are you shopping for?', 'PawPrint Bone Dog Cat Heart'),
  gifts_flowers: w('Say it with flowers and gifts', 'Add your message and pick the day', 'Search roses, bouquets, hampers…', 'Bouquets people love', 'What is the occasion?', 'Flower2 Flower Gift Heart PartyPopper', { button: 'Send a gift', steps: 'made' }),
  personalised: w('Gifts with your photo and your name', 'Frames, mugs and more, made only for you', 'Search frames, mugs, name gifts…', 'Made for memories', 'Choose what we make for you', 'Image Camera Coffee Gift Heart', { button: 'Make yours', steps: 'made' }),
  printing: w('Cards, banners and prints, your way', 'Send your text or design, we print it', 'Search visiting cards, banners…', 'Printed most', 'What shall we print?', 'Printer FileText Sticker Image Palette', { button: 'Start printing', steps: 'made' }),
  beauty: w('Beauty picks for you', 'Skin, hair, make-up and fragrance from one shop', 'Search lipstick, cream, shampoo…', 'The beauty shelf', 'Shop your routine', 'Sparkles Brush Droplet Flower2 Heart', { button: 'Explore beauty' }),
  footwear: w('Find your next pair', 'Shoes, sandals and slippers in your size', 'Search shoes, sandals, size 8…', 'New on the shelf', 'Shop by style', 'Footprints Footprints Star Zap Trophy', { button: 'Find your pair' }),
  jewellery: w('Jewellery for the days that matter', 'Necklaces, rings, bangles and earrings', 'Search rings, bangles, chains…', 'The collection', 'Shop by piece', 'Gem Gem Crown Sparkles Heart', { button: 'View the collection', steps: 'browse' }),
  watches: w('Time, worn well', 'Watches and accessories for every day', 'Search watches, straps, sunglasses…', 'Chosen pieces', 'Shop by style', 'Watch Watch Clock Glasses Gem', { button: 'See the watches' }),
  bags: w('Bags for work, school and travel', 'Backpacks, handbags, trolleys and wallets', 'Search backpacks, trolleys, purses…', 'Ready for the road', 'Shop by use', 'Backpack Luggage Handbag Briefcase Wallet', { button: 'See the bags' }),
  home_kitchen: w('For the heart of your home', 'Cookware, storage and useful things for every room', 'Search cookers, bottles, storage…', 'Useful every day', 'Shop by room', 'CookingPot Utensils Coffee Lamp Home'),
  furniture: w('Furniture and decor for your home', 'Sofas, beds, tables and the finishing touches', 'Search sofas, beds, tables…', 'Made to live with', 'Shop by room', 'Sofa Armchair Lamp BedDouble Table', { button: 'See the furniture', steps: 'browse' }),
  hardware: w('Tools and hardware for every job', 'Find it by size, brand or item', 'Search drill, screws, paint…', 'Asked for most', 'Shop by department', 'Hammer Wrench Drill Ruler PaintRoller', { button: 'Find your item' }),
  electrical: w('Lights, wires, fans and switches', 'Find it by wattage, size or brand', 'Search LED, wire, switch, fan…', 'Asked for most', 'Shop by department', 'Lightbulb Plug Zap Fan Cable', { button: 'Find your item' }),
  plumbing: w('Pipes, taps and bathroom fittings', 'Find it by size, brand or item', 'Search taps, pipes, basins…', 'Asked for most', 'Shop by department', 'ShowerHead Droplets Bath Wrench Toilet', { button: 'Find your item' }),
  sports_toys: w('Play more, every day', 'Sports gear, fitness and toys for all ages', 'Search bats, footballs, toys…', 'Top of the game', 'Choose your game', 'Volleyball Trophy Dumbbell ToyBrick Gamepad2', { button: 'Let’s play' }),
  automobile: w('Parts and accessories for your vehicle', 'Find it by vehicle, brand or item', 'Search oil, covers, helmets…', 'For the road', 'Shop by part', 'Car Cog Bike Wrench Fuel', { button: 'Find a part' }),
  agri: w('Seeds, tools and supplies for your farm', 'Find it by crop, brand or item', 'Search seeds, sprayers, tools…', 'For this season', 'Shop by need', 'Sprout Tractor Leaf Droplets Wheat', { button: 'See the supplies' }),
  pooja: w('Everything for your pooja', 'Diyas, incense, idols and kits for every festival', 'Search diya, agarbatti, camphor…', 'For the festival', 'Shop by ritual', 'Flame Bell Flower2 Star Leaf', { button: 'See pooja items' }),
  cleaning: w('A clean home, made easy', 'Cleaners, brushes and paper for home and office', 'Search cleaners, mops, tissues…', 'Everyday cleaning', 'Shop by job', 'SprayCan Sparkles Droplets WashingMachine Trash2', { button: 'Stock up' }),
};

export const wordsFor = (key: string | null | undefined): CategoryWords => (key && CATEGORIES[key]) || GENERIC;

/** The icon of one of the shop's own categories ("Tea & Coffee" -> a cup); the shop's main icon when nothing fits. */
const TILE_ICONS: [RegExp, string][] = [
  [/ice ?cream|kulfi|cone|scoop/, 'IceCreamCone'], [/frozen|cold (?!drink)/, 'Snowflake'], [/cake|pastr/, 'CakeSlice'], [/bread|bun|croissant|puff|toast/, 'Croissant'],
  [/chocolate|sweet|candy|mithai|laddu|dessert/, 'Candy'], [/cookie|biscuit|snack|namkeen|chips/, 'Cookie'], [/coffee|tea\b|drink|juice|beverage|mug/, 'Coffee'], [/egg/, 'Egg'],
  [/milk|curd|dahi|paneer|cheese|butter|ghee|lassi|dairy/, 'Milk'], [/fish|prawn|sea ?food|crab/, 'Fish'], [/chicken|mutton|meat|lamb/, 'Drumstick'],
  [/dry ?fruit|almond|badam|cashew|kaju|raisin|kishmish|walnut|dates|nuts?\b|seeds mix/, 'Nut'], [/lea[fv]|greens|spinach|palak|herb/, 'Leaf'], [/fruit|mango|apple/, 'Apple'], [/veg|onion|potato|tomato/, 'Carrot'],
  [/notebook|copies|diary|register/, 'NotebookPen'], [/book|guide|novel/, 'BookOpen'], [/pencil|\bpens?\b|marker/, 'Pencil'], [/school ?bag|backpack/, 'Backpack'], [/geometry|scale\b|measure/, 'Ruler'], [/\bart\b|colou?r|craft/, 'Palette'],
  [/rice|atta|flour|dal|pulse|grain|wheat|masala|spice|oil & /, 'Wheat'], [/diaper|baby|infant|newborn/, 'Baby'], [/toy|puzzle|block|doll/, 'ToyBrick'],
  [/\bdogs?\b|puppy/, 'Dog'], [/\bcats?\b|kitten|litter/, 'Cat'], [/\bpets?\b|treat/, 'Bone'],
  [/bouquet|flower|rose|garland|mala\b/, 'Flower2'], [/gift|hamper|combo|box/, 'Gift'], [/birthday|party|balloon/, 'PartyPopper'], [/anniversary|love|wedding/, 'Heart'], [/frame|canvas/, 'Image'], [/photo|album/, 'Camera'],
  [/visiting|card|invitation|letter|bill book|pamphlet|flyer/, 'FileText'], [/banner|flex|poster|board/, 'Image'], [/sticker|label/, 'Sticker'], [/print/, 'Printer'],
  [/lip|make ?up|nail|kajal|brush/, 'Brush'], [/skin|face|cream|lotion|hair|shampoo|serum/, 'Droplet'], [/perfume|fragrance|deo/, 'Sparkles'],
  [/sunglass|eyewear|glasses/, 'Glasses'], [/smart ?watch|watch|strap/, 'Watch'], [/clock/, 'Clock'], [/ring|necklace|gold|silver|bangle|earring|chain|pendant|jewel|diamond/, 'Gem'], [/bridal|crown/, 'Crown'],
  [/mobile|phone|tablet/, 'Smartphone'], [/laptop|computer|printer ink/, 'Laptop'], [/headphone|earphone|earbud|audio/, 'Headphones'], [/\btv\b|television/, 'Tv'], [/speaker|sound/, 'Speaker'], [/camera/, 'Camera'],
  [/trolley|luggage|suitcase|travel/, 'Luggage'], [/hand ?bag|purse|sling|tote/, 'Handbag'], [/wallet|belt/, 'Wallet'], [/office bag|laptop bag/, 'Briefcase'], [/shoe|sandal|slipper|sneaker|chappal|heel|boot|footwear/, 'Footprints'],
  [/bed|mattress|pillow/, 'BedDouble'], [/sofa|couch|recliner|living/, 'Sofa'], [/chair|stool/, 'Armchair'], [/table|desk|dining/, 'Table'], [/lamp|decor|mirror|wall/, 'Lamp'],
  [/cook|pan\b|pressure|kadai|vessel|steel/, 'CookingPot'], [/plate|spoon|cutlery|dinner|kitchen/, 'Utensils'], [/bottle|storage|container/, 'Package'],
  [/washing|laundry|detergent/, 'WashingMachine'], [/clean|soap|spray|phenyl|dish/, 'SprayCan'], [/mop|broom/, 'Brush'], [/tissue|paper/, 'Package'], [/dustbin|garbage/, 'Trash2'], [/cattle|animal|feed/, 'Wheat'],
  [/bulb|light|led/, 'Lightbulb'], [/wire|cable/, 'Cable'], [/\bfans?\b|cooler/, 'Fan'], [/switch|plug|socket|mcb/, 'Plug'], [/inverter|batter|power/, 'Zap'],
  [/tap|shower|faucet/, 'ShowerHead'], [/pipe|fitting|tank|pump|irrigation|drip/, 'Droplets'], [/toilet|commode/, 'Toilet'], [/basin|bath|sink/, 'Bath'],
  [/paint|roller/, 'PaintRoller'], [/drill|machine|grinder/, 'Drill'], [/screw|bolt|spanner|fasten|repair|spare|part/, 'Wrench'], [/hammer|tool/, 'Hammer'],
  [/cricket|foot ?ball|volley|ball|sport/, 'Volleyball'], [/gym|fitness|yoga|dumb/, 'Dumbbell'], [/trophy|medal/, 'Trophy'], [/game/, 'Gamepad2'],
  [/bike|cycle|helmet/, 'Bike'], [/engine|oil|lubric|fuel/, 'Fuel'], [/car\b|seat|vehicle/, 'Car'], [/tractor|harvest/, 'Tractor'], [/seed|plant|nursery/, 'Sprout'], [/fertil|organic|khad|pesticide|crop/, 'Leaf'],
  [/diya|incense|agarbatti|camphor|dhoop|candle|lamp oil/, 'Flame'], [/idol|murti|bell|mandir|temple/, 'Bell'], [/kit|festival/, 'Star'],
  [/shirt|cloth|dress|wear|uniform/, 'Shirt'],
];
export function tileIcon(name: string, shopIcon: string): string {
  const n = name.toLowerCase();
  return TILE_ICONS.find(([r]) => r.test(n))?.[1] ?? shopIcon;
}

export interface Step { icon: string; title: string; text: string }
/** "How to order", with only what this shop really offers. */
export function orderSteps(kind: CategoryWords['steps'], o: { delivery: boolean; pickup: boolean; cash: boolean; upi: boolean; ask: boolean }): Step[] {
  const get = o.delivery && o.pickup ? 'Home delivery or pickup, you choose' : o.delivery ? 'We bring it to your door' : 'Collect it at the shop';
  const pay = o.cash && o.upi ? 'Pay by UPI or cash' : o.upi ? 'Pay by UPI' : 'Pay in cash';
  if (kind === 'made')
    return [
      { icon: 'Heart', title: 'Choose', text: 'Pick the one you like' },
      { icon: 'Pencil', title: 'Make it yours', text: 'Add your message, or your photo where it is asked' },
      { icon: 'CalendarClock', title: 'Pick the time', text: `Tell us the day. ${get}.` },
    ];
  if (kind === 'browse')
    return [
      { icon: 'Eye', title: 'Look around', text: 'See photos, sizes and details' },
      { icon: 'MessageCircle', title: 'Ask us', text: o.ask ? 'Send a question or ask for a price on WhatsApp' : 'Call or visit the shop with any question' },
      { icon: 'Package', title: 'Order', text: `${pay}. ${get}.` },
    ];
  return [
    { icon: 'ShoppingBasket', title: 'Add to cart', text: 'Pick what you need' },
    { icon: 'Banknote', title: 'Pay', text: pay },
    { icon: 'Truck', title: 'Get it', text: get },
  ];
}

/** Icon of each promise a shop can pick (keys: website_highlight_list in the database). */
export const HIGHLIGHT_ICONS: Record<string, string> = {
  fresh_daily: 'Leaf', hand_picked: 'Hand', exact_weight: 'Scale', cut_clean: 'Scissors', kept_cold: 'Snowflake', fssai: 'BadgeCheck', own_kitchen: 'CookingPot', eggless: 'Egg', all_veg: 'Leaf',
  made_to_order: 'Heart', custom_design: 'Palette', proof_first: 'Eye', gift_wrap: 'Gift', same_day: 'Truck', original_brands: 'BadgeCheck', warranty: 'ShieldCheck', gst_bill: 'Receipt',
  easy_exchange: 'RefreshCw', size_help: 'Ruler', installation: 'Wrench', repair: 'Settings', expert_help: 'MessageCircle', bulk_rates: 'Package', hallmark: 'Award', certificate: 'FileText',
  licensed: 'BadgeCheck', safe_kids: 'ShieldCheck', book_lists: 'BookOpen', pooja_kits: 'Flame', party_orders: 'PartyPopper', home_try: 'Home',
};

const IST_MS = 5.5 * 3600_000;
export interface BookingDay { key: string; label: string; slots: { iso: string; label: string }[] }
const hourLabel = (h: number) => `${((h + 11) % 12) + 1} ${h % 24 < 12 ? 'AM' : 'PM'}`;
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** The days and one-hour times a customer can book, India time; the server checks the same rules again (website_schedule_problem). */
export function bookingDays(open: string | null, close: string | null, leadHours: number, now = Date.now(), days = 8): BookingDay[] {
  const from = mins(open ?? '09:00'), to = mins(close ?? '21:00');
  const inside = (h: number) => (from < to ? h * 60 >= from && (h + 1) * 60 <= to : from === to || h * 60 >= from || (h + 1) * 60 <= to);
  const ist = new Date(now + IST_MS), earliest = now + Math.max(leadHours, 1) * 3600_000;
  const out: BookingDay[] = [];
  for (let d = 0; out.length < days && d <= 14 + Math.ceil(leadHours / 24); d++) {
    const start = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + d) - IST_MS;
    const slots = [...Array(24).keys()].filter((h) => inside(h) && start + h * 3600_000 >= earliest).map((h) => ({ iso: new Date(start + h * 3600_000).toISOString(), label: `${hourLabel(h)} – ${hourLabel(h + 1)}` }));
    if (!slots.length) continue;
    const key = new Date(start + IST_MS).toISOString().slice(0, 10);
    out.push({ key, label: d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : new Date(start + IST_MS).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }), slots });
  }
  return out;
}
/** "Wed 31 Dec, 11 AM – 12 PM" */
export function bookedLabel(iso: string): string {
  const t = new Date(Date.parse(iso) + IST_MS), h = t.getUTCHours();
  return `${t.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}, ${hourLabel(h)} – ${hourLabel(h + 1)}`;
}

export type SortBy = 'shop' | 'low' | 'high' | 'offer';
interface Sortable { price?: number | null; mrp?: number | null; variants: { price: number }[]; brand?: string | null }
const priceOf = (i: Sortable) => i.variants[0]?.price ?? i.price;
/** How much below the MRP, in percent (0 when there is no MRP or the item is sold in sizes). */
export const percentOff = (i: Sortable) => (!i.variants.length && i.mrp && i.price != null && i.mrp > i.price ? Math.round(((i.mrp - i.price) / i.mrp) * 100) : 0);
/** Sorted copy; items without a price ("ask the shop") go last. */
export function sortItems<T extends Sortable>(items: T[], by: SortBy): T[] {
  if (by === 'shop') return items;
  const v = (i: T) => (by === 'offer' ? -percentOff(i) : priceOf(i) == null ? Infinity : by === 'low' ? priceOf(i)! : -priceOf(i)!);
  return [...items].sort((a, b) => Number(priceOf(a) == null) - Number(priceOf(b) == null) || v(a) - v(b));
}
/** Brand names with how many items each has, most items first; nothing when a filter would not help. */
export function brandList(items: Sortable[]): string[] {
  const n = new Map<string, number>();
  for (const i of items) if (i.brand) n.set(i.brand, (n.get(i.brand) ?? 0) + 1);
  return n.size < 2 || items.length < 6 ? [] : [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([b]) => b).slice(0, 15);
}
