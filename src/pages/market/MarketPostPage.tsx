// Post a listing in 3 short steps: type, price and details + location pin, photos and post. Same as the app.
// Same flow and checks as the app's MarketPostScreen.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Camera, Check, CheckCircle2, ChevronRight, Hourglass, ImagePlus, LocateFixed, Map as MapIcon, MapPin, Upload, Video, X } from 'lucide-react';
import { useSession } from '../../store/session';
import {
  distanceKm, isSaleCategory, joinAnd, marketRupees, videoSizeOk, yearProblem,
  type MarketCategory, type MarketField,
} from '../../lib/market';
import {
  addMedia, compressMarketPhoto, createDraft, deviceHash, getCategories, getDetail, getFields, getMarketSettings, perceptualHash, publishListing, scamCheck,
  sha256Hex, uploadMarketFile, MEDIA_BUCKET, PRIVATE_BUCKET,
} from '../../lib/marketApi';
import { autoTitle, postTitle } from '../../lib/marketSections';
import { CategoryIcon, Field, Notice, PriceText, TopBar } from './parts';
import { currentFix, type Fix } from './location';

const PinPickerMap = lazy(() => import('../../components/MapView').then((m) => ({ default: m.PinPickerMap })));
const STEP_NAMES = ['Type', 'Price and details', 'Photos and post'];

interface Photo { blob: Blob; url: string }

