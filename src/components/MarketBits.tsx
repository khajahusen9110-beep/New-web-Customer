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

/** Golden key button. The seller's WhatsApp opens after the seller accepts your offer. */
export function GoldKey({ onClick }: { onClick: () => void }) {
  return (
    <button className="mk-gold" onClick={(e) => { e.stopPropagation(); onClick(); }}>
      <span>🔑</span>
      <span><b>Unlock WhatsApp</b><small>Opens after the seller accepts your offer</small></span>
    </button>
  );
}

const KN = [
  'ಜಾಗ ಅಥವಾ ವಸ್ತುವನ್ನು ನೇರವಾಗಿ ನೋಡುವ ಮೊದಲು ಯಾರಿಗೂ ಮುಂಗಡ ಹಣ (ಅಡ್ವಾನ್ಸ್ / ಟೋಕನ್) ಕೊಡಬೇಡಿ.',
  'ಮಾರಾಟಗಾರರನ್ನು ಹಗಲಿನಲ್ಲಿ, ಜನರಿರುವ ಸ್ಥಳದಲ್ಲಿ ಭೇಟಿಯಾಗಿ. ಸಾಧ್ಯವಾದರೆ ಯಾರನ್ನಾದರೂ ಜೊತೆಗೆ ಕರೆದುಕೊಂಡು ಹೋಗಿ.',
  'OTP, UPI PIN, ಬ್ಯಾಂಕ್ ವಿವರ ಅಥವಾ ಆಧಾರ್ ಫೋಟೋವನ್ನು ಯಾರೊಂದಿಗೂ ಹಂಚಿಕೊಳ್ಳಬೇಡಿ.',
  'Sndmart ಕೇವಲ ಖರೀದಿದಾರರು ಮತ್ತು ಮಾರಾಟಗಾರರನ್ನು ಸಂಪರ್ಕಿಸುತ್ತದೆ. ನಿಮ್ಮ ಮತ್ತು ಮಾರಾಟಗಾರರ ನಡುವೆ ನಡೆಯುವ ಯಾವುದೇ ವಂಚನೆ, ನಷ್ಟ ಅಥವಾ ವಿವಾದಕ್ಕೆ Sndmart ಮತ್ತು ಅದರ ಮಾಲೀಕರು ಜವಾಬ್ದಾರರಲ್ಲ. ಎಲ್ಲಾ ವ್ಯವಹಾರ ನಿಮ್ಮದೇ ಜವಾಬ್ದಾರಿ.',
];
const EN = [
  'Never give advance money (advance / token / booking) to anyone before you see the place or the item in person.',
  'Meet the seller in daylight, in a place with people. Take someone with you if you can.',
  'Never share your OTP, UPI PIN, bank details or Aadhaar photo with anyone.',
  'Sndmart only connects buyers and sellers. Sndmart and its owners are not responsible for any fraud, loss or dispute between you and the seller. Every deal is at your own risk.',
];

/** The warning every buyer reads, in Kannada and English, before making an offer or opening the seller's WhatsApp. */
export function SafetySheet({ intro, confirmLabel, onAgree, onCancel }: { intro: string; confirmLabel: string; onAgree: () => void; onCancel: () => void }) {
  const [agreed, setAgreed] = useState(false);
  return (
    <div className="menu-sheet-backdrop" onClick={onCancel} role="presentation">
      <div className="menu-sheet mk-why mk-safety" role="dialog" aria-label="Safety first" onClick={(e) => e.stopPropagation()}>
        <h3>⚠️ ಸುರಕ್ಷತೆ ಸೂಚನೆ / Safety first</h3>
        <p className="muted small">{intro}</p>
        <b className="mk-lang">ಕನ್ನಡ</b>
        <ol>{KN.map((t) => <li key={t}>{t}</li>)}</ol>
        <b className="mk-lang">English</b>
        <ol>{EN.map((t) => <li key={t}>{t}</li>)}</ol>
        <label className="mk-radio"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /> ನಾನು ಓದಿದ್ದೇನೆ ಮತ್ತು ಒಪ್ಪುತ್ತೇನೆ. / I have read this and I agree.</label>
        <button className="btn btn-primary" disabled={!agreed} onClick={onAgree}>{confirmLabel}</button>
        <button className="mk-link" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}
