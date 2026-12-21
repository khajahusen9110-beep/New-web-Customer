// Jobs: its own section on the home, with three tabs. Same screen as the Android app's JobsScreen.
//  - Local work: daily work near you. Call or WhatsApp the poster straight away.
//  - Private jobs: monthly jobs with Apply (the number stays hidden until the employer shortlists).
//  - Government: only the Sndmart team posts here, each with its official link. Sndmart never asks money.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BellRing, Building2, ExternalLink, Flag, Hammer, MessageCircle, Mic, Phone, Plus, Search, Share2, ShieldAlert, BadgeCheck } from 'lucide-react';
import { useSession } from '../../store/session';
import { getCategories, getNearby } from '../../lib/marketApi';
import { distanceText, marketRupees, type MarketCategory, type MarketListing } from '../../lib/market';
import {
  fmtDay, getGovtJobs, getJobTypes, getLocalJobContact, isOfficialLink, parseVoiceJob, putVoiceDraft, shortJobName, type GovtJob, type VoiceJobDraft,
} from '../../lib/sections';
import { toast } from '../../components/ui';
import { Avatar, EmptyState, Notice, Sheet, Skeleton, Tag, TopBar } from './parts';
import { currentFix, lastFix, type Fix } from './location';
import '../../market.css';
import '../hub/hub.css';

type Tab = 'local' | 'private' | 'government';

const SCOPES: [string | null, string][] = [[null, 'All'], ['karnataka', 'Karnataka'], ['central', 'Central'], ['railway', 'Railway'], ['police', 'Police'], ['bank', 'Bank'], ['teacher', 'Teacher'], ['defence', 'Defence']];

const daysLeft = (d: string) => Math.round((new Date(d.slice(0, 10) + 'T00:00:00').getTime() - new Date(new Date().toDateString()).getTime()) / 86400000);

