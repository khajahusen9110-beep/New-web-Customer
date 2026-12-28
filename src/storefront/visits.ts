export type VisitSource = 'direct' | 'qr' | 'whatsapp' | 'instagram' | 'facebook' | 'google' | 'other';

/** Where the visitor came from: ?s=qr (poster), utm_source or gclid/fbclid in the link, else the page before this one. */
export function visitSourceFrom(search: string, referrer: string, ownHost: string): VisitSource {
  const q = new URLSearchParams(search);
  const tag = (q.get('s') ?? q.get('utm_source') ?? '').toLowerCase();
  let from = tag;
  if (!from) {
    if (q.has('fbclid')) from = 'facebook';
    else if (q.has('gclid')) from = 'google';
    else
      try {
        const host = referrer ? new URL(referrer).hostname.toLowerCase() : '';
        if (!host || host === ownHost.toLowerCase()) return 'direct';
        from = host;
      } catch {
        return 'direct';
      }
  }
  if (from === 'qr') return 'qr';
  if (/whatsapp|wa\.me|^wa$/.test(from)) return 'whatsapp';
  if (/instagram|^ig$/.test(from)) return 'instagram';
  if (/facebook|(^|\.)fb(\.|$)|messenger/.test(from)) return 'facebook';
  if (/google/.test(from)) return 'google';
  return 'other';
}
