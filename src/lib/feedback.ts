// Tactile feedback for taps: a short vibration where the device supports it. No sounds.

export function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported (e.g. iPhone Safari) */
  }
}

export const feedback = {
  /** Any button tap: barely-there tick. */
  tap() {
    vibrate(12);
  },
  /** Item added to cart. */
  add() {
    vibrate(20);
  },
  /** Item removed / quantity reduced. */
  remove() {
    vibrate(14);
  },
  /** Order placed. */
  success() {
    vibrate([40, 60, 40, 60, 90]);
  },
  error() {
    vibrate([30, 40, 30]);
  },
};

/**
 * One listener for the whole app: every button / link press gets the light tap feedback,
 * unless the control handles its own (data-fb="none", e.g. the cart stepper's add/remove).
 */
export function installTapFeedback() {
  const SEL = 'button, a, [role="button"], [role="tab"], [role="menuitem"], [role="switch"], [role="checkbox"], [role="radio"], label, summary, select, input[type="checkbox"], input[type="radio"], [data-tap]';
  // A card / chip made clickable with onClick (a plain div) shows a pointer cursor: count it too
  const clickable = (t: Element | null): HTMLElement | null => {
    const hit = t?.closest?.(SEL) as HTMLElement | null;
    if (hit) return hit;
    let el = t as HTMLElement | null;
    for (let i = 0; el && i < 4; i++, el = el.parentElement) {
      try { if (getComputedStyle(el).cursor === 'pointer') return el; } catch { /* ignore */ }
    }
    return null;
  };
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'mouse') return; // phones / tablets only
      const el = clickable(e.target as Element | null);
      if (!el || (el as HTMLButtonElement).disabled || el.closest('[data-fb="none"]')) return;
      feedback.tap();
    },
    { passive: true },
  );
}
