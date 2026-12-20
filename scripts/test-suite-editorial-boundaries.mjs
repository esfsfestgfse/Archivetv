import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import worker,{catalogFallbackAllowed} from '../realsignal_api_v2_worker.js';
import {sourceProfile,qualifySourceItem} from '../realsignal_source_catalog.js';
import {iaKnownVideoPolicyViolation,qualifyIaFileRecord} from '../ia_file_contract.js';
const require=createRequire(import.meta.url),policy=require('../assets/source-program-policy.js');
const observed=[
 ['restoration-row','The Godfather Restoration & Film Preservation with James Mockoski | The Films At Home Podcast'],
 ['public-works','The Public Works Podcast: Norman Woods, Jr Episode'],
 ['green-culture','NAPTIME Bioactive Podcast: Exploring Cannabis Science and Community'],
 ['christmas-cartoon-club','PKnJ Cartoon Podcast - Frosty & The Simpsons Christmas Spectacular!'],
];
const program=(title,extra={})=>({id:'yt:abcdefghijk',title,description:'A substantial original television program.',provider:'YouTube',type:'embed',url:'https://www.youtube-nocookie.com/embed/abcdefghijk',duration:1800,aspectRatio:16/9,language:'en',rights:'Standard YouTube license',...extra});
test('OK TV rejects reviewed title and season conflicts in saved catalogs',()=>{
 const gothic={title:'American.Gothic.2016.s01e06.WEBDL.1080p.P.NewStudio.TV',seriesId:'tvmaze:1123',seriesStartYear:1995};
 assert.equal(policy.allow('ok-tv-1990s',gothic),false);
 assert.equal(policy.allow('ok-tv-2010s',{...gothic,seriesId:'tvmaze:6066',seriesStartYear:2016}),true);
 assert.equal(policy.allow('ok-tv-1970s',{title:'[site] Saturday.Night.Live.S51E12.1080p.HULU.WEB.DL',seriesId:'tvmaze:361',seriesStartYear:1975}),false);
 assert.equal(policy.allow('ok-tv-1970s',{title:'Saturday Night Live S05E01 1080p',seriesId:'tvmaze:361',seriesStartYear:1975}),true);
 assert.equal(policy.allow('ok-tv-channel',{title:'Saturday Night Live S51E12 1080p',seriesId:'tvmaze:361',seriesStartYear:1975}),true);
 assert.equal(policy.allow('ok-tv-2010s',{title:'Cold.Case.S05E06.1080p',seriesId:'tvmaze:59081',seriesStartYear:2018}),false);
 assert.equal(policy.allow('ok-tv-2000s',{title:'Cold.Case.S05E06.1080p',seriesId:'tvmaze:772',seriesStartYear:2003}),true);
 assert.equal(policy.allow('ok-tv-2000s',{title:'Modern Family (2010) S02 E01 WEB-DL 1080p',seriesId:'tvmaze:80',seriesStartYear:2009}),true);
 assert.equal(policy.allow('ok-tv-2000s',{title:'Kitchen.Nightmares.2023.S02E09.Leos.1080p',seriesId:'tvmaze:805',seriesStartYear:2007}),false);
 assert.equal(policy.allow('ok-gearhead-channel',{title:'top gear france road trip au japon - part 1.'}),false);
 assert.equal(policy.allow('ok-gearhead-channel',{title:'Top Gear visits France — Full Episode'}),true);
});
test("a failed maintenance search keeps an already qualified provider in service",async()=>{
 const source=fs.readFileSync(new URL("../realsignal_api_v2_worker.js",import.meta.url),"utf8");
 const scout=vm.createContext({
  sourceProviderKey:value=>value.toLowerCase(),mergeSourceLanes:()=>({items:[]}),catalogJob:()=>null
 });
 vm.runInContext(source.slice(source.indexOf("async function persistSourceHealth("),source.indexOf("function scheduleSourceRefresh(")),scout);
 const cooldowns=[];
 const env={realsignal_catalog:{
  prepare(){return {bind(...args){return args;}};},
  async batch(statements){cooldowns.push(...statements.filter(args=>args[0]==="field-notes:peertube"&&args[3]>0));}
 }};
 const profile={profileKey:"field-notes"};
 const failed=[{provider:"PeerTube",items:[],health:{error:"discovery timed out"}}];
 await scout.persistSourceLanes(env,profile,failed,{direct:true,retainedProviders:new Set(["peertube"])});
 assert.equal(cooldowns.length,0);
 await scout.persistSourceLanes(env,profile,failed,{direct:true,retainedProviders:new Set()});
 assert.equal(cooldowns.length,1,"a provider without qualified inventory still gets its cooldown");
});

test("Source Suite editorial checks work on older receivers without Object.hasOwn",()=>{
 const browser={window:{}};
 const source=fs.readFileSync(new URL("../assets/source-program-policy.js",import.meta.url),"utf8");
 vm.runInNewContext("Object.hasOwn=undefined;\n"+source,browser);
 const legacy=browser.window.RealSignalSourcePrograms;
 assert.equal(legacy.allow("map-room",program("Single-player Minecraft, Episode 4: Mapping & surveying")),false);
 assert.equal(legacy.allow("map-room",program("History of planetary cartography and map layout")),true);
});

