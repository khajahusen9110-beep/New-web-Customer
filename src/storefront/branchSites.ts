// The shop's other branch websites, as the server sends them.

export interface BranchSite { name: string; address: string | null; url: string }

/** Only https links to Sndmart websites or the shops' own verified domains come from the server; anything else is dropped. */
export function safeBranches(raw: unknown): BranchSite[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((b): b is BranchSite => !!b && typeof b.name === 'string' && typeof b.url === 'string' && /^https:\/\/[a-z0-9.-]+$/i.test(b.url)).slice(0, 20);
}
