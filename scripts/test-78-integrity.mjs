import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import vm from 'node:vm';
import worker, {SessionRotation} from '../realsignal_api_v2_worker.js';
import memory from './ia-storage-test-helper.js';
import { CH, REAL_CHANNEL_MERGES, GUIDE_CATEGORIES } from '../channel_registry.js';

const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8').replace(/\r/g,'');
const between = (source, start, end) => {
  const from = source.indexOf(start), to = source.indexOf(end,from);
  assert.ok(from >= 0 && to > from, 'Missing section ' + start);
  return source.slice(from,to);
};

test('Modern Rerun resolves an exact workable replica from existing metadata and falls back on transport failure', async () => {
  const source=read('afterglow_ais_relay_worker.js');
  const dir='/0/items/test-series', direct='dn600200.us.archive.org', replica='dn721809.ca.archive.org';
  const file='Season 1/Episode #2.mp4', path=dir+'/Season%201/Episode%20%232.mp4';
  const metadata={dir,server:direct,d1:direct,files:[{name:file,width:640,height:480,length:1500}],
    alternate_locations:{workable:[null,{server:replica,dir:'/0/items/other'},{server:'archive.org.evil.invalid',dir},
      {server:'somewhere.invalid/path.archive.org',dir},{server:replica,dir},{server:replica,dir}]}};
  let reads=0;
  const probed=[];
  const c={Request,URL,iaMetadataInflight:new Map(),IA_PREFIX:'',IA_METADATA_TTL_SECONDS:3600,
    cachedArchiveJson:async()=>{reads++;return metadata;},archiveInterstitialFile:()=>false,iaHasGlobalVideoPolicyViolation:()=>false,
    iaFileRuntimeSeconds:f=>f.length,archiveEpisodeKey:f=>f.name,iaVerifiedTransports:new Map(),iaTransportCurrent:()=>false,
    timedFetch:async url=>{probed.push(url);return {url,status:probed.length===1?503:206,headers:new Headers({'content-type':'video/mp4'})};}};
  vm.runInNewContext(between(source,'function queueFileUrls(','async function mapQueueCandidates(')
    +between(source,'async function verifyIaTransport(','function iaRepairPublicCatalog('),c);
  const item=await c.queuePlayable('test-series::'+file,'https://relay.example',{iaChannel:'11'},['movies']);
  assert.equal(reads,1);
  assert.equal(item.url,'https://'+replica+path);
  const original='https://'+direct+path, fallback='https://archive.org/download/test-series/Season%201/Episode%20%232.mp4';
  assert.deepEqual([...item.alts],[original,fallback]);
  const verified=await c.verifyIaTransport(item);
  assert.deepEqual(probed,[item.url,original]);
  assert.equal(verified.url,original);
  assert.equal(verified.fileName,file);
  assert.equal(verified.verification,'transport');
  assert.equal(reads,1);
  assert.deepEqual([...c.queueFileUrls('test-series',metadata,file,'10')],[item.url,original,fallback]);
  for(const channel of [undefined,'150']) assert.deepEqual([...c.queueFileUrls('test-series',metadata,file,channel)],[original,fallback]);
  metadata.files.push({name:'sound.mp3',length:1500});
  assert.equal(await c.queuePlayable('test-series::sound.mp3','https://relay.example',{iaChannel:'11'},['movies']),null);
  assert.equal(await c.queuePlayable('test-series::'+file,'https://relay.example',{iaChannel:'11'},['audio']),null);
  const audio=await c.queuePlayable('test-series::sound.mp3','https://relay.example',{iaChannel:'911'},['audio']);
  assert.equal(audio.type,'audio');
  assert.equal(audio.url,'https://'+direct+dir+'/sound.mp3');
  metadata.alternate_locations.workable.length=3;
  assert.deepEqual([...c.queueFileUrls('test-series',metadata,file,'11')],[original,fallback]);
});

