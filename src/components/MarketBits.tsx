import { useState } from 'react';
import { Shield, Thermometer } from 'lucide-react';
import { BADGE_TEXT, trustTemperature, type MarketListing } from '../lib/market';

// Small pieces of the Marketplace look. All motion is plain CSS and stops for people who asked their device
// to reduce motion (see "prefers-reduced-motion" in styles.css).

const SAFETY_LINES = [
  'Every seller is checked: phone + selfie video',
  'Never pay any advance before you see the house or meet the employer',
  'Phone number unlocks only after the seller accepts your offer',
  'Sndmart never asks for OTP, UPI PIN or QR scan',
  'See something wrong? Tap Report. We check every report',
];

export function SafetyTicker() {
  return (
    <div className="mk-ticker" role="note">
      <span className="mk-shield"><Shield size={20} /></span>
      <div className="mk-ticker-text">
        <b>SAFETY SHIELD</b>
        <div className="mk-marquee"><span>{SAFETY_LINES.join('     •     ')}</span></div>
      </div>
    </div>
  );
}

export function RadarTag() {
  return <span className="mk-radar"><i />LIVE VERIFIED</span>;
}

export function BadgeRow({ badges }: { badges: string[] }) {
  const items = badges.map((b) => BADGE_TEXT[b]).filter(Boolean).slice(0, 3);
  if (!items.length) return null;
  return <div className="mk-badges">{items.map((t) => <span key={t}>{t}</span>)}</div>;
}

export function TrustTemp({ listing }: { listing: MarketListing }) {
  const [open, setOpen] = useState(false);
  const t = trustTemperature(listing);
  const fill = Math.max(8, Math.min(100, ((t.value - 35) / 6) * 100));
  return (
    <>
      <button className={`mk-temp ${t.level}`} onClick={(e) => { e.stopPropagation(); setOpen(true); }} aria-label={`Trust temperature ${t.value.toFixed(1)} degrees, ${t.label}. Tap to see why`}>
        <Thermometer size={14} />
        <span className="mk-temp-bar"><i style={{ width: `${fill}%` }} /></span>
        {t.value.toFixed(1)}°C {t.label}
      </button>
      {open && (
        <div className="menu-sheet-backdrop" onClick={() => setOpen(false)} role="presentation">
          <div className="menu-sheet mk-why" role="dialog" aria-label="Trust temperature" onClick={(e) => e.stopPropagation()}>
            <h3>Trust temperature {t.value.toFixed(1)}°C</h3>
            {t.reasons.map((r) => <p key={r}>{r}</p>)}
            <p className="muted small">Higher is safer. It only goes up when Sndmart really checks something.</p>
            <button className="btn btn-primary" onClick={() => setOpen(false)}>OK</button>
          </div>
        </div>
      )}
    </>
  );
}

/** Golden key button. It is free: the seller's WhatsApp unlocks when they accept your offer. */
export function GoldKey({ onClick }: { onClick: () => void }) {
  return (
    <button className="mk-gold" onClick={(e) => { e.stopPropagation(); onClick(); }}>
      <span>🔑</span>
      <span><b>Unlock WhatsApp</b><small>Free when seller accepts your offer</small></span>
    </button>
  );
}
