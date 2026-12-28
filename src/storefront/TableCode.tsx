import { useState } from 'react';
import type { TableInfo } from './tableInfo';
import { useTable } from './table';

/** The 4 digits the staff tell the guests: who has them sits at the table, so no other check is needed. */
export default function TableCode({ storefrontId, code, onOk }: { storefrontId: string; code?: string | null; onOk?: (t: TableInfo) => void }) {
  const checkin = useTable((s) => s.checkin);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const t = await checkin(storefrontId, { pin, code });
      if (t?.pin_problem) setError(t.pin_problem);
      else if (t) onOk?.(t);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="sf-pin"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <label htmlFor="sf-pin">Table code from the staff</label>
      <div className="sf-coupon">
        <input id="sf-pin" className="sf-input" inputMode="numeric" autoComplete="off" placeholder="4 digits" maxLength={4} value={pin} onChange={(e) => (setPin(e.target.value.replace(/\D/g, '')), setError(null))} />
        <button className="sf-add" type="submit" disabled={busy || pin.length !== 4}>
          {busy ? 'Checking…' : 'Check'}
        </button>
      </div>
      {error && <p className="sf-error sf-small">{error}</p>}
    </form>
  );
}