test("batch 511 Source Suite enforces the program topic in live and saved catalogs", async()=>{
 const pairs = [
  [
    "public-health-archive",
    "HARVESTS FOR TOMORROW (1941) USDA AGRICULTURE FILM SOIL HEALTH & CROP ROTATION",
    "Introduction to Epidemiology"
  ],
  [
    "signal-room",
    "Historic Film Noir: House on Telegraph Hill (1951)",
    "The Telephone Exchange (1982) British Telecom Schools Film"
  ],
  [
    "darkroom",
    "[Tech Overview] IBM 3101 ASCII Display Station Keyboard",
    "The History of Photography and the Camera documentary"
  ],
  [
    "restoration-row",
    "Smithsonian 175th Film Fest: Golden Lion Tamarin Conservation",
    "The Delicate Science Of Preserving A Masterpiece"
  ],
  [
    "consumer-report",
    "Open-Source Assessment for Open Education: Lessons from TAO",
    "BIS Product Certification Film Ministry of Consumer Affairs"
  ],
  [
    "map-room",
    "Single-player Minecraft, Episode 4: Mapping & surveying",
    "History of planetary cartography and map layout"
  ],
  [
    "military-archive",
    "The Patrol (2013) | FULL WAR ACTION MOVIE",
    "The Untold Story of WWII Submariners"
  ],
  [
    "public-works",
    "Keynote - Machine agency - Infrastructure for creative automation",
    "After Dark: Infrastructure | Lost Landscapes of San Francisco"
  ],
  [
    "sound-lab",
    "Sound recording | Wikipedia audio article",
    "Making Waves: The Art of Cinematic Sound"
  ],
  [
    "workshop",
    "LiboCon2020: Certification Workshop",
    "1975 16mm Machine Shop Educational Film - THE TOOLMAKER’S ART"
  ],
  [
    "field-notes",
    "FOSS4GE 2024 | SpectralIndices.jl: Streamlining spectral indices access",
    "Natural history research as a replicable data science"
  ]
];
 for(const [key,rejected,admitted] of pairs){
  const bad=program(rejected), good=program(admitted);
  assert.equal(policy.allow(key,bad),false,rejected);
  assert.equal(catalogFallbackAllowed(bad,{sourceCatalog:true,channel:key}),false,rejected);
  assert.equal(policy.allow(key,good),true,admitted);
 }
});
test("batch 524 rejects off-topic programs in fresh and saved source catalogs",()=>{
 const examples=[
  ["workshop","Open Source Seed Saving Workshop with Aimee Fenech","“TOOL AND DIE MAKING” 1953 NATIONAL TOOL AND DIE MANUFACTURERS ASSOCIATION PROMO FILM  XD10964"],
  ["newsreel-exchange","TWMT: Week Ending June 13, 2025: A Lesson In Patience","The Video History of Our Times (newsreel footage) - 1941"],
  ["wild-earth-desk","No Man’s Sky Time (Polestar Expedition)","Researching endangered Humpback Dolphin in Mossel Bay, South Africa"],
  ["wild-earth-desk","Strain Hunters Jamaica Expedition","Expedition Antarctica | Free Documentary"],
  ["mission-control","Real Moon Astronaut Reacts to Moon Landing Deniers","Apollo Program: The Complete Story"],
  ["backroad-journal","Something in the water | Standard Time talk show S2E16","1960s AIR FRANCE TRAVELOGUE TRAVELING THROUGH FRANCE 76754"],
  ["backroad-journal","Roadside Picnic (full film)","Roadside Relics Around Provo Utah"],
  ["storm-lab","U.S. Navy TA-4 Skyhawk Jet Aircraft All Weather Instrument Flight Techniques","METEOROLOGY THE WARM FRONT 1960s U.S. NAVY PILOT TRAINING FILM WEATHER SYSTEMS"],
  ["atomic-age-files","Britain's Home Front Put That Light Out! - WWII Documentary Air Raid Precautions Home Front","COMMUNITY FALLOUT SHELTER PLANNING 1966 COLD WAR CIVIL DEFENSE FILM"],
  ["local-signal","Open Source Software in European Local Governments: A Multiple-case Study by the OSOR","History of CCX Public Access - 25 Years of TV (2009)"],
  ["local-signal","A Big City Girl Returns To Her Hometown And Meets An Old Flame | Full Christmas Rom Com Movie","1951 PUBLIC AFFAIRS TV SHOW WASHINGTON CLOSE-UP"],
  ["local-signal","Public Access Limited (2022) | Shot-On-Video Fantasy Horror Film","George Stoney, Public Access history Sidney Dean roll-in"],
 ];
 for(const [key,rejected,admitted] of examples){
  const bad=program(rejected),good=program(admitted);
  assert.equal(policy.allow(key,bad),false,rejected);
  assert.equal(catalogFallbackAllowed(bad,{sourceCatalog:true,channel:key}),false,rejected);
  assert.equal(policy.allow(key,good),true,admitted);
 }
});
test("batch 536 off-genre clips stay out of fresh and retained Source Suite programs",()=>{
 const examples=[
  ["rhythm-archives","The 15 Bestselling Country Songs of the 1990s","Ray Charles: The Genius of Soul"],
  ["freedom-stories","S8 E24: Voting Rights, Duck Stamps & Haiti: Last Week Tonight with John Oliver","100 Years of Women’s Voting Rights | Citizen: Full-Length Documentary"],
  ["black-stage","A Raisin in the Sun Act I Scene 1","St. Paul Hanoi | A Raisin In The Sun - Full Play"],
  ["black-stage","THE SHAWSHANK REDEMPTION PLAY Sept 2021 August Wilson Center, Pittsburgh, PA","Joe Turner’s Come & Gone PLAY (August Wilson)"],
  ["documentary-desk","3+ Hours Of WW2 Facts To Fall Asleep To","The Race for Space (1959)"],
  ["invention-files","Towards Biotechnology Design Consultancies","The Bauhaus Design Process"],
  ["blueprint","Human microservices at the Dutch Railways: modern architecture, ancient hardware?","Preserving Phoenix Modernism: Alison King of Modern Phoenix on Architecture"],
  ["blueprint","Ralf D. Müller: The Future of Software Architecture: How GenAI and LLMs Are Shaping the Code of Tomorrow","8,000 Years of Georgian Architecture: From Ancient Megaliths to Modern Cities"],
  ["rail-archive","226 People in a Train Buried by Snow: Donner Pass, 1952 | History for Sleep","A full documentary on the 1952 Donner Pass avalanche"],
  ["flight-deck","How Did Dubai Become So Rich? Documentary About Dubai","People in the Sky: History of UK Passenger Flight & Aircraft Design"],
  ["ocean-desk","The Most Relaxing Facts About The Sea to Fall Asleep To","The Boundless Seas: An Oceanography Research Film"],
  ["animal-care","Exploring an Abandoned ZOO! What did we find??","Risky Lion Surgery | Bondi Vet Season 3 Episode 15"],
  ["food-lab","The Great Famine (1315–1317) — When Europe’s System Collapsed | AI Reconstruction","Why Milk Becomes Yogurt: The Chemistry of Fermentation"],
  ["food-lab","FAFU-CHINA: Integrated Fermentation of Bioethanol (2020) - Team Presentation [English]","Sandor Katz: The Art of Fermentation; Science & Cooking Public Lecture Series"],
 ];
 for(const [key,rejected,admitted] of examples){
  const bad=program(rejected),good=program(admitted);
  assert.equal(policy.allow(key,bad),false,rejected);
  assert.equal(catalogFallbackAllowed(bad,{sourceCatalog:true,channel:key}),false,rejected);
  assert.equal(policy.allow(key,good),true,admitted);
 }
});
for(const file of ["the_dial_desktop.html","the_dial_mobile.html"])test(file+": Workshop uses the tested direct film once and honors a requested Next title",()=>{
 const html=fs.readFileSync(new URL("../"+file,import.meta.url),"utf8");
 const code=html.match(/^function v2WorkshopOpening\([\s\S]*?^}/m);
 assert.ok(code);
 const recent=[],skipped=[],rejected=[];
 let cast=false;
 const scope={window:{__rsCastIsConnected:()=>cast},document:{body:{classList:{contains:()=>false}}},
  v2Recent:()=>recent,v2Rejected:()=>rejected,v2SourceProgramAllowed:(profile,item)=>policy.allow(profile.profileKey,item)};
 vm.runInNewContext(code[0],scope);
 const profile={profileKey:"workshop",name:"The Workshop"};
 const native=program("Casting Good Type",{id:"pt:peertube.dngr.us/a589684a-bab9-48ae-bf12-69ade52ffeee",provider:"PeerTube",type:"video",
  url:"https://peertube.dngr.us/static/streaming-playlists/hls/a589684a-bab9-48ae-bf12-69ade52ffeee/master.m3u8"});
 const state={items:[program("A History of the Machine Shop"),native],nextSkipped:skipped};
 assert.equal(scope.v2WorkshopOpening(profile,state),1);
 recent.push(native.id);assert.equal(scope.v2WorkshopOpening(profile,state),-1);recent.pop();
 skipped.push(native.id);assert.equal(scope.v2WorkshopOpening(profile,state),-1);skipped.pop();
 rejected.push(native.id);assert.equal(scope.v2WorkshopOpening(profile,state),-1);rejected.pop();
 cast=true;assert.equal(scope.v2WorkshopOpening(profile,state),-1);
 assert.match(html,/if\(!requestedProgramId&&profile\.profileKey==="workshop"\)\{\s*\/\/ This Workshop film has a measured first frame[\s\S]*?v2WorkshopOpening\(profile,state\)/);
});
test("batch 548 excludes observed topic and format mismatches",()=>{
 const examples=[
  ["language-lab","Dopcom Creechers pixel art 2025-02-27: Non-Negotiable Linguistics Lesson","NOVA: In Search of the First Language (1994)"],
  ["language-lab","The Entire History of Language | History for Sleep","The science of how humans fall asleep and lose the ability to speak"],
  ["legal-record","TEI source files and the Zenodo archive","RIPPLE Rights in Practice Public Legal Education Film"],
  ["earth-lab","Geology — 8 Hours of Facts to Fall Asleep To — No Adverts","New Zealand’s Wild Geology"],
  ["textile-archive","[FR][Chobitty] Weaving Tides - Découverte","The Art of Basket Weaving | Artbound | Season 9, Episode 8"],
  ["stage-door","Goldberg Variations Complete (J.S. Bach BWV 988), with score, Kimiko Ishizaka piano","The Nutcracker Ballet (FULL PERFORMANCE)"],
  ["print-shop","Publishing 14000 Businesses to OpenStreetMap How Community Feedback Reshaped Our Publisher","THE HISTORY OF PRINTING 1970s DOCUMENTARY FILM GUTENBERG TO LINOTYPE TO ROTARY PRESS"],
  ["memory-bank","Charles Manson's first prison interview | 60 Minutes Australia","NHGRI's Oral History Collection: Interview with Karen Rothenberg"],
  ["cartoon-time-machine","The Forgotten Kingdom | Full Movie in English | Animated Family Adventure, HD","Tom & Jerry | Triple Trouble | Classic Cartoon Compilation | WB Kids"],
  ["tv-time-machine","THE RACE FOR SPACE 1959 EARLY SPACE FLIGHT HISTORY DOCUMENTARY 51264","1951 PUBLIC AFFAIRS TV SHOW WASHINGTON CLOSE-UP"],
  ["cooks-table","Columbo Outsmarts Suspects: Classic Showdowns Compilation | Columbo","The French Chef: French Onion Soup"],
  ["gearhead-garage","The History of Cars - A Sleep Documentary | Sleep Story","Jay Leno's Garage: The Wraith (Full Episode)"],
 ];
 for(const [key,bad,good] of examples){
  assert.equal(policy.allow(key,program(bad)),false,bad);
  assert.equal(catalogFallbackAllowed(program(bad),{sourceCatalog:true,channel:key}),false,bad);
  assert.equal(policy.allow(key,program(good)),true,good);
 }
});
test("batch 560 excludes observed programming that belongs in another channel or format",()=>{
 const examples=[
  ["green-culture","Episode 101: Plant Stress and Cannabinoid Relationships with Dr. Monique McHenry","High: The True Tale of American Marijuana"],
  ["animation-desk","Stop-motion Animation History With LAIKA Studios | STUFF YOU MISSED IN HISTORY CLASS","Computer Animation Festival (1996)"],
  ["animation-desk","CHS 2019 FILM FESTIVAL SHOW REEL PT 1 EXPERIMENTAL ANIMATION DOCUMENTARY","Fantastic Animation Festival 1977 - Full Video"],
  ["animation-desk","Producing Independent Global Animation Films","Sita Sings the Blues (2008) | Animated Indie Masterpiece"],
  ["animation-desk","Animation as a therapy during a full-scale war","A Complete Stop-Motion Animated Feature"],
  ["travel-reel","The Universe: The Future of Interstellar Travel (S3, E3) | Full Episode | History","The Call of Cairo | Across the Seven Seas TV Show Episode"],
  ["travel-reel","The Mystery of Alien Travel Through History | Ancient Aliens","The Grand Belizean Roadtrip | Belize Travel Documentary"],
  ["screen-test","MEN OF GLOUCESTER MASSACHUSETTS NEW ENGLAND FISHING INDUSTRY 1946 FORD MOTOR FILM 43544","The History of Hollywood Film Cameras and Cinematography"],
  ["screen-test","Their Cameras Capture An Alternate Reality | ALTERVERSE | Full Movie","BASIC MOTION PICTURE TECHNIQUES 1940s CELLULOID COLLEGE TRAINING FILM"],
  ["classic-sitcom-room","Reba Full Episode HD | Reba McEntire Show Classic Family Comedy Sitcom | Best Comedy Moments! #41","Soap | S1E1 FULL EPISODE | Classic TV Rewind"],
  ["film-noir-desk","Gentleman Killer (1954) | FULL MOVIE | Classic Hollywood Crime Noir","The Big Combo (1955) | Classic Film Noir | Full Movie"],
  ["horror-house","FULL MOVIE: Little Monsters 🧟 Adventures with the Monster Under the Bed!","NIGHTMARE Rare Hammer Horror B&W 1964 (FULL MOVIE)"],
  ["western-screen","Dead Frontier: Outbreak 2 playthrough","Blue Steel (1934) — John Wayne’s Public Domain Western | Full Movie in HD"],
  ["sci-fi-signal","The Kaiju Preservation Society – John Scalzi | Full Audiobook | Science Fiction Adventure","Science Fiction Theater - Full Episode - S1 E05 - Stranger in the Desert"],
  ["sci-fi-signal","10 Forgotten Sci-Fi TV Shows That Deserve a Comeback","Now Is Tomorrow (1958) — Lost Sci-Fi Pilot by Twilight Zone Writer Richard Matheson"],
  ["game-show-archive","Guess the Pokemon Quiz | Guess 151 Pokemon (Gen 1)","The Price Is Right with Bob Barker FULL EPISODE September 13, 1982"],
  ["variety-hour","Doobie or Not Doobie - Part 1 | What's Happening!! | FULL EPISODE | S2E16","Sammy Davis Jr. | The Dean Martin Celebrity Roasts | FULL EPISODE"],
  ["travel-reel","The Universe: Dangerous DARK MATTER & Space Travel *3 Hour Marathon* | History","The Grand Belizean Roadtrip | Belize Travel Documentary"],
  ["travel-reel","Days Of Future Past Time Travel Documentary History Channel HD","The Call of Cairo | Across the Seven Seas TV Show Episode"],
 ];
 for(const [key,rejected,admitted] of examples){
  const bad=program(rejected,{duration:5500}), good=program(admitted,{duration:5500});
  assert.equal(policy.allow(key,bad),false,rejected);
  assert.equal(catalogFallbackAllowed(bad,{sourceCatalog:true,channel:key}),false,rejected);
  assert.equal(policy.allow(key,good),true,admitted);
 }
});
test("batch 572 removes non-program uploads while preserving complete shows and films",()=>{
 const examples=[
  ["family-tv-club","Zee Cine Awards 2019 - Full Episode - Zee TV","Hero Elementary FULL EPISODE | Heroes in Space! | PBS KIDS"],
  ["family-tv-club","Dr. Phil Show 2026 | New Full Episode | Emotional Family Drama","The Partridge Family | FULL EPISODE | Classic TV Rewind"],
  ["sports-film-room","3 Hours of MLB Lore To Fall Asleep To","The Black Sox Scandal – A Chicago Stories Documentary"],
  ["jukebox-television","Concert de Clare & The Noise [audio]","Fleetwood Mac - The Dance Full Concert (DVD 1997)"],
  ["jukebox-television","Radio Brutus Live generated audio-reactive visuals | Live music by DAG","America - Sound Stage Live at Chicago (2008), Complete Concert , Full HD 1080p & High Quality audio"],
  ["holiday-movie-house","Kiff Halloween Full Episode! The Screamwriter | Disney Channel","Catering Christmas | Full Christmas Movie"],
  ["christmas-movie-house","Classic Christmas Cartoons #vintage #cartoon #old #christmas #movie","A Heartwarming Holiday Classic: Beyond Christmas (1940) | Full Movie"],
  ["christmas-cartoon-club","The Peppermint Kandy Kids - Frosty the Snowman (Full Album)","Rudolph & Frosty’s Christmas in July (1979) 4K Restoration"],
  ["halloween-movie-house","She Gave Birth to a DRAGON! | Mother’s Monster (2026) | Full Fantasy Movie 4K AI","House on Haunted Hill (1959) | Full Movie"],
  ["halloween-cartoon-club","It’s The Great Pumpkin Charlie Brown | Full Soundtrack.","Scary Godmother: Halloween Spooktakular (HD)"],
  ["halloween-cartoon-club","Halloween Picnic with Snoopy & Charlie Brown | Cozy Autumn Lofi for Study & Relax","Terror Tales of the Park III: FULL EPISODE"],
 ];
 for(const [key,bad,good] of examples){
  assert.equal(policy.allow(key,program(bad)),false,bad);
  assert.equal(catalogFallbackAllowed(program(bad),{sourceCatalog:true,channel:key}),false,bad);
  assert.equal(policy.allow(key,program(good)),true,good);
 }
 assert.equal(policy.allow("sci-fi-signal",program("Artificial Army | Full Sci-Fi Movie | 4K")),true);
 assert.equal(policy.allow("christmas-cartoon-club",program("Frosty the Snowman (1969) | Full Special | AI Restoration")),true);
});
test('spoken-language evidence survives misleading English metadata in fresh, retained and cached Source programs',async()=>{
 const key='comedy-circuit',profile=sourceProfile({profileKey:key});
 const german=program('Ganze Folge mit Atze Schröder | Lucky Punch Comedy Club',{id:'yt:c5PIN8CRSzs',account:'BR Kabarett & Comedy',language:'en-US'});
 const conflict=program('Stand Up Comedy Full Performance',{id:'yt:conflict',language:'en-US',defaultAudioLanguage:'de',defaultLanguage:'en'});
 const good=program('Stand Up Comedy Full Performance',{id:'yt:good',defaultAudioLanguage:'en-US',defaultLanguage:'de'});
 for(const bad of [german,conflict]){
  assert.equal(policy.allow(key,bad),false);assert.equal(qualifySourceItem(profile,bad),null);
  assert.equal(catalogFallbackAllowed(bad,{sourceCatalog:true,channel:key}),false);
 }
 const normalized=qualifySourceItem(profile,good);assert.ok(normalized);
 assert.equal(normalized.defaultAudioLanguage,'en-US');assert.equal(normalized.defaultLanguage,'de');
 assert.equal(policy.allow('documentary-desk',program('German History | Full Documentary',{defaultAudioLanguage:'en'})),true);
 const response=await worker.fetch(new Request('https://api.test/api/v3/guide?channel='+key),{realsignal_catalog:db([row(german),row(conflict),row(good)])},{waitUntil(){}});
 const guide=await response.json();assert.deepEqual(guide.items.map(x=>x.id),[good.id]);
 const statusResponse=await worker.fetch(new Request('https://api.test/api/v3/source/status?profileKey='+key),{realsignal_catalog:db([row(german),row(conflict),row(good)])},{waitUntil(){}});
 const status=await statusResponse.json();assert.deepEqual(status.items.map(x=>x.id),[good.id]);
 assert.equal(status.items[0].defaultAudioLanguage,'en-US');assert.equal(status.items[0].defaultLanguage,'de');
 for(const file of ['the_dial_desktop.html','the_dial_mobile.html']){
  const html=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),scope={window:{RealSignalSourcePrograms:policy}};vm.createContext(scope);
  vm.runInContext(['v2SourceProgramAllowed','v2PruneSourcePrograms'].map(name=>html.split('\n').find(line=>line.startsWith('function '+name+'('))).join('\n'),scope);
  const state={items:[german,conflict,good],cursor:0,currentId:german.id,pendingId:conflict.id};scope.v2PruneSourcePrograms(profile,state);
  assert.deepEqual(Array.from(state.items,x=>x.id),[good.id]);assert.equal(state.currentId,'');assert.equal(state.pendingId,'');
 }
});
test('reviewed Hindi and unverified competition uploads cannot re-enter the English comedy lane',async()=>{
 const key='comedy-circuit',profile=sourceProfile({profileKey:key});
 const rejected=[program("BIN BOLE BOL EP02 | India's Live Comedy Game Show",{id:'yt:SpSsy62IImo',language:'en'}),program('3RD ROUND COMEDIAN SEARCH PART-1',{id:'yt:ggG8Jn0r7ks',language:'en'})];
 const good=program('Josh Johnson - Full Stand Up Comedy Performance',{id:'yt:good',defaultAudioLanguage:'en'});
 for(const item of rejected){assert.equal(policy.allow(key,item),false);assert.equal(qualifySourceItem(profile,item),null);assert.equal(catalogFallbackAllowed(item,{sourceCatalog:true,channel:key}),false);}
 const response=await worker.fetch(new Request('https://api.test/api/v3/source/status?profileKey='+key),{realsignal_catalog:db([...rejected.map(row),row(good)])},{waitUntil(){}});
 assert.deepEqual((await response.json()).items.map(x=>x.id),[good.id]);
 assert.equal(policy.allow(key,program('Stand Up Comedy Full Performance',{id:'yt:eynG7hGrEHs',defaultAudioLanguage:'en-US'})),true,'actual English audio version stays available');
});
test('Comedy Circuit rejects Debian conference talks framed as stand-up',async()=>{
 const key='comedy-circuit',profile=sourceProfile({profileKey:key});
 const talks=[
  ['32bdffd7-a65a-4577-b69e-471e3ad5ba9a',"Enrico's semi serious stand up comedy",'by Enrico Zini At: DebConf15. I will ramble freely about Debian and everything else I care about.'],
  ['fdcff0e4-a8b0-4ddc-89a0-ef0562fdd53e','Semi-serious stand up comedy, 10 years later','by Enrico Zini At: DebConf25. I will again ramble freely about Debian.'],
 ].map(([id,title,description])=>program(title,{id:'pt:peertube.debian.social/'+id,description,provider:'PeerTube',url:'https://peertube.debian.social/videos/embed/'+id}));
 const good=program('Roast Battle DFW #14 | FULL SHOW',{id:'yt:Azr7XuLb9iI',description:'Live at Dallas Comedy Club.'});
 for(const talk of talks){
  assert.equal(policy.allow(key,talk),false);
  assert.equal(qualifySourceItem(profile,talk),null);
  assert.equal(catalogFallbackAllowed(talk,{sourceCatalog:true,channel:key}),false);
 }
 assert.ok(qualifySourceItem(profile,good));
 const response=await worker.fetch(new Request('https://api.test/api/v3/source/status?profileKey='+key),{realsignal_catalog:db([...talks.map(row),row(good)])},{waitUntil(){}});
 assert.deepEqual((await response.json()).items.map(x=>x.id),[good.id]);
});
test('Comedy Circuit admits the performance itself across discovery, saved catalogs and both clients',async()=>{
 const key='comedy-circuit',profile=sourceProfile({profileKey:key});
 const rejected=[
  program('What happened at court as Russell Brand found guilty of rape',{id:'yt:3N69TfL6sXs',account:'ITV News',description:'The comedian was found guilty after a trial.'}),
  program('Dave Chappelle Walked Away From $50 Million | The Story Behind His Decision',{id:'yt:Dn8VdclvaIE',description:'In this video, we explore his career and one of the most talked-about moments in comedy history.'}),
  program('Funny On Purpose: The History of Stand-Up Comedy',{id:'yt:e4igO97KKcs'}),
  program('Oh, Rick! - Full Stand-Up Comedy Documentary | Comedy Cellar NYC (2017)',{id:'yt:gpbnF8Qr0Nc',account:'Oh, Rick!'}),
  program('Comedy’s Most Controversial Moments In History | Compilation',{id:'yt:PMesy3PGWCw',account:'Weird History',description:'A compilation about controversies involving comedians.'}),
  program('Wyatt Cenac Interview: Breaking Barriers in Late-Night TV | THE THREAD Documentary Series',{id:'yt:nTbyZe70Q28'}),
 ];
 const performances=[
  program('Foil Arms and Hog: Swines - Live Sketch Comedy (FULL SHOW)',{id:'yt:3-p5Nqs-HDU'}),
  program('Joe List: I Hate Myself - Full Special',{id:'yt:odtAJ2kPdqc',account:'Comedy Central Stand-Up'}),
  program('WHO DID 9/11? | STAND UP COMEDY',{id:'yt:Bm5xtuK6AE8',account:'Sammy Obeid'}),
  program("Shoot From The Hip #19 - 'stuck in a lift with a German' | FULLY IMPROVISED COMEDY SHOW",{id:'yt:ugkm8C_BsE0',account:'Shoot From The Hip'}),
  program('Naked Video (1991) Series 5 Episode 5 | Classic BBC Scotland Sketch Show',{id:'yt:q69jyJ7un_c'}),
 ];
 for(const item of rejected){
  assert.equal(policy.allow(key,item),false,item.title);
  assert.equal(qualifySourceItem(profile,item),null,item.title);
  assert.equal(catalogFallbackAllowed(item,{sourceCatalog:true,channel:key}),false,item.title);
 }
 for(const item of performances)assert.ok(qualifySourceItem(profile,item),item.title);
 const results=[...rejected,...performances],expected=performances.map(x=>x.id);
 for(const route of ['source/status?profileKey=','guide?channel=']){
  const response=await worker.fetch(new Request('https://api.test/api/v3/'+route+key),{realsignal_catalog:db(results.map(row))},{waitUntil(){}});
  assert.deepEqual((await response.json()).items.map(x=>x.id).sort(),[...expected].sort());
 }
 for(const file of ['the_dial_desktop.html','the_dial_mobile.html']){
  const html=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),scope={window:{RealSignalSourcePrograms:policy}};vm.createContext(scope);
  vm.runInContext(['v2SourceProgramAllowed','v2PruneSourcePrograms'].map(name=>html.split('\n').find(line=>line.startsWith('function '+name+'('))).join('\n'),scope);
  const state={items:[...results],cursor:0,currentId:rejected[0].id,pendingId:rejected[1].id};scope.v2PruneSourcePrograms(profile,state);
  assert.deepEqual(Array.from(state.items,x=>x.id),expected);assert.equal(state.currentId,'');assert.equal(state.pendingId,'');
 }
});
test('Documentary Desk reviewed direct copies keep the official YouTube program identity',async()=>{
 const pilot=policy.documentaryPilot;
 assert.ok(pilot,'the reviewed pilot catalog is available to both dials');
 const items=pilot.items(),profile=sourceProfile({profileKey:'documentary-desk'});
 assert.deepEqual(Array.from(items,row=>row.id).sort(),['yt:3Wc5ts7m9iE','yt:DL8Ql0p2qzo','yt:SgYrj5zJAKQ','yt:xhLkDOEPWzA']);
 for(const official of items){
  assert.ok(qualifySourceItem(profile,official));
  const direct=pilot.direct(official);
  assert.ok(direct);
  assert.equal(direct.id,official.id);assert.equal(direct.title,official.title);
  assert.equal(direct.provider,'PeerTube');assert.equal(direct.type,'video');
  assert.equal(direct.embedUrl,'');
  assert.ok(direct.rights.includes('Public domain'));
  assert.equal(pilot.direct({...official,url:'https://example.com/substitute.mp4'}),null);
  assert.ok(pilot.isCopy({id:direct.copyId}));
  assert.ok(!pilot.isCopy({id:official.id}));
 }
 for(const file of ['the_dial_desktop.html','the_dial_mobile.html']){
  const html=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
  const enabled=html.match(/^function v2DocumentaryPilot\(.*$/m);
  const play=html.match(/^async function playDocumentaryPilot\([\s\S]*?^}/m);
  assert.ok(enabled&&play);
  const calls=[],scope={window:{RealSignalSourcePrograms:policy},URLSearchParams,location:{search:''},token:18,powered:true,curNum:539,V2_PREVIEW_PROFILES:{"documentary-desk":profile},
   document:{body:{classList:{contains:()=>false}}},playFile(...args){calls.push(args);return Promise.resolve(true);}};
  vm.runInNewContext(enabled[0]+'\n'+play[0],scope);
  const next=html.match(/^function v2NextFreshIndex\(.*$/m);
  assert.ok(next);
  const watched=[items[0].id];
  Object.assign(scope,{v2Recent:()=>watched,v2RecentSeries:()=>[]});
  scope.window.RealSignalOKEmbed={musicProfile:()=>false};
  vm.runInNewContext(next[0],scope);
  scope.location.search='?documentaryDirect=1';
  const nextState={items:[items[2],items[0],{id:'yt:ordinary'}],cursor:1};
  assert.equal(scope.v2NextFreshIndex(profile,nextState,items[0].id),0,'a catalog refill cannot strand a verified unseen direct copy before the playing cursor');
  watched.push(items[2].id);
  assert.equal(scope.v2NextFreshIndex(profile,nextState,items[0].id),2,'the ordinary catalog continues after the seen direct copies');
  scope.location.search='';
  const ch={num:539,previewKey:'documentary-desk'},item=items[0];
  assert.equal(await scope.playDocumentaryPilot(item,ch,{},18),null);
  scope.location.search='?documentaryDirect=1';
  assert.equal((await scope.playDocumentaryPilot(item,ch,{},18)).id,item.id);
  assert.equal(calls[0][0].provider,'PeerTube');assert.ok(calls[0][5].startDeadline>Date.now());
  scope.playFile=async()=>false;
  assert.equal(await scope.playDocumentaryPilot(item,ch,{},18),null,'native failure leaves the official program available');
  scope.window.__rsCastIsConnected=()=>true;
  assert.equal(await scope.playDocumentaryPilot(item,ch,{},18),null);
 }
});
for(const [key,title] of observed)test(key+': observed podcast cannot enter fresh or cached playback',()=>{
 const item=program(title);assert.equal(policy.allow(key,item),false);
 assert.equal(qualifySourceItem(sourceProfile({profileKey:key}),item),null);
 assert.equal(catalogFallbackAllowed(item,{sourceCatalog:true,channel:key}),false);
});
test('companion-podcast footers and podcasting subjects do not veto real programs',()=>{
 for(const key of ['restoration-row','public-works','green-culture','christmas-cartoon-club']){
  assert.equal(policy.allow(key,program('A Complete Original Program',{description:'Full television program. Listen to our companion podcast below.'})),true);
  assert.equal(policy.allow(key,program('A Complete Original Program',{description:'This video contains no AI-generated footage.'})),true);
 }
 for(const title of ['A History of Podcasting | Full Documentary','A History of Podcasts | Full Documentary']){
  const item=program(title,{description:'A substantial history documentary.'});assert.equal(policy.allow('documentary-desk',item),true);
  assert.ok(qualifySourceItem(sourceProfile({profileKey:'documentary-desk'}),item));
  assert.equal(catalogFallbackAllowed(item,{sourceCatalog:true,channel:'documentary-desk'}),true);
 }
 for(const title of ['Weekly Infrastructure Podcasts','Infrastructure Vodcast'])assert.equal(policy.allow('public-works',program(title)),false);
});
const ia=(title,extra={})=>({id:'archive-program::program.mp4',title,type:'video',language:'eng',media:{type:'video',url:'https://archive.org/download/archive-program/program.mp4',runtime:1800,width:640,height:480,verification:'transport',verifiedAt:Date.now()},...extra});
test('IA plural podcast rejection preserves legitimate audio and original cartoon shorts',()=>{
 const bad=ia('My Own Bowling Videos (Podcasts)');assert.equal(iaKnownVideoPolicyViolation(bad,{channel:'79'}),true);
 assert.equal(qualifyIaFileRecord(bad,{channel:'79'}).accepted,false);
 const audio=ia('Weekly Gardening Podcasts',{type:'audio',media:{type:'audio',url:'https://archive.org/download/archive-program/podcast.mp3'}});
 assert.equal(iaKnownVideoPolicyViolation(audio,{channel:'203'}),false);
 assert.equal(qualifyIaFileRecord(audio,{channel:'203',mediaTypes:['audio'],requireTransport:false}).accepted,true);
 const cartoon=ia('Looney Tunes - Complete Original Cartoon',{id:'looney-tunes-complete::original.mp4',media:{type:'video',sourceIdentifier:'looney-tunes-complete',fileName:'original.mp4',url:'https://archive.org/download/looney-tunes-complete/original.mp4',runtime:420,width:640,height:480,verification:'transport',verifiedAt:Date.now()}});
 assert.equal(qualifyIaFileRecord(cartoon,{channel:'150'}).accepted,true);
 assert.equal(iaKnownVideoPolicyViolation(ia('An Original Television Satire'),{channel:'202'}),false);
});
for(const file of ['the_dial_desktop.html','the_dial_mobile.html'])test(file+': cached IA video also rejects plural podcast labels',()=>{
 const html=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),start=html.indexOf('function iaKnownVideoPolicyViolation('),end=html.indexOf('function iaProgramDenyTerms(',start),scope={};
 vm.runInNewContext(html.slice(start,end),scope);
 assert.equal(scope.iaKnownVideoPolicyViolation(ia('Infrastructure Vodcasts'),{channel:204}),true);
 assert.equal(scope.iaKnownVideoPolicyViolation(ia('My Own Bowling Videos (Podcasts)'),{channel:79}),true);
});
function row(item){return {id:item.id,title:item.title,description:item.description,provider:item.provider,duration_seconds:item.duration,aspect_ratio:item.aspectRatio,media_type:item.type,media_url:item.url,rights:item.rights,metadata_json:JSON.stringify(item),catalog_depth:17,unseen_count:12,last_seen_at:Date.now()};}
function db(rows){return {prepare(sql){return {bind(...args){return {async all(){
 if(!/FROM programs/.test(sql))return {results:[]};
  const paged=/OFFSET\s+\?/i.test(sql),limit=Number(args[paged?args.length-2:args.length-1])||rows.length,offset=paged?Number(args[args.length-1])||0:0;
 return {results:rows.slice(offset,offset+limit).map(r=>{
  const out={...r,catalog_depth:rows.length,unseen_count:rows.filter(x=>x.last_served_at==null).length};
  if(!/SELECT\s+p\.\*|metadata_json/.test(sql))delete out.metadata_json;
  if(!/SELECT\s+p\.\*|aspect_ratio/.test(sql))delete out.aspect_ratio;
  return out;
 })};
},async first(){return null;}};}};}};}

test("Movie House guide reads the same qualified fallback catalog as playback",async()=>{
 const lead=row(program("Rogue Signal (1994) | Full Movie | Science Fiction",{id:"yt:lead1111111",duration:5300,year:"1994",description:"A feature film. This movie is a full-length science fiction feature."}));
 const seen=row(program("Crystal Orbit (2005) | Full Movie | Science Fiction",{id:"yt:seen1111111",duration:5100,year:"2005",description:"A science fiction feature film."}));
 const trailer=row(program("Crystal Orbit (2005) | Official Trailer",{id:"yt:trailer1111",duration:1100,year:"2005"}));
 const keys=[];
 const catalog={prepare(sql){return {bind(key,...args){return {async all(){
  if(/^SELECT program_id FROM channel_freshness/.test(sql))return {results:[{program_id:seen.id}]};
  if(!/FROM programs/.test(sql))return {results:[]};
  keys.push(key);
  return {results:key==="movie-house"?[{...trailer,catalog_depth:1,unseen_count:1}]:key==="sci-fi-signal"?[lead,seen]:[]};
 },async first(){return null;}};}};}};
 const res=await worker.fetch(new Request("https://api.example/api/v3/guide?channel=movie-house&limit=8"),{realsignal_catalog:catalog},
  {waitUntil(){assert.fail("guide must remain read-only");}});
 assert.equal(res.status,200);
 const guide=await res.json();
 assert.equal(keys[0],"movie-house");assert.ok(keys.includes("sci-fi-signal"));
 assert.equal(guide.source,"d1-family-source-catalog");
 assert.deepEqual(guide.items.map(x=>x.id),[lead.id]);
 assert.equal(guide.current.title,lead.title);
 assert.equal(guide.catalogDepth,2);assert.equal(guide.unseenCount,1);
});
test("Noir guide honors the requested listing length with distinct, qualified films",async()=>{
 const features=Array.from({length:10},(_,i)=>row(program("Feature "+i+" ("+(1941+i)+") | Full Movie | Film Noir",{
   id:"yt:nr"+String(i).padStart(9,"0"),duration:5400,year:String(1941+i),description:"A classic full-length film noir.",
 })));
 const bad=row(program("Gentleman Killer (1954) | Full Movie | Film Noir",{id:"yt:LP2bNri175E",duration:5500,year:"1954"}));
 const alternate=row(program("Feature 0 (1941) | Full Movie | Film Noir",{id:"yt:alt00000001",duration:5410,year:"1941"}));
 const response=await worker.fetch(new Request("https://api.example/api/v3/guide?channel=film-noir-desk&limit=8"),
   {realsignal_catalog:db([bad,features[0],alternate,...features.slice(1)])},{waitUntil(){assert.fail("guide is a read");}});
 const guide=await response.json();
 assert.equal(response.status,200);
 assert.equal(guide.items.length,8);
 const {featureEditions}=await import('../source_feature_catalog.js');
 assert.equal(guide.catalogDepth,10+featureEditions('film-noir-desk').length);
 assert.equal(new Set(guide.items.map(i=>policy.noirFilmKey(i))).size,8);
 assert.ok(guide.items.every(i=>i.id!==bad.id));
 assert.equal(guide.current.id,guide.items[0].id);assert.equal(guide.next.id,guide.items[1].id);
});
test("Upscale guide reads reviewed files even when rejected rows fill the normal page budget",async()=>{
 const reviewed=row(program("Cyrano de Bergerac (1950) — 4K Upscale",{
  id:"cyrano-4-k::Cyrano4K.ia.mp4",sourceIdentifier:"cyrano-4-k",fileName:"Cyrano4K.ia.mp4",
  provider:"Internet Archive",type:"video",url:"https://archive.org/download/cyrano-4-k/Cyrano4K.ia.mp4",
  width:4549,height:2560,duration:6782,verification:"transport",verifiedAt:Date.now()
 }));
 const falseProof={...reviewed,id:"cyrano-4-k::low.mp4",metadata_json:JSON.stringify({sourceIdentifier:"cyrano-4-k",fileName:"low.mp4",width:640,height:480})};
 const rows=[...Array.from({length:160},(_,i)=>({...reviewed,id:"incorrect-"+i,source_identifier:"incorrect-"+i,metadata_json:"{}"})),
  {...falseProof,source_identifier:"cyrano-4-k"},{...reviewed,source_identifier:"cyrano-4-k"}];
 const catalog={prepare(sql){return {bind(...args){return {async all(){
  const [limit,offset]=args.slice(-2);
  const candidates=sql.includes("p.source_identifier IN (SELECT value FROM json_each(?))")
   ? rows.filter(r=>JSON.parse(args[1]).includes(r.source_identifier)):rows;
  return {results:candidates.slice(offset,offset+limit).map(r=>({...r,catalog_depth:candidates.length,unseen_count:candidates.length}))};
 }};}};}};
 const response=await worker.fetch(new Request("https://api.example/api/v3/guide?channel=575&limit=8"),{realsignal_catalog:catalog},
  {waitUntil(){assert.fail("guide must not launch discovery");}});
 assert.equal(response.status,200);
 const guide=await response.json();assert.deepEqual(guide.items.map(x=>x.id),[reviewed.id]);
 assert.equal(guide.verified,true);assert.equal(guide.guideReadRows,2);assert.equal(guide.guideRejectedRows,1);
});
test('Source guide cannot advertise stale podcast or synthetic rows as verified current/next',async()=>{
 const rows=[row(program(observed[0][1],{id:'podcast'})),row(program('Car Restoration Full Documentary',{id:'synthetic',containsSyntheticMedia:true})),...Array.from({length:12},(_,i)=>row(program('Furniture Restoration Full Documentary '+i,{id:'good-'+i,description:'Original furniture restoration program.'})))];
 const response=await worker.fetch(new Request('https://api.example/api/v3/guide?channel=restoration-row&limit=8'),{realsignal_catalog:db(rows)},{waitUntil(){}});
 assert.equal(response.status,200);const guide=await response.json();assert.ok(guide.items.length>=2);
 assert.ok(guide.items.every(x=>/^good-/.test(x.id)));assert.equal(guide.current.id,'good-0');assert.equal(guide.next.id,'good-1');
 assert.equal(guide.catalogDepth,12,'eligible depth must exclude rejected programs');
});
test('Source guide retains uploader identity and language for generic gardening-show titles',async()=>{
 const rows=[row(program('Hydrangea Trial Gardens',{id:'valid-garden',account:'Growing a Greener World'})),row(program('GardenSMART Full Program',{id:'french',account:'GardenSMARTTV',language:'fr'}))];
 const response=await worker.fetch(new Request('https://api.example/api/v3/guide?channel=garden-ledger'),{realsignal_catalog:db(rows)},{waitUntil(){}});
 assert.equal(response.status,200);const guide=await response.json();assert.equal(guide.current.id,'valid-garden');assert.deepEqual(guide.items.map(x=>x.id),['valid-garden']);
});
test('IA guide excludes known bad formats while keeping ordinary episodes',async()=>{
 const rows=[row(program('Fan-made Space Movie',{id:'fan',provider:'Internet Archive',type:'video'})),row(program('Weekly Television Podcasts',{id:'podcasts',provider:'Internet Archive',type:'video'})),row(program('Complete Original Television Episode',{id:'episode',provider:'Internet Archive',type:'video'}))];
 const response=await worker.fetch(new Request('https://api.example/api/v3/guide?channel=10'),{realsignal_catalog:db(rows)},{waitUntil(){}});
 assert.equal(response.status,200);const guide=await response.json();assert.deepEqual(guide.items.map(x=>x.id),['episode']);
});
test('Aviation current/next requalifies trusted mixed-filmography rows',async()=>{
 const entry=(title,id)=>row(program(title,{id,provider:'Internet Archive',type:'video',subject:'aircraft',genreVerified:true,url:'https://archive.org/download/filmography/'+encodeURIComponent(id.split('::')[1])}));
 const bad=entry('Complete Filmography · Peeping Tom','filmography::Peeping Tom.mp4'),good=entry('Complete Filmography · One of Our Aircraft Is Missing','filmography::One of Our Aircraft Is Missing.mp4');
 const response=await worker.fetch(new Request('https://api.test/api/v3/guide?channel=209'),{realsignal_catalog:db([bad,good])},{waitUntil(){}});
 const guide=await response.json();assert.deepEqual(guide.items.map(x=>x.id),[good.id]);
});

test('IA current/next omits confirmed keyword collisions while preserving real performances',async()=>{
 const cases=[
  ['54',['Driven (2001) - 4K AI Upscale'],'1990 Daytona 500 Full Race'],
  ['225',['Will Smith, Chris Rock & Academy Awards - H3TV #29','Howard Stern Show on E! (1997) Chris Rock',"Late Night With Conan O' Brien With Damon Wayans, Gabrielle Reece, Kurt Anderson"],'The Chris Rock Show — Full Episode'],
  ['905',['Pink Floyd — The Final Cut Radio Advert'],'Muddy Waters — Radio Session Concert'],
 ];
 for(const [channel,badTitles,goodTitle] of cases){
  const mediaType=channel==='905'?'audio':'video';
  const entry=(title,id)=>row(program(title,{id,provider:'Internet Archive',type:mediaType,url:'https://archive.org/download/fixture/'+id+(mediaType==='audio'?'.mp3':'.mp4')}));
  const rows=[...badTitles.map((title,i)=>entry(title,'bad-'+i)),entry(goodTitle,'good')];
  const response=await worker.fetch(new Request('https://api.example/api/v3/guide?channel='+channel),{realsignal_catalog:db(rows)},{waitUntil(){throw new Error('guide must not initiate discovery');}});
  assert.equal(response.status,200);const guide=await response.json();
  assert.deepEqual(guide.items.map(x=>x.id),['good'],channel);assert.equal(guide.current.title,goodTitle);assert.equal(guide.next,null);
 }
});

test('the holiday guide excludes stale rows and checks the actual selected Archive file',async()=>{
 const cases=[
  ['700',[['The Life of Muhammad ﷺ (Seerat-un-Nabi) - 53 Part Video Lecture Series','lecture.mp4'],
    ['950 Beverly Hillbillies Christmas','Beverly Hillbillies Christmas.mp4']],['A Frosty Affair (2015)','frosty-affair.mp4']],
  ['702',[['The Situation Room : CNNW : January 22, 2014 2:00pm-3:29pm PST','the-situation-room.mp4'],
    ["Christmas '87 / Thanksgiving '88 (VHS Home Video)",'personal.ia.mp4'],['COP31 in Türkiye (2026)','COP31 in Türkiye.mp4'],["Jumping Places' Travel Turkey 2022",'travel-turkey-2022.mp4']],["Garfield's Thanksgiving",'garfieldsthanksgiving.mp4']],
  ['704',[['Home movie: 001474: 1920s San Francisco neighborhoods and Santa Cruz','001474.ia.mp4'],
    ['1969 Frosty The Snowman (Christmas Movies For Kids Animated Cartoons For Children)','1952 The Ford Television Theatre Heart Of Gold.mp4'],
    ['1972 Traffic Santa Monica 720p','1972 Traffic - Santa Monica 720p.ia.mp4']],
    ['A Charlie Brown Christmas','A Charlie Brown Christmas.mp4']],
  ['705',[["Disney's Halloween Treat - 1983 TV Special Fan Recreations",'fan recreation.mp4']],
    ['The Real Ghostbusters · The Halloween Door','The Halloween Door.mp4']],
  ['706',[["Garfield's Thanksgiving (1992 VHS)","A Garfield Christmas (1991 VHS).ia.mp4"],
    ['Opening/Closing To A Charlie Brown Thanksgiving (2020 PBS Kids Airing)','opening and closing.mp4']],
    ["A Winnie the Pooh Thanksgiving","A Winnie the Pooh Thanksgiving.mp4"]],
  ['707',[['2017 Miracles Christmas Parade & Leesburg GA Christmas Parade · Home Christmas Videos 1','Home Christmas Videos 1.ia.mp4'],['Santa Barbara- July 5, 1988 (partial)','soap.mp4'],['12 Days Of Christmas Eve (2004 Family, Christmas)','12-Days-Of-Christmas-Eve.mp4'],['James Goes Buzz Buzz (with Thomas Christmas Party)','James Goes Buzz Buzz.mp4']],
    ['Lassie · A Christmas Story','Lassie A Christmas Story (1959 Film Noir Christmas Special).mp4']],
  ['708',[['Halloween 1978','01_Halloween___Horror_1978_Donald_Pleasence_Eng_Subs_720p_H264_mp4.mp4'],
    ['Bar Wrestling - 5: This Is Halloween','Bar Wrestling.ia.mp4'],
    ["Halloween TV · MonsterVision · National Lampoon's European Vacation","National Lampoon's European Vacation.mp4"]],
    ['Halloween TV · MonsterVision · Christine','Christine.ia.mp4']],
  ['709',[["Blank VHS Tape: Babe, Thanksgiving Night Shows & Sitcoms (2006) · CSI Crime Scene Investigation - Living Legend",'CSI Crime Scene Investigation - Living Legend.mp4']],
    ["Macy's Thanksgiving Day Parade (1988)","Macy's Thanksgiving Day Parade 1988 (full).mp4"]],
 ];
 for(const [channel,wrong,good] of cases){
  const entry=([title,file],i)=>program(title,{
    id:'recording-'+i+'::'+file,provider:'Internet Archive',type:'video',duration:4800,
    fileName:file, url:'https://archive.org/download/recording-'+i+'/'+encodeURIComponent(file),
  });
  const candidates=wrong.map(entry), valid=entry(good,'good');
  const result=await worker.fetch(new Request('https://api.test/api/v3/guide?channel='+channel),
    {realsignal_catalog:db([...candidates,valid].map(row))},{waitUntil(){assert.fail('guide is read-only');}});
  const guide=await result.json();
  assert.deepEqual(guide.items.map(x=>x.id),[valid.id],channel);
  for(const bad of candidates)assert.equal(catalogFallbackAllowed(bad,{channel}),false,bad.title);
  assert.equal(catalogFallbackAllowed(valid,{channel}),true,valid.title);
 }
});

test('Thanksgiving cartoons guide has one listing for each special across differently named tapes',async()=>{
 const inputs=[
  ['1122_20251111::lv 0 20251225175050.mp4','"A Charlie Brown Thanksgiving" | #AVerySpecialPresentation',1546],
  ['a-charlie-brown-thanksgiving_202611::A Charlie Brown Thanksgiving/A Charlie Brown Thanksgiving.ia.mp4','A Charlie Brown Thanksgiving',1537],
  ['garfieldsthanksgiving::Garfield Thanksgiving.mp4',"Garfield's Thanksgiving",1431],
  ['jims.thanksgiving.marathon::1989 - Garfield Thanksgiving.ia.mp4',"Jim's Thanksgiving Cartoon Marathon · 1989 - Garfield's Thanksgiving",1429],
  ['team-toon-turkey::The Turkey.mp4','Team Toon · The Turkey',1325],
 ];
 const records=inputs.map(([id,title,duration])=>row(program(title,{id,duration,provider:'Internet Archive',type:'video',
  url:'https://archive.org/download/'+id.split('::').map(encodeURIComponent).join('/')})));
 const response=await worker.fetch(new Request('https://api.test/api/v3/guide?channel=706'),{realsignal_catalog:db(records)},{waitUntil(){assert.fail('guide stays read-only');}});
 assert.deepEqual((await response.json()).items.map(i=>i.id),[records[0].id,records[2].id,records[4].id]);
});

test('Halloween film guide lists one copy of the same reviewed film',async()=>{
 const films=['HorrorHotel1960','horror-hotel-movie','carnival-of-souls'].map((id,i)=>row(program(i===2?'Carnival of Souls (1962)':'Horror Hotel (1960)',{
  id,year:i===2?'1962':'1960',provider:'Internet Archive',type:'video',duration:4800,url:'https://archive.org/download/'+id+'/film.mp4',
 })));
 const result=await worker.fetch(new Request('https://api.test/api/v3/guide?channel=701'),{realsignal_catalog:db(films)},{waitUntil(){assert.fail('guide is read-only');}});
 const guide=await result.json();
 assert.deepEqual(guide.items.map(x=>x.id),['HorrorHotel1960','carnival-of-souls']);
 assert.equal(guide.catalogDepth,2);
});

test('guides refill past rejected D1 pages without discovery or consuming freshness',async()=>{
 for(const [channel,badCount] of [['10',8],['public-works',96]]){
  const rows=[...Array.from({length:badCount},(_,i)=>row(program('Weekly Infrastructure Podcasts',{id:'pod-'+i}))),...Array.from({length:12},(_,i)=>row(program('Public Works Infrastructure Full Documentary '+i,{id:'valid-'+i})))];
  const response=await worker.fetch(new Request('https://api.example/api/v3/guide?channel='+channel+'&limit=8'),{realsignal_catalog:db(rows)},{waitUntil(){throw new Error('guide must not schedule work');}});
  const guide=await response.json();assert.equal(guide.items.length,8);assert.equal(guide.verified,true);
  assert.equal(guide.catalogDepth,12);assert.equal(guide.qualifiedCatalogDepth,12);
  assert.ok(guide.items.every(x=>x.id.startsWith('valid-')));
  assert.ok(guide.items.every(x=>!('metadata_json' in x)));
 }
});
test('Source guide preserves requested listing count and deep stored catalog totals',async()=>{
 const rows=Array.from({length:120},(_,i)=>row(program('Furniture Restoration Full Documentary '+i,{id:'valid-'+i})));
 const response=await worker.fetch(new Request('https://api.example/api/v3/guide?channel=restoration-row&limit=8'),{realsignal_catalog:db(rows)},{waitUntil(){}});
 const guide=await response.json();assert.equal(guide.items.length,8);assert.equal(guide.catalogDepth,120);
 assert.equal(guide.storedCatalogDepth,120);assert.equal(guide.qualifiedCatalogDepth,null);assert.equal(guide.catalogDepthVerified,false);
});
test('an all-rejected bounded guide is pending, not verified or exhausted',async()=>{
 const rows=Array.from({length:140},(_,i)=>row(program('Weekly Infrastructure Podcasts',{id:'bad-'+i})));
 const response=await worker.fetch(new Request('https://api.example/api/v3/guide?channel=public-works'),{realsignal_catalog:db(rows)},{waitUntil(){}});
 const guide=await response.json();assert.equal(guide.items.length,0);assert.equal(guide.verified,false);
 assert.equal(guide.catalogExhausted,false);assert.equal(guide.guideReadTruncated,true);assert.equal(guide.qualifiedCatalogDepth,null);
});

test('previously served rejected rows cannot grant repeat permission',async()=>{
 const rows=Array.from({length:140},(_,i)=>({...row(program('Weekly Infrastructure Podcasts',{id:'bad-'+i})),last_served_at:Date.now()}));
 const response=await worker.fetch(new Request('https://api.example/api/v3/guide?channel=public-works'),{realsignal_catalog:db(rows)},{waitUntil(){}});
 const guide=await response.json();assert.equal(guide.verified,false);assert.equal(guide.catalogExhausted,false);assert.equal(guide.repeatAllowed,false);
});

// A live 6.0.32 session reached this six-hour black-screen upload at EOF.
// A moving HTML video clock is not sufficient evidence of television content.
test('explicit black-screen/audio-only formats never enter Source Suite discovery or retained rows',()=>{
 for(const title of ['Black Screen Bob Ross The Joy of Painting Season 3','The Joy of Painting - BLACK-SCREEN Edition','Bob Ross - Blank Screen','The Joy of Painting (audio only)','Bob Ross - Screen Off','Bob Ross - No Video']){
  const x=program(title,{id:'yt:rH0pfX6gXFc',duration:20994.041,description:'Bob Ross paints landscapes.'});
  assert.equal(policy.allow('comfort-television',x),false,title);
  assert.equal(qualifySourceItem(sourceProfile({profileKey:'comfort-television'}),x),null,title);
  assert.equal(catalogFallbackAllowed(x,{sourceCatalog:true,channel:'comfort-television'}),false,title);
 }
});

test('the no-picture format guard is shared by all ordinary Source Suite profiles',async()=>{
 const {SOURCE_PROFILE_REGISTRY}=await import('../source_suite_profile_registry.js');
 for(const key of Object.keys(SOURCE_PROFILE_REGISTRY).filter(key=>! /^(?:ok|vimeo)-/.test(key))){
  assert.equal(policy.allow(key,program('Original Full Program - Black Screen')),false,key);
 }
 // Neither a promotional footer nor a documentary subject is a format label.
 for(const x of [program('Bob Ross - Covered Bridge (Season 3 Episode 6)',{description:'Bob Ross paints a landscape. A black screen audio edition is linked below.'}),program('Why Television Screens Go Black | Full Documentary')])assert.equal(policy.allow('comfort-television',x),true,x.title);
 assert.ok(qualifySourceItem(sourceProfile({profileKey:'comfort-television'}),program('Bob Ross - Covered Bridge (Season 3 Episode 6)',{description:'The Joy of Painting. Bob Ross paints a landscape.'})));
 for(const key of ['ok-tv-channel','vimeo-tv-channel'])assert.equal(policy.allow(key,program('Black Screen Bob Ross The Joy of Painting Season 3')),true,'unrelated provider contracts stay unchanged');
});

for(const file of ['the_dial_desktop.html','the_dial_mobile.html'])test(file+': a retained no-picture program is pruned before playback/Next without clearing the good catalog',()=>{
 const html=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
 const names=['v2SourceProgramAllowed','v2PruneSourcePrograms'];
 const scope={window:{RealSignalSourcePrograms:policy}};
 vm.createContext(scope);
 vm.runInContext(names.map(name=>html.split('\n').find(line=>line.startsWith('function '+name+'('))).join('\n'),scope);
 const good=program('Bob Ross - Covered Bridge (Season 3 Episode 6)',{id:'yt:good'}),bad=program('Black Screen Bob Ross The Joy of Painting Season 3',{id:'yt:rH0pfX6gXFc'});
 const state={items:[good,bad],cursor:1,currentId:bad.id,pendingId:bad.id,currentTitle:bad.title,currentDuration:20994};
 scope.v2PruneSourcePrograms({profileKey:'comfort-television'},state);
 assert.equal(state.items.length,1);assert.equal(state.items[0].id,good.id);assert.equal(state.cursor,0);assert.equal(state.currentId,'');assert.equal(state.pendingId,'');
});

test('source guide excludes retained black-screen rows while keeping actual painting television',async()=>{
 const bad=program('Black Screen Bob Ross The Joy of Painting Season 3',{id:'yt:rH0pfX6gXFc',duration:20994.041}),good=program('Bob Ross - Covered Bridge (Season 3 Episode 6)',{id:'yt:good',description:'The Joy of Painting full episode.'});
 const tasks=[],response=await worker.fetch(new Request('https://api.test/api/v3/guide?channel=comfort-television'),{realsignal_catalog:db([row(bad),row(good)])},{waitUntil:p=>tasks.push(p)});
 const body=await response.json();await Promise.all(tasks);
 assert.equal(response.status,200);
 assert.ok(!JSON.stringify(body).includes(bad.id),'guide must not advertise a retained no-picture program');
 assert.ok(JSON.stringify(body).includes(good.id),'the good program must remain available');
});

test('exact no-picture phrases used as a documentary subject or negated label are not formats',()=>{
 for(const title of ['Why TVs Show a Black Screen | Full Documentary','Bob Ross - Covered Bridge (No Black Screen)','Bob Ross - Covered Bridge (without a blank screen)','Bob Ross - Covered Bridge - Not Audio Only'])assert.equal(policy.allow('comfort-television',program(title)),true,title);
});

test('documentary subjects cannot exempt a separate affirmative no-picture edition label',()=>{
 for(const title of ['How Earth Was Made | Full Documentary (Audio Only)','The History of Rome | Documentary - Black Screen','Why TVs Show a Black Screen | Full Documentary - Black Screen Edition'])assert.equal(policy.allow('documentary-desk',program(title)),false,title);
});

test('Comfort Television rejects cast retrospectives without rejecting real craft programming',async()=>{
 const profile=sourceProfile({profileKey:'comfort-television'});
 const bad=program('Home Improvement Then and Now 2026 | Who’s Still Alive After 35 Years?',{id:'yt:kBiuwdqHyvA'});
 for(const title of [bad.title,'Home Improvement Cast Then & Now','The Joy of Painting Cast: Where Are They Now?']){
  const item={...bad,title};assert.equal(policy.allow(profile.profileKey,item),false,title);
  assert.equal(qualifySourceItem(profile,item),null,title);
  assert.equal(catalogFallbackAllowed(item,{sourceCatalog:true,channel:profile.profileKey}),false,title);
 }
 for(const title of ['The Joy of Painting - Covered Bridge - Full Episode','The Woodwrights Shop - Case of the Corner Cupboard','This Old House - Restoring a Victorian Porch','Gardening Then and Now: Restoring a Historic Garden'])assert.ok(qualifySourceItem(profile,program(title,{description:'A complete craft and gardening television program.'})),title);
 const good=program('The Joy of Painting - Covered Bridge - Full Episode',{id:'yt:good',description:'Bob Ross paints a landscape.'});
 const response=await worker.fetch(new Request('https://api.test/api/v3/guide?channel=comfort-television'),{realsignal_catalog:db([row(bad),row(good)])},{waitUntil(){}}),body=await response.json();
 assert.equal(response.status,200);assert.ok(!JSON.stringify(body).includes(bad.id));assert.ok(JSON.stringify(body).includes(good.id));
 for(const file of ['the_dial_desktop.html','the_dial_mobile.html']){
  const html=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),scope={window:{RealSignalSourcePrograms:policy}};vm.createContext(scope);
  vm.runInContext(['v2SourceProgramAllowed','v2PruneSourcePrograms'].map(name=>html.split('\n').find(line=>line.startsWith('function '+name+'('))).join('\n'),scope);
  const state={items:[good,bad],cursor:1,currentId:bad.id,pendingId:bad.id};scope.v2PruneSourcePrograms(profile,state);
  assert.equal(state.items.length,1,file);assert.equal(state.items[0].id,good.id,file);assert.equal(state.currentId,'',file);
 }
 assert.equal(policy.allow('documentary-desk',bad),true,'Comfort-only subject rules do not restrict general documentaries');
});

