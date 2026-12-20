// The browser's last location in this visit, so the post page can say how far it is without asking again.
import { getCurrentPosition } from '../../lib/geo';

export interface Fix { lat: number; lng: number }

export const lastFix: { value: Fix | null } = { value: null };

/** Current location, or null if location is off or not allowed. */
export async function currentFix(timeoutMs = 15000): Promise<Fix | null> {
  try {
    const c = await getCurrentPosition(timeoutMs);
    lastFix.value = { lat: c.lat, lng: c.lng };
    return lastFix.value;
  } catch {
    return null;
  }
}
