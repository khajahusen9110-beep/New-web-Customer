import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { build } from 'esbuild';
import postcss from 'postcss';
import type { Plugin } from 'vite';

const CSS_ID = 'virtual:storefront-base.css';
const APP = 'src/SndmartApp.tsx';
const SITE = 'src/storefront/StorefrontApp.tsx';

/** the settings early.ts reads (all of them are public) */
const HEAD_ENV = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_STOREFRONT_BASE_DOMAIN', 'VITE_CUSTOM_DOMAIN_STOREFRONTS', 'VITE_SITE_URL'];

/** Every word in the code a vendor's website can load: the class names it uses are among them. */
function wordsOf(entry: string, watch: (f: string) => void): Set<string> {
  const words = new Set<string>();
  const seen = new Set<string>();
  const walk = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    watch(file);
    const code = readFileSync(file, 'utf8');
    for (const w of code.match(/[A-Za-z][\w-]*/g) ?? []) words.add(w);
    for (const m of code.matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g)) {
      if (m[1].endsWith('.css')) continue;
      for (const ext of ['.ts', '.tsx', '']) {
        const f = resolve(dirname(file), m[1] + ext);
        try {
          readFileSync(f);
        } catch {
          continue;
        }
        walk(f);
        break;
      }
    }
  };
  walk(entry);
  return words;
}

/** Only the rules of styles.css that a vendor's website can use (it needs about a fifth of the Sndmart app's styles). */
export function baseCss(css: string, words: Set<string>): string {
  const root = postcss.parse(css);
  root.walkRules((rule) => {
    if (rule.parent?.type === 'atrule' && /keyframes$/.test((rule.parent as postcss.AtRule).name)) return;
    const keep = rule.selectors.filter((s) => [...s.matchAll(/\.(-?[A-Za-z][\w-]*)/g)].every((m) => words.has(m[1])));
    if (keep.length === 0) rule.remove();
    else if (keep.length < rule.selectors.length) rule.selectors = keep;
  });
  const text = root.toString();
  root.walkAtRules((a) => {
    if (/keyframes$/.test(a.name) ? !new RegExp(`animation(-name)?:[^;}]*\\b${a.params}\\b`).test(text) : a.nodes?.length === 0) a.remove();
  });
  return root.toString();
}

/**
 * Splits one build into two fast sites: the Sndmart app and the vendors' own websites.
 *  - virtual:storefront-base.css: the shared styles a vendor's website needs
 *  - a small script in the page's head (src/storefront/early.ts) that starts the right download, and the website's data, at once
 *  - sf-config.json for the Worker (worker/index.ts): the public address and key of the database
 */
export function storefront(env: Record<string, string>): Plugin {
  let root = '.';
  return {
    name: 'sndmart-storefront',
    configResolved(c) {
      root = c.root;
    },
    resolveId: (id) => (id === CSS_ID ? '\0' + CSS_ID : undefined),
    load(id) {
      if (id !== '\0' + CSS_ID) return;
      const styles = resolve(root, 'src/styles.css');
      this.addWatchFile(styles);
      return baseCss(readFileSync(styles, 'utf8'), wordsOf(resolve(root, SITE), (f) => this.addWatchFile(f)));
    },
    transformIndexHtml: {
      order: 'post',
      async handler(html, { bundle }) {
        const files = (entry: string): string[] => {
          const out = new Set<string>();
          const add = (name: string) => {
            const chunk = bundle?.[name];
            if (chunk?.type !== 'chunk' || out.has(`/${name}`)) return;
            out.add(`/${name}`);
            chunk.viteMetadata?.importedCss.forEach((f) => out.add(`/${f}`));
            chunk.imports.forEach(add);
          };
          for (const chunk of Object.values(bundle ?? {})) if (chunk.type === 'chunk' && chunk.facadeModuleId === resolve(root, entry)) add(chunk.fileName);
          // what the page itself loads already
          return [...out].filter((f) => !html.includes(`"${f}"`));
        };
        const early = await build({
          entryPoints: [resolve(root, 'src/storefront/early.ts')],
          bundle: true, write: false, minify: true, format: 'iife', target: 'es2020',
          define: {
            __EARLY_FILES__: JSON.stringify([files(SITE), files(APP)]),
            'import.meta.env': JSON.stringify(Object.fromEntries(HEAD_ENV.map((k) => [k, env[k]]))),
          },
        });
        const script = early.outputFiles[0].text.trim().replace(/<\/script/g, '<\\/script');
        return html
          .replace('</title>', () => '</title>\n    <style>.sf-site #root > main { display: none; }</style>')
          .replace('</head>', () => `  <script>${script}</script>\n  </head>`);
      },
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'sf-config.json', source: JSON.stringify({ url: (env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, ''), key: (env.VITE_SUPABASE_ANON_KEY ?? '').trim() }) });
    },
  };
}
