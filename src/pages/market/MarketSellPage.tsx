// Sell on Sndmart: become a seller (once), wait for the check, then my listings with sold / still available / renew.
// Same as the app's MarketSellScreen.
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Ban, Check, Hourglass, IdCard, Lock, Package, Plus, RefreshCw, RotateCw, CalendarCheck, CheckCircle2, Users, Video, BadgeCheck } from 'lucide-react';
import { useSession } from '../../store/session';
import {
  endsSoonText, joinAnd, listingStatusNote, listingStatusTag, reviewTimeText, phoneDigits, videoSizeOk,
  type MarketListing, type MarketSeller, type MarketSettings,
} from '../../lib/market';
import {
  confirmAvailable, getApplicantCounts, getMarketSettings, getMyListings, getMySeller, markSold, renewListing, shrinkIdPhoto, submitSeller, uploadMarketFile,
  PRIVATE_BUCKET,
} from '../../lib/marketApi';
import { ApplicantsSheet, EmptyState, Field, ListingImage, MarketNav, Notice, PriceText, SectionHead, Tag, TopBar } from './parts';

export default function MarketSellPage() {
  const navigate = useNavigate();
  // opened from a section's own Sell button (/market/sell?section=item&auto=1): only that section's categories,
  // and a seller who can post goes straight to the form
  const [params] = useSearchParams();
  const section = params.get('section') || null;
  const auto = params.get('auto') === '1';
  const postUrl = section ? `/market/post?section=${encodeURIComponent(section)}` : '/market/post';
  const autoDone = useRef(false);
  const { userId, selectedCity: city, userPhone } = useSession();
  const [settings, setSettings] = useState<MarketSettings | null>(null);
  const [seller, setSeller] = useState<MarketSeller | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [mine, setMine] = useState<MarketListing[]>([]);
  const [applicants, setApplicants] = useState<Record<string, [number, number]>>({});
  const [applicantsFor, setApplicantsFor] = useState<MarketListing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      if (city?.id && !settings) setSettings(await getMarketSettings(city.id).catch(() => null));
      try {
        const s = await getMySeller(userId);
        if (cancelled) return;
        setSeller(s);
        setError(null);
        if (s) {
          const list = await getMyListings(userId).catch(() => [] as MarketListing[]);
          if (cancelled) return;
          setMine(list);
          if (list.some((l) => l.kind === 'job')) setApplicants(await getApplicantCounts());
        }
      } catch (e) {
        setError((e as Error).message);
      }
      if (!cancelled) setLoaded(true);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, reload]);

  useEffect(() => {
    if (!auto || autoDone.current || !loaded || !seller) return;
    if (['pending', 'rejected', 'blocked'].includes(seller.status)) return;
    autoDone.current = true;
    navigate(postUrl, { replace: true });
  }, [auto, loaded, seller, navigate, postUrl]);

  const act = (fn: () => Promise<unknown>) => fn().then(() => setReload((r) => r + 1)).catch((e: Error) => setError(e.message));
  const s = seller;

  return (
    <div className="mk" data-testid="market-sell">
      <TopBar title="Sell on Sndmart" onBack={() => navigate('/market')} />
      <div className="mk-wrap">
        {!loaded ? <div className="mk-skel" style={{ height: 220 }} /> : !s || s.status === 'rejected' ? (
          <BecomeSeller userId={userId ?? ''} cityId={city?.id ?? ''} knownPhone={userPhone} rejection={s?.rejectionReason ?? null}
            reviewHours={settings?.reviewHours ?? null} onDone={() => setReload((r) => r + 1)} />
        ) : s.status === 'pending' ? (
          <SellerPending reviewHours={settings?.reviewHours ?? null} onCheck={() => setReload((r) => r + 1)} />
        ) : s.status === 'blocked' ? (
          <EmptyState icon={<Ban size={28} />} title="Your seller account is blocked" body="Please contact Sndmart support if you think this is a mistake." />
        ) : (
          <div className="mk-stack">
            <button className="mk-btn primary block" onClick={() => navigate(postUrl)}><Plus size={20} />{section === 'item' ? 'Sell an item' : section === 'property' ? 'Post a property' : section === 'job' ? 'Post a job' : 'Post a new listing'}</button>
            {error && <Notice text={error} />}
            <SectionHead title="My listings" sub={mine.length ? `${mine.length} ${mine.length === 1 ? 'post' : 'posts'}` : null} />
            {mine.length === 0 && <EmptyState icon={<Package size={28} />} title="Nothing posted yet" body="Your posts show here. You can mark them sold or say they are still available." />}
            {mine.map((l) => {
              const [tag, tone] = listingStatusTag(l.status);
              const note = listingStatusNote(l);
              const ends = endsSoonText(l.expiresAt, l.status);
              const canConfirm = (l.status === 'live' && l.needsConfirmation) || (l.status === 'hidden' && l.reviewReason === 'no_confirmation');
              const canSell = ['live', 'pending_review', 'hidden'].includes(l.status);
              const canRenew = l.status === 'expired' || (l.status === 'live' && ends != null);
              const [total, fresh] = applicants[l.id] ?? [0, 0];
              return (
                <div key={l.id} className="mk-card tight" data-testid="mk-my-listing">
                  <div className="mk-rowpost" style={{ cursor: 'pointer', alignItems: 'flex-start' }} onClick={() => navigate(`/market/${l.id}`)}>
                    <div className="thumb"><ListingImage url={l.coverUrl} name={l.categoryName} kind={l.kind} /></div>
                    <div className="mk-grow mk-stack" style={{ gap: 4 }}>
                      <span className="mk-clamp2" style={{ fontWeight: 600, fontSize: 14 }}>{l.title}</span>
                      <PriceText price={l.price} period={l.period} />
                      <span><Tag text={tag} tone={tone} /></span>
                    </div>
                  </div>
                  {note && <div className="mk-cap" style={{ marginTop: 8, color: 'var(--mk-ink2)' }}>{note}</div>}
                  {ends && <div className="mk-cap" style={{ marginTop: 6, color: 'var(--mk-warn)' }}>{ends}</div>}
                  {l.kind === 'job' && ['live', 'expired', 'sold'].includes(l.status) && (
                    <button className="mk-btn secondary compact block" style={{ marginTop: 12, color: fresh > 0 ? 'var(--mk-brand)' : undefined }} onClick={() => setApplicantsFor(l)}>
                      <Users size={16} />{total === 0 ? 'No one applied yet' : fresh > 0 ? `${total} applied · ${fresh} new` : `${total} applied`}
                    </button>
                  )}
                  {canRenew && <button className="mk-btn secondary compact block" style={{ marginTop: 8 }} onClick={() => act(() => renewListing(l.id))}><RotateCw size={16} />Renew for free</button>}
                  {(canConfirm || canSell) && (
                    <div className="mk-row" style={{ marginTop: 12 }}>
                      {canConfirm && <button className="mk-btn secondary compact mk-grow" onClick={() => act(() => confirmAvailable(l.id))}><CalendarCheck size={16} />Still available</button>}
                      {canSell && <button className="mk-btn secondary compact mk-grow" onClick={() => act(() => markSold(l.id))}><CheckCircle2 size={16} />Mark sold</button>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      <MarketNav selected="sell" />
      {applicantsFor && <ApplicantsSheet open listingId={applicantsFor.id} jobTitle={applicantsFor.title} onClose={() => { setApplicantsFor(null); setReload((r) => r + 1); }} />}
    </div>
  );
}

function SellerPending({ reviewHours, onCheck }: { reviewHours: number | null; onCheck: () => void }) {
  return (
    <div className="mk-stack" style={{ alignItems: 'center', textAlign: 'center', paddingTop: 24 }}>
      <span className="mk-avatar mk-tone-info" style={{ width: 72, height: 72 }}><Hourglass size={32} /></span>
      <h1 className="mk-h1">We are checking you</h1>
      <p className="mk-body" style={{ color: 'var(--mk-ink2)', margin: 0 }}>
        Your details were sent. The Sndmart team checks them, {reviewHours ? `usually within ${reviewTimeText(reviewHours)}. ` : 'usually the same day. '}We will send you a notification when you can post.
      </p>
      <div className="mk-card" style={{ width: '100%', textAlign: 'left' }}>
        {(['Details sent', 'Sndmart team checks it', 'You can start posting'] as const).map((t, i) => (
          <div key={t} className="mk-row" style={{ gap: 12, padding: '6px 0' }}>
            <span className="mk-step-dot" style={i === 0 ? { background: 'var(--mk-brand)', color: '#fff' } : i === 1 ? { background: 'var(--mk-info-soft)', color: 'var(--mk-info)' } : { background: 'var(--mk-sunken)', color: 'var(--mk-ink3)' }}>
              {i === 0 ? <Check size={16} /> : i + 1}
            </span>
            <b style={{ fontSize: 14, color: i < 2 ? 'var(--mk-ink)' : 'var(--mk-ink3)' }}>{t}</b>
          </div>
        ))}
      </div>
      <button className="mk-btn secondary" onClick={onCheck}><RefreshCw size={18} />Check again</button>
    </div>
  );
}

function BecomeSeller({ userId, cityId, knownPhone, rejection, reviewHours, onDone }: {
  userId: string; cityId: string; knownPhone: string | null; rejection: string | null; reviewHours: number | null; onDone: () => void;
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState('individual');
  const [phone, setPhone] = useState(phoneDigits(knownPhone ?? '').slice(-10));
  const [video, setVideo] = useState<File | null>(null);
  const [idPhoto, setIdPhoto] = useState<Blob | null>(null);
  const [idUrl, setIdUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const idInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (idUrl) URL.revokeObjectURL(idUrl); }, [idUrl]);

  const missing = [name.trim().length < 2 ? 'your name' : null, phone.length !== 10 ? 'a 10-digit phone number' : null].filter((x): x is string => !!x);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const vPath = video ? await uploadMarketFile(userId, PRIVATE_BUCKET, video, video.name.split('.').pop()?.toLowerCase() || 'mp4') : null;
      const iPath = idPhoto ? await uploadMarketFile(userId, PRIVATE_BUCKET, idPhoto, 'jpg') : null;
      await submitSeller(cityId, name.trim(), type, vPath, iPath, phone);
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mk-stack" data-testid="market-become-seller">
      <div className="mk-stack" style={{ gap: 6 }}>
        <span className="mk-avatar" style={{ width: 52, height: 52 }}><BadgeCheck size={26} /></span>
        <h1 className="mk-h1">Become a trusted seller</h1>
        <p className="mk-body" style={{ color: 'var(--mk-ink2)', margin: 0 }}>Tell us your name and phone. That is all you need to start. A short selfie video is optional, and it gets you the Verified tag faster.</p>
        {reviewHours && <div className="mk-cap">Sndmart usually checks new sellers within {reviewTimeText(reviewHours)}.</div>}
      </div>
      {rejection && <Notice text={`Last time it was not approved: ${rejection}. You can try again.`} />}
      <div className="mk-card mk-stack">
        <h3 className="mk-title">About you</h3>
        <Field label="Your name" value={name} onChange={(v) => setName(v.slice(0, 80))} placeholder="Name buyers will see" />
        <Field label="Phone number" value={phone} onChange={(v) => setPhone(v.replace(/\D/g, '').slice(0, 10))} prefix="+91" phone helper="Hidden from buyers until you accept their offer." />
        <div className="mk-stack" style={{ gap: 8 }}>
          <b style={{ fontSize: 14 }}>I am a</b>
          <div className="mk-chips">
            {([['individual', 'Person'], ['owner', 'Owner'], ['broker', 'Broker'], ['employer', 'Employer']] as [string, string][]).map(([k, v]) => (
              <button key={k} className={`mk-pill${type === k ? ' on' : ''}`} onClick={() => setType(k)}>{v}</button>
            ))}
          </div>
        </div>
      </div>
      <input ref={videoInput} type="file" accept="video/*" capture="user" hidden onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        if (!videoSizeOk(f.size)) return setError('This video is too big. Record a shorter one (at most 5 MB).');
        setVideo(f);
        setError(null);
      }} />
      <input ref={idInput} type="file" accept="image/*" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        const b = await shrinkIdPhoto(f);
        if (!b) return setError('Could not read this photo');
        setIdPhoto(b);
        setIdUrl(URL.createObjectURL(b));
      }} />
      <button className={`mk-tile${video ? ' done' : ''}`} onClick={() => videoInput.current?.click()}>
        <span className="ic">{video ? <Check size={26} /> : <Video size={26} />}</span>
        <span className="mk-grow"><b style={{ fontSize: 14 }}>Selfie video (optional)</b><div className="mk-cap" style={{ color: video ? 'var(--mk-brand)' : 'var(--mk-ink2)' }}>{video ? 'Recorded' : '15 seconds. Say your name and what you will sell.'}</div></span>
        <span className="act">{video ? 'Record again' : 'Record'}</span>
      </button>
      <button className={`mk-tile${idPhoto ? ' done' : ''}`} onClick={() => idInput.current?.click()}>
        <span className="ic">{idUrl ? <img src={idUrl} alt="ID photo" /> : <IdCard size={26} />}</span>
        <span className="mk-grow"><b style={{ fontSize: 14 }}>ID photo (optional)</b><div className="mk-cap" style={{ color: idPhoto ? 'var(--mk-brand)' : 'var(--mk-ink2)' }}>{idPhoto ? 'Added' : 'Aadhaar, Voter ID... helps us check you faster'}</div></span>
        <span className="act">{idPhoto ? 'Change' : 'Add'}</span>
      </button>
      <div className="mk-row mk-cap"><Lock size={16} />Your video and ID are private. Only the Sndmart team sees them.</div>
      {error && <Notice text={error} />}
      {missing.length > 0 && <div className="mk-cap">Add {joinAnd(missing)} to continue.</div>}
      <button className="mk-btn primary block" disabled={missing.length > 0 || !cityId || busy} onClick={send}>{busy ? 'Sending...' : 'Send for checking'}</button>
    </div>
  );
}
