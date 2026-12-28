import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/utils';
import { readVisit, tableCodeFrom, type TableInfo } from './tableInfo';

// Which table this phone is at. The code is kept on the phone for a few hours, so a reload or a second round needs no new scan.
const KEY = 'sf-table';
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const write = (v: string | null) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* private mode: only this page knows */ } };

interface TableState {
  code: string | null;
  table: TableInfo | null;
  /** why the scanned QR does not work */
  problem: string | null;
  /** reads the link (a fresh scan) or the saved visit, and asks the server */
  start: (storefrontId: string) => Promise<void>;
  refresh: (storefrontId: string) => Promise<void>;
  call: (storefrontId: string, kind: 'waiter' | 'bill') => Promise<void>;
  leave: () => void;
}

async function load(storefrontId: string, code: string): Promise<TableInfo | null> {
  const { data, error } = await supabase.rpc('get_storefront_table', { p_storefront_id: storefrontId, p_code: code });
  if (error) throw new Error(errorMessage(error, 'Could not open this table. Please scan the QR code again.'));
  return (data as TableInfo | null) ?? null;
}

export const useTable = create<TableState>()((set, get) => ({
  code: null,
  table: null,
  problem: null,
  start: async (storefrontId) => {
    const scanned = tableCodeFrom(window.location.search);
    if (scanned !== null) {
      // the code leaves the address bar: a saved or shared link must not order to this table later
      const q = new URLSearchParams(window.location.search);
      q.delete('table');
      const rest = q.toString();
      window.history.replaceState(window.history.state, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash);
    }
    const code = scanned ?? readVisit(read(), storefrontId, Date.now())?.code ?? null;
    if (code === null) return;
    const dead = 'This QR code does not work any more. Please ask the staff for the new one.';
    if (code === 'bad') return set({ code: null, table: null, problem: dead });
    try {
      const t = await load(storefrontId, code);
      if (!t || !t.on) {
        write(null);
        // an old visit ends quietly, a scan gets an answer
        return set({ code: null, table: null, problem: scanned ? t?.problem ?? dead : null });
      }
      if (scanned) write(JSON.stringify({ storefrontId, code, at: Date.now() }));
      set({ code, table: t, problem: null });
    } catch (e) {
      if (scanned) set({ problem: (e as Error).message });
    }
  },
  refresh: async (storefrontId) => {
    const code = get().code;
    if (!code) return;
    const t = await load(storefrontId, code).catch(() => undefined);
    if (t && get().code === code) set({ table: t });
  },
  call: async (storefrontId, kind) => {
    const { data, error } = await supabase.rpc('storefront_table_call', { p_storefront_id: storefrontId, p_code: get().code, p_kind: kind });
    if (error) throw new Error(errorMessage(error, 'Could not call. Please talk to the staff.'));
    if (data) set({ table: data as TableInfo });
  },
  leave: () => {
    write(null);
    set({ code: null, table: null, problem: null });
  },
}));

/** The table this phone orders from, or null. */
export const useMyTable = () => useTable((s) => (s.table?.on ? s.table : null));