export default function JobsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const city = useSession((s) => s.selectedCity);
  const userId = useSession((s) => s.userId);
  const tab: Tab = params.get('tab') === 'government' ? 'government' : params.get('tab') === 'private' ? 'private' : 'local';
  const setTab = (t: Tab) => setParams(t === 'local' ? {} : { tab: t }, { replace: true });

  const [cats, setCats] = useState<MarketCategory[]>([]);
  const [types, setTypes] = useState<Record<string, string>>({});
  const [items, setItems] = useState<MarketListing[]>([]);
  const [govt, setGovt] = useState<GovtJob[]>([]);
  const [scope, setScope] = useState<string | null>(null);
  const [subCat, setSubCat] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fix, setFix] = useState<Fix | null>(lastFix.value);
  const [openGovt, setOpenGovt] = useState<GovtJob | null>(null);
  const [voice, setVoice] = useState(false);
  const [calling, setCalling] = useState<string | null>(null);

  useEffect(() => {
    getCategories().then(setCats).catch(() => undefined);
    void getJobTypes().then(setTypes);
    if (!lastFix.value) void navigator.permissions?.query({ name: 'geolocation' as PermissionName }).then((p) => { if (p.state === 'granted') void currentFix().then(setFix); }).catch(() => undefined);
  }, []);
  const parent = cats.find((c) => !c.parentId && c.kind === 'job') ?? null;
  const jobCats = cats.filter((c) => parent && c.parentId === parent.id);
  const localCats = jobCats.filter((c) => types[c.id] === 'local');
  const privateCats = jobCats.filter((c) => types[c.id] !== 'local');

  useEffect(() => {
    const id = city?.id;
    if (!id) return;
    let alive = true;
    setLoading(true);
    setError(null);
    const done = () => alive && setLoading(false);
    if (tab === 'government') {
      getGovtJobs(id, scope).then((g) => alive && setGovt(g)).catch((e: Error) => { if (alive) { setGovt([]); setError(e.message); } }).finally(done);
    } else if (parent) {
      getNearby({ cityId: id, lat: fix?.lat ?? null, lng: fix?.lng ?? null, radiusKm: 30, categoryId: subCat ?? parent.id, query: searchText, sort: fix ? 'nearest' : 'newest', limit: 50 })
        .then((r) => alive && setItems(r.items)).catch((e: Error) => alive && setError(e.message)).finally(done);
    } else if (cats.length) { setItems([]); done(); }
    return () => { alive = false; };
  }, [city?.id, tab, scope, parent?.id, subCat, searchText, fix, cats.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(
    () => items.filter((l) => (tab === 'local' ? !!l.categoryId && types[l.categoryId] === 'local' : !l.categoryId || types[l.categoryId] !== 'local')),
    [items, tab, types],
  );

  const contact = async (l: MarketListing, whatsapp: boolean) => {
    if (!userId) { navigate('/auth'); return; }
    setCalling(l.id);
    try {
      const c = await getLocalJobContact(l.id);
      const digits = (whatsapp ? c.whatsapp : c.phone).replace(/\D/g, '').slice(-10);
      const text = encodeURIComponent(`Namaskara, I saw your Sndmart post: ${l.title}. Is the work still there?`);
      window.location.href = whatsapp ? `https://wa.me/91${digits}?text=${text}` : `tel:${digits}`;
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setCalling(null);
    }
  };

  const subs = tab === 'local' ? localCats : privateCats;
  return (
    <div className="mk">
      <TopBar title="Jobs" sub={city?.name} onBack={() => navigate('/')} />
      <div className="mk-wrap mk-stack">
        {tab !== 'government' && (
          <form className="hs-box" onSubmit={(e) => { e.preventDefault(); setSearchText(query.trim()); }}>
            <Search size={20} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tab === 'local' ? 'Search work: mason, driver, farm…' : 'Search jobs or company'} enterKeyHint="search" />
          </form>
        )}
        <div className="jb-tabs" role="tablist">
          {([['local', '🧱', 'Local work', 'Daily kaam'], ['private', '🏢', 'Private jobs', 'Monthly salary'], ['government', '🏛️', 'Government', 'Official only']] as const).map(([k, e, t, s]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={`jb-tab${tab === k ? ' on' : ''}`} onClick={() => { setTab(k); setSubCat(null); }}>
              <span className="jb-em">{e}</span><b>{t}</b><span>{s}</span>
            </button>
          ))}
        </div>

        {tab === 'government' ? (
          <>
            <GovtWarning />
            <div className="mk-hscroll">
              {SCOPES.map(([k, label]) => <button key={label} className={`mk-pill${scope === k ? ' on' : ''}`} onClick={() => setScope(k)}>{label}</button>)}
            </div>
            {error && <Notice text={error} tone="info" />}
            {loading ? [0, 1, 2].map((i) => <Skeleton key={i} height={150} />)
              : govt.length === 0 && !error ? <EmptyState icon={<Building2 size={28} />} title="No government jobs right now" body="The Sndmart team adds new ones from official notifications. Check again soon." />
              : govt.map((g) => <GovtCard key={g.id} g={g} onOpen={() => setOpenGovt(g)} />)}
          </>
        ) : (
          <>
            {subs.length > 0 && (
              <div className="mk-hscroll">
                <button className={`mk-pill${subCat == null ? ' on' : ''}`} onClick={() => setSubCat(null)}>All</button>
                {subs.map((c) => <button key={c.id} className={`mk-pill${subCat === c.id ? ' on' : ''}`} onClick={() => setSubCat(subCat === c.id ? null : c.id)}>{shortJobName(c.name)}</button>)}
              </div>
            )}
            <div className="mk-row">
              <b className="mk-title mk-grow">{loading ? 'Looking near you…' : `${shown.length} ${tab === 'local' ? 'works' : 'jobs'} ${fix ? 'near you' : 'in your city'}`}</b>
              {fix && <span className="mk-cap">Nearest first</span>}
            </div>
            {error && <Notice text={error} />}
            {loading ? [0, 1, 2].map((i) => <Skeleton key={i} height={150} />)
              : shown.length === 0 && !error ? (tab === 'local'
                ? <EmptyState icon={<Hammer size={28} />} title="No daily work posted yet" body="Need workers for building, farm or loading? Post it by speaking. Workers call you straight away." action="Post work" onAction={() => (userId ? setVoice(true) : navigate('/auth'))} />
                : <EmptyState icon={<Building2 size={28} />} title="No jobs here yet" body="Shops and offices in your city post jobs here. Turn on an alert in Market to hear first." />)
              : shown.map((l) => tab === 'local'
                ? <LocalCard key={l.id} l={l} busy={calling === l.id} onOpen={() => navigate(`/market/${l.id}`)} onCall={() => void contact(l, false)} onWhatsApp={() => void contact(l, true)} />
                : <PrivateCard key={l.id} l={l} onOpen={() => navigate(`/market/${l.id}`)} />)}
          </>
        )}
      </div>

      {tab !== 'government' && (
        <button className="mk-btn primary jb-fab" onClick={() => (!userId ? navigate('/auth') : tab === 'local' ? setVoice(true) : navigate('/market/sell?section=job&auto=1'))}>
          {tab === 'local' ? <><Mic size={20} /> Post work · bolkar</> : <><Plus size={20} /> Post a job</>}
        </button>
      )}
      <GovtSheet g={openGovt} onClose={() => setOpenGovt(null)} onReport={() => navigate('/help')} />
      <VoiceSheet open={voice} localCats={localCats} onClose={() => setVoice(false)} onType={() => { setVoice(false); navigate('/market/sell?section=job&auto=1'); }}
        onUse={(d) => { setVoice(false); putVoiceDraft(d); navigate('/market/sell?section=job&auto=1'); }} />
    </div>
  );
}

