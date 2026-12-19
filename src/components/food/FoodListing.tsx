import type { ReactNode } from 'react';
import { Check, ChevronDown, Clock, Heart, Leaf, MapPin, Percent, Star } from 'lucide-react';
import { Modal, ProductImage, ResizedImg } from '../ui';
import { HotelItemCarousel } from './HotelItemCarousel';
import type { DishCategory, TopItem } from '../../lib/repository';
import type { Vendor } from '../../lib/types';
import { useFoodPrefs } from '../../lib/foodPrefs';
import {
  FOOD_SORT_LABEL,
  deliveryEtaLabel,
  distanceLabel,
  foodFiltersCount,
  priceTierLabel,
  type FoodListFilters,
  type FoodListSort,
} from '../../lib/foodListing';

// Food home pieces in the Zomato / Swiggy style, with Sndmart's own colours: Veg mode switch,
// "What's on your mind?" circles, sticky filter chips + Sort sheet, and the big restaurant card.

/** VEG mode switch: hides dishes that aren't marked veg everywhere in the food section. */
export function VegModeToggle() {
  const vegMode = useFoodPrefs((s) => s.vegMode);
  const setVegMode = useFoodPrefs((s) => s.setVegMode);
  return (
    <button
      role="switch"
      aria-checked={vegMode}
      className={`veg-mode-toggle${vegMode ? ' on' : ''}`}
      onClick={() => setVegMode(!vegMode)}
      title={vegMode ? 'Veg mode is on: only dishes marked veg are shown' : 'Show only veg dishes'}
    >
      <span className="veg-mode-label">
        <Leaf size={13} /> VEG
      </span>
      <span className="veg-mode-track">
        <span className="veg-mode-thumb" />
      </span>
    </button>
  );
}

