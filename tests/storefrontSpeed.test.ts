import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { addPart, ALL, countOf, firstPart, knownItems, loadedCount, partSize, STEP, type MenuPart } from '../src/storefront/menuParts.ts';
import { orderPollMs } from '../src/storefront/poll.ts';
import worker, { readsFrom, type Env } from '../worker/index.ts';

const item = (id: string) => ({ id, name: id, variants: [] });
const first: MenuPart = {
  total: 6, from: 0, next: 2, has_offer: true, brands: ['A', 'B'], picks: [item('p5'), item('p1')],
  categories: [{ category_id: 'x', category: 'X', count: 3, items: [item('p1'), item('p2')] }, { category_id: 'y', category: 'Y', count: 2, items: [] }, { category: 'Menu', count: 1, items: [] }],
};

describe('a menu that comes in parts', () => {
  it('joins the parts in the shop’s order, nothing twice', () => {
    const d = firstPart(first);
    assert.deepEqual(knownItems(d).map((i) => i.id), ['p1', 'p2', 'p5']);
    const two = addPart(d, { total: 6, from: 2, next: 4, categories: [{ category_id: 'x', category: 'X', items: [item('p2'), item('p3')] }, { category_id: 'y', category: 'Y', items: [item('p4')] }] })!;
    assert.deepEqual(two.categories.map((c) => c.items.map((i) => i.id)), [['p1', 'p2', 'p3'], ['p4'], []]);
    assert.equal(two.categories[2], d.categories[2]); // untouched categories are not drawn again
    const all = addPart(two, { total: 6, from: 4, categories: [{ category_id: 'y', category: 'Y', items: [item('p5')] }, { category: 'Menu', items: [item('p6')] }] })!;
    assert.equal(all.next, null);
    assert.equal(loadedCount(all), 6);
    assert.deepEqual(knownItems(all).map((i) => i.id), ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
  });
  it('starts again when the shop changed its menu in between', () => {
    const d = firstPart(first);
    assert.equal(addPart(d, { total: 7, from: 2, categories: [] }), null);
    assert.equal(addPart(d, { total: 6, from: 3, categories: [] }), null);
    assert.equal(addPart(d, { total: 6, from: 2, categories: [{ category_id: 'new', category: 'New', items: [item('n')] }] }), null);
  });
  it('knows how many items a category has', () => {
    const d = firstPart(first);
    assert.deepEqual(d.categories.map(countOf), [3, 2, 1]);
  });
  it('asks for the next few, or for all the rest after a jump', () => {
    assert.equal(partSize(60, 100), STEP);
    assert.equal(partSize(60, 1300), ALL);
    assert.equal(partSize(60, Infinity), ALL);
  });
});

describe('how often an order page asks', () => {
  const o = (status: string, payment_status = 'pending', table_check: string | null = null) => ({ status, payment_status, table_check });
  it('soon, normal, slowly, never', () => {
    assert.equal(orderPollMs(undefined), 15_000);
    assert.equal(orderPollMs(o('pending', 'pending', 'waiting')), 5_000);
    assert.equal(orderPollMs(o('preparing')), 15_000);
    assert.equal(orderPollMs(o('delivered')), 60_000);
    assert.equal(orderPollMs(o('delivered', 'paid')), null);
    assert.equal(orderPollMs(o('rejected')), null);
    assert.equal(orderPollMs(o('cancelled', 'paid')), 60_000);
  });
});

describe('the server part (/api)', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  it('knows two questions and takes only clean values', () => {
    const q = (path: string, s: string) => readsFrom(path, new URLSearchParams(s));
    assert.equal(q('/api/open', 'host=Biryani-House.sndmart.in'), 'storefront_open?p_host=biryani-house.sndmart.in');
    assert.equal(q('/api/menu', `id=${id}&from=060&size=120&x=1`), `storefront_menu?p_storefront_id=${id}&p_from=60&p_size=120`);
    for (const [p, s] of [['/api/open', ''], ['/api/open', 'host=a b'], ['/api/open', 'host=a%26p_x%3D1'], ['/api/menu', 'id=1'], ['/api/menu', `id=${id}&size=61`], ['/api/menu', `id=${id}&from=-1`], ['/api/orders', ''], ['/api/', '']]) assert.equal(q(p, s), null);
  });
  it('asks the database once, then answers from its memory; an old answer is sent and renewed', async () => {
    const kept = new Map<string, Response>();
    let asked: string[] = [];
    let answer: string | null = '{"site":1}';
    const g = globalThis as unknown as { caches: unknown; fetch: unknown };
    const before = { caches: g.caches, fetch: g.fetch };
    const later: Promise<unknown>[] = [];
    g.caches = { default: { match: async (r: Request) => kept.get(r.url)?.clone(), put: async (r: Request, x: Response) => void kept.set(r.url, x) } };
    g.fetch = async (u: string, o: { headers: Record<string, string> }) => { asked.push(`${u} ${o.headers.apikey}`); return answer === null ? new Response('no', { status: 500 }) : new Response(answer); };
    const env: Env = { ASSETS: { fetch: async () => new Response('{"url":"https://db.test","key":"public"}') } };
    const get = async (path: string, method = 'GET') => {
      const r = await worker.fetch(new Request(`https://a.sndmart.in${path}`, { method }), env, { waitUntil: (p) => void later.push(p) });
      await Promise.all(later.splice(0));
      return `${r.status} ${await r.text()}`;
    };
    try {
      assert.equal(await get('/api/open?host=a.sndmart.in'), '200 {"site":1}');
      assert.equal(await get('/api/open?host=A.sndmart.in&utm=1'), '200 {"site":1}');
      assert.deepEqual(asked, ['https://db.test/rest/v1/rpc/storefront_open?p_host=a.sndmart.in public']);
      const [name] = kept.keys();
      kept.set(name, new Response('{"site":1}', { headers: { 'x-at': String(Date.now() - 40_000) } }));
      answer = '{"site":2}';
      assert.equal(await get('/api/open?host=a.sndmart.in'), '200 {"site":1}');
      assert.equal(await get('/api/open?host=a.sndmart.in'), '200 {"site":2}');
      assert.equal(asked.length, 2);
      answer = 'null';
      await get('/api/open?host=nobody.sndmart.in');
      assert.match([...kept].find(([k]) => k.includes('nobody'))![1].headers.get('cache-control')!, /max-age=10$/);
      answer = null; asked = [];
      assert.equal((await get(`/api/menu?id=${id}`)).slice(0, 3), '502');
      assert.equal(kept.size, 2);
      assert.equal((await get('/api/open?host=a.sndmart.in', 'POST')).slice(0, 3), '405');
      assert.equal((await get('/api/other')).slice(0, 3), '404');
    } finally {
      Object.assign(g, before);
    }
  });
});
