import { useEffect, useState } from 'react';
import { BellRing, ReceiptText, UtensilsCrossed } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { toast } from '../components/ui';
import { useTable } from './table';

/** "Table 5": where the food goes, and the two things people call the staff for. */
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
  const ask = async (kind: 'waiter' | 'bill') => {
    setBusy(kind);
    try {
      await call(storefrontId, kind);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const button = (kind: 'waiter' | 'bill', text: string, done: string) => {
    const called = table.calls.includes(kind);
    return (
      <button disabled={called || busy !== null} onClick={() => ask(kind)}>
        {kind === 'waiter' ? <BellRing size={16} /> : <ReceiptText size={16} />} {called ? done : text}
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
      </div>
    </div>
  );
}
