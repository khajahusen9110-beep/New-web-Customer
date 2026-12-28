import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { safeBranches, type BranchSite } from './branchSites';

// The shop's other branches (main shop and branches on one Sndmart account), at the end of the home page.

export default function Branches({ storefrontId }: { storefrontId: string }) {
  const { pathname } = useLocation();
  const [list, setList] = useState<BranchSite[]>([]);
  useEffect(() => {
    let live = true;
    supabase.rpc('get_storefront_branches', { p_storefront_id: storefrontId }).then(({ data }) => { if (live) setList(safeBranches(data)); }, () => undefined);
    return () => { live = false; };
  }, [storefrontId]);
  if (pathname !== '/' || list.length === 0) return null;
  return (
    <section className="sf-branches">
      <h2>Hamari doosri branch</h2>
      <ul>
        {list.map((b) => (
          <li key={b.url}>
            <a href={b.url}>{b.name}</a>
            {b.address && <span>{b.address}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
