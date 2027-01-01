'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const live = require('../assets/live-desk.js');
const fast = require('../assets/fast-catalog.js');
const short = {name:'CBS Sports HQ',src:'Pluto TV',url:'https://jmp2.uk/live',tvgId:'sports'};
const tv = {name:'CBS Sports HQ',src:'Xumo',url:'https://example.org/live.m3u8'};
const list = () => ['https://relay.example','https://backup.example'];
const empty = () => null;

test('a direct same-station feed precedes a redirect and redundant proxy hops',()=>{
  const routes=live.routes([short,tv,{...tv,src:'TCL+'}],list,empty);
  assert.equal(routes[0].row,tv);
  assert.equal(routes[0].base,'');
  assert.equal(routes.filter(r=>!r.base).length,1);
  assert.equal(routes.length,5);
});
test('custom headers and insecure URLs do not get a direct attempt when a relay exists',()=>{
  for(const x of [{ua:'agent'},{ref:'https://example.org'},{url:'http://example.org'}])
    assert.ok(live.routes([{...tv,...x}],list,empty).every(r=>r.base));
});
test('explicit selection keeps its provider first, with the others as fallbacks',()=>{
  const routes=live.routes([short,tv],list,empty,'Pluto TV');
  assert.equal(routes[0].row,short);
  assert.ok(routes.some(r=>r.row===tv));
});
test('recent successful route beats untried ones, recent failure loses priority',()=>{
  const status=r=>r===short?{lastOk:42,route:list()[0]}:null;
  assert.equal(live.routes([short,tv],list,status)[0].base,list()[0]);
  assert.equal(live.routes([short,tv],list,r=>r===tv?{f:1,lastFail:11}:null,null,55)[0].row,short);
});
test('rate limiting rests only that relay for a minute',()=>{
  const cooldown=()=>['https://busy.example','https://usable.example'];
  live.cool(cooldown()[0],123);
  assert.deepEqual(live.routes([short],cooldown,empty,null,1200).map(r=>r.base),[cooldown()[1]]);
  assert.equal(live.routes([short],cooldown,empty,null,60124).length,2);
});
test('sports rejects mislabeled series, radio and outdoor filler',()=>{
  for(const name of ['Baywatch','Joel Osteen Network','DOCUMENTARY+','AKC TV Puppies','PBS Nature','BBC Radio 5 Sports Extra'])
    assert.equal(live.sports({name,cat:'Sports'}),false,name);
  assert.equal(live.sports({name:'Trail Walk',cat:'Outdoor'}),false);
  assert.ok(live.sports(short));assert.ok(live.sports({name:'PBR RidePass'}));
});
test('language exclusions apply to title and genre without dropping English news',()=>{
  assert.ok(live.eligible({name:'France 24 English'}));
  assert.ok(live.eligible({name:'CBS Sports HQ'}));
  assert.ok(!live.eligible({name:'ABC',cat:'Noticias'}));
  assert.ok(!live.eligible({name:'ABC (MX)'}));
});
test('same station aliases keep the schedule ID used by the school filter',()=>{
  const rows=fast.merge([{name:'PBR Ride Pass',url:'a'}, {name:'PBR RidePass',url:'b',tvgId:'r'}].map(live.station));
  assert.equal(rows.length,1);
  assert.equal(fast.variants(rows[0]).length,2);
  assert.equal(live.station({src:'LG Channels',name:'449 CBS Sports HQ'}).name,'CBS Sports HQ');
  assert.equal(live.station({src:'Other',name:'48 Hours'}).name,'48 Hours');
});
test('guide uses the current listing on a matching alternate, including the boundary',()=>{
  const channel={...tv,alternates:[short]};
  const coverage={channels:{sports:{programmes:[{title:'A',start:1,stop:3},{title:'B',start:3,stop:5}]}}};
  assert.equal(live.programme(coverage,channel,2).title,'A');
  assert.equal(live.programme(coverage,channel,3).title,'B');
  assert.equal(live.programme(coverage,channel,5),null);
  assert.equal(live.programme(coverage,tv,2),null);
});
test('startup prefers an available direct feed and tolerates an empty list',async()=>{
  assert.deepEqual(await live.quickStart([[short],[tv]],async x=>x),[tv]);
  assert.deepEqual(await live.quickStart([],async x=>x),[]);
  assert.deepEqual(await live.quickStart([1,2,3,4],async()=>{throw Error('unavailable');}),[]);
});
test('history collapses alternate encodes and stale picks lose front placement',()=>{
  let value=[];const store={get:()=>value,set:(_,v)=>{value=v;}};
  live.remember(tv,store);live.remember({...short,name:'CBS Sports HQ (720p)'},store);
  assert.deepEqual(value,['cbs sports hq']);
  assert.equal(live.rank([{...tv,_strikes:1},{name:'Other'}])[0].name,'Other');
});

