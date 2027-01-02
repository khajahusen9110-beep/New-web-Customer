// One post: photos, price, details, video, seller, how contact works, area map, history, report.
// Same page as the Android app's MarketDetailScreen.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Ban, CalendarCheck, CheckCircle2, ChevronRight, Flag, Languages, MessageCircle, Navigation, Play, Share2, Tag as TagIcon, UserX, X,
} from 'lucide-react';
import { useSession } from '../../store/session';
import {
  REPORT_REASONS, SELLER_REPORT_REASONS, attrLabel, attrValue, distanceKm, distanceText, historyLine, isKannada, marketRupees, memberSince,
  ratingText, sellerTypeLabel, shareText, shortDate, trustTemperature, listingShareUrl, isListingId, whatsAppUrl,
  type MarketDetail, type MarketListing, type MarketSellerCard,
} from '../../lib/market';
import {
  blockSeller, deviceHash, getDetail, getMarketSettings, getNearby, getSellerCard, makeOffer, reportListing, reportSeller,
  getContact, getUnlockInfo, requestContact, trackView, translatePost,
} from '../../lib/marketApi';
import { toast } from '../../components/ui';
import {
  Avatar, CategoryArt, CompactCard, HeartButton, Notice, OfferDialog, PriceText, ReasonDialog, SafetyDialog, SectionHead, Sheet,
  Skeleton, Steps, TopBar, TrustChip, badgeLines, markSafetySeen, safetySeen, useFavorites,
} from './parts';
import { currentFix, lastFix, type Fix } from './location';

const MarketMap = lazy(() => import('./MarketMap'));

