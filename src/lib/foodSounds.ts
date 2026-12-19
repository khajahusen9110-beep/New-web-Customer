// Short, original UI sounds for the food section (offer popup, discount unlocked, add to cart).
// The tones are made in the browser with the Web Audio API, so no sound files from anyone else are
// used. They play only when the customer hasn't turned food sounds off. Browsers keep audio locked
// until the person taps or types on the page, so the first sound waits for that tap (a sound asked
// for before it is simply skipped, never queued to blast later).
import { useFoodPrefs } from './foodPrefs';

interface Tone {
  hz: number;
  start: number;
  ring: number;
  gain?: number;
}

type AudioCtx = AudioContext;
let ctx: AudioCtx | null = null;
let unlocked = false;
let listening = false;

function getCtx(): AudioCtx | null {
  if (ctx) return ctx;
  const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!C) return null;
  try {
    ctx = new C();
  } catch {
    ctx = null;
  }
  return ctx;
}

/** Arms the audio on the first tap / key press anywhere (call once; safe to call again). */
export function armFoodSounds() {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  const unlock = () => {
    const c = getCtx();
    if (!c) return;
    void c.resume().then(() => {
      unlocked = c.state === 'running';
      if (unlocked) {
        window.removeEventListener('pointerdown', unlock, true);
        window.removeEventListener('keydown', unlock, true);
      }
    }).catch(() => undefined);
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

function play(tones: Tone[]) {
  if (!useFoodPrefs.getState().soundsOn) return;
  const c = getCtx();
  if (!c) return;
  if (c.state !== 'running') {
    // Allowed only after a tap; if the browser still says no, skip this sound quietly.
    if (!unlocked) {
      void c.resume().catch(() => undefined);
      return;
    }
    void c.resume().catch(() => undefined);
  }
  try {
    const now = c.currentTime + 0.02;
    const master = c.createGain();
    master.gain.value = 0.22;
    master.connect(c.destination);
    for (const t of tones) {
      const g = c.createGain();
      g.connect(master);
      const start = now + t.start;
      const peak = t.gain ?? 0.6;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(peak, start + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, start + t.ring);
      // A bell-like tone: the note plus two softer overtones.
      [1, 2, 3].forEach((mult, i) => {
        const o = c.createOscillator();
        const og = c.createGain();
        o.type = 'sine';
        o.frequency.value = t.hz * mult;
        og.gain.value = [1, 0.3, 0.1][i];
        o.connect(og);
        og.connect(g);
        o.start(start);
        o.stop(start + t.ring + 0.05);
      });
    }
  } catch {
    // Audio not available on this device: stay silent.
  }
}

export const foodSounds = {
  /** Offer popup: a bright rising four-note chime. */
  celebrate() {
    play([
      { hz: 784, start: 0, ring: 0.35 },
      { hz: 988, start: 0.08, ring: 0.35 },
      { hz: 1175, start: 0.16, ring: 0.4 },
      { hz: 1568, start: 0.24, ring: 0.7, gain: 0.55 },
      { hz: 2093, start: 0.26, ring: 0.55, gain: 0.18 },
    ]);
  },
  /** Discount or free delivery unlocked: a two-note "ding-ding". */
  unlock() {
    play([
      { hz: 1319, start: 0, ring: 0.3 },
      { hz: 1760, start: 0.1, ring: 0.55 },
    ]);
  },
  /** Dish added to cart: a soft short pop. */
  pop() {
    play([
      { hz: 988, start: 0, ring: 0.1, gain: 0.35 },
      { hz: 1480, start: 0.02, ring: 0.1, gain: 0.18 },
    ]);
  },
};
