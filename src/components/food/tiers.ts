import { ChefHat, Crown, Soup } from 'lucide-react';
import type { FoodHomeMeta } from '../../lib/repository';
import type { PriceTier } from '../../lib/types';

// Luxury / Medium-range / Low-budget restaurant tiers (a hotel's tier follows its typical dish
// price against the city's thresholds, or the City Admin's choice).
export const TIER_ORDER: PriceTier[] = ['luxury', 'medium', 'low_budget'];
/** Short names for the narrow tab switcher. */
export const TIER_SHORT: Record<PriceTier, string> = { luxury: 'Luxury', medium: 'Medium', low_budget: 'Low' };
export const TIER_LABEL: Record<PriceTier, string> = {
  luxury: 'Luxury',
  medium: 'Medium-range',
  low_budget: 'Low-budget',
};
export const TIER_HEADING: Record<PriceTier, string> = {
  luxury: 'Luxury Restaurants',
  medium: 'Medium-range Restaurants',
  low_budget: 'Low-budget Restaurants',
};
export const TIER_ICON = { luxury: Crown, medium: Soup, low_budget: ChefHat } as const;
export const TIER_CLASS: Record<PriceTier, string> = {
  luxury: 'tier-luxury',
  medium: 'tier-medium',
  low_budget: 'tier-low-budget',
};

/** The tier's real price band, from the city's thresholds. */
export function tierBand(tier: PriceTier, meta: FoodHomeMeta | null): string {
  const low = Math.trunc(meta?.lowThreshold ?? 100);
  const high = Math.trunc(meta?.highThreshold ?? 200);
  if (tier === 'luxury') return `Dishes mostly above ₹${high}`;
  if (tier === 'medium') return `Dishes mostly ₹${low}–₹${high}`;
  return `Dishes mostly up to ₹${low}`;
}
