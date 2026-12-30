// Building blocks of the Marketplace pages: bars, cards, tags, dialogs. Same words and rules as the app.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, BadgeCheck, Bed, Briefcase, Car, Check, CheckCircle2, ChevronRight, CircleAlert, Flag, Heart, Home, Info,
  Laptop, Lock, Mountain, Navigation, Play, PlusCircle, Refrigerator, Search, Shield, ShieldCheck, Smartphone,
  Star, Store, Tag as TagIcon, TriangleAlert, X, Bike, BanknoteX, KeyRound, Tractor, BookOpen, Baby, Dumbbell, CookingPot, Sofa,
} from 'lucide-react';
import {
  BADGE_TEXT, DISTANCES, EXPERIENCE_CHOICES, SELLER_TYPES, SORTS, distanceText, emptyFilter, filterableFields, isSaleCategory, marketRupees,
  metaLine, phoneDigits, pricePresets, ratingText, trustTemperature, applicationStatusText, shortDate, niceAmount,
  type MarketApplicant, type MarketCategory, type MarketField, type MarketFilter, type MarketListing, type Tone, type TrustTemp,
} from '../../lib/market';
import { getFavoriteIds, addFavorite, removeFavorite, getFields, getJobApplicants, setApplicationStatus } from '../../lib/marketApi';
import { useSession } from '../../store/session';
import { toast } from '../../components/ui';
import '../../market.css';

// ------------------------------------------------------------------------------------------------ small pieces

export function Tag({ text, tone, icon }: { text: string; tone: Tone; icon?: ReactNode }) {
  return <span className={`mk-tag mk-tone-${tone}`}>{icon}{text}</span>;
}

export function Notice({ text, tone = 'danger', action, onAction, icon }: { text: string; tone?: Tone; action?: string; onAction?: () => void; icon?: ReactNode }) {
  const ic = icon ?? (tone === 'warn' ? <TriangleAlert size={18} /> : tone === 'info' ? <Info size={18} /> : tone === 'success' ? <CheckCircle2 size={18} /> : <CircleAlert size={18} />);
  return (
    <div className={`mk-notice mk-tone-${tone}`} role={tone === 'danger' ? 'alert' : undefined}>
      {ic}
      <div className="mk-grow">{text}</div>
      {action && onAction && <button onClick={onAction}>{action}</button>}
    </div>
  );
}

export function PriceText({ price, period, large }: { price: number; period: string; large?: boolean }) {
  const full = marketRupees(price, period);
  const [main, per] = full.split('/');
  return <span className={`mk-price${large ? ' lg' : ''}`}>{main}{per ? <small>/{per}</small> : null}</span>;
}

export function SectionHead({ title, sub, action, onAction }: { title: string; sub?: string | null; action?: string | null; onAction?: () => void }) {
  return (
    <div className="mk-section-head">
      <div>
        <h2 className="mk-h2">{title}</h2>
        {sub && <div className="mk-cap">{sub}</div>}
      </div>
      {action && <button className="mk-btn text" onClick={onAction}>{action}</button>}
    </div>
  );
}

export function EmptyState({ icon, title, body, action, onAction }: { icon: ReactNode; title: string; body: string; action?: string; onAction?: () => void }) {
  return (
    <div className="mk-empty">
      <div className="mk-empty-icon">{icon}</div>
      <h2 className="mk-h2">{title}</h2>
      <p className="mk-sm" style={{ margin: '6px auto 0', maxWidth: 360 }}>{body}</p>
      {action && <button className="mk-btn secondary" style={{ marginTop: 16 }} onClick={onAction}>{action}</button>}
    </div>
  );
}

export function Avatar({ name, size = 44 }: { name?: string | null; size?: number }) {
  const ch = (name ?? '?').trim().charAt(0).toUpperCase() || '?';
  return <span className="mk-avatar" style={{ width: size, height: size, fontSize: size * 0.42 }}>{ch}</span>;
}

export function Skeleton({ height = 260 }: { height?: number }) {
  return <div className="mk-skel" style={{ height }} />;
}

export function Field({
  label, value, onChange, placeholder, prefix, number, phone, multiline, helper, error, maxChars,
}: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string | null; prefix?: string; number?: boolean; phone?: boolean;
  multiline?: boolean; helper?: string; error?: string | null; maxChars?: number;
}) {
  return (
    <label className="mk-field">
      <span>{label}</span>
      <div className={`mk-input${error ? ' err' : ''}`}>
        {prefix && <span className="pre">{prefix}</span>}
        {multiline ? (
          <textarea rows={4} value={value} placeholder={placeholder ?? undefined} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <input
            value={value}
            placeholder={placeholder ?? undefined}
            inputMode={number || phone ? 'numeric' : undefined}
            type={phone ? 'tel' : 'text'}
            onChange={(e) => onChange(e.target.value)}
          />
        )}
      </div>
      {error ? <small className="err">{error}</small> : helper ? <small>{helper}</small> : maxChars ? <small>{value.length}/{maxChars}</small> : null}
    </label>
  );
}

