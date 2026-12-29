import { useEffect, useRef } from 'react';

/** How often an order page asks for news: soon while somebody walks to the table, slowly while only the payment is open, never when all is done. */
export function orderPollMs(o: { status: string; payment_status: string; table_check?: string | null } | null | undefined): number | null {
  if (!o) return 15_000;
  if (o.status === 'pending' && o.table_check === 'waiting') return 5_000;
  if (o.status === 'delivered') return o.payment_status === 'paid' ? null : 60_000;
  // cancelled after paying: the refund is still to come
  if (['cancelled', 'rejected'].includes(o.status)) return o.payment_status === 'paid' ? 60_000 : null;
  return 15_000;
}

/** Runs again and again while the page is in front, and right away when the customer comes back to it. A phone in the pocket asks nothing. */
export function usePoll(run: () => void, ms: number | null) {
  const now = useRef(run);
  now.current = run;
  useEffect(() => {
    if (ms === null) return;
    const visible = () => document.visibilityState === 'visible';
    let last = Date.now();
    const tick = () => { last = Date.now(); now.current(); };
    const t = setInterval(() => visible() && tick(), ms);
    const back = () => { if (visible() && Date.now() - last > 2_000) tick(); };
    document.addEventListener('visibilitychange', back);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', back); };
  }, [ms]);
}