test('expired Archive files do not consume the opening window or erase eligible episodes', async () => {
  const db = new DatabaseSync(':memory:');
  const previous = globalThis.caches, jobs = [], pages = [];
  try {
    for (const name of ['0001_realsignal_catalog','0002_realsignal_v3_observability','0003_realsignal_v4_adaptive_catalog']) db.exec(read('migrations/'+name+'.sql'));
    const now = Date.now();
    const insert = db.prepare(`INSERT INTO programs
      (id,provider,source_identifier,title,duration_seconds,aspect_ratio,media_url,metadata_json,year,first_seen_at,last_seen_at)
      VALUES (?,'Internet Archive',?,?,1320,1.333,?,?,'1965',?,?)`);
    const link = db.prepare("INSERT INTO channel_programs VALUES ('10',?,1,?)");
    for (let i=0;i<2080;i++) {
      const live = i>=2048, series='show-'+(live ? i%8 : i), file='Episode-'+i+'.mp4';
      const id=series+'::'+file;
      const metadata = {seriesTitle:series,fileName:file,subject:'classic television sitcom',runtimeSeconds:1320,
        width:640,height:480,verification:'transport',verifiedAt:live?String(now):now-90000000};
      insert.run(id,series,series+' Episode '+i,'https://archive.org/download/'+series+'/'+file,JSON.stringify(metadata),1,1);
      link.run(id,now-90000000); // The channel link predates a cross-channel verification.
    }
    globalThis.caches = {default:{match:async()=>undefined,put:async()=>{}}};
    const env = {
      IA_COLD_OPEN:"1",
      ROTATION:{getByName:()=>new SessionRotation(memory.rotationContext(),{})},
      realsignal_catalog:{prepare(sql){return {bind(...args){return {async all(){
        const plan=db.prepare('EXPLAIN QUERY PLAN '+sql).all(...args);
        assert.ok(plan.some(row=>/SEARCH cp .*channel_key=/.test(row.detail)), JSON.stringify(plan));
        assert.ok(plan.some(row=>/SEARCH (p|programs) .*id=/.test(row.detail)), JSON.stringify(plan));
        const results=db.prepare(sql).all(...args);
        pages.push(results.length);
        return {results};
      }}}}}}
    };
    const request=new Request('https://probe.invalid/api/v3/ia/queue',{method:'POST',
      body:JSON.stringify({channel:'10',preparedStart:true,iaRepair:true,serverCatalog:true,sessionId:'test',count:3,mediaTypes:['movies']})});
    const r=await worker.fetch(request,env,{waitUntil:p=>jobs.push(p)});
    assert.equal(r.headers.get('x-realsignal-source'),'catalog-prepared-archive+session-rotation');
    assert.deepEqual(pages,[32]);
    const shelf=await r.json();
    assert.equal(shelf.ready,3);
    assert.ok(shelf.items.every(p=>Number(p.verifiedAt)>=now));
    assert.equal(db.prepare("SELECT COUNT(*) n FROM programs").get().n,2080);
  } finally {
    await Promise.allSettled(jobs);
    globalThis.caches = previous;
    db.close();
  }
});

test('anonymous telemetry and actual recoveries agree across legacy and windowed reports', async () => {
  const db = new DatabaseSync(':memory:');
  for (const name of ['0001_realsignal_catalog','0002_realsignal_v3_observability']) db.exec(read('migrations/'+name+'.sql'));
  const env = { realsignal_catalog: {
    prepare(sql) {
      const stmt = db.prepare(sql);
      return { bind(...args) { return {
        run: () => stmt.run(...args),
        async first() { return stmt.get(...args); },
        async all() { return {results:stmt.all(...args)}; }
      }; } };
    },
    async batch(statements) { return statements.map(s=>s.run()); }
  }};
  const jobs = [], ctx = { waitUntil: job => jobs.push(job) };
  const api = path => new Request('https://local.test/api/v3/'+path);
  const post = async types => {
    const request = new Request(api('telemetry'), {method:'POST',headers:{'CF-Connecting-IP':'198.51.100.11'},
      body:JSON.stringify({surface:'mobile',events:types.map(type=>({type,channel:11,source:'Internet Archive',programKey:'private-episode',recoveryId:'6f3fc202-9540-4ad3-b4c7-ac823d202bd0'}))})});
    assert.equal((await worker.fetch(request,env,ctx)).status,202);
    await Promise.all(jobs.splice(0));
  };
  try {
    await post(['source-success','source-recovery','source-failure','media-error']);
    assert.equal(db.prepare('SELECT recoveries FROM channel_health').get().recoveries,0);
    db.exec('UPDATE channel_health SET recoveries=87'); // stored pre-7.8 counters are contaminated
    await post(['first-visible-frame','recovery-confirmed','source-success']);
    await post(['recovery-confirmed','recovery-confirmed']);
    assert.equal(db.prepare('SELECT recoveries FROM channel_health').get().recoveries,88,'duplicate delivery cannot inflate aggregate');
    const rows=db.prepare('SELECT * FROM playback_events').all();
    assert.equal(rows.length,7);
    assert.ok(rows.every(e=>e.client_key==='anonymous' && !e.program_id));
    assert.doesNotMatch(JSON.stringify(rows),/private-episode|198\.51\.100/);
    const summary=await (await worker.fetch(api('health/summary'),env,ctx)).json();
    assert.equal(summary.totals.recoveries,1);
    assert.equal(summary.channels[0].recoveries,1);
    const health=await (await worker.fetch(api('health/channels'),env,ctx)).json();
    assert.equal(health.channels[0].recoveries,1);
    assert.equal(db.prepare('SELECT successes FROM source_health').get().successes,2);
  } finally { db.close(); }
});