export function TopBar({ title, sub, onBack, actions }: { title: string; sub?: string | null; onBack?: () => void; actions?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <header className="mk-top">
      <div className="mk-top-in">
        <button className="mk-ibtn" aria-label="Back" onClick={onBack ?? (() => (window.history.length > 1 ? navigate(-1) : navigate('/market')))}>
          <ArrowLeft size={22} />
        </button>
        <div className="mk-top-title">
          <b className="mk-clamp1">{title}</b>
          {sub && <span className="mk-clamp1">{sub}</span>}
        </div>
        {actions}
      </div>
    </header>
  );
}

/** A dialog: a sheet from the bottom on phones, a box in the middle on big screens. */
export function Sheet({ open, onClose, title, sub, children, footer, icon }: {
  open: boolean; onClose: () => void; title: ReactNode; sub?: ReactNode; children: ReactNode; footer?: ReactNode; icon?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    document.body.classList.add('no-scroll');
    return () => {
      document.removeEventListener('keydown', k);
      document.body.classList.remove('no-scroll');
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="mk-sheet-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mk-sheet" role="dialog" aria-modal="true">
        <div className="mk-sheet-head">
          {icon}
          <div className="mk-grow">
            <h2 className="mk-h1">{title}</h2>
            {sub && <div className="mk-sm mk-clamp1">{sub}</div>}
          </div>
          <button className="mk-ibtn" aria-label="Close" onClick={onClose}><X size={20} /></button>
        </div>
        <div className="mk-sheet-body">{children}</div>
        {footer && <div className="mk-sheet-foot">{footer}</div>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ category art

/** A calm icon for each kind of post, used where there is no photo. */
export function CategoryIcon({ name, kind, size = 22 }: { name?: string | null; kind?: string | null; size?: number }) {
  const n = (name ?? '').toLowerCase();
  if (n.includes('job') || kind === 'job' || n.includes('staff') || n.includes('helper') || n.includes('driver')) return <Briefcase size={size} />;
  if (n.includes('tractor') || n.includes('farm') || n.includes('harvest')) return <Tractor size={size} />;
  if (n.includes('cycle') && !n.includes('motor')) return <Bike size={size} />;
  if (n.includes('book') || n.includes('study')) return <BookOpen size={size} />;
  if (n.includes('kids') || n.includes('baby')) return <Baby size={size} />;
  if (n.includes('sport') || n.includes('fitness')) return <Dumbbell size={size} />;
  if (n.includes('kitchen')) return <CookingPot size={size} />;
  if (n.includes('furniture') || n.includes('sofa')) return <Sofa size={size} />;
  if (n.includes('plot') || n.includes('land')) return <Mountain size={size} />;
  if (n.includes('pg') || n.includes('hostel') || n.includes('room')) return <Bed size={size} />;
  if (n.includes('shop') || n.includes('commercial') || n.includes('office')) return <Store size={size} />;
  if (n.includes('house') || n.includes('propert') || (n.includes('home') && !n.includes('appliance')) || n.includes('bhk')) return <Home size={size} />;
  if (n.includes('bike') || n.includes('two-wheel') || n.includes('scooter')) return <Bike size={size} />;
  if (n.includes('car') || n.includes('vehicle')) return <Car size={size} />;
  if (n.includes('mobile') || n.includes('phone') || n.includes('tablet')) return <Smartphone size={size} />;
  if (n.includes('laptop') || n.includes('tech') || n.includes('camera') || n.includes('electronic') || n.includes('gadget')) return <Laptop size={size} />;
  if (n.includes('appliance') || n.includes('fridge') || n.includes('furniture')) return <Refrigerator size={size} />;
  if (kind === 'property') return <Home size={size} />;
  return <TagIcon size={size} />;
}

function artColors(name?: string | null, kind?: string | null): [string, string, string] {
  const n = (name ?? '').toLowerCase();
  if (n.includes('job') || kind === 'job' || n.includes('staff') || n.includes('driver')) return ['#e3f4f1', '#c9ebe4', '#0f6b5c'];
  if (n.includes('plot') || n.includes('land')) return ['#eaf5e1', '#d3ebc2', '#3b6b17'];
  if (n.includes('pg') || n.includes('room') || n.includes('hostel')) return ['#fff0e3', '#ffddc2', '#9a4a0b'];
  if (n.includes('shop') || n.includes('commercial') || n.includes('office')) return ['#fff5db', '#ffe8ad', '#8f5a00'];
  if (n.includes('bike') || n.includes('car') || n.includes('vehicle')) return ['#e3f2fc', '#c6e3f7', '#00639b'];
  return ['#f3eeff', '#e1d6ff', '#4520b0'];
}

/** Soft gradient with the category's icon, where a post has no photo. */
export function CategoryArt({ name, kind, label }: { name?: string | null; kind?: string | null; label?: string }) {
  const [a, b, ink] = artColors(name, kind);
  return (
    <div className="mk-art" style={{ background: `linear-gradient(180deg, ${a}, ${b})`, color: ink }}>
      <span className="disc"><CategoryIcon name={name} kind={kind} size={28} /></span>
      {label && <span className="mk-cap" style={{ color: ink }}>{label}</span>}
    </div>
  );
}

export function ListingImage({ url, alt, name, kind }: { url: string | null; alt?: string; name?: string | null; kind?: string | null }) {
  const [broken, setBroken] = useState(false);
  if (!url || broken) return <CategoryArt name={name} kind={kind} />;
  return <img src={url} alt={alt ?? ''} loading="lazy" onError={() => setBroken(true)} />;
}

// ------------------------------------------------------------------------------------------------ trust

export function TrustChip({ temp }: { temp: TrustTemp }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={`mk-trust mk-tone-${temp.tone}`} onClick={(e) => { e.stopPropagation(); setOpen(true); }} aria-label={`Trust: ${temp.label}. Why?`}>
        <ShieldCheck size={14} /> {temp.label}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Trust: ${temp.label}`} footer={<button className="mk-btn primary" onClick={() => setOpen(false)}>OK</button>}>
        {temp.reasons.map((r) => <div key={r} className="mk-sm" style={{ color: 'var(--mk-ink)' }}>{r}</div>)}
        <div className="mk-cap">Trust goes up only when Sndmart really checks something. Still meet in person before you pay anything.</div>
      </Sheet>
    </>
  );
}

export function SellerLine({ name, verified, rating, count }: { name: string | null; verified: boolean; rating: number | null; count: number }) {
  const r = ratingText(rating, count);
  return (
    <div className="mk-row mk-grow" style={{ padding: '10px 0' }}>
      <Avatar name={name} size={28} />
      <span className="mk-sm mk-clamp1" style={{ color: 'var(--mk-ink)', fontWeight: 600 }}>{name ?? 'Seller'}</span>
      {verified && <BadgeCheck size={16} color="var(--mk-success)" aria-label="Verified" />}
      {r && <span className="mk-cap" style={{ color: 'var(--mk-star)' }}>{r}</span>}
    </div>
  );
}

export function HeartButton({ on, onClick, light }: { on: boolean; onClick: () => void; light?: boolean }) {
  return (
    <button className={`mk-heart${light ? ' light' : ''}${on ? ' on' : ''}`} aria-pressed={on} aria-label={on ? 'Remove from saved' : 'Save'} onClick={(e) => { e.stopPropagation(); onClick(); }}>
      <Heart size={24} fill={on ? 'currentColor' : 'none'} />
    </button>
  );
}

export function DistanceTag({ km }: { km: number }) {
  return <Tag text={`${distanceText(km)} away`} tone="dark" icon={<Navigation size={11} />} />;
}

// ------------------------------------------------------------------------------------------------ cards

export function ListingCard({ l, fav, onFav, compared, onCompare, onOpen }: {
  l: MarketListing; fav?: boolean; onFav?: () => void; compared?: boolean; onCompare?: () => void; onOpen: () => void;
}) {
  const temp = useMemo(() => trustTemperature(l), [l]);
  return (
    <article className="mk-lcard" onClick={onOpen} role="link" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen()} data-testid="mk-listing-card">
      <div className="mk-media">
        <ListingImage url={l.coverUrl} alt={l.title} name={l.categoryName} kind={l.kind} />
        <div className="tl">
          {l.featured && <Tag text="Featured" tone="gold" icon={<Star size={11} fill="currentColor" />} />}
          {l.hasVideo && <Tag text="Video" tone="dark" icon={<Play size={11} fill="currentColor" />} />}
        </div>
        {onFav && <div className="tr"><HeartButton on={!!fav} onClick={onFav} light /></div>}
        {l.distanceKm != null && <div className="bl"><DistanceTag km={l.distanceKm} /></div>}
      </div>
      <div className="mk-lcard-body">
        <div className="mk-row">
          <div className="mk-grow"><PriceText price={l.price} period={l.period} /></div>
          <TrustChip temp={temp} />
        </div>
        <h3 className="mk-title mk-clamp2">{l.title}</h3>
        <div className="mk-sm mk-clamp1">{metaLine(l, false)}</div>
        {l.needsConfirmation && <div className="mk-cap" style={{ color: 'var(--mk-warn)' }}>Seller has not confirmed lately. Ask before you go.</div>}
      </div>
      <div className="mk-lcard-foot">
        <SellerLine name={l.sellerName} verified={l.sellerVerified} rating={l.rating} count={l.ratingCount} />
        {onCompare && (
          <button className={`mk-compare-tog${compared ? ' on' : ''}`} onClick={(e) => { e.stopPropagation(); onCompare(); }} aria-pressed={!!compared}>
            <span style={{ width: 18, height: 18, borderRadius: 4, border: '2px solid currentColor', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: compared ? 'currentColor' : 'transparent' }}>
              {compared && <Check size={12} color="#fff" />}
            </span>
            {compared ? 'Added to compare' : 'Compare'}
          </button>
        )}
      </div>
    </article>
  );
}

export function CompactCard({ l, onOpen }: { l: MarketListing; onOpen: () => void }) {
  return (
    <button className="mk-ccard" onClick={onOpen}>
      <div className="mk-media">
        <ListingImage url={l.coverUrl} alt={l.title} name={l.categoryName} kind={l.kind} />
        <div className="tl">
          {l.featured && <Tag text="Featured" tone="gold" icon={<Star size={11} fill="currentColor" />} />}
          {l.sellerVerified && <Tag text="Verified" tone="success" icon={<CheckCircle2 size={11} />} />}
        </div>
        {l.distanceKm != null && <div className="bl"><DistanceTag km={l.distanceKm} /></div>}
      </div>
      <div className="mk-ccard-body">
        <span className="mk-price" style={{ fontSize: 16 }}>{marketRupees(l.price, l.period)}</span>
        <span className="mk-clamp1" style={{ fontWeight: 600, fontSize: 14 }}>{l.title}</span>
        <span className="mk-cap mk-clamp1">{metaLine(l, false)}</span>
      </div>
    </button>
  );
}

export function PostRow({ title, imageUrl, category, onClick, middle, end }: {
  title: string; imageUrl: string | null; category?: string | null; onClick?: () => void; middle?: ReactNode; end?: ReactNode;
}) {
  return (
    <div className={`mk-card tight${onClick ? ' click' : ''}`} onClick={onClick}>
      <div className="mk-rowpost">
        <div className="thumb"><ListingImage url={imageUrl} name={category} /></div>
        <div className="mk-grow" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="mk-clamp2" style={{ fontWeight: 600, fontSize: 14 }}>{title}</span>
          {middle}
        </div>
        {end}
      </div>
    </div>
  );
}

export function CategoryCard({ cat, title, sub, count, selected, wide, onClick }: {
  cat: MarketCategory; title: string; sub: string; count: number | null | undefined; selected: boolean; wide: boolean; onClick: () => void;
}) {
  const countText = count == null ? null : count > 0 ? `${count} ${count === 1 ? 'post' : 'posts'}` : 'Be the first to post';
  return (
    <button className={`mk-cat${selected ? ' on' : ''}${wide ? ' wide' : ''}`} onClick={onClick} aria-pressed={selected}>
      <span className="mk-cat-icon">{cat.imageUrl ? <img src={cat.imageUrl} alt="" /> : <CategoryIcon name={cat.name} kind={cat.kind} />}</span>
      <span className="mk-grow" style={{ display: 'flex', flexDirection: 'column' }}>
        <span className="mk-title mk-clamp1">{title}</span>
        <span className="mk-cap mk-clamp1" style={{ color: 'var(--mk-ink2)' }}>{sub}</span>
        {countText && <span className="count">{countText}</span>}
      </span>
      {selected ? <CheckCircle2 className="sel" size={20} /> : wide ? <ChevronRight size={20} color="var(--mk-ink3)" /> : null}
    </button>
  );
}

// ------------------------------------------------------------------------------------------------ bottom bar

export type MarketTab = 'home' | 'saved' | 'sell' | 'offers';

/** Home, Saved, Sell and Offers, so people move around the Marketplace without going back to the app home. */
export function MarketNav({ selected }: { selected: MarketTab }) {
  const navigate = useNavigate();
  const items: [MarketTab, string, ReactNode, string][] = [
    ['home', 'Home', <Home size={22} />, '/market'],
    ['saved', 'Saved', <Heart size={22} />, '/market/saved'],
    ['sell', 'Sell', <PlusCircle size={22} />, '/market/sell'],
    ['offers', 'Offers', <TagIcon size={22} />, '/market/offers'],
  ];
  return (
    <nav className="mk-nav" aria-label="Marketplace">
      <div className="mk-nav-in">
        {items.map(([t, label, icon, to]) => (
          <button key={t} className={t === selected ? 'on' : ''} aria-current={t === selected ? 'page' : undefined} onClick={() => t !== selected && navigate(to)}>
            <span className="ico">{icon}</span>
            {label}
          </button>
        ))}
      </div>
    </nav>
  );
}

// ------------------------------------------------------------------------------------------------ favourites

/** The posts a person saved. Loads once, toggles at once and tells the server in the background. */
export function useFavorites() {
  const loggedIn = useSession((s) => s.isLoggedIn);
  const [ids, setIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!loggedIn) return void setIds(new Set());
    void getFavoriteIds().then(setIds);
  }, [loggedIn]);
  const toggle = (id: string) => {
    const was = ids.has(id);
    setIds((s) => { const n = new Set(s); if (was) n.delete(id); else n.add(id); return n; });
    (was ? removeFavorite(id) : addFavorite(id)).catch((e: Error) => {
      setIds((s) => { const n = new Set(s); if (was) n.add(id); else n.delete(id); return n; });
      toast(e.message);
    });
  };
  return { has: (id: string) => ids.has(id), toggle };
}

// ------------------------------------------------------------------------------------------------ safety

const SAFETY_LINES: [ReactNode, string][] = [
  [<ShieldCheck size={18} />, 'Every seller is checked: phone number and a selfie video.'],
  [<Lock size={18} />, "The seller's number opens only after they accept your offer."],
  [<BanknoteX size={18} />, 'Never pay any advance before you see the house or meet the employer.'],
  [<KeyRound size={18} />, 'Sndmart never asks for your OTP, UPI PIN or a QR scan.'],
  [<Flag size={18} />, 'See something wrong? Tap Report. We check every report.'],
];

export function SafetyStrip({ onTips }: { onTips: () => void }) {
  return (
    <button className="mk-strip" onClick={onTips}>
      <Shield size={22} />
      <span className="mk-grow"><b>Safe by design</b><small>Number opens only after the seller accepts your offer.</small></span>
      <span className="tips">Safety tips</span>
      <ChevronRight size={18} color="var(--mk-brand)" />
    </button>
  );
}

export function SafetySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="How we keep you safe" footer={<button className="mk-btn primary" onClick={onClose}>Got it</button>}>
      {SAFETY_LINES.map(([icon, line]) => (
        <div key={line} className="mk-row" style={{ alignItems: 'flex-start', gap: 12 }}>
          <span className="mk-avatar" style={{ width: 36, height: 36 }}>{icon}</span>
          <span className="mk-body" style={{ paddingTop: 6 }}>{line}</span>
        </div>
      ))}
    </Sheet>
  );
}

const KN_POINTS = [
  'ಜಾಗ ಅಥವಾ ವಸ್ತುವನ್ನು ನೇರವಾಗಿ ನೋಡುವ ಮೊದಲು ಯಾರಿಗೂ ಮುಂಗಡ ಹಣ (ಅಡ್ವಾನ್ಸ್ / ಟೋಕನ್) ಕೊಡಬೇಡಿ.',
  'ಮಾರಾಟಗಾರರನ್ನು ಹಗಲಿನಲ್ಲಿ, ಜನರಿರುವ ಸ್ಥಳದಲ್ಲಿ ಭೇಟಿಯಾಗಿ. ಸಾಧ್ಯವಾದರೆ ಯಾರನ್ನಾದರೂ ಜೊತೆಗೆ ಕರೆದುಕೊಂಡು ಹೋಗಿ.',
  'OTP, UPI PIN, ಬ್ಯಾಂಕ್ ವಿವರ ಅಥವಾ ಆಧಾರ್ ಫೋಟೋವನ್ನು ಯಾರೊಂದಿಗೂ ಹಂಚಿಕೊಳ್ಳಬೇಡಿ.',
  'Sndmart ಕೇವಲ ಖರೀದಿದಾರರು ಮತ್ತು ಮಾರಾಟಗಾರರನ್ನು ಸಂಪರ್ಕಿಸುತ್ತದೆ. ನಿಮ್ಮ ಮತ್ತು ಮಾರಾಟಗಾರರ ನಡುವೆ ನಡೆಯುವ ಯಾವುದೇ ವಂಚನೆ, ನಷ್ಟ ಅಥವಾ ವಿವಾದಕ್ಕೆ Sndmart ಮತ್ತು ಅದರ ಮಾಲೀಕರು ಜವಾಬ್ದಾರರಲ್ಲ. ಎಲ್ಲಾ ವ್ಯವಹಾರ ನಿಮ್ಮದೇ ಜವಾಬ್ದಾರಿ.',
];
const EN_POINTS = [
  'Never give advance money (advance / token / booking) to anyone before you see the place or the item in person.',
  'Meet the seller in daylight, in a place with people. Take someone with you if you can.',
  'Never share your OTP, UPI PIN, bank details or Aadhaar photo with anyone.',
  'Sndmart only connects buyers and sellers. Sndmart and its owners are not responsible for any fraud, loss or dispute between you and the seller. Every deal is at your own risk.',
];

/** The warning every buyer reads, in Kannada and English, before the other side's WhatsApp opens. */
export function SafetyDialog({ open, intro, confirmLabel, fee, onAgree, onClose }: {
  open: boolean; intro: string; confirmLabel: string; fee: number | null; onAgree: () => void; onClose: () => void;
}) {
  const [agreed, setAgreed] = useState(false);
  useEffect(() => { if (open) setAgreed(false); }, [open]);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="ಸುರಕ್ಷತೆ ಸೂಚನೆ / Safety first"
      icon={<span className="mk-avatar mk-tone-warn" style={{ width: 44, height: 44 }}><Shield size={22} /></span>}
      footer={<><button className="mk-btn secondary" onClick={onClose}>Cancel</button><button className="mk-btn primary" disabled={!agreed} onClick={onAgree}>{confirmLabel}</button></>}
    >
      <div className="mk-sm">{intro}</div>
      <div className="mk-safety-block"><b className="mk-cap" style={{ color: 'var(--mk-brand)' }}>ಕನ್ನಡ</b><ol>{KN_POINTS.map((t) => <li key={t}>{t}</li>)}</ol></div>
      <div className="mk-safety-block"><b className="mk-cap" style={{ color: 'var(--mk-brand)' }}>English</b><ol>{EN_POINTS.map((t) => <li key={t}>{t}</li>)}</ol></div>
      {fee != null && fee > 0 && <Notice tone="gold" text={`Unlock fee: ${marketRupees(fee)}. You pay it once to see this seller's number. It is not refunded.`} />}
      <label className={`mk-check${agreed ? ' on' : ''}`}>
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>ನಾನು ಓದಿದ್ದೇನೆ ಮತ್ತು ಒಪ್ಪುತ್ತೇನೆ.<br />I have read this and I agree.</span>
      </label>
    </Sheet>
  );
}

const SAFETY_KEY = 'sndmart-market-safety-seen-v1';
export const safetySeen = () => { try { return localStorage.getItem(SAFETY_KEY) === '1'; } catch { return false; } };
export const markSafetySeen = () => { try { localStorage.setItem(SAFETY_KEY, '1'); } catch { /* private mode */ } };

// ------------------------------------------------------------------------------------------------ offer, report, rate

export function OfferDialog({ open, price, period, busy, showReminder, onReadRules, onClose, onSend }: {
  open: boolean; price: number; period: string; busy: boolean; showReminder: boolean; onReadRules: () => void; onClose: () => void; onSend: (amount: number, msg: string | null) => void;
}) {
  const [amount, setAmount] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => { if (open) { setAmount(''); setMsg(''); } }, [open]);
  const picks = ([['Asking', Math.round(price)], ['5% less', niceAmount(price * 0.95)], ['10% less', niceAmount(price * 0.9)]] as [string, number][])
    .filter(([, v]) => v > 0)
    .filter(([, v], i, a) => a.findIndex(([, w]) => w === v) === i);
  const ok = Number(amount) > 0;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Make an offer"
      footer={<><button className="mk-btn secondary" onClick={onClose}>Cancel</button><button className="mk-btn primary" disabled={!ok || busy} onClick={() => onSend(Number(amount), msg.trim() || null)}>{busy ? 'Sending...' : 'Send offer'}</button></>}
    >
      <div className="mk-row"><span className="mk-sm">Asking</span><PriceText price={price} period={period} /></div>
      <div className="mk-chips">
        {picks.map(([label, v]) => (
          <button key={label} className={`mk-pill${amount === String(v) ? ' on' : ''}`} onClick={() => setAmount(String(v))}>{label} · {marketRupees(v)}</button>
        ))}
      </div>
      <Field label="Your offer" value={amount} onChange={(v) => setAmount(v.replace(/\D/g, '').slice(0, 9))} prefix="₹" number placeholder="Enter amount" />
      <Field label="Message (optional)" value={msg} onChange={(v) => setMsg(v.slice(0, 300))} multiline placeholder="Example: Can I see it on Sunday?" maxChars={300} />
      <div className="mk-cap">The seller can accept, say no, or send a counter offer.</div>
      {showReminder && <Notice tone="warn" icon={<Shield size={18} />} text="Never pay any advance before you see the place and meet the person." action="Rules" onAction={onReadRules} />}
    </Sheet>
  );
}

export function ReasonDialog({ open, title, reasons, busy, onClose, onSend }: {
  open: boolean; title: string; reasons: [string, string][]; busy: boolean; onClose: () => void; onSend: (reason: string, note: string | null) => void;
}) {
  const [reason, setReason] = useState(reasons[0][0]);
  const [note, setNote] = useState('');
  useEffect(() => { if (open) { setReason(reasons[0][0]); setNote(''); } }, [open, reasons]);
  return (
    <Sheet open={open} onClose={onClose} title={title}
      footer={<><button className="mk-btn secondary" onClick={onClose}>Cancel</button><button className="mk-btn primary" disabled={busy} onClick={() => onSend(reason, note.trim() || null)}>Report</button></>}>
      <div>
        {reasons.map(([k, label]) => (
          <label key={k} className="mk-radio"><input type="radio" name="reason" checked={reason === k} onChange={() => setReason(k)} />{label}</label>
        ))}
      </div>
      <Field label="Details (optional)" value={note} onChange={(v) => setNote(v.slice(0, 500))} multiline maxChars={500} />
    </Sheet>
  );
}

const STAR_WORDS = ['Very bad', 'Bad', 'Okay', 'Good', 'Excellent'];
export function RateDialog({ open, busy, onClose, onSend }: { open: boolean; busy: boolean; onClose: () => void; onSend: (stars: number, note: string | null) => void }) {
  const [stars, setStars] = useState(5);
  const [note, setNote] = useState('');
  return (
    <Sheet open={open} onClose={onClose} title="Rate this seller"
      footer={<><button className="mk-btn secondary" onClick={onClose}>Cancel</button><button className="mk-btn primary" disabled={busy} onClick={() => onSend(stars, note.trim() || null)}>Submit</button></>}>
      <div className="mk-stars">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} className={n <= stars ? 'on' : ''} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => setStars(n)}><Star size={38} fill={n <= stars ? 'currentColor' : 'none'} /></button>
        ))}
      </div>
      <div className="mk-sm" style={{ textAlign: 'center', fontWeight: 600 }}>{STAR_WORDS[stars - 1]}</div>
      <Field label="Comment (optional)" value={note} onChange={(v) => setNote(v.slice(0, 300))} multiline placeholder="How was the deal?" maxChars={300} />
    </Sheet>
  );
}

