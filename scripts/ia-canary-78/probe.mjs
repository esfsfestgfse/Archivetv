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
    async function measure(api, optimized) {
      let rows=0, pages=0, fresh=0, verified=0, latest=0, io=0;
      const db = { prepare(sql) {
        if (!/^\s*WITH catalog_rows AS \(/i.test(sql) || !/LIMIT \? OFFSET \?\s*$/.test(sql)
          || /;|\b(INSERT|REPLACE|UPDATE|DELETE|CREATE|ALTER|PRAGMA|DROP|ATTACH|DETACH|RETURNING)\b/i.test(sql))
          throw Error('Unexpected SQL');
        return { bind(...args) {
          if (args.length !== (optimized ? 8 : 6) || args[0] !== channel || args.at(-2) !== 512 ||
              args.at(-1) !== pages*512 || pages >= 4) throw Error('Unexpected bindings');
          return { async all() {
            pages++;
            const start = Date.now();
            const result = await env.CATALOG.prepare(sql).bind(...args).all();
            io += Date.now() - start;
            rows += result.results.length;
            for (const row of result.results) {
              const meta=JSON.parse(row.safe_metadata || '{}');
              if (meta?.verification !== 'transport') continue;
              verified++;
              latest = Math.max(latest, Number(meta.verifiedAt)||0);
              if (Number(meta.verifiedAt)>=args[1] && Number(meta.verifiedAt)<=args[2]) fresh++;
            }
            return result;
          } };
        } };
      } };
      const {ids,ms,cold,warm}=await run(api, db, channel);
      const ageHours = latest ? Math.floor((Date.now()-latest)/3600000) : null;
      return {ids,stats:{pages,rows,verified,fresh,ageHours,io,ms,depth:ids.length,cold,warm}};
    }
    // Independent read-only queries because the new predicate runs on D1.
    const a=await measure(after,true);
    const b=await measure(before,false);
    return Response.json({channel,parity:JSON.stringify(a.ids)===JSON.stringify(b.ids),
      candidate:a.stats,baseline:b.stats},{headers:{'cache-control':'no-store'}});
  },
};