test('Comfort Television excludes the ten observed show-cancellation commentaries',()=>{
 const titles=["What Happened to The New Yankee Workshop After Norm Abram Walked Away?", "The Real Reason The New Yankee Workshop Ended — And Why Norm Abram Never Explained It", "Why The New Yankee Workshop Really Ended — What Happened to Norm Abram After TV", "The Real Reason Norm Abram Left The New Yankee Workshop", "The Real Reason The New Yankee Workshop Ended (Norm Abram Finally Revealed)", "The New Yankee Workshop Officially ENDED After This Happened...", "At 77, Norm Abram Tells the Truth about The New Yankee Workshop.", "At 76, The New Yankee Workshop's Norm Abram FINALLY Admits What We All Suspected", "Why The New Yankee Workshop Suddenly Ended — The Real Truth Will Shock Everyone", "The Real Reason ''The New Yankee Workshop'' Came To An End Is Out"];
 for(const title of titles){const item=program(title);assert.equal(policy.allow('comfort-television',item),false,title);assert.equal(qualifySourceItem(sourceProfile({profileKey:'comfort-television'}),item),null,title);assert.equal(catalogFallbackAllowed(item,{sourceCatalog:true,channel:'comfort-television'}),false,title);}
 assert.ok(qualifySourceItem(sourceProfile({profileKey:'comfort-television'}),program('The New Yankee Workshop - Farmhouse Table - Full Episode',{description:'Norm Abram builds a table.'})));
});

