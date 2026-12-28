// Where the phone is at the moment of an order at a table, and what kind of phone it is. A phone can lie about all of this:
// it only decides whether the staff have to look at the table.
import type { Seen, Spot } from './tableInfo';

/** A fresh position (never an old one): at once when it is exact, else the best one after a few seconds. Never throws. */
export function findSpot(maxMs = 9000): Promise<Spot> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve({ state: 'unknown' });
  return new Promise((resolve) => {
    let best: Spot | null = null;
    let watch: number | null = null;
    let timer = 0;
    // a question of the browser that nobody answers must not stop the order for ever
    const limit = window.setTimeout(() => done(best ?? { state: 'unknown' }), 25_000);
    const done = (s: Spot) => {
      if (watch != null) navigator.geolocation.clearWatch(watch);
      window.clearTimeout(timer);
      window.clearTimeout(limit);
      resolve(s);
    };
    const stop = () => done(best ?? { state: 'unknown' });
    try {
      watch = navigator.geolocation.watchPosition(
        (p) => {
          const s = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
          // the time runs from the first answer: before it, the guest may still read the question of the browser
          if (!best) timer = window.setTimeout(stop, maxMs / 2);
          if (!best || !('accuracy' in best) || s.accuracy < best.accuracy) best = s;
          if (s.accuracy <= 40) done(s);
        },
        (e) => done(e.code === e.PERMISSION_DENIED ? { state: 'denied' } : best ?? { state: 'unknown' }),
        { enableHighAccuracy: true, maximumAge: 0, timeout: maxMs },
      );
    } catch {
      done({ state: 'unknown' });
    }
  });
}

/** A random number that stays on this phone: several phone numbers on one phone are a sign of fake orders. */
function deviceNumber(): string | undefined {
  try {
    const old = localStorage.getItem('sf-device');
    if (old) return old;
    const id = crypto.randomUUID();
    localStorage.setItem('sf-device', id);
    return id;
  } catch {
    return undefined;
  }
}

export function phoneSigns(): Seen {
  const n = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  return {
    device: deviceNumber(),
    phone: n.maxTouchPoints > 0 || /Android|iPhone|iPad|Mobi/i.test(n.userAgent) || n.userAgentData?.mobile === true,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone ?? '',
    bot: n.webdriver === true,
  };
}