test('only aggregate fields leave the browser, even when a local event has a URL',()=>{
  const c={remoteQueue:[],remoteTimer:1,remoteTelemetryOn:true,REMOTE_TYPES:{'source-success':1},currentTelemetryChannel:()=>11};
  vm.runInNewContext(between(read('assets/release2-runtime.js'),'function queueRemote(','function trackProgramStart('),c);
  c.queueRemote({type:'source-success',source:'https://host/private',ms:301,programKey:'private-id',error:'private cause'});
  assert.doesNotMatch(JSON.stringify(c.remoteQueue), /private|programKey/);
  assert.equal(c.remoteQueue[0].channel,11);
  assert.equal(c.remoteQueue[0].ms,301);
});

for (const surface of ['desktop','mobile']) test(surface+' preserves aliases, favorites, history and channel numbers',()=>{
  const html=read('the_dial_'+surface+'.html');
  const names=new Map(CH.map(c=>[c.num,c]));
  assert.equal(names.size,302);
  assert.equal(GUIDE_CATEGORIES.length,11);
  const data={'realsignal:guide-recent':['21',20,21,10,999999],'favs':['Court TV',21,20,'Game Show Channel','Missing but saved']};
  const c={REAL_CHANNEL_MERGES,CH,byNum:n=>names.get(n),powered:false,document:{getElementById:()=>null},
    store:{get:(k,d)=>data[k]??d,set:(k,v)=>{data[k]=v;}},setTimeout(){}};
  c.window=c;
  vm.createContext(c);
  vm.runInContext(between(html,'const REAL_CHANNEL_MERGE_BY_NUM=', 'function canonicalChannelLabel('),c);
  vm.runInContext('let '+between(html,'favs=store.get("favs",[]), favOnly=false','let ac=null;')+'window.saved=favs;',c);
  vm.runInContext(read('assets/guide-overhaul.js'),c);
  assert.equal(c.canonicalTuneNum(21),20);
  assert.deepEqual([...c.saved],['The Court Room','Classic Game Shows','Missing but saved']);
  assert.equal(data.favs.length,5,'migration does not overwrite existing data');
  assert.deepEqual([...c.__rsGuideRecent()],['20','10']);
  c.__rsGuideRemember(11);
  assert.equal(data['realsignal:guide-recent'].length,5,'standby must not change recents');
  c.powered=true; c.__rsGuideRemember(11); c.__rsGuideRemember(21);
  assert.deepEqual([...data['realsignal:guide-recent']],['20','11','10']);
  let aliases=0;
  for (const group of REAL_CHANNEL_MERGES) for (const n of group.members) {
    assert.equal(c.canonicalTuneNum(n),group.canonicalNum);
    assert.ok(names.has(n));
    if(n===group.canonicalNum)continue;
    aliases++;
    const expected=names.get(group.canonicalNum).nm;
    for(const old of [[],[n,names.get(n).nm,expected],[expected]]) {
      data.favs=old;data['realsignal:guide-recent']=[n,group.canonicalNum];
      for(let pass=0;pass<2;pass++){
        const program='(function(){let '+between(html,'favs=store.get("favs",[]), favOnly=false','let ac=null;')+'return favs;})()';
        const saved=vm.runInContext(program,c);
        assert.deepEqual([...saved],old.length?[expected]:[]);
        assert.deepEqual([...c.__rsGuideRecent()],[String(group.canonicalNum)]);
        data.favs=saved;
      }
    }
  }
  assert.equal(aliases,13);
});

