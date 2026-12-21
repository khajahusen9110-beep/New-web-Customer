// Photos for the home section tiles, set in City Admin. Pure rules here (no network), so they can be tested.

/** One row of public.hub_tile_images. city_id null = the photo for every city. */
export interface HubTileRow { section: string; image_url: string | null; city_id: string | null }

/** Section key to photo: this city's photo wins over the every-city one; only https photos are used. */
export function mergeTilePhotos(rows: HubTileRow[]): Record<string, string> {
  const all: Record<string, string> = {};
  const own: Record<string, string> = {};
  for (const r of rows) {
    if (typeof r.image_url !== 'string' || !r.image_url.startsWith('https://')) continue;
    (r.city_id ? own : all)[r.section] = r.image_url;
  }
  return { ...all, ...own };
}

/** The website calls second-hand 'second'; City Admin's key is 'second_hand'. */
export const tilePhotoKey = (section: string) => (section === 'second' ? 'second_hand' : section);
