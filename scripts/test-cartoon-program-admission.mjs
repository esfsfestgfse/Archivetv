import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {sourceProfile,qualifySourceItem,discoverSourceCatalog,sourceCatalogTasks} from '../realsignal_source_catalog.js';
import worker,{catalogFallbackAllowed,compactCatalogItem} from '../realsignal_api_v2_worker.js';
const require=createRequire(import.meta.url),key='cartoon-time-machine';
const policyPath=new URL('../assets/source-program-policy.js',import.meta.url);
const policy=fs.existsSync(policyPath)?require(fileURLToPath(policyPath)):{allow:()=>true};
const bad="15 Dark & Amazing Facts About Thundercats (1980's) Animated Series - Explored";
const item=(title,id='yt:fixture')=>({id,title,provider:'YouTube',type:'embed',url:'https://www.youtube.com/embed/abcdefghijk',duration:1800,aspectRatio:16/9,language:'en',description:'Classic animated series full episode.',account:'Cartoon Television',embedAllowed:true,query:'classic cartoons full episodes'});

const observedFormatErrors=[
 ['christmas-cartoon-club',item('Frosty The Snowman Movie Roast - He Should Have Stayed Dead')],
 ['christmas-cartoon-club',item('Rudolph The Red-Nosed Reindeer Hungarian Full Movie')],
 ['christmas-cartoon-club',item('Frosty the Snowman (1969) - Full DIY Instrumental Track')],
 ['cartoon-time-machine',{...item('Black Ants vs Red Ants | The Final Battle | Full Animated Movie','yt:Sx05wFa494k'),containsSyntheticMedia:false}],
 ['cartoon-time-machine',{...item('Original Animated Full Episode'),channelId:'UCa56NpS_ul3xsCBatFQ7kgA'}],
 ['cartoon-time-machine',{...item('Original Animated Full Episode'),account:'Ai Clash Zone'}],
 ['game-show-archive',item('Timelapse - Topaz and Sidney about to play The Killing Game Show')],
 ['game-show-archive',item('The Roulette Game Show | FINAL FANTASY XIV Fan Festival 2026 in Anaheim')],
 ['halloween-cartoon-club',item('Cozy Great Pumpkin Halloween Night | Charlie Brown-Inspired Fall Ambience & Jazz')],
 ['halloween-cartoon-club',item("Halloween Night in the 1990s | It's the Great Pumpkin, Charlie Brown | Fireplace Ambience")],
 ['halloween-cartoon-club',item('GARFIELD SCARY EPISODES DEEP DIVE! SPOOKEASY MANOR SEASON 3')],
 ['documentary-desk',item('INSIDE the Tupac trial with filmmaker & witness Mike Dorsey, NEW REVELATIONS - DEEP DIVE: Ep 40')],
 ['garden-ledger',{...item('Permaculture humaine #1 Présentation de la série','pt:indymotion.fr/2f2b99fa-3fe2-4141-8520-14296e580125'),language:'',provider:'PeerTube'}],
 ['cartoon-time-machine',{...item('The Shady Market of Public Domain Cartoon Tapes'),description:'My first video essay and my first video after a nearly 3 month hiatus.'}],
 ['cartoon-time-machine',{...item('These Cartoons Should NOT Exist | Bit City'),description:'Watch adults talk about cartoons for 45 minutes straight.'}],
 ['cartoon-time-machine',item('PUBLIC DOMAIN CARTOONS as HORRORS (Realm of Hopeful Horrors Lore & Speedpaint)')],
 ['cartoon-time-machine',item('Alex and Steve Life - FULL MOVIE 1 (Minecraft Animation)')],
 ['cartoon-time-machine',{...item('EPIC: The Musical - FULL MOVIE (with Canon Animations and Subtitles)'),description:'I edited my favourite animations together. This is not an official movie.'}],
 ['cartoon-time-machine',{...item('It Came From Public Domain! Episode 12: Space Thunder Kids'),description:'An old episode with a handful of funny commentators.'}],
];
test('Christmas specials survive fresh and cached admission with one history per production',()=>{
 const profileKey='christmas-cartoon-club';
 const rows=[
  ['04vOiOgbnjo',5781,"Rudolph & Frosty's Christmas in July (1979) 4K Restoration"],
  ['gYJLCX087mw',5840,"Rudolph and Frosty's Christmas in July (1979)"],
  ['6BgmlAoAd7M',4801,'Rudolph the Red Nosed Reindeer - The Movie 1998 (GoodTimes Pictures) English Dub'],
  ['SqQeHVpx08w',5005,'Rudolph the Red-Nosed Reindeer - The Movie (1998)'],
  ['DbD1jPxV0PA',1398,'Frosty winter wonderland full movie'],
  ['TMnk3WEzK48',4528,'Rudolph The Red-Nosed Reindeer And The Island of Misfit Toys (2001, Widescreen)'],
  ['ixCCEp2wr0o',11000,"Christmas Cartoons From The 1980's!!"]
 ].map(([id,duration,title])=>({...item(title,'yt:'+id),duration,description:'',account:'',query:'',url:'https://www.youtube.com/embed/'+id}));
 for(const file of ['the_dial_desktop.html','the_dial_mobile.html']){
  const lines=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8').split(/\r?\n/);
  const scope=vm.createContext({window:{RealSignalSourcePrograms:policy},v2Relevant:()=>false,
   v2ProgramTitleDeny:()=>[],v2ProgramFormats:()=>['episode'],v2Text:String});
  for(const name of ['v2SourceProgramAllowed','v2CandidateRelevant','v2TermHit']){
   vm.runInContext(lines.find(line=>line.startsWith('function '+name+'(')),scope);
  }
  const accepted=row=>scope.v2CandidateRelevant({profileKey,intent:'television'},row);
  for(const row of rows)assert.ok(accepted(row),file+' '+row.title);
  for(const change of [{duration:1200},{language:'fr'},{containsSyntheticMedia:true},{id:'yt:unreviewed'}]){
   assert.equal(accepted({...rows[0],...change}),false);
  }
 }
 const catalog=rows.map(row=>policy.sourceProgram(profileKey,row));
 assert.equal(policy.sourceProgramSeats(catalog).length,5);
 const state={items:catalog,cursor:0};
 assert.equal(policy.cartoonNext({items:catalog.slice(0,4),cursor:0},rows[0].id,[]),2,'skip the alternate upload of the same program');
 assert.equal(policy.cartoonNext(state,rows[0].id,[]),4,'prefer Frosty over a second Rudolph film when both are unseen');
 state.nextSkipped=[rows[0].id];
 assert.equal(policy.cartoonNext(state,rows[2].id,[]),4,'skipping a work also skips its other copies');
 const history=[];
 for(let n=0;n<5;n++){
  const index=policy.cartoonNext(state,'',history);
  const row=catalog[index];
  assert.ok(row&&!history.includes(row.sourceProgramKey),'unseen programs include previously passed titles');
  history.unshift(row.id,row.sourceProgramKey);
 }
 assert.equal(policy.cartoonNext(state,'',history),-1);
 state.catalogExhausted=true;
 assert.equal(catalog[policy.cartoonNext(state,'',history)].sourceProgramKey,history.at(-1));
});
test('quick openings yield to every unseen title and a full set of skips still advances',()=>{
 const items=['yt:ordinary','yt:DY2gyADL2Eg','yt:another'].map(id=>({id}));
 const state={items,cursor:0};
 assert.equal(policy.cartoonNext(state,'',[]),1);
 assert.equal(policy.cartoonNext(state,'',items.slice(1).map(i=>i.id)),0);
 state.pendingId=items[1].id;
 assert.equal(policy.cartoonNext(state,'',[]),0,'a return visit moves past an unfinished opening');
 state.nextSkipped=items.map(i=>i.id);
 assert.equal(policy.cartoonNext(state,items[0].id,[]),2,'oldest abandoned program wins after a full loop');
});
test('complete cartoon inventory requires every unseen work and a finished server read',()=>{
 const payload={source:'d1-source-catalog',unseenCatalogItems:2,candidateItems:[
  {id:'one',sourceProgramKey:'special'}, {id:'copy',sourceProgramKey:'special'}, {id:'old'}
 ]};
 const complete=()=>policy.completeCartoonCatalog('christmas-cartoon-club',payload,['old']);
 assert.equal(complete(),false);
 payload.candidateItems.push({id:'two'});
 assert.equal(complete(),true);
 assert.equal(policy.completeCartoonCatalog('movie-house',payload,['old']),false);
 payload.hydrating=true;
 assert.equal(complete(),false);
});
test('mixed-speed copies stay available while a faster transfer wins within the same work',()=>{
 const items=[{id:'yt:ixCCEp2wr0o'},{id:'yt:DbD1jPxV0PA'},{id:'yt:04vOiOgbnjo',sourceProgramKey:'july'},{id:'yt:om6OYVm3CJk',sourceProgramKey:'july'}];
 const state={items,cursor:0};
 assert.equal(policy.cartoonNext(state,'',[]),1);
 assert.equal(policy.cartoonNext(state,items[1].id,[items[1].id]),3);
 assert.equal(policy.cartoonNext(state,items[3].id,[items[3].id,items[1].id]),0);
});
test('observed wrong-format source programs cannot enter fresh or stored catalogs',()=>{
 for(const [profileKey,row] of observedFormatErrors){
  assert.equal(policy.allow(profileKey,row),false,profileKey+': '+row.title);
  assert.equal(catalogFallbackAllowed(row,{sourceCatalog:true,channel:profileKey}),false,'stored '+row.title);
 }
 for(const profileKey of ['cartoon-time-machine','christmas-cartoon-club','holiday-cartoon-club']){
  assert.equal(policy.allow(profileKey,item('Classic Cartoon Fireplace Ambience & Jazz')),false,profileKey);
 }
});
test('legitimate shows, documentaries and cartoon compilations retain eligibility',()=>{
 for(const [profileKey,title] of [
  ['game-show-archive','The Newlywed Game (1967) | FULL EPISODE | Game Show Rewind'],
  ['game-show-archive','Master Minds | FREE FULL EPISODE | Game Show Network'],
  ['halloween-cartoon-club','Casper the Friendly Ghost | Halloween Special | Full Episode'],
  ['christmas-cartoon-club','A Charlie Brown Christmas | Full Special'],
  ['documentary-desk','Murder Rap | Documentary Film'],
  ['documentary-desk','Deep Dive into Ocean Life | Full Documentary'],
  ['garden-ledger','Growing a Vegetable Garden | Full Program']
 ])assert.equal(policy.allow(profileKey,item(title)),true,title);
});
test('declared foreign-language PeerTube records cannot survive source catalog reads',()=>{
 const row={...item('Vegetable Gardening | Full Program'),provider:'PeerTube',language:'fr'};
 assert.equal(policy.allow('garden-ledger',row),false);
 assert.equal(catalogFallbackAllowed(row,{sourceCatalog:true,channel:'garden-ledger'}),false);
 assert.equal(policy.allow('garden-ledger',{...row,language:'en-US'}),true);
});
test('English PeerTube programs may discuss foreign places and traditions',()=>{
 const row={...item('Japanese Gardening | Full Documentary'),provider:'PeerTube',type:'video',url:'https://peertube.test/garden.mp4',rights:'Creative Commons Attribution',account:'Garden Programs',description:'A gardening program about Japanese landscape design.',language:'en'};
 assert.ok(qualifySourceItem(sourceProfile({profileKey:'garden-ledger'}),row));
});
test('self-described podcasts are rejected while unrelated podcast promotion is not evidence',()=>{
 for(const description of ['This podcast releases on Mondays - the least favorite day of Garfield.',"In this episode of the Backseat Driver Podcast, I discuss James Bond's cars."]){
  for(const profileKey of ['gearhead-garage','halloween-cartoon-club','documentary-desk']){
   const row={...item("Garfield's Halloween Adventure"),description};
   assert.equal(policy.allow(profileKey,row),false,description);
   assert.equal(catalogFallbackAllowed(row,{sourceCatalog:true,channel:profileKey}),false);
  }
 }
 for(const description of ['Full documentary. Plus, enjoy ad-free access to our podcast network.','Full documentary. Listen to our companion podcast below. This podcast releases on Mondays.','Featuring a racing driver and a podcast host.'])assert.equal(policy.allow('gearhead-garage',{...item('Racing with Giants | Full Documentary'),description}),true);
});
test('PeerTube detail hydration retains English language and rejects declared French before publication',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async input=>{
  const u=new URL(String(input));let body={items:[],data:[]};
  if(u.pathname.endsWith('/search/videos'))body={data:['fr','en','unknown'].map(lang=>({uuid:'language-'+lang,name:'Vegetable Gardening Full Program',language:{id:null,label:'Unknown'},duration:1800,aspectRatio:16/9,url:'https://peertube.test/videos/watch/language-'+lang,licence:{label:'Creative Commons Attribution'},account:{displayName:'Garden Programs'}}))};
  else if(u.pathname.includes('/api/v1/videos/'))body={duration:1800,description:'Vegetable gardening program',language:{id:u.pathname.endsWith('-unknown')?null:u.pathname.endsWith('-fr')?'fr':'en'},licence:{label:'Creative Commons Attribution'},files:[{fileUrl:'https://peertube.test/program.mp4',width:1280,height:720}]};
  return Response.json(body);
 };
 try{
  const result=await discoverSourceCatalog({profileKey:'garden-ledger'},{PEERTUBE_INSTANCES:'https://peertube.test'},0);
  const rows=result.items.filter(x=>x.provider==='PeerTube');
  assert.equal(rows.length,2,'reject declared French without coercing an empty language object to a false foreign-language code');
  assert.equal(rows.find(x=>x.id.endsWith('-en')).language,'en');
  assert.equal(rows.find(x=>x.id.endsWith('-unknown')).language,'');
 }finally{globalThis.fetch=original;}
});