/** "What's on your mind?" dish circles; tapping one shows the restaurants that serve it. */
export function FoodMindCircles({
  dishes,
  selectedKey,
  onSelect,
}: {
  dishes: DishCategory[];
  selectedKey: string | null;
  onSelect: (key: string | null) => void;
}) {
  if (!dishes.length) return null;
  return (
    <section className="mind-section">
      <h3 className="mind-title">What's on your mind?</h3>
      <div className="mind-row">
        {dishes.map((d) => {
          const on = d.key === selectedKey;
          return (
            <button key={d.key} className={`mind-item${on ? ' selected' : ''}`} onClick={() => onSelect(on ? null : d.key)} aria-pressed={on}>
              <span className="mind-img">{d.imageUrl ? <ResizedImg url={d.imageUrl} width={96} /> : <span className="mind-fallback">{d.name.slice(0, 1)}</span>}</span>
              <span className="mind-name">{d.name}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Sticky row of filter chips over the restaurant list. */
export function FoodFilterBar({
  filters,
  onChange,
  onOpenSort,
  hasLocation,
}: {
  filters: FoodListFilters;
  onChange: (f: FoodListFilters) => void;
  onOpenSort: () => void;
  /** Nearby needs the customer's address pin; without it the chip is hidden. */
  hasLocation: boolean;
}) {
  const count = foodFiltersCount(filters);
  const chip = (on: boolean, label: ReactNode, toggle: () => void, key: string) => (
    <button key={key} className={`food-filter-chip${on ? ' on' : ''}`} aria-pressed={on} onClick={toggle}>
      {label}
    </button>
  );
  return (
    <div className="food-filter-bar" role="toolbar" aria-label="Filter restaurants">
      <button className={`food-filter-chip sort${filters.sort !== 'relevance' ? ' on' : ''}`} onClick={onOpenSort}>
        {count > 0 && <span className="food-filter-count">{count}</span>}
        {filters.sort === 'relevance' ? 'Sort' : FOOD_SORT_LABEL[filters.sort].split(':')[0]} <ChevronDown size={14} />
      </button>
      {chip(filters.ratingFourPlus, <>Rating 4.0+</>, () => onChange({ ...filters, ratingFourPlus: !filters.ratingFourPlus }), 'rating')}
      {chip(filters.openNow, <>Open now</>, () => onChange({ ...filters, openNow: !filters.openNow }), 'open')}
      {hasLocation && chip(filters.nearby, <>Nearby</>, () => onChange({ ...filters, nearby: !filters.nearby }), 'near')}
      {chip(
        filters.favouritesOnly,
        <>
          <Heart size={13} fill={filters.favouritesOnly ? 'currentColor' : 'none'} /> Favourites
        </>,
        () => onChange({ ...filters, favouritesOnly: !filters.favouritesOnly }),
        'fav',
      )}
    </div>
  );
}

/** Sort options sheet. */
export function FoodSortSheet({
  open,
  value,
  hasLocation,
  onPick,
  onClose,
}: {
  open: boolean;
  value: FoodListSort;
  hasLocation: boolean;
  onPick: (s: FoodListSort) => void;
  onClose: () => void;
}) {
  const options = (Object.keys(FOOD_SORT_LABEL) as FoodListSort[]).filter((s) => s !== 'distance' || hasLocation);
  return (
    <Modal open={open} onClose={onClose} title="Sort by">
      <div className="food-sort-list" role="radiogroup">
        {options.map((s) => (
          <button
            key={s}
            role="radio"
            aria-checked={value === s}
            className={`food-sort-option${value === s ? ' on' : ''}`}
            onClick={() => {
              onPick(s);
              onClose();
            }}
          >
            <span>{FOOD_SORT_LABEL[s]}</span>
            {value === s && <Check size={18} />}
          </button>
        ))}
      </div>
    </Modal>
  );
}

/** Heart button that saves a restaurant to Favourites (kept on this device). */
export function FavouriteButton({ vendorId, name }: { vendorId: string; name: string }) {
  const on = useFoodPrefs((s) => s.favourites.includes(vendorId));
  const toggle = useFoodPrefs((s) => s.toggleFavourite);
  return (
    <button
      className={`fav-btn${on ? ' on' : ''}`}
      aria-label={on ? `Remove ${name} from favourites` : `Add ${name} to favourites`}
      aria-pressed={on}
      onClick={(e) => {
        e.stopPropagation();
        toggle(vendorId);
      }}
    >
      <Heart size={18} fill={on ? 'currentColor' : 'none'} />
    </button>
  );
}

/** Big restaurant card: photo (or sliding top dishes), offer strip, heart, rating, time, distance. */
export function RestaurantCard({
  vendor,
  isOpen,
  rating,
  distanceKm,
  offerText,
  hoursLabel,
  topItems,
  priority = false,
  onClick,
  onIntent,
  children,
}: {
  vendor: Vendor;
  isOpen: boolean;
  rating: number;
  distanceKm?: number | null;
  /** The city's live coupon headline, e.g. "50% OFF up to ₹100". */
  offerText?: string | null;
  hoursLabel?: string | null;
  topItems?: TopItem[];
  priority?: boolean;
  onClick: () => void;
  onIntent?: () => void;
  children?: ReactNode;
}) {
  const active = vendor.is_active !== false;
  const eta = deliveryEtaLabel(distanceKm);
  const tier = priceTierLabel(vendor.effective_price_tier);
  const meta = [eta, distanceKm != null ? distanceLabel(distanceKm) : null, tier].filter(Boolean) as string[];
  return (
    <article
      className={`rest-card${isOpen ? '' : ' closed'}`}
      role="link"
      tabIndex={0}
      aria-label={vendor.name}
      onClick={onClick}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onClick())}
      onPointerDown={onIntent}
      onMouseEnter={onIntent}
      onFocus={onIntent}
    >
      <div className={`rest-card-img${isOpen && offerText ? ' has-offer' : ''}`}>
        {topItems && topItems.length >= 1 ? (
          <HotelItemCarousel items={topItems} name={vendor.name} isOpen={isOpen} imageWidth={640} />
        ) : (
          <ProductImage url={vendor.banner_url} alt={vendor.name} grayscale={!isOpen} width={640} priority={priority} />
        )}
        <div className="rest-card-top">
          {vendor.is_featured ? <span className="rest-badge">FEATURED</span> : <span />}
          <FavouriteButton vendorId={vendor.id} name={vendor.name} />
        </div>
        {!isOpen && <span className="rest-closed">{active ? 'Closed now' : 'Currently closed'}</span>}
        {isOpen && offerText && (
          <span className="rest-offer">
            <Percent size={13} /> {offerText}
          </span>
        )}
      </div>
      <div className="rest-card-info">
        <div className="rest-card-row">
          <strong className="rest-card-name">{vendor.name}</strong>
          {rating > 0 ? (
            <span className="rest-rating">
              {rating.toFixed(1)} <Star size={11} fill="currentColor" />
            </span>
          ) : (
            <span className="rest-rating new">NEW</span>
          )}
        </div>
        {meta.length > 0 && (
          <div className="rest-card-meta">
            {eta && <Clock size={14} className="rest-eta-icon" />}
            {meta.map((m, i) => (
              <span key={i}>
                {i > 0 && <i className="dot">•</i>}
                {m}
              </span>
            ))}
          </div>
        )}
        {(vendor.address || hoursLabel) && (
          <div className="rest-card-sub">
            {vendor.address ? (
              <>
                <MapPin size={13} /> <span className="ellipsis">{vendor.address}</span>
              </>
            ) : (
              <>
                <Clock size={13} /> <span className="ellipsis">{hoursLabel}</span>
              </>
            )}
          </div>
        )}
        {children}
      </div>
    </article>
  );
}
