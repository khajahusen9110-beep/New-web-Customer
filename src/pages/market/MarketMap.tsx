// OpenStreetMap with pins for the Marketplace (one post's area, or every post on the city map).
// Loaded only on the pages that show a map.
import { useEffect } from 'react';
import L from 'leaflet';
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

L.Icon.Default.mergeOptions({ iconUrl: markerIcon, iconRetinaUrl: markerIcon2x, shadowUrl: markerShadow });

export interface MapPin { id: string; lat: number; lng: number; title: string; snippet: string; featured: boolean }

function Fit({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 1) map.setView(points[0], 15);
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [40, 40] });
  }, [points, map]);
  return null;
}

export default function MarketMap({ center, pins, height = 220, area, onOpen }: {
  center: [number, number]; pins: MapPin[]; height?: number | string;
  /** Draw a soft circle (about 500 m) in place of an exact pin. */
  area?: boolean;
  onOpen?: (id: string) => void;
}) {
  const points = pins.map((p) => [p.lat, p.lng] as [number, number]);
  return (
    <div className="map-box" style={{ height, borderRadius: 12, overflow: 'hidden' }}>
      <MapContainer center={center} zoom={15} scrollWheelZoom={false} style={{ height: '100%', width: '100%' }}>
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' />
        {area
          ? pins.map((p) => <Circle key={p.id} center={[p.lat, p.lng]} radius={500} pathOptions={{ color: '#6236d9', fillColor: '#6236d9', fillOpacity: 0.15 }} />)
          : pins.map((p) => (
              <Marker key={p.id} position={[p.lat, p.lng]}>
                <Popup>
                  <b>{p.title}</b>
                  <br />
                  {p.featured ? '⭐ ' : ''}{p.snippet}
                  {onOpen && (<><br /><button className="mk-btn text compact" onClick={() => onOpen(p.id)}>Open post</button></>)}
                </Popup>
              </Marker>
            ))}
        {!area && points.length > 0 && <Fit points={points} />}
      </MapContainer>
    </div>
  );
}
