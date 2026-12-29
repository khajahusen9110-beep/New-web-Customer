import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useSession } from '../store/session';
import { toast } from '../components/ui';

// "Offer notifications": the customer follows this shop's offers. The shop can send at most 1 a day and 3 a week. Only shown when the shop sends some.

export default function OfferFollow({ storefrontId }: { storefrontId: string }) {
  const { pathname } = useLocation();
  const isLoggedIn = useSession((s) => s.isLoggedIn);
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!isLoggedIn) return setFollowing(false);
    let live = true;
    supabase.rpc('get_storefront_offer_follow', { p_storefront_id: storefrontId }, { get: true }).then(({ data }) => { if (live && data) setFollowing((data as { following: boolean }).following === true); }, () => undefined);
    return () => { live = false; };
  }, [storefrontId, isLoggedIn]);
  if (pathname !== '/') return null;

  const toggle = async () => {
    setBusy(true);
    try {
      const want = !following;
      const { data, error } = await supabase.rpc('customer_follow_offers', { p_storefront_id: storefrontId, p_on: want });
      if (error) throw new Error(error.message);
      setFollowing(data === true);
      // phone notifications need the browser's permission, asked only when the customer turns this on
      if (want) {
        const push = await import('../lib/webPush');
        if (push.isFirebaseConfigured() && push.getNotificationPermissionStatus() === 'default') await push.enableNotifications();
      }
      toast(want ? 'We will tell you about new offers.' : 'You will not get offer notifications from this shop now.');
    } catch (e) {
      toast((e as Error).message || 'That did not work.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="sf-follow">
      <Bell size={18} />
      <span>{following ? 'Offer notifications from this shop are on.' : 'Get a notification for new offers from this shop.'}</span>
      {isLoggedIn ? (
        <button className="sf-link" disabled={busy} onClick={toggle}>{following ? 'Turn off' : 'Turn on'}</button>
      ) : (
        <Link to="/account" className="sf-link">Log in to turn on</Link>
      )}
    </section>
  );
}
