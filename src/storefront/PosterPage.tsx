import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { deliveredByText, useStorefront } from './StorefrontApp';

/** A printable A4 poster with the website's QR code (the vendor app's "QR poster" button opens this page). */
export default function PosterPage() {
  const sf = useStorefront();
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    // ?s=qr lets the vendor see how many people scanned the poster
    QRCode.toDataURL(`${sf.url.replace(/\/$/, '')}/?s=qr`, { width: 720, margin: 1, errorCorrectionLevel: 'M' }).then(setQr).catch(() => setQr(null));
  }, [sf.url]);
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