const synthetic=[
 {...item('Classic Cartoon Full Episode'),containsSyntheticMedia:true},
 {...item('Classic Cartoon Full Episode'),status:{containsSyntheticMedia:true}},
 item('Classic Cartoon Full Episode | AI-generated'),
 {...item('Classic Cartoon Full Episode'),description:'This video was created entirely using AI.'},
 {...item('Classic Cartoon Full Episode'),description:'All visuals were generated with Sora.'},
 {...item('Classic Cartoon Full Episode'),description:'This is an AI-generated video for entertainment purposes.'},
 {...item('Classic Cartoon Full Episode'),description:'Created using AI.'},
 {...item('Car Restoration Full Program'),description:'This video contains AI-generated content. The restoration footage is created using AI video generation tools.'},
 {...item('Car Restoration Full Program'),description:'This video is created as a cinematic AI-generated automotive restoration documentary.'},
 {...item('Classic Cartoon Full Episode'),description:'The footage was created with the assistance of AI.'},
 {...item('Classic Cartoon Full Episode'),account:'EyeBible'},
 {...item('Classic Cartoon Full Episode'),channelId:'UCEKndy_m0UI1TALDsivTDUg'},
 {...item('The Most FEARLESS Woman in the BIBLE (2026): Full Movie of Judith | Animated Bible Story','youtube:0yGHkKFFvE0'),url:'https://www.youtube-nocookie.com/embed/0yGHkKFFvE0'}
];
test('all Source Suite profiles reject disclosed synthetic media and the confirmed AI uploader',()=>{
 for(const profileKey of [key,'gearhead-garage','documentary-desk','modern-movie-channel'])for(const row of synthetic){
  assert.equal(policy.allow(profileKey,row),false,profileKey+': '+JSON.stringify(row));
  assert.equal(catalogFallbackAllowed(row,{channel:profileKey,sourceCatalog:true}),false,'stored '+profileKey);
 }
});
test('AI subjects, original animation and negated disclosures are not synthetic-production evidence',()=>{
 for(const row of [item('Looney Tunes Full Episode'),item('A.I. Artificial Intelligence (2001) Full Movie'),item('Artificial Intelligence: A History | Documentary'),{...item('Classic Cartoon Full Episode'),description:'No AI-generated content. Original hand-drawn animation.'},{...item('Classic Cartoon Full Episode'),description:'This video was not created using AI.'},{...item('A History of Computer Art | Documentary'),description:'This film examines AI-generated images and their impact on working artists.'},{...item('Classic Cartoon Full Episode'),containsSyntheticMedia:false}]){
  assert.equal(policy.allow('documentary-desk',row),true,row.title);
 }
});
test('synthetic disclosure and uploader identity survive storage compaction',()=>{
 const row=compactCatalogItem({...item('Classic Cartoon Full Episode'),channelId:'channel-fixture',containsSyntheticMedia:true});
 assert.equal(row.channelId,'channel-fixture');assert.equal(row.containsSyntheticMedia,true);
 assert.equal(catalogFallbackAllowed(row,{channel:'gearhead-garage',sourceCatalog:true}),false);
});
test('D1 source responses recheck synthetic metadata after row deserialization',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async()=>new Response(JSON.stringify({data:[],items:[]}),{headers:{'content-type':'application/json'}});
 const rows=Array.from({length:15},(_,i)=>({id:'stored-'+i,source_identifier:'stored-'+i,title:'Field Biology Study Full Episode',description:'A long-form ecology field study.',provider:'YouTube',duration_seconds:1800,aspect_ratio:16/9,media_type:'embed',media_url:'https://www.youtube-nocookie.com/embed/abcdefghijk',rights:'Standard YouTube license',metadata_json:JSON.stringify({genreVerified:true,account:i===1?'EyeBible':'Field Studies',channelId:i===2?'UCEKndy_m0UI1TALDsivTDUg':'original-'+i,containsSyntheticMedia:i===0})}));
 const pending=[],env={realsignal_catalog:{prepare(sql){return {bind(){return {async all(){return {results:sql.includes('FROM programs')?rows:[]};}};}};}}};
 try{
  const response=await worker.fetch(new Request('https://api.example/api/v2/source/catalog',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({profileKey:'field-notes',minimumReady:5,rotation:0})}),env,{waitUntil(p){pending.push(p);}});
  assert.equal(response.status,200);const body=await response.json();assert.equal(body.source,'d1-source-catalog');
  assert.ok(body.items.length);assert.ok([...body.items,...body.candidateItems||[]].every(x=>!['stored-0','stored-1','stored-2'].includes(x.id)));
  assert.ok(body.items.every(x=>/^original-/.test(x.channelId)&&x.containsSyntheticMedia===false));
  await Promise.allSettled(pending);
 }finally{globalThis.fetch=original;}
});
test('canonical cartoon admission rejects the observed commentary, not actual television',()=>{
 const p=sourceProfile({profileKey:key});
 assert.equal(qualifySourceItem(p,item(bad)),null);
 assert.ok(qualifySourceItem(p,item('Thundercats Saturday Morning MARATHON | GenerationWB')));
 assert.ok(qualifySourceItem(p,item('Looney Tunes | Wile E. Coyote vs Road Runner Full Episodes | Warner Classics')));
});
test('stored cartoon rows use the same approved program gate',()=>{
 assert.equal(catalogFallbackAllowed(item(bad),{channel:key,sourceCatalog:true}),false);
 assert.equal(catalogFallbackAllowed(item('Classic Cartoon Full Episode'),{channel:key,sourceCatalog:true}),true);
});

