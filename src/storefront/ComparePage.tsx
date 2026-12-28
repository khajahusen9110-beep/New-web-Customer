import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CenterSpinner } from '../components/ui';
import { rupees } from './format';
import { compareRows, useCompare } from './compare';
import { ratingText, useExtras } from './marketing';
import { useMenu } from './menuStore';
import { CartBar, SfHeader, SfPage, usePreviewToken, useStorefront } from './StorefrontApp';

/** Up to 3 products side by side. */
export default function ComparePage() {
  const sf = useStorefront();
  const { menu } = useMenu(sf.id, usePreviewToken());
  const ids = useCompare((c) => c.ids);
  const toggle = useCompare((c) => c.toggle);
  const clear = useCompare((c) => c.clear);
  const ratings = useExtras((x) => x.extras.ratings);
  const items = useMemo(() => {
    const all = (menu ?? []).flatMap((c) => c.items);
    return ids.map((id) => all.find((i) => i.id === id)).filter((i): i is NonNullable<typeof i> => !!i);
  }, [menu, ids]);
  const rows = useMemo(() => compareRows(items, (n) => rupees(n, 2), (id) => ratingText(ratings[id])), [items, ratings]);
  return (
    <>
      <SfHeader title="Compare" back="/" />
      <SfPage wide>
        {!menu ? <CenterSpinner /> : items.length < 2 ? (
          <div className="sf-empty-inline">
            <p>Compare karne ke liye kam se kam 2 products chunein.</p>
            <Link to="/">Products dekhein</Link>
          </div>
        ) : (
          <div className="sf-compare-wrap">
            <table className="sf-compare">
              <thead>
                <tr>
                  <th />
                  {items.map((i) => (
                    <th key={i.id}>
                      {i.image_url && <img src={i.image_url} alt="" />}
                      <Link to={`/item/${i.id}`}>{i.name}</Link>
                      <button className="sf-link" onClick={() => toggle(i.id)}>Hatayein</button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.label}>
                    <th scope="row">{r.label}</th>
                    {r.values.map((v, n) => <td key={n}>{v || '-'}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="sf-link" onClick={clear}>Sab hatayein</button>
          </div>
        )}
      </SfPage>
      <CartBar />
    </>
  );
}

/** "Compare" on a product of a shop. */
export function CompareToggle({ id }: { id: string }) {
  const on = useCompare((c) => c.ids.includes(id));
  const toggle = useCompare((c) => c.toggle);
  return (
    <button className={`sf-compare-btn${on ? ' on' : ''}`} onClick={() => toggle(id)} aria-pressed={on}>
      {on ? '✓ Compare mein' : '+ Compare'}
    </button>
  );
}
