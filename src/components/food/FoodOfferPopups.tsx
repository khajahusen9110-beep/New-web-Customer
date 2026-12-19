import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Copy, Gift, PartyPopper, Tag, Volume2, VolumeX, X } from 'lucide-react';
import { useFoodPrefs } from '../../lib/foodPrefs';
import { foodSounds } from '../../lib/foodSounds';

// Offer and discount moments for the food section: a celebratory offer popup with confetti and a
// chime, a "discount unlocked" banner that drops in when the cart crosses an offer's amount, and a
// small "add ₹X more" nudge. Sndmart colours throughout; the confetti is drawn with CSS and the
// sounds are made in the browser (see foodSounds.ts).

const CONFETTI_COLORS = ['#6236d9', '#ffc233', '#c026d3', '#22c55e', '#f97316', '#38bdf8'];

/** Small seeded random numbers, so the confetti pattern is the same on every render. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Falling confetti pieces (pure CSS animation; hidden when the person prefers reduced motion). */
export function ConfettiBurst({ pieces = 70, durationMs = 2600, seed = 7 }: { pieces?: number; durationMs?: number; seed?: number }) {
  const list = useMemo(() => {
    const r = seeded(seed);
    return Array.from({ length: pieces }, () => ({
      left: r() * 100,
      delay: r() * 0.6,
      fall: 0.7 + r() * 0.6,
      drift: (r() - 0.5) * 120,
      spin: 180 + r() * 540,
      w: 6 + r() * 7,
      h: 9 + r() * 9,
      color: CONFETTI_COLORS[Math.floor(r() * CONFETTI_COLORS.length)],
    }));
  }, [pieces, seed]);
  return (
    <div className="confetti" aria-hidden="true">
      {list.map((c, i) => (
        <i
          key={i}
          style={{
            left: `${c.left}%`,
            width: c.w,
            height: c.h,
            background: c.color,
            animationDuration: `${(durationMs / 1000) * c.fall}s`,
            animationDelay: `${c.delay}s`,
            ['--drift' as string]: `${c.drift}px`,
            ['--spin' as string]: `${c.spin}deg`,
          }}
        />
      ))}
    </div>
  );
}

/** Sound on / off button (white icon, for the coloured popup header). */
export function FoodSoundToggle({ className = '' }: { className?: string }) {
  const soundsOn = useFoodPrefs((s) => s.soundsOn);
  const setSoundsOn = useFoodPrefs((s) => s.setSoundsOn);
  return (
    <button
      className={`icon-btn food-sound-toggle ${className}`}
      aria-label={soundsOn ? 'Turn food sounds off' : 'Turn food sounds on'}
      aria-pressed={soundsOn}
      onClick={() => setSoundsOn(!soundsOn)}
    >
      {soundsOn ? <Volume2 size={20} /> : <VolumeX size={20} />}
    </button>
  );
}

/**
 * Celebratory offer popup: confetti, a spring-in card with the deal in large type, the coupon code
 * in a dashed ticket with Copy, and a big button. Plays the offer chime once when it opens (only if
 * sounds are on and the browser has allowed audio after a tap).
 */
export function OfferCelebrationModal({
  open,
  headline,
  terms,
  code,
  ctaLabel = 'Order now',
  onCopyCode,
  onClose,
}: {
  open: boolean;
  headline: string;
  terms: string;
  code: string;
  ctaLabel?: string;
  onCopyCode: (code: string) => void;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!open) return;
    setCopied(false);
    foodSounds.celebrate();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.classList.add('no-scroll');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('no-scroll');
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="offer-pop-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <ConfettiBurst />
      <OfferCard
        headline={headline}
        terms={terms}
        code={code}
        copied={copied}
        ctaLabel={ctaLabel}
        onCopy={() => {
          onCopyCode(code);
          setCopied(true);
        }}
        onClose={onClose}
      />
    </div>
  );
}

/** The card inside the offer popup (separate so a preview page can show it without the overlay). */
export function OfferCard({
  headline,
  terms,
  code,
  copied,
  ctaLabel,
  onCopy,
  onClose,
}: {
  headline: string;
  terms: string;
  code: string;
  copied: boolean;
  ctaLabel: string;
  onCopy: () => void;
  onClose: () => void;
}) {
  return (
    <div className="offer-pop" role="dialog" aria-modal="true" aria-label="Offer for you">
      <div className="offer-pop-head">
        <div className="offer-pop-actions">
          <FoodSoundToggle />
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        <span className="offer-pop-icon">
          <Gift size={34} />
        </span>
        <div className="offer-pop-kicker">OFFER UNLOCKED FOR YOU</div>
        <div className="offer-pop-headline">{headline}</div>
      </div>
      <div className="offer-pop-body">
        <p className="offer-pop-terms">{terms}</p>
        {code && (
          <button className="offer-ticket" onClick={onCopy}>
            <span className="offer-ticket-code">
              <small>USE CODE</small>
              <strong>{code}</strong>
            </span>
            <span className={`offer-ticket-copy${copied ? ' copied' : ''}`}>
              {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'COPIED' : 'COPY'}
            </span>
          </button>
        )}
        <button className="btn btn-primary offer-pop-cta" onClick={onClose}>
          {ctaLabel} <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}

/**
 * Banner that drops in from the top when the cart crosses an offer's amount ("Yay! Free delivery
 * unlocked!"), with a small confetti burst. The page shows it for a few seconds.
 */
export function DiscountUnlockedBanner({ title, subtitle }: { title: string | null; subtitle?: string | null }) {
  // Keep the last text while the banner slides away.
  const [last, setLast] = useState<{ title: string; subtitle?: string | null } | null>(null);
  useEffect(() => {
    if (title) setLast({ title, subtitle });
  }, [title, subtitle]);
  if (!last) return null;
  return (
    <div className={`unlock-banner-wrap${title ? ' show' : ''}`} role="status" aria-live="polite">
      <DiscountUnlockedCard title={last.title} subtitle={last.subtitle} />
    </div>
  );
}

export function DiscountUnlockedCard({ title, subtitle }: { title: string; subtitle?: string | null }) {
  return (
    <div className="unlock-banner">
      <ConfettiBurst pieces={26} durationMs={1800} seed={3} />
      <span className="unlock-banner-icon">
        <PartyPopper size={24} />
      </span>
      <span className="unlock-banner-text">
        <strong>Yay! {title}</strong>
        {subtitle && <small>{subtitle}</small>}
      </span>
    </div>
  );
}

/** "Add ₹60 more to unlock free delivery" nudge shown above the dish list. */
export function UnlockNudge({ text }: { text: string }) {
  return (
    <div className="unlock-nudge">
      <Tag size={16} /> <span>{text}</span>
    </div>
  );
}