function GovtWarning() {
  return (
    <div className="jb-warn">
      <ShieldAlert size={22} />
      <div><b>Only the Sndmart team posts here</b>Every job has its official notification link. Sndmart never asks money for a job. If anyone asks, tap Report.</div>
    </div>
  );
}

function LocalCard({ l, busy, onOpen, onCall, onWhatsApp }: { l: MarketListing; busy: boolean; onOpen: () => void; onCall: () => void; onWhatsApp: () => void }) {
  const place = [l.locality, l.distanceKm != null ? distanceText(l.distanceKm) : null].filter(Boolean).join(' · ');
  return (
    <div className="mk-card tight">
      <button className="hs-hit" style={{ padding: 0, borderTop: 0 }} onClick={onOpen}>
        <span className="hub-sq" style={{ background: 'var(--mk-warn-soft)' }}>{workEmoji(l.categoryName)}</span>
        <span className="mk-grow"><b className="mk-clamp2">{l.title}</b><span className="jb-pay">{marketRupees(l.price, l.period)}</span></span>
      </button>
      {place && <p className="mk-sm" style={{ margin: '8px 0 0' }}>📍 {place}</p>}
      {l.sellerName && <p className="mk-cap" style={{ margin: '4px 0 0' }}>Posted by {l.sellerName}</p>}
      <div className="jb-actions">
        <button className="mk-btn secondary compact" disabled={busy} onClick={onCall}><Phone size={18} /> Call</button>
        <button className="mk-btn compact jb-wa" disabled={busy} onClick={onWhatsApp}><MessageCircle size={18} /> WhatsApp</button>
      </div>
    </div>
  );
}

const workEmoji = (cat: string) => {
  const c = cat.toLowerCase();
  return c.includes('farm') ? '🌾' : c.includes('load') ? '📦' : c.includes('house') || c.includes('clean') || c.includes('cook') ? '🧹' : c.includes('construction') || c.includes('mason') ? '🧱' : c.includes('driver') ? '🚚' : '🛠️';
};