test('Archive music filters exclude the reviewed country talk show and Gospel Hour sermon from saved and fresh shelves',()=>{
 const radio={id:'clubdelcountry::2009/2009-09-21Part143-3.mp3',title:'Club del Country — Part 143'};
 const sermon={id:'00000000-0000-6252-who-isthe-messiah-48k::00000000-0000-6252-WhoIstheMessiah-48k.mp3',title:'Who Is the Messiah - HMS Richards'};
 const hymn={id:'mahalia-jackson::Beautiful-Tomorrow.mp3',title:'Mahalia Jackson — Beautiful Tomorrow'};
 const country={id:'louvin-brothers::Satan-is-Real.mp3',title:'The Louvin Brothers — Satan Is Real'};
 for (const [channel,bad,good] of [['908',radio,country],['909',sermon,hymn],['909',{id:'religious-broadcast::Message.mp3',title:'Sunday Message',subject:'religion; Sermons'},hymn]]) {
   for (const [record,expected] of [[bad,false],[good,true]]) {
     const path=record.id.replace('::','/').split('/').map(encodeURIComponent).join('/');
     const item={...record,media:{type:'audio',url:'https://archive.org/download/'+path}};
     assert.equal(policy.archiveMusicProgramAllowed(channel,item),expected);
     assert.equal(qualifyIaFileRecord(item,{channel,mediaTypes:['audio']}).accepted,expected);
     assert.equal(catalogFallbackAllowed(item,{channel,mediaTypes:['audio']}),expected);
   }
 }
 assert.equal(policy.archiveMusicProgramAllowed('205',sermon),true);
});

