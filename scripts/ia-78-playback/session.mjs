// Runs in the CI job only. A local SQLite Durable Object survives changes
// of edge isolate. No production namespace, catalog, queue or API secret.
import api from './realsignal_api_v2_worker.js';
export { SessionRotation } from './realsignal_api_v2_worker.js';

const edge = 'http://127.0.0.1:8796';
const RELAY = { fetch(r) {
  if (new URL(r.url).pathname !== '/ia/queue') return Response.json({suppressed:true},{status:202});
  return fetch(new Request(edge + '/ia/queue', r));
}};
export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path === '/ready') {
      if (!env.ROTATION || await (await fetch(edge+'/ready')).text() !== 'relay') return new Response(null, {status:503});
      return new Response('screen');
    }
    if (request.method !== 'POST' || !/^\/api\/v3\/ia\/(queue|playback)$/.test(path))
      return new Response(null, { status:404 });
    const body = await request.clone().json();
    if (!['10','11'].includes(String(body.channel))) return new Response(null,{status:400});
    const result = await api.fetch(request, {RELAY,ROTATION:env.ROTATION},ctx);
    const headers = new Headers(result.headers);
    headers.set('x-rs-preview','7.8');
    return new Response(result.body,{status:result.status,headers});
  }
};