test('mobile cache stays in scope, keeps unrelated caches and bounds build and tune variants',async()=>{
  const handlers={}, deleted=[], writes=new Map(), scope='https://local.test/Archivetv/';
  const cache={put:async(k,r)=>writes.set(k,await r.text()),match:async k=>writes.has(k)?new Response(writes.get(k)):null};
  let mode=200;
  const context={URL,Response,self:{registration:{scope},addEventListener:(name,fn)=>handlers[name]=fn,clients:{claim(){}}},
    caches:{keys:async()=>['other-site','archive-tv-v4','archive-tv-v5','archive-tv-v6'],delete:k=>deleted.push(k),open:async()=>cache},
    fetch:async()=>{if(mode===0)throw Error('offline');return new Response('response-'+mode,{status:mode});}};
  vm.runInNewContext(read('sw.js'),context);
  let job;
  handlers.activate({waitUntil:p=>{job=p;}}); await job;
  assert.deepEqual(deleted,['archive-tv-v4']);
  async function visit(path,opts){
    let response,write;
    handlers.fetch({request:new Request(new URL(path,scope),opts),respondWith:p=>response=p,waitUntil:p=>write=p});
    await write;
    return response;
  }
  for(const path of ['../assets/app.js','api/v3/health','clip.mp4','https://example.net/assets/app.js'])assert.equal(await visit(path),undefined);
  assert.equal(await visit('assets/foo.js',{method:'POST'}),undefined);
  for(const channel of [11,10,150,624])await visit('the_dial_mobile.html?channel='+channel);
  await visit('assets/v6-guide.js?v=7.13.0');
  assert.equal(writes.size,2);
  mode=503; assert.equal((await visit('the_dial_mobile.html')).status,503);
  mode=0; assert.equal(await (await visit('the_dial_mobile.html?channel=705')).text(),'response-200');
});

test('624 reserves at most one spare, drops stale callbacks and never replaces a started or listed film', () => {
  const c={window:{},document:{hidden:false},setTimeout(fn,ms){assert.equal(ms,4200);c.begin=fn;},clearTimeout(){}};
  vm.runInNewContext(between(read('assets/ia-playback-shelf.js'),'function archiveColdChoice(','async function playArchiveWarFilm('),c);
  const a={id:'a'}, b={id:'b',type:'video',provider:'Internet Archive',url:'https://archive.org/download/b/b.mp4'};
  const profile={name:'War'}, state={items:[a,b],pendingId:'a'};
  const recent=[];
  Object.assign(c,{v2Recent:()=>recent,v2Rejected:()=>[],v2SourceProgramAllowed:()=>true,v2NextFreshIndex:()=>1});
  c.window.RealSignalSourcePrograms={archiveWarMirror:()=>({identifier:'b::b.mp4'})};
  const chooseBackup=()=>c.archiveColdChoice(a,profile,state);
  state.currentId='watched';
  assert.equal(chooseBackup(),null);
  state.currentId=''; recent.push('b'); assert.equal(chooseBackup(),null);recent.pop();
  assert.equal(chooseBackup().candidate,b);
  for (const outcome of ['ready','cancel','stale','portrait','started','primaryWins','mirrorWins','hidden']) {
    const actions=[],primary={readyState:outcome==='started'?1:0},media={videoWidth:640,videoHeight:480};
    const handoff={chooseBackup,startDeadline:Date.now()+16000};
    let paint,active=true;
    c.window.RealSignalIAShelf={warmMirror(route,url,fn){
      assert.equal(route.identifier,'b::b.mp4');assert.equal(url,b.url);paint=fn;
      return {video:media,release(keep){actions.push(keep);return media;}};
    }};
    const cancel=c.armArchiveColdBackup(handoff,primary,()=>active,()=>outcome!=='mirrorWins',id=>actions.push(id));
    c.begin();
    if(outcome==='started'||outcome==='mirrorWins'){assert.equal(paint,undefined);cancel();continue;}
    if(outcome==='cancel')cancel();
    if(outcome==='stale')active=false;
    if(outcome==='portrait')media.videoHeight=1280;
    if(outcome==='primaryWins')primary.readyState=2;
    c.document.hidden=outcome==='hidden';
    paint();paint();cancel();c.document.hidden=false;
    assert.deepEqual(actions,outcome==='ready'?[true,'b']:[false]);
    assert.equal(handoff.prepared,outcome==='ready'?media:undefined);
    assert.deepEqual(state.items,[a,b]);
  }
});