export default function MarketDetailPage() {
  const { listingId = '' } = useParams();
  const navigate = useNavigate();
  const { userId, selectedCity: city, deviceId } = useSession();
  const favs = useFavorites();
  const [detail, setDetail] = useState<MarketDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [card, setCard] = useState<MarketSellerCard | null>(null);
  const [unlockFee, setUnlockFee] = useState(0);
  const [related, setRelated] = useState<MarketListing[]>([]);
  const [fix, setFix] = useState<Fix | null>(lastFix.value);
  const [busy, setBusy] = useState(false);
  const [translated, setTranslated] = useState<[string, string | null] | null>(null);
  const [showTranslated, setShowTranslated] = useState(false);
  const [dialog, setDialog] = useState<null | 'contact' | 'safety' | 'offer' | 'report' | 'sellerReport' | 'block' | 'video'>(null);
  const [viewerAt, setViewerAt] = useState<number | null>(null);
  const [safetyRead, setSafetyRead] = useState(safetySeen());

  useEffect(() => {
    if (!isListingId(listingId)) return;
    void deviceHash(deviceId).then((h) => trackView(listingId, h));
    if (!lastFix.value) void currentFix(8000).then((f) => f && setFix(f));
  }, [listingId, deviceId]);

  useEffect(() => {
    if (!isListingId(listingId)) { setError('This post is not there any more.'); return; }
    setError(null);
    getDetail(listingId).then(setDetail).catch((e: Error) => setError(e.message));
  }, [listingId, reload]);

  const d = detail;
  const mine = !!d && d.sellerId === userId;

  useEffect(() => {
    if (!d) return;
    void getSellerCard(d.sellerId).then(setCard);
    if (city?.id) {
      getMarketSettings(city.id).then((s) => setUnlockFee(s.unlockFee)).catch(() => undefined);
      getNearby({ cityId: city.id, lat: null, lng: null, radiusKm: 25, categoryId: null, query: '', sort: 'newest', limit: 30 })
        .then((r) => setRelated(r.items.filter((l) => l.id !== d.listing.id && l.categoryName === d.listing.categoryName).slice(0, 8)))
        .catch(() => undefined);
    }
  }, [d, city?.id]);

  const temp = useMemo(() => (d ? trustTemperature({ badges: d.badges, hasVideo: d.videoUrl != null, needsConfirmation: d.listing.needsConfirmation }) : null), [d]);

  const share = async () => {
    if (!d) return;
    const text = shareText(d.listing.title, d.listing.price, d.listing.period, d.listing.id);
    try {
      if (navigator.share) await navigator.share({ title: d.listing.title, text, url: listingShareUrl(d.listing.id) });
      else { await navigator.clipboard.writeText(text); toast('Link copied. Paste it in WhatsApp.'); }
    } catch { /* closed */ }
  };

  const translate = async () => {
    if (!d) return;
    if (translated) return setShowTranslated(!showTranslated);
    setBusy(true);
    try {
      const kn = isKannada(d.listing.title + (d.description ?? ''));
      setTranslated(await translatePost(d.listing.title, d.description, kn ? 'en' : 'kn'));
      setShowTranslated(true);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const act = async (fn: () => Promise<unknown>, ok: string, after?: () => void) => {
    setBusy(true);
    try {
      await fn();
      setInfo(ok);
      setError(null);
      after?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setDialog(null);
    }
  };

  if (!d) {
    return (
      <div className="mk">
        <TopBar title="Post" />
        <div className="mk-wrap mk-stack">
          {error ? <Notice text={error} action="Try again" onAction={() => setReload((r) => r + 1)} /> : (
            <><Skeleton height={240} /><Skeleton height={24} /><Skeleton height={28} /><Skeleton height={80} /></>
          )}
        </div>
      </div>
    );
  }

  const l = d.listing;
  const property = l.kind === 'property';

  /** Property: ask for the number. A fee is paid on the card in My offers; a free number opens WhatsApp. */
  const getNumber = async () => {
    // opened at the tap, so the browser does not block it as a pop-up
    const win = window.open('about:blank', '_blank');
    setDialog(null);
    setBusy(true);
    try {
      const id = await requestContact(l.id);
      const u = await getUnlockInfo(id);
      if (u.required && !u.paid) { win?.close(); navigate('/market/offers'); return; }
      const number = (await getContact(id))?.replace(/\D/g, '') ?? '';
      if (!number) { win?.close(); setError('The number is not available.'); return; }
      setInfo(`Owner's number: ${number}. It stays in My offers.`);
      setError(null);
      const url = whatsAppUrl(number, `Hi, I saw your listing "${l.title}" on Sndmart.`);
      if (win) win.location.href = url;
      else window.open(url, '_blank', 'noopener');
    } catch (e) {
      win?.close();
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const kn = isKannada(l.title + (d.description ?? ''));
  const hasPlace = d.lat != null && d.lng != null && d.lat !== 0;
  const facts: [string, string][] = [
    ...(l.condition ? [['Condition', l.condition.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())] as [string, string]] : []),
    ...d.attributes.map(([k, v]) => [d.attrLabels[k] ?? attrLabel(k), attrValue(k, v)] as [string, string]),
  ];
  const badges = badgeLines(d.badges);
  const showBar = !mine && l.status === 'live';
  const needLogin = (go: () => void) => (userId ? go() : navigate('/auth', { state: { from: `/market/${l.id}` } }));

  return (
    <div className="mk" style={{ paddingBottom: showBar ? 120 : 40 }} data-testid="market-detail">
      <div className="mk-gallery">
        {d.photos.length === 0 ? <CategoryArt name={l.categoryName} kind={l.kind} label="No photos yet" /> : (
          <div className="mk-gallery-track">
            {d.photos.map((p, i) => <img key={p} src={p} alt={`Photo ${i + 1} of ${l.title}`} onClick={() => setViewerAt(i)} />)}
          </div>
        )}
        <div className="bar">
          <button className="mk-ibtn glass" aria-label="Back" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/market'))}><ArrowLeft size={22} /></button>
          <span className="sp" />
          <button className="mk-ibtn glass" aria-label="Share" onClick={share}><Share2 size={20} /></button>
          {!mine && <span className="mk-ibtn glass"><HeartButton on={favs.has(l.id)} onClick={() => needLogin(() => favs.toggle(l.id))} /></span>}
        </div>
        {d.photos.length > 1 && <span className="count mk-tag mk-tone-dark">{d.photos.length} photos</span>}
      </div>

      <div className="mk-wrap mk-stack lg" style={{ paddingTop: 18 }}>
        <div className="mk-stack" style={{ gap: 6 }}>
          <div className="mk-cap">{[l.categoryName || null, l.locality].filter(Boolean).join('  ·  ')}</div>
          <h1 className="mk-h1">{showTranslated ? translated?.[0] ?? l.title : l.title}</h1>
          <PriceText price={l.price} period={l.period} large />
          {d.deposit != null && d.deposit > 0 && <div className="mk-sm">Deposit {marketRupees(d.deposit)}</div>}
          {!mine && fix && hasPlace && (
            <div className="mk-row" style={{ gap: 6 }}><Navigation size={16} color="var(--mk-brand)" /><b style={{ fontSize: 14 }}>{distanceText(distanceKm(fix.lat, fix.lng, d.lat!, d.lng!))} from you</b></div>
          )}
          {!l.needsConfirmation && shortDate(d.lastConfirmedAt) && (
            <div className="mk-row mk-cap" style={{ gap: 6, color: 'var(--mk-success)' }}><CalendarCheck size={16} />Seller confirmed it is available on {shortDate(d.lastConfirmedAt)}</div>
          )}
          <div><button className="mk-btn text" style={{ marginLeft: -10 }} disabled={busy} onClick={translate}>
            <Languages size={18} />{busy && !translated ? 'Translating...' : showTranslated ? 'Show original' : kn ? 'Translate to English' : 'ಕನ್ನಡದಲ್ಲಿ ನೋಡಿ (Kannada)'}
          </button></div>
        </div>
        {l.needsConfirmation && <Notice tone="warn" text="The seller has not confirmed lately that this is still available. Ask before you go." />}

        {facts.length > 0 && (
          <div className="mk-facts">{facts.map(([k, v]) => <div key={k}><span className="mk-cap">{k}</span><b>{v}</b></div>)}</div>
        )}

        {d.description?.trim() && (
          <div className="mk-stack" style={{ gap: 8 }}>
            <h2 className="mk-h2">About this post</h2>
            <p className="mk-body" style={{ margin: 0, whiteSpace: 'pre-line' }}>{showTranslated ? translated?.[1] ?? d.description : d.description}</p>
          </div>
        )}

        {d.videoUrl && (dialog === 'video' ? <video className="mk-video" src={d.videoUrl} controls autoPlay playsInline /> : (
          <button className="mk-card click" onClick={() => setDialog('video')}>
            <div className="mk-row" style={{ gap: 12 }}>
              <span className="mk-avatar" style={{ width: 48, height: 48, background: 'var(--mk-ink)', color: '#fff' }}><Play size={26} fill="#fff" /></span>
              <div><div className="mk-title">Watch the seller's video</div><div className="mk-cap" style={{ color: 'var(--mk-ink2)' }}>See the real place before you go</div></div>
            </div>
          </button>
        ))}

        <div className="mk-card">
          <div className="mk-row" style={{ gap: 12 }}>
            <Avatar name={card?.name ?? l.sellerName} />
            <div className="mk-grow">
              <div className="mk-title mk-clamp1">{card?.name ?? l.sellerName ?? 'Seller'}</div>
              <div className="mk-cap" style={{ color: l.sellerVerified ? 'var(--mk-success)' : undefined }}>
                {[card ? sellerTypeLabel(card.sellerType) : null, l.sellerVerified ? 'Verified by Sndmart' : 'Not verified yet'].filter(Boolean).join('  ·  ')}
              </div>
              <div className="mk-cap" style={{ color: d.sellerRatingCount > 0 ? 'var(--mk-star)' : undefined }}>
                {ratingText(d.sellerRating, d.sellerRatingCount) ? `${ratingText(d.sellerRating, d.sellerRatingCount)} from buyers` : 'No ratings yet'}
              </div>
            </div>
            {temp && <TrustChip temp={temp} />}
          </div>
          {card && (
            <>
              <div className="mk-divider" />
              <div className="mk-row">
                {([[memberSince(card.memberSince)?.replace('Member since ', '') ?? 'New', 'Member since'], [String(card.livePosts), card.livePosts === 1 ? 'Live post' : 'Live posts'], [String(card.soldPosts), 'Sold / rented']] as [string, string][]).map(([v, k]) => (
                  <div key={k} className="mk-grow"><div className="mk-title">{v}</div><div className="mk-cap">{k}</div></div>
                ))}
              </div>
            </>
          )}
          {badges.length > 0 && (
            <>
              <div className="mk-divider" />
              <div className="mk-stack" style={{ gap: 8 }}>{badges.map((b) => <div key={b} className="mk-row mk-sm" style={{ color: 'var(--mk-ink)' }}><CheckCircle2 size={18} color="var(--mk-success)" />{b}</div>)}</div>
            </>
          )}
        </div>

        {!mine && (
          <Steps title="How contact works" warning="Never pay any advance before you see the place and meet the seller. Sndmart never asks for OTP or UPI PIN." steps={property ? [
            ['Get the number', 'Tap Get WhatsApp number. The owner gets your name and number too.'],
            ...(unlockFee > 0 ? [[`Pay ${marketRupees(unlockFee)} once`, 'Only the fee is paid here. The price is between you and the owner.'] as [string, string]] : []),
            ['Talk on WhatsApp', 'Fix a time to see the property.'],
          ] : [
            ['Make an offer', 'Send your price. You can add a short message.'],
            ['Seller accepts', 'Or sends a counter offer. You see it in My offers.'],
            ['WhatsApp opens', `${unlockFee > 0 ? `After a one-time fee of ${marketRupees(unlockFee)}. ` : ''}The seller's WhatsApp number is hidden until then.`],
          ]} />
        )}

        {hasPlace && (
          <div className="mk-card">
            <h3 className="mk-title">{d.approximate && !mine ? 'Approximate location' : 'Location'}</h3>
            <div className="mk-sm">{l.locality ?? 'Near the circle on the map'}</div>
            {d.approximate && !mine && (
              <div className="mk-cap" style={{ marginTop: 2 }}>
                The map shows the area, within about 500 m. {property ? "You get the exact place after you get the owner's number." : 'You get the exact place after the seller accepts your offer.'}
              </div>
            )}
            <div style={{ marginTop: 12 }}>
              <Suspense fallback={<div className="mk-skel" style={{ height: 180 }} />}>
                <MarketMap center={[d.lat!, d.lng!]} pins={[{ id: l.id, lat: d.lat!, lng: d.lng!, title: l.title, snippet: marketRupees(l.price, l.period), featured: l.featured }]} height={180} area={d.approximate} />
              </Suspense>
            </div>
            <a className="mk-btn secondary block" style={{ marginTop: 12 }} target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${d.lat},${d.lng}`}>
              <Navigation size={18} />Open in Maps
            </a>
          </div>
        )}

        {d.history.length > 0 && (
          <div className="mk-card">
            <h3 className="mk-title" style={{ marginBottom: 12 }}>Listing history</h3>
            {d.history.map((h, i) => {
              const { date, body } = historyLine(h);
              return (
                <div key={h + i} className="mk-timeline">
                  <div className="rail"><span className={`dot${i === 0 ? ' first' : ''}`} />{i < d.history.length - 1 && <span className="line" />}</div>
                  <div style={{ paddingBottom: i < d.history.length - 1 ? 14 : 0 }}>
                    {date && <div className="mk-cap">{date}</div>}
                    <div className="mk-sm" style={{ color: i === 0 ? 'var(--mk-ink)' : undefined }}>{body}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {info && <Notice tone="success" text={info} />}
        {error && <Notice text={error} />}
        {mine && <Notice tone="info" text="This is your post. Buyers who contact you show in My offers." action="My offers" onAction={() => navigate('/market/offers')} />}

        {related.length > 0 && (
          <div className="mk-stack">
            <SectionHead title="More like this" />
            <div className="mk-hscroll">{related.map((r) => <CompactCard key={r.id} l={r} onOpen={() => navigate(`/market/${r.id}`)} />)}</div>
          </div>
        )}

        {!mine && userId && (
          <div className="mk-stack" style={{ gap: 8 }}>
            <div className="mk-cap">Something not right?</div>
            <div className="mk-card flush">
              <button className="mk-action-row" style={{ color: 'var(--mk-danger)' }} onClick={() => setDialog('report')}><Flag size={20} /><span className="mk-grow">Report listing</span><ChevronRight size={20} color="var(--mk-ink3)" /></button>
              <button className="mk-action-row" style={{ color: 'var(--mk-danger)' }} onClick={() => setDialog('sellerReport')}><UserX size={20} /><span className="mk-grow">Report seller</span><ChevronRight size={20} color="var(--mk-ink3)" /></button>
              <button className="mk-action-row" style={{ color: 'var(--mk-ink2)' }} onClick={() => setDialog('block')}><Ban size={20} /><span className="mk-grow">Block seller</span><ChevronRight size={20} color="var(--mk-ink3)" /></button>
            </div>
          </div>
        )}
      </div>

      {showBar && (
        <div className="mk-bar">
          <div className="mk-bar-in" style={{ flexDirection: 'row', alignItems: 'center' }}>
            <div className="mk-grow"><div className="mk-cap">Asking price</div><PriceText price={l.price} period={l.period} /></div>
            {property
              ? <button className="mk-btn primary" disabled={busy} onClick={() => needLogin(() => setDialog('contact'))}><MessageCircle size={18} />{busy ? 'Please wait...' : 'Get WhatsApp number'}</button>
              : <button className="mk-btn primary" onClick={() => needLogin(() => setDialog(safetyRead ? 'offer' : 'safety'))}><TagIcon size={18} />Make an offer</button>}
          </div>
        </div>
      )}

      {viewerAt != null && d.photos.length > 0 && (
        <div className="mk-viewer" role="dialog" aria-label="Photos">
          <button className="mk-ibtn glass close" aria-label="Close photos" onClick={() => setViewerAt(null)}><X size={22} /></button>
          <div className="track" ref={(el) => { if (el) el.scrollLeft = el.clientWidth * viewerAt; }}>
            {d.photos.map((p, i) => <img key={p} src={p} alt={`Photo ${i + 1}`} />)}
          </div>
        </div>
      )}

      <SafetyDialog open={dialog === 'contact'} fee={null} confirmLabel="I agree, get the number"
        intro={`The owner gets your name and phone number too.${unlockFee > 0 ? ` The number fee is ${marketRupees(unlockFee)}, paid once in My offers.` : ''} Please read this first.`}
        onAgree={() => { markSafetySeen(); setSafetyRead(true); void getNumber(); }} onClose={() => setDialog(null)} />
      <SafetyDialog open={dialog === 'safety'} fee={null} confirmLabel="I agree, make an offer"
        intro="Your offer goes to the seller. If they accept, you can open their WhatsApp. Please read this first."
        onAgree={() => { markSafetySeen(); setSafetyRead(true); setDialog('offer'); }} onClose={() => setDialog(null)} />
      <OfferDialog open={dialog === 'offer'} price={l.price} period={l.period} busy={busy} showReminder={safetyRead}
        onReadRules={() => setDialog('safety')} onClose={() => setDialog(null)}
        onSend={(amount, msg) => act(() => makeOffer(l.id, amount, msg), 'Offer sent. You will see the answer in My offers.')} />
      <ReasonDialog open={dialog === 'report'} title="Report this listing" reasons={REPORT_REASONS} busy={busy} onClose={() => setDialog(null)}
        onSend={(reason, note) => act(() => reportListing(l.id, reason, note), 'Thank you. We will check this listing.')} />
      <ReasonDialog open={dialog === 'sellerReport'} title="Report this seller" reasons={SELLER_REPORT_REASONS} busy={busy} onClose={() => setDialog(null)}
        onSend={(reason, note) => act(() => reportSeller(d.sellerId, reason, note), 'Thank you. We will look at this seller.')} />
      <Sheet open={dialog === 'block'} onClose={() => setDialog(null)} title="Block this seller?"
        footer={<><button className="mk-btn secondary" onClick={() => setDialog(null)}>Cancel</button>
          <button className="mk-btn primary" disabled={busy} onClick={() => act(() => blockSeller(d.sellerId), 'Seller blocked.', () => navigate('/market'))}>Block</button></>}>
        <p className="mk-body" style={{ margin: 0, color: 'var(--mk-ink2)' }}>You will not see this seller's posts any more, and they cannot contact you. You can undo this later in Saved.</p>
      </Sheet>
    </div>
  );
}