test('Jazz Masters shows the exact track title for reviewed concert file labels',()=>{
 const track={id:'red-rodney-ira-sullivan-chicago-jazz-1980-wbez::11-The Red Arrow.mp3',title:'Red Rodney Ira Sullivan Chicago Jazz 1980 WBEZ'};
 const expected=track.title+' · The Red Arrow';
 assert.equal(policy.archiveMusicProgramTitle('903',track),expected);
 assert.equal(policy.archiveMusicProgramTitle('903',{...track,title:expected}),expected);
 assert.equal(policy.archiveMusicProgramTitle('902',track),track.title);
 const parker={id:'the-art-of-charlie-parker-vol.-2-jazztone-j-1017::03 - The Art of Charlie PARKER vol. 2 - Jazztone J-1017 Side A - The Gypsy.mp3',title:'The Art of Charlie Parker Vol. 2'};
 assert.equal(policy.archiveMusicProgramTitle('903',parker),parker.title+' · The Gypsy');
 assert.equal(policy.archiveMusicProgramTitle('903',{...track,id:track.id.replace('11-The Red Arrow','11-unknown')}),track.title);
});

test('music admission rejects the confirmed mixed-format country broadcasts and sibling Gospel Hour sermons',()=>{
 const records=[
  ['908','01_20260414_20260414_1755::01 - كم عانيت.flac','كم عانيت','Music,Bahrain,Arabic,Khaleeji,Album,Folk World & Country'],
  ['908','002-have-love-will-travel-part-1-20140214::program.mp3','002 - Have Love Will Travel','radio show; rock; country'],
  ['908','002-wwl-new-orleans-la-road-gang-15-september-1998-b::program.mp3',"WWL New Orleans, LA 'Road Gang'",'country music, aircheck'],
  ['908','003-nms-dick-clark-august-15-1981-disc-1-of-2::program.mp3',"Dick Clark's National Music Survey",'80s,pop,rock,country,soul'],
  ['909','00000000-0000-6253-who-is-this-man-48k::program.mp3','Who Is This Man - HMS Richards','Bible, Gospel, Radio'],
  ['908','087335c5-4510-4be2-afb1-dfd790462ac3::program.mp3','Claudia and David 1948-09-14 The Country Auction','old time radio'],
  ['908','gbia0433586b::program.mp3','Come o’er the stream Charlie','78rpm, Country Dance'],
  ['908','0001-all-quiet-on-the-western-front::program.mp3','All Quiet On The Western Front','Remarque;war;classic;German'],
  ['908','061bf3db-882c-4196-8ea1-6800fa61e3f7::program.mp3','Wife Wanted 1939 Letters from Across the Country',''],
  ['908','004KazakhstanIsACountryOfMind::program.mp3','004: Kazakhstan Is A Country Of Mind','deer;of;aether'],
  ['909','a-different-upload::program.mp3','Complete Quran (114 Surahs) - Shakir Qasmi (with English Audio Translation) · 030 - Ar-Room','Gospel, Spiritual'],
  ['909','william-gurnall-complete-armour::program.mp3','The Christian in Complete Armour by William Gurnall Dated 1655 - read by Peter-John Parisis · 00066 Eph 6 v 14c Ch 14','Christian; Gospel; Spiritual'],
  ['909','spiritual-message::program.mp3','The Last Hour','Gospel; Spiritual; Christian'],
  ['909','ifIOnlyHadABabyGrandPiano...::program.mp3','If I only had a Baby Grand piano','true story; gospel music'],
  ['909','000-adhaan-call-to-prayer::program.mp3',"Complete Qur'an - Ultimate Qari Selection",'Gospel; spiritual'],
  ['909','00000000-0000-6248-the-three-worldsof-holy-scripture-48k::program.mp3','The Three Worlds of Holy Scripture - HMS Richards Radio','Bible, Gospel, Radio'],
 ];
 for(const [channel,id,title,subject] of records) {
   const path=id.replace('::','/').split('/').map(encodeURIComponent).join('/');
   const item={id,title,subject,media:{type:'audio',url:'https://archive.org/download/'+path}};
   assert.equal(policy.archiveMusicProgramAllowed(channel,item),false,title);
   assert.equal(catalogFallbackAllowed(item,{channel,mediaTypes:['audio']}),false,title);
 }
 assert.equal(policy.archiveMusicProgramAllowed('908',{title:"Father of Bluegrass · Live radio performance",subject:"country music; aircheck"}),true);
 assert.equal(policy.archiveMusicProgramAllowed('909',{title:"Haitian Gospel Music and Songs",subject:"French; Gospel; music; Radio"}),true);
});


