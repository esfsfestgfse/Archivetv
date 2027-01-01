const assert = require('node:assert/strict');
const { test } = require('node:test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const root = path.join(__dirname, '..');
const { rotationContext } = require('./ia-storage-test-helper');
const modules = Promise.all(['realsignal_api_v2_worker.js', 'ia_file_contract.js'].map(file => import(pathToFileURL(path.join(root, file)))));
let fixtureId = 0;
test('API, relay and browser builds apply the same film checks', () => {
  function policy(file) {
    const src = fs.readFileSync(path.join(root,file),'utf8').replaceAll('\r\n','\n');
    const label = src.indexOf('// Search terms like "crime"');
    assert.ok(label > 0, file);
    return src.slice(src.lastIndexOf('  if (', label), src.indexOf("\n  if (station === '108')",label));
  }
  const expected = policy('ia_file_contract.js');
  for (const file of ['the_dial_desktop.html','the_dial_mobile.html','afterglow_ais_relay_worker.js'])
    assert.equal(policy(file),expected,file);
});

test('IA feature films reject civic, gaming, retrospective and war keyword collisions in fresh and saved rows', async () => {
  const [, { iaReviewedFileAllowed, qualifyIaFileRecord }] = await modules;
  for (const [channel, title, subject] of [
    [102, 'Aerial Gunner (1943)', 'Western,western film,cowboy'],
    [102, 'Unrelated upload', 'cowboy,western blot,film western'],
    [100, 'Automan (1983) Complete · Automan E01 - Automan', 'science fiction'],
    [100, 'Bogeyman II 1984 VHS Rip', 'slasher,monster movie'],
    [108, 'Filmography Sydney Greenstreet · Christmas in Connecticut', 'film noir'],
    [100, 'The George Pal Collection · The Naked Jungle', 'space,puppets'],
    [102, 'Mormon Pioneers (Part 1)', 'Western,LDS Movie'],
    [102, '110903 Western Michigan', 'College Football'],
    [102, 'Western MASS Interfaith Coalition for Peace', 'Interfaith Coalition,Western Massachusetts'],
    [102, 'Meeting: 9/8/1998', 'Town Hall,Western New England News'],
    [102, '18 Wheels of Steel', 'Norfolk and Western Railway'],
    [102, '10 Medieval Western European Monasteries', 'Schwerpunkt'],
    [102, 'From Eastern Germany to Western Germany', 'politics'],
    [108, 'The Complete Sandyhook Archive (Videos, Documents, Calls)', 'crime'],
    [102, 'America Enters The War (1942)', 'Western Front, War Film'],
    [102, 'Stalingrad Part One WAR FILM', 'western'],
    [102, '10700 input western mt fair #2', 'Montana'],
    [102, '100 Años De Western En Hollywood (TVE2)', 'western'],
    [102, '100 Years Of The Hollywood Western - Gene Hackman', 'western'],
    [102, 'KZXcellent Livestream: Two Games of Super Mario Party', 'Western Land'],
    [102, 'The Road To Our Church Book Study', 'western civilization'],
    [102, 'Western Waters', 'Public Access TV, Community Media'],
    [102, 'Centennial (1978)', 'Western,miniseries'],
    [102, 'Clearing German Minefields', 'WW2,Western Front'],
    [108, '01/26/12 Hate Crime Forum', 'crime'],
    [108, 'Halloween 1978', 'film,slasher,mystery'],
    [108, 'M (1931) with commentary by Anton Kaes', 'film noir']
  ]) {
    const film = {identifier: 'upload::title.mp4', title, subject, media: { type: 'video', width: 720,
      height: 480, runtime: 5400, verification: 'transport', verifiedAt: Date.now(), url: 'https://archive.org/download/upload/title.mp4'}};
    assert.equal(iaReviewedFileAllowed(film,channel), false, title);
    assert.equal(iaReviewedFileAllowed({...film,title:'Feature',meta:{title,subject}},channel),false,title);
    assert.equal(qualifyIaFileRecord(film,{channel:String(channel),iaRepair:true}).accepted, false, title);
  }
  assert.equal(iaReviewedFileAllowed({identifier:'youtube-AuQvd_5IFeg', title:'\u0627 Gunslinger', subject:'People & Blogs,cowboy'},102),false);
  assert.ok(iaReviewedFileAllowed({identifier:'filmography-sydney-greenstreet::1941 - The Maltese Falcon.mp4', title:'Filmography: Sydney Greenstreet'},108));
  assert.ok(iaReviewedFileAllowed({identifier:'20220110_20220110_1602::The Time Machine (1960).mp4', title:'The George Pal Collection'},100));
  assert.ok(iaReviewedFileAllowed({title:'Godzilla',subject:'Kaiju,Monster Movie'},100));
  assert.ok(iaReviewedFileAllowed({identifier:'series-1948::episode-0.mp4',title:'Noir Feature (1948)',subject:'film noir'},108));
  assert.ok(iaReviewedFileAllowed({title:'Rocky Mountain Mystery',subject:'Randolph Scott,western'},102));
  assert.ok(iaReviewedFileAllowed({title:'Blueberry',subject:['neo-western','film']},102));
  for (const [channel, title] of [[102,'A Fistful of Dollars'],[102,'Blueberry (2004)'],[102,'War of the Wildcats'],
    [108,'Animal Kingdom (2010)'],[108,'Murder in the Blue Room'],[108,'11:14 (2003)'],[103,'A Funny Thing Happened on the Way to the Forum']]) {
    assert.ok(iaReviewedFileAllowed({ title },channel),title);
  }
});

const row = (file, extra = {}) => ({ identifier: 'benson::' + file, title: 'Benson television sitcom full episode', language: 'eng',
  media: { type: 'video', url: 'https://archive.org/download/benson/' + file, runtime: 1514, width: 640, height: 480, verification: 'transport', verifiedAt: Date.now() }, ...extra });
async function fixture() {
  const { default: api, SessionRotation } = await import(pathToFileURL(path.join(root, 'realsignal_api_v2_worker.js')) + '?fixture=' + fixtureId++);
  const objects = new Map(), pending = [], forwarded = [], queueBodies = [];
  let incoming = [row('A.mp4'), row('B.mp4'), row('C.mp4')];
  const env = { RELAY: { fetch: async request => {
    forwarded.push(new URL(request.url).pathname);
    if (new URL(request.url).pathname === '/ia/queue') queueBodies.push(await request.clone().json());
    return Response.json({ ready: incoming.length, items: incoming, candidateItems: incoming });
  } }, ROTATION: { getByName(name) {
    if (!objects.has(name)) objects.set(name, new SessionRotation(rotationContext(), {}));
    return objects.get(name);
  } } };
  const request = (route, body) => api.fetch(new Request('https://api.invalid/api/v3/ia/' + route, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), env, { waitUntil: promise => pending.push(promise) });
  return { request, env, incoming: rows => { incoming = rows; }, objects, pending, forwarded, queueBodies };
}

async function catalogFixture(rows) {
  const f = await fixture(), [{ compactCatalogItem }] = await modules;
  const records = rows.map(compactCatalogItem).map(item => ({
    id: item.id, provider: item.provider, source_identifier: item.sourceIdentifier,
    title: item.title, description: item.description, duration_seconds: item.duration,
    aspect_ratio: item.aspectRatio, media_type: item.mediaType, media_url: item.mediaUrl,
    metadata_json: JSON.stringify(item), year: item.year,
  }));
  f.batches = [];
  f.env.realsignal_catalog = {
    prepare(sql) { return { bind(...args) { return {
      sql, args, all: async () => ({ results: /FROM programs p/.test(sql) ? records : [] }),
      first: async () => null, run: async () => ({ success: true }),
    }; } }; },
    async batch(statements) { f.batches.push(statements); },
  };
  return f;
}

// Queue mechanics use an unrestricted station so genre admission cannot obscure the behavior under test.
test('standard IA fast catalogs reject cached podcasts, fan productions and portraits without requiring unknown metadata',async()=>{
  const bad=[row('podcast.mp4',{title:'A Bud & A Bowl Show HD 420 Podcast Winter Camping'}),row('fan.mp4',{title:'A Fanmade Movie'}),
    row('portrait.mp4',{title:'Police vs Fire Boxing Tourny #shorts',media:{type:'video',url:'https://archive.org/download/boxing/short.mp4',runtime:1320,width:360,height:640}})];
  const unknown=row('unknown.mp4',{title:'Original full sports program',media:{type:'video',url:'https://archive.org/download/benson/unknown.mp4'}});
  const f=await catalogFixture([...bad,unknown,...Array.from({length:18},(_,i)=>row('good-'+i+'.mp4'))]);
  const p=await(await f.request('queue',{channel:'205',serverCatalog:true,sessionId:'global-video-policy',count:3,viewerRecentIds:[]})).json();
  assert.equal(p.items.length,3);assert.ok(p.candidateItems.every(item=>!bad.some(b=>b.identifier===item.identifier)),'old D1 rows cannot bypass global TV policy');
  assert.ok(p.candidateItems.some(item=>item.identifier===unknown.identifier),'missing metadata is not proof of forbidden content');
  await Promise.all(f.pending);
});

test('known-only policy is identical on server, desktop and mobile without banning original short cartoons, radio or studio satire',async()=>{
  const {iaKnownVideoPolicyViolation:server}=await import('../ia_file_contract.js'),vm=require('node:vm');
  const samples=[row('short.mp4',{title:'Original cartoon shorts'}),row('satire.mp4',{title:'A studio comedy parody'}),
    row('unknown.mp4',{title:'A complete episode',media:{type:'video',url:'https://archive.org/download/a/b.mp4'}}),
    row('radio.mp3',{title:'Podcast',media:{type:'audio'}}),row('feature.mp4',{title:'Portrait of Jennie'}),row('feature.mp4',{title:'Vertical Limit'}),row('bad.mp4',{title:'Fan-made Movie'}),
    row('bad.mp4',{title:'Video pod-cast'}),row('bad.mp4',{title:'A film',media:{type:'video',aspectRatio:0.5625}}),
    row('FANEDIT Reconstruction.mp4',{title:'Halloween TV · MonsterVision'}),row('fanfic.mp4',{title:'Fanfic movie'}),row('reaction.mp4',{title:'A reaction video'})];
  assert.deepEqual(samples.map(server),[false,false,false,false,false,false,true,true,true,true,true,true]);
  for(const file of ['the_dial_desktop.html','the_dial_mobile.html']){
    const text=fs.readFileSync(path.join(root,file),'utf8'),s={};vm.createContext(s);
    vm.runInContext(text.slice(text.indexOf('function iaKnownVideoPolicyViolation('),text.indexOf('function iaModernGameShowAllowed('))+';check=iaKnownVideoPolicyViolation;',s);
    assert.deepEqual(samples.map(s.check),samples.map(server),file);
  }
});

test('orientation admission uses geometry and explicit format labels, not ordinary movie names',async()=>{
  const {iaKnownVideoPolicyViolation:bad}=await import('../ia_file_contract.js');
  for(const title of ['Portrait of Jennie','Vertical Limit','A Portrait of an Artist'])
    assert.equal(bad(row('feature.mp4',{title})),false,title+' is not an orientation declaration');
  for(const title of ['Portrait video','Filmed in portrait','Vertical format','A clip 9:16','Boxing #shorts'])
    assert.equal(bad({title}),true,title);
  assert.equal(bad(row('feature.mp4',{title:'Portrait of Jennie',media:{type:'video',width:360,height:640}})),true,'actual portrait geometry still wins');
});

test('ordinary IA admission enforces known selected-file length and language without rejecting unknown metadata',async()=>{
  const {catalogFallbackAllowed}=await import('../realsignal_api_v2_worker.js');
  const cases=[
    ['100',row('clip.mp4',{media:{type:'video',url:'https://archive.org/download/a/clip.mp4',runtime:240,width:640,height:480}}),false],
    ['100',row('feature.mp4',{media:{type:'video',url:'https://archive.org/download/benson/feature.mp4',runtime:5400,width:640,height:480}}),true],
    ['700',row('rudolph.mp4',{title:'Rudolph the Red Nosed Reindeer',media:{type:'video',runtime:3206.84,url:'https://archive.org/download/benson/rudolph.mp4'}}),true],
    ['702',row('pooh.mp4',{title:'A Winnie the Pooh Thanksgiving',media:{type:'video',runtime:1643.78,url:'https://archive.org/download/benson/pooh.mp4'}}),true],
    ['107',row('silent.mp4',{title:'The Electric House',media:{type:'video',runtime:1232.72,url:'https://archive.org/download/benson/silent.mp4'}}),true],
    ['82',row('short.mp4',{runtime:7200,media:{type:'video',url:'https://archive.org/download/a/short.mp4',runtime:80,width:640,height:480}}),false],
    ['82',row('foreign.mp4',{language:'dan'}),false],
    ['82',row('regional.mp4',{language:'en-US'}),true],
    ['106',row('world.mp4',{language:'fra',media:{type:'video',url:'https://archive.org/download/benson/world.mp4',runtime:5400,width:640,height:480}}),true],
    ['82',row('unknown.mp4',{language:'und',media:{type:'video',url:'https://archive.org/download/benson/unknown.mp4'}}),true],
    ['236',row('short-subject.mp4',{media:{type:'video',url:'https://archive.org/download/benson/short-subject.mp4',runtime:240,width:640,height:480}}),true],
    ['150',row('Duck.mp4',{identifier:'looney-tunes-complete::Duck.mp4',sourceIdentifier:'looney-tunes-complete',media:{type:'video',url:'https://archive.org/download/looney-tunes-complete/Duck.mp4',runtime:420,width:640,height:480}}),true],
    ['900',row('audio.mp3',{language:'fra',media:{type:'audio',url:'https://archive.org/download/benson/audio.mp3',runtime:120}}),true],
    ['900',{identifier:'jazz-track',title:'Jazz performance',mediatype:'audio',runtime:240},true],
  ];
  for(const [channel,item,want]of cases)assert.equal(catalogFallbackAllowed(item,{channel}),want,channel+' '+item.fileName+' '+item.identifier);
});

test('known invalid legacy rows are pruned from durable rotation without losing real feature history',async()=>{
  const media={type:'video',url:'https://archive.org/download/a/full.mp4',runtime:5400,width:640,height:480};
  const good=Array.from({length:20},(_,i)=>row('feature-'+i+'.mp4',{media:{...media,url:'https://archive.org/download/benson/feature-'+i+'.mp4'}}));
  const bad=[row('short.mp4'),row('foreign.mp4',{language:'spa',media:{...media,url:'https://archive.org/download/benson/foreign.mp4'}})],f=await catalogFixture([...bad,...good]);f.incoming([...bad,...good]);
  const old=f.env.ROTATION.getByName('session:known-file-policy:channel:100');
  await old.ctx.storage.put('rotation',{catalog:[...bad,...good],seen:[],cursor:0});
  const p=await(await f.request('queue',{channel:'100',serverCatalog:true,sessionId:'known-file-policy',count:3,viewerRecentIds:[good[0].identifier]})).json();
  assert.equal(p.items.length,3);assert.ok(p.candidateItems.every(x=>!bad.some(b=>b.identifier===x.identifier)));
  assert.ok(p.items.every(x=>x.identifier!==good[0].identifier));await Promise.all(f.pending);
});

for(const file of ['the_dial_desktop.html','the_dial_mobile.html'])test(file+': known runtime/language policy protects queued and cached programs',()=>{
  const source=fs.readFileSync(path.join(root,file),'utf8'),s={banned:[],curItem:null,isTemporarilySkipped:()=>false,blockedId:()=>false,
    iaProgramFailed:()=>false,iaSkipBlocked:()=>false,iaThemeMatches:()=>true};
  require('node:vm').createContext(s);require('node:vm').runInContext(source.slice(source.indexOf('function iaKnownVideoPolicyViolation('),source.indexOf('function iaProgramDenyTerms('))+';f={cached:iaCachedProgramAllowed,queue:iaProgramAllowed};',s);
  for(const extra of [{media:{type:'video',runtime:120}},{language:'spa'},{meta:{media:{type:'video',runtime:120}}}]){
    const item={identifier:'old::film.mp4',id:'old::film.mp4',title:'A feature film',...extra};
    assert.equal(s.f.queue(item,{channel:100,program:{}}),false);assert.equal(s.f.cached({num:100},item),false);
  }
  assert.equal(s.f.cached({num:100},{id:'unknown',title:'Unknown film metadata'}),true);
});

test('qualification does not mistake studio satire or a collection folder called Shorts for forbidden uploads',async()=>{
  const {qualifyIaFileRecord}=await import('../ia_file_contract.js');
  assert.equal(qualifyIaFileRecord(row('episode.mp4',{title:"Dr. Terrible's House of Horrible",subject:'BBC Comedy Parody'}),{channel:'131',requireTransport:false}).accepted,true);
  assert.equal(qualifyIaFileRecord(row('The Regular Show + Movie + Shorts/Season 7/Episode.mp4'),{channel:'153',requireTransport:false}).accepted,true);
  const feature=row('Portrait of Jennie.mp4',{title:'Portrait of Jennie',media:{type:'video',url:'https://archive.org/download/benson/Portrait%20of%20Jennie.mp4',runtime:5400,width:640,height:480}});
  assert.equal(qualifyIaFileRecord(feature,{channel:'110',requireTransport:false}).accepted,true);
  assert.equal(qualifyIaFileRecord({...feature,title:'Fan-made parody movie'},{channel:'110',requireTransport:false}).accepted,false);
});

test('standard IA rotation prunes forbidden rows already stored in its durable catalog',async()=>{
  const f=await catalogFixture(Array.from({length:18},(_,i)=>row('clean-'+i+'.mp4'))),old=f.env.ROTATION.getByName('session:old-podcast:channel:205');
  await old.ctx.storage.put('rotation',{catalog:[row('podcast.mp4',{title:'Motor Sport Video Podcast'})],seen:[],cursor:0});
  const p=await(await f.request('queue',{channel:'205',serverCatalog:true,sessionId:'old-podcast',count:3,viewerRecentIds:[]})).json();
  assert.equal(p.items.length,3);assert.ok(p.candidateItems.every(item=>! /podcast/i.test(item.title)));
  await Promise.all(f.pending);
});

test('Sporting Life removes off-genre legacy session rows without resetting actual viewing history',async()=>{
  const good=Array.from({length:18},(_,i)=>row('outdoors-'+i+'.mp4',{title:'Bill Dance Outdoors full fishing episode '+i})),f=await catalogFixture(good);
  const old=f.env.ROTATION.getByName('session:sporting-genre:channel:65');
  await old.ctx.storage.put('rotation',{catalog:[row('council.mp4',{title:'Oceanside City Council Meeting',subject:'outdoor recreation'}),...good],seen:[],cursor:0});
  const p=await(await f.request('queue',{channel:'65',serverCatalog:true,sessionId:'sporting-genre',count:3,viewerRecentIds:[good[0].identifier]})).json();
  assert.equal(p.items.length,3);assert.ok(p.candidateItems.every(x=>! /council/i.test(x.title)));
  assert.ok(p.items.every(x=>x.identifier!==good[0].identifier),'the real played file stays watched');
  await Promise.all(f.pending);
});

test('Cooking & Food prunes old etiquette records from D1 and durable rotation without forgetting real plays',async()=>{
  const good=Array.from({length:24},(_,i)=>row('chef-'+i+'.mp4',{title:'The French Chef with Julia Child episode '+i}));
  const bad=row('etiquette.mp4',{title:'Office Etiquette',subject:'food home economics cooking'}),f=await catalogFixture([bad,...good]);f.incoming(good);
  const old=f.env.ROTATION.getByName('session:food-genre:channel:201');
  await old.ctx.storage.put('rotation',{catalog:[bad,...good],seen:[],cursor:0});
  const p=await(await f.request('queue',{channel:'201',serverCatalog:true,sessionId:'food-genre',count:3,viewerRecentIds:[good[0].identifier]})).json();
  assert.equal(p.items.length,3);assert.ok(p.candidateItems.every(x=>x.identifier!==bad.identifier));
  assert.ok(p.items.every(x=>x.identifier!==good[0].identifier),'actual watched episodes stay excluded');await Promise.all(f.pending);
});

test('The Hunt prunes legacy fiction from D1 and durable state while retaining real viewing history',async()=>{
  const good=Array.from({length:24},(_,i)=>row('hunting-'+i+'.mp4',{title:'Buckmasters hunting television episode '+i}));
  const bad=row('fremont.mp4',{title:'The Adventures of Frontier Fremont a.k.a Spirit of the Wild',subject:'hunting show'});
  const leaked=[row('lemonparty.mp4',{title:'036 Ghetto Deer Hunting 036 Lemonparty'}),row('behar.mp4',{title:'JOY BEHAR SCREAMS ABOUT AR 15 AND DEER HUNTING'})];
  const f=await catalogFixture([bad,...leaked,...good]);f.incoming([...leaked,...good]);
  const old=f.env.ROTATION.getByName('session:hunt-genre:channel:80');
  await old.ctx.storage.put('rotation',{catalog:[bad,...leaked,...good],seen:[],cursor:0});
  const p=await(await f.request('queue',{channel:'80',serverCatalog:true,sessionId:'hunt-genre',count:3,viewerRecentIds:[good[0].identifier]})).json();
  assert.equal(p.items.length,3);assert.ok(p.candidateItems.every(x=>x.identifier!==bad.identifier));
  assert.ok(p.candidateItems.every(x=>!leaked.some(b=>b.identifier===x.identifier)),'real production podcast/political matches cannot survive any catalog layer');
  assert.ok(p.items.every(x=>x.identifier!==good[0].identifier),'actual watched episodes stay excluded');await Promise.all(f.pending);
});

for(const channel of ['65','66','80','81','83','128','200','201','204','212','510'])test('channel '+channel+' cannot stay frozen on an older full D1 shelf while its relay has a deeper episode bank',async()=>{
  const title=channel==='66'?'Transworld Skateboarding':channel==='80'?'Buckmasters hunting television':channel==='212'?'Planet Earth nature documentary':
    channel==='201'?'The French Chef with Julia Child':channel==='200'?'Inside the Factory':'Bill Dance Outdoors fishing program';
  const subject=channel==='200'?'factory manufacturing industrial production':'';
  const f=await catalogFixture(Array.from({length:24},(_,i)=>row('old-'+i+'.mp4',{title:title+' '+i,subject})));
  f.incoming(Array.from({length:96},(_,i)=>row('new-'+i+'.mp4',{title:title+' '+i,subject})));
  const p=await(await f.request('queue',{channel,serverCatalog:true,sessionId:'file-bank-'+channel,count:3,viewerRecentIds:[],...(channel==='200'?{themeTerms:['factory']}: {})})).json();
  assert.ok(f.queueBodies.length>0,'a 24-row old shelf is not proof the new bank was imported');
  assert.ok(p.candidateItems.some(x=>x.identifier.includes('new-')),'expanded file identities reach the returned catalog');
  assert.equal(p.items.length,3);await Promise.all(f.pending);
});

test('specific fishing and British-film contamination is rejected without banning the whole source collection',async()=>{
  const {iaReviewedFileAllowed}=await import('../ia_file_contract.js');
  for(const [channel,source,title]of [
    ['81','97232_hm_boats_and_fishing','Home Movie: Boats and Fishing'],
    ['81','97234_hm_travel_and_fishing_in_california','Home Movie Travel and Fishing'],
    ['81','bctvpa-Fishing_for_Fate_-_Virtual_Edition_8-6-20','Fishing for Fate Virtual Edition'],
    ['81','thefarmingoffish','The Farming of Fish'],['81','AlaskaFishingDocumentaries','Alaska Fishing · Neets Bay Salmon Ranch'],
    ['81','Fishing_with_a_Cop_North_Salina_Picnic_BBQ','Fishing with a Cop / North Salina Picnic BBQ'],
    ['81','bptvpa-Lets_Talk_Tailwaggers_20th_Anniversary_Show_Fishing_memories','Lets Talk Tailwaggers Fishing Memories'],
    ['81','daiwa-fishing-video-fun-to-fish-with-lure_202506','Daiwa Fishing: Fun to Fish with Lure'],
    ['128','rebecca-1940-film-noir-thirller-hitchcock','Rebecca (1940)'],
    ['128','0323_Little_Journey_to_England_and_France_July_7th_to_August_16th','Little Journey to England and France'],
  ])assert.equal(iaReviewedFileAllowed({identifier:source+'::file.mp4',title},channel),false,title);
  assert.equal(iaReviewedFileAllowed({identifier:'vts-01-1_20231104::Adventure Bound S10 ep 1-6/Disk 1/VIDEO_TS/VTS_01_1.mp4',title:'Adventure Bound Fishing'},'81'),false,'DVD chunks with known continuation siblings are not complete episodes');
  assert.equal(iaReviewedFileAllowed({identifier:'vts-01-1_20231104::full-episode.mp4',title:'Adventure Bound Fishing'},'81'),true,'do not ban a future independently verified complete file');
  assert.equal(iaReviewedFileAllowed({identifier:'gta-archery',title:'Skeet Shooting Cars With a Tank in GTA V'},'83'),false);
  assert.equal(iaReviewedFileAllowed({identifier:'AlaskaFishingDocumentaries::other.mp4',title:'A full sport fishing program'},'81'),true,'do not ban every sibling in a mixed collection');
});

test('standard IA prefetch does not mark its three buffered candidates watched',async()=>{
  const f=await catalogFixture(Array.from({length:65},(_,i)=>row('holiday-'+i+'.mp4',{title:'Halloween cartoon animated special '+i,seriesId:'show-'+i%8})));
  for(let rotation=0;rotation<2;rotation++){
    const p=await(await f.request('queue',{channel:'705',serverCatalog:true,sessionId:'played-only-empty',count:3,rotation,viewerRecentIds:[],recentIds:[]})).json();
    assert.equal(p.items.length,3);assert.equal(p.v2.seenInCatalog,0,'queued is not watched');
  }
  await Promise.all(f.pending);
});

test('48 actual IA first selections cannot exhaust a 65-program catalog by counting prefetched tails',async()=>{
  const rows=Array.from({length:65},(_,i)=>row('holiday-'+i+'.mp4',{title:'Halloween cartoon animated special '+i,seriesId:'show-'+i%8})),f=await catalogFixture(rows),played=[];
  for(let rotation=0;rotation<48;rotation++){
    const p=await(await f.request('queue',{channel:'705',serverCatalog:true,sessionId:'played-only-48',count:3,rotation,viewerRecentIds:played,recentIds:played.slice(-36),diversity:{maxPerFamily:1}})).json();
    assert.equal(p.items.length,3);assert.ok(!played.includes(p.items[0].identifier),'repeat at rotation '+rotation);
    assert.equal(p.v2.cycleReset,false,'the viewer has not watched the complete catalog');played.push(p.items[0].identifier);
  }
  await Promise.all(f.pending);
});

test('played-only IA rotation ignores legacy queued-as-seen state and honors personal history beyond 48',async()=>{
  const [{SessionRotation}]=await modules,rows=Array.from({length:65},(_,i)=>row('long-'+i+'.mp4'));
  const ctx=rotationContext({catalog:rows,seen:rows.map(item=>item.identifier),cursor:23}),object=new SessionRotation(ctx,{});
  const p=await(await object.fetch(new Request('https://rotation.internal/select',{method:'POST',body:JSON.stringify({items:rows,count:3,requirePlayable:true,playedOnly:true,viewerRecentIds:rows.slice(0,61).map(item=>item.identifier)})}))).json();
  assert.equal(p.items.length,3);assert.equal(p.cycleReset,false);
  assert.ok(p.items.every(item=>rows.slice(61).some(fresh=>fresh.identifier===item.identifier)),'all 61 real plays are excluded, not only the last 48');
});

test('standard Modern Game Shows cannot inherit kids from its previous session catalog',async()=>{
  const rows=['A','B','C'].map(file=>row(file+'.mp4',{title:'Wheel of Fortune full episode 1995',year:1995})),f=await catalogFixture(rows);
  const old=f.env.ROTATION.getByName('session:modern-policy:channel:22');
  await old.ctx.storage.put('rotation',{catalog:[row('guts.mp4',{title:'Nickelodeon GUTS full episode 1995',year:1995})],seen:[],cursor:0});
  const p=await(await f.request('queue',{channel:'22',serverCatalog:true,sessionId:'modern-policy',count:3,viewerRecentIds:[]})).json();
  assert.equal(p.items.length,3);assert.ok(p.items.every(item=>! /guts|nickelodeon/i.test(item.title)));
  await Promise.all(f.pending);
});

test('Modern Game Shows rotates series and treats a dated Jeopardy file as one broadcast across uploads', async () => {
  const {SessionRotation,archiveProgramIdentity}=await import('../realsignal_api_rotation.js');
  const one=row('j20011015.mp4',{title:'Jeopardy! October 15, 2001',year:2001});
  const copy=row('Jeopardy October 15, 2001.mp4',{identifier:'jeopardy-off-air::Jeopardy October 15, 2001.mp4',sourceIdentifier:'jeopardy-off-air',title:'Jeopardy! · October 15, 2001',year:2001});
  assert.equal(archiveProgramIdentity(one,'22'),archiveProgramIdentity(copy,'22'));
  const next=row('j20011016.mp4',{title:'Jeopardy! October 16, 2001',year:2001});
  assert.notEqual(archiveProgramIdentity(one,'22'),archiveProgramIdentity(next,'22'));
  const rows=[one,copy,next,row('price.mp4',{title:'The Price Is Right · June 12, 2024',year:2024}),
    row('deal.mp4',{title:'Deal or No Deal · ITV December 8, 2023',year:2023})];
  const object=new SessionRotation(rotationContext(),{});
  const input={items:rows,count:3,mode:'reserve',rules:{channel:'22',mediaTypes:['movies']}};
  const select=body=>object.fetch(new Request('https://rotation.internal/select',{method:'POST',body:JSON.stringify(body)})).then(r=>r.json());
  const first=await select(input);
  assert.equal(first.items.length,3);
  assert.equal(first.items.filter(item=>/Jeopardy/i.test(item.title)).length,1);
  const played=first.items.find(item=>/Jeopardy/i.test(item.title));
  await select({mode:'commit',event:'started',id:played.identifier});
  const second=await select(input);
  assert.ok(second.items.every(item=>archiveProgramIdentity(item,'22')!==archiveProgramIdentity(played,'22')));
  assert.ok(second.items.some(item=>/Jeopardy/i.test(item.title)));
});

test('played-only IA history excludes another encoding but keeps unseen sibling episodes',async()=>{
  const [{SessionRotation}]=await modules,object=new SessionRotation(rotationContext(),{});
  const rows=['01','02','03'].map(n=>row('James Holzhauer Game '+n+'.mp4',{title:'Jeopardy! full episode 2019',year:2019}));
  const p=await(await object.fetch(new Request('https://rotation.internal/select',{method:'POST',body:JSON.stringify({items:rows,count:3,requirePlayable:true,playedOnly:true,viewerRecentIds:['BENSON::James Holzhauer Game 01.ia.mp4']})}))).json();
  assert.equal(p.items.length,2);assert.ok(p.items.every(item=>!item.identifier.includes('Game 01')));assert.equal(p.exhaustion.seenInCatalog,1);
});

test('played-only IA resolves a reported parent alias to its actual file without blocking siblings',async()=>{
  const [{SessionRotation}]=await modules,object=new SessionRotation(rotationContext(),{});
  const first={...row('One.mp4'),identifier:'holiday-single',sourceIdentifier:'holiday-single',fileName:'One.mp4'};
  const sibling={...row('Two.mp4'),identifier:'holiday-single::Two.mp4',sourceIdentifier:'holiday-single',fileName:'Two.mp4',media:{...row('Two.mp4').media,url:'https://archive.org/download/holiday-single/Two.mp4'}};
  const p=await(await object.fetch(new Request('https://rotation.internal/select',{method:'POST',body:JSON.stringify({items:[first,sibling,row('Other.mp4')],count:3,requirePlayable:true,playedOnly:true,viewerRecentIds:['holiday-single']})}))).json();
  assert.equal(p.items.length,2);assert.ok(!p.items.some(item=>item.identifier==='holiday-single'));
  assert.ok(p.items.some(item=>item.identifier===sibling.identifier));assert.equal(p.exhaustion.seenInCatalog,1);
});

test('played-only IA still returns playable fallback after real viewer exhaustion',async()=>{
  const [{SessionRotation}]=await modules,rows=['A','B','C'].map(file=>row(file+'.mp4')),object=new SessionRotation(rotationContext(),{});
  const p=await(await object.fetch(new Request('https://rotation.internal/select',{method:'POST',body:JSON.stringify({items:rows,count:3,requirePlayable:true,playedOnly:true,viewerRecentIds:rows.map(item=>item.identifier)})}))).json();
  assert.equal(p.items.length,3);assert.equal(p.cycleReset,true);assert.equal(p.exhaustion.repeatAllowed,true);
});

for(const mode of ['private','legacy','canonical','exhausted'])test('relay-owned IA D1 recovery preserves '+mode+' viewer history after a slot fails admission',async()=>{
  const rows='ABCDEFGHIJKL'.split('').map(letter=>row(letter+'.mp4'));
  const f=await catalogFixture(rows),prepare=f.env.realsignal_catalog.prepare.bind(f.env.realsignal_catalog);
  // Other viewers have received the whole database. That cannot exhaust this viewer.
  f.env.realsignal_catalog.prepare=sql=>/SELECT program_id/.test(sql)?{bind(){return {all:async()=>({results:rows.map(item=>({program_id:item.identifier}))})};}}:prepare(sql);
  const rejected=row('podcast.mp4',{title:'Benson podcast discussion'});
  f.env.RELAY.fetch=async()=>Response.json({channel:'11',rotation:28,rotationApplied:true,ready:3,
    items:[rows[1],rows[2],rejected],candidateItems:[rows[1],rows[2],rejected]});
  const recent=mode==='exhausted'?rows.map(item=>item.identifier):[mode==='canonical'?'BENSON::A.webm':'benson::A.mp4','benson::C.mp4','benson::E.mp4'];
  const request={channel:'11',serverCatalog:true,sessionId:'recovery-'+mode,count:3,rotation:28,recentIds:recent,denyTerms:['podcast']};
  if(mode!=='legacy')request.viewerRecentIds=recent;
  // The legacy case intentionally omits shared served rows to preserve its old semantics.
  if(mode==='legacy')f.env.realsignal_catalog.prepare=prepare;
  const payload=await(await f.request('queue',request)).json();
  assert.equal(payload.catalogRecovery,true,'the fixture must exercise actual D1 recovery');
  assert.equal(payload.items.length,3);assert.ok(payload.items.every(item=>item.media?.url));
  assert.ok(!payload.items.some(item=>item.identifier===rejected.identifier),'recovery cannot weaken admission');
  if(mode!=='exhausted')assert.ok(payload.items.every(item=>!['benson::A.mp4','benson::C.mp4','benson::E.mp4'].includes(item.identifier)),JSON.stringify(payload.items.map(item=>item.identifier)));
  else assert.equal(payload.freshness?.repeatedFallback,true,'genuine exhaustion is visible rather than a dead signal');
  await Promise.all(f.pending);
});

test('a relay-owned recovery keeps the last unseen episode first before repeating to fill the shelf',async()=>{
  const rows='ABCDEF'.split('').map(letter=>row(letter+'.mp4')),f=await catalogFixture(rows);
  f.env.RELAY.fetch=async()=>Response.json({rotationApplied:true,items:rows.slice(0,2),candidateItems:rows.slice(0,2),ready:2});
  const recent=rows.slice(0,5).map(item=>item.identifier);
  const payload=await(await f.request('queue',{channel:'11',serverCatalog:true,sessionId:'last-unseen',count:3,rotation:2,recentIds:recent,viewerRecentIds:recent})).json();
  assert.equal(payload.items[0].identifier,'benson::F.mp4');assert.equal(payload.items.length,3);
  await Promise.all(f.pending);
});

for(const storage of ['no-d1','overlap'])test('a qualified underfilled relay shelf uses unseen candidates when recovery adds no '+storage+' identities',async()=>{
  const rows='ABCDEFGHIJKL'.split('').map(letter=>row(letter+'.mp4')),f=storage==='no-d1'?await fixture():await catalogFixture(rows);
  const rejected=row('podcast.mp4',{title:'Benson podcast discussion'});
  f.env.RELAY.fetch=async()=>Response.json({channel:'11',rotation:28,rotationApplied:true,items:[rows[0],rows[1],rejected],candidateItems:rows,ready:3});
  const recent=rows.slice(0,2).map(item=>item.identifier);
  const payload=await(await f.request('queue',{channel:'11',serverCatalog:true,sessionId:'no-new-'+storage,count:3,rotation:28,denyTerms:['podcast'],viewerRecentIds:recent,recentIds:recent})).json();
  assert.equal(payload.items.length,3,'ready candidates already exist; no new D1 identity is needed');
  assert.ok(payload.items.every(item=>!recent.includes(item.identifier)),JSON.stringify(payload.items.map(item=>item.identifier)));
  await Promise.all(f.pending);
});

test('recovery history matches a legacy parent playback ID without excluding unseen sibling episodes',async()=>{
  const parent={...row('A.mp4'),identifier:'first-time-out-1995',sourceIdentifier:'first-time-out-1995',fileName:'First Time Out 1x01.mp4'};
  const sibling={...row('B.mp4'),identifier:'first-time-out-1995::First Time Out 1x02.mp4',sourceIdentifier:'first-time-out-1995',fileName:'First Time Out 1x02.mp4',media:{...row('B.mp4').media,url:'https://archive.org/download/first-time-out-1995/First%20Time%20Out%201x02.mp4'}};
  const others=[row('C.mp4'),row('D.mp4'),row('E.mp4')],rows=[parent,...others],f=await catalogFixture(rows);
  f.env.RELAY.fetch=async()=>Response.json({rotationApplied:true,items:[parent],candidateItems:[parent],ready:1});
  const payload=await(await f.request('queue',{channel:'11',serverCatalog:true,sessionId:'parent-id',count:3,rotation:1,viewerRecentIds:['first-time-out-1995']})).json();
  assert.equal(payload.items.length,3);
  assert.ok(payload.items.every(item=>item.identifier!=='first-time-out-1995'),'the actually reported playback ID must be excluded even when it is not the file-level identity');
  await Promise.all(f.pending);
  const g=await catalogFixture([sibling,...others]);
  g.env.RELAY.fetch=async()=>Response.json({rotationApplied:true,items:[sibling],candidateItems:[sibling],ready:1});
  const next=await(await g.request('queue',{channel:'11',serverCatalog:true,sessionId:'parent-sibling',count:3,rotation:1,viewerRecentIds:['first-time-out-1995']})).json();
  assert.ok(next.items.some(item=>item.identifier===sibling.identifier),'playing one legacy parent record cannot ban its unplayed sibling');
  await Promise.all(g.pending);
});

test('API ledger enrichment preserves viewer-specific history separately on relay-owned IA lanes',async()=>{
  const f=await catalogFixture([row('fresh.mp4')]),prepare=f.env.realsignal_catalog.prepare.bind(f.env.realsignal_catalog);
  f.env.realsignal_catalog.prepare=sql=>/SELECT program_id/.test(sql)?{bind(){return {all:async()=>({results:Array.from({length:48},(_,i)=>({program_id:'other-viewer-'+i}))})};}}:prepare(sql);
  const recent=['benson::watched.mp4'];
  await f.request('queue',{channel:'11',serverCatalog:true,sessionId:'viewer-preservation',count:3,recentIds:recent,viewerRecentIds:recent});
  assert.deepEqual(f.queueBodies[0].viewerRecentIds,recent,'shared D1 preference cannot crowd out this viewer');
  await Promise.all(f.pending);
});

// Run the emitted SQL against SQLite, not a fake returning every database row.
// A newest-first LIMIT before qualification must fail the older-episode tests.
async function sqliteCatalogFixture(rows, channel = '10') {
  const f = await fixture(), [{ compactCatalogItem }] = await modules;
  const db = new DatabaseSync(':memory:');
  for (const migration of ['0001_realsignal_catalog.sql', '0003_realsignal_v4_adaptive_catalog.sql']) {
    db.exec(fs.readFileSync(path.join(root, 'migrations', migration), 'utf8'));
  }
  const insert = db.prepare('INSERT INTO programs (id,provider,source_identifier,title,description,duration_seconds,aspect_ratio,media_type,media_url,metadata_json,first_seen_at,last_seen_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
  const link = db.prepare('INSERT INTO channel_programs (channel_key,program_id,last_seen_at) VALUES (?,?,?)');
  rows.forEach((raw, i) => {
    const item = compactCatalogItem(raw), at = rows.length - i;
    insert.run(item.id, item.provider, item.sourceIdentifier, item.title, item.description, item.duration,
      item.aspectRatio, item.mediaType, raw.metadataOnlyUrl ? null : item.mediaUrl, JSON.stringify(item), at, at);
    link.run(channel, item.id, at);
  });
  f.db = db; f.batches = [];
  f.env.realsignal_catalog = {
    prepare(sql) { return { bind(...args) { return {
      sql, args,
      all: async () => ({ results: db.prepare(sql).all(...args) }),
      first: async () => db.prepare(sql).get(...args) || null,
      run: async () => db.prepare(sql).run(...args),
    }; } }; },
    async batch(statements) {
      f.batches.push(statements);
      return statements.map(statement => db.prepare(statement.sql).run(...statement.args));
    },
  };
  return f;
}

test('older qualified shows survive hundreds of newer incomplete catalog rows', async () => {
  const pending = Array.from({ length: 600 }, (_, i) => row('incomplete-' + i + '.mp4', {
    media: { ...row('incomplete-' + i + '.mp4').media, verification: 'metadata-only', verifiedAt: 0 },
  }));
  const healthy = ['Beaver', 'Benson', 'Lucy', 'Dragnet'].map(seriesId => row(seriesId + '.mp4', { seriesId }));
  const f = await sqliteCatalogFixture(pending.concat(healthy));
  try {
    const payload = await (await f.request('queue', { channel: '10', iaRepair: true, serverCatalog: true, sessionId: 'older-healthy', count: 3, diversity: { maxPerFamily: 1 } })).json();
    assert.equal(payload.ready, 3);
    assert.ok(payload.items.every(item => healthy.some(record => record.identifier === item.identifier)),
      'use older qualified programs, not the unrelated emergency relay shelf');
    assert.equal(new Set(payload.items.map(item => item.seriesId)).size, 3);
    await Promise.all(f.pending);
  } finally { f.db.close(); }
});

test('repaired IA outage fallback retains more than the old ninety-six-record window', async () => {
  const records = Array.from({ length: 140 }, (_, i) => row('deep-' + i + '.mp4', { seriesId: 'show-' + i % 10 }));
  const f = await sqliteCatalogFixture(records, '150');
  f.env.RELAY.fetch = async () => new Response('temporary relay outage', { status: 503 });
  try {
    const payload = await (await f.request('queue', { channel: '150', iaRepair: true, serverCatalog: true, sessionId: 'wide-window', count: 3 })).json();
    assert.equal(payload.v2.catalogSize, 140);
    assert.equal(payload.items.length, 3, 'widen the catalog, not the public playing shelf');
    await Promise.all(f.pending);
  } finally { f.db.close(); }
});

test('classic cartoon D1 fallback enforces its canonical editorial exclusions', async () => {
  const records = [
    row('review.mp4', { title: 'Cartoon Network Review by ADOTJ', subject: 'classic cartoon animation', seriesId: 'review-show' }),
    row('top-cat.mp4', { title: 'Top Cat S01E01', subject: 'classic cartoon animation', seriesId: 'top-cat' }),
    row('popeye.mp4', { title: 'Popeye Meets Sinbad', subject: 'classic cartoon animation', seriesId: 'popeye' }),
    row('jetsons.mp4', { title: 'The Jetsons S01E01', subject: 'classic cartoon animation', seriesId: 'jetsons' }),
  ];
  const f = await sqliteCatalogFixture(records, '150');
  f.env.RELAY.fetch = async () => new Response('temporary relay outage', { status: 503 });
  try {
    const payload = await (await f.request('queue', { channel: '150', iaRepair: true, serverCatalog: true,
      sessionId: 'cartoon-editorial', count: 3, themeTerms: ['cartoon', 'animation'] })).json();
    assert.equal(payload.ready, 3);
    assert.ok(payload.candidateItems.every(item => !/\breview\b/i.test(item.title)),
      'stale genreVerified rows cannot bypass the channel profile deny list');
    assert.ok(payload.items.some(item => /top cat|popeye|jetsons/i.test(item.title)));
    await Promise.all(f.pending);
  } finally { f.db.close(); }
});

test('a full old cartoon D1 catalog cannot mask newly verified relay families', async () => {
  const old=Array.from({length:50},(_,i)=>row('old-cartoon-'+i+'.mp4',{title:'Top Cat cartoon episode '+i,subject:'classic cartoon animation',seriesId:'top-cat'}));
  const fresh=['Underdog','Jabberjaw','Wacky Races'].map(show=>row(show+'.mp4',{title:show+' · Complete Episode Collection',subject:'classic cartoon animation',seriesId:show}));
  const f=await sqliteCatalogFixture(old,'150');f.incoming(fresh);
  f.env.RELAY.fetch=async()=>Response.json({ready:3,items:fresh,candidateItems:fresh,rotationApplied:true});
  try {
    const payload=await(await f.request('queue',{channel:'150',iaRepair:true,serverCatalog:true,sessionId:'new-cartoon-families',count:3,themeTerms:['cartoon','animation'],diversity:{maxPerFamily:1}})).json();
    assert.notEqual(payload.fastCatalogLane,true,'the small old D1 union cannot own the expanded cartoon station');
    assert.equal(payload.items.length,3);
    assert.ok(payload.items.every(item=>fresh.some(candidate=>candidate.identifier===item.identifier)),'new families must be selectable immediately');
    await Promise.all(f.pending);
  }finally{f.db.close();}
});

test('verified older metadata URLs remain available when the normalized URL column is empty', async () => {
  const records = ['A', 'B', 'C'].map(file => row('old-' + file + '.mp4', { metadataOnlyUrl: true }));
  const f = await sqliteCatalogFixture(records);
  try {
    const payload = await (await f.request('queue', { channel: '10', iaRepair: true, serverCatalog: true, sessionId: 'legacy-url', count: 3 })).json();
    assert.deepEqual(new Set(payload.items.map(item => item.identifier)), new Set(records.map(item => item.identifier)));
    await Promise.all(f.pending);
  } finally { f.db.close(); }
});

test('background repaired catalog imports keep qualified episodes beyond ninety-six', async () => {
  const f = await catalogFixture([row('cached-A.mp4'), row('cached-B.mp4'), row('cached-C.mp4')]);
  const discovered = Array.from({ length: 140 }, (_, i) => row('discovered-' + i + '.mp4'));
  f.incoming(discovered);
  await f.request('queue', { channel: '10', iaRepair: true, serverCatalog: true, sessionId: 'wide-import', count: 3 });
  await Promise.all(f.pending);
  const inserted = new Set(f.batches.flat().filter(statement => /INSERT INTO programs/.test(statement.sql)).map(statement => statement.args[0]));
  assert.ok(inserted.has('benson::discovered-139.mp4'), 'qualified tail episodes must not vanish at persistence');
  assert.ok(f.batches.every(batch => batch.length <= 32), 'deeper imports stay in bounded write batches');
});

test('a dominant series does not crowd older healthy series out of the database window', async () => {
  const dominant = Array.from({ length: 600 }, (_, i) => row('dominant-' + i + '.mp4', { seriesId: 'Bonanza' }));
  const others = ['Beaver', 'Lucy', 'Dragnet'].map(seriesId => row(seriesId + '.mp4', { seriesId }));
  const f = await sqliteCatalogFixture(dominant.concat(others));
  try {
    const payload = await (await f.request('queue', { channel: '10', iaRepair: true, serverCatalog: true, sessionId: 'show-breadth', count: 3, diversity: { maxPerFamily: 1 } })).json();
    assert.equal(new Set(payload.items.map(item => item.seriesId)).size, 3);
    assert.ok(payload.candidateItems.some(item => item.seriesId === 'Lucy'));
    await Promise.all(f.pending);
  } finally { f.db.close(); }
});

test('incomplete members do not consume a healthy episode family position', async () => {
  const incomplete = Array.from({ length: 600 }, (_, i) => row('incomplete-lucy-' + i + '.mp4', {
    seriesId: 'Lucy', media: { ...row('incomplete.mp4').media, verification: 'metadata-only', verifiedAt: 0 },
  }));
  const dominant = Array.from({ length: 600 }, (_, i) => row('bonanza-' + i + '.mp4', { seriesId: 'Bonanza' }));
  const healthy = ['Lucy', 'Beaver', 'Dragnet'].map(seriesId => row(seriesId + '.mp4', { seriesId }));
  const f = await sqliteCatalogFixture(incomplete.concat(dominant, healthy));
  try {
    const payload = await (await f.request('queue', { channel: '10', iaRepair: true, serverCatalog: true, sessionId: 'family-rank', count: 3 })).json();
    assert.ok(payload.candidateItems.some(item => item.seriesId === 'Lucy'), 'unverified siblings cannot bury the verified Lucy episode');
    await Promise.all(f.pending);
  } finally { f.db.close(); }
});

test('policy rejects trigger bounded database refill instead of erasing healthy older shows', async () => {
  const blocked = Array.from({ length: 600 }, (_, i) => row('blocked-' + i + '.mp4', {
    title: 'Unrelated television full episode', seriesId: 'blocked-' + i,
  }));
  const healthy = ['Beaver', 'Lucy', 'Dragnet'].map(seriesId => row(seriesId + '.mp4', { seriesId }));
  const f = await sqliteCatalogFixture(blocked.concat(healthy));
  try {
    const payload = await (await f.request('queue', { channel: '10', iaRepair: true, serverCatalog: true, sessionId: 'policy-refill', denyTerms: ['unrelated'], count: 3 })).json();
    assert.deepEqual(new Set(payload.items.map(item => item.identifier)), new Set(healthy.map(item => item.identifier)),
      'keep the strict deny rule and find the older healthy shows, not emergency relay items');
    await Promise.all(f.pending);
  } finally { f.db.close(); }
});

test('repaired relay catalogs retain qualified tail episodes on their way to session rotation', async () => {
  const f = await fixture();
  f.incoming(Array.from({ length: 140 }, (_, i) => row('relay-depth-' + i + '.mp4')));
  const payload = await (await f.request('queue', { channel: '11', iaRepair: true, serverCatalog: true, sessionId: 'relay-window', count: 3 })).json();
  assert.equal(payload.v2.catalogSize, 140);
  assert.equal(payload.items.length, 3);
  await Promise.all(f.pending);
});

test('deep repaired catalog imports fit queue message limits without losing episodes', async () => {
  const f = await fixture(), queued = [];
  f.incoming(Array.from({ length: 140 }, (_, i) => row('large-' + i + '.mp4', {
    description: 'Classic television full episode. ' + 'é'.repeat(1900),
  })));
  f.env.realsignal_catalog_refresh = { send: async job => {
    assert.ok(Buffer.byteLength(JSON.stringify(job)) <= 120000, 'leave room under the 128 KB queue limit');
    queued.push(job);
  } };
  await f.request('queue', { channel: '11', iaRepair: true, serverCatalog: true, sessionId: 'large-import', count: 3 });
  await Promise.all(f.pending);
  assert.ok(queued.length > 1, 'split the large union into bounded messages');
  assert.equal(new Set(queued.flatMap(job => job.items.map(item => item.id))).size, 140);
  assert.ok(queued.every(job => job.iaRepair === true && job.channelKey === '11'));
});

test('a playable fast catalog above fifteen keeps discovering in background without blocking tunes', async () => {
  const old = Array.from({ length: 30 }, (_, i) => row('old-' + i + '.mp4'));
  const f = await catalogFixture(old), refreshed = old.concat(row('new.mp4'));
  let release;
  const delayed = new Promise(resolve => { release = resolve; });
  f.env.RELAY.fetch = async request => {
    f.queueBodies.push(await request.json());
    await delayed;
    return Response.json({ items: refreshed.slice(0, 3), candidateItems: refreshed });
  };
  const body = { channel: '10', iaRepair: true, serverCatalog: true, sessionId: 'deep-fast', count: 3, recentIds: ['watched'] };
  const response = await f.request('queue', body), payload = await response.json();
  await f.request('queue', body);
  const callsBeforeRelease = f.queueBodies.length;
  release();
  await Promise.all(f.pending);
  assert.equal(payload.ready, 3, 'a tune uses the verified database shelf while discovery is pending');
  assert.equal(callsBeforeRelease, 1, 'coalesce foreground-triggered background discovery');
  assert.deepEqual(f.queueBodies[0].recentIds, []);
  assert.ok(f.batches.flat().some(statement => /INSERT INTO programs/.test(statement.sql) && statement.args[0] === 'benson::new.mp4'));
});

test('a shallow fast catalog cannot mask a deeper relay catalog', async () => {
  const cached = Array.from({ length: 9 }, (_, i) => row('cached-' + i + '.mp4', { seriesId: 'cached-' + i }));
  const discovered = Array.from({ length: 30 }, (_, i) => row('discovered-' + i + '.mp4', { seriesId: 'show-' + i }));
  const f = await catalogFixture(cached);
  f.incoming(discovered);
  const payload = await (await f.request('queue', {
    channel: '10', iaRepair: true, serverCatalog: true, sessionId: 'shallow-fast-fallthrough',
    count: 3, queries: ['classic television full episode'], diversity: { maxPerFamily: 1 },
  })).json();
  assert.equal(payload.items.length, 3, 'the viewer still gets the small immediate shelf');
  assert.ok(payload.candidateItems.length >= 39, 'the deeper relay union retains the verified cached history');
  assert.ok(payload.candidateItems.some(item => item.identifier === 'benson::cached-0.mp4'),
    'falling through for depth must not discard already verified programs');
  assert.ok(f.queueBodies.length >= 1, 'a shallow database shortcut must fall through to the source adapter');
  await Promise.all(f.pending);
});

test('same-sized qualified refreshes can add new episodes rather than preserving an old snapshot', async () => {
  const old = Array.from({ length: 24 }, (_, i) => row('old-' + i + '.mp4'));
  const f = await catalogFixture(old), replacement = Array.from({ length: 24 }, (_, i) => row('new-' + i + '.mp4'));
  f.incoming(replacement);
  const response = await f.request('queue', { channel: '10', iaRepair: true, serverCatalog: true, sessionId: 'same-depth', count: 3 });
  await Promise.all(f.pending);
  assert.equal((await response.json()).ready, 3);
  assert.ok(f.batches.flat().some(statement => /INSERT INTO programs/.test(statement.sql) && statement.args[0] === 'benson::new-0.mp4'),
    'equal depth does not mean equal catalog identities; preserve the durable union');
});

test('relay-family channels also reserve identities in the IA repair canary', async () => {
  const f = await fixture(), body = { channel: '11', iaRepair: true, serverCatalog: true, sessionId: 'review', count: 3 };
  const queue = await (await f.request('queue', body)).json();
  assert.equal(queue.items.length, 3);
  const start = await f.request('playback', { ...body, id: queue.items[0].identifier, event: 'started' });
  assert.equal(start.status, 202);
  await Promise.all(f.pending);
});

test('committed items are excluded before the relay spends its next hydration budget', async () => {
  const f = await fixture(), body = { channel: '10', iaRepair: true, serverCatalog: true, sessionId: 'hydrate', count: 3 };
  const first = await (await f.request('queue', body)).json();
  const id = first.items[0].identifier;
  assert.equal((await f.request('playback', { ...body, id, event: 'started' })).status, 202);
  assert.equal((await f.request('playback', { ...body, id, event: 'completed' })).status, 202);
  await f.request('queue', body);
  assert.ok(f.queueBodies.at(-1).hydrationExcludeIds.includes(id));
});

test('movie hydration uses the feature floor before filling the small shelf', async () => {
  const f = await fixture();
  await f.request('queue', { channel: '100', iaRepair: true, serverCatalog: true, sessionId: 'feature', count: 3 });
  assert.equal(f.queueBodies.at(-1).minRuntimeSeconds, 3600);
  await f.request('queue', { channel: '702', iaRepair: true, serverCatalog: true, sessionId: 'holiday-special', count: 3 });
  assert.equal(f.queueBodies.at(-1).minRuntimeSeconds, 900, 'the mixed holiday station retains complete television specials');
  await f.request('queue', { channel: '10', iaRepair: true, serverCatalog: true, sessionId: 'tv', count: 3 });
  assert.equal(f.queueBodies.at(-1).minRuntimeSeconds, 900);
  await f.request('queue', { channel: '920', iaRepair: true, mediaTypes: ['audio'], sessionId: 'radio', count: 3 });
  assert.equal(f.queueBodies.at(-1).minRuntimeSeconds, 0);
});

test('repair queue never returns unreserved media when rotation is unavailable', async () => {
  const f = await fixture(); delete f.env.ROTATION;
  const response = await f.request('queue', { channel: '10', iaRepair: true, serverCatalog: true, sessionId: 'offline', count: 3 });
  assert.equal(response.status, 503);
});

test('new encoding cannot invalidate the original outstanding acknowledgement', async () => {
  const [{ SessionRotation }] = await modules;
  const object = new SessionRotation(rotationContext(), {});
  const send = body => object.fetch(new Request('https://rotation.internal/select', { method: 'POST', body: JSON.stringify(body) }));
  await send({ mode: 'reserve', items: [row('episode.mp4')], count: 1 });
  await send({ mode: 'reserve', items: [row('episode_512kb.mp4', { media: { ...row('episode_512kb.mp4').media, verifiedAt: Date.now() + 1 } })], count: 1 });
  assert.equal((await send({ mode: 'commit', id: 'benson::episode.mp4', event: 'started' })).status, 200);
});

test('watched derivative cannot replay while another episode is unseen', async () => {
  const [{ SessionRotation }] = await modules;
  const object = new SessionRotation(rotationContext(), {});
  const select = async body => (await object.fetch(new Request('https://rotation.internal/select', { method: 'POST', body: JSON.stringify(body) }))).json();
  await select({ mode: 'reserve', items: [row('episode.mp4')], count: 1 });
  await select({ mode: 'commit', id: 'benson::episode.mp4', event: 'started' });
  const next = await select({ mode: 'reserve', items: [row('fresh.mp4'), row('episode_512kb.mp4')], count: 1 });
  assert.equal(next.items[0].identifier, 'benson::fresh.mp4');
  assert.equal(next.catalogSize, 2);
});

test('a played parent ID stays watched when the same exact file is later indexed canonically', async () => {
  const [{ SessionRotation }] = await modules;
  const object = new SessionRotation(rotationContext(), {});
  const select = async body => (await object.fetch(new Request('https://rotation.internal/select', { method:'POST',body:JSON.stringify(body) }))).json();
  const first={...row('episode.mp4'),identifier:'benson'};
  await select({mode:'reserve',items:[first],count:1});
  await select({mode:'commit',id:'benson',event:'skipped'});
  const next=await select({mode:'reserve',items:[row('episode.mp4',{media:{...row('episode.mp4').media,verifiedAt:Date.now()+5}}),row('unseen.mp4'),row('also-unseen.mp4')],count:3});
  assert.ok(next.items.every(item=>!item.identifier.includes('::episode.mp4')),'the played episode cannot occupy any ready slot');
  assert.equal(next.items.length,2);
  assert.equal(next.cycleReset,false,'an identity upgrade cannot erase playback history');
});

for(const [parent,first,alias]of [['the-september-sessions','The September Sessions.mp4','The September Sessions The Tommorowland Story Brought To Life In Brilliant 16mm Film.mp4'],
  ['411-vm-skateboarding-videos','411VM   50.mp4','411VM-Issue 50 (2002).mp4']])test(parent+': stored playback history excludes a rediscovered alternate title',async()=>{
  const [{SessionRotation}]=await modules,object=new SessionRotation(rotationContext(),{});
  const select=async body=>(await object.fetch(new Request('https://rotation.internal/select',{method:'POST',body:JSON.stringify(body)}))).json();
  const media=name=>row(name,{identifier:parent+'::'+name,sourceIdentifier:parent});
  await select({mode:'reserve',items:[media(first)],count:1});
  await select({mode:'commit',id:parent+'::'+first,event:'skipped'});
  const next=await select({mode:'reserve',items:[media(alias),row('unseen.mp4')],count:3});
  assert.deepEqual(next.items.map(x=>x.identifier),['benson::unseen.mp4'],'an alternate title cannot bypass the seen ledger');
  assert.equal(next.cycleReset,false,'unseen content still exists');
});

// Use a non-sports D1 fast lane for SQL readiness; repaired sports lanes are relay-owned.
test('standard IA D1 rotation cannot replace a resolved shelf with metadata-only catalog rows',async()=>{
  const pending=Array.from({length:24},(_,i)=>row('pending-'+i+'.mp4',{media:{type:'video',url:''}}));
  const ready=Array.from({length:24},(_,i)=>row('ready-'+i+'.mp4'));
  const f=await sqliteCatalogFixture([...pending,...ready],'205');
  const response=await f.request('queue',{channel:'205',serverCatalog:true,sessionId:'ready-only',count:3});
  const payload=await response.json();
  assert.equal(response.status,200);
  assert.equal(response.headers.get('x-realsignal-source'),'d1-catalog-fast-lane+session-rotation');
  assert.equal(payload.ready,3);
  assert.ok(payload.items.every(item=>item.media?.url),'every ready row must have resolved media');
  assert.equal(payload.candidateItems.length,48,'pending discovery is retained, not deleted');
  await Promise.all(f.pending);
});

test('ordinary IA SQL windows prioritize older resolved media before a newer metadata-only burst',async()=>{
  const pending=Array.from({length:130},(_,i)=>row('pending-'+i+'.mp4',{media:{type:'video',url:''}}));
  const f=await sqliteCatalogFixture([...pending,row('older-A.mp4'),row('older-B.mp4'),row('older-C.mp4')],'205');
  const response=await f.request('queue',{channel:'205',serverCatalog:true,sessionId:'older-ready',count:3});
  const payload=await response.json();
  assert.equal(payload.ready,3);
  assert.deepEqual(payload.items.map(x=>x.identifier).sort(),['benson::older-A.mp4','benson::older-B.mp4','benson::older-C.mp4']);
  assert.equal(response.headers.get('x-realsignal-source'),'d1-catalog-fast-lane+session-rotation','resolved D1 media must not wait for relay discovery');
  await Promise.all(f.pending);
});

test('standard IA rotation keeps unresolved records out of the ready shelf and seen ledger',async()=>{
  const [{SessionRotation}]=await modules,ctx=rotationContext(),object=new SessionRotation(ctx,{});
  const select=async body=>(await object.fetch(new Request('https://rotation.internal/select',{method:'POST',body:JSON.stringify(body)}))).json();
  const pending=Array.from({length:5},(_,i)=>({identifier:'pending-'+i,title:'Pending episode '+i,media:{type:'video',url:''}}));
  const ready=[row('A.mp4'),row('B.mp4'),row('C.mp4')];
  const first=await select({items:[...pending,...ready],count:3,requirePlayable:true});
  assert.deepEqual(first.items.map(x=>x.identifier).sort(),['benson::A.mp4','benson::B.mp4','benson::C.mp4']);
  assert.equal(first.catalog.length,8);
  assert.ok(ctx.snapshot().seen.every(id=>!id.startsWith('pending-')),'a metadata preload is not a watch');
  const hydrated={...pending[0],media:{type:'video',url:'https://archive.org/download/pending/episode.mp4'}};
  const next=await select({items:[hydrated],count:3,requirePlayable:true});
  assert.deepEqual(next.items.map(x=>x.identifier),['pending-0'],'newly hydrated inventory stays unseen until selected');
  assert.equal(next.cycleReset,false);
});

test('standard IA state from an older deployment cannot inject unresolved rows into a later ready shelf',async()=>{
  const [{SessionRotation}]=await modules,ctx=rotationContext({catalog:[{identifier:'legacy-pending',media:{url:''}},row('A.mp4'),row('B.mp4')],seen:[],cursor:0});
  const object=new SessionRotation(ctx,{});
  const result=await object.fetch(new Request('https://rotation.internal/select',{method:'POST',body:JSON.stringify({items:[row('C.mp4')],count:3,requirePlayable:true})}));
  const payload=await result.json();
  assert.ok(payload.items.every(x=>x.media?.url));
  assert.equal(payload.items.length,3);assert.equal(payload.catalog.length,4);
});

test('a full legacy metadata window cannot crowd newly resolved IA media out of rotation',async()=>{
  const [{SessionRotation}]=await modules;
  const ctx=rotationContext({catalog:Array.from({length:96},(_,i)=>({identifier:'pending-'+i,media:{url:''}})),seen:[],cursor:0});
  const object=new SessionRotation(ctx,{});
  const result=await object.fetch(new Request('https://rotation.internal/select',{method:'POST',body:JSON.stringify({items:[row('A.mp4'),row('B.mp4'),row('C.mp4')],count:3,requirePlayable:true})}));
  const payload=await result.json();
  assert.equal(payload.items.length,3);assert.ok(payload.items.every(x=>x.media?.url));
  assert.equal(payload.catalog.length,96,'keep the existing bounded window');
});

test('large IA session catalogs preserve the seen ledger within real storage value limits',async()=>{
  const [{SessionRotation}]=await modules,ctx=rotationContext(),object=new SessionRotation(ctx,{});
  const items=Array.from({length:96},(_,i)=>row('large-'+i+'.mp4',{description:'é'.repeat(2000)}));
  const send=async body=>(await object.fetch(new Request('https://rotation.internal/select',{method:'POST',body:JSON.stringify(body)}))).json();
  const first=await send({items,count:3,requirePlayable:true});
  const next=await send({items,count:3,requirePlayable:true});
  assert.equal(first.catalogSize,96);assert.equal(next.catalogSize,96);
  assert.ok(next.items.every(item=>!first.items.some(old=>old.identifier===item.identifier)),'overflow must not discard rotation history');
  for(const value of ctx.data.values())assert.ok(Buffer.byteLength(JSON.stringify(value))<128*1024);
});

// Keep the queue mechanics fixtures separate from station-specific admission.
test('resolved upstream IA shelf survives a separate metadata-only candidate list',async()=>{
  const f=await fixture(),items=[row('ready-A.mp4'),row('ready-B.mp4'),row('ready-C.mp4')];
  f.env.RELAY.fetch=async()=>Response.json({ready:3,items,candidateItems:Array.from({length:96},(_,i)=>row('pending-'+i+'.mp4',{media:{type:'video',url:''}}))});
  const payload=await(await f.request('queue',{channel:'205',serverCatalog:true,sessionId:'separate-ready',count:3})).json();
  assert.equal(payload.ready,3);assert.deepEqual(new Set(payload.items.map(x=>x.identifier)),new Set(items.map(x=>x.identifier)));
  await Promise.all(f.pending);
});

test('one resolved IA item stays playable during rotation outage without padding readiness with metadata',async()=>{
  const f=await fixture();delete f.env.ROTATION;
  f.incoming([row('A-pending.mp4',{media:{type:'video',url:''}}),row('B-pending.mp4',{media:{type:'video',url:''}}),row('Z-ready.mp4')]);
  const payload=await (await f.request('queue',{channel:'205',serverCatalog:true,sessionId:'outage',count:3})).json();
  assert.equal(payload.ready,1);
  assert.deepEqual(payload.items.map(x=>x.identifier),['benson::Z-ready.mp4']);
  assert.equal(payload.candidateItems.length,3);
  await Promise.all(f.pending);
});

test('outage fallback prefers a resolved recent item over an unresolved unseen catalog',async()=>{
  const f=await fixture();delete f.env.ROTATION;
  f.incoming([...Array.from({length:4},(_,i)=>row('pending-'+i+'.mp4',{media:{type:'video',url:''}})),row('ready.mp4')]);
  const payload=await(await f.request('queue',{channel:'205',serverCatalog:true,sessionId:'recent-outage',recentIds:['benson::ready.mp4'],count:3})).json();
  assert.equal(payload.ready,1);assert.equal(payload.items[0].identifier,'benson::ready.mp4');
  await Promise.all(f.pending);
});

test('standard IA handoff repair does not reorder guarded upstream reservations',async()=>{
  const f=await fixture(),candidateItems=[row('B.mp4'),row('C.mp4'),row('D.mp4')];
  f.env.RELAY.fetch=async()=>Response.json({ready:1,items:[row('A.mp4')],candidateItems});
  const payload=await(await f.request('queue',{channel:'10',iaRepair:true,serverCatalog:true,sessionId:'guarded-order',count:3})).json();
  assert.deepEqual(payload.items.map(item=>item.identifier),candidateItems.map(item=>item.identifier));
  await Promise.all(f.pending);
});

test('standard IA shelves balance available series instead of selecting three episodes from one show',async()=>{
  const f=await fixture();
  const rows=['show-A','show-B','show-C'].flatMap(seriesId=>Array.from({length:8},(_,i)=>row(seriesId+'-'+i+'.mp4',{seriesId})));
  f.incoming(rows);const seen=new Set();
  for(let rotation=0;rotation<4;rotation++){
    const payload=await(await f.request('queue',{channel:'205',serverCatalog:true,sessionId:'standard-series',count:3,rotation,diversity:{maxPerFamily:1}})).json();
    assert.equal(payload.items.length,3);assert.equal(new Set(payload.items.map(x=>x.seriesId)).size,3);
    for(const item of payload.items){assert.ok(!seen.has(item.identifier));seen.add(item.identifier);}
  }
  await Promise.all(f.pending);
});

test('IA family diversity does not invent programs or underfill a single-series catalog',async()=>{
  const [{SessionRotation}]=await modules,object=new SessionRotation(rotationContext(),{});
  const rows=Array.from({length:4},(_,i)=>row('only-'+i+'.mp4',{seriesId:'only-show'}));
  const payload=await(await object.fetch(new Request('https://rotation.internal/select',{method:'POST',body:JSON.stringify({items:rows,count:3,requirePlayable:true,diversity:{maxPerFamily:1}})}))).json();
  assert.equal(payload.items.length,3);assert.ok(payload.items.every(x=>rows.some(r=>r.identifier===x.identifier)));
});

test('generic non-IA rotation retains its existing selection when given diversity fields',async()=>{
  const [{SessionRotation}]=await modules,object=new SessionRotation(rotationContext(),{});
  const rows=['A','A','A','B','C'].map((seriesId,i)=>row('generic-'+i+'.mp4',{seriesId}));
  const payload=await(await object.fetch(new Request('https://rotation.internal/select',{method:'POST',body:JSON.stringify({items:rows,count:3,diversity:{maxPerFamily:1}})}))).json();
  assert.deepEqual(payload.items.map(x=>x.identifier),['benson::generic-0.mp4','benson::generic-1.mp4','benson::generic-2.mp4']);
});

test('an unresolved-only IA catalog reports zero ready without discarding discovery',async()=>{
  const f=await fixture();
  f.incoming([row('A.mp4',{media:{type:'video',url:''}}),row('B.mp4',{media:{type:'video',url:''}})]);
  const payload=await (await f.request('queue',{channel:'205',serverCatalog:true,sessionId:'pending-only',count:3})).json();
  assert.equal(payload.ready,0);assert.equal(payload.items.length,0);assert.equal(payload.candidateItems.length,2);
  await Promise.all(f.pending);
});

test('stored canary reservations cannot resurrect explicit failed media', async () => {
  const f = await fixture(), body = { channel: '10', iaRepair: true, serverCatalog: true, sessionId: 'failed', count: 3 };
  const before = await (await f.request('queue', body)).json(); assert.equal(before.items.length, 3);
  f.incoming(before.items.map(item => ({ ...item, media: { ...item.media, verification: 'failed' } })));
  const after = await (await f.request('queue', body)).json();
  assert.equal(after.items.length, 0);
});

test('provider-less relay compaction uses the canonical IA provider identity', async () => {
  const [{ compactCatalogItem }] = await modules;
  assert.equal(compactCatalogItem(row('episode.mp4')).provider, 'Internet Archive');
});

test('audio runtime and geometry exemptions do not admit a failed transport', async () => {
  const [, { qualifyIaFileRecord }] = await modules;
  assert.equal(qualifyIaFileRecord({ identifier: 'radio', media: { type: 'audio', url: 'https://archive.org/download/radio/program.mp3', verification: 'failed', verifiedAt: 1 } }, { iaRepair: true, channel: '920', mediaTypes: ['audio'] }).accepted, false);
});

test('strict audio still requires recent successful transport verification', async () => {
  const [, { qualifyIaFileRecord }] = await modules;
  const item = { identifier: 'radio', subject: '78 rpm', media: { type: 'audio', url: 'https://archive.org/download/radio/program.mp3' } };
  const rules = { iaRepair: true, channel: '920', mediaTypes: ['audio'] };
  assert.equal(qualifyIaFileRecord(item, rules).accepted, false);
  assert.equal(qualifyIaFileRecord({ ...item, media: { ...item.media, verification: 'transport', verifiedAt: Date.now() } }, rules).accepted, true);
});

test('repeated start acknowledgements do not double-write watched telemetry', async () => {
  const f = await fixture(), body = { channel: '10', iaRepair: true, serverCatalog: true, sessionId: 'ack', count: 3 };
  const queue = await (await f.request('queue', body)).json(), started = { ...body, id: queue.items[0].identifier, event: 'started' };
  await f.request('playback', started); await f.request('playback', started); await Promise.all(f.pending);
  assert.equal(f.forwarded.filter(path => path === '/ia/played').length, 1);
});


test('ordinary IA fast catalog windows retain older series behind a newly imported large collection',async()=>{
 const dominant=Array.from({length:180},(_,i)=>row('new-documentary-'+i+'.mp4',{seriesId:'American Experience',title:'American Experience Documentary '+i,subject:'documentary'}));
 const older=['Nature','Science','History'].map(seriesId=>row('older-'+seriesId+'.mp4',{seriesId,title:seriesId+' Documentary',subject:'documentary'}));
 const f=await sqliteCatalogFixture(dominant.concat(older),'226');
 try{
  const p=await(await f.request('queue',{channel:'226',serverCatalog:true,sessionId:'ordinary-family-window',count:3,themeTerms:['documentary'],diversity:{maxPerFamily:1}})).json();
  assert.equal(p.items.length,3);assert.equal(new Set(p.items.map(x=>x.seriesId)).size,3,'one newly imported collection must not fill the entire window');
  for(const series of ['Nature','Science','History'])assert.ok(p.candidateItems.some(x=>x.seriesId===series),'older '+series+' remains reachable');
  await Promise.all(f.pending);
 }finally{f.db.close();}
});


test('ordinary IA windows advance within each series to unserved episodes outside the old first ninety-six',async()=>{
 const records=Array.from({length:140},(_,i)=>row('documentary-'+i+'.mp4',{seriesId:'American Experience',title:'American Experience Documentary '+i,subject:'documentary'}));
 const f=await sqliteCatalogFixture(records,'226');
 try{
  const served=f.db.prepare('INSERT INTO channel_freshness (channel_key,program_id,last_served_at) VALUES (?,?,?)');
  for(const x of records.slice(0,110))served.run('226',x.identifier,Date.now());
  const p=await(await f.request('queue',{channel:'226',serverCatalog:true,sessionId:'ordinary-unseen-tail',count:3,themeTerms:['documentary'],viewerRecentIds:records.slice(0,110).map(x=>x.identifier)})).json();
  assert.ok(p.candidateItems.some(x=>x.identifier===records[139].identifier),'unserved tail episodes must enter the bounded playback window');
  assert.ok(p.items.every(x=>records.slice(110).some(y=>y.identifier===x.identifier)),'this viewer advances to unseen tail episodes instead of repeating its watched opening window');
  await Promise.all(f.pending);
 }finally{f.db.close();}
});


test('ordinary Source Suite reads older unserved programs beyond a played newest-96 window',async()=>{
  const records=Array.from({length:140},(_,i)=>({id:'youtube:source-depth-'+i,identifier:'youtube:source-depth-'+i,
    provider:'YouTube',title:'Photography camera history documentary '+i,language:'en',rights:'Standard YouTube license',
    duration:1800,aspectRatio:16/9,type:'embed',url:'https://www.youtube-nocookie.com/embed/source-depth-'+i,
    embedUrl:'https://www.youtube-nocookie.com/embed/source-depth-'+i,embedAllowed:true,genreVerified:true,recoveryVerified:true,
    account:'Camera Studio '+i%8}));
  const f=await sqliteCatalogFixture(records,'darkroom');
  const served=f.db.prepare('INSERT INTO channel_freshness(channel_key,program_id,last_served_at,play_count) VALUES (?,?,?,1)');
  records.slice(0,110).forEach((x,i)=>served.run('darkroom',x.id,Date.now()-i));
  const recent=records.slice(0,110).map(x=>x.id);
  try{
    const response=await (await import('../realsignal_api_v2_worker.js')).default.fetch(new Request('https://api.invalid/api/v3/source/catalog',{
      method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({profileKey:'darkroom',count:3,rotation:7,recentIds:recent})}),f.env,{waitUntil:p=>f.pending.push(p)});
    const p=await response.json();assert.equal(response.status,200);assert.equal(p.items.length,3);
    assert.ok(p.items.every(x=>!recent.includes(x.id||x.identifier)),'all recent actual plays must stay excluded');
    assert.ok(p.candidateItems.some(x=>(x.id||x.identifier)===records[139].id),'the older unserved tail must remain reachable');
    assert.equal(p.catalogExhausted,false);assert.equal(p.hydrating,false,'a healthy catalog must not refill just because its ready shelf has only three items');await Promise.all(f.pending);
  }finally{f.db.close();}
});

test('Source Suite personal history can reach older unseen rows even without server ledger entries',async()=>{
  const records=Array.from({length:140},(_,i)=>({id:'youtube:source-depth-'+i,identifier:'youtube:source-depth-'+i,
    provider:'YouTube',title:'Photography camera history documentary '+i,language:'en',rights:'Standard YouTube license',
    duration:1800,aspectRatio:16/9,type:'embed',url:'https://www.youtube-nocookie.com/embed/source-depth-'+i,
    embedUrl:'https://www.youtube-nocookie.com/embed/source-depth-'+i,embedAllowed:true,genreVerified:true,recoveryVerified:true,
    account:'Camera Studio '+i%8}));
  const f=await sqliteCatalogFixture(records,'darkroom');
  const recent=records.slice(0,110).map(x=>x.id);
  try{
    const response=await (await import('../realsignal_api_v2_worker.js')).default.fetch(new Request('https://api.invalid/api/v3/source/catalog',{
      method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({profileKey:'darkroom',count:3,rotation:7,recentIds:recent})}),f.env,{waitUntil:p=>f.pending.push(p)});
    const p=await response.json();assert.equal(response.status,200);assert.equal(p.items.length,3);
    assert.ok(p.items.every(x=>!recent.includes(x.id||x.identifier)),'all recent actual plays must stay excluded');
    assert.ok(p.candidateItems.some(x=>(x.id||x.identifier)===records[139].id),'the older unserved tail must remain reachable');
    assert.equal(p.catalogExhausted,false);assert.equal(p.hydrating,false,'a healthy catalog must not refill just because its ready shelf has only three items');await Promise.all(f.pending);
  }finally{f.db.close();}
});

test('different Archive copies of the same Modern Rerun TV episode share one identity', async () => {
  const { archiveProgramIdentity } = await import('../realsignal_api_rotation.js');
  const first = { identifier:'freakylinks::FreakyLinks S01E04.mp4', title:'FreakyLinks · Subject Coelacanth', seriesTitle:'FreakyLinks' };
  const anotherCopy = { ...first, identifier:'freakylinks-complete-series-2000::Freakylinks S01E04.ia.mp4' };
  const sibling = { ...first, identifier:'freakylinks-complete-series-2000::FreakyLinks S01E05.mp4' };
  assert.equal(archiveProgramIdentity(first,'11'),archiveProgramIdentity(anotherCopy,'11'));
  assert.notEqual(archiveProgramIdentity(first,'11'),archiveProgramIdentity(sibling,'11'));
});

test('Vintage Commercials imports unseen spots before recycling a three-item D1 shelf', async () => {
  const commercial = i => row('ad-'+i+'.mp4',{title:'Television Commercial Break '+i,subject:'vintage television commercial',
    year:1960+i,media:{type:'video',url:'https://archive.org/download/benson/ad-'+i+'.mp4',
      runtime:30,width:640,height:480,verification:'transport',verifiedAt:Date.now()}});
  const initial = [0,1,2].map(commercial);
  const f = await catalogFixture(initial);
  const body = {channel:'13',iaRepair:true,serverCatalog:true,sessionId:'commercial-refill',mediaTypes:['movies'],count:3};
  const opening = await (await f.request('queue',body)).json();
  assert.equal(opening.ready,3);
  await f.request('playback',{...body,id:opening.items[0].identifier,event:'started'});
  const prior = f.queueBodies.length;
  f.incoming(Array.from({length:12},(_,i)=>commercial(i+3)));
  const refill = await (await f.request('queue',{...body,sessionRefill:true})).json();
  assert.equal(f.queueBodies.length,prior+1);
  assert.ok(refill.v2.catalogSize>=12);
  assert.ok(refill.items.some(item=>!initial.some(old=>old.identifier===item.identifier)));
  assert.equal(refill.v2.cycleReset,false);
});

test('Nite-Owl refills past a pending film and still accepts its late acknowledgement', async () => {
  const f = await fixture();
  const first = row('Sabotage.mp4',{title:'Sabotage (1936)',year:1936});
  const copy = row('Sabotage-other.mp4',{title:'Sabotage',year:1936});
  const next = row('The-Lodger.mp4',{title:'The Lodger (1944)',year:1944});
  const body = { channel:'3', iaRepair:true, serverCatalog:true, sessionId:'pending-noir-start', count:3 };
  f.incoming([first,next]);
  const opening = await (await f.request('queue',body)).json();
  assert.ok(opening.items.some(item=>item.identifier===first.identifier));
  f.incoming([copy,next]);
  const refill = await (await f.request('queue',{...body,sessionRefill:true,pendingPlaybackIds:[first.identifier]})).json();
  assert.deepEqual(refill.items.map(item=>item.identifier),[next.identifier]);
  assert.ok(f.queueBodies.at(-1).hydrationExcludeIds.includes(first.identifier));
  assert.equal(f.queueBodies.at(-1).pendingPlaybackIds,undefined);
  assert.equal(refill.v2.cycleReset,false);
  const late=await f.request('playback',{...body,id:first.identifier,event:'started'});
  assert.equal(late.status,202,'a provisional exclusion cannot evict the original reservation identity');
});

test('a shallow Classic Rerun session imports verified programs before its ready shelf is exhausted', async () => {
  const f = await fixture(), first = Array.from({length:6},(_,i)=>row('first-'+i+'.mp4'));
  const later = Array.from({length:15},(_,i)=>row('later-'+i+'.mp4'));
  const body = { channel:'10', iaRepair:true, serverCatalog:true, sessionId:'rerun-refill-before-empty', count:5 };
  f.incoming(first);
  const opening = await (await f.request('queue',body)).json();
  assert.equal(opening.ready,5);
  await f.request('playback',{...body,id:opening.items[0].identifier,event:'started'});
  const before = f.queueBodies.length;
  f.incoming(later);
  const refill = await (await f.request('queue',{...body,sessionRefill:true})).json();
  assert.equal(f.queueBodies.length,before+1,'five unseen programs should leave room for an actual catalog refill');
  assert.ok(refill.v2.catalogSize>=16);
  assert.ok(refill.items.every(item=>item.identifier!==opening.items[0].identifier));
  const after = f.queueBodies.length;
  const quick = await f.request('queue',{...body,sessionRefill:true});
  assert.equal(quick.headers.get('X-RealSignal-Source'),'verified-session-catalog');
  assert.equal(f.queueBodies.length,after,'a deep verified catalog can now serve the same session immediately');
});

test('Classic Cartoons refills from its existing verified session catalog when the Archive relay is slow', async () => {
  const f = await fixture();
  const cartoon = index => {
    const series = ['Popeye', 'Top Cat', 'Betty Boop', 'Mighty Mouse', 'Clutch Cargo', 'Pink Panther'][index];
    const file = series + ' S01E01.mp4', sourceIdentifier = 'upload-' + index;
    const base = row(file);
    return {...base, identifier:sourceIdentifier+'::'+file, sourceIdentifier, title:series+' S01E01', seriesTitle:series,
      media:{...base.media, url:'https://archive.org/download/'+sourceIdentifier+'/'+encodeURIComponent(file)}};
  };
  f.incoming(Array.from({length:6},(_,index)=>cartoon(index)));
  const body = { channel:'150', iaRepair:true, serverCatalog:true, sessionId:'cartoon-refill', count:3 };
  const first = await (await f.request('queue', body)).json();
  assert.equal(first.ready,3);
  const started = first.items[0].identifier;
  await f.request('playback', { ...body, id:started, event:'started' });
  const calls = f.queueBodies.length;
  const nextResponse = await f.request('queue', { ...body, sessionRefill:true });
  assert.equal(nextResponse.headers.get('X-RealSignal-Source'),'verified-session-catalog');
  const next = await nextResponse.json();
  assert.equal(next.ready,3);
  assert.equal(next.items[0].identifier,first.items[1].identifier);
  assert.ok(next.items.every(row=>row.identifier!==started));
  assert.equal(f.queueBodies.length,calls);
});

test('upscale and reviewed Archive stations keep mislabeled, off-genre files out of ready queues',async()=>{
  const [{catalogFallbackAllowed},{iaReviewedFileAllowed,qualifyIaFileRecord}]=await modules;
  const archive=(source,file,title,width,height,extra={})=>({
    identifier:source+'::'+file,sourceIdentifier:source,fileName:file,title,...extra,
    media:{type:'video',url:'https://archive.org/download/'+source+'/'+encodeURIComponent(file),runtime:5100,width,height,verification:'transport',verifiedAt:Date.now()}
  });
  const samples=[
    ['10',archive('community','2016 House v Senate Softball Game.mp4','Classic Television',640,480),false],
    ['10',archive('music','recording.mp4','2016 House v Senate Softball Game',640,480),false],
    ['10',archive('2004-tristate-mufon-conference-kenny-young','talk.mp4','Classic TV',640,480),false],
    ['10',archive('theatrical','film.mp4','College Holiday (1936)',640,480),false],
    ['10',archive('test-transfer','film.mp4','Comedy from 1969',640,480,{subject:'Motion picture, feature film'}),false],
    ['10',archive('1680690618850','show.mp4','Lost Honeymooners: Finders Keepers. Airdate: December 15,1956',640,480,{year:2023}),true],
    ['10',archive('family-sitcom','S02E10.mp4','The Softball Game (1979)',640,480),true],
    ['10',archive('13queensboulevard','tv.mp4','13 Queens Boulevard (1979 ABC-TV Sitcom)',640,480),true],
    ['575',archive('notre-4-k','Notre4K.ia.mp4','The Hunchback of Notre Dame (1923)',3412,2560),true],
    ['575',archive('notre-4-k','Notre4K.ia.mp4','The Hunchback of Notre Dame (1923)',640,480),false],
    ['575',archive('notre-4-k','unrelated.mp4','The Hunchback of Notre Dame (1923)',3412,2560),false],
    ['575',archive('894_Dying_and_Sleeping_Same_Thing__qTXrykh5uGk__1080p_Cinema_restored_v2','Dying and Sleeping Same Thing.mp4','Dying and Sleeping Same Thing — 1080p Cinema Restoration',1440,1080),false],
    ['575',archive('TheFrontPage4k','vns98bn_1_ahq12asdf.ia.mp4','The Front Page (1931) — 4K Restoration',632,480),false],
    ['502',archive('0-120-minutes-sun-1999-mar-28','0 120 Minutes SUN 1999 MAR 28.mp4','MTV 120 Minutes (WOC)',720,480),true],
    ['502',archive('vintage-commercials-tvh4a-66th-academy-awards-abc7-chicago-mar-21-1994','tape.mp4','ABC Chicago · 66th Academy Awards (1994 VHS Recording)',640,480),false],
    ['502',archive('vintage-commercials-tvh6b-69th-academy-awards-abc7-chicago-mar-24-1997-disc-b','tape.mp4','ABC Chicago · 69th Academy Awards (1997 VHS Recording)',640,480),false],
    ['709',archive('pactvma-thanksgiving-parade','episode.mp4','This Week in Plymouth - Thanksgiving Parade & Plymouth Area Chamber of Commerce',640,480),false],
    ['502',archive('001-cheryl-besser-wedding-video-2','wedding.mp4','Manitoba Home Movie Archives · Wedding Video',720,480),false],
    ['709',archive('macysthanksgivingdayparade1989full','parade.mp4',"Macy's Thanksgiving Day Parade 1989",720,480),true],
    ['709',archive('we-the-people-the-constitutional-parade-1987','parade.mp4','We the People 200: The Constitutional Parade – Gregory Peck',720,480),false],
    ['709',archive('1953LeominsterVsFitchburgThanksgivingGame','game.mp4','1953 Leominster Vs Fitchburg Thanksgiving Game',1920,1080),false],
    ['131',archive('daycareofthedeadepisode1','daycare.mp4','Daycare Of The Dead Episode 1-Horror Hotel and Halloween Safety',640,360),false]
  ];
  const vm=require('node:vm');
  const clientChecks=['the_dial_desktop.html','the_dial_mobile.html','afterglow_ais_relay_worker.js'].map(file=>{
    const src=fs.readFileSync(path.join(root,file),'utf8');
    const s={URL};
    vm.createContext(s);
    vm.runInContext(src.match(/(?:export )?function iaReviewedFileAllowed\(item, channel\) \{[\s\S]*?^\}/m)[0]+';check=iaReviewedFileAllowed;',s);
    return s.check;
  });
  for(const [channel,item,allowed] of samples){
    const rules={channel,iaRepair:true,mediaTypes:['movies']};
    assert.equal(iaReviewedFileAllowed(item,channel),allowed,item.title+' '+item.media.width);
    for(const check of clientChecks) assert.equal(check(item,channel),allowed,item.identifier);
    if(!allowed){
      assert.equal(qualifyIaFileRecord(item,rules).accepted,false,item.identifier);
      assert.equal(catalogFallbackAllowed(item,rules),false,item.identifier);
    }
  }
});

test('late-night rotation identifies a dated broadcast by its actual host', async () => {
  const { archiveProgramIdentity } = await import('../realsignal_api_rotation.js');
  const allen = { identifier:'the-tonight-show-starring-johnny-carson::1954-09-27 - NBC Tonight Starring Steve Allen - S01E01.mp4',
    title:'The Tonight Show Starring Johnny Carson · NBC Tonight Starring Steve Allen' };
  const allenCopy = { identifier:'nbc-tonight::Tonight with Steve Allen 1954.09.27.mp4',
    title:'Tonight with Steve Allen' };
  const cavett = { identifier:'dick-cavett-show-decades::Dick Cavett Show 1970-04-09 Paul Simon.mp4',
    title:'The Dick Cavett Show · Paul Simon' };
  const cavettCopy = { identifier:'different-upload::Paul Simon, Mickey Mantle.mp4', title:'The Dick Cavett Show · April 9, 1970' };
  assert.equal(archiveProgramIdentity(allen,'17'),archiveProgramIdentity(allenCopy,'17'));
  assert.equal(archiveProgramIdentity(cavett,'17'),archiveProgramIdentity(cavettCopy,'17'));
  assert.notEqual(archiveProgramIdentity(cavett,'17'),archiveProgramIdentity({...cavett,identifier:cavett.identifier.replace('04-09','04-10')},'17'));
});

test('a return to Public Access TV excludes the last program actually shown in legacy recovery', async () => {
  const f = await fixture();
  const rows = ['retune.mp4','council.mp4','studio.mp4','festival.mp4'].map((filename,i) =>
    row(filename,{title:'Community cable episode '+i,seriesTitle:'Community show '+i}));
  f.incoming(rows);
  const body = {channel:'15',iaRepair:true,serverCatalog:true,sessionId:'public-access-return',
    count:3,mediaTypes:['movies']};
  const opening = await (await f.request('queue',body)).json();
  const fallbackStart = opening.items[0].identifier;
  const returning = await (await f.request('queue',{...body,viewerRecentIds:[fallbackStart]})).json();
  assert.equal(returning.ready,3);
  assert.ok(!returning.items.some(row=>row.identifier===fallbackStart));
  assert.equal(returning.v2.cycleReset,false);
});

for (const [channel, variants, subject] of [
  ['15', [['0017_Auction','0017 Auction'], ['0016_auction','0016 auction'], ['Auction116','Auction116']]],
  ['15', [['002_vaudeville','002 vaudeville'], ['003_vaudeville','003 vaudeville'], ['005-Vaudeville2011','005-Vaudeville2011']], 'A New Vaudeville Revue; community cable'],
  ['15', [['0017_Coffee_and_Connections_Police_August_2018','0017 Coffee and Connections Police August 2018'], ['00001_Coffee_and_Connections_with_Parks_Recreation_November_2017','00001 Coffee and Connections with Parks & Recreation November 2017'], ['0019_Coffee_and_Connections_Police_October_2018','0019 Coffee and Connections Police October 2018']], 'public access television'],
  ['17', [['roseanne-michelle','The Roseanne Show - Michelle Kwan (1998)'], ['roseanne-ruby','The Roseanne Show - Ruby Dee (1998)'], ['roseanne-tammy','The Roseanne Show - Tammy Faye Bakker (1998)']]],
]) test('channel '+channel+' preserves variety across separately uploaded episodes of one show', async () => {
  const f = await fixture();
  f.incoming([...variants.map(([identifier, title]) =>
    row(identifier+'.mp4',{identifier:identifier+'::'+identifier+'.mp4',title,media:{...row(identifier+'.mp4').media,url:'https://archive.org/download/'+identifier+'/'+identifier+'.mp4'},subject:subject || (channel==='15'?'Take it to the Auction; community cable':'television talk show')})),
    row('one.mp4',{title:channel==='17'?'The Dick Cavett Show · distinct broadcast':'Distinct broadcast one',seriesTitle:'Series one'}),
    row('two.mp4',{title:channel==='17'?'The Merv Griffin Show · distinct broadcast':'Distinct broadcast two',seriesTitle:'Series two'}),
  ]);
  const response = await f.request('queue',{channel,iaRepair:true,serverCatalog:true,sessionId:'variety-'+channel,count:3,mediaTypes:['movies']});
  const shelf = await response.json();
  assert.equal(shelf.ready,3);
  assert.equal(shelf.items.filter(item=>variants.some(([id])=>item.identifier.startsWith(id+'::'))).length,1);
  assert.ok(shelf.v2.catalogSize>=5);
});

test('Old Nick consults the verified relay even when D1 can serve an opening three-item loop', async () => {
  const sitcom = i => row('Benson-S01E'+i+'.mp4',{title:'Benson · Season One Episode '+i,year:1979});
  const originals=[1,2,3].map(sitcom);
  const f=await catalogFixture(originals);
  f.incoming(Array.from({length:18},(_,i)=>sitcom(i+4)));
  const body={channel:'19',count:3,iaRepair:true,serverCatalog:true,sessionId:'old-nick-unseen',mediaTypes:['movies']};
  const shelf=await (await f.request('queue',body)).json();
  assert.equal(shelf.ready,3);
  assert.equal(f.queueBodies.length,1);
  assert.ok(shelf.v2.catalogSize>=18);
  assert.ok(shelf.items.some(item=>!originals.some(old=>old.identifier===item.identifier)));
});
test('vintage sitcom identity groups alternate uploads by the actual season and episode', async () => {
  const {archiveProgramIdentity}=await import('../realsignal_api_rotation.js');
  const original={identifier:'dobie-gillis::Dobie Gillis - S01E07.mp4',title:'The Many Loves of Dobie Gillis · Episode 7'};
  const copy={identifier:'dobie-broadcast::Dobie Gillis S01 E07.ia.mp4',title:'Dobie Gillis'};
  assert.equal(archiveProgramIdentity(original,'19'),archiveProgramIdentity(copy,'19'));
  assert.notEqual(archiveProgramIdentity(original,'19'),archiveProgramIdentity({...copy,identifier:copy.identifier.replace('E07','E08')},'19'));
});

for (const [channel, name, badTitle] of [
  ['202', 'Stand-up Comedy', 'New World Next Week: Episode 141'],
  ['227', 'Top Gear Road Test', 'James May’s Toy Stories — Airfix'],
]) test(channel + ': a full relay shelf follows the station catalog policy', async () => {
  const old = Array.from({length: 8}, (_, i) => row('saved-' + i + '.mp4', {title: name + ' · Saved ' + i, genreVerified: true}));
  const fresh = Array.from({length: 5}, (_, i) => row('new-' + i + '.mp4', {title: name + ' · New ' + i, genreVerified: true}));
  const blocked = row('blocked.mp4', {title: badTitle, subject: name, genreVerified: true});
  const f = await catalogFixture([...old, blocked]);
  f.env.RELAY.fetch = async () => Response.json({items: fresh, candidateItems: fresh, ready: 5, rotationApplied: true});
  for (const iaRepair of [false, true]) {
    const p = await (await f.request('queue', {channel, iaRepair, serverCatalog: true, sessionId:'catalog-depth-' + iaRepair,
      count:5, themeTerms:name.toLowerCase().split(' ').slice(0, 2), viewerRecentIds: [old[0].identifier]})).json();
    assert.equal(p.items.length, 5);
    if (channel === '227') assert.ok(p.candidates >= 13, 'the full relay opening must retain the qualified saved candidates');
    else assert.equal(p.candidates, fresh.length, 'Comedy Archive keeps the reviewed relay shelf');
    assert.equal(p.candidateItems.some(item => item.identifier === blocked.identifier), false);
    assert.equal(p.items.some(item => item.identifier === old[0].identifier), false);
  }
  await Promise.all(f.pending);
});

test('Blues enriches a full but single-artist relay opening before reserving the first Next', async () => {
  const song = (artist, track, parent = artist.toLowerCase().replaceAll(' ', '-')) => {
    const file = track.replaceAll(' ', '-') + '.mp3';
    return { identifier: parent + '::' + file, title: artist + ' · ' + track, subject: 'blues',
      media: { type: 'audio', url: 'https://archive.org/download/' + parent + '/' + file, runtime: 220, verification: 'transport', verifiedAt: Date.now() } };
  };
  const title = "Lightnin' Hopkins";
  const narrow = [song(title, 'Legacy of the Blues', 'LegacyBluesLighninHopkins1'),
    song(title, 'Legacy of the Blues Part 2', 'LegacyBluesLighninHopkins1'), song(title, 'Country Blues', 'CountryBluesLightninHopkins1')];
  const saved = [song('Muddy Waters', 'Folk Singer'), song('Blind Lemon Jefferson', 'Matchbox Blues'),
    song("Howlin' Wolf", 'Smokestack Lightning', 'howlin-wolf')];
  const f = await catalogFixture([...narrow,...saved]);
  f.env.RELAY.fetch = async () => Response.json({ items:narrow, candidateItems:narrow, ready:3, rotationApplied:true });
  const res = await f.request('queue',{ channel:'905',count:3,iaRepair:true,mediaTypes:['audio'],serverCatalog:true,sessionId:'blues-artist-depth' });
  const shelf = await res.json();
  assert.equal(res.status,200);
  assert.equal(shelf.ready,3);
  assert.equal(new Set(shelf.items.map(x=>x.title.split(' · ')[0])).size,3);
  assert.ok(shelf.v2.catalogSize>=6);
});


test('OTR Theater does not restart its cycle from a two-record emergency catalog',async()=>{
 const record=(source,title)=>({identifier:source+'::episode.mp3',title,subject:'old time radio radio drama',
  media:{type:'audio',url:'https://archive.org/download/'+source+'/episode.mp3',runtime:1600,verification:'transport',verifiedAt:Date.now()}});
 const a=record('inner-sanctum','Inner Sanctum — The Enchanted Ghost'),b=record('the-shadow','The Shadow — House of Horror');
 const fresh=[record('suspense','Suspense — Ghost Hunt'),record('quiet-please','Quiet Please — Kill Me Again'),record('dimension-x','Dimension X — Mars Is Heaven')];
 const f=await catalogFixture([a,b]);
 f.env.RELAY.fetch=async()=>Response.json({ready:fresh.length,items:fresh,candidateItems:fresh,rotationApplied:true});
 const res=await f.request('queue',{channel:'926',count:3,iaRepair:true,mediaTypes:['audio'],serverCatalog:true,sessionId:'otr-depth'});
 assert.equal(res.status,200);
 const result=await res.json();
 assert.equal(result.ready,3);
 assert.ok(result.items.some(x=>fresh.some(y=>y.identifier===x.identifier)));
});
