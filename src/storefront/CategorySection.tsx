import { memo, useEffect, useRef, useState } from 'react';
import type { MenuCategory } from './api';
import { ItemRow } from './Items';
import { countOf } from './menuParts';
import { useMenuStore } from './menuStore';

/** Menus up to this size are drawn at once. */
export const WHOLE = 80;
const STEP = 24;
/** about how much room one item takes, measured on what is drawn (all sections of a page look the same) */
let px = 110;

/**
 * One category of the menu. Only the items near the screen are drawn (and loaded); the rest is an empty space of about the right height,
 * so a shop with thousands of products opens as fast as a small one.
 */
export const CategorySection = memo(function CategorySection({ id, cat, place, whole, need, showImage, tile }: {
  id: string;
  cat: MenuCategory;
  /** the place of the first item in the whole menu */
  place: number;
  whole: boolean;
  /** loads the menu up to this place */
  need: (place: number) => unknown;
  showImage: boolean;
  tile: boolean;
}) {
  const count = countOf(cat);
  // the first items of the menu do not wait
  const [wanted, setWanted] = useState(() => (place < STEP ? STEP : 0));
  const tries = useMenuStore((s) => s.tries);
  const grid = useRef<HTMLDivElement>(null);
  const tail = useRef<HTMLDivElement>(null);
  const ask = useRef(need);
  ask.current = need;
  const shown = whole ? cat.items : cat.items.slice(0, wanted);
  const drawn = shown.length;
  const left = whole ? 0 : count - drawn;
  useEffect(() => {
    if (grid.current && drawn > 0) px = Math.max(20, grid.current.offsetHeight / drawn);
    const end = tail.current;
    if (left <= 0 || !end) return;
    const io = new IntersectionObserver(
      (seen) => {
        if (!seen.some((e) => e.isIntersecting)) return;
        setWanted(drawn + STEP);
        if (drawn + STEP > cat.items.length && cat.items.length < count) void ask.current(place + Math.min(count, drawn + STEP) - 1);
      },
      { rootMargin: '1200px 0px' },
    );
    io.observe(end);
    return () => io.disconnect();
  }, [left, drawn, cat.items.length, count, place, tries]);
  return (
    <section id={id} className="sf-cat">
      <h2>{cat.category}</h2>
      <div className="sf-cat-items" ref={grid}>
        {shown.map((i) => (
          <ItemRow key={i.id} item={i} showImage={showImage} tile={tile} />
        ))}
      </div>
      {left > 0 && <div ref={tail} style={{ height: Math.round(left * px) }} aria-hidden="true" />}
    </section>
  );
});

/** Goes to a category at once. What is drawn above it only then gets its real height, so its place is corrected until the customer touches the page. */
export function jumpTo(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  let left = 12;
  const stop = () => { left = 0; };
  const events = ['pointerdown', 'wheel', 'touchstart', 'keydown'] as const;
  events.forEach((e) => window.addEventListener(e, stop, { once: true, passive: true }));
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  const go = () => {
    if (left-- <= 0) return events.forEach((e) => window.removeEventListener(e, stop));
    if (Math.abs(el.getBoundingClientRect().top - margin) > 2) el.scrollIntoView();
    setTimeout(go, 100);
  };
  go();
}
