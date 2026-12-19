import { ChevronRight, Clock, Flame, Gem, PiggyBank, Star } from 'lucide-react';
import { ProductImage } from '../ui';
import type { FoodHomeMeta } from '../../lib/repository';
import type { PriceTier, Vendor } from '../../lib/types';
import { deliveryEtaLabel, distanceLabel } from '../../lib/foodListing';
import { TIER_CLASS, TIER_ICON, TIER_LABEL, TIER_ORDER, tierBand } from './tiers';

// "Restaurants for every budget": one themed shelf per price tier (Luxury, Medium-range,
// Low-budget) with an animated gradient banner, tagline, price band and count, then a sideways row
// of restaurant cards styled for that tier (Luxury: dark gold "LUXE" cards).

const SHELF: Record<PriceTier, { tagline: string; ribbon: string; Ribbon: typeof Gem }> = {
  luxury: { tagline: 'Fine dining, delivered', ribbon: 'LUXE', Ribbon: Gem },
  medium: { tagline: 'Everyday favourites', ribbon: 'POPULAR', Ribbon: Flame },
  low_budget: { tagline: 'Big taste, small bill', ribbon: 'VALUE', Ribbon: PiggyBank },
};

/** Shelf cards show up to this many restaurants; "See all" opens the tier's full list. */
const SHELF_MAX = 10;

export function BudgetShelves({
  shelves,
  meta,
  isOpen,
  ratings,
  distancesKm,
  onSeeAll,
  onOpen,
  onIntent,
}: {
  shelves: Partial<Record<PriceTier, Vendor[]>>;
  meta: FoodHomeMeta | null;
  isOpen: (v: Vendor) => boolean;
  ratings: Record<string, number>;
  distancesKm: Record<string, number>;
  onSeeAll: (tier: PriceTier) => void;
  onOpen: (v: Vendor) => void;
  onIntent?: (v: Vendor) => void;
}) {
  const tiers = TIER_ORDER.filter((t) => (shelves[t]?.length ?? 0) > 0);
  if (!tiers.length) return null;
  return (
    <section className="budget-shelves" aria-label="Restaurants for every budget">
      <h3 className="budget-shelves-title">
        <span>Restaurants for every budget</span>
      </h3>
      {tiers.map((tier) => {
        const hotels = shelves[tier] ?? [];
        const count = meta?.tierCounts[tier] ?? hotels.length;
        // Open restaurants first.
        const shown = [...hotels].sort((a, b) => Number(isOpen(b)) - Number(isOpen(a))).slice(0, SHELF_MAX);
        const Icon = TIER_ICON[tier];
        const s = SHELF[tier];
        return (
          <div key={tier} className={`budget-shelf ${TIER_CLASS[tier]}`}>
            <button className="shelf-banner" onClick={() => onSeeAll(tier)}>
              <span className="shelf-icon">
                <Icon size={26} />
              </span>
              <span className="shelf-text">
                <small>RESTAURANTS</small>
                <strong>{TIER_LABEL[tier]}</strong>
                <span className="shelf-tagline">{s.tagline}</span>
                <span className="shelf-band">{tierBand(tier, meta)}</span>
              </span>
              <span className="shelf-cta">
                See all {count} <ChevronRight size={15} />
              </span>
            </button>
            <div className="shelf-row">
              {shown.map((v) => {
                const open = isOpen(v);
                const rating = ratings[v.id] ?? 0;
                const km = distancesKm[v.id];
                const eta = deliveryEtaLabel(km);
                return (
                  <button
                    key={v.id}
                    className={`shelf-card${open ? '' : ' closed'}`}
                    onClick={() => onOpen(v)}
                    onPointerDown={() => onIntent?.(v)}
                    onMouseEnter={() => onIntent?.(v)}
                  >
                    <span className="shelf-card-img">
                      <ProductImage url={v.banner_url} alt={v.name} grayscale={!open} width={320} />
                      <span className="shelf-ribbon">
                        <s.Ribbon size={12} /> {s.ribbon}
                      </span>
                      {rating > 0 && (
                        <span className="shelf-rating">
                          {rating.toFixed(1)} <Star size={10} fill="currentColor" />
                        </span>
                      )}
                      {!open && <span className="shelf-closed">Closed now</span>}
                    </span>
                    <span className="shelf-card-info">
                      <strong className="ellipsis">{v.name}</strong>
                      <span className="shelf-card-meta">
                        {eta ? (
                          <>
                            <Clock size={12} /> {eta}
                            {km != null && <> · {distanceLabel(km)}</>}
                          </>
                        ) : (
                          <span className="ellipsis">{v.address ?? (open ? 'Open now' : 'Closed now')}</span>
                        )}
                      </span>
                    </span>
                  </button>
                );
              })}
              {count > shown.length && (
                <button className="shelf-see-all" onClick={() => onSeeAll(tier)}>
                  <span className="shelf-see-all-circle">
                    <ChevronRight size={22} />
                  </span>
                  See all
                  <small>{count} restaurants</small>
                </button>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}
