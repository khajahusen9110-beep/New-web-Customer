// The small server part of the website, only for /api/... (every other address is a plain file and never comes here, see wrangler.jsonc).
// It answers what every visitor of a vendor's website sees alike (menu, offers) from Cloudflare's own memory near the visitor. During a busy
// dinner the database is asked about twice a minute per website, however many people look at the menu.
//   fresh for 30 seconds; up to 2 minutes old answers are still sent while a new one is fetched in the background
// Orders, tables, logins and payments never pass here, and prices are worked out again at the checkout.

const FRESH_MS = 30_000;
const KEEP_S = 120;
/** an address without a website is asked again soon: it may just be going live */
const NONE_S = 10;

export interface Env { ASSETS: { fetch: (req: Request) => Promise<Response> } }
interface Ctx { waitUntil: (p: Promise<unknown>) => void }
interface Db { url: string; key: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HOST = /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/;
const SIZES = new Set(['60', '120', '180', '5000']);

/** The database function behind an address, or null. Only these two, and only with clean values, so nobody can fill the memory with rubbish. */
export function readsFrom(path: string, q: URLSearchParams): string | null {
  if (path === '/api/open') {
    const host = q.get('host')?.toLowerCase() ?? '';
    return HOST.test(host) ? `storefront_open?${new URLSearchParams({ p_host: host })}` : null;
  }
  if (path === '/api/menu') {
    const id = q.get('id')?.toLowerCase() ?? '';
    const from = q.get('from') ?? '0';
    const size = q.get('size') ?? '60';
    return UUID.test(id) && /^\d{1,5}$/.test(from) && SIZES.has(size) ? `storefront_menu?${new URLSearchParams({ p_storefront_id: id, p_from: String(Number(from)), p_size: size })}` : null;
  }
  return null;
}

const reply = (body: string, status: number) =>
  new Response(body, { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

let db: Promise<Db> | null = null;
/** The address and the public key of the database: the same ones the website's code has, written next to it by the build. */
async function database(env: Env, origin: string): Promise<Db> {
  db ??= env.ASSETS.fetch(new Request(`${origin}/sf-config.json`)).then((r) => r.json() as Promise<Db>);
  try {
    return await db;
  } catch (e) {
    db = null;
    throw e;
  }
}

export default {
  async fetch(req: Request, env: Env, ctx: Ctx): Promise<Response> {
    if (req.method !== 'GET') return reply('{"error":"Not allowed"}', 405);
    const url = new URL(req.url);
    const reads = readsFrom(url.pathname, url.searchParams);
    if (!reads) return reply('{"error":"Not found"}', 404);
    const cache = (caches as unknown as { default: Cache }).default;
    const name = new Request(`${url.origin}/api/${reads}`);

    const fetchNew = async (): Promise<string | null> => {
      const { url: base, key } = await database(env, url.origin);
      const r = await fetch(`${base}/rest/v1/rpc/${reads}`, { headers: { apikey: key } });
      if (!r.ok) return null;
      const body = await r.text();
      const keep = body === 'null' ? NONE_S : KEEP_S;
      ctx.waitUntil(cache.put(name, new Response(body, { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${keep}`, 'x-at': String(Date.now()) } })));
      return body;
    };

    const kept = await cache.match(name);
    if (kept) {
      if (Date.now() - Number(kept.headers.get('x-at')) > FRESH_MS) ctx.waitUntil(fetchNew().catch(() => null));
      return reply(await kept.text(), 200);
    }
    const body = await fetchNew().catch(() => null);
    // the page then asks the database itself
    return body === null ? reply('{"error":"Not available"}', 502) : reply(body, 200);
  },
};