test('editorial description boilerplate does not turn a full cartoon into commentary',()=>{
 const p=sourceProfile({profileKey:key});
 for(const description of ['Subscribe for behind the scenes.','Our channel discusses the history of animation.','Watch a recap on our other channel.']){
  assert.ok(qualifySourceItem(p,{...item('Classic Cartoon Full Episode'),description}),description);
 }
});

test('existing animated movie and feature-film forms remain eligible',()=>{
 const p=sourceProfile({profileKey:key});
 for(const description of ['A complete animated movie.','A complete animated feature film.']){
  assert.ok(qualifySourceItem(p,{...item('Joseph: Beloved Son, Rejected Slave, Exalted Ruler | Full Movie'),account:'Vision Video',description}),description);
 }
});
test('fresh YouTube discovery cannot publish commentary before it reaches stored-row qualification',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async input=>{const u=new URL(String(input));let body={data:[],total:0};
  if(u.hostname==='www.googleapis.com'&&u.pathname.endsWith('/search'))body={items:[{id:{videoId:'abcdefghijk'},snippet:{title:bad}}]};
  if(u.hostname==='www.googleapis.com'&&u.pathname.endsWith('/videos'))body={items:[{id:'abcdefghijk',snippet:{title:bad,description:'Classic animated series full episode.',channelTitle:'Cartoon Television',defaultAudioLanguage:'en',thumbnails:{maxres:{width:1280,height:720}}},contentDetails:{duration:'PT30M'},status:{embeddable:true,uploadStatus:'processed'}}]};
  return new Response(JSON.stringify(body),{headers:{'content-type':'application/json'}});
 };
 try{const result=await discoverSourceCatalog({profileKey:key},{YOUTUBE_API_KEY:'test-only'},0);assert.ok(result.lanes.length);assert.equal(result.items.some(x=>x.title===bad),false);}finally{globalThis.fetch=original;}
});