test('Vintage Pop labels the actual record side or track in the guide',()=>{
 const parent='lp_a-swingin-love-affair_peter-palmer-and-his-orchestra-with-voi_0';
 assert.equal(policy.archiveMusicProgramTitle('913',{id:parent+'::disc1/'+parent+'_disc1side2.flac',title:"A Swingin' Love Affair"}),"A Swingin' Love Affair · Side 2");
 const id="lp_music-to-remember-in-the-mood_rita-robbins-mel-baxter-lewis-everettes::disc1/02.01. I'm In The Mood For Love .mp3";
 assert.equal(policy.archiveMusicProgramTitle('913',{id,title:'Music To Remember - In The Mood'}),"Music To Remember - In The Mood · I'm In The Mood For Love");
});


test('music queues reject the observed off-genre school band, mixed holiday history and underground rock collections',()=>{
 const cases=[
  ['912','00-1974-ths-band-1974-ths-band-spring-concert-complete-album','00 1974 THS Band 1974 THS Band Spring Concert Complete Album','Classical,Marching Band'],
  ['912','00-70-71-24-48-1970-71ths-2','00 70 71 24 48 1970 71ths 2','Classical,Marching Band'],
  ['920','Voices_of_Christmas_Past_1898_to_1922','Voices of Christmas Past - 1898 to 1922','christmas; vintage; phonograph'],
  ['922','04-my-phantom-limb','Michael Gira - Live (1987-2025)','neofolk; country music; noise; avant garde'],
  ['912','00-ths-mp-3-19662-la-forza-del-destino','00 THS MP 3 19662 La Forza Del Destino','marching band,classical'],
  ['912','baroque-electronic','БАРОККО БРЕЙКОР Concerto For The Broken','Classical; Electronic'],
  ['913','dca-marching','Drum Corps Associates - 1999 DCA World Championships','Pop; Drum Corps'],
  ['920','jack-benny-program','The Jack Benny Program 1942-01-11 From March Field','Old Time Radio'],
  ['922','clubdelcountry','Club del Country — Part 144','country music bluegrass honky tonk americana radio'],
  ['922','002-wwl-new-orleans-la-road-gang-15-september-1998-b','WWL New Orleans Road Gang','country music; aircheck'],
  ['922','nms1981',"Dick Clark’s National Music Survey",'country; rock; soul'],
  ['912','002-svoboda-simfoniya-v-proze','Rusununguko. Symphony muprose','symphony'],
  ['912','000213023102','000213023102','classical'],
  ['912','004-chapter-5_202312','Thucydides - The Peloponesian War','Thucydides,Classical Athens,Classical Greece,Classical History'],
  ['912','005-InterviewGaryJustiss','#005 - Interview: Gary Justiss','architecture;design;new urbanism;modern;classical'],
  ['912','0074-jpc-ost','Baroque (Sega Saturn) Soundtrack','ost'],
  ['912','gildersleeve','Great Gildersleeve 1949-02-23 Gildy the Opera Star','old-time radio'],
 ];
 for(const [channel,source,title,subject] of cases) {
  const item={id:source+'::file.mp3',title,subject,media:{type:'audio',url:'https://archive.org/download/'+source+'/file.mp3'}};
  assert.equal(catalogFallbackAllowed(item,{channel,mediaTypes:['audio']}),false,title);
  assert.equal(qualifyIaFileRecord(item,{channel,mediaTypes:['audio']}).accepted,false,title);
 }
 assert.equal(policy.archiveMusicProgramAllowed('922',{title:"They Don't Tell Lies on the Miramichi",subject:'country music; bluegrass'}),true);
 assert.equal(policy.archiveMusicProgramAllowed('912',{title:'Arno Schellenberg — The Magic Flute',subject:'opera'}),true);
 assert.equal(policy.archiveMusicProgramAllowed('920',{title:'Bennie Motens Kansas City Shuffle',subject:'78 rpm'}),true);
 assert.equal(policy.archiveMusicProgramAllowed('913',{title:'A Swingin\' Love Affair',subject:'Jazz Pop Vocal Easy Listening'}),true);
 assert.equal(policy.archiveMusicProgramAllowed('921',{title:'Hiroshima by John Hersey : 1948-08-06'}),true);
});


