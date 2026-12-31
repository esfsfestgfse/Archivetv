// Staged at the root of a temporary Wrangler project, with no live bindings.
import { SessionRotation } from './realsignal_api_v2_worker.js';
import relay from './afterglow_ais_relay_worker.js';
import memory from './scripts/ia-storage-test-helper.js';

const kv = new Map(), sessions = new Map();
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
// This remote preview handles only relay work. Durable viewer state belongs
// to the test runner, not the heap of a particular edge isolate.
export default {
  async fetch(request, _, ctx) {
    const path = new URL(request.url).pathname;
    if (path === '/ready') return new Response('relay');
    if (request.method !== 'POST' || path !== '/ia/queue') return new Response(null, {status:404});
    const body = await request.clone().json();
    if (!['10','11'].includes(String(body.channel))) return new Response(null,{status:400});
    return relay.fetch(request,bindings,ctx);
  }
};