export default function MarketPostPage() {
  const navigate = useNavigate();
  // property / item / job when opened from that section's Sell button: only its categories are offered
  const section = useSearchParams()[0].get('section') || null;
  const { userId, selectedCity: city, deviceId } = useSession();
  const [cats, setCats] = useState<MarketCategory[]>([]);
  const [parentId, setParentId] = useState<string | null>(null);
  const [catId, setCatId] = useState<string | null>(null);
  const [fields, setFields] = useState<MarketField[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [price, setPrice] = useState('');
  const [period, setPeriod] = useState('once');
  const [deposit, setDeposit] = useState('');
  const [locality, setLocality] = useState('');
  const [condition, setCondition] = useState<string | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [selfie, setSelfie] = useState<Photo | null>(null);
  const [video, setVideo] = useState<File | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressText, setProgressText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [deviceFix, setDeviceFix] = useState<Fix | null>(null);
  const [locating, setLocating] = useState(true);
  const [pin, setPin] = useState<[number, number] | null>(null);
  const [showPinMap, setShowPinMap] = useState(false);
  const [radiusKm, setRadiusKm] = useState(5);
  const [needSelfie, setNeedSelfie] = useState(false);
  const [needVideo, setNeedVideo] = useState(false);
  // City Admin > Marketplace > "Video on posts" switch; off = no video step at all (Property and Second-hand)
  const [showVideo, setShowVideo] = useState(false);
  // questions that are not required wait behind one tap
  const [showMore, setShowMore] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const selfieInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);

  const locate = () => {
    setLocating(true);
    void currentFix().then((f) => { setDeviceFix(f); setLocating(false); });
  };
  useEffect(() => {
    getCategories().then(setCats).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(() => {
    if (city?.id) getMarketSettings(city.id).then((s) => { setRadiusKm(s.postRadiusKm); setNeedSelfie(s.requirePlaceSelfie); setShowVideo(s.showListingVideo); setNeedVideo(s.showListingVideo && s.requireListingVideo); }).catch(() => undefined);
    locate();
  }, [city?.id]);
  useEffect(() => () => { photos.forEach((p) => URL.revokeObjectURL(p.url)); if (selfie) URL.revokeObjectURL(selfie.url); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const parents = cats.filter((c) => !c.parentId && (!section || c.kind === section));
  // a section with one main group (Property, Jobs) opens straight on its types
  useEffect(() => {
    if (section && parentId == null && parents.length === 1) setParentId(parents[0].id);
  }, [section, parents.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const children = cats.filter((c) => c.parentId === parentId);
  const cat = cats.find((c) => c.id === catId) ?? null;
  const isItem = cat?.kind === 'item';
  const isRent = cat?.kind === 'property';
  const isSale = !!cat && isSaleCategory(cat.name);

  useEffect(() => {
    setValues({});
    setFields([]);
    setShowMore(false);
    setPeriod(cat && !isSale && isRent ? 'month' : 'once');
    if (catId) getFields(catId).then(setFields).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catId]);

  const pinAt: [number, number] | null = pin ?? (deviceFix ? [deviceFix.lat, deviceFix.lng] : null);
  const pinKm = pinAt && deviceFix ? distanceKm(deviceFix.lat, deviceFix.lng, pinAt[0], pinAt[1]) : null;
  const pinTooFar = pinKm != null && pinKm > radiusKm;
  const minPhotos = 2;
  const priceWord = isSale ? 'price' : isRent ? 'rent' : 'price';
  const priceOk = price !== '' && Number.isFinite(Number(price));

  // the title is optional: left empty, it is made from the type and the answers ("2 BHK · Houses & Flats (Rent) · Gandhi Nagar")
  const finalTitle = title.trim().length >= 3 ? title.trim() : autoTitle(cat?.name, values, locality);
  const missingDetails = useMemo(() => [
    ...(title.trim() && title.trim().length < 3 ? ['a longer title'] : []),
    ...(!priceOk ? [`the ${priceWord}`] : []),
    ...fields.filter((f) => f.required && !values[f.key]?.trim()).map((f) => f.label),
    ...fields.filter((f) => yearProblem(f.key, values[f.key]) != null).map((f) => `a correct ${f.label.toLowerCase()}`),
    ...(pinTooFar ? ['a pin closer to you'] : []),
  ], [title, priceOk, priceWord, fields, values, pinTooFar]);
  const missingMedia = [
    ...(photos.length < minPhotos ? [minPhotos - photos.length === 1 ? '1 more photo' : `${minPhotos - photos.length} photos`] : []),
    ...(needSelfie && !selfie ? ['a selfie'] : []),
    ...(needVideo && !video ? ['a short video'] : []),
  ];
  const canPost = !busy && !!catId && missingDetails.length === 0 && missingMedia.length === 0 && !!pinAt;

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setAdding(true);
    const list = Array.from(files).slice(0, 8 - photos.length);
    const out = (await Promise.all(list.map((f) => compressMarketPhoto(f)))).filter((b): b is Blob => !!b);
    if (out.length < list.length) setError('Some photos could not be read.');
    setPhotos((p) => [...p, ...out.map((blob) => ({ blob, url: URL.createObjectURL(blob) }))].slice(0, 8));
    setAdding(false);
  };

  const post = async () => {
    if (!userId || !catId) return;
    setBusy(true);
    setError(null);
    const total = 3 + photos.length + (selfie ? 1 : 0) + (video ? 1 : 0);
    let done = 0;
    const tick = (text: string) => { setProgressText(text); setProgress(Math.min(1, done / total)); done += 1; };
    try {
      tick('Checking your location...');
      const fix = await currentFix();
      if (!fix) throw new Error('Turn on location and allow it for Sndmart in your browser, then try again.');
      const attrs = Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim() !== ''));
      const id = await createDraft({
        categoryId: catId, title: finalTitle, description: desc.trim(), price: Number(price), period: isSale ? 'once' : period,
        deposit: isSale || !deposit ? null : Number(deposit), condition, lat: pinAt?.[0] ?? fix.lat, lng: pinAt?.[1] ?? fix.lng,
        locality: locality.trim() || null, attributes: attrs, deviceLat: fix.lat, deviceLng: fix.lng, deviceHash: await deviceHash(deviceId),
      });
      for (let i = 0; i < photos.length; i++) {
        tick(`Uploading photo ${i + 1} of ${photos.length}...`);
        const b = photos[i].blob;
        const path = await uploadMarketFile(userId, MEDIA_BUCKET, b, 'jpg');
        await addMedia(id, 'photo', MEDIA_BUCKET, path, i, await sha256Hex(await b.arrayBuffer()), b.size, await perceptualHash(b));
      }
      if (selfie) {
        tick('Uploading selfie...');
        const path = await uploadMarketFile(userId, PRIVATE_BUCKET, selfie.blob, 'jpg');
        await addMedia(id, 'selfie', PRIVATE_BUCKET, path, 0, await sha256Hex(await selfie.blob.arrayBuffer()), selfie.blob.size);
      }
      if (video) {
        tick('Uploading video...');
        const path = await uploadMarketFile(userId, MEDIA_BUCKET, video, video.name.split('.').pop()?.toLowerCase() || 'mp4');
        await addMedia(id, 'video', MEDIA_BUCKET, path, 0, null, video.size);
      }
      tick('Posting...');
      const st = await publishListing(id);
      if (st === 'live') {
        // the AI looks at the post once more; a risky one waits for the City Admin. This never blocks the post.
        setProgressText('Safety check...');
        await Promise.race([scamCheck(id), new Promise((r) => setTimeout(r, 8000))]);
        const now = await getDetail(id).then((d) => d.listing.status, () => null);
        setResult(now && now !== 'live' ? now : st);
      } else setResult(st);
      setProgress(1);
    } catch (e) {
      setError((e as Error).message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const back = () => (step > 0 && !result && !busy ? setStep(step - 1) : navigate('/market/sell'));

  if (result) {
    const live = result === 'live';
    return (
      <div className="mk">
        <TopBar title={postTitle(section)} onBack={() => navigate('/market/sell')} />
        <div className="mk-wrap mk-stack" style={{ alignItems: 'center', textAlign: 'center', paddingTop: 48 }} data-testid="market-posted">
          <span className={`mk-avatar mk-tone-${live ? 'success' : 'info'}`} style={{ width: 88, height: 88 }}>{live ? <CheckCircle2 size={44} /> : <Hourglass size={44} />}</span>
          <h1 className="mk-h1">{live ? 'Your listing is live!' : 'Sent for checking'}</h1>
          <p className="mk-body" style={{ color: 'var(--mk-ink2)', margin: 0 }}>
            {live ? 'Buyers near you can see it now. Offers will show in My offers.' : 'The Sndmart team will check it soon. We will show it to buyers once it is approved.'}
          </p>
          <button className="mk-btn primary block" style={{ marginTop: 16 }} onClick={() => navigate('/market/sell')}>Done</button>
        </div>
      </div>
    );
  }

  const missing = step === 1 ? missingDetails : missingMedia;
  return (
    <div className="mk" style={{ paddingBottom: 140 }} data-testid="market-post">
      <TopBar title={postTitle(section)} sub={`Step ${step + 1} of ${STEP_NAMES.length} · ${STEP_NAMES[step]}`} onBack={back} />
      <div className="mk-wrap">
        <div className="mk-stepbar">
          {STEP_NAMES.map((n, i) => (
            <button key={n} className={i < step ? 'back' : ''} disabled={i >= step || busy} aria-label={`Go back to ${n}`} onClick={() => setStep(i)}><span className={i <= step ? 'on' : ''} /></button>
          ))}
        </div>

        {step === 0 && (
          <div className="mk-stack">
            <h1 className="mk-h1">{section === 'item' ? 'What are you selling?' : section === 'property' ? 'What kind of property?' : section === 'job' ? 'What kind of job?' : 'What are you posting?'}</h1>
            <Notice tone="info" icon={<LocateFixed size={18} />} text={
              section === 'item' ? 'Stand near the item when you post. Your phone location must match.'
                : section === 'property' ? 'Stand at the property when you post. Your phone location must match.'
                  : section === 'job' ? 'Post from your shop or work place. Your phone location must match.'
                    : 'Stand near the item or property when you post. Your phone location must match.'} />
            <div className="mk-cats">
              {parents.map((p) => (
                <button key={p.id} className={`mk-cat${parentId === p.id ? ' on' : ''}`} onClick={() => {
                  setParentId(p.id);
                  setCatId(null);
                  if (!cats.some((c) => c.parentId === p.id)) { setCatId(p.id); setStep(1); }
                }}>
                  <span className="mk-cat-icon"><CategoryIcon name={p.name} kind={p.kind} /></span>
                  <span className="mk-title mk-clamp2" style={{ fontSize: 14 }}>{p.name}</span>
                </button>
              ))}
            </div>
            {parentId && children.length > 0 && (
              <>
                <h2 className="mk-h2">Choose the type</h2>
                <div className="mk-card flush">
                  {children.map((c) => (
                    <button key={c.id} className="mk-list-row" onClick={() => { setCatId(c.id); setStep(1); }}>
                      <CategoryIcon name={c.name} kind={c.kind} size={20} />
                      <span className="mk-grow">{c.name}</span>
                      {catId === c.id ? <CheckCircle2 size={20} color="var(--mk-brand)" /> : <ChevronRight size={20} color="var(--mk-ink3)" />}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {step === 1 && (
          <div className="mk-stack">
            {cat && (
              <div className="mk-row" style={{ color: 'var(--mk-brand)' }}>
                <CategoryIcon name={cat.name} kind={cat.kind} size={18} /><b className="mk-grow" style={{ fontSize: 14 }}>{cat.name}</b>
                <button className="mk-btn text" onClick={() => setStep(0)}>Change</button>
              </div>
            )}
            <div className="mk-card mk-stack">
              <h3 className="mk-title">Basics</h3>
              <Field label="Title (optional)" value={title} onChange={(v) => setTitle(v.slice(0, 120))} maxChars={120}
                placeholder={Object.keys(values).length || locality.trim() ? autoTitle(cat?.name, values, locality) : isRent ? 'Example: 2 BHK house near bus stand' : 'Example: Hero Splendor 2019, good condition'} />
              <div className="mk-cap">Leave it empty and we write it from your answers.</div>
              <Field label="Details" value={desc} onChange={(v) => setDesc(v.slice(0, 2000))} multiline maxChars={2000}
                placeholder={isRent || isSale ? 'Water, parking, road, rules, nearby places...' : 'How old is it, any damage, bill or box, why you are selling...'} />
            </div>
            <div className="mk-card mk-stack">
              <h3 className="mk-title">{priceWord.charAt(0).toUpperCase() + priceWord.slice(1)}</h3>
              <Field label={`${isSale ? 'Price' : isRent ? 'Rent' : 'Price'} (₹) *`} value={price} onChange={(v) => setPrice(v.replace(/\D/g, '').slice(0, 9))} prefix="₹" number placeholder="0" />
              {!isSale && isRent && (
                <div className="mk-chips">
                  {([['month', 'Per month'], ['day', 'Per day'], ['once', 'One time']] as [string, string][]).map(([k, v]) => (
                    <button key={k} className={`mk-pill${period === k ? ' on' : ''}`} onClick={() => setPeriod(k)}>{v}</button>
                  ))}
                </div>
              )}
              {isRent && !isSale && <Field label="Deposit (₹) - optional" value={deposit} onChange={(v) => setDeposit(v.replace(/\D/g, '').slice(0, 9))} prefix="₹" number placeholder="0" />}
              {isItem && (
                <div className="mk-stack" style={{ gap: 8 }}>
                  <b style={{ fontSize: 14 }}>Condition</b>
                  <div className="mk-chips">
                    {([['new', 'New'], ['like_new', 'Like new'], ['good', 'Good'], ['fair', 'Fair']] as [string, string][]).map(([k, v]) => (
                      <button key={k} className={`mk-pill${condition === k ? ' on' : ''}`} onClick={() => setCondition(k)}>{v}</button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {fields.length > 0 && (
              <div className="mk-card mk-stack">
                <h3 className="mk-title">{fields.some((f) => f.required) ? 'About it' : 'More details'}</h3>
                {fields.filter((f) => f.required || showMore || !fields.some((x) => x.required)).map((f) => {
                  const label = f.label + (f.required ? ' *' : '');
                  if (f.type === 'select') {
                    return (
                      <div key={f.key} className="mk-stack" style={{ gap: 8 }}>
                        <b style={{ fontSize: 14 }}>{label}</b>
                        <div className="mk-chips">{f.options.map((o) => <button key={o} className={`mk-pill${values[f.key] === o ? ' on' : ''}`} onClick={() => setValues({ ...values, [f.key]: o })}>{o}</button>)}</div>
                      </div>
                    );
                  }
                  if (f.type === 'yesno') {
                    return (
                      <div key={f.key} className="mk-row">
                        <b className="mk-grow" style={{ fontSize: 14 }}>{label}</b>
                        {['Yes', 'No'].map((o) => <button key={o} className={`mk-pill${values[f.key] === o ? ' on' : ''}`} onClick={() => setValues({ ...values, [f.key]: o })}>{o}</button>)}
                      </div>
                    );
                  }
                  const v = values[f.key] ?? '';
                  return (
                    <Field key={f.key} label={label} value={v} number={f.type === 'number'} placeholder={f.placeholder}
                      error={v && (f.key !== 'year' || v.length === 4) ? yearProblem(f.key, v) : null}
                      onChange={(t) => setValues({ ...values, [f.key]: f.type === 'number' ? t.replace(/\D/g, '').slice(0, f.key === 'year' ? 4 : 9) : t.slice(0, 100) })} />
                  );
                })}
                {fields.some((f) => f.required) && fields.some((f) => !f.required) && (
                  <button className="mk-btn text" data-testid="post-more-details" onClick={() => setShowMore(!showMore)}>
                    {showMore ? 'Hide the extra questions' : `Add more details (optional, ${fields.filter((f) => !f.required).length})`}
                  </button>
                )}
              </div>
            )}
            <div className="mk-card mk-stack">
              <h3 className="mk-title">Location</h3>
              <Field label="Area / street" value={locality} onChange={(v) => setLocality(v.slice(0, 80))} placeholder="Example: Gandhi Nagar" />
              <div className="mk-row"><MapPin size={20} color={pinTooFar ? 'var(--mk-danger)' : 'var(--mk-brand)'} /><b style={{ fontSize: 14 }}>Item location pin</b></div>
              <div className="mk-sm" style={{ color: pinTooFar ? 'var(--mk-danger)' : undefined, marginTop: -6 }}>
                {pinAt ? `The pin is ${pinKm != null ? pinKm.toFixed(1) : '?'} km from you. Buyers see this area on the map.` : locating ? 'Waiting for your location...' : 'Your location is off. Allow location for this site and try again.'}
              </div>
              {!pinAt && !locating && <button className="mk-btn secondary compact" onClick={locate}><LocateFixed size={16} />Try again</button>}
              {pinTooFar && <div className="mk-cap" style={{ color: 'var(--mk-danger)' }}>The pin must be within {Math.round(radiusKm)} km of where you are standing. Move it closer.</div>}
              {pinAt && <button className="mk-btn secondary compact block" onClick={() => setShowPinMap(!showPinMap)}><MapIcon size={16} />{showPinMap ? 'Close the map' : 'Move the pin on the map'}</button>}
              {showPinMap && pinAt && (
                <Suspense fallback={<div className="mk-skel" style={{ height: 240 }} />}>
                  <PinPickerMap position={pinAt} onChange={(p) => setPin(p)} height={240} zoom={16} />
                </Suspense>
              )}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="mk-stack">
            <div>
              <h2 className="mk-h2">Photos</h2>
              <div className="mk-cap" style={{ color: 'var(--mk-ink2)' }}>At least 2 · up to 8. Clear photos in daylight help buyers trust your post.</div>
            </div>
            <input ref={photoInput} type="file" accept="image/*" multiple hidden onChange={(e) => { void addPhotos(e.target.files); e.target.value = ''; }} />
            <div className="mk-photos">
              {photos.map((p, i) => (
                <div key={p.url} className="mk-photo">
                  <img src={p.url} alt={`Photo ${i + 1}`} />
                  {i === 0 && <span className="cover mk-tag mk-tone-dark">Cover</span>}
                  <button className="rm" aria-label={`Remove photo ${i + 1}`} onClick={() => { URL.revokeObjectURL(p.url); setPhotos(photos.filter((_, j) => j !== i)); }}><X size={16} /></button>
                </div>
              ))}
              {photos.length < 8 && (
                <button className="mk-photo add" disabled={adding} onClick={() => photoInput.current?.click()}>
                  {adding ? <Upload size={22} /> : <ImagePlus size={26} />}Add photos ({photos.length}/8)
                </button>
              )}
            </div>
            {/* the selfie is asked only where the City Admin requires it, the video only where the City Admin shows it */}
            {(needSelfie || showVideo) && <h2 className="mk-h2" style={{ marginTop: 8 }}>{needSelfie ? 'Proof' : 'Video'}</h2>}
            <input ref={selfieInput} type="file" accept="image/*" capture="user" hidden onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              const b = await compressMarketPhoto(f);
              if (!b) return setError('Could not read the selfie');
              if (selfie) URL.revokeObjectURL(selfie.url);
              setSelfie({ blob: b, url: URL.createObjectURL(b) });
            }} />
            {needSelfie && <button className={`mk-tile${selfie ? ' done' : ''}`} onClick={() => selfieInput.current?.click()}>
              <span className="ic">{selfie ? <img src={selfie.url} alt="Selfie" /> : <Camera size={26} />}</span>
              <span className="mk-grow">
                <b style={{ fontSize: 14 }}>{(isRent ? 'Selfie at the place' : 'Selfie with the item') + (needSelfie ? '' : ' (optional)')}</b>
                <div className="mk-cap" style={{ color: selfie ? 'var(--mk-brand)' : 'var(--mk-ink2)' }}>{selfie ? 'Selfie taken' : 'Only Sndmart sees it. It shows you are really there.'}</div>
              </span>
              <span className="act">{selfie ? 'Retake' : 'Take'}</span>
            </button>}
            <input ref={videoInput} type="file" accept="video/*" capture="environment" hidden onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              if (!videoSizeOk(f.size)) return setError('This video is too big. Record a shorter one (at most 5 MB).');
              setVideo(f);
              setError(null);
            }} />
            {showVideo && <button className={`mk-tile${video ? ' done' : ''}`} onClick={() => videoInput.current?.click()}>
              <span className="ic">{video ? <Check size={26} /> : <Video size={26} />}</span>
              <span className="mk-grow">
                <b style={{ fontSize: 14 }}>{!needVideo ? (isRent ? 'Walk-through video (optional)' : 'Short video (optional)') : isRent ? 'Walk-through video' : 'Explain video'}</b>
                <div className="mk-cap" style={{ color: video ? 'var(--mk-brand)' : 'var(--mk-ink2)' }}>
                  {video ? 'Video added' : isRent ? 'Walk through the place and explain it (20 sec).' : 'Show the item and explain it (20 sec).'}
                </div>
              </span>
              <span className="act">{video ? 'Record again' : 'Record'}</span>
            </button>}
            <div className="mk-cap">{showVideo ? 'Photos are made small automatically (about 50 KB) and videos can be at most 5 MB, so everything uploads fast.' : 'Photos are made small automatically (about 50 KB), so they upload fast.'}</div>
            {/* a short look at the post before it goes out (this used to be a fourth step) */}
            <h2 className="mk-h2" style={{ marginTop: 8 }}>Your post</h2>
            <div className="mk-card tight">
              <div className="mk-rowpost">
                <div className="thumb">{photos[0] ? <img src={photos[0].url} alt="" /> : null}</div>
                <div className="mk-grow mk-stack" style={{ gap: 2 }}>
                  <PriceText price={Number(price) || 0} period={isSale ? 'once' : period} />
                  <span className="mk-title">{finalTitle || 'No title yet'}</span>
                  <span className="mk-sm">{[locality.trim() || null, cat?.name].filter(Boolean).join('  ·  ')}</span>
                </div>
              </div>
            </div>
            <div className="mk-card flush">
              <ReviewRow title="Price and details" ok={missingDetails.length === 0} sub={missingDetails.length === 0 ? `${priceWord.charAt(0).toUpperCase() + priceWord.slice(1)} and details added` : `Add ${joinAnd(missingDetails)}`} onEdit={() => setStep(1)} />
              <ReviewRow title="Location" ok={!pinTooFar && !!pinAt} sub={!pinAt ? 'Waiting for your location' : pinTooFar ? 'Move the pin closer' : 'Pin set on the map'} onEdit={() => setStep(1)} />
            </div>
            <Notice tone="info" text="Sndmart may check your post before buyers see it. You will get a notification." />
            {error && <Notice text={error} />}
          </div>
        )}
      </div>

      {step === 1 && (
        <div className="mk-bar">
          <div className="mk-bar-in">
            {missing.length > 0 && <div className="mk-cap mk-clamp2">Add {joinAnd(missing)}</div>}
            <div className="mk-row" style={{ gap: 10 }}>
              <button className="mk-btn secondary" style={{ flex: 1 }} onClick={() => setStep(step - 1)}>Back</button>
              <button className="mk-btn primary" style={{ flex: 1.6 }} disabled={missing.length > 0} onClick={() => setStep(step + 1)}>Next</button>
            </div>
          </div>
        </div>
      )}
      {step === 2 && (
        <div className="mk-bar">
          <div className="mk-bar-in">
            {!busy && missingMedia.length > 0 && <div className="mk-cap mk-clamp2">Add {joinAnd(missingMedia)}</div>}
            {busy && <><div className="mk-progress"><span style={{ width: `${Math.round(progress * 100)}%` }} /></div><div className="mk-cap">{progressText}</div></>}
            <button className="mk-btn primary block" disabled={!canPost} onClick={post}><Upload size={18} />{busy ? 'Posting...' : 'Post free'}</button>
            {!busy && <div className="mk-cap" style={{ textAlign: 'center' }}>{marketRupees(Number(price) || 0, isSale ? 'once' : period)} · {cat?.name ?? ''}</div>}
          </div>
        </div>
      )}
    </div>
  );
}

function ReviewRow({ title, ok, sub, onEdit }: { title: string; ok: boolean; sub: string; onEdit: () => void }) {
  return (
    <button className="mk-list-row" onClick={onEdit} aria-label={`Edit ${title}`}>
      {ok ? <CheckCircle2 size={22} color="var(--mk-success)" /> : <AlertCircle size={22} color="var(--mk-warn)" />}
      <span className="mk-grow"><b style={{ fontSize: 14, display: 'block' }}>{title}</b><span className="mk-cap" style={{ color: ok ? 'var(--mk-ink2)' : 'var(--mk-warn)' }}>{sub}</span></span>
      <span style={{ color: 'var(--mk-brand)', fontWeight: 600, fontSize: 14 }}>Edit</span>
    </button>
  );
}
