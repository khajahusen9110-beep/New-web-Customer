import { useEffect, useState } from 'react';
import { BadgeCheck, Box, Clock, MapPin, Sparkles, Star, Store as StoreIcon, Tag, Bike } from 'lucide-react';
import { getCheckoutFees } from '../../lib/fees';
import { useSession } from '../../store/session';
import { getStoreRatingSummary, MIN_REVIEWS_FOR_STARS, type StoreMenu, type StoreRatingSummary } from '../../lib/stores';
import { opensLabel } from '../../lib/storesRules';

type Store = StoreMenu['store'];

/** Wide photo of the shop with the open / closed chip on it. */
export function StoreHero({ s }: { s: Store }) {
  return (
    <div className="store-hero" data-testid="store-hero">
      {s.banner_url ? <img src={s.banner_url} alt="" /> : <StoreIcon size={64} />}
      <span className="store-hero-shade" />
      <span className={`store-hero-chip ${s.is_open ? 'open' : 'closed'}`}>{s.is_open ? '● Open now' : 'Closed now'}</span>
    </div>
  );
}

/** Name, tick, category, stars and address as a card overlapping the photo, then the 3-fact strip. */
export function StoreInfo({ s }: { s: Store }) {
  const [r, setR] = useState<StoreRatingSummary | null>(null);
  useEffect(() => { let on = true; void getStoreRatingSummary(s.id).then((x) => on && setR(x)); return () => { on = false; }; }, [s.id]);
  const cityId = useSession((x) => x.selectedCity?.id ?? null);
  const [fee, setFee] = useState<number | null>(null);
  useEffect(() => { let on = true; void getCheckoutFees(cityId, 0, 0, 'store', 1).then((f) => on && setFee(f ? f.delivery_fee : null)); return () => { on = false; }; }, [cityId]);
  const stars = r && r.review_count >= MIN_REVIEWS_FOR_STARS && r.avg_rating != null ? r : null;
  return (
    <>
      <div className="store-info-card">
        <div className="sic-name">{s.logo_url && <img className="sc3-logo big" src={s.logo_url} alt="" />}<strong>{s.name}</strong>{s.is_verified && <BadgeCheck size={22} className="sv2-verified" aria-label="Verified by SND Mart" data-testid="store-verified" />}</div>
        {s.is_verified && <div className="small bold text-primary">Checked by SND Mart</div>}
        {s.category_name && <div className="muted">{s.category_name}</div>}
        {stars ? <div className="sic-rate"><Star size={17} fill="currentColor" /> <b>{stars.avg_rating!.toFixed(1)}</b> <span>({stars.review_count} ratings)</span></div>
          : r ? <div className="sic-new"><Sparkles size={14} /> New on SND Mart</div> : null}
        {s.address && <div className="muted small"><MapPin size={14} /> {s.address}</div>}
      </div>
      <div className="store-strip">
        <div><Clock size={22} /><span>{s.is_open ? 'Open now' : 'Closed now'}</span><b>{s.is_open ? 'Taking orders' : (() => { const o = opensLabel(s); return o ? o.replace(/^(Usually opens|Opens) /, '').replace(/^./, (c) => c.toUpperCase()) : 'Opens later'; })()}</b></div>
        {s.prep_minutes != null && <div><Box size={22} /><span>Packs in</span><b>~{s.prep_minutes} min</b></div>}
        <div><Bike size={22} /><span>Delivery</span><b>{fee != null ? `₹${fee}` : 'Available'}</b></div>
      </div>
    </>
  );
}

/** Category tiles with the photo of one of their products; "Top Picks" first. */
export function StoreCatTiles({ menu, cat, onSelect }: { menu: StoreMenu; cat: string; onSelect: (id: string) => void }) {
  const photo = (id: string) => menu.products.find((p) => p.category_id === id && p.image_url)?.image_url ?? null;
  const tiles = [{ id: 'rec', name: 'Top Picks', url: menu.products.find((p) => p.image_url)?.image_url ?? null }, ...menu.categories.map((c) => ({ id: c.id, name: c.name, url: photo(c.id) }))];
  return (
    <div className="cat-tiles" role="tablist" aria-label="Product categories">
      {tiles.map((t) => (
        <button key={t.id} className={cat === t.id ? 'active' : ''} onClick={() => onSelect(t.id)}>
          <span className="ct-img">{t.url ? <img src={t.url} alt="" loading="lazy" /> : t.id === 'rec' ? <Star size={26} /> : <Tag size={26} />}</span>
          <span className="ct-name">{t.name}</span>
        </button>
      ))}
    </div>
  );
}

// The shop page has no Call button any more: customers do not call shops and the shop's number is not shown.
export function StoreCallPill(_props: { phone?: string | null }) {
  return null;
}
