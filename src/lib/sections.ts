// Photos for the all-in-one home's section tiles. Same rows as the Android app.
import { supabase } from './supabase';
import { mergeTilePhotos, type HubTileRow } from './hubTiles';

/** Photos for the home section tiles (City Admin > Banners). Empty when none is set or the server does not have them yet. */
export async function getHubTilePhotos(cityId: string | null): Promise<Record<string, string>> {
  let q = supabase.from('hub_tile_images').select('section,image_url,city_id');
  q = cityId ? q.or(`city_id.is.null,city_id.eq.${cityId}`) : q.is('city_id', null);
  const { data, error } = await q;
  if (error) return {};
  return mergeTilePhotos((data ?? []) as HubTileRow[]);
}
