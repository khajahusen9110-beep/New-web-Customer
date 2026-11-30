import { supabase } from './supabase';

// Words the dictionary did not understand are explained once by the AI (Gemini, on the server) and learned, so the
// next search for them needs no AI. One try per word per visit; any problem simply means "no extra help".
const tried = new Set<string>();

/** True when the word was newly learned: the caller then runs the search again. */
export async function learnSearchWord(query: string): Promise<boolean> {
  const q = query.trim().toLowerCase();
  if (q.length < 3 || q.length > 40 || tried.has(q)) return false;
  tried.add(q);
  try {
    const { data, error } = await supabase.functions.invoke('smart-search-ai', { body: { q } });
    if (error) return false;
    return (data as { learned?: boolean } | null)?.learned === true;
  } catch {
    return false;
  }
}
