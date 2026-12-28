import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { deliveredByText, useStorefront } from './StorefrontApp';
import { tableLink, tablesFromHash } from './tableInfo';

/** QR cards for the tables, six on an A4 page (the vendor app's "Print QR codes" opens this page with the tables in the link). */
function TableCards({ tables }: { tables: { name: string; code: string }[] }) {
  const sf = useStorefront();
  const [codes, setCodes] = useState<Record<string, string>>({});
  useEffect(() => {
    const home = sf.home_url ?? sf.url;
    Promise.all(tables.map(async (t) => [t.code, await QRCode.toDataURL(tableLink(home, t.code), { width: 480, margin: 1, errorCorrectionLevel: 'M' })] as const))
      .then((l) => setCodes(Object.fromEntries(l)))
      .catch(() => undefined);
  }, [sf, tables]);
  return (
    <div className="sf-qr-page">
      <div className="sf-noprint sf-qr-top">
        <p>
          {tables.length} table {tables.length === 1 ? 'card' : 'cards'}. Print them, cut them out and put one on each table.
        </p>
        <button className="sf-btn" disabled={Object.keys(codes).length === 0} onClick={() => window.print()}>
          Print
        </button>
      </div>
      <div className="sf-qr-cards">
        {tables.map((t) => (
          <div key={t.code} className="sf-qr-card">
            <b className="sf-qr-shop">{sf.vendor.name}</b>
            <span className="sf-qr-table">{t.name}</span>
            {codes[t.code] ? <img src={codes[t.code]} alt={`QR code for ${t.name}`} /> : <div className="sf-qr-blank" />}
            <b>Scan to see the menu and order</b>
            <span>We bring it to your table</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A printable A4 poster with the website's QR code (the vendor app's "QR poster" button opens this page). */
export default function PosterPage() {
  const sf = useStorefront();
  const [qr, setQr] = useState<string | null>(null);
  const [tables] = useState(() => tablesFromHash(window.location.hash));
  useEffect(() => {
    // ?s=qr lets the vendor see how many people scanned the poster
    QRCode.toDataURL(`${sf.url.replace(/\/$/, '')}/?s=qr`, { width: 720, margin: 1, errorCorrectionLevel: 'M' }).then(setQr).catch(() => setQr(null));
  }, [sf.url]);
  if (tables.length > 0) return <TableCards tables={tables} />;
  return (
    <div className="sf-poster">
      {sf.vendor.logo_url && <img src={sf.vendor.logo_url} alt="" className="sf-poster-logo" />}
      <h1>{sf.vendor.name}</h1>
      <p className="sf-poster-lead">Scan to order directly from us</p>
      {qr ? <img src={qr} alt={`QR code for ${sf.url}`} className="sf-poster-qr" /> : <div className="sf-poster-qr" />}
      <p className="sf-poster-url">{sf.url.replace(/^https?:\/\//, '')}</p>
      <p className="sf-poster-note">Direct rates • {deliveredByText(sf).replace(/\.$/, '')}</p>
      <button className="sf-btn sf-noprint" onClick={() => window.print()}>
        Print poster
      </button>
    </div>
  );
}
