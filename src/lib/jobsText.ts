// Pure text rules for Jobs (no server calls), so they can be unit tested. Same rules as the Android app.

/** Same rule as the server: https and a government site. Nothing else is opened from a government job. */
export function isOfficialLink(url: string): boolean {
  const m = /^https:\/\/([A-Za-z0-9.-]+)(?::\d+)?(?:[/?#]|$)/.exec(url.trim());
  if (!m) return false;
  const host = m[1].toLowerCase();
  return /(^|\.)gov\.in$/.test(host) || /(^|\.)nic\.in$/.test(host) || ['ibps.in', 'sbi.co.in', 'rbi.org.in'].some((d) => host === d || host.endsWith('.' + d));
}

/** "Construction & Mason Helper" -> "Construction". Short chips scroll better. */
export const shortJobName = (n: string) => n.split(/ & |, | \(/)[0].trim();

export interface VoiceJobDraft {
  categoryId: string | null;
  title: string;
  description: string;
  price: string | null;
  period: string;
  values: Record<string, string>;
}

const WORK_WORDS: [string, string[]][] = [
  ['farm', ['farm', 'hola', 'ಹೊಲ', 'ಭತ್ತ', 'ಕೊಯ್ಲು', 'kheti', 'खेत', 'paddy', 'bhatta', 'cutting', 'spray']],
  ['load', ['load', 'ಲೋಡ್', 'लोड', 'lorry', 'ಲಾರಿ', 'unload', 'hamali', 'ಹಮಾಲಿ', 'हमाली']],
  ['house', ['mane kelasa', 'ಮನೆ ಕೆಲಸ', 'clean', 'ಅಡುಗೆ', 'cook', 'घर का काम', 'safai', 'सफाई']],
  ['construction', ['gaare', 'ಗಾರೆ', 'mason', 'mestri', 'ಮೇಸ್ತ್ರಿ', 'construction', 'building', 'cement', 'ಸಿಮೆಂಟ್', 'मिस्त्री', 'कंस्ट्रक्शन']],
];

/** Reads "how many people, how much a day, when, what work" from what was said. Same rules as the app. */
export function parseVoiceJob(said: string, localCats: { id: string; name: string }[]): VoiceJobDraft {
  const t = said.toLowerCase();
  const nums = (t.match(/\d{1,5}/g) ?? []).map(Number);
  const pays = nums.filter((n) => n >= 100 && n <= 5000);
  const pay = pays.length ? Math.max(...pays) : null;
  const has = (ws: string[]) => ws.some((w) => t.includes(w));
  // "6 people" / "6 jana" first, then number words ("ibbaru" = 2), then a small number that is not a ward or house number
  const counted = /(\d{1,2})\s*(people|persons|workers|jana|ಜನ|log|लोग|kooli|ಕೂಲಿ)/.exec(t);
  const word = has(['ibbaru', 'ಇಬ್ಬರು', 'do log', 'दो लोग', 'two']) ? 2 : has(['mooru', 'ಮೂವರು', 'teen', 'तीन', 'three']) ? 3 : has(['naalku', 'ನಾಲ್ವರು', 'char', 'चार', 'four']) ? 4 : has(['aidu', 'ಐದು', 'paanch', 'पांच', 'five']) ? 5 : null;
  const loose = [...t.matchAll(/(ward|no\.?|#|ವಾರ್ಡ್|वार्ड)?\s*(\d{1,2})(?!\d)/g)].find((m) => !m[1] && Number(m[2]) >= 1 && Number(m[2]) <= 60 && Number(m[2]) !== pay);
  const people = counted ? Number(counted[1]) : word ?? (loose ? Number(loose[2]) : null);
  const when = has(['naale', 'ನಾಳೆ', 'kal', 'कल', 'tomorrow']) ? 'Tomorrow'
    : has(['ivattu', 'ಇವತ್ತು', 'ಇಂದು', 'aaj', 'आज', 'today']) ? 'Today'
    : has(['ee vaara', 'ಈ ವಾರ', 'is hafte', 'इस हफ्ते', 'this week']) ? 'This week'
    : has(['mundina vaara', 'ಮುಂದಿನ ವಾರ', 'agle hafte', 'अगले हफ्ते', 'next week']) ? 'Next week' : null;
  const kind = WORK_WORDS.find(([, ws]) => has(ws))?.[0] ?? null;
  const cat = localCats.find((c) => kind && c.name.toLowerCase().includes(kind)) ?? localCats.find((c) => c.name.toLowerCase().includes('other')) ?? localCats[0] ?? null;
  const work = kind && cat ? shortJobName(cat.name) : 'Daily work';
  const values: Record<string, string> = {};
  if (people != null) values.people_needed = String(people);
  if (when) values.start_when = when;
  return {
    categoryId: cat?.id ?? null,
    title: (work + (people != null ? `, ${people} ${people === 1 ? 'person' : 'people'}` : '')).slice(0, 120),
    description: said.trim().slice(0, 2000),
    price: pay != null ? String(pay) : null,
    period: 'day',
    values,
  };
}
