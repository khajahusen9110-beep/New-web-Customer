import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTheme, contrast } from '../src/storefront/theme.ts';

const TEMPLATES = {
  classic: { text: '#1e293b', accent: '#16a34a', primary: '#e23744', background: '#ffffff' },
  modern: { text: '#0f172a', accent: '#f97316', primary: '#2563eb', background: '#f8fafc' },
  minimal: { text: '#111827', accent: '#059669', primary: '#111827', background: '#ffffff' },
  bold: { text: '#f8fafc', accent: '#f97316', primary: '#facc15', background: '#0f172a' },
  'daily-needs': { text: '#14532d', accent: '#f59e0b', primary: '#16a34a', background: '#f7fdf8' },
  showroom: { text: '#111827', accent: '#ec4899', primary: '#6366f1', background: '#ffffff' },
};

function assertReadable(name: string, t: ReturnType<typeof buildTheme>) {
  for (const on of [t.background, t.surface]) {
    assert.ok(contrast(t.text, on) >= 4.5, `${name}: text on ${on}`);
    assert.ok(contrast(t.muted, on) >= 4.5, `${name}: small text on ${on}`);
    assert.ok(contrast(t.primaryText, on) >= 3, `${name}: links on ${on}`);
  }
  assert.ok(contrast(t.onPrimary, t.primary) >= 3, `${name}: button text`);
}

test('every built-in template is readable', () => {
  for (const [name, colors] of Object.entries(TEMPLATES)) assertReadable(name, buildTheme(colors));
});

test('a poor choice of colours is still readable', () => {
  assertReadable('white on white', buildTheme({ text: '#ffffff', background: '#ffffff', primary: '#ffff00' }));
  assertReadable('black on black', buildTheme({ text: '#000000', background: '#000000', primary: '#000000' }));
  assertReadable('grey on grey', buildTheme({ text: '#888888', background: '#777777', primary: '#7f7f7f' }));
  assertReadable('dark red', buildTheme({ text: '#ff0000', background: '#7f1d1d', primary: '#dc2626' }));
});

test('dark backgrounds get dark cards, yellow buttons get dark text', () => {
  const t = buildTheme(TEMPLATES.bold);
  assert.equal(t.dark, true);
  assert.notEqual(t.surface, '#ffffff');
  assert.equal(t.onPrimary, '#111111');
});

test('bad or missing values fall back', () => {
  const t = buildTheme({ primary: 'red; background: url(x)', background: '#12' }, '#123456');
  assert.equal(t.primary, '#123456');
  assert.equal(t.background, '#fafafa');
  assert.equal(buildTheme(null).primary, '#e23744');
});

test('a main colour that is the colour of the page is replaced, so buttons can be seen', () => {
  assert.equal(buildTheme({ primary: '#111827', accent: '#facc15', background: '#0f172a', text: '#f8fafc' }).primary, '#facc15');
  assert.equal(buildTheme({ primary: '#ffffff', accent: '#fffffe', background: '#ffffff', text: '#111827' }).primary, '#111827');
  assert.equal(buildTheme({ primary: '#facc15', accent: '#111827', background: '#ffffff' }).primary, '#facc15');
});
