const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const c={console,URL,Request,Response,Headers,AbortController,TextEncoder,Date,setTimeout,clearTimeout};vm.createContext(c);vm.runInContext(fs.readFileSync('afterglow_ais_relay_worker.js','utf8').replace('export default','const worker=')+';globalThis.track={gate:iaStationQualityGate,seeds:orderedIaEmergencySeeds,repair:iaRepairCollectionSeeds};',c);
const row=(id,title,extra={})=>({identifier:id,title,subject:'track and field athletics meet road race sports archive',genreVerified:true,recoveryVerified:true,media:{type:'video',url:'https://archive.org/download/'+id.split('::')[0]+'/event.mp4',runtime:7200,width:640,height:480},...extra});
const bad=[row('comal-State_of_the_City_2025_The_Relay_Race','State of the City 2025 The Relay Race'),row('gameboylongplaytrackmeetusen','Game Boy Longplay Track Meet'),row('short','Track and Field Sarahya College High Jump',{media:{type:'video',url:'https://archive.org/download/short/clip.mp4',runtime:120,width:640,height:480}}),row('unknown','Track and Field Full Meet',{media:{type:'video',url:'https://archive.org/download/unknown/event.mp4',width:640,height:480}}),row('borrow','Track and Field Full Meet',{runtime:7200,media:{type:'video',url:'https://archive.org/download/borrow/clip.mp4',length:90,width:640,height:480}}),row('Olympics.2012.BBC::Olympics.2012.Day.2.BBC.3.2pm.to.7pm.mp4','BBC Olympics 2012 Athletics Collection',{sourceIdentifier:'Olympics.2012.BBC',fileName:'Olympics.2012.Day.2.BBC.3.2pm.to.7pm.mp4'}),row('baseball','Oakland Athletics vs Boston Red Sox Full Game'),row('basketball','College Athletics Basketball Championship Full Game'),row('motor','Isle of Man TT Full Road Race'),row('horses','Horse Racing Grand National Full Race'),row('workout','Track and Field Speed Training Workout'),row('fiction','Chariots of Fire Full Movie'),row('podcast','Track and Field Podcast'),row('news','Boston Marathon Bombing News Coverage'),row('portrait','Track and Field Championship Full Meet',{media:{type:'video',url:'https://archive.org/download/portrait/event.mp4',runtime:7200,width:480,height:854}})];
bad.push(row('school','High School Track and Field Championship Full Meet'));
const good=[row('meet','Track and Field Full Meet 2024'),row('field','Rio Olympics 2016 Athletics Womens Long Jump Final'),row('running','Boston Marathon 2024 Full Race Broadcast'),row('doc','Jesse Owens Documentary'),row('life','This Is Your Life Jesse Owens'),row('intermissions','Track and Field Full Meet',{description:'Original broadcast includes halftime highlights, interviews and news updates.'})];
bad.push(row('CSPAN_20211018','Justices Hear Case on Boston Marathon Bombers Death Sentence'),row('conspiracy','Shadow Government Strikes Again at Boston Marathon'),row('swim','CUNY Athletics Swimming Championship'));
bad.push(row('dance','2023 Dance Marathon Main Event Live Coverage'),row('review','AwPT Boston Marathon Rerun Revue reviewed'));
good.push(row('falmouth','2015 Falmouth Road Race'),row('kentucky','2018 Kentucky State Cross Country Championships'));
bad.push(row('wrong-title','Track & Field Rio 2016 Day 7 Evening \u00b7 track-and-field-day-7-evening-720p \u00b7 track-and-field-day-7-evening-720p \u00b7 Rio Olympics 2016 Athletics Monday Morning Session'));
bad.push(row('2008_Beijing_Olympics::Athletics/Olympics - Womens Road Race (10 Aug 08)Tiggzz.mp4','2008 Olympic Games athletics Womens Road Race',{sourceIdentifier:'2008_Beijing_Olympics',fileName:'Athletics/Olympics - Womens Road Race (10 Aug 08)Tiggzz.mp4'}));
bad.push(row('2008_Beijing_Olympics::Shooting/Womens Final.mp4','2008 Olympic Games athletics Womens Final',{sourceIdentifier:'2008_Beijing_Olympics',fileName:'Shooting/Womens Final.mp4'}),row('2008_Beijing_Olympics::Triathlon/Mens Final.mp4','2008 Olympic Games athletics Mens Final',{sourceIdentifier:'2008_Beijing_Olympics',fileName:'Triathlon/Mens Final.mp4'}));
bad.push(row('Olympics.2012.BBC','BBC Olympics 2012 Athletics Collection',{media:undefined}),row('2016_Rio_Olympics_Track_and_Field::Shooting/mens-trap-final.mp4','2016 Olympic Games athletics Mens Trap Final',{sourceIdentifier:'2016_Rio_Olympics_Track_and_Field',fileName:'Shooting/mens-trap-final.mp4'}));
test('Trackside rejects reproduced non-athletics, mixed Olympic files, shorts and unknown selected duration across boundaries',async()=>{const {iaKnownVideoPolicyViolation,qualifyIaFileRecord}=await import('../ia_file_contract.js'),{catalogFallbackAllowed}=await import('../realsignal_api_v2_worker.js');for(const item of bad){assert.equal(c.track.gate('64',item),false,'relay '+item.title);assert.equal(iaKnownVideoPolicyViolation(item,{channel:'64'}),true,item.title);assert.equal(catalogFallbackAllowed(item,{channel:'64',mediaTypes:['movies']}),false,item.title);assert.equal(qualifyIaFileRecord(item,{channel:'64',mediaTypes:['movies']}).accepted,false,item.title);}});
test('real athletics sessions running broadcasts and athlete documentaries remain eligible',async()=>{const {iaKnownVideoPolicyViolation}=await import('../ia_file_contract.js');for(const item of good){assert.equal(c.track.gate('64',item),true,item.title);assert.equal(iaKnownVideoPolicyViolation(item,{channel:'64'}),false,item.title);}});
for(const file of ['the_dial_desktop.html','the_dial_mobile.html'])test(file+' reapplies the athletics policy to saved programs',()=>{const s=fs.readFileSync(file,'utf8'),v={};vm.createContext(v);vm.runInContext(s.slice(s.indexOf('function iaKnownVideoPolicyViolation('),s.indexOf('function iaProgramDenyTerms(')),v);for(const item of bad)assert.equal(v.iaCachedProgramAllowed({num:64},item),false,item.title);for(const item of good)assert.equal(v.iaCachedProgramAllowed({num:64},item),true,item.title);});
test('athletics identity groups a session copy without merging dates genders groups or disciplines',()=>{const sports=require('../assets/sports-programs.js'),fixture=(id,file)=>row(id,'2016 Olympic Games Athletics',{fileName:'Athletics/2016-08-13/'+file,year:2016}),a=fixture('a','track-and-field-men-discus-final-720p.mp4'),copy=fixture('copy','track-and-field-men-discus-final-432p.mp4'),women=fixture('women','track-and-field-women-discus-final-720p.mp4'),group=fixture('group','track-and-field-men-group-a-discus-qualification-720p.mp4'),later={...copy,fileName:'Athletics/2016-08-14/track-and-field-men-discus-final-432p.mp4'},jump=fixture('jump','track-and-field-men-long-jump-final-720p.mp4');assert.equal(sports.key(a,64),sports.key(copy,64));for(const x of [women,group,later,jump])assert.notEqual(sports.key(a,64),sports.key(x,64));assert.notEqual(sports.describe(a,64).competition,sports.describe(jump,64).competition);assert.equal(sports.select([a,copy,women,group,later,jump],{channel:64,count:6}).length,5);});
test('Trackside reuses a deep reviewed athletics file bank with accurate selected titles',()=>{const raw=c.track.seeds('64',0);assert.ok(!raw.some(x=>/^(?:Shooting|Triathlon)\//.test(x.fileName||'')),'all recovery rails reject other-sport folders');const bank=raw.filter(x=>x.media?.metadataVerifiedAt);assert.ok(bank.length>=100,'reviewed file bank rather than a short legacy rail');for(const item of bank){assert.ok(c.track.gate('64',item),item.title);assert.ok(item.media.runtime>=900&&item.media.width>item.media.height);assert.ok(!/day 7 evening.*(?:day 8|monday morning)/i.test(item.title),'wrong inherited title');}assert.ok(new Set(bank.map(x=>x.sourceIdentifier)).size>=6,'more than the two original Olympic parents');});
test('athletics public shelves retain disciplines through the API catalog cap and viewer exclusions',async()=>{const {default:api}=await import('../realsignal_api_v2_worker.js'),sports=require('../assets/sports-programs.js'),rows=[];for(const discipline of ['100m','Long Jump','Discus','Marathon','Race Walking'])for(let i=0;i<100;i++)rows.push(row(discipline+i,'Athletics '+discipline+' Championship Full Broadcast Session '+i));const pending=[],body={channel:'64',count:5,serverCatalog:true,queries:['athletics'],mediaTypes:['movies'],minRuntimeSeconds:900,recentIds:['100m0'],viewerRecentIds:['100m0']},env={RELAY:{fetch:async()=>Response.json({items:rows.slice(0,5),candidateItems:rows,ready:5,candidates:rows.length,rotationApplied:true})}};const d=await(await api.fetch(new Request('https://api.invalid/api/v3/ia/queue',{method:'POST',body:JSON.stringify(body)}),env,{waitUntil:p=>pending.push(p)})).json();await Promise.allSettled(pending);assert.equal(d.items.length,5);assert.ok(new Set(d.candidateItems.map(x=>sports.describe(x,64).competition)).size>=4);assert.ok(new Set(d.items.map(x=>sports.describe(x,64).competition)).size>=4);assert.ok(d.items.every(x=>x.identifier!=='100m0'));});
test('reviewed athletics fixture and session identity survive actual catalog compaction',async()=>{const {compactCatalogItem}=await import('../realsignal_api_v2_worker.js'),sports=require('../assets/sports-programs.js'),bank=c.track.seeds('64',0).filter(x=>x.media?.metadataVerifiedAt);for(const item of bank){assert.equal(sports.key(compactCatalogItem(item),64),sports.key(item,64),item.title);assert.equal(sports.describe(compactCatalogItem(item),64).competition,sports.describe(item,64).competition,item.title);}});
test('generic filenames and morning labels cannot merge different athletics programs or recovery copies',async()=>{const sports=require('../assets/sports-programs.js'),{compactCatalogItem}=await import('../realsignal_api_v2_worker.js'),rows=[row('men','2016 Olympic Games Athletics Mens Discus Final',{fileName:'Athletics/2016-08-13/event.mp4'}),row('women','2016 Olympic Games Athletics Womens Discus Final',{fileName:'Athletics/2016-08-13/event.mp4'}),row('jump','2016 Olympic Games Athletics Mens Long Jump Final',{fileName:'Athletics/2016-08-13/event.mp4'}),...['men-group-a','women-group-a','men-group-b'].map((label,i)=>row('morning'+i,'2016 Olympic Games Athletics Morning Session '+label,{fileName:'Athletics/2016-08-13/morning-'+label+'.mp4'}))];assert.equal(new Set(rows.map(x=>sports.key(x,64))).size,rows.length);assert.equal(new Set(rows.map(x=>sports.key(compactCatalogItem(x),64))).size,rows.length);const selected=sports.select(rows,{channel:64,count:rows.length});assert.equal(selected.length,rows.length);assert.ok(selected.every(x=>!x.sportsCopies.length));});
test('failed athletics files stay out of recovery copies and return after their temporary cooldown',async()=>{const {default:api}=await import('../realsignal_api_v2_worker.js'),{SessionRotation}=await import('../realsignal_api_rotation.js'),{rotationContext}=require('./ia-storage-test-helper.js'),bank=JSON.parse(JSON.stringify(c.track.seeds('64',0).filter(x=>x.media?.metadataVerifiedAt&&/track-(?:and-field|feed)-day-7-evening-(?:720|432)p\.mp4/.test(x.fileName))));assert.equal(bank.length,2);const originalNow=Date.now;let now=originalNow();Date.now=()=>now;try{for(const x of bank)Object.assign(x.media,{verification:'transport',verifiedAt:now});const rotation=new SessionRotation(rotationContext(),{}),pending=[],ctx={waitUntil:p=>pending.push(p)},env={ROTATION:{getByName:()=>rotation},RELAY:{fetch:async req=>new URL(req.url).pathname.endsWith('/ia/played')?Response.json({ok:true}):Response.json({items:bank,candidateItems:bank,ready:2,rotationApplied:true})}},body={channel:'64',iaRepair:true,serverCatalog:true,sessionId:'athletics-copy-cooldown',count:1,queries:['athletics'],mediaTypes:['movies'],minRuntimeSeconds:900},call=(path,data)=>api.fetch(new Request('https://api.invalid/api/v3'+path,{method:'POST',body:JSON.stringify(data)}),env,ctx),first=await(await call('/ia/queue',body)).json(),failed=first.items[0].identifier;assert.equal((await call('/ia/playback',{channel:'64',sessionId:body.sessionId,id:failed,event:'failed'})).status,202);const next=await(await call('/ia/queue',body)).json();assert.ok(next.items.length);assert.ok(next.items.every(x=>x.identifier!==failed&&!x.sportsCopies.some(c=>c.identifier===failed)),'failed copy cannot be reattached');assert.ok(next.candidateItems.every(x=>x.identifier!==failed));now+=301000;const recovered=await(await call('/ia/queue',body)).json();assert.ok(recovered.candidateItems.some(x=>x.identifier===failed),'failure is not a permanent ban');await Promise.allSettled(pending);}finally{Date.now=originalNow;}});

test('athletics reservation-owned shelves keep failed-file cooldowns',async()=>{const {default:api}=await import('../realsignal_api_v2_worker.js'),{SessionRotation}=await import('../realsignal_api_rotation.js'),{rotationContext}=require('./ia-storage-test-helper.js');const bank=JSON.parse(JSON.stringify(c.track.seeds('64',0).filter(x=>x.media?.metadataVerifiedAt).slice(0,30)));for(const item of bank)Object.assign(item.media,{verification:'transport',verifiedAt:Date.now()});const rotation=new SessionRotation(rotationContext(),{}),pending=[],ctx={waitUntil:p=>pending.push(p)},env={ROTATION:{getByName:()=>rotation},RELAY:{fetch:async req=>new URL(req.url).pathname.endsWith('/ia/played')?Response.json({ok:true}):Response.json({items:bank.slice(0,5),candidateItems:bank,ready:5,candidates:bank.length,rotationApplied:true})}},body={channel:'64',iaRepair:true,serverCatalog:true,sessionId:'trackside-cooldown',count:3,queries:['college sports'],mediaTypes:['movies'],minRuntimeSeconds:900};const call=(path,data)=>api.fetch(new Request('https://api.invalid/api/v3'+path,{method:'POST',body:JSON.stringify(data)}),env,ctx),first=await(await call('/ia/queue',body)).json(),failed=first.items[0].identifier;assert.equal((await call('/ia/playback',{channel:'64',sessionId:body.sessionId,id:failed,event:'failed'})).status,202);const next=await(await call('/ia/queue',body)).json();await Promise.allSettled(pending);assert.ok(next.items.length);assert.ok(next.items.every(x=>x.identifier!==failed));});

for (const file of ['the_dial_desktop.html', 'the_dial_mobile.html']) {
  test(file + ' admits every reviewed athletics file through the actual client theme filter', () => {
    const source = fs.readFileSync(file, 'utf8');
    const start = source.indexOf('\nconst FNOT=') + 1;
    const end = source.indexOf('\nif(new URLSearchParams(location.search)', source.indexOf('window.__atvIAManifest=function()'));
    const filterStart = source.indexOf('function iaThemeText(');
    const filterEnd = source.indexOf('async function iaQueueRequest', filterStart);
    const context = {
      window: {}, localStorage: {getItem: () => null, setItem() {}},
      location: {search: ''}, URLSearchParams, JSON, Date, Math, String,
      Number, Array, Object, Set, Map, console, sportsEra: 'all'
    };
    vm.createContext(context);
    vm.runInContext(source.slice(start, end), context);
    vm.runInContext(source.slice(filterStart, filterEnd), context);
    const slot = vm.runInContext('slotFor(CH.find(x => x.num === 64), 0, {preview: true})', context);
    const bank = c.track.seeds('64', 0).filter(x => x.media?.metadataVerifiedAt);
    for (const item of bank) assert.equal(context.iaThemeMatches(item, slot), true, item.title);
  });
}

for (const file of ['the_dial_desktop.html', 'the_dial_mobile.html']) {
  test(file + ' remembers the visible athletics event after its played upload leaves the catalog', async () => {
    const source = fs.readFileSync(file, 'utf8');
    const Sports = require('../assets/sports-programs.js');
    const bank = c.track.seeds('64', 0).filter(x => /day-10-evening/.test(x.fileName || ''));
    assert.equal(bank.length, 2);
    const seen = [];
    const context = {
      window: {RealSignalSports: Sports}, iaViewerRecentIds(channel, id) { seen.push(id); },
      IA_RELAY_BASE: 'https://relay.invalid/ia', iaSessionId: () => 'test',
      fetch: async () => ({ok: true})
    };
    vm.createContext(context);
    vm.runInContext(source.slice(source.indexOf('function iaReportPlayed('), source.indexOf('function iaViewerRecentIds(')), context);
    const played = bank[0];
    context.iaReportPlayed({num: 64}, {id: played.identifier, title: played.title, meta: played});
    assert.ok(seen.includes(played.identifier));
    assert.ok(seen.includes(Sports.key(played, 64)), 'event identity must survive catalog eviction');
    const {default: api} = await import('../realsignal_api_v2_worker.js');
    const fresh = row('fresh-meet', 'State Track and Field Championships 2024');
    const pending = [];
    const response = await api.fetch(new Request('https://api.invalid/api/v3/ia/queue', {
      method: 'POST', body: JSON.stringify({channel: '64', serverCatalog: true, count: 1,
        queries: ['athletics'], mediaTypes: ['movies'], minRuntimeSeconds: 900, viewerRecentIds: seen})
    }), {RELAY: {fetch: async () => Response.json({items: [bank[1]], candidateItems: [bank[1], fresh], ready: 1})}},
    {waitUntil: p => pending.push(p)});
    const result = await response.json();
    await Promise.allSettled(pending);
    assert.equal(result.items[0].identifier, fresh.identifier);
  });
}

test('legacy Archive CDN playback IDs retain the same program identity as catalog files', () => {
  const Sports = require('../assets/sports-programs.js');
  const item = c.track.seeds('64', 0).find(x => x.sourceIdentifier === 'this_is_your_life_jesse_owens');
  const legacy = {id: item.media.url, title: item.title};
  assert.equal(Sports.key(legacy, 64), Sports.key(item, 64));
  for (const file of ['the_dial_desktop.html', 'the_dial_mobile.html']) {
    const source = fs.readFileSync(file, 'utf8'), seen = [];
    const context = {window: {RealSignalSports: Sports}, iaViewerRecentIds(channel, id) {seen.push(id);},
      IA_RELAY_BASE: 'https://relay.invalid/ia', iaSessionId: () => 'test', fetch: async () => ({ok: true})};
    vm.createContext(context);
    vm.runInContext(source.slice(source.indexOf('function iaReportPlayed('), source.indexOf('function iaViewerRecentIds(')), context);
    context.iaReportPlayed({num: 64}, legacy);
    assert.ok(seen.includes(item.identifier), 'legacy CDN start must exclude its file-level catalog entry');
  }
});

for (const file of ['the_dial_desktop.html', 'the_dial_mobile.html']) {
  test(file + ' rejects the current sports program from stale warm queues across cache and event copies', () => {
    const Sports = require('../assets/sports-programs.js'), source = fs.readFileSync(file, 'utf8');
    const bank = c.track.seeds('64', 0), doc = bank.find(x => x.sourceIdentifier === 'this_is_your_life_jesse_owens');
    const copies = bank.filter(x => /day-10-evening/.test(x.fileName || ''));
    const context = {window: {RealSignalSports: Sports}, banned: [],
      iaReviewedFileAllowed: () => true, iaKnownVideoPolicyViolation: () => false,
      isTemporarilySkipped: () => false, blockedId: () => false, iaProgramFailed: () => false,
      iaSkipBlocked: () => false, iaThemeMatches: () => true};
    vm.createContext(context);
    vm.runInContext(source.slice(source.indexOf('function iaProgramAllowed('), source.indexOf('function iaCachedProgramAllowed(')), context);
    const slot = {channel: 64, program: {}};
    context.curItem = {id: doc.media.url, title: doc.title, ch: 64};
    assert.equal(context.iaProgramAllowed(doc, slot), false, 'cached CDN program is already on air');
    context.curItem = {id: copies[0].identifier, title: copies[0].title, ch: 64, meta: copies[0]};
    assert.equal(context.iaProgramAllowed(copies[1], slot), false, 'alternate upload is the current event');
    assert.equal(context.iaProgramAllowed(doc, slot), true, 'another program remains eligible');
    context.curItem.ch = 63;
    assert.equal(context.iaProgramAllowed(copies[1], slot), true, 'another channel cannot exclude this station');
  });
}
