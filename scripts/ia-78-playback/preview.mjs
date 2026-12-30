// Staged at the root of a temporary Wrangler project, with no live bindings.
import api, { SessionRotation } from './realsignal_api_v2_worker.js';
import relay from './afterglow_ais_relay_worker.js';
import memory from './scripts/ia-storage-test-helper.js';

const kv = new Map(), sessions = new Map();
let previewInstance;
const ROTATION = { getByName(key) {
  if (!sessions.has(key)) sessions.set(key, new SessionRotation(memory.rotationContext(), {}));
  return sessions.get(key);
}};
const bindings = {
  REALSIGNAL_QUEUE: { get: async k => JSON.parse(kv.get(k) || 'null'), put: async (k,v) => kv.set(k,v) },
  IA_STATE_OWNER: ROTATION,
  // This probe never enqueues work on the public harvest queue.
  IA_HARVEST_QUEUE: { async send() {} },
};
export default {
  async fetch(request, _, ctx) {
    const path = new URL(request.url).pathname;
    if (path === '/ready') return new Response('screen');
    if (request.method !== 'POST' || !/^\/api\/v3\/ia\/(queue|playback)$/.test(path))
      return new Response(null, { status:404 });
    const body = await request.clone().json();
    if (!['10','11'].includes(String(body.channel))) return new Response(null,{status:400});
    const RELAY = { fetch(r) {
      if (new URL(r.url).pathname !== '/ia/queue') return Response.json({suppressed:true},{status:202});
      return relay.fetch(r, bindings, ctx);
    }};
    const result = await api.fetch(request, {RELAY,ROTATION},ctx);
    const headers = new Headers(result.headers);
    headers.set('x-rs-preview','7.8');
    // Real rotation state is durable. Flag a temporary test isolate reset
    // independently of a guide mismatch or an Archive transport failure.
    headers.set('x-rs-test-instance',previewInstance ||= crypto.randomUUID());
    return new Response(result.body, {status:result.status, headers});
  }
};
