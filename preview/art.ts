// Original placeholder food pictures for the screenshot preview only (drawn here as SVG).
type Kind = 'biryani' | 'curry' | 'thali' | 'noodles' | 'pizza' | 'burger' | 'dosa' | 'rolls' | 'dessert' | 'paneer' | 'idli' | 'kebab';

const stripes = (id: string) =>
  `<pattern id="${id}" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="13" height="26" fill="#fff" opacity="0.06"/></pattern>`;

function plate(inner: string) {
  return `<circle cx="210" cy="132" r="92" fill="#000" opacity="0.18"/><circle cx="200" cy="122" r="92" fill="#f4f4f6"/><circle cx="200" cy="122" r="74" fill="none" stroke="#e1e1e6" stroke-width="3"/>${inner}`;
}

const FOOD: Record<Kind, string> = {
  biryani: plate(`<circle cx="200" cy="122" r="66" fill="#e9b949"/>${Array.from({ length: 34 }, (_, i) => `<ellipse cx="${150 + ((i * 37) % 100)}" cy="${80 + ((i * 53) % 84)}" rx="5" ry="1.8" fill="#fff6d6" transform="rotate(${(i * 47) % 180} ${150 + ((i * 37) % 100)} ${80 + ((i * 53) % 84)})"/>`).join('')}<circle cx="190" cy="118" r="13" fill="#8a3b12"/><circle cx="212" cy="132" r="12" fill="#9c4416"/><circle cx="206" cy="108" r="10" fill="#7a3210"/>${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${160 + i * 15}" cy="${100 + ((i * 29) % 50)}" r="3" fill="#3c9a3c"/>`).join('')}<path d="M236 64 q22 -6 30 10 q-18 6 -30 -10z" fill="#f6d33b"/>`),
  curry: plate(`<circle cx="200" cy="122" r="66" fill="#c2410c"/><circle cx="200" cy="122" r="56" fill="#ea7a1a"/>${[0, 1, 2, 3, 4].map((i) => `<rect x="${172 + ((i * 23) % 50)}" y="${98 + ((i * 17) % 44)}" width="13" height="13" rx="3" fill="#fff4e0" transform="rotate(${i * 21} ${178 + ((i * 23) % 50)} ${104 + ((i * 17) % 44)})"/>`).join('')}<path d="M178 92 q10 -12 22 -2" stroke="#fff" stroke-width="4" fill="none" opacity="0.5"/><circle cx="226" cy="140" r="4" fill="#2f8f2f"/><circle cx="182" cy="146" r="4" fill="#2f8f2f"/>`),
  thali: plate(`${[
    [200, 78, '#e8892b'],
    [244, 104, '#f3d36b'],
    [244, 146, '#7cb342'],
    [200, 168, '#b3261e'],
    [156, 146, '#f5efe0'],
    [156, 104, '#c47a2c'],
  ].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="20" fill="#fff" stroke="#d9d9de" stroke-width="3"/><circle cx="${x}" cy="${y}" r="15" fill="${c}"/>`).join('')}<circle cx="200" cy="124" r="20" fill="#fff7e6"/>`),
  noodles: plate(`<circle cx="200" cy="122" r="66" fill="#b91c1c"/><circle cx="200" cy="122" r="58" fill="#f0b541"/>${Array.from({ length: 9 }, (_, i) => `<path d="M148 ${90 + i * 8} q13 -9 26 0 t26 0 t26 0 t26 0" stroke="#d98e1e" stroke-width="3" fill="none"/>`).join('')}<circle cx="214" cy="110" r="5" fill="#d33"/><rect x="176" y="126" width="16" height="6" rx="2" fill="#4caf50"/>`),
  pizza: `<circle cx="210" cy="132" r="92" fill="#000" opacity="0.18"/><circle cx="200" cy="122" r="90" fill="#d68b2e"/><circle cx="200" cy="122" r="78" fill="#f6c453"/>${[
    [170, 96],
    [226, 92],
    [240, 140],
    [190, 160],
    [160, 136],
    [204, 122],
  ].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="12" fill="#c0392b"/>`).join('')}${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${158 + ((i * 41) % 90)}" y="${86 + ((i * 29) % 80)}" width="10" height="4" rx="2" fill="#2e7d32"/>`).join('')}<path d="M200 122 L200 32 M200 122 L278 167 M200 122 L122 167" stroke="#e9a93c" stroke-width="3"/>`,
  burger: `<ellipse cx="210" cy="196" rx="96" ry="14" fill="#000" opacity="0.16"/><path d="M118 112 q82 -96 164 0z" fill="#e0a04a"/>${[0, 1, 2, 3, 4, 5].map((i) => `<ellipse cx="${150 + i * 20}" cy="${84 + (i % 2) * 8}" rx="4" ry="2" fill="#fff5d8"/>`).join('')}<path d="M110 118 h180 l-12 12 h-156z" fill="#4caf50"/><rect x="112" y="128" width="176" height="20" rx="8" fill="#7b3f1d"/><path d="M116 148 h168 l-10 10 h-148z" fill="#f4c430"/><path d="M118 158 h164 q0 30 -82 30 q-82 0 -82 -30z" fill="#d99441"/>`,
  dosa: `<ellipse cx="208" cy="134" rx="150" ry="62" fill="#000" opacity="0.16"/><ellipse cx="200" cy="124" rx="150" ry="62" fill="#f4f4f6"/><path d="M70 124 q130 -70 260 0 q-130 50 -260 0z" fill="#e0a23a"/><path d="M90 124 q110 -52 220 0" stroke="#c9822a" stroke-width="3" fill="none"/><circle cx="120" cy="176" r="18" fill="#fff" stroke="#ddd" stroke-width="2"/><circle cx="120" cy="176" r="13" fill="#f5f0e1"/><circle cx="168" cy="184" r="18" fill="#fff" stroke="#ddd" stroke-width="2"/><circle cx="168" cy="184" r="13" fill="#e2702a"/>`,
  rolls: plate(`${[0, 1, 2].map((i) => `<g transform="rotate(${-25 + i * 6} ${170 + i * 30} 122)"><rect x="${158 + i * 30}" y="70" width="26" height="104" rx="13" fill="#d9a066"/><rect x="${162 + i * 30}" y="76" width="18" height="16" rx="6" fill="#4caf50"/><rect x="${162 + i * 30}" y="90" width="18" height="10" rx="4" fill="#c0392b"/></g>`).join('')}`),
  dessert: plate(`<path d="M150 140 L250 140 L250 112 L150 96 z" fill="#fbcfe8"/><path d="M150 96 L250 112 L250 104 L150 88z" fill="#f472b6"/><rect x="150" y="118" width="100" height="6" fill="#7c2d12"/><circle cx="232" cy="96" r="7" fill="#dc2626"/>`),
  paneer: plate(`<circle cx="200" cy="122" r="66" fill="#b45309"/><circle cx="200" cy="122" r="58" fill="#f59e0b"/>${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${164 + ((i * 29) % 60)}" y="${94 + ((i * 19) % 52)}" width="18" height="18" rx="3" fill="#fffbeb" stroke="#f3d9a4"/>`).join('')}<circle cx="190" cy="104" r="4" fill="#15803d"/><circle cx="230" cy="138" r="4" fill="#15803d"/>`),
  idli: plate(`${[
    [176, 104],
    [224, 104],
    [200, 146],
  ].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="26" ry="18" fill="#fffdf5" stroke="#e8e2cf" stroke-width="3"/>`).join('')}<circle cx="246" cy="152" r="14" fill="#e2702a"/>`),
  kebab: plate(`${[0, 1].map((i) => `<g transform="rotate(${-20 + i * 30} 200 122)"><rect x="110" y="${116 + i * 4}" width="180" height="5" fill="#9ca3af"/>${[0, 1, 2, 3, 4].map((j) => `<rect x="${126 + j * 30}" y="${104 + i * 4}" width="24" height="28" rx="8" fill="${j % 2 ? '#7c2d12' : '#a16207'}"/>`).join('')}</g>`).join('')}<circle cx="240" cy="166" r="7" fill="#65a30d"/>`),
};

/** A picture of a dish on a coloured background, as a data URL. */
export function foodArt(kind: Kind, from: string, to: string): string {
  const id = `s${kind}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 244" width="800" height="488"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>${stripes(id)}</defs><rect width="400" height="244" fill="url(#g)"/><rect width="400" height="244" fill="url(#${id})"/>${FOOD[kind]}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Round dish picture for the "What's on your mind?" circles. */
export function dishCircle(kind: Kind, bg: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 -20 380 284" width="240" height="240"><rect x="10" y="-20" width="380" height="284" fill="${bg}"/>${FOOD[kind]}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export type { Kind };