function PrivateCard({ l, onOpen }: { l: MarketListing; onOpen: () => void }) {
  return (
    <div className="mk-card tight">
      <button className="hs-hit" style={{ padding: 0, borderTop: 0 }} onClick={onOpen}>
        <Avatar name={l.sellerName ?? l.title} size={44} />
        <span className="mk-grow">
          <b className="mk-clamp2">{l.title}</b>
          <span className="mk-sm mk-row" style={{ gap: 4 }}>{l.sellerName ?? l.categoryName}{l.sellerVerified && <BadgeCheck size={15} color="var(--mk-success)" />}</span>
        </span>
      </button>
      <p className="jb-pay" style={{ margin: '10px 0 0' }}>{marketRupees(l.price, l.period)}</p>
      <div className="mk-row" style={{ marginTop: 8 }}>
        <span className="mk-cap mk-grow mk-clamp1">{[shortJobName(l.categoryName), l.locality, l.distanceKm != null ? distanceText(l.distanceKm) : null].filter(Boolean).join(' · ')}</span>
        <button className="mk-btn primary compact" onClick={onOpen}>Apply</button>
      </div>
    </div>
  );
}

function GovtCard({ g, onOpen }: { g: GovtJob; onOpen: () => void }) {
  const left = daysLeft(g.lastDate);
  return (
    <button className="mk-card tight click" onClick={onOpen}>
      <Tag text="Checked by Sndmart" tone="success" icon={<BadgeCheck size={13} />} />
      <b className="mk-title" style={{ display: 'block', marginTop: 8 }}>{g.title}</b>
      <span className="mk-sm">{g.department}</span>
      <div className="jb-facts">
        <span>Posts<b>{g.posts != null ? g.posts.toLocaleString('en-IN') : 'See notification'}</b></span>
        <span>Last date<b className={left <= 7 ? 'jb-soon' : ''}>{fmtDay(g.lastDate)}</b></span>
      </div>
      <span className="jb-link"><ExternalLink size={15} /> Official notification · {g.officialHost}</span>
    </button>
  );
}