test('legacy guide wakes only while open and visible',()=>{
  let open=false,watch,visibility,wakes=0;
  const timers=new Set();
  const wrap={classList:{contains:()=>open}};
  const c={window:{},document:{getElementById:()=>wrap,querySelectorAll:()=>[],addEventListener:(key,fn)=>{visibility=fn;}},
    MutationObserver:class{constructor(fn){watch=fn;} observe(){}},setInterval(fn){wakes++;timers.add(fn);return fn;},clearInterval:fn=>timers.delete(fn)};
  vm.runInNewContext(read('assets/verified-guide-client.js'),c);
  assert.equal(wakes,0);
  open=true;watch();assert.equal(timers.size,1);watch();assert.equal(timers.size,1);
  c.document.hidden=true;visibility();assert.equal(timers.size,0);
  c.document.hidden=false;visibility();assert.equal(timers.size,1);
  open=false;watch();assert.equal(timers.size,0);
});
test('an opening rerun can start with two checks while the full candidate list keeps verifying', async () => {
  const inputs=['a','b','c'].map(id=>({identifier:id,seriesId:id,media:{url:id,type:'video',runtime:1300,width:720,height:480}}));
  let complete;
  const slow=new Promise(resolve=>{complete=resolve;});
  const jobs=[];
  const c={iaAdaptiveHydrationConcurrency:()=>3,iaFileRuntimeSeconds:m=>m.runtime,
    verifyIaTransport:m=>m.url==='c'?slow:m,iaPlayableIdentity:r=>r.identifier,
    iaRuntimeAllowed:()=>true,mergeIaCatalogCandidates:p=>p.candidateItems,clearTimeout,setTimeout};
  vm.runInNewContext(between(read('afterglow_ais_relay_worker.js'),'async function hydrateIaQueue(', 'function scheduleCachedIaHydration('),c);
  const exec=opening=>c.hydrateIaQueue({candidateItems:inputs},3,'https://example.org',
    {iaRepair:true,rerunOpening:opening,waitUntil:p=>jobs.push(p)},['movies']);
  const initial=await exec(true);
  assert.equal(initial.ready,2);
  assert.equal(initial.items.length,2);
  assert.equal(initial.candidateItems.length,3);
  const refill=exec(false);
  complete(inputs[2].media);
  assert.equal((await refill).ready,3);
  await Promise.all(jobs);
  assert.equal(initial.items.length,2,'background completion must not mutate a published shelf');
});

test('only the measured silent black lead-ins can advance on Modern Rerun TV', () => {
  const c={};vm.runInNewContext(between(read('assets/source-program-policy.js'),'var SOUL_TRAIN_OPENINGS','function archiveJazzMaster('),c);
  const id='Shogun_Miniseries::Shogun 1.mp4';
  assert.equal(c.archiveProgramOpening(11,id).start,0.7);
  assert.equal(c.archiveProgramOpening(11,"allo-allo::01 - Allo Allo S1E00 - The British Are Coming [Pilot].mp4").start,1.85);
  assert.equal(c.archiveProgramOpening(11,"allo-allo::02 - Allo Allo S1E01 - The Fallen Madonna.mp4").start,1.85);
  assert.equal(c.archiveProgramOpening(11,"miss-marple-1984-92::Agatha Christie's Miss Marple (1984 - 92)/01 The Body in the Library (1984)/S01Ep01 The Body in the Library (Part One).mp4").start,1.9);
  assert.equal(c.archiveProgramOpening(10,id),null);
  assert.equal(c.archiveProgramOpening(11,id.replace('1.mp4','2.mp4')),null);
  assert.equal(c.archiveProgramOpening(11,'freakylinks-complete-series-2000::Freakylinks S01E02 Subject Three Thirteen.mp4'),null);
});
