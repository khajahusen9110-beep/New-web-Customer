// Works out every colour of a website from the four the vendor picks, so that text stays readable on any template,
// light or dark. No template needs its own colour rules in the CSS.

export interface ThemeInput { primary?: string; accent?: string; background?: string; text?: string }
export interface Theme {
  primary: string;
  onPrimary: string;
  /** the main colour when it is used as text or as a border on the page */
  primaryText: string;
  accent: string;
  background: string;
  text: string;
  muted: string;
  /** cards, the header, inputs */
  surface: string;
  line: string;
  dark: boolean;
}

const HEX = /^#[0-9a-f]{6}$/i;
const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const hex = (c: number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/** share = how much of b is mixed into a (0 to 1) */
export function mix(a: string, b: string, share: number): string {
  const [x, y] = [rgb(a), rgb(b)];
  return hex(x.map((v, i) => v + (y[i] - v) * share));
}

function luminance(c: string): number {
  const [r, g, b] = rgb(c).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast, 1 (same colour) to 21 (black on white). 4.5 is needed for normal text. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const best = (on: string, options: string[]) => options.reduce((a, b) => (contrast(b, on) > contrast(a, on) ? b : a));

export function buildTheme(input: ThemeInput | null | undefined, fallbackPrimary?: string): Theme {
  const pick = (v: string | undefined, d: string) => (v && HEX.test(v) ? v.toLowerCase() : d);
  const background = pick(input?.background, '#fafafa');
  const wantedPrimary = pick(input?.primary, pick(fallbackPrimary, '#e23744'));
  // buttons in (nearly) the colour of the page cannot be seen: the second colour takes over, else the opposite of the page
  const seen = (c: string) => contrast(c, background) >= 1.5;
  const primary = seen(wantedPrimary) ? wantedPrimary : seen(pick(input?.accent, background)) ? pick(input?.accent, background) : best(background, ['#111827', '#f8fafc']);
  const wanted = pick(input?.text, luminance(background) < 0.35 ? '#f8fafc' : '#1e293b');
  const text = contrast(wanted, background) >= 4.5 ? wanted : best(background, ['#111827', '#ffffff', '#000000']);
  // light text = a dark website: cards are a little lighter than the page, unless that would make the text hard to read
  const dark = luminance(text) > luminance(background);
  const lighter = mix(background, '#ffffff', 0.08);
  const surface = !dark ? '#ffffff' : contrast(text, lighter) >= 4.5 ? lighter : mix(background, '#000000', 0.15);
  const readable = (c: string, min: number) => contrast(c, background) >= min && contrast(c, surface) >= min;
  // the softest grey that can still be read
  let muted = text;
  for (const share of [0.45, 0.4, 0.35, 0.3, 0.2, 0.1]) {
    const m = mix(text, background, share);
    if (readable(m, 4.5)) {
      muted = m;
      break;
    }
  }
  return {
    primary,
    onPrimary: contrast('#ffffff', primary) >= 3 ? '#ffffff' : best(primary, ['#ffffff', '#111111']),
    primaryText: readable(primary, 3) ? primary : text,
    accent: pick(input?.accent, '#16a34a'),
    background,
    text,
    muted,
    surface,
    line: mix(background, text, dark ? 0.2 : 0.12),
    dark,
  };
}
