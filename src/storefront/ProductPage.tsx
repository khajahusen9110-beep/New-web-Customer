import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CenterSpinner, ErrorCard, toast } from '../components/ui';
import { rupees } from './format';
import type { MenuItem } from './api';
import { HIGHLIGHT_ICONS, percentOff, wordsFor } from './categories';
import { Icon } from './icons';
import { askLink, BuyButton, ItemRow, noticeText, NoteInput, useItem } from './Items';
import { useMenu } from './menuStore';
import { ItemBadges, ReviewList, SalePrice, WishHeart } from './OffersUi';
import { bulkText, getProductReviews, rememberViewed, useExtras, type PublicReview } from './marketing';
import { CompareToggle } from './ComparePage';
import { CartBar, SfHeader, SfPage, usePreviewToken, useStorefront } from './StorefrontApp';

/** Photos to swipe through; the small ones below jump to a photo. */
function Photos({ item }: { item: MenuItem }) {
  const sf = useStorefront();
  const photos = useMemo(() => [...new Set([item.image_url, ...(item.photos ?? [])].filter((x): x is string => !!x))], [item]);
  const [at, setAt] = useState(0);
  if (photos.length === 0)
    return (
      <div className="sf-p-photo sf-item-tile" aria-hidden="true">
        <Icon name={wordsFor(sf.category_key).icon} size={96} strokeWidth={1.1} />
      </div>
    );
  const show = (i: number) => {
    const row = document.getElementById('sf-p-row');
    row?.scrollTo({ left: i * row.clientWidth, behavior: 'smooth' });
  };
  return (
    <div>
      <div className="sf-p-row" id="sf-p-row" onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}>
        {photos.map((src, i) => (
          <img key={src} src={src} alt={i === 0 ? item.name : `${item.name}, photo ${i + 1}`} className="sf-p-photo" />
        ))}
      </div>
      {photos.length > 1 && (
        <div className="sf-p-thumbs">
          {photos.map((src, i) => (
            <button key={src} className={i === at ? 'on' : ''} onClick={() => show(i)} aria-label={`Photo ${i + 1}`}>
              <img src={src} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Product({ item, more }: { item: MenuItem; more: MenuItem[] }) {
  const sf = useStorefront();
  const s = useItem(item);
  const off = s.mrp != null ? percentOff(item) : 0;
  const bulk = useExtras((x) => x.extras.bulk?.[item.id]);
  const ask = askLink(sf, item, false);
  const [reviews, setReviews] = useState<PublicReview[]>([]);
  useEffect(() => {
    if (sf.preview) return;
    rememberViewed(sf.id, item.id);
    let alive = true;
    getProductReviews(sf.id, item.id).then((r) => alive && setReviews(r));
    return () => {
      alive = false;
    };
  }, [sf.id, sf.preview, item.id]);
  const share = async () => {
    const url = `${sf.url.replace(/\/$/, '')}/item/${item.id}`;
    try {
      if (navigator.share) await navigator.share({ title: item.name, url });
      else {
        await navigator.clipboard.writeText(url);
        toast('Link copied');
      }
    } catch {
      // the customer closed the share window
    }
  };
  return (
    <>
      <div className="sf-p">
        <Photos item={item} />
        <div className="sf-p-info">
          {item.brand && <p className="sf-p-brand">{item.brand}</p>}
          <h1>{item.name}</h1>
          <ItemBadges item={item} />
          <p className="sf-p-price">
            {item.ask_price ? 'Price on request' : s.price != null ? rupees(s.price) : ''}
            {!item.ask_price && <SalePrice item={item} price={s.price} />}
            {s.mrp != null && (
              <>
                {' '}
                <s className="sf-mrp">MRP {rupees(s.mrp)}</s> <span className="sf-off">{off}% off</span>
              </>
            )}
          </p>
          {!s.variant && item.unit && <p className="sf-item-facts">{item.unit}</p>}
          {!item.ask_price && item.variants.length === 0 && bulk && <p className="sf-bulk">Wholesale rate: {bulkText(bulk)}</p>}
          {sf.kind === 'shop' && <CompareToggle id={item.id} />}
          {item.variants.length > 1 && (
            <div className="sf-sizes" role="radiogroup" aria-label="Size or option">
              {item.variants.map((v) => (
                <button key={v.id} role="radio" aria-checked={v.id === s.variant?.id} className={v.id === s.variant?.id ? 'on' : ''} onClick={() => s.setVariantId(v.id)}>
                  {v.label}
                </button>
              ))}
            </div>
          )}
          {s.minQty > 1 && <p className="sf-item-facts">Minimum {s.minQty}</p>}
          {!s.soldOut && s.maxQty != null && s.maxQty <= 5 && !item.ask_price && <p className="sf-item-few">Only {s.maxQty} left</p>}
          {!!item.lead_hours && (
            <p className="sf-p-note">
              <Icon name="CalendarClock" size={17} /> {noticeText(item.lead_hours)}. You pick the day and time at the checkout.
            </p>
          )}
          {item.custom?.photo && (
            <p className="sf-p-note">
              <Icon name="Camera" size={17} /> {item.custom.required ? 'Needs your photo' : 'You can send a photo'}: add it at the checkout.
            </p>
          )}
          <NoteInput item={item} s={s} />
          <div className="sf-p-buy">
            <WishHeart itemId={item.id} />
            <BuyButton item={item} s={s} big />
          </div>
          <div className="sf-contact">
            {ask && !item.ask_price && (
              <a href={ask} target="_blank" rel="noopener noreferrer">
                Ask the shop
              </a>
            )}
            <button onClick={share}>
              <Icon name="Share2" size={14} /> Share
            </button>
          </div>
          {item.description && <p className="sf-p-desc">{item.description}</p>}
          {!!item.specs?.length && (
            <table className="sf-specs">
              <tbody>
                {item.specs.map((x) => (
                  <tr key={x.k}>
                    <th scope="row">{x.k}</th>
                    <td>{x.v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!!sf.highlights?.length && (
            <ul className="sf-highlights sf-p-high">
              {sf.highlights.map((h) => (
                <li key={h.key}>
                  <Icon name={HIGHLIGHT_ICONS[h.key] ?? 'BadgeCheck'} size={18} /> {h.text}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {reviews.length > 0 && (
        <section className="sf-section">
          <h2>Reviews</h2>
          <ReviewList reviews={reviews} />
        </section>
      )}
      {more.length > 0 && (
        <section className="sf-cat">
          <h2>You may also like</h2>
          <div className="sf-menu-grid">
            <div className="sf-cat-items">
              {more.map((i) => (
                <ItemRow key={i.id} item={i} tile />
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}

export default function ProductPage() {
  const { id = '' } = useParams();
  const sf = useStorefront();
  const { menu, error, load } = useMenu(sf.id, usePreviewToken());
  const cat = menu?.find((c) => c.items.some((i) => i.id === id));
  const item = cat?.items.find((i) => i.id === id);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);
  useEffect(() => {
    if (!item) return;
    const before = document.title;
    document.title = `${item.name} - ${sf.vendor.name}`;
    return () => {
      document.title = before;
    };
  }, [item, sf.vendor.name]);
  return (
    <>
      <SfHeader back="/" />
      <SfPage wide>
        {error ? (
          <ErrorCard message={error} onRetry={load} />
        ) : !menu ? (
          <CenterSpinner />
        ) : !item || !cat ? (
          <p className="sf-muted">This item is not on the website any more.</p>
        ) : (
          <Product key={item.id} item={item} more={cat.items.filter((i) => i.id !== item.id).slice(0, 8)} />
        )}
      </SfPage>
      <CartBar />
    </>
  );
}