test('last music channels requalify the actual source and selected format',()=>{
 const recordings=[
  ['922','005THEBEATCASTERTEAMRUSSIA','The Beatcaster @ Harderstate Country Hard Battle',false],
  ['922','004-top-100-country-songs-of-2020-best-country-music-playlist','Top 100 Country Songs · V TEASER',false],
  ['922','charleycrockett2024','Charley Crockett at Telluride',true],
  ['922','01-oasis-dont-go-away','Jingling Baby Times Yea (1997)',false],
  ['922','01-aaron-lee-tasjan-12-bar-blues','BORDERLINE BLUES & SURF',false],
  ['922','01-44m-50s','Camera Picture 44m50s · Sound Collage',false],
  ['926','AFRS-22','AFRS Basic Music Library Duke Ellington',false],
  ['926','quick-as-a-flash-brett-morrison','Quick as a Flash featuring The Shadow',false],
  ['926','the-whistler-1951','The Whistler — Man on the Run',true],
  ['928','001netlabel-jazz-01-recorcholis','Recorcholis — Flujo',false],
  ['928','charlie-parker-set','The Art of Charlie Parker Vol. 2',true],
  ['929','BigBandMixRecordings1935-1945','Big Band 78rpm · Skylark',false],
  ['929','experience_957','Ada Jones · Experience (1906)',true],
 ];
 for(const [channel,id,title,allowed] of recordings) {
  const item={id,title,media:{type:'audio',url:'https://archive.org/download/'+id+'/file.mp3'}};
  assert.equal(catalogFallbackAllowed(item,{channel,mediaTypes:['audio']}),allowed,title);
  assert.equal(qualifyIaFileRecord(item,{channel,mediaTypes:['audio']}).accepted,allowed,title);
 }
 const transfer={id:'Experience_957::2 Experience.mp3',title:'Ada Jones — Experience - another transfer'};
 const restored={id:'Experience_957::Victor 4905 - Experience - 3.0 CT 800N-16 EQ.mp3',title:'Ada Jones — Experience · remastered'};
 assert.ok(policy.archiveMusicProgramKey('929',transfer));
 assert.equal(policy.archiveMusicProgramKey('929',transfer),policy.archiveMusicProgramKey('929',restored));
 assert.equal(policy.archiveMusicProgramTitle('929',restored),'Ada Jones · Experience (1906)');
});

