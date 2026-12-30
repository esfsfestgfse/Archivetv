const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
async function test(file) {
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8').replace(/\r\n/g, '\n');
  const request = source.slice(source.indexOf('async function iaQueueRequest('), source.indexOf('\nfunction warmIAQueue('));
  const local = source.slice(source.indexOf('async function iaLocalQueueFallback('), source.indexOf('async function iaQueueRequest('));
  const refill = source.slice(source.indexOf('async function refillIAQueue('), source.indexOf('\nfunction takeIAQueue('));
  const timers = [], item = {identifier:'on-genre', media:{url:'https://example.com/video.mp4'}};
  const s = {console, powered:true, IA_READY_TARGET:3, IA_RELAY_BASE:'https://example.com',
    fetch:async()=>{throw Error('timeout');}, withTO:p=>p, nlog(){},
    iaQueueQueries:()=>['genre'], iaQueueKey:()=> '12', iaQueueRotationFor:()=>0,
    iaProgramThemeTerms:()=>[], iaProgramDenyTerms:()=>[], iaQueueDiversity:()=>({}),
    iaProgramAllowed:()=>true, pickIA:async()=>item,
    iaReadyShelfRestore(){}, iaProgramInflight:{}, iaProgramQueues:{}, iaQueueRetries:{},
    iaProgramFailed:()=>false, iaPendingTooLong:()=>false, iaEmergencyItems:()=>[],
    warmIAQueue(){}, iaSeedEmergencyShelf(){}, iaReadyShelfSave(){}, gwrap:null,
    setTimeout(fn,ms){timers.push({fn,ms});}};
  vm.createContext(s); vm.runInContext(local+'\n'+request+'\n'+refill,s);
  const fallback = await vm.runInContext('iaQueueRequest({num:12},{},5)',s);
  assert.equal(fallback.localFallback,true, file+': fallback must be identified');
  assert.equal(fallback.partial,true, file+': local shelf needs background recovery');
  for(let i=0;i<4;i++) await vm.runInContext('refillIAQueue({num:12},{})',s);
  assert.deepEqual(timers.map(t=>t.ms),[5000,10000,20000],file+': bounded exponential recovery');
  assert.equal(s.iaProgramQueues['12'][0],item,'keep the usable fallback available');
  /* The preceding failure loop intentionally leaves retry timers behind. A
     real timer would settle its inflight promise before this success arrives;
     reset the VM fixture explicitly so this assertion exercises the success
     response rather than stale simulated work. */
  vm.runInContext("iaProgramInflight={};iaProgramQueues['12']=[];iaQueueRetries['12']=5;",s);
  s.iaQueueFetch=async()=>({items:[item],ready:5,candidates:5,rotation:0});
  await vm.runInContext('refillIAQueue({num:12},{})',s);
  assert.equal(s.iaQueueRetries['12'],0,'successful response resets backoff');
  // An overlapping/stale five-item response is not catalog exhaustion. The
  // API can already contain an unseen, resolved program beyond that shelf.
  const watched = {identifier:'already-skipped', media:{url:'https://example.com/seen.mp4'}};
  const unseen = {identifier:'unseen-episode', media:{url:'https://example.com/unseen.mp4'}};
  const unrelated = {identifier:'off-genre', media:{url:'https://example.com/unrelated.mp4'}};
  const pending = {identifier:'metadata-only'};
  s.iaViewerRecentIds=()=>[watched.identifier];
  s.iaProgramAllowed=it=>it.identifier!==unrelated.identifier && (it.identifier!==watched.identifier || it._freshnessFallback);
  s.iaQueueFetch=async()=>({items:[watched],candidateItems:[watched,pending,unrelated,unseen,unseen],ready:1,candidates:5,rotation:0});
  const deep = await vm.runInContext('iaQueueRequest({num:12},{},5)',s);
  assert.deepEqual(Array.from(deep,it=>it.identifier),[unseen.identifier],file+': use unseen playable catalog depth before repeating a skipped shelf');
  assert.equal(deep[0]._freshnessFallback,undefined,'unseen program is not an exhaustion fallback');
  s.iaQueueFetch=async()=>({items:[watched],candidateItems:[watched,pending,unrelated],ready:1,candidates:3,rotation:0});
  const exhausted = await vm.runInContext('iaQueueRequest({num:12},{},5)',s);
  assert.equal(exhausted[0].identifier,watched.identifier,'genuine ready-catalog exhaustion still has a recovery fallback');
  assert.equal(exhausted[0]._freshnessFallback,true);
  s.iaProgramAllowed=()=>true;
  s.iaQueueFetch=async()=>{throw Error('timeout');};
  await vm.runInContext('refillIAQueue({num:12},{})',s);
  assert.equal(timers.at(-1).ms,5000);
  const stale = {identifier:'stale-shelf', media:{url:'https://example.com/stale.mp4'}};
  const fresh = {identifier:'fresh-rotation', media:{url:'https://example.com/fresh.mp4'}};
  timers.length=0; s.iaProgramQueues['12']=[]; s.iaQueueRetries['12']=0; s.iaQueueRotationFor=()=>4;
  s.iaQueueFetch=async()=>({items:[stale],ready:5,candidates:5,fallback:true,stale:true,rotation:4});
  await vm.runInContext('refillIAQueue({num:12},{})',s);
  assert.equal(timers.at(-1).ms,5600,file+': temporary last-good shelf must schedule its fresh-rotation recheck after the edge window');
  s.iaQueueFetch=async()=>({items:[fresh],ready:5,candidates:5,rotation:4});
  await vm.runInContext('refillIAQueue({num:12},{})',s);
  assert.equal(s.iaProgramQueues['12'][0],fresh,file+': fresh rotation must replace—not append behind—the temporary shelf');
  assert.equal(s.iaQueueRetries['12'],0,file+': fresh rotation resets refresh retries');
  // Even when the relay always advertises more, stop repeating a partial
  // request. Superseded timers and old channels cannot restart the loop.
  timers.length=0;
  s.curNum=12;
  const partial={identifier:"still-playable",media:fresh.media};
  s.iaQueueRequest=async()=>Object.assign([partial],{rotation:4,candidates:15,partial:true});
  for(let i=0;i<6;i++)await s.refillIAQueue({num:12},{});
  assert.deepEqual(timers.map(t=>t.ms),[2200,2200,2200]);
  assert.equal(s.iaProgramQueues['12'][0],partial);
  const saved=s.refillIAQueue;
  let retries=0;s.refillIAQueue=()=>retries++;
  timers.forEach(t=>t.fn());assert.equal(retries,0,'old retries stop after another request');
  s.scheduleIARefill({num:12},{},3,160);s.scheduleIARefill({num:12},{},3,160);
  assert.equal(timers.length,4,'overlapping misses schedule one retry');
  s.curNum=11;timers.at(-1).fn();assert.equal(retries,0);
  s.curNum=12;s.scheduleIARefill({num:12},{},3,160);timers.at(-1).fn();assert.equal(retries,1);
  s.refillIAQueue=saved;s.scheduleIARefill({num:12},{},3,160);
  s.powered=false; let called=false; s.refillIAQueue=()=>{called=true;};
  timers.at(-1).fn(); assert.equal(called,false,'standby blocks scheduled refill');
  console.log(file+': local fallback recovery passed');
}
(async()=>{await test('the_dial_desktop.html'); await test('the_dial_mobile.html');})()
  .catch(error=>{console.error(error);process.exitCode=1;});
