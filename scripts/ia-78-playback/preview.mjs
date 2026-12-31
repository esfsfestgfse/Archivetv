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
// The test rotation binding lives only in memory. Separate preview HTTP
// requests can land on different isolates, losing a granted reservation.
// Keep one connection per test viewer. The app and API still process the
// original POST requests, including concurrent refills and acknowledgements.
async function handle(request, ctx) {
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

export default {
  async fetch(request, _, ctx) {
    const url=new URL(request.url);
    if(url.pathname!=='/viewer'||request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return handle(request,ctx);
    const [client,server]=Object.values(new WebSocketPair());
    server.accept();
    server.addEventListener('message',async event=>{
      try{
        const {seq,path,body}=JSON.parse(event.data);
        if(!Number.isSafeInteger(seq)||!['/api/v3/ia/queue','/api/v3/ia/playback'].includes(path)||
            typeof body!=='string'||body.length>262144)throw Error('Invalid probe');
        const result=await handle(new Request(url.origin+path,{method:'POST',headers:{'content-type':'application/json'},body}),ctx);
        const headers={};
        for(const key of ['x-rs-preview','x-rs-test-instance','x-realsignal-source'])if(result.headers.has(key))headers[key]=result.headers.get(key);
        server.send(JSON.stringify({seq,status:result.status,headers,body:await result.text()}));
      }catch{server.close(1011,'Preview request failed');}
    });
    return new Response(null,{status:101,webSocket:client});
  }
};
