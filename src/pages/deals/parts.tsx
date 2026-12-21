import { type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Baby, BookOpen, Clock, Dumbbell, Footprints, Info, Plane, Search, Shirt, ShoppingBasket, Smartphone,
  Sofa, Sparkles, Tag, Ticket, Tv, Watch, X, Gem,
} from 'lucide-react';
import { type DealCard, type DealCategory, type DealStore, artPhoto, colorFor, endsLabel, headline, rupees, sized } from '../../lib/deals';
import '../../deals.css';

export const ICONS: Record<string, ReactNode> = {
  phone: <Smartphone size={26} />, tv: <Tv size={26} />, shirt: <Shirt size={26} />, dress: <Gem size={26} />, shoe: <Footprints size={26} />,
  watch: <Watch size={26} />, beauty: <Sparkles size={26} />, home: <Sofa size={26} />, basket: <ShoppingBasket size={26} />, baby: <Baby size={26} />,
  health: <Dumbbell size={26} />, book: <BookOpen size={26} />, plane: <Plane size={26} />, tag: <Tag size={26} />,
};

/** #2563EB -> rgba(37,99,235,a) */
export function tint(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 6 ? h : '6236d9', 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
export function darker(hex: string): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 6 ? h : '6236d9', 16);
  const f = (v: number) => Math.round(v * 0.72);
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
const gradient = (c: string) => `linear-gradient(135deg, ${c}, ${darker(c)})`;
/** The category colour, darkened, at some opacity: the shade laid over a photo so white text stays readable. */
function deep(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 6 ? h : '6236d9', 16);
  const f = (v: number) => Math.round(v * 0.45);
  return `rgba(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)},${a})`;
}

export function TopBar({ title, sub, onBack }: { title: string; sub?: string | null; onBack?: () => void }) {
  const navigate = useNavigate();
  return (
    <div className="dl-top">
      <div className="dl-top-in">
        <button className="dl-back" aria-label="Back" onClick={onBack ?? (() => (window.history.length > 1 ? navigate(-1) : navigate('/')))}><ArrowLeft size={22} /></button>
        <div style={{ minWidth: 0 }}>
          <h1 className="dl-clamp">{title}</h1>
          {sub && <small>{sub}</small>}
        </div>
      </div>
    </div>
  );
}

export function SearchBox({ value, onChange, onSubmit, hint = 'Search deals, brands or stores' }: { value: string; onChange: (v: string) => void; onSubmit: (v: string) => void; hint?: string }) {
  return (
    <form className="dl-search" role="search" onSubmit={(e) => { e.preventDefault(); onSubmit(value.trim()); }}>
      <Search size={20} />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={hint} aria-label="Search deals" enterKeyHint="search" />
      {value && <button type="button" className="x" aria-label="Clear" onClick={() => onChange('')}><X size={16} /></button>}
    </form>
  );
}

