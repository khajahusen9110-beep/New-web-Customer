import { useEffect, useState } from 'react';
import { getAddresses } from './repository';
import { useSession } from '../store/session';

/**
 * Where the customer's food is delivered: the default saved address's pin (else the first saved
 * address with a pin). Used for distances and delivery-time estimates on the food pages; null when
 * signed out or no saved address has a pin (the cards then simply leave distance out).
 */
export function useCustomerLocation(): { lat: number; lng: number } | null {
  const userId = useSession((s) => s.userId);
  const [at, setAt] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => {
    if (!userId) {
      setAt(null);
      return;
    }
    let cancelled = false;
    getAddresses(userId)
      .then((list) => {
        if (cancelled) return;
        const withPin = list.find((a) => a.lat != null && a.lng != null && !(Number(a.lat) === 0 && Number(a.lng) === 0));
        setAt(withPin ? { lat: Number(withPin.lat), lng: Number(withPin.lng) } : null);
      })
      .catch(() => !cancelled && setAt(null));
    return () => {
      cancelled = true;
    };
  }, [userId]);
  return at;
}
