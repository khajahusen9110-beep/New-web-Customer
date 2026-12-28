import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { enableNotifications, getNotificationPermissionStatus, isFirebaseConfigured } from '../lib/webPush';
import { useSession } from '../store/session';
import { toast } from '../components/ui';

// "Offers ki notification": the customer follows this shop's offers. The shop can send at most 1 a day and 3 a week.

export default function OfferFollow({ storefrontId }: { storefrontId: string }) {
  const { pathname } = useLocation();
  const isLoggedIn = useSession((s) => s.isLoggedIn);
  const [state, setState] = useState<{ on: boolean; following: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    supabase.rpc('get_storefront_offer_follow', { p_storefront_id: storefrontId }).then(({ data }) => { if (live && data) setState(data as { on: boolean; following: boolean }); }, () => undefined);
    return () => { live = false; };
  }, [storefrontId, isLoggedIn]);
  if (pathname !== '/' || !state?.on) return null;

  const toggle = async () => {
    setBusy(true);
    try {
      const want = !state.following;
      const { data, error } = await supabase.rpc('customer_follow_offers', { p_storefront_id: storefrontId, p_on: want });
      if (error) throw new Error(error.message);
      setState({ ...state, following: data === true });
      // phone notifications need the browser's permission, asked only when the customer turns this on
      if (want && isFirebaseConfigured() && getNotificationPermissionStatus() === 'default') await enableNotifications();
      toast(want ? 'Offers aane par aapko bata denge.' : 'Ab is dukaan ki offer notification nahi aayegi.');
    } catch (e) {
      toast((e as Error).message || 'Abhi nahi ho paya.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="sf-follow">
      <Bell size={18} />
      <span>{state.following ? 'Is dukaan ke offers ki notification chalu hai.' : 'Is dukaan ke naye offers ki notification paayein.'}</span>
      {isLoggedIn ? (
        <button className="sf-link" disabled={busy} onClick={toggle}>{state.following ? 'Band karein' : 'Chalu karein'}</button>
      ) : (
        <Link to="/account" className="sf-link">Login karke chalu karein</Link>
      )}
    </section>
  );
}
