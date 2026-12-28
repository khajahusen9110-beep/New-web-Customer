import { useEffect, useState } from 'react';
import { BellRing, GlassWater, ReceiptText, Sparkles, UtensilsCrossed } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { toast } from '../components/ui';
import { useTable } from './table';
import type { CallKind } from './tableInfo';

const ICON = { waiter: BellRing, bill: ReceiptText, water: GlassWater, clean: Sparkles };

/** "Table 5": where the food goes, and what people call the staff for. */
export default function TableBar({ storefrontId }: { storefrontId: string }) {
  const { table, problem, refresh, call, leave } = useTable();
  const { pathname } = useLocation();
  const [busy, setBusy] = useState<string | null>(null);
  const waiting = !!table && table.calls.length > 0;
  // while somebody is called, look whether the staff has answered
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => document.visibilityState === 'visible' && refresh(storefrontId), 20_000);
    return () => clearInterval(t);
  }, [waiting, refresh, storefrontId]);

  if (pathname.startsWith('/poster') || pathname.startsWith('/bill/')) return null;
  if (problem) return <div className="sf-table sf-table-off" role="status">{problem}</div>;
  if (!table?.on) return null;
  const ask = async (kind: CallKind) => {
    setBusy(kind);
    try {
      await call(storefrontId, kind);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const button = (kind: CallKind, text: string, done: string) => {
    const again = !!table.again?.includes(kind);
    const called = table.calls.includes(kind) && !again;
    const Icon = ICON[kind];
    return (
      <button disabled={called || busy !== null} onClick={() => ask(kind)}>
        <Icon size={16} /> {again ? 'Nobody came? Call again' : called ? done : text}
      </button>
    );
  };
  return (
    <div className="sf-table" role="status">
      <div className="sf-table-head">
        <UtensilsCrossed size={20} />
        <span>
          <b>{table.name}</b>
          <span>We bring your order here</span>
        </span>
        <button className="sf-table-leave" onClick={leave}>
          Not at this table?
        </button>
      </div>
      <div className="sf-table-calls">
        {button('waiter', 'Call the waiter', 'Waiter is coming')}
        {button('bill', 'Ask for the bill', 'Bill is coming')}
        {table.again && button('water', 'Water please', 'Water is coming')}
        {table.again && button('clean', 'Clean the table', 'Somebody is coming')}
      </div>
    </div>
  );
}