// ------------------------------------------------------------------------------------------------ filters

export function FilterSheet({ open, start, parent, subTypes, startSubType, haveLocation, onClose, onApply }: {
  open: boolean; start: MarketFilter; parent: MarketCategory | null; subTypes: MarketCategory[]; startSubType: string | null; haveLocation: boolean;
  onClose: () => void; onApply: (f: MarketFilter, sub: string | null) => void;
}) {
  const [f, setF] = useState(start);
  const [sub, setSub] = useState(startSubType);
  const [fields, setFields] = useState<MarketField[]>([]);
  useEffect(() => { if (open) { setF(start); setSub(startSubType); } }, [open, start, startSubType]);
  useEffect(() => {
    setFields([]);
    if (sub) void getFields(sub).then((x) => setFields(filterableFields(x))).catch(() => undefined);
  }, [sub]);
  const kind = parent?.kind;
  const subCat = subTypes.find((c) => c.id === sub);
  const isSale = isSaleCategory(subCat?.name);
  const hasPoster = fields.some((x) => x.key === 'poster_type');
  const Group = ({ title, children }: { title: string; children: ReactNode }) => (
    <div className="mk-stack" style={{ gap: 10 }}><h3 className="mk-title">{title}</h3><div className="mk-chips">{children}</div></div>
  );
  return (
    <Sheet open={open} onClose={onClose} title="Filters"
      footer={<><button className="mk-btn secondary" onClick={() => { setF(emptyFilter()); setSub(null); }}>Clear all</button><button className="mk-btn primary" onClick={() => onApply(f, sub)}>Show posts</button></>}>
      {subTypes.length > 0 && (
        <Group title="Type">
          <button className={`mk-pill${sub == null ? ' on' : ''}`} onClick={() => { setSub(null); setF({ ...f, attrs: {} }); }}>All</button>
          {subTypes.map((c) => <button key={c.id} className={`mk-pill${sub === c.id ? ' on' : ''}`} onClick={() => { setSub(c.id); setF({ ...f, attrs: {} }); }}>{c.name}</button>)}
        </Group>
      )}
      <div className="mk-stack" style={{ gap: 10 }}>
        <h3 className="mk-title">{kind === 'job' ? 'Salary' : kind === 'property' && !isSale ? 'Rent' : 'Price'}</h3>
        <div className="mk-chips">
          {pricePresets(kind, isSale).map(([label, lo, hi]) => {
            const on = f.minPrice === lo && f.maxPrice === hi;
            return <button key={label} className={`mk-pill${on ? ' on' : ''}`} onClick={() => setF(on ? { ...f, minPrice: null, maxPrice: null } : { ...f, minPrice: lo, maxPrice: hi })}>{label}</button>;
          })}
        </div>
        <div className="mk-row" style={{ gap: 12 }}>
          <div className="mk-grow"><Field label="Min" value={f.minPrice != null ? String(f.minPrice) : ''} prefix="₹" number onChange={(v) => { const d = v.replace(/\D/g, '').slice(0, 9); setF({ ...f, minPrice: d ? Number(d) : null }); }} /></div>
          <div className="mk-grow"><Field label="Max" value={f.maxPrice != null ? String(f.maxPrice) : ''} prefix="₹" number onChange={(v) => { const d = v.replace(/\D/g, '').slice(0, 9); setF({ ...f, maxPrice: d ? Number(d) : null }); }} /></div>
        </div>
      </div>
      {fields.map((field) => {
        const options = field.type === 'yesno' ? ['Yes', 'No'] : field.options;
        const picked = f.attrs[field.key] ?? [];
        return (
          <Group key={field.key} title={field.key === 'poster_type' ? 'Posted by' : field.label}>
            {options.map((o) => (
              <button key={o} className={`mk-pill${picked.includes(o) ? ' on' : ''}`}
                onClick={() => setF({ ...f, attrs: { ...f.attrs, [field.key]: picked.includes(o) ? picked.filter((x) => x !== o) : [...picked, o] } })}>{o}</button>
            ))}
          </Group>
        );
      })}
      {kind !== 'job' && !hasPoster && (
        <Group title="Posted by">
          {SELLER_TYPES.filter(([k]) => k !== 'employer').map(([k, label]) => (
            <button key={k} className={`mk-pill${f.sellerType === k ? ' on' : ''}`} onClick={() => setF({ ...f, sellerType: f.sellerType === k ? null : k })}>{label}</button>
          ))}
        </Group>
      )}
      <Group title={haveLocation ? 'Distance' : 'Distance (turn on location to use it)'}>
        {DISTANCES.map((km) => <button key={km} className={`mk-pill${f.radiusKm === km ? ' on' : ''}`} onClick={() => setF({ ...f, radiusKm: km })}>{km >= 25 ? 'Whole city' : `Within ${km} km`}</button>)}
      </Group>
      <Group title="Sort by">
        {SORTS.map(([k, label]) => <button key={k} className={`mk-pill${f.sort === k ? ' on' : ''}`} onClick={() => setF({ ...f, sort: k })}>{label}</button>)}
      </Group>
    </Sheet>
  );
}