export function StoreLogo({ name, logo, size }: { name: string; logo: string | null; size: number }) {
  return (
    <span className="dl-logo" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {logo ? <img src={logo} alt={name} loading="lazy" /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function SectionHead({ title, sub, action = 'See all', onAction }: { title: string; sub?: string; action?: string | null; onAction?: () => void }) {
  return (
    <div className="dl-head">
      <div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>
      {action && onAction && <button className="all" onClick={onAction}>{action} →</button>}
    </div>
  );
}

/** Photo when the deal has one, otherwise designed art: category colour, the discount in big type and the store logo. */
export function DealArt({ d, color, kind }: { d: DealCard; color: string; kind: 'tile' | 'grid' | 'hero' }) {
  const ph = artPhoto(d);
  return (
    <div className={`dl-art ${kind}`}>
      {ph?.kind === 'product' ? (
        <>
          <div className="photo"><img src={ph.url} alt={d.title} loading="lazy" /></div>
          {d.percent_off != null && <span className="dl-off">{d.percent_off}% OFF</span>}
        </>
      ) : ph ? (
        <>
          <img className="scene" src={sized(ph.url, kind === 'hero' ? 900 : 480) ?? ''} alt="" loading="lazy" />
          <span className="shade" style={{ background: `linear-gradient(180deg, rgba(0,0,0,.05) 0%, ${deep(color, 0.55)} 55%, ${deep(color, 0.92)} 100%)` }} />
          <div className="txt low"><b>{headline(d)}</b><small>{d.coupon_code ? 'with coupon' : `on ${d.store_name}`}</small></div>
        </>
      ) : (
        <>
          <div className="bg" style={{ background: gradient(color) }} />
          <span className="ring1" /><span className="ring2" />
          <div className="txt"><b>{headline(d)}</b><small>{d.coupon_code ? 'with coupon' : `on ${d.store_name}`}</small></div>
        </>
      )}
      <span className="lg"><StoreLogo name={d.store_name} logo={d.store_logo} size={kind === 'hero' ? 34 : 26} /></span>
    </div>
  );
}

export function Price({ d, big = false }: { d: DealCard; big?: boolean }) {
  const now = rupees(d.deal_price);
  if (!now) return null;
  const was = rupees(d.original_price);
  return (
    <div className={`dl-price${big ? ' big' : ''}`}>
      <b>{now}</b>{was && (d.original_price ?? 0) > (d.deal_price ?? 0) && <s>{was}</s>}
    </div>
  );
}

export function Tags({ d, both = false }: { d: DealCard; both?: boolean }) {
  const ends = endsLabel(d.ends_on);
  if (!d.coupon_code && !ends) return null;
  return (
    <div className="dl-tags">
      {d.coupon_code && <span className="dl-code"><Ticket size={11} />{d.coupon_code}</span>}
      {ends && (both || !d.coupon_code) && <span className="dl-ends"><Clock size={11} />{ends}</span>}
    </div>
  );
}

export function DealCardView({ d, categories, kind, onOpen }: { d: DealCard; categories: DealCategory[]; kind: 'tile' | 'grid'; onOpen: (d: DealCard) => void }) {
  return (
    <button className={`dl-card ${kind}`} onClick={() => onOpen(d)} data-testid={`deal-${d.id}`}>
      <DealArt d={d} color={colorFor(d.category_id, categories)} kind={kind} />
      <span className="sn">{d.store_name}</span>
      <span className="tt">{d.title}</span>
      <Price d={d} />
      <Tags d={d} both={kind === 'grid'} />
    </button>
  );
}

export function FeaturedCard({ d, categories, onOpen }: { d: DealCard; categories: DealCategory[]; onOpen: (d: DealCard) => void }) {
  const c = colorFor(d.category_id, categories);
  return (
    <button className="dl-feat" style={{ background: gradient(c) }} onClick={() => onOpen(d)} data-testid={`featured-${d.id}`}>
      {d.image_url && <img className="ph" src={d.image_url} alt="" loading="lazy" />}
      {!d.image_url && artPhoto(d) && (
        <>
          <img className="scene" src={sized(artPhoto(d)!.url, 900) ?? ''} alt="" loading="lazy" />
          <span className="shade" style={{ background: `linear-gradient(90deg, ${deep(c, 0.95)} 0%, ${deep(c, 0.75)} 50%, rgba(0,0,0,.08) 100%)` }} />
        </>
      )}
      <span className="st"><StoreLogo name={d.store_name} logo={d.store_logo} size={24} />{d.store_name}</span>
      <span>
        <span className="big">{headline(d)}</span>
        <span className={`t${d.image_url ? ' short' : ''}`}>{d.title}</span>
      </span>
      <span className="go" style={{ color: darker(c) }}>Shop now <ArrowRight size={13} /></span>
    </button>
  );
}

export function CategoryGrid({ categories, onPick }: { categories: DealCategory[]; onPick: (c: DealCategory) => void }) {
  return (
    <div className="dl-cats">
      {categories.map((c) => (
        <button key={c.id} className="dl-cat" onClick={() => onPick(c)} data-testid={`deal-cat-${c.id}`}>
          {c.image_url
            ? <span className="ic photo" style={{ background: tint(c.color, 0.13) }}><img src={sized(c.image_url, 200) ?? ''} alt="" loading="lazy" /></span>
            : <span className="ic" style={{ background: tint(c.color, 0.13), color: c.color }}>{ICONS[c.icon] ?? ICONS.tag}</span>}
          <b>{c.name}</b>
          <small>{c.count} deals</small>
        </button>
      ))}
    </div>
  );
}

export function StoreRow({ stores, onPick }: { stores: DealStore[]; onPick: (s: DealStore) => void }) {
  return (
    <div className="dl-row">
      {stores.map((s) => (
        <button key={s.id} className="dl-store" onClick={() => onPick(s)}>
          <StoreLogo name={s.name} logo={s.logo_url} size={56} />
          <b>{s.name}</b>
          <small>{s.count} offers</small>
        </button>
      ))}
    </div>
  );
}

export function Disclosure({ text }: { text: string }) {
  return <div className="dl-note"><Info size={16} style={{ flex: 'none', marginTop: 1 }} /><span>{text}</span></div>;
}

export function Empty({ title, text, action, onAction }: { title: string; text: string; action?: string; onAction?: () => void }) {
  return (
    <div className="dl-empty">
      <div className="ic"><Tag size={30} /></div>
      <b>{title}</b><p>{text}</p>
      {action && <button className="dl-btn" style={{ marginTop: 14, height: 44 }} onClick={onAction}>{action}</button>}
    </div>
  );
}