test('English IPTV recognizes an alternate even when a FAST row won the default ranking',()=>{
  const feed={...tv,src:'IPTV-org',cat:'News'};
  const merged=fast.merge([short,feed])[0];
  assert.equal(merged.src,'Pluto TV');
  assert.ok(live.hasIPTV(merged));
  const selected=fast.forSource(merged,live.iptvSource);
  assert.equal(selected.cat,'News');
  assert.equal(selected.alternates[0].src,'Pluto TV');
  assert.ok(!live.hasIPTV(short));
});
test('region suffixes on an English playlist are not proof of foreign-language audio',()=>{
  const title={name:'Judge Judy (Sweden)'};
  assert.equal(live.eligible(title),false);
  assert.equal(live.eligible({...title,englishTagged:true}),true);
  assert.equal(live.eligible({name:'News en Espanol',englishTagged:true}),false);
});
test('failed and empty refreshes keep the separate English playlist, with bounded expiry',async()=>{
  const stored=new Map(),cache={open:async()=>({
    put:async(url,copy)=>stored.set(url,copy),match:async(url)=>stored.get(url)?.clone()
  })};
  const url='https://test.invalid/eng.m3u';
  const titles=Array.from({length:3000},(_,i)=>({name:'Station '+i}));
  await live.englishPlaylist(url,async()=>titles,100,cache);
  assert.equal((await live.englishPlaylist(url,async()=>{throw Error('offline');},101,cache)).length,3000);
  assert.equal((await live.englishPlaylist(url,async()=>[],110,cache)).length,3000);
  assert.deepEqual(await live.englishPlaylist(url,async()=>[],4*86400000,cache),[]);
  assert.deepEqual(await live.englishPlaylist(url,async()=>[tv],119,null),[tv]);
});
for(const file of ['the_dial_desktop.html','the_dial_mobile.html']){
  test(file+' delivers English IPTV while the FAST providers are still loading',async()=>{
    const vm=require('node:vm'), text=require('node:fs').readFileSync(file,'utf8');
    let release;
    const pending=new Promise(resolve=>{release=resolve;});
    const english={name:'English',url:'https://tv.example/eng',src:'IPTV-org'};
    const api={window:{RealSignalLive:live}, Date,iptvCache:null,iptvCacheAt:0,iptvSeedPromise:null,iptvRefreshPromise:null,
      tvChannelVariants:fast.variants,loadIptvCatalog:()=>[],mergeTVChannels:fast.merge,liveTVEligible:live.eligible,
      fastMapLimit:async(arr,n,fn)=>Promise.all(arr.map(fn)),FAST_FEEDS:[['Pluto TV']],
      fastSeedCatalog:async()=>[],fetchFASTFeed:()=>pending,
      fetchM3USource:async(src,url)=>url.endsWith('/eng.m3u')?[{...english}]:[],saveIptvCatalog(){},nlog(){}};
    vm.createContext(api);
    vm.runInContext(text.slice(text.indexOf('async function refreshIPTV('),text.indexOf('/* Only advertise XMLTV')),api);
    const rows=await api.fetchIPTV();
    assert.ok(live.hasIPTV(rows[0]));
    assert.equal(rows[0].englishTagged,true);
    const done=api.iptvRefreshPromise;
    release([short]);
    const all=await done;
    assert.equal(all.length,2);
    assert.equal(all.filter(live.hasIPTV).length,1);
  });
}