// ------------------------------------------------------------------------------------------------ jobs

export function ApplySheet({ open, jobTitle, knownName, knownPhone, busy, onClose, onSend }: {
  open: boolean; jobTitle: string; knownName: string | null; knownPhone: string | null; busy: boolean; onClose: () => void;
  onSend: (name: string, phone: string, experience: string | null, note: string | null) => void;
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [exp, setExp] = useState<string | null>(null);
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!open) return;
    setName((knownName ?? '').slice(0, 80));
    setPhone(phoneDigits(knownPhone ?? '').slice(-10));
    setExp(null);
    setNote('');
  }, [open, knownName, knownPhone]);
  const ok = name.trim().length >= 2 && phone.length === 10;
  return (
    <Sheet open={open} onClose={onClose} title="Apply for this job" sub={jobTitle}
      footer={<><button className="mk-btn secondary" onClick={onClose}>Cancel</button><button className="mk-btn primary" disabled={!ok || busy} onClick={() => onSend(name.trim(), phone, exp, note.trim() || null)}>{busy ? 'Sending...' : 'Send application'}</button></>}>
      <Field label="Your name" value={name} onChange={(v) => setName(v.slice(0, 80))} placeholder="Name the employer will see" />
      <Field label="Phone number" value={phone} onChange={(v) => setPhone(v.replace(/\D/g, '').slice(0, 10))} prefix="+91" phone helper="The employer will call you on this number." />
      <div className="mk-stack" style={{ gap: 8 }}>
        <span style={{ fontWeight: 600, fontSize: 14 }}>Experience</span>
        <div className="mk-chips">{EXPERIENCE_CHOICES.map((e) => <button key={e} className={`mk-pill${exp === e ? ' on' : ''}`} onClick={() => setExp(exp === e ? null : e)}>{e}</button>)}</div>
      </div>
      <Field label="Message (optional)" value={note} onChange={(v) => setNote(v.slice(0, 300))} multiline placeholder="Example: I can join on Monday. I have a bike." maxChars={300} />
      <Notice tone="warn" text="Never pay money to get a job. A real employer does not ask for a fee." />
    </Sheet>
  );
}