function GovtSheet({ g, onClose, onReport }: { g: GovtJob | null; onClose: () => void; onReport: () => void }) {
  if (!g) return null;
  const ok = isOfficialLink(g.officialUrl);
  const rows: [string, string][] = [
    ...(g.applyFrom ? [['Apply from', fmtDay(g.applyFrom)] as [string, string]] : []),
    ['Last date', fmtDay(g.lastDate)],
    ...(g.examText ? [['Exam', g.examText] as [string, string]] : []),
    ...(g.ageText ? [['Age', g.ageText] as [string, string]] : []),
    ...(g.educationText ? [['Education', g.educationText] as [string, string]] : []),
    ['Fee', g.feeText ?? 'As per official notification'],
  ];
  const remind = () => {
    // a calendar file the person opens in their own calendar; nothing is sent anywhere
    const d = g.lastDate.slice(0, 10).replace(/-/g, '');
    const next = new Date(g.lastDate.slice(0, 10) + 'T00:00:00'); next.setDate(next.getDate() + 1);
    const d2 = next.toISOString().slice(0, 10).replace(/-/g, '');
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sndmart//Jobs//EN', 'BEGIN:VEVENT', `UID:${g.id}@sndmart`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${d2}`,
      `SUMMARY:Last date: ${g.title.replace(/[,;\n]/g, ' ')}`, `DESCRIPTION:Official notification: ${g.officialUrl}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = 'last-date.ics';
    a.click();
  };
  const share = () => {
    const text = `${g.title} – ${g.department}\nLast date: ${fmtDay(g.lastDate)}\nOfficial notification: ${g.officialUrl}\nApply only on the official site. Never pay anyone for a government job.`;
    if (navigator.share) void navigator.share({ title: g.title, text }).catch(() => undefined);
    else void navigator.clipboard?.writeText(text).then(() => toast('Copied. Paste it in WhatsApp.'));
  };
  return (
    <Sheet open onClose={onClose} title={g.title} sub={`${g.department}${g.posts ? ` · ${g.posts.toLocaleString('en-IN')} posts` : ''}`}>
      <Tag text={`Checked by Sndmart${g.checkedAt ? ` · ${fmtDay(g.checkedAt, false)}` : ''}`} tone="success" />
      <div className="jb-table">{rows.map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}</div>
      <a className={`mk-btn primary block${ok ? '' : ' disabled'}`} style={{ marginTop: 16 }} href={ok ? g.officialUrl : undefined} target="_blank" rel="noopener noreferrer" aria-disabled={!ok}>
        <ExternalLink size={18} /> Open official notification
      </a>
      <p className="mk-cap" style={{ textAlign: 'center', margin: '6px 0 0' }}>Opens {g.officialHost} · apply only on the official site</p>
      <div className="jb-actions">
        <button className="mk-btn secondary compact" onClick={remind}><BellRing size={17} /> Remind last date</button>
        <button className="mk-btn secondary compact" onClick={share}><Share2 size={17} /> Share</button>
      </div>
      <div style={{ marginTop: 14 }}><GovtWarning /></div>
      <button className="mk-btn text muted" style={{ marginTop: 8 }} onClick={onReport}><Flag size={16} /> Someone asked you for money? Report</button>
    </Sheet>
  );
}

// ----------------------------------------------------------------------------- post work by voice

type Recognition = { lang: string; interimResults: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start: () => void; stop: () => void };
const SpeechRec = (): (new () => Recognition) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

function VoiceSheet({ open, localCats, onClose, onType, onUse }: { open: boolean; localCats: MarketCategory[]; onClose: () => void; onType: () => void; onUse: (d: VoiceJobDraft) => void }) {
  const [lang, setLang] = useState('kn-IN');
  const [heard, setHeard] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const draft = useMemo(() => (heard ? parseVoiceJob(heard, localCats) : null), [heard, localCats]);
  useEffect(() => () => rec.current?.stop(), []);
  const start = () => {
    const R = SpeechRec();
    if (!R) { setFailed('This browser cannot listen. Tap Type instead, or use the Sndmart app.'); return; }
    const r = new R();
    r.lang = lang; r.interimResults = false;
    r.onresult = (e) => { const t = e.results[0]?.[0]?.transcript; if (t) { setHeard(t); setFailed(null); } };
    r.onerror = () => setFailed('Did not hear it. Tap the mic and speak again.');
    r.onend = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  };
  const work = draft ? (localCats.find((c) => c.id === draft.categoryId)?.name ?? 'Daily work') : '';
  return (
    <Sheet open={open} onClose={onClose} title="Post local work" sub="Speak in Kannada, Hindi or English. We fill the form.">
      <div className="mk-chips">
        {[['kn-IN', 'ಕನ್ನಡ'], ['hi-IN', 'हिंदी'], ['en-IN', 'English']].map(([k, l]) => <button key={k} className={`mk-pill${lang === k ? ' on' : ''}`} onClick={() => setLang(k)}>{l}</button>)}
      </div>
      <div className="jb-listen">
        <button className={`jb-mic${listening ? ' on' : ''}`} aria-label="Speak" onClick={start}><Mic size={26} /></button>
        <div className="mk-grow">
          <b style={{ color: 'var(--mk-heart)', fontSize: 13 }}>{listening ? 'Listening…' : heard ? 'We heard' : 'Tap and speak'}</b>
          <p className="mk-sm" style={{ margin: 0, fontStyle: 'italic' }}>{heard ? `“${heard}”` : 'Example: “Naale ibbaru kooli beku, dina 700 rupayi, Ward 12”'}</p>
        </div>
      </div>
      {failed && <div style={{ marginTop: 10 }}><Notice text={failed} tone="warn" /></div>}
      {draft && (
        <>
          <b style={{ display: 'block', marginTop: 16 }}>We filled this for you</b>
          <div className="jb-filled">
            <div><span>Work</span><b>{shortJobName(work)}</b></div>
            {draft.values.people_needed && <div><span>People</span><b>{draft.values.people_needed}</b></div>}
            {draft.price && <div><span>Pay</span><b>₹{draft.price} per day</b></div>}
            {draft.values.start_when && <div><span>When</span><b>{draft.values.start_when}</b></div>}
          </div>
          <p className="mk-cap">You can change anything on the next screen. Workers see your number only when they tap Call or WhatsApp.</p>
          <button className="mk-btn primary block" onClick={() => onUse(draft)}>Check &amp; post</button>
        </>
      )}
      <button className="mk-btn text block" onClick={onType}>Type instead</button>
    </Sheet>
  );
}