test('YouTube hydration rejects synthetic status and retains uploader/disclosure facts on accepted programs',async()=>{
 const original=globalThis.fetch,ids=['abcdefghijk','klmnopqrstu','uvwxyzABCDE'];
 globalThis.fetch=async input=>{const u=new URL(String(input));let body={data:[],total:0};
  if(u.hostname==='www.googleapis.com'&&u.pathname.endsWith('/search'))body={items:ids.map(videoId=>({id:{videoId},snippet:{title:'Looney Tunes Full Episodes'}}))};
  if(u.hostname==='www.googleapis.com'&&u.pathname.endsWith('/videos'))body={items:ids.map((id,i)=>({id,snippet:{title:'Looney Tunes Full Episodes',description:'Original classic cartoons full episodes.',channelTitle:i===1?'EyeBible':'WB Kids',channelId:i===1?'UCEKndy_m0UI1TALDsivTDUg':'verified-originals',defaultAudioLanguage:'en'},contentDetails:{duration:'PT30M'},status:{embeddable:true,containsSyntheticMedia:i===0}}))};
  return new Response(JSON.stringify(body),{headers:{'content-type':'application/json'}});
 };
 try{const result=await discoverSourceCatalog({profileKey:key},{YOUTUBE_API_KEY:'test-only'},0),rows=result.items.filter(x=>x.provider==='YouTube');
  assert.equal(rows.length,1);assert.match(rows[0].url,/uvwxyzABCDE/);assert.equal(rows[0].channelId,'verified-originals');assert.equal(rows[0].containsSyntheticMedia,false);
 }finally{globalThis.fetch=original;}
});
test('YouTube admission examines the full description before storage truncation',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async input=>{const u=new URL(String(input));let body={data:[],total:0};
  if(u.hostname==='www.googleapis.com'&&u.pathname.endsWith('/search'))body={items:[{id:{videoId:'abcdefghijk'},snippet:{title:'Looney Tunes Full Episodes'}}]};
  if(u.hostname==='www.googleapis.com'&&u.pathname.endsWith('/videos'))body={items:[{id:'abcdefghijk',snippet:{title:'Looney Tunes Full Episodes',description:'Original cartoons. '.repeat(150)+'This video was created using AI.',channelTitle:'Cartoon Television',defaultAudioLanguage:'en'},contentDetails:{duration:'PT30M'},status:{embeddable:true}}]};
  return new Response(JSON.stringify(body),{headers:{'content-type':'application/json'}});
 };
 try{const result=await discoverSourceCatalog({profileKey:key},{YOUTUBE_API_KEY:'test-only'},0);assert.equal(result.items.length,0);}finally{globalThis.fetch=original;}
});
test('PeerTube detail disclosures also prevent publishing generated programs',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async input=>{const u=new URL(String(input));let body={data:[],items:[]};
  if(u.pathname==='/api/v1/search/videos')body={data:[{uuid:'cartoon-fixture',name:'Looney Tunes Full Episodes',description:'Original classic cartoon full episodes.',duration:1800,aspectRatio:16/9,licence:{label:'Creative Commons Attribution'}}]};
  if(u.pathname==='/api/v1/videos/cartoon-fixture')body={description:'Created using AI.',duration:1800,licence:{label:'Creative Commons Attribution'},files:[{fileUrl:'https://video.example/cartoon.mp4',width:1280,height:720}]};
  return new Response(JSON.stringify(body),{headers:{'content-type':'application/json'}});
 };
 try{const result=await discoverSourceCatalog({profileKey:key},{},0);assert.equal(result.items.length,0);}finally{globalThis.fetch=original;}
});
test('cartoon-only policy rejects explainers without poisoning unrelated documentary or actual episode descriptions',()=>{
 for(const title of ['Family Dog Full Game Longplay (SNES) | Forgotten 90s Cartoon Classic Full Walkthrough',"Guess The Cartoon THEME SONG Challenge (50 Shows from the 1980’s)",'THE LIFE AND TIMES OF PUBLIC DOMAIN VHS (PART TWO)'])assert.equal(policy.allow(key,item(title)),false,title);
 assert.equal(policy.allow(key,item(bad)),false);
 assert.equal(policy.allow(key,item('What Happened To Thundercats? Animated Series Explained')),false);
 assert.equal(policy.allow(key,item('Giu dal Nido - A new animated series made in Blender combined')),false);
 assert.equal(policy.allow(key,item('Classic Cartoon Full Episode')),true);
 assert.equal(policy.allow('documentary-desk',item('The History of Animation - Facts About Thundercats')),true);
 assert.equal(policy.allow(key,{...item('Classic Cartoon Full Episode'),description:'Our channel also discusses facts about animation.'}),true);
});
function legacyRelevance(source,scope,profile,initialized=false){
 scope.V2_PREVIEW_PROFILES={[profile.profileKey||key]:profile};scope.V2_SOURCE_TOPIC_OVERRIDES={};scope.V2_SOURCE_COMMON_DENY=[];
 for(const name of ['v2Text','v2TextUnique','v2SourceTokens','v2QueryTokens','v2TermHit','v2ProgramTopics','v2ProgramDeny','v2ProgramTitleDeny','v2ProgramCategoryOkay','v2ProgramFormats','v2StrictProgramFallback','v2Relevant','v2SourceProgramAllowed','v2CandidateRelevant']){
  const line=source.match(new RegExp('^ ?function '+name+'\\([^\\n]+','m'));
  if(line)vm.runInContext(line[0],scope);
 }
 for(const marker of ['/* SOURCE SUITE PLAYBACK RECOVERY:','/* CARTOON TIME MACHINE ERA PROGRAMMING:']){
  const start=source.indexOf(marker),end=source.indexOf('</script>',start);vm.runInContext(source.slice(start,end),scope);
 }
 const final=source.indexOf('var baseRelevant=v2Relevant;'),start=source.lastIndexOf('(function(){',final),end=source.indexOf('</script>',final);
 vm.runInContext(source.slice(start,end),scope);
 if(initialized)vm.runInContext(source.slice(source.indexOf('const V2_SOURCE_MODE_GROUPS='),source.indexOf('function v2ProgramTopics(')),scope);
}
function client(file,programs,options={}){
 const source=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8').replace(/\r\n/g,'\n'),start=source.indexOf('async function v2LoadProfile('),end=source.indexOf('\nfunction v2RejectEmbed(',start),saved=[];
 let lane,providerCalls=0;
 const server=async()=>{providerCalls++;return options.serverPending||lane;};
 const profile={...sourceProfile({profileKey:key}),name:'Cartoon Time Machine',intent:'animation',providers:['youtube'],serverOnly:true,...options.profile},state={items:options.active||[],cursor:0};
 const scope={window:{RealSignalSourcePrograms:policy},location:{search:''},URLSearchParams,v2PreviewState:{555:state},v2PreviewInflight:{},V2_SOURCE_CACHE_VERSION:50,V2_SOURCE_MIN_CATALOG:12,V2_SOURCE_CACHE_TTL:60000,V2_SOURCE_CATALOG_SIZE:96,
 store:{get:k=>k==='v2source:'+profile.name?options.cached||null:null,set:(_key,value)=>saved.push(value)},v2NextRotation:()=>0,v2ServerSourceCatalog:server,v2Recent:()=>options.recent||[],
 v2Unique:xs=>[...new Map(xs.map(x=>[x.id,x])).values()],v2MergeCatalog:(_p,a,b)=>[...new Map(a.concat(b).map(x=>[x.id,x])).values()],v2CatalogOrder:(_k,x)=>x,v2Landscape:()=>true,v2ProfileRuntimeOkay:()=>true,v2SourceHealth:()=>({}),refreshGuideData(){},nlog(){},setTimeout:()=>0,Date,Promise};
 vm.createContext(scope);legacyRelevance(source,scope,profile,options.initialized);const prune=source.match(/^function v2PruneSourcePrograms\([^\n]+/m);if(prune)vm.runInContext(prune[0],scope);const pilot=source.match(/^function v2DocumentaryPilot\([^\n]+/m);if(pilot)vm.runInContext(pilot[0],scope);vm.runInContext(source.slice(start,end),scope);
 return {state,saved,get providerCalls(){return providerCalls;},start(){lane={provider:'Server Catalog',items:programs||[item(bad,'bad'),item('Classic Cartoon Full Episode','good')]};return scope.v2LoadProfile({num:555},profile,1);},async load(){await this.start();await new Promise(r=>setImmediate(r));}};
}
for (const file of ['the_dial_desktop.html','the_dial_mobile.html']) {
 test(file+': a full refresh with only ineligible leftovers releases the oldest qualified cartoon',async()=>{
  const profile={profileKey:'christmas-cartoon-club',intent:'television'};
  const active=[item('Christmas Cartoon Full Episode','one'),item('Christmas Special Full Episode','two')];
  for(const complete of [false,true]){
   const session=client(file,[],{profile,active,recent:['two','one'],
    serverPending:Promise.resolve({items:[],health:{server:true,complete}})});
   await session.load();
   assert.equal(session.state.catalogExhausted,complete);
   assert.equal(policy.cartoonNext(session.state,'two',['two','one']),complete?0:-1);
  }
  const fresh=client(file,[],{profile,active,recent:['two','one'],
   serverPending:Promise.resolve({items:[item('Santa Christmas Special Full Episode','fresh')],health:{server:true,complete:true}})});
  await fresh.load();
  assert.equal(fresh.state.catalogExhausted,false);
  assert.equal(policy.cartoonNext(fresh.state,'two',['two','one']),2);
 });
}
for(const file of ['the_dial_desktop.html','the_dial_mobile.html'])test(file+': AI rows are removed from fresh server replies, saved caches and active shelves',async()=>{
 const good=item('Classic Cartoon Full Episode','good'),badRow={...synthetic[5],id:'ai'};
 const fresh=client(file,[badRow,good],{profile:{profileKey:'documentary-desk'}});await fresh.load();
 assert.deepEqual(Array.from(fresh.state.items,x=>x.id),['good']);
 const cached={version:50,at:Date.now(),items:[badRow,...Array.from({length:12},(_,i)=>({...good,id:'good-'+i}))]};
 const retained=client(file,[],{cached,active:[badRow,good]});await retained.load();
 assert.ok(retained.state.items.length);assert.ok(retained.state.items.every(x=>x.id!=='ai'));
 assert.ok(retained.saved.length);assert.ok(retained.saved.every(x=>x.items.every(i=>i.id!=='ai')));
 assert.equal(retained.saved[0].at,cached.at,'pruning must not reset cache age');
});
for(const file of ['the_dial_desktop.html','the_dial_mobile.html'])test(file+': holiday ambience is pruned from early replies, active shelves and saved caches',async()=>{
 const good=item('Casper Halloween Special Full Episode','good'),badRow=item('Charlie Brown Halloween Fireplace Ambience & Jazz','bad');
 const profile={profileKey:'halloween-cartoon-club',intent:'television',match:['halloween','casper'],topics:['halloween'],formats:['full episode'],deny:[]};
 const fresh=client(file,[badRow,good],{profile});await fresh.load();assert.deepEqual(Array.from(fresh.state.items,x=>x.id),['good']);
 const cached={version:50,at:Date.now(),items:[badRow,...Array.from({length:12},(_,i)=>({...good,id:'good-'+i}))]};
 const retained=client(file,[],{profile,cached,active:[badRow,good]});await retained.load();
 assert.ok(retained.state.items.length);assert.ok(retained.state.items.every(x=>x.id!=='bad'));
 assert.ok(retained.saved.every(x=>x.items.every(i=>i.id!=='bad')));assert.equal(retained.saved[0].at,cached.at);
});
for(const file of ['the_dial_desktop.html','the_dial_mobile.html'])test(file+': both early and final server shelves are requalified before cache/guide publication',async()=>{
 const h=client(file);await h.load();assert.deepEqual(Array.from(h.state.items,x=>x.id),['good']);assert.ok(h.saved.length);assert.ok(h.saved.every(x=>x.items.every(i=>i.id==='good')));
});
for (const file of ['the_dial_desktop.html', 'the_dial_mobile.html']) {
  test(file + ': one catalog response publishes and persists once', async () => {
    const h = client(file);
    await h.load();
    assert.equal(h.providerCalls, 1);
    assert.equal(h.saved.length, 1);
  });

  test(file + ': a qualified unseen program in a shallow cache is ready while the server refills', async () => {
    const available = item('Classic Cartoon Full Episode', 'unseen');
    const cached = { version: 50, at: Date.now(), items: [available] };
    const h = client(file, [], { cached, serverPending: new Promise(() => {}) });
    h.start();
    assert.deepEqual(Array.from(h.state.items, row => row.id), ['unseen']);
  });

  test(file + ': concurrent loads share a single request and keep previously qualified programs', async () => {
    const retained = item('Classic Cartoon Full Episode', 'retained');
    const discovered = item('Classic Cartoon Full Episode', 'discovered');
    let finish;
    const serverPending = new Promise(resolve => { finish = resolve; });
    const h = client(file, [], {
      cached: { version: 50, at: Date.now(), items: [retained] },
      serverPending, recent: ['retained'],
    });
    const first = h.start(), second = h.start();
    assert.equal(h.providerCalls, 1);
    finish({ provider: 'Server Catalog', items: [discovered] });
    await Promise.all([first, second]);
    assert.deepEqual(Array.from(h.state.items, row => row.id).sort(), ['discovered', 'retained']);
    assert.equal(h.saved.length, 1);
  });

  test(file + ': a verified program is available after server-confirmed exhaustion', async () => {
    const watched = item('Classic Cartoon Full Episode', 'seen');
    const serverPending = Promise.resolve({ provider: 'Server Catalog', items: [watched], health: { catalogExhausted: true } });
    const h = client(file, [], { recent: ['seen'], serverPending });
    await h.load();
    assert.deepEqual(Array.from(h.state.items, row => row.id), ['seen']);
    assert.equal(h.state.catalogExhausted, true);
  });

  test(file + ': a shallow cache with only watched programs waits for the server catalog', async () => {
    const watched = item('Classic Cartoon Full Episode', 'seen');
    const unseen = item('Another Classic Cartoon Full Episode', 'unseen');
    const h = client(file, [unseen], { cached: { version: 50, at: Date.now(), items: [watched] }, recent: ['seen'] });
    const loading = h.start();
    assert.equal(h.state.items.length, 0);
    await loading;
    assert(h.state.items.some(row => row.id === 'unseen'));
  });
}

for(const file of ['the_dial_desktop.html','the_dial_mobile.html'])test(file+': fresh server-approved episodes survive the actual stricter legacy relevance wrappers',async()=>{
 const programs=[{...item('Recess First Full Episode | The Break In / The New Kid | S1 E1','recess'),description:'Full episode of Recess.',account:'Disney Channel Animation'},item('Looney Tunes | Wile E. Coyote vs Road Runner Full Episodes | Warner Classics','looney')];
 const h=client(file,programs);await h.load();assert.deepEqual(Array.from(h.state.items,x=>x.id),['recess','looney']);
});
for(const file of ['the_dial_desktop.html','the_dial_mobile.html'])test(file+': permissive legacy relevance cannot bypass the cartoon gate; a missing policy asset does not break other profiles',()=>{
 const source=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),gate=(source.match(/function v2SourceProgramAllowed\(profile,item\)\{[^\n]+/)||[''])[0]+'\n'+source.match(/function v2CandidateRelevant\(profile,item\)\{[^\n]+/)[0];
 const scope={window:{RealSignalSourcePrograms:policy},v2Text:v=>String(v||''),v2Relevant:()=>true};vm.createContext(scope);vm.runInContext(gate,scope);
 assert.equal(scope.v2CandidateRelevant({profileKey:key,intent:'animation'},item(bad)),false);
 delete scope.window.RealSignalSourcePrograms;
 assert.equal(scope.v2CandidateRelevant({profileKey:'documentary-desk'},item('Facts About Cartoons')),true);
 assert.equal(scope.v2CandidateRelevant({profileKey:key},item('Full Cartoon Episode')),false);
});

const gardenEpisode=(title="Growing a Greener World Episode 1202 - In Susan's Garden",extra={})=>({...item(title,'yt:gN0-WLMyQPc'),account:'Growing a Greener World',channelSeed:'@ggwtv',description:'A tour of a home vegetable and botanical garden.',duration:1526,...extra});
test('Garden Ledger uses bounded TV upload feeds instead of quota-sensitive broad searches',()=>{
 const p=sourceProfile({profileKey:'garden-ledger'});
 assert.ok(p.youtubeChannelHandles.includes('@ggwtv'));
 assert.ok(p.youtubeChannelHandles.includes('@GardenSMARTTV'));
 assert.equal(p.youtubeSearchOnViewer,false);assert.equal(p.youtubeSearchOnMaintenance,false);
 assert.ok(p.youtubeChannelPageWindow>=2);assert.equal(p.youtubeChannelDiscoveryOnMaintenance,false);
});
test('Garden Ledger qualifies named full gardening shows without mistaking their footer for the program',()=>{
 const p=sourceProfile({profileKey:'garden-ledger'});
 for(const row of [gardenEpisode(),gardenEpisode('GardenSMART @ Gibbs Gardens',{account:'GardenSMARTTV',description:'A botanical garden tour. Listen to our companion podcast. Affiliate links support the program.'})]){
  assert.ok(qualifySourceItem(p,row),row.title);
  assert.equal(catalogFallbackAllowed(row,{sourceCatalog:true,channel:'garden-ledger'}),true,'stored '+row.title);
 }
});
test('Garden Ledger rejects the actual podcast variants and unrelated livestock while preserving real garden tours',()=>{
 for(const row of [gardenEpisode('Episode 299 - Solutions: Guerrilla Gardening',{account:'corbett',description:'Original post https://corbettreport.com/episode-299-solutions-guerrilla-gardening/'}),gardenEpisode('A Small Farm Needs Animals and Grains: The Real Difference From a Garden'),gardenEpisode('Livestock Auction | Full Program')]){
  assert.equal(policy.allow('garden-ledger',row),false,row.title);
  assert.equal(catalogFallbackAllowed(row,{sourceCatalog:true,channel:'garden-ledger'}),false);
 }
 assert.equal(policy.allow('garden-ledger',gardenEpisode('Guerrilla Gardening | Full Garden Tour',{account:'Community Garden TV'})),true);
});
test('Garden Ledger enforces full-program runtime, landscape and declared English on stored rows',()=>{
 for(const row of [gardenEpisode(undefined,{duration:899}),gardenEpisode(undefined,{aspectRatio:9/16}),gardenEpisode(undefined,{language:'fr'}),gardenEpisode(undefined,{description:'This video contains AI-generated content.'})])assert.equal(catalogFallbackAllowed(row,{sourceCatalog:true,channel:'garden-ledger'}),false);
});
test('Garden Ledger rejects program self-described podcasts, tutorials and political commentary without rejecting companion promotion',()=>{
 for(const description of ['A gardening podcast about growing vegetables.','This full program is a how-to tutorial on growing vegetables.','Political commentary on the current election.']){
  const row=gardenEpisode('Vegetable Gardening | Full Program',{description});
  assert.equal(qualifySourceItem(sourceProfile({profileKey:'garden-ledger'}),row),null,description);
  assert.equal(catalogFallbackAllowed(row,{sourceCatalog:true,channel:'garden-ledger'}),false,description);
 }
 assert.ok(qualifySourceItem(sourceProfile({profileKey:'garden-ledger'}),gardenEpisode(undefined,{description:'Touring a vegetable garden. Listen to our companion podcast.'})));
});
test('Garden Ledger retains the pre-existing on-topic long-form food-forest program',()=>{
 const row=gardenEpisode('Food Forest⧸Medicine Forest | Phantom Rickshaw Life',{account:'Phantom Rickshaw Life',provider:'PeerTube',type:'video',url:'https://video.example/forest.mp4',rights:'Creative Commons Attribution',duration:1467,description:'Emily explains the planning of her food forest.'});
 assert.ok(qualifySourceItem(sourceProfile({profileKey:'garden-ledger'}),row));
});
test('Garden Ledger upload hydration does not let one series consume the entire candidate budget',async()=>{
 const original=globalThis.fetch;let searches=0,hydratedIds=[];
 globalThis.fetch=async input=>{
  const u=new URL(String(input));let body={items:[],data:[]};
  if(u.pathname.endsWith('/search'))searches++;
  if(u.pathname.endsWith('/channels')){const family=/gardensmart/i.test(u.search)?'gsm':'ggw';body={items:[{contentDetails:{relatedPlaylists:{uploads:family}}}]};}
  if(u.pathname.endsWith('/playlistItems')){const family=u.searchParams.get('playlistId'),page=Number(u.searchParams.get('pageToken')||0);body={items:Array.from({length:50},(_,i)=>({snippet:{resourceId:{videoId:family+String(page*50+i).padStart(8,'0')},title:(family==='ggw'?'Growing a Greener World':'GardenSMART')+' Episode '+(page*50+i),channelTitle:family==='ggw'?'Growing a Greener World':'GardenSMARTTV'}})),...(page<3?{nextPageToken:String(page+1)}:{})};}
  if(u.pathname.endsWith('/videos')&&u.hostname==='www.googleapis.com'){const ids=u.searchParams.get('id').split(',');hydratedIds.push(...ids);body={items:ids.map(id=>({id,snippet:{title:(id.startsWith('ggw')?'Growing a Greener World':'GardenSMART')+' Episode '+id.slice(3),description:'Botanical garden tour and vegetable gardening.',channelTitle:id.startsWith('ggw')?'Growing a Greener World':'GardenSMARTTV',defaultAudioLanguage:'en'},contentDetails:{duration:'PT25M'},status:{embeddable:true}}))};}
  return Response.json(body);
 };
 try{const plan=sourceCatalogTasks({profileKey:'garden-ledger'},{YOUTUBE_API_KEY:'test-only'},0,{maintenance:true}),lanes=await Promise.all(plan.tasks),result={items:lanes.flatMap(x=>x.items||[])};assert.equal(searches,0);assert.equal(hydratedIds.length,150);assert.equal(hydratedIds.filter(id=>id.startsWith('ggw')).length,75);assert.ok(result.items.length>=20);assert.ok(result.items.some(x=>x.account==='Growing a Greener World'));assert.ok(result.items.some(x=>x.account==='GardenSMARTTV'));assert.equal(new Set(result.items.map(x=>x.id)).size,result.items.length);}
 finally{globalThis.fetch=original;}
});
for(const file of ['the_dial_desktop.html','the_dial_mobile.html'])test(file+': initialized Garden Ledger retains cached full programs without a refetch',async()=>{
 const good=gardenEpisode('GardenSMART @ Gibbs Gardens',{account:'GardenSMARTTV',description:'Botanical garden tour. Companion podcast and affiliate links below.'});
 const cached={version:50,at:Date.now(),items:Array.from({length:12},(_,i)=>({...good,id:'good-'+i}))};
 const h=client(file,[],{profile:sourceProfile({profileKey:'garden-ledger'}),cached,initialized:true});await h.load();assert.equal(h.state.items.length,12);assert.equal(h.providerCalls,0);assert.ok(h.saved.every(value=>value.at===cached.at));
});
for(const file of ['the_dial_desktop.html','the_dial_mobile.html'])test(file+': actual source client retains a GardenSMART episode with a podcast footer',async()=>{
 const good=gardenEpisode('GardenSMART @ Gibbs Gardens',{account:'GardenSMARTTV',description:'Botanical garden tour. Subscribe to our companion podcast; affiliate links below.'});
 const bad=gardenEpisode('Episode 299 - Solutions: Guerrilla Gardening',{id:'pt:old-podcast',account:'corbett',description:'Original post https://corbettreport.com/episode-299-solutions-guerrilla-gardening/'});
 const h=client(file,[bad,good],{profile:sourceProfile({profileKey:'garden-ledger'})});await h.load();assert.deepEqual(Array.from(h.state.items,x=>x.title),[good.title]);
});
for(const file of ['the_dial_desktop.html','the_dial_mobile.html'])test(file+': Garden Ledger does not bypass editorial checks if its policy asset is missing',()=>{
 const source=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),scope={window:{},v2Text:v=>String(v||''),v2Relevant:()=>true};
 vm.createContext(scope);vm.runInContext(source.match(/^function v2SourceProgramAllowed\([^\n]+/m)[0]+'\n'+source.match(/^function v2CandidateRelevant\([^\n]+/m)[0],scope);
 assert.equal(scope.v2CandidateRelevant({profileKey:'garden-ledger'},gardenEpisode()),false);
});