export function Steps({ title, steps, warning }: { title: string; steps: [string, string][]; warning: string }) {
  return (
    <div className="mk-card">
      <h3 className="mk-title" style={{ marginBottom: 14 }}>{title}</h3>
      <div className="mk-stack">
        {steps.map(([t, s], i) => (
          <div key={t} className="mk-row" style={{ alignItems: 'flex-start', gap: 12 }}>
            <span className="mk-step-dot">{i + 1}</span>
            <div><div style={{ fontWeight: 600, fontSize: 14 }}>{t}</div><div className="mk-sm">{s}</div></div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 14 }}><Notice tone="warn" text={warning} /></div>
    </div>
  );
}

export const callUrl = (phone: string) => `tel:${phoneDigits(phone)}`;

/** The employer's list of people who applied for one job. Call, WhatsApp, shortlist or say no. */
export function ApplicantsSheet({ open, listingId, jobTitle, onClose }: { open: boolean; listingId: string; jobTitle: string; onClose: () => void }) {
  const [items, setItems] = useState<MarketApplicant[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!open) return;
    getJobApplicants(listingId).then((x) => { setItems(x); setError(null); }).catch((e: Error) => { setError(e.message); setItems([]); });
  }, [open, listingId, reload]);
  const set = (a: MarketApplicant, status: string) => {
    setItems((l) => l?.map((x) => (x.id === a.id ? { ...x, status, isNew: false } : x)) ?? null);
    setApplicationStatus(a.id, status).catch((e: Error) => { setError(e.message); setReload((r) => r + 1); });
  };
  return (
    <Sheet open={open} onClose={onClose} title="People who applied" sub={jobTitle}>
      {error && <Notice text={error} action="Try again" onAction={() => setReload((r) => r + 1)} />}
      {items == null ? <><Skeleton height={140} /><Skeleton height={140} /></> : items.length === 0 && !error ? (
        <EmptyState icon={<Briefcase size={28} />} title="No one has applied yet" body="We will send you a notification when someone applies." />
      ) : items.map((a) => {
        const [tag, tone] = applicationStatusText(a.status, true);
        return (
          <div key={a.id} className="mk-card tight">
            <div className="mk-row" style={{ gap: 12 }}>
              <Avatar name={a.name} size={40} />
              <div className="mk-grow">
                <div className="mk-title mk-clamp1">{a.name}</div>
                <div className="mk-cap">{[a.experience, shortDate(a.createdAt) ? `Applied ${shortDate(a.createdAt)}` : null].filter(Boolean).join('  ·  ')}</div>
              </div>
              {(a.status !== 'applied' || a.isNew) && <Tag text={tag} tone={tone} />}
            </div>
            {a.note && <div className="mk-sm" style={{ marginTop: 8 }}>"{a.note}"</div>}
            <div className="mk-row" style={{ marginTop: 12 }}>
              <a className="mk-btn primary compact mk-grow" href={callUrl(a.phone)}>Call</a>
              <a className="mk-btn secondary compact mk-grow" target="_blank" rel="noreferrer"
                href={`https://wa.me/91${phoneDigits(a.phone)}?text=${encodeURIComponent(`Hi ${a.name}, about your application on Sndmart for "${jobTitle}".`)}`}>WhatsApp</a>
            </div>
            <div className="mk-row" style={{ marginTop: 4, flexWrap: 'wrap', gap: 2 }}>
              {([['shortlisted', 'Shortlist'], ['hired', 'Hired'], ['rejected', 'Not now']] as [string, string][]).map(([s, label]) => (
                <button key={s} className={`mk-btn text compact${a.status === s ? '' : ' muted'}`} onClick={() => set(a, a.status === s ? 'applied' : s)}>
                  {a.status === s && <CheckCircle2 size={16} />}{label}
                </button>
              ))}
            </div>
          </div>
        );
      })}
      <div className="mk-cap">Call the people you like soon: good people get other jobs fast. Never ask anyone for money.</div>
    </Sheet>
  );
}

export function badgeLines(badges: string[]): string[] {
  return badges.map((b) => BADGE_TEXT[b]).filter((x): x is string => !!x);
}

export { Search };
