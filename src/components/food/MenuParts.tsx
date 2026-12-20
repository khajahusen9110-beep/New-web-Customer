import { Clock, Flame, MapPin, Star, Tag, UtensilsCrossed } from 'lucide-react';
import { Modal, PriceDisplay, ProductImage, QuantityStepper } from '../ui';
import type { ResolvedProduct } from '../../lib/types';
import { deliveryEtaLabel, distanceLabel, priceTierLabel, type MenuDiet } from '../../lib/foodListing';

// Restaurant page pieces in the Zomato / Swiggy style: info card, Veg / Non-veg / Bestseller chips,
// one-dish-per-row list with ADD on the photo, and the floating "Menu" button with its sheet.

export function VegMark({ veg }: { veg: boolean | null | undefined }) {
  if (veg == null) return null;
  return <span className={`veg-mark ${veg ? 'veg' : 'nonveg'}`} role="img" aria-label={veg ? 'Veg' : 'Non-veg'} />;
}

export function RestaurantInfoCard({
  name,
  rating,
  ratingCount,
  isOpen,
  hoursLabel,
  address,
  cuisines,
  distanceKm,
  priceTier,
  offers,
}: {
  name: string;
  rating: number;
  ratingCount: number;
  isOpen: boolean;
  hoursLabel: string | null;
  address?: string | null;
  cuisines: string[];
  distanceKm: number | null;
  priceTier?: string | null;
  offers: string[];
}) {
  const eta = deliveryEtaLabel(distanceKm);
  const tier = priceTierLabel(priceTier);
  const meta = [eta, distanceKm != null ? `${distanceLabel(distanceKm)} away` : null, tier].filter(Boolean) as string[];
  return (
    <section className="rest-info-card">
      <div className="rest-info-head">
        <div className="min-w-0">
          <h2 className="rest-info-name">{name}</h2>
          {cuisines.length > 0 && <p className="rest-info-cuisines ellipsis">{cuisines.slice(0, 4).join(', ')}</p>}
        </div>
        <div className="rest-info-rating">
          {rating > 0 ? (
            <>
              <span className="rest-rating big">
                {rating.toFixed(1)} <Star size={13} fill="currentColor" />
              </span>
              <small>
                {ratingCount} rating{ratingCount === 1 ? '' : 's'}
              </small>
            </>
          ) : (
            <span className="rest-rating big new">NEW</span>
          )}
        </div>
      </div>
      {meta.length > 0 && (
        <div className="rest-info-meta">
          {eta && <Clock size={16} className="text-success" />}
          {meta.map((m, i) => (
            <span key={i}>
              {i > 0 && <i className="dot">•</i>}
              {m}
            </span>
          ))}
        </div>
      )}
      <div className="rest-info-line">
        <strong className={isOpen ? 'text-success' : 'text-danger'}>{isOpen ? 'Open now' : 'Closed'}</strong>
        {hoursLabel && <span className="muted"> · {hoursLabel}</span>}
      </div>
      {address && (
        <div className="rest-info-line muted">
          <MapPin size={14} /> <span className="ellipsis">{address}</span>
        </div>
      )}
      {offers.length > 0 && (
        <div className="rest-info-offers">
          {offers.map((o) => (
            <span key={o} className="rest-info-offer">
              <Tag size={14} /> {o}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

export function MenuFilterChips({
  diet,
  onDiet,
  bestsellerOnly,
  onBestseller,
}: {
  diet: MenuDiet;
  onDiet: (d: MenuDiet) => void;
  bestsellerOnly: boolean;
  onBestseller: () => void;
}) {
  return (
    <div className="menu-chips" role="toolbar" aria-label="Filter dishes">
      <button className={`menu-chip veg${diet === 'veg' ? ' on' : ''}`} aria-pressed={diet === 'veg'} onClick={() => onDiet(diet === 'veg' ? 'all' : 'veg')}>
        <VegMark veg /> Veg
      </button>
      <button
        className={`menu-chip nonveg${diet === 'non_veg' ? ' on' : ''}`}
        aria-pressed={diet === 'non_veg'}
        onClick={() => onDiet(diet === 'non_veg' ? 'all' : 'non_veg')}
      >
        <VegMark veg={false} /> Non-veg
      </button>
      <button className={`menu-chip best${bestsellerOnly ? ' on' : ''}`} aria-pressed={bestsellerOnly} onClick={onBestseller}>
        <Flame size={14} /> Bestseller
      </button>
    </div>
  );
}

/** One dish: details on the left, photo with ADD on the right. */
export function MenuDishRow({
  product,
  quantity,
  available,
  hotelOpen,
  onIncrease,
  onDecrease,
  onView,
}: {
  product: ResolvedProduct;
  quantity: number;
  available: boolean;
  hotelOpen: boolean;
  onIncrease: () => void;
  onDecrease: () => void;
  onView: () => void;
}) {
  return (
    <div className={`dish-row${available ? '' : ' dimmed'}`} onClick={onView}>
      <div className="dish-row-info">
        <div className="dish-row-marks">
          <VegMark veg={product.isVeg} />
          {product.isFeatured && (
            <span className="bestseller-tag">
              <Flame size={12} /> Bestseller
            </span>
          )}
        </div>
        <strong className="dish-row-name">{product.name}</strong>
        <PriceDisplay price={product.effectivePrice} mrp={product.effectiveMrp} unit={product.unit} kind="food" />
        {product.base.available_from && product.base.available_until && (
          <div className={`small ${available ? 'text-primary' : 'text-danger'}`}>
            Available {product.base.available_from} - {product.base.available_until}
          </div>
        )}
        {product.description && <p className="dish-row-desc clamp-2">{product.description}</p>}
      </div>
      <div className="dish-row-media">
        <div className="dish-row-img">
          <ProductImage url={product.imageUrl} alt={product.name} width={260} grayscale={!available} />
        </div>
        <div className="dish-row-add" onClick={(e) => e.stopPropagation()}>
          {available ? (
            <QuantityStepper quantity={quantity} onIncrease={onIncrease} onDecrease={onDecrease} />
          ) : (
            <span className="oos-pill small">{hotelOpen ? 'Unavailable' : 'Closed'}</span>
          )}
        </div>
      </div>
    </div>
  );
}

/** Floating dark "Menu" button. */
export function MenuBrowseButton({ onClick, raised }: { onClick: () => void; raised: boolean }) {
  return (
    <button className={`menu-fab${raised ? ' raised' : ''}`} onClick={onClick}>
      <UtensilsCrossed size={18} /> Menu
    </button>
  );
}

export function MenuCategorySheet({
  open,
  entries,
  selectedId,
  onSelect,
  onClose,
}: {
  open: boolean;
  entries: { id: string; name: string; count: number | null }[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Menu">
      <div className="menu-sheet-list">
        {entries.map((e) => (
          <button key={e.id} className={`menu-sheet-item${e.id === selectedId ? ' on' : ''}`} onClick={() => onSelect(e.id)}>
            <span>{e.name}</span>
            {e.count != null && <span className="menu-sheet-count">{e.count}</span>}
          </button>
        ))}
      </div>
    </Modal>
  );
}
