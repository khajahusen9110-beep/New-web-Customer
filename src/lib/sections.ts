// Jobs (local work, private jobs, government jobs) for the all-in-one home. Same server functions as the Android app.
import { supabase } from './supabase';
import type { VoiceJobDraft } from './jobsText';
import { mergeTilePhotos, type HubTileRow } from './hubTiles';

export { isOfficialLink, parseVoiceJob, shortJobName, type VoiceJobDraft } from './jobsText';

export interface GovtJob {
  id: string;
  title: string;
  department: string;
  scope: string;
  posts: number | null;
  applyFrom: string | null;
  lastDate: string;
  examText: string | null;
  ageText: string | null;
  educationText: string | null;
  feeText: string | null;
  officialUrl: string;
  officialHost: string;
  checkedAt: string | null;
}

const NOT_YET = /could not find the function|PGRST202|does not exist|404/i;

/** job category id -> 'local' | 'private'. Empty before the market sections SQL has run (then every job is private). */
export async function getJobTypes(): Promise<Record<string, string>> {
  const { data, error } = await supabase.from('mp_categories').select('id,job_type').eq('listing_kind', 'job');
  if (error || !data) return {};
  const out: Record<string, string> = {};
  (data as { id: string; job_type: string | null }[]).forEach((r) => { if (r.job_type) out[r.id] = r.job_type; });
  return out;
}

const CONTACT_ERRORS: Record<string, string> = {
  AUTH_REQUIRED: 'Please log in first.',
  CONTACT_LIMIT: 'You called many posts today. Try again tomorrow.',
  NOT_LOCAL_WORK: 'This job uses Apply. Open it and tap Apply.',
  NOT_FOUND: 'This post is not there any more.',
  NOT_ALLOWED: 'You cannot contact this person.',
};

/** The poster's phone and WhatsApp for a live local-work post (the server logs it, 40 a day). */
export async function getLocalJobContact(listingId: string): Promise<{ name: string | null; phone: string; whatsapp: string }> {
  const { data, error } = await supabase.rpc('mp_local_job_contact', { p_listing_id: listingId });
  if (error) {
    if (NOT_YET.test(error.message)) throw new Error('Calling from here comes with the next Sndmart update.');
    const code = Object.keys(CONTACT_ERRORS).find((k) => new RegExp(`(?<![A-Z_])${k}(?![A-Z_])`).test(error.message));
    throw new Error(code ? CONTACT_ERRORS[code] : 'Could not get the number');
  }
  const row = (Array.isArray(data) ? data[0] : data) as { name: string | null; phone: string | null; whatsapp: string | null } | undefined;
  if (!row?.phone) throw new Error('The number is not available.');
  return { name: row.name, phone: row.phone, whatsapp: row.whatsapp ?? row.phone };
}

/** Live government jobs for the city. Only the Sndmart team posts them, each with its official link. */
export async function getGovtJobs(cityId: string, scope: string | null = null): Promise<GovtJob[]> {
  const { data, error } = await supabase.rpc('mp_govt_jobs_feed', { p_city_id: cityId, p_scope: scope, p_limit: 60 });
  if (error) throw new Error(NOT_YET.test(error.message) ? 'Government jobs come with the next Sndmart update.' : 'Could not load');
  return ((data ?? []) as Record<string, unknown>[])
    .filter((o) => typeof o.official_url === 'string')
    .map((o) => ({
      id: String(o.id),
      title: String(o.title ?? ''),
      department: String(o.department ?? ''),
      scope: String(o.scope ?? ''),
      posts: o.posts == null ? null : Number(o.posts),
      applyFrom: (o.apply_from as string) ?? null,
      lastDate: String(o.last_date ?? ''),
      examText: (o.exam_text as string) ?? null,
      ageText: (o.age_text as string) ?? null,
      educationText: (o.education_text as string) ?? null,
      feeText: (o.fee_text as string) ?? null,
      officialUrl: String(o.official_url),
      officialHost: String(o.official_host ?? ''),
      checkedAt: (o.checked_at as string) ?? null,
    }));
}

export const fmtDay = (d: string | null, withYear = true) =>
  d ? new Date(d.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) }) : '';

// ----------------------------------------------------------------------------- post work by voice

const DRAFT_KEY = 'sndmart_voice_job_draft';
export const putVoiceDraft = (d: VoiceJobDraft) => { try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch { /* private mode */ } };
export const takeVoiceDraft = (): VoiceJobDraft | null => {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    sessionStorage.removeItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as VoiceJobDraft) : null;
  } catch { return null; }
};


/** Photos for the home section tiles (City Admin > Banners). Empty when none is set or the server does not have them yet. */
export async function getHubTilePhotos(cityId: string | null): Promise<Record<string, string>> {
  let q = supabase.from('hub_tile_images').select('section,image_url,city_id');
  q = cityId ? q.or(`city_id.is.null,city_id.eq.${cityId}`) : q.is('city_id', null);
  const { data, error } = await q;
  if (error) return {};
  return mergeTilePhotos((data ?? []) as HubTileRow[]);
}
