import { useEffect, useState } from 'react';
import { ProductImage } from '../ui';
import type { TopItem } from '../../lib/repository';

const ITEM_CAROUSEL_MS = 2800;

/** Auto-sliding photo+price strip of a hotel's top dishes (Swiggy-style), shown in place of the
 * static banner when at least 2 real item photos are available. Also reused, larger and slightly
 * slower, as the hero carousel on the hotel menu/detail page (see HotelMenuPage.tsx). Dots are decorative only (this
 * sits inside the card's own <button>, so no nested interactive controls).
 *
 * Every slide's <img> is mounted once, up front, and stays mounted — "sliding" only moves a CSS
 * transform on the track. An earlier version re-pointed a single <img>'s src on a timer, which on
 * some mobile browsers/WebViews would fail to re-fetch and leave every slide after the first blank.
 * Mounting all images at once (and loading them all eagerly, since the strip is small and above the
 * fold) removes that race entirely — there is no src swap to race. */
export function HotelItemCarousel({
  items,
  name,
  isOpen,
  intervalMs = ITEM_CAROUSEL_MS,
  imageWidth = 480,
}: {
  items: TopItem[];
  name: string;
  isOpen: boolean;
  intervalMs?: number;
  imageWidth?: number;
}) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    setIndex(0);
    if (items.length < 2) return;
    const t = setInterval(() => {
      if (document.hidden) return;
      setIndex((i) => (i + 1) % items.length);
    }, intervalMs);
    return () => clearInterval(t);
  }, [items, intervalMs]);
  if (!items.length) return null;
  return (
    <>
      <div className="hotel-item-carousel-track" style={{ transform: `translateX(-${index * 100}%)` }}>
        {items.map((item, i) => (
          <div className="hotel-item-carousel-slide" key={i}>
            <ProductImage url={item.image_url} alt={`${item.name} at ${name}`} grayscale={!isOpen} width={imageWidth} priority />
            <span className="hotel-item-price">{item.name} at ₹{item.price}</span>
          </div>
        ))}
      </div>
      {items.length > 1 && (
        <span className="hotel-item-dots" aria-hidden="true">
          {items.map((_, i) => (
            <i key={i} className={i === index ? 'active' : ''} />
          ))}
        </span>
      )}
    </>
  );
}

