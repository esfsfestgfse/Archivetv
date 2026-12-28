// Private, temporary Wrangler preview only. There is no route into the app,
// live session storage, queue, service binding or shared edge cache.
import * as after from './candidate/realsignal_api_v2_worker.js';
import * as before from './baseline/realsignal_api_v2_worker.js';
import memory from './candidate/scripts/ia-storage-test-helper.js';

async function run(api, db, channel) {
  const tasks = [];
  let snapshot;
  const ctx = { waitUntil: p => tasks.push(p) };
  const env = {
    realsignal_catalog: db,
    ROTATION: { getByName: () => new api.SessionRotation(memory.rotationContext(), {}) },
    testCache: { default: {
      async match() { return snapshot && Response.json(snapshot); },
      async put(_, r) { snapshot = await r.json(); },
    } },
  };
  const req = new Request('https://canary.invalid/api/v3/ia/queue');
  const body = { channel, count: 3, sessionId: 'isolated-probe', serverCatalog: true,
    preparedStart: true, iaRepair: true, archiveProgramIdentity: true, mediaTypes: ['movies'] };
  api.shallowCatalogRefreshCache.clear();
  const start = Date.now();
  const cold = await api.handlePreparedIaStart(req, env, ctx, 'probe', body);
  const ms = Date.now() - start;
  await Promise.all(tasks);
  const warm = await api.handlePreparedIaStart(req, env, ctx, 'probe', body);
  const ids = snapshot?.items.map(p => p.id).sort() || [];
  const ready = async r => r ? new Set((await r.json()).items.map(p => p.id)).size : 0;
  return { ids, ms, cold: await ready(cold), warm: await ready(warm) };
}

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (path === '/ready') return new Response('ready');
    if (req.method !== 'POST' || !/^\/(10|11|150)$/.test(path)) return new Response(null, { status: 404 });
    const channel = path.slice(1);
    const pages = new Map();
    let reads = 0, io = 0, fresh = 0;
    // Both builds see identical D1 rows, including identical last-served order.
    // Reject any query except the fixed bounded Archive window.
    const db = { prepare(sql) {
      if (!/^\s*WITH catalog_rows AS \(/i.test(sql) || !/LIMIT \? OFFSET \?\s*$/.test(sql)
        || /;|\b(INSERT|REPLACE|UPDATE|DELETE|CREATE|ALTER|PRAGMA|DROP|ATTACH|DETACH|RETURNING)\b/i.test(sql))
        throw Error('Unexpected SQL');
      return { bind(...args) {
        if (args.length !== 6 || args[0] !== channel || args[4] !== 512 || ![0,512,1024,1536].includes(args[5])) throw Error('Unexpected bindings');
        return { async all() {
          reads++;
          const key = sql.replace(/\s+/g, ' ') + args[5];
          if (!pages.has(key)) {
            if (pages.size >= 4) throw Error('Unexpected extra read');
            const start = Date.now();
            const result = await env.CATALOG.prepare(sql).bind(...args).all();
            io += Date.now() - start;
            pages.set(key, result.results);
            fresh += result.results.filter(r => r.qualification_rank === 0).length;
          }
          return { results: pages.get(key) };
        } };
      } };
    } };
    // Only the candidate is timed against the live database. Replay the
    // identical query result to the baseline for inventory parity only.
    const a = await run(after, db, channel);
    const b = await run(before, db, channel);
    return Response.json({ channel, rows: [...pages.values()].reduce((n, p) => n+p.length, 0), pages: pages.size, fresh, reads, io, ms: a.ms,
      baseline: b.ids.length, candidate: a.ids.length, parity: JSON.stringify(a.ids) === JSON.stringify(b.ids),
      cold: a.cold, warm: a.warm, baselineWarm: b.warm }, { headers: { 'cache-control': 'no-store' } });
  },
};