test('Animation Desk admits finished films and festival programs without admission from search keywords',()=>{
 const profile=sourceProfile({profileKey:'animation-desk'});
 for(const title of ['Fantastic Animation Festival 1977 - Full Video','Nicktoons Animation Festival 2007 Best Of Special','Computer Animation Festival (1996)','Sita Sings the Blues (2008) | Animated Indie Masterpiece']){
  assert.ok(qualifySourceItem(profile,program(title)),title);
 }
 for(const title of ['Tex Avery: The King of Cartoons | Animation History Documentary','Animated Feature Making Of','Making a Complete Animated Feature','Animated Movie | Fan Made']){
  assert.equal(qualifySourceItem(profile,program(title)),null,title);
 }
 assert.equal(qualifySourceItem(profile,program('Full Animated Feature',{duration:60})),null);
 assert.equal(qualifySourceItem(profile,program('Full Animated Feature',{aspectRatio:9/16})),null);
});
test('film release credits and program identities are independent of upload date and edition',()=>{
 const a=program('Hard Time: The Premonition | FULL MOVIE | 1999',{year:'2022'});
 const b=program('Hard Time: The Premonition (1999) | 1080p',{year:'2024'});
 assert.equal(policy.sourceProgram('movie-house',a).year,1999);
 assert.equal(policy.sourceProgram('movie-house',a).sourceProgramKey,policy.sourceProgram('movie-house',b).sourceProgramKey);
 assert.equal(policy.sourceProgram('movie-house',program('The Daniel Connection (Full Movie) Thriller, Mystery, 2015',{year:'2021'})).year,2015);
 assert.equal(policy.sourceProgram('movie-house',program('Feature Without a Release Credit | Full Film',{year:'2024'})).year,'');
 assert.equal(policy.sourceProgram('movie-house',program('War of the Worlds | 4K 1080p')).sourceProgramKey,undefined);
 assert.notEqual(policy.sourceProgram('movie-house',program('War of the Worlds (1953)')).sourceProgramKey,policy.sourceProgram('movie-house',program('War of the Worlds (2005)')).sourceProgramKey);
 assert.ok(!sourceProfile({profileKey:'movie-house'}).fallbackProfiles.includes('indie-feature-house'));
});
test('known duplicate productions share rotation history without collapsing other specials',()=>{
 const a=program('A Raisin in the Sun',{id:'yt:jzfgwxENvLk'});
 const b=program('A Raisin in the Sun',{id:'yt:WZzAxAzcGzM'});
 const other=program('St. Paul Hanoi | A Raisin In The Sun - Full Play',{id:'yt:01234567890'});
 const rows=[a,b,other].map(row=>policy.sourceProgram('black-stage',row));
 assert.ok(rows[0].sourceProgramKey);
 assert.equal(rows[0].sourceProgramKey,rows[1].sourceProgramKey);
 assert.notEqual(rows[0].sourceProgramKey,rows[2].sourceProgramKey);
 const restored=policy.sourceProgram('christmas-cartoon-club',program('Rudolph & Frosty’s Christmas in July (1979) 4K Restoration'));
 const original=policy.sourceProgram('christmas-cartoon-club',program("Rudolph and Frosty's Christmas in July 1979 Full Movie"));
 assert.ok(restored.sourceProgramKey);
 assert.equal(restored.sourceProgramKey,original.sourceProgramKey);
 assert.notEqual(original.sourceProgramKey,policy.sourceProgram('christmas-cartoon-club',program('Rudolph the Red-Nosed Reindeer (1964)')).sourceProgramKey);
 assert.equal(policy.sourceProgramNext(rows,a.id,[a.id],[],1,false),2);
 assert.equal(policy.sourceProgramNext(rows,a.id,[rows[0].sourceProgramKey,other.id],[],1,false),-1);
 assert.equal(policy.sourceProgramNext(rows,a.id,[rows[0].sourceProgramKey,other.id],[other.id],1,true),2);
});


test('Black Stage guide and catalog share production identity and retain distinct stagings', async () => {
  const copies = [
    program("A Raisin in the Sun (1989) | Full Play", {id:"yt:jzfgwxENvLk", duration:10359}),
    program("A Raisin in the Sun (1989) | Full Play Remastered", {id:"yt:WZzAxAzcGzM", duration:10359}),
  ];
  const live = program("St. Paul Hanoi | A Raisin in the Sun - Full Play", {id:"yt:01234567890", duration:8100});
  const env = {realsignal_catalog:db([...copies,live].map(row))};
  const ctx = {waitUntil(pending){Promise.resolve(pending).catch(()=>{});}};
  const guide = await (await worker.fetch(new Request("https://api.example/api/v3/guide?channel=black-stage"),env,ctx)).json();
  assert.deepEqual(guide.items.map(item=>item.id),[copies[0].id,live.id]);
  const catalog = await (await worker.fetch(new Request("https://api.example/api/v3/source/catalog",{
    method:"POST", body:JSON.stringify({profileKey:"black-stage",recentIds:[copies[0].id],minimumReady:1,staleReady:1})
  }),env,ctx)).json();
  assert.deepEqual(catalog.items.map(item=>item.id),[live.id]);
  assert.deepEqual(catalog.supply,{eligible:3,unique:2,viewerUnseen:1,newestProgramAt:null});
  assert.equal(catalog.catalogDepth,2);
  assert.equal(catalog.unseenCatalogItems,1);
});


test('expanded Animation Desk filters the live fan videos and festival launch', () => {
  const profile = sourceProfile({profileKey:'animation-desk'});
  for (const [id,title] of [
    ['yt:mGBkOH3mziY','Dragon Ball Super: DARK ANGEL | [Independent Animated Feature]'],
    ['yt:v_36FkiFk7c','Transformers: Shattered Glass - FULL MOVIE | Stop Motion Animated Film'],
    ['yt:yph_MhmaG3M','Transformers: Broken Mirror - FULL MOVIE | Transformers Stop Motion Animated Film'],
    ['yt:yI3C553WcDs','Manchester Animation Festival 2021 Programme Launch'],
  ]) {
    const item = program(title,{id});
    assert.equal(qualifySourceItem(profile,item),null);
    assert.equal(catalogFallbackAllowed(item,{sourceCatalog:true,channel:'animation-desk'}),false);
  }
});

test('source movie identity preserves multipart distinctions and verified release credits', () => {
  const reissued = policy.sourceProgram('indie-feature-house',program('One of the Good Ones (2026) | Full Movie',{id:'yt:1LwP9kuZeQ8',releaseYear:2026}));
  assert.equal(reissued.releaseYear,2020);
  assert.match(reissued.title,/\(2020\)/);
  const film = part => policy.sourceProgram('modern-free-cinema',program('Meteor | Part '+part+' of 2 | FULL MOVIE | 2009'));
  assert.notEqual(film(1).sourceProgramKey,film(2).sourceProgramKey);
});

for (const [key, minimum] of [['animation-desk',130],['christmas-cartoon-club',50]]) {
 test(key+': complete cartoons expand the existing catalog and rotate without repeats',async()=>{
  const profile=sourceProfile({profileKey:key});
  const records=policy.cartoonCatalog(key);
  const items=records.map(i=>qualifySourceItem(profile,i));
  assert.ok(items.length>=minimum);
  assert.deepEqual(records.filter((_,i)=>!items[i]).map(r=>r.title),[]);
  assert.equal(new Set(items.map(i=>i.sourceProgramKey)).size,items.length);
  assert.ok(new Set(items.map(i=>i.channelId)).size>=10);
  const state={items,cursor:0}, seen=[];
  let current;
  while(seen.length<items.length) {
   const idx=policy.cartoonNext(state,current?.id,seen);
   assert.ok(idx>=0,seen.length+' titles');
   const next=items[idx];
   assert.ok(!seen.includes(next.id),next.title);
   if(next.seriesTitle && next.seriesTitle===current?.seriesTitle)
    assert.equal(items.some(i=>!seen.includes(i.id)&&i.seriesTitle!==next.seriesTitle),false);
   state.cursor=idx;
   current=next;
   seen.unshift(next.id);
  }
  assert.equal(policy.cartoonNext(state,current.id,seen),-1);
  state.catalogExhausted=true;
  assert.ok(policy.cartoonNext(state,current.id,seen)>=0);
  const item=records[0];
  for(const bad of [{duration:140},{aspectRatio:0.6},{language:'es'},{containsSyntheticMedia:true}]){
   assert.equal(qualifySourceItem(profile,{...item,...bad}),null);
  }
  const env={realsignal_catalog:db([row(item)])};
  const load=async(recentIds=[])=>{
   const res=await worker.fetch(new Request('https://api.example/api/v3/source/catalog',{method:'POST',headers:{'content-type':'application/json','x-realsignal-client':'realsignal-web'},body:JSON.stringify({profileKey:key,count:5,recentIds,rotation:1})}),env,{waitUntil(){}});
   assert.equal(res.status,200);
   return res.json();
  };
  const catalog=await load();
  assert.equal(catalog.items.length,5);
  assert.equal(catalog.playableCatalogDepth,items.length);
  assert.equal(catalog.candidateItems.length,items.length);
  const returned=await load(catalog.items.map(i=>i.id));
  assert.equal(returned.unseenCatalogItems,items.length-5);
  assert.ok(!returned.items.some(i=>catalog.items.find(r=>r.id===i.id)));
  const guide=await (await worker.fetch(new Request('https://api.example/api/v3/guide?channel='+key+'&limit=5'),env,{waitUntil(){}})).json();
  assert.equal(guide.catalogDepth,items.length);
  assert.ok(guide.next?.title);
 });
}

test('cartoon discovery can add new episodes without accepting unrelated publisher uploads',()=>{
 const series=sourceProfile({profileKey:'animation-desk'});
 const holidays=sourceProfile({profileKey:'christmas-cartoon-club'});
 const item={...policy.cartoonCatalog('animation-desk')[0],id:'yt:NewEpisode1',url:'https://www.youtube-nocookie.com/embed/NewEpisode1',embedUrl:'https://www.youtube-nocookie.com/embed/NewEpisode1',duration:1450};
 const episode={...item,channelId:'UCTJVG4j7embib_4K4vm-iIw',title:'Episode 57 - 6Teen |FULL EPISODE| RETRO RERUN'};
 const special={...item,channelId:'UCrNnk0wFBnCS1awGjq_ijGQ',title:'Arthur FULL EPISODE | A Christmas Visit | PBS KIDS'};
 for (const [station,row] of [[series,episode],[holidays,special]]) {
  assert.ok(station.youtubeChannelHandles.includes(row.channelId));
  assert.ok(qualifySourceItem(station,row));
  assert.equal(qualifySourceItem(station,{...row,title:row.title+' | Behind the Scenes'}),null);
  assert.equal(qualifySourceItem(station,{...row,title:'Our channel lineup! | FULL EPISODE'}),null);
  assert.equal(qualifySourceItem(station,{...row,channelId:'not-the-publisher'}),null);
  assert.equal(qualifySourceItem(station,{...row,duration:300}),null);
  assert.equal(qualifySourceItem(station,{...row,defaultAudioLanguage:'fr'}),null);
 }
 assert.equal(qualifySourceItem(series,special),null);
 assert.equal(qualifySourceItem(holidays,episode),null);
 assert.equal(qualifySourceItem(series,{...episode,title:'Episode 1 - 6Teen |FULL EPISODE| RETRO RERUN'}).sourceProgramKey,
   policy.sourceProgram(series.profileKey,policy.cartoonCatalog(series.profileKey).find(i=>i.title==='6teen: Episode 1')).sourceProgramKey);
});

test('Christmas return visits space out separate Rudolph productions, even across publishers',()=>{
 const key='christmas-cartoon-club';
 const specials=['yt:gYJLCX087mw','yt:6BgmlAoAd7M'].map(id=>policy.sourceProgram(key,program("Rudolph",{provider:'YouTube',id,duration:5840})));
 const other=policy.cartoonCatalog(key).find(i=>i.title.startsWith('Peg + Cat'));
 assert.equal(policy.cartoonNext({items:[...specials,other],cursor:0},null,['yt:previous',specials[0].id]),2);
 assert.equal(policy.cartoonNext({items:[...specials,other],cursor:0},null,[other.id,specials[0].id]),1);
});
