const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { pathToFileURL } = require('node:url');
const root = path.join(__dirname, '..');
function relay(metadata = {}, mediaStatus = 206, redirectedUrl = '', fetchOverride) {
  const sandbox = { console, URL, URLSearchParams, Request, Response, Headers, AbortController, AbortSignal,
    TextEncoder, TextDecoder, Date, setTimeout, clearTimeout, crypto: require('node:crypto').webcrypto,
    caches: { default: { match: async () => undefined, put: async () => {} } },
    fetch: async url => {
      if (fetchOverride) return fetchOverride(url);
      if (/archive\.org\/metadata\//.test(String(url))) return Response.json(metadata);
      assert.match(String(url), /archive\.org\/download\//);
      const response = new Response('x', { status: mediaStatus, headers: { 'content-type': 'video/mp4' } });
      if (redirectedUrl) Object.defineProperty(response, 'url', { value: redirectedUrl });
      return response;
    } };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(root, 'afterglow_ais_relay_worker.js'), 'utf8').replace('export default', 'const worker =') +
    '\nglobalThis.contract={archiveEpisodeGroups,expandArchiveContainer,iaRuntimeAllowed, iaStationQualityGate, queuePlayable, iaPlayableIdentity, hydrateIaQueue, qualifyIaQueueResponse, verifyIaTransport,worker,holidaySeeds:IA_LONG_TAIL_EXPANSIONS["705"],recoverySeeds:orderedIaEmergencySeeds,collectionSeeds:iaRepairCollectionSeeds};', sandbox);
  return sandbox.contract;
}
const verified = { identifier: 'series::episode.mp4', sourceIdentifier: 'series', title: 'Family sitcom episode',
  language: 'eng', media: { type: 'video', url: 'https://archive.org/download/series/episode.mp4',
    runtime: 1320, width: 640, height: 480, verifiedAt: Date.now(), verification: 'transport' } };

test('the first three channels have distinct reviewed broadcasts behind the opening shelf', () => {
  const { recoverySeeds, iaStationQualityGate } = relay();
  const broadcasts = recoverySeeds('2', 0).filter(item => item.rights && /^https?:\/\/creativecommons\.org\//.test(item.rights));
  assert.ok(new Set(broadcasts.map(item => item.seriesTitle).filter(Boolean)).size >= 6);
  assert.ok(broadcasts.every(item => iaStationQualityGate('2', item) && item.year >= 1950 && item.year <= 1969));
  const films = recoverySeeds('3', 0).filter(item => item.rights && item.media.runtime >= 3600);
  assert.ok(films.length >= 10);
  assert.ok(films.some(item => item.year < 1940));
  assert.ok(films.some(item => item.year >= 1955));
  const sitcoms = recoverySeeds('10', 0).filter(item => item.rights);
  assert.ok(new Set(sitcoms.map(item => item.seriesTitle).filter(Boolean)).size >= 4);
});

test('Auto Racing cold recovery contains actual race broadcasts before it can report a ready shelf', () => {
  const r=relay(),items=r.recoverySeeds('54',7);
  assert.ok(items.length>=5);
  assert.ok(items.every(item=>r.iaStationQualityGate('54',item)), 'the direct emergency path must not bypass race-format admission');
  assert.ok(items.some(item=>/formula one|formula 1/i.test(item.title)));
  assert.ok(items.some(item=>/indycar|indianapolis/i.test(item.title)));
  const stockCar=items.filter(x=>x.sourceIdentifier==='01-1990-daytona-500-full-broadcast'&&Number(x.media?.runtime)>=3600);
  assert.ok(stockCar.length>=12);
  assert.ok(stockCar.every(x=>x.recoveryVerified&&r.iaStationQualityGate('54',x)),'Auto Racing retains its verified complete NASCAR broadcasts independently of Stock Car Nation catalog growth');
});

test('Auto Racing reuses the verified Archive race bank across eras without filling the shelf with stock cars',()=>{
  const {recoverySeeds,iaStationQualityGate}=relay();
  const races=recoverySeeds('54',0).filter(x=>x.media?.url&&iaStationQualityGate('54',x));
  assert.ok(races.length>=45);
  const { describe } = require('../assets/sports-programs.js');
  const openingSeries = new Set(races.slice(0,5).map(r => describe(r,54).competition.replace(/^formula-1$/,'formula')));
  assert.ok(openingSeries.size>=4, 'the verified opening shelf should include several racing series');
  assert.ok(races.some(x=>x.year<1985));
  assert.ok(races.some(x=>x.year>=2020));
  assert.ok(races.some(x=>/CART.*Detroit Grand Prix/i.test(x.title)));
});

test('Friday Night Fights opens with more than one era from the reviewed bank',()=>{
  const {recoverySeeds,iaStationQualityGate}=relay();
  const slate=recoverySeeds('56',0).filter(x=>x.media?.url&&iaStationQualityGate('56',x)).slice(0,6);
  assert.ok(slate.some(x=>x.year<1950));
  assert.ok(slate.some(x=>x.year>=2000));
  assert.ok(new Set(slate.map(x=>Math.floor(x.year/10))).size>=4);
});

test('Auto Racing keeps verification through client warming and saved shelves', () => {
  const item=relay().recoverySeeds('76',0).find(x=>/Motorcraft Quality/.test(x.title));
  assert.ok(item);
  for(const file of ['the_dial_desktop.html','the_dial_mobile.html']){
    const source=fs.readFileSync(path.join(root,file),'utf8');
    const c={console,URL,Date,iaProgramQueues:{'54':[item]},iaProgramMedia:{},iaReadyShelves:null,
      IA_READY_SHELF_MAX:6,banned:[],curItem:null,store:{get:()=>({}),set:()=>{}},
      iaQueueKey:()=> '54',iaReadyShelfKey:()=> '54',iaQueueRotationFor:()=>0,
      iaExpectedMedia:()=> 'video',iaProgramFailed:()=>false,iaSkipBlocked:()=>false,
      isTemporarilySkipped:()=>false,blockedId:()=>false,iaThemeMatches:()=>true,
      iaArchiveDirectURL:()=>true,iaInterstitialMedia:()=>false,iaDisplayTitle:x=>x.title,
      iaRuntimeSeconds:Number,fastTuneGet:()=>({}),warmIAQueueHead:()=>{}};
    vm.createContext(c);
    vm.runInContext(source.slice(source.indexOf('function iaKnownVideoPolicyViolation('),source.indexOf('function iaProgramDenyTerms(')),c);
    vm.runInContext(source.slice(source.indexOf('function warmIAQueue('),source.indexOf('function iaQueueHasReadyProgram(')),c);
    vm.runInContext(source.slice(source.indexOf('function iaReadyShelfAllowed('),source.indexOf('async function fetchSkyMetar(')),c);
    const ch={num:54,nm:'Auto Racing'},sl={channel:54,program:{}};
    c.warmIAQueue(ch,sl,false,1);
    assert.equal(c.iaCachedProgramAllowed(ch,c.iaProgramMedia[item.identifier],sl),true,file+' must retain editorial proof on the playable record');
    c.iaReadyShelfSave(ch);
    assert.equal(c.iaProgramAllowed(c.iaReadyShelves['54'].items[0],sl),true,file+' must retain editorial proof after saving');
    assert.equal(c.iaReviewedFileAllowed({...item,recoveryVerified:false},54),false,'subject tags alone cannot assert verification');
  }
});

test('reviewed editorial admission rejects the reproduced contamination in every IA surface',async()=>{
  const {iaReviewedFileAllowed,qualifyIaFileRecord}=await import('../ia_file_contract.js');
  const {catalogFallbackAllowed}=await import('../realsignal_api_v2_worker.js');
  const checks=[
    ['2',{identifier:"000_20240906_202409::KMJS Igan's health story/000.mp4",title:"KMJS: Arnold Clavio's health story | TV REPLAY",subject:'television'},false],
    ['2',{identifier:'000_20240321::24 Oras 20th anniversary episode [15-MARCH-2024]/000.mp4',title:'24 Oras 20th anniversary',subject:'classic television',genreVerified:true},false],
    ['2',{identifier:'000_20240314::BBM Inauguration/[TS]2022-06-30.01.31.19-GMA-83/000.mp4',title:'BBM Inauguration',subject:'television',year:1960},false],
    ['2',{identifier:'collection::New Show 2010.mp4',title:'Classic Television Archive · New Show 2010',subject:'classic television',year:1962},false],
    ['2',{identifier:'old-movie',title:'Old Crime Feature',year:1962,subject:'classic television; feature film'},false],
    ['2',{identifier:'beattheclock1956::beattheclock1956flash.mp4',title:'Beat the Clock — circa August 1956'},true],
    ['2',{identifier:'IMarriedJoan::Talent Scout.mp4',title:'I Married Joan · Talent Scout',year:1953,subject:'classic television sitcom'},true],
    ['2',{identifier:'FourStarPlayhouse-48Episodes::Backstage.mp4',title:'Four Star Playhouse · Backstage',year:1954},true],
    ['2',{identifier:'brian-hendersons-bandstand-22-october-1966',title:'Brian Henderson’s Bandstand (1966)',subject:'television variety show'},false],
    ['12',{identifier:'1965-1967-washington-quarters-worth-huge-money-strike-it-rich-with-these-coins',title:'1965 1967 Washington Quarters Worth HUGE Money! Strike It Rich With These Coins!',year:1965},false],
    ['12',{identifier:'strikeItRich-26August1955',title:'Strike It Rich — August 26, 1955',year:1955},true],
    ['13',{identifier:'sport-tape',title:'New York Giants at Washington Redskins: Full Broadcast with Commercials (1985)',subject:'television commercial'},false],
    ['2',{identifier:'new-newsreel',title:'Public Affairs: 2024 Elections',subject:'classic television public affairs',year:2024},false],
    ['2',{identifier:'tv-without-dates::Episode1.mp4',title:'An Episode',subject:'classic television'},false],
    ['54',{identifier:'indy-1995',title:'1995 Indianapolis 500 Full Race'},true],
    ['54',{identifier:'suzuka-2005',title:'Formula 1 2005 Japanese Grand Prix Full Race'},true],
    ['54',{identifier:'nhra-2005',title:'NHRA US Nationals 2005 Full Event'},true],
    ['54',{identifier:'race-review',title:'NASCAR 1990 Season Highlights Compilation'},false],
    ['54',{identifier:'auto-film',title:'Automobile Design Documentary',subject:'auto racing'},false],
    ['54',{identifier:'racing-game',title:'Formula One Full Race Gameplay'},false],
    ['54',{identifier:'rally-politics',title:'2016 Donald Trump Rally Full Event'},false],
    ['54',{identifier:'f1-game',title:'Formula 1 Season Mod Full Race F1 Challenge 99 02'},false],
    ['54',{identifier:'race-night',title:'Race Night 2019 Brent Marks 410 World of Outlaws Driver'},false],
    ['54',{identifier:'imsa-2011',title:'2011 Baltimore Grand Prix ALMS',runtime:5422},true],
    ['54',{identifier:'gp-short',title:'1979 Italian Grand Prix (Monza)',runtime:1469},false],
    ['54',{identifier:'gp-condensed',title:'1979 Monaco Grand Prix (Monte Carlo)',runtime:2463},false],
    ['54',{identifier:'gp-full',title:'1995 Canadian Grand Prix',runtime:6000},true],
    ['54',{identifier:'gp-post',title:'2023 Post GP Bugatti Le Mans',runtime:6000},false],
    ['54',{identifier:'indy-post',title:'1986 Indianapolis 500 Post Race Raw Satellite Feed',runtime:6000},false],
    ['54',{identifier:'indy-rain',title:'1986 Indianapolis 500 Original Sunday Rainout Coverage',runtime:6000},false],
    ['54',{identifier:'gp-onboard',title:'2023 On Board Le Mans Francia',runtime:600},false],
    ['54',{identifier:'gp-incomplete',title:'1987 Grand Prix Of Brazil (most)',runtime:6000},false],
    ['54',{identifier:'talladega-nights-2006',title:'Talladega. Nights. The. Ballad.of. Ricky. Bobby. 2006.1080p. MAX. WEB DL'},false],
    ['54',{identifier:'grand-prix-2010',title:'Grand Prix (2010)',subject:'auto racing'},false],
    ['54',{identifier:'race-movie',title:'NASCAR Full Race Fan Movie 2020'},false],
    ['51',{identifier:'nfl-life::Kurt Warner.mp4',title:'A Football Life: Kurt Warner'},true],
    ['51',{identifier:'inside-the-nfl::2008 Week 3.mp4',title:'Inside the NFL: 2008 Week 3'},true],
    ['51',{identifier:'nfl-game::NFL Full Game.mp4',title:'NFL Full Game: Saints vs Colts'},true],
    ['51',{identifier:'nfl-podcast',title:'NFL Full Game Reaction Podcast'},false],
    ['51',{identifier:'madden-game',title:'Madden NFL Super Bowl Full Game Simulation'},false],
    ['51',{identifier:'john-madden',title:'NFL Films: John Madden'},true],
    ['51',{identifier:'john-madden-2017',title:'NFL Films: John Madden (2017)'},true],
    ['51',{identifier:'madden-nfl-24-full-game',title:'Madden NFL 24 Full Game'},false],
    ['51',{identifier:'aapb-cpb-aacip-512-gb1xd0rs58',title:'China: The 700 Million',subject:'NFL Films football',genreVerified:true},false],
    ['51',{identifier:'nfl-films-collection::China Documentary.mp4',title:'NFL Films Collection · China Documentary',subject:'football'},false],
    ['51',{identifier:'nfl-films-collection::2.mp4',title:'NFL Films Collection · China Documentary',subject:'football'},false],
    ['51',{identifier:'nfl-films-collection::2.mp4',title:'NFL Films Collection · Episode 2'},true],
    ['51',{identifier:'nfl-films-collection::China Documentary.mp4',title:'NFL Films Collection Â· China Documentary',subject:'football'},false],
    ['51',{identifier:'nfl-films-collection::Episode 2.mp4',title:'NFL Films Collection · Episode 2'},true],
    ['51',{identifier:'1990-giants-yearbook-true-blue',title:'New York Giants Yearbook: True Blue (1990)'},true],
    ['51',{identifier:'1986-wk-11-giants-at-minnesota-gotw',title:'1986 WK 11 Giants At Minnesota GOTW'},true],
    ['51',{identifier:'tape-14-part-b',title:'Tape 14',subject:'NFL Films'},false],
    ['226',{identifier:'aapb-cpb-aacip-512-gb1xd0rs58',title:'China: The 700 Million'},true],
    ['51',{identifier:'MSNBCW_20120919_093000_Way_Too_Early_With_Willie_Geist',title:'Way Too Early With Willie Geist',subject:'NFL Films football'},false],
    ['51',{identifier:'CNNW_20120919_140000_CNN_Newsroom',title:'Football in America',subject:'NFL Films'},false],
    ['51',{identifier:'KPIX_20120919_010000_NFL_Football',title:'NFL Football'},true],
    ['51',{identifier:'NFLNET_20120919_010000_Americas_Game',title:"America's Game"},true],
    ['51',{identifier:'WHUT_20100810_220000_World_Business',title:'World Business',subject:'NFL Films football hard knocks'},false],
    ['51',{identifier:'KPIX_20120919_003000_CBS_Evening_News_With_Scott_Pelley',title:'CBS Evening News With Scott Pelley',subject:'NFL Films'},false],
    ['51',{identifier:'KPIX_20120203_150000_CBS_This_Morning',title:'CBS This Morning',subject:'football'},false],
    ['51',{identifier:'KNTV_20120919_003000_NBC_Nightly_News',title:'NBC Nightly News',subject:'NFL Films'},false],
    ['51',{identifier:'KNTV_20120919_110000_Early_Today',title:'Early Today',subject:'NFL'},false],
    ['51',{identifier:'KRON_20120919_060000_KRON_4_News_at_11',title:'KRON 4 News at 11',subject:'football NFL Films'},false],
    ['51',{identifier:'wwf-mick-foley-hard-knocks-cheap-pops',title:'WWF Mick Foley Hard Knocks & Cheap Pops',subject:'hard knocks'},false],
    ['51',{identifier:'sports-illustrated-presents-football-follies',title:'Sports Illustrated Presents Football Follies'},true],
    ['51',{identifier:'hard-knocks-seahawks-episode-1',title:'Hard Knocks Seattle Seahawks Episode 1'},true],
    ['51',{identifier:'nfl-on-cbs',title:'NFL on CBS Full Game'},true],
    ['51',{identifier:'nfl-network-news',title:'NFL Network News and Highlights'},true],
    ['210',{identifier:'WHUT_20100810_220000_World_Business',title:'World Business'},true],
    ['209',{identifier:'powell-filmography::Peeping Tom 1960.mp4',title:'Powell and Pressburger: The Complete Filmography · Peeping Tom 1960',subject:'One of Our Aircraft Is Missing; aviation',genreVerified:true},false],
    ['209',{identifier:'powell-filmography::49th Parallel.mp4',title:'Powell and Pressburger: The Complete Filmography · 49th Parallel',subject:'One of Our Aircraft Is Missing',genreVerified:true},false],
    ['209',{identifier:'powell-filmography::One of Our Aircraft Is Missing.mp4',title:'Powell and Pressburger: The Complete Filmography · One of Our Aircraft Is Missing',subject:'filmography'},true],
    ['209',{identifier:'aviation-documentaries::Episode 2.mp4',title:'Aviation Documentary Collection · Episode 2',subject:'aviation'},true],
    ['209',{identifier:'aviation-documentaries::Peeping Tom.mp4',title:'Aviation Documentary Collection · Peeping Tom',subject:'aviation'},false],
    ['209',{identifier:'army-air-forces-newsreels::Reel 1.mp4',title:'US Army Air Forces Newsreels · Reel 1'},true],
    ['209',{identifier:'generic::clip.mp4',title:'Airport Commission Meeting - October 2026',subject:'aircraft aviation'},false],
    ['209',{identifier:'MIT6_832S09',title:'MIT 6.832 Underactuated Robotics, Spring 2009',subject:'aircraft; swimming; flapping flight'},false],
    ['209',{identifier:'Led_Zeppelin_Rare_2_1969-1988',title:'Led Zeppelin Rare 2 1969 1988',genreVerified:true},false],
    ['209',{identifier:'ntvva-Navigator_Public_Art_at_Norfolk_International_Airport',title:'Navigator Public Art at Norfolk International Airport'},false],
    ['209',{identifier:'cstmaah_000052::cstmaah_000052_access.mp4',title:'Winning His Wings'},true],
    ['209',{identifier:'200594_Hawaii_at_Your_Wingtip::200594_Hawaii_at_Your_Wingtip_master.intros.mp4',title:'Hawaii at Your Wingtip'},true],
    ['209',{identifier:'the-big-plane-trip-b-1-t-00::THE_BIG_PLANE_TRIP-B1_t00.ia.mp4',title:'The Big Plane Trip'},true],
    ['209',{identifier:'200594_Hawaii_at_Your_Wingtip::Unrelated Movie.mp4',title:'Unrelated Movie'},false],
    ['202',{identifier:'powell-filmography::Peeping Tom.mp4',title:'Peeping Tom 1960'},true],
    ['234',{identifier:'natural-disaster-survival',title:'The Incredibly Weird History of Natural Disaster Survival',subject:'Roblox History Video Essay'},false],
    ['234',{id:'generic-stream',title:'Natural Disaster Stream',meta:{subject:'TwitchVod;video;'}},false],
    ['234',{identifier:'real-rescue',title:'Flood Rescue Documentary',subject:'natural disaster',description:'Related links include a Minecraft game.'},true],
    ['234',{identifier:'nsd-roblox',title:'The Incredibly Weird History of Natural Disaster Survival',subject:'Roblox History Video Essay'},false],
    ['234',{identifier:'twitch-vod-v2263888410',title:'becoming monkey | STREAM NATURAL DISASTER | !gg',subject:'TwitchVod;video;'},false],
    ['234',{identifier:'game-footage',title:'Natural Disaster Minecraft Gameplay',subject:'disaster'},false],
    ['234',{identifier:'literacy',title:'Literacy Gap Problem Needs to Be Approached Like a Natural Disaster',subject:'natural disaster'},false],
    ['158',{identifier:'IndonesianPuppetShow',title:'Indonesian Shadow Puppet Show, 1994',subject:'puppet show',language:'eng'},false],
    ['158',{identifier:'09252011-puppet-show-gods-word-ccrs',title:'09252011 Puppet Show Gods Word CCRS',subject:'Word of God Bible Puppets'},false],
    ['158',{identifier:'community-hajj-show',title:'100 Silver Coins For One Dead Mouse: A Hajj Story (Eid al-Adha Childrens Puppet Show)',subject:'puppet show'},false],
    ['158',{identifier:'new-community-performance',title:'Community Puppet Show',subject:'puppets'},false],
    ['158',{identifier:'new-tv-program',title:'A New Puppet Show',subject:'childrens television series'},true],
    ['158',{identifier:'colby-1996',title:'Colbys Clubhouse Puppet Show 1996'},true],
    ['158',{identifier:'muppet-show',title:'The Muppet Show: Puppet Show Special'},true],
    ['158',{identifier:'sesame-street',title:'Sesame Street: Quiet Time',subject:'puppet show'},true],
    ['206',{identifier:'community-hajj-show',title:'100 Silver Coins For One Dead Mouse: A Hajj Story (Eid al-Adha Childrens Puppet Show)',subject:'puppet show'},true],
    ['206',{identifier:'IndonesianPuppetShow',title:'Indonesian Shadow Puppet Show, 1994',subject:'puppet show'},true],
    ['234',{identifier:'youtube-S9l3YWYYcSU',title:'GREENLAND | Gerard Butler "John Garrity" On-set Interview',subject:'disaster film natural disaster'},false],
    ['234',{identifier:'youtube-KuOu6XpafK4',title:'GREENLAND | Ric Roman Waugh "Director" On-set Interview',subject:'natural disaster'},false],
    ['234',{identifier:'youtube-qC1Y8Ekk168',title:'GREENLAND | Morena Baccarin "Allison" On-set Interview',subject:'natural disaster'},false],
    ['234',{identifier:'movie-promo',title:'Twister Movie Trailer',subject:'disaster'},false],
    ['234',{identifier:'greenland-science',title:'Greenland Ice Sheet Documentary',subject:'natural disaster climate'},true],
    ['234',{identifier:'katrina-interviews',title:'Hurricane Katrina Eyewitness Interviews',subject:'natural disaster'},true],
    ['234',{identifier:'northridge',title:'25th Anniversary of the Northridge Earthquake',subject:'disaster documentary'},true],
    ['202',{identifier:'movie-interview',title:'Movie Cast Interview'},true],
    ['10',{identifier:'13-american-tv-with-mitchell-hadley-mary-tyler-moore',title:'13 American TV With Mitchell Hadley Mary Tyler Moore',subject:'Mary Tyler Moore sitcom'},false],
    ['10',{identifier:'tv-discussion',title:'Mary Tyler Moore: Television History Discussion',subject:'classic television'},false],
    ['10',{identifier:'tv-essay',title:'Video Essay About Classic Television: The Addams Family',subject:'classic television'},false],
    ['10',{identifier:'mary-tyler-moore::S01E01.mp4',title:'The Mary Tyler Moore Show · Love Is All Around',subject:'sitcom'},true],
    ['10',{identifier:'benson::S01E01.mp4',title:'Benson · Change',description:'A discussion about politics in the governor office.',subject:'sitcom'},true],
    ['10',{identifier:'dick-van-dyke::The Interview.mp4',title:'The Dick Van Dyke Show · The Interview',subject:'sitcom'},true],
    ['202',{identifier:'tv-history-discussion',title:'Television History Discussion'},true],
    ['54',{identifier:'WBAL_20100213_230000_11_News',title:'11 News',subject:'NASCAR auto racing'},false],
    ['54',{identifier:'motor-view-01',title:'Motor-View 01 (UHD): Cool Cars & Guitar Grooves — 4K Slide Show',subject:'auto racing'},false],
    ['54',{identifier:'berrycrepe-2026',title:'BerryCrepe — I LOST MY VOICE HELP ME FIND IT | yap -> watching videos -> nascar or gamba idk',subject:'NASCAR'},false],
    ['54',{identifier:'halicki-trilogy',title:'Hi-Def Halicki: Gone In Sixty Seconds HD Trilogy (1974) (Restored 1080p)',subject:'car racing'},false],
    ['54',{identifier:'race-1990',title:'1990 Daytona 500 Full Race',subject:'NASCAR auto racing'},true],
    ['54',{identifier:'racing-magazine',title:'NASCAR Race Review',subject:'motorsport'},false],
    ['54',{identifier:'driven-2001',title:'Driven (2001) - 4K AI Upscale',subject:'Indycar racing movie'},false],
    ['54',{identifier:'driven-to-win',title:'Driven to Win — NASCAR Full Race Documentary',subject:'motorsport'},false],
    ['225',{identifier:'hyperbolic-matthew-broussard-full-comedy-special',title:'Matthew Broussard — Hyperbolic',subject:'stand-up comedy'},false],
    ['225',{identifier:'peter-kay-live',title:'Peter Kay Live',subject:'stand-up comedy'},false],
    ['225',{identifier:'black-baseball',title:'Black Baseball In Living Color The Story Of The Negro Leagues',subject:'Black comedy'},false],
    ['225',{identifier:'prince-tape',title:'Prince Tape All Full Shows Oprah Winfrey The Today Show The Chris Rock Show on HBO',subject:'Black comedy'},false],
    ['225',{identifier:'chris-rock-will-smith-commentary',title:'CHRIS Rock Will SMITH Who Wants To See PAST The BS Puppet Show',subject:'Black stand-up comedy'},false],
    ['225',{identifier:'2022-03-28_h3podcast_Will_Smith_Chris_Rock_Academy_Awards_H3TV_29',title:'Will Smith, Chris Rock & Academy Awards - H3TV #29',subject:'h3podcast'},false],
    ['225',{identifier:'howard-stern-show-on-e-1997-chris-rock',title:'Howard Stern Show on E! (1997) Chris Rock',subject:'Howard Stern Show,1997,Chris Rock'},false],
    ['225',{identifier:'img-2360_202109',title:'Chris Rock Meets Colt 40 Feinberg',subject:'Howard Stern,The Howard Stern Show,Chris Rock,Celebrity'},false],
    ['225',{identifier:'stored-interview',title:'Chris Rock Meets Colt 40 Feinberg',meta:{subject:'The Howard Stern Show'}},false],
    ['225',{identifier:'conan-damon-wayans-episode',title:"Late Night With Conan O' Brien With Damon Wayans, Gabrielle Reece, Kurt Anderson",subject:'Damon Wayans,comedy'},false],
    ['225',{identifier:'chris-rock-show-episode',title:'The Chris Rock Show — Full Episode',subject:'Black sketch comedy'},true],
    ['225',{identifier:'chris-rock-show-howard-guest',title:'The Chris Rock Show — Howard Stern Guest Appearance',subject:'Black sketch comedy'},true],
    ['225',{identifier:'in-living-color-season-2',title:'In Living Color — Full Episode',subject:'Black sketch comedy'},true],
    ['225',{identifier:'richard-pryor-live',title:'Richard Pryor Live',subject:'stand-up comedy'},true],
    ['225',{identifier:'sinbad_afrosbellbottoms',title:'Sinbad: Afros & Bellbottoms',subject:'stand-up comedy'},true],
    ['225',{identifier:'InLivingColor::Episode2',title:'Episode 2',media:{sourceTitle:'In Living Color'}},true],
    ['225',{identifier:'new-comedian-full-special',title:'New Comedian Full Special',subject:'Black stand-up comedy'},true],
    ['225',{id:'new-comedian-full-special',title:'New Comedian Full Special',meta:{subject:'Black stand-up comedy'}},true],
    ['905',{identifier:'477-Robert-Johnson-Kavsaktaki-Adam-17-Agustos-2026',title:'477- Robert Johnson Kavşaktaki Adam',type:'audio',language:'tur',description:'Rüzgara bırakılmış sesler...'},false],
    ['905',{identifier:'blues-podcast',title:'Robert Johnson Podcast',subject:'Delta Blues',type:'audio'},false],
    ['905',{identifier:'blues-podcasts',title:'Blues Podcasts',type:'audio'},false],
    ['905',{id:'hosted-program',title:'Robert Johnson Story',type:'audio',meta:{subject:'podcast'}},false],
    ['905',{identifier:'MuddyWaters-FolkSinger',title:'Muddy Waters — Folk Singer',type:'audio',subject:'blues'},true],
    ['905',{identifier:'instrumental-blues',title:'Instrumental Blues Guitar',type:'audio',language:'und',subject:'blues'},true],
    ['905',{identifier:'talking-blues',title:'Talking Blues',type:'audio',language:'fra',subject:'blues music'},true],
    ['905',{identifier:'PinkFloyd-LiveBootlegSampler::119TheFinalCut_RadioAdvert.mp3',title:'Pink Floyd - Live Bootleg Sampler · The Final Cut Radio Advert',type:'audio'},false],
    ['905',{identifier:'blues-radio-concert',title:'Muddy Waters — Radio Session Concert',type:'audio',subject:'blues music'},true],
    ['18',{identifier:'114_Whitwell_Street_FoxRock_Presentation_-_7_24_2018::presentation.mp4',title:'114 Whitwell Street FoxRock Presentation - 7/24/2018',subject:'medical center; hospital; emergency room'},false],
    ['18',{identifier:'emergency-call-glendale-fd-1991::Emergency Call - Glendale FD - 1991.ia.mp4',title:'Emergency Call — Glendale FD (1991)'},false],
    ['18',{identifier:'emergency-season_1::EMERGENCY 1x11.mp4',title:'Emergency! · Season 1 Episode 11'},true],
    ['18',{identifier:'233760464::233760464.mp4',title:'BBC Casualty - series 27 episode 17'},true],
    ['19',{identifier:'the-addams-family-90s-animated-series::S01E02.mp4',title:'The Addams Family (90s Animated Series)',subject:'classic television sitcom'},false],
    ['19',{identifier:'dobie-gillis::Dobie Gillis S01E02.mp4',title:'The Many Loves of Dobie Gillis · S01E02'},true],
    ['20',{identifier:'WTTG_20010911_140000_Divorce_Court::WTTG_20010911_140000_Divorce_Court.mp4',title:'Divorce Court — September 11, 2001'},false],
    ['20',{identifier:'WTTG_20010917_140000_Divorce_Court::WTTG_20010917_140000_Divorce_Court.mp4',title:'Divorce Court · A Spouse’s Double Life'},false],
    ['20',{identifier:'WSBK_20010914_160000_Judge_Mathis::WSBK_20010914_160000_Judge_Mathis.mp4',title:'Judge Mathis — September 14, 2001'},false],
    ['20',{identifier:'Judge_Rinder_20191217_0500::Judge Rinder_20191217_0500.mp4',title:'Judge Rinder — December 17, 2019'},false],
    ['20',{identifier:'WSBK_20010917_213000_Judge_Judy::WSBK_20010917_213000_Judge_Judy.mp4',title:'Judge Judy · Stolen Dog'},true],
    ['14',{identifier:'generic-linux-stream',title:'Linux 1001 Spikes',subject:'personal computer; video games; computing history'},false],
    ['14',{identifier:'roulette-system',title:'100 K Devil French Roulette System',subject:'computer software'},false],
    ['14',{identifier:'approved-new-computing-episode',title:'Business Application Software',collection:['computerchronicles','reality']},true],
    ['17',{identifier:'creepshow-unrelated::Bad Wolf Down.mp4',title:'Creepshow S1E02 Bad Wolf Down',subject:'late night; talk show; tv'},false],
    ['17',{identifier:'generic-political-interviews',title:'Libertarian vs. Statism',subject:'late night talk show interviews'},false],
    ['17',{identifier:'arsenio-broadcast-without-show-tags',title:'The Arsenio Hall Show · May 27, 1992'},true],
    ['14',{identifier:'serial-experiments-lain-english-dub-vhs-rip::Array 1 - Navi.mp4',title:'Serial Experiments Lain (English Dub - VHS Rip)',subject:'Anime; Internet; Personal Computers'},false],
    ['14',{identifier:'03-software-processes-full::L03 Software Development Processes.mp4',title:'18-642: L03 Embedded Software Development Processes Lecture'},false],
    ['14',{identifier:'02-inside-gearbox::02 Inside Gearbox.mp4',title:'PAX East 2014 - Inside Gearbox Software'},false],
    ['14',{identifier:'networking::01 OSI Model.mp4',title:'Functions of 7 OSI Layers in Hindi'},false],
    ['17',{identifier:'173772130-mp-4-h-264-aac-1::Jacksons Variety Ep. 01.mp4',title:'Jacksons Variety (1976–1977)'},false],
    ['17',{identifier:'1978-variety-77-the-year-in-entertainment::1978.00.00 - Variety 77 - The Year in Entertainment.mp4',title:'1978 - Variety 77 - The Year in Entertainment'},false],
    ['14',{identifier:'StateOfTheArtOfComputerAnimation1988',title:'State of the Art of Computer Animation (1988)',subject:'computer animation; computing history'},true],
    ['15',{identifier:'KELLYTV-EPISODE6FORMANHATTANNEIGHBORHOODNETWORKKELLYTV263::KELLYTV-EPISODE6FORMANHATTANNEIGHBORHOODNETWORKKELLYTV263_512kb.mp4',title:'Kelly TV · Episode 6'},false],
    ['11',{identifier:'DateWithTheAngels-1950sFamilySitcom-ChristmasEpisode::BettyWhiteChristmas.ia.mp4',title:'Date with the Angels - 1950s Family Sitcom - Christmas Episode'},false],
    ['11',{identifier:'period-comedy::Episode.mp4',title:'A Period Sitcom',meta:{broadcastYear:'1979',subject:'television series'}},false],
    ['11',{identifier:'that-70s-show::That 70s Show S01E01.mp4',title:'That 70s Show - Pilot',broadcastYear:1998,subject:'television series'},true],
    ['12',{identifier:'audio-only-woolery-wheel-july-15-1975::(Audio Only) Woolery Wheel (July 15, 1975).mp4',title:'Daytime Wheel of Fortune (Audio Only)',media:{type:'video'}},false],
    ['12',{identifier:'daytime-wheel::Daytime Wheel of Fortune 1975-07-15.mp4',title:'Daytime Wheel of Fortune - July 15, 1975',media:{type:'video'}},true],
    ['10',{identifier:'501028TheJackBennyProgramS01e01PremiereShow::50-10-28  The Jack Benny Program  s01e01  Premiere Show.mp4',title:'The Jack Benny Program premiere (original MP4)'},false],
    ['10',{identifier:'19501028TheJackBennyProgramDinahShore::1950-10-28 - The Jack Benny Program - Dinah Shore.mp4',title:'The Jack Benny Program premiere (alternate upload)'},false],
    ['10',{identifier:'501028TheJackBennyProgramS01e01PremiereShow::50-10-28  The Jack Benny Program  s01e01  Premiere Show.ogv',title:'The Jack Benny Program premiere (Ogg derivative)'},false],
    ['10',{identifier:'511104TheJackBennyProgramS02e01DorothyShay',title:'The Jack Benny Program: Dorothy Shay'},true],
    ['10',{identifier:'get-smart::Get Smart S01E01 (Mr. Big).mp4',title:'Get Smart – Mr. Big'},false],
    ['10',{identifier:'get-smart::Get Smart S01E01 (Mr. Big).ia.mp4',title:'Get Smart – Mr. Big'},true],
    ['202',{identifier:'peter-kay-live',title:'Peter Kay Live',subject:'stand-up comedy'},true],
  ];
  const gates=[iaReviewedFileAllowed];
  for(const file of ['the_dial_desktop.html','the_dial_mobile.html','afterglow_ais_relay_worker.js']){
    const source=fs.readFileSync(path.join(root,file),'utf8'),scope={};vm.createContext(scope);
    vm.runInContext(source.slice(source.indexOf('function iaReviewedFileAllowed('),source.indexOf('function iaHuntingAllowed(')),scope);gates.push(scope.iaReviewedFileAllowed);
  }
  for(const [channel,item,allowed] of checks){
    for(const gate of gates)assert.equal(gate(item,channel),allowed,channel+' '+item.title);
    if(!allowed){assert.equal(catalogFallbackAllowed(item,{channel}),false,'stored '+item.title);const f=relay();assert.equal(f.iaStationQualityGate(channel,item),false,'relay '+item.title);}
  }
  const bad=checks.find(x=>x[0]==='905'&&!x[2])[1];
  assert.equal(qualifyIaFileRecord({...bad,media:{type:'audio',url:'https://archive.org/download/'+bad.identifier+'/episode.mp3'}},{channel:'905',mediaTypes:['audio']}).accepted,false,'audio qualification cannot bypass channel policy');
});

test('fresh mixed-filmography expansion admits the aviation sibling, not its inherited subjects',async()=>{
  const names=['Peeping Tom 1960.mp4','49th Parallel.mp4','One of Our Aircraft Is Missing.mp4'];
  const f=relay({metadata:{language:'eng'},files:names.map(name=>({name,format:'h.264',length:5400,width:1280,height:720}))});
  const expanded=await f.expandArchiveContainer({identifier:'powell-filmography',title:'Powell and Pressburger: The Complete Filmography',subject:'One of Our Aircraft Is Missing; aircraft'},'https://relay.invalid',null,20,0);
  assert.equal(expanded.length,3);
  assert.deepEqual(Array.from(expanded.filter(item=>f.iaStationQualityGate('209',item)),item=>item.identifier),['powell-filmography::One of Our Aircraft Is Missing.mp4']);
});

test('stale Archive audio is rejected before local playback or Cast publication',async()=>{
  const policy=require('../assets/source-program-policy.js');
  for(const file of ['the_dial_desktop.html','the_dial_mobile.html']){
    const source=fs.readFileSync(path.join(root,file),'utf8');let cast=0;
    const scope={window:{RealSignalSourcePrograms:policy,__rsCastIsConnected:()=>true,__rsCastPublishMedia(){cast++;return true;}},token:1,curVideo:null,screenArea:{},audioScreen:{classList:{add(){}}},killMedia(){},hideOv(){},hideBuffer(){},clearStall(){},setSig(){},setCurItem(){},showNow(){},bug:{classList:{remove(){}}}};vm.createContext(scope);
    vm.runInContext(source.slice(source.indexOf('function iaReviewedFileAllowed('),source.indexOf('function iaHuntingAllowed(')),scope);
    vm.runInContext(source.slice(source.indexOf('function playFile('),source.indexOf('function showNow(')),scope);
    const bad={id:'477-Robert-Johnson-Kavsaktaki-Adam-17-Agustos-2026',title:'Robert Johnson Kavşaktaki Adam',type:'audio',url:'https://archive.org/download/blues/episode.mp3'};
    assert.equal(await scope.playFile(bad,{num:905,audio:true},{},1,false),false,file);assert.equal(cast,0);
    assert.equal(await scope.playFile({...bad,id:'MuddyWaters-FolkSinger',title:'Muddy Waters Folk Singer'},{num:905,audio:true},{},1,false),true,file);assert.equal(cast,1);
    const jazz={...bad,id:'001netlabel-jazz-01-recorcholis::02-flujo.mp3',title:'Recorcholis — Flujo'};
    assert.equal(await scope.playFile(jazz,{num:928,audio:true},{},1,false),false,file);
    assert.equal(cast,1,'the sender must check editorial admission before handing off cached audio');
  }
});

test('transport admission preserves the resolved same-file Archive CDN, not its redirect', async () => {
  const url = 'https://ia800001.us.archive.org/12/items/series/episode.mp4';
  const media = { ...verified.media, sourceIdentifier: 'series', fileName: 'episode.mp4', verification: undefined, verifiedAt: 0 };
  const result = await relay({}, 206, url).verifyIaTransport(media);
  assert.equal(result.url, url);
  assert.ok(result.alts.includes(media.url));
  for (const redirected of ['https://evil.invalid/12/items/series/episode.mp4', 'https://ia800001.us.archive.org/12/items/series/other.mp4']) {
    assert.equal(await relay({}, 206, redirected).verifyIaTransport(media), null, 'a redirect cannot change provider or episode');
  }
});

test('a reviewed modern game-show bank reaches transport admission before any cold Archive search',async()=>{
  let searches=0;
  const f=relay({},206,'',async url=>{
    if(/advancedsearch|services\/search/.test(String(url))){searches++;return Response.json({response:{docs:[],numFound:0}});}
    if(/\/metadata\//.test(String(url)))return Response.json({metadata:{},files:[]});
    return new Response('x',{status:206,headers:{'content-type':'video/mp4'}});
  });
  const env={REALSIGNAL_QUEUE:{get:async()=>null,put:async()=>{}},IA_HARVEST_QUEUE:{send:async()=>{}}},pending=[];
  const response=await f.worker.fetch(new Request('https://relay.invalid/ia/queue',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({channel:'22',iaRepair:true,count:3,queries:['mediatype:movies AND title:game'],themeTerms:['game show'],mediaTypes:['movies']})}),env,{waitUntil:p=>pending.push(p)});
  const payload=await response.json();
  assert.equal(payload.ready,3,JSON.stringify(payload));
  assert.equal(searches,0,'existing file-level depth must not wait behind synchronous discovery');
  await Promise.all(pending);
});

test('the selected child runtime overrides the longer parent runtime', () => {
  assert.equal(relay().iaRuntimeAllowed({ runtime: 1800, media: { type: 'video', runtime: 120 } }, 900), false);
});
test('missing explicit episode must not silently substitute the first file', async () => {
  const f = relay({ metadata: { language: 'eng' }, files: [{ name: 'other.mp4', format: 'h.264', length: 1320, width: 640, height: 480 }] });
  assert.equal(await f.queuePlayable('series::missing.mp4', 'https://relay.invalid', null, ['movies']), null);
});

// The browser resolver must obey the same selected-child contract as the relay.
// Otherwise a stale holiday filename plays the first cartoon with the wrong title.
for (const file of ['the_dial_desktop.html', 'the_dial_mobile.html']) {
  function clientResolver(files) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    const metadata = { metadata: { language: 'eng' }, dir: '/0/items/halloween',
      d1: 'ia800001.us.archive.org', files };
    const scope = { IOS: false, console, iaRelayMetadataURL: id => id,
      iaFastJSON: async () => metadata, iaFastProxy: async () => metadata,
      firstOk: jobs => jobs[0].run(), withTO: promise => promise, nlog() {} };
    vm.createContext(scope);
    vm.runInContext(source.slice(source.indexOf('function mArr('), source.indexOf('/* NASA video */')), scope);
    return scope.resolvePlayable;
  }
  test(file + ': a missing selected cartoon cannot become Skeleton Dance', async () => {
    const resolve = clientResolver([{ name: 'The Skeleton Dance.ia.mp4', format: 'h.264' }]);
    assert.equal(await resolve('halloween::The Haunted House.mp4', 'video'), null);
  });
  test(file + ': selected file alternates stay on that cartoon, not its siblings', async () => {
    const resolve = clientResolver([
      { name: 'The Skeleton Dance.ia.mp4', format: 'h.264' },
      { name: 'The Haunted House.mp4', format: 'h.264' },
    ]);
    const selected = await resolve('halloween::The Haunted House.mp4', 'video');
    assert.ok([selected.url, ...selected.alts].every(url => decodeURIComponent(url).endsWith('/The Haunted House.mp4')));
    assert.equal(await resolve('halloween::The Haunted House.mp4', 'audio'), null);
    assert.ok(await resolve('halloween', 'video'), 'unexpanded parent discovery still works');
  });
}

test('saved playback cannot pair one cartoon identity with a different Archive file', async () => {
  const { iaReviewedFileAllowed } = await import('../ia_file_contract.js');
  const bad = { id: 'halloween::The Haunted House.mp4', title: 'The Haunted House', type: 'video',
    url: 'https://ia800001.us.archive.org/0/items/halloween/The%20Skeleton%20Dance.ia.mp4' };
  assert.equal(iaReviewedFileAllowed(bad, '705'), false);
  assert.equal(iaReviewedFileAllowed({ ...bad, url: 'https://archive.org/download/halloween/The%20Haunted%20House.ia.mp4' }, '705'), true);
  assert.equal(iaReviewedFileAllowed({ ...bad, url: 'https://archive.org/download/different/The%20Haunted%20House.mp4' }, '705'), false);
  for (const file of ['the_dial_desktop.html', 'the_dial_mobile.html', 'afterglow_ais_relay_worker.js']) {
    const source = fs.readFileSync(path.join(root, file), 'utf8'), scope = {};
    vm.createContext(scope);
    vm.runInContext(source.slice(source.indexOf('function iaReviewedFileAllowed('), source.indexOf('function iaHuntingAllowed(')), scope);
    assert.equal(scope.iaReviewedFileAllowed(bad, '705'), false, file);
    assert.equal(scope.iaReviewedFileAllowed({ ...bad, url: 'https://archive.org/download/halloween/The%20Haunted%20House.mp4' }, '705'), true, file);
  }
});

test('selected-file validation respects legacy episode aliases and same-program encodings', async () => {
  const {iaReviewedFileAllowed}=await import('../ia_file_contract.js');
  for(const item of [
    {identifier:'series::S1E2',fileName:'Season 1/02.mp4',media:{url:'https://archive.org/download/series/Season%201/02.mp4'}},
    {identifier:'series::1995',media:{url:'https://archive.org/download/series/Live%20in%201995.mp4'}},
    {identifier:'series::Episode 1.mp4',media:{url:'https://archive.org/download/series/Episode%201_512kb.mp4'}},
    {identifier:'series::Episode%2fPart.mp4',fileName:'Episode%2fPart.mp4',media:{url:'https://archive.org/download/series/Episode%252fPart.mp4'}},
  ])assert.equal(iaReviewedFileAllowed(item,'705'),true,item.identifier);
  assert.equal(iaReviewedFileAllowed({identifier:'series::S1E2',fileName:'Season 1/02.mp4',media:{url:'https://archive.org/download/series/Season%201/01.mp4'}},'705'),false);
});

test('old Halloween playlist ordinals cannot re-enter through persisted catalogs', async () => {
  const {iaReviewedFileAllowed}=await import('../ia_file_contract.js');
  const parent='halloween-cartoon-collection_20231022';
  const row=name=>({identifier:parent+'::'+name,fileName:name,media:{url:'https://archive.org/download/'+parent+'/'+encodeURIComponent(name)}});
  assert.equal(iaReviewedFileAllowed(row('26-1953 - UPA - The Tell Tale Heart.mp4'),'705'),false);
  assert.equal(iaReviewedFileAllowed(row('1953 - UPA - The Tell Tale Heart.mp4'),'705'),true);
  assert.equal(iaReviewedFileAllowed(row('01-1929 - Disney -The Skeleton Dance.ia.mp4'),'705'),true,'an actually listed ordinal derivative remains valid');
  assert.equal(iaReviewedFileAllowed({identifier:'other::26-1953 - Cartoon.mp4',media:{url:'https://archive.org/download/other/26-1953%20-%20Cartoon.mp4'}},'705'),true,'no blanket filename ban');
});

test('closeout collection repairs retain the exact Mr. Rhodes and nested Colonial Naturalist files', () => {
  const f=relay(),rhodes=f.recoverySeeds('11',0).find(x=>x.identifier.includes('mr.-rhodes-s-1e-08')&&x.identifier.includes('s1e06'));
  assert.equal(rhodes.fileName,'Mr. Rhodes- s1e06 - Huge - Mr Rhodes - 1.06.ia.mp4');
  for(const reel of [1,2]){
    const row=f.recoverySeeds('217',0).find(x=>x.sourceIdentifier==='colonialnaturalist'&&x.title==='Colonial Naturalist · Reel '+reel);
    assert.equal(row.fileName,'colonialnaturalist/colonialnaturalistreel'+reel+'.mp4');
    assert.ok(decodeURIComponent(row.media.url).endsWith('/colonialnaturalist/colonialnaturalistreel'+reel+'.mp4'));
  }
});

test('missing collection paths cannot survive in a persisted queue while corrected siblings remain admitted', async () => {
  const {iaReviewedFileAllowed}=await import('../ia_file_contract.js');
  for(const [source,oldFile,newFile]of [
    ['mr.-rhodes-s-1e-08-looking-for-mrs.-goodbar-episode-8','Mr Rhodes- s1e06 - Huge - Mr Rhodes - 1.06.ia.mp4','Mr. Rhodes- s1e06 - Huge - Mr Rhodes - 1.06.ia.mp4'],
    ['colonialnaturalist','colonialnaturalistreel1.mp4','colonialnaturalist/colonialnaturalistreel1.mp4'],
    ['colonialnaturalist','colonialnaturalistreel2.mp4','colonialnaturalist/colonialnaturalistreel2.mp4'],
  ]){
    const item=file=>({identifier:source+'::'+file,fileName:file,media:{url:'https://archive.org/download/'+source+'/'+file.split('/').map(encodeURIComponent).join('/')}});
    assert.equal(iaReviewedFileAllowed(item(oldFile),'11'),false,oldFile);
    assert.equal(iaReviewedFileAllowed(item(newFile),'11'),true,newFile);
  }
});

test('Range and Field has complete long-form competition and field programs beyond its old eight-item window', () => {
  const f=relay(),rows=f.collectionSeeds('83').filter(x=>x.media);
  assert.ok(rows.length>=23,'add measured long-form depth instead of padding the existing shelf');
  const olympics=rows.filter(x=>x.sourceIdentifier==='2012_London_Olympics_Archery');
  assert.equal(olympics.length,13,'full sessions only; hold out the two split morning-session files');
  assert.ok(rows.some(x=>x.sourceIdentifier==='trap-and-skeet-shooting-full-vhs'));
  assert.ok(rows.every(x=>x.media.runtime>=900&&x.media.width>x.media.height&&f.iaStationQualityGate('83',x)));
  assert.equal(new Set(rows.map(x=>x.identifier)).size,rows.length,'alternate encodings do not inflate depth');
});

test('Halloween recovery records address the real cartoon files, not stale playlist ordinals', () => {
  const seeds = relay().holidaySeeds;
  for (const [title, expected] of [
    ['Mickey Mouse · The Haunted House', '1929 - Mickey Mouse -The Haunted House.mp4'],
    ['Disney · The Old Mill', '1937 - Disney - The Old Mill.mp4'],
    ['Pink Panther · Pink Panic', '1967 - Pink Panther - Pink Panic.mp4'],
  ]) {
    const row = seeds.find(item => item.title === title);
    assert.equal(row.fileName, expected, title);
    assert.equal(row.identifier, 'halloween-cartoon-collection_20231022::' + expected);
    assert.ok(decodeURIComponent(row.media.url).endsWith('/' + expected));
  }
});

for (const file of ['the_dial_desktop.html', 'the_dial_mobile.html']) test(file + ': Halloween cache repair preserves other shelves and watched history', () => {
  const source=fs.readFileSync(path.join(root,file),'utf8'), data={iaReadyShelves:{'705':{items:['stale']},'704':{items:['keep']}},iaSeen:['watched']};
  const scope={store:{get:(key,fallback)=>data[key]??fallback,set:(key,value)=>{data[key]=value;}},
    fastTuneCache:{'705':{pl:'wrong-cartoon'},'704':{pl:'keep'}},schedMap:{'Halloween Cartoons':{id:'stale'},'Classic TV':{id:'keep'}},iaReadyShelves:null};
  vm.createContext(scope);
  const start=source.indexOf('function iaMigrateHalloweenFiles('),end=source.indexOf('\niaMigrateHalloweenFiles();',start);
  if(start>=0&&end>start)vm.runInContext(source.slice(start,end),scope);
  if(scope.iaMigrateHalloweenFiles)scope.iaMigrateHalloweenFiles();
  assert.equal(scope.fastTuneCache['705'],undefined);assert.ok(scope.fastTuneCache['704']);
  assert.equal(data.iaReadyShelves['705'],undefined);assert.ok(data.iaReadyShelves['704']);
  assert.equal(scope.schedMap['Halloween Cartoons'],undefined);assert.ok(scope.schedMap['Classic TV']);
  assert.deepEqual(data.iaSeen,['watched']);
  scope.fastTuneCache['705']={pl:'new-correct-cartoon'};scope.iaMigrateHalloweenFiles();
  assert.equal(scope.fastTuneCache['705'].pl,'new-correct-cartoon','migration runs once, not every tune');
});
test('file hydration carries exact source, runtime, geometry, language and provenance', async () => {
  const f = relay({ metadata: { language: 'eng', licenseurl: 'https://creativecommons.org/licenses/by/4.0/' },
    files: [{ name: 'episode.mp4', format: 'h.264', length: 1320, width: 640, height: 480 }] });
  const media = await f.queuePlayable('series::episode.mp4', 'https://relay.invalid', null, ['movies']);
  assert.equal(media.runtime, 1320); assert.equal(media.fileName, 'episode.mp4');
  assert.equal(media.sourceIdentifier, 'series'); assert.equal(media.language, 'eng');
  assert.equal(media.sourceUrl, 'https://archive.org/details/series');
  assert.match(media.rights, /creativecommons/); assert.ok(media.metadataVerifiedAt > 0);
});
test('TV qualification rejects known portraits, unresolved metadata, shorts and stale/failed verification', async () => {
  const { catalogFallbackAllowed } = await import(pathToFileURL(path.join(root, 'realsignal_api_v2_worker.js')));
  const rules = { iaRepair: true, channel: '10', minRuntimeSeconds: 900, mediaTypes: ['movies'] };
  assert.equal(catalogFallbackAllowed(verified, rules), true);
  for (const media of [
    { ...verified.media, width: 480, height: 640 },
    { ...verified.media, width: 0, height: 0 },
    { ...verified.media, runtime: 120 },
    { ...verified.media, runtime: 0 },
    { ...verified.media, verifiedAt: Date.now() - 2 * 86400_000 },
    { ...verified.media, verification: 'failed' },
  ]) assert.equal(catalogFallbackAllowed({ ...verified, runtime: 1800, media }, rules), false);
  assert.equal(catalogFallbackAllowed({ ...verified, language: 'jpn' }, rules), false);
  assert.equal(catalogFallbackAllowed({ ...verified, language: 'jpn', media: { ...verified.media, runtime: 4000 } }, { ...rules, channel: '106' }), true, 'international stations keep their language contract');
  assert.equal(catalogFallbackAllowed({ identifier: 'radio', subject: '78 rpm', media: { type: 'audio', url: 'https://archive.org/download/radio/program.mp3', verification: 'transport', verifiedAt: Date.now() } }, { ...rules, channel: '920', mediaTypes: ['audio'] }), true);
});
test('strict hot-shelf hydration performs transport validation and preserves enriched candidates', async () => {
  const metadata = { metadata: { language: 'eng' }, files: [{ name: 'episode.mp4', format: 'h.264', length: 1320, width: 640, height: 480 }] };
  const ctx = { iaRepair: true, waitUntil: promise => promise };
  const candidate = { identifier: 'series::episode.mp4', title: 'Full sitcom episode' };
  const good = await relay(metadata).hydrateIaQueue({ candidateItems: [candidate], minRuntimeSeconds: 900 }, 1, 'https://relay.invalid', ctx, ['movies']);
  assert.equal(good.ready, 1); assert.equal(good.items[0].media.verification, 'transport');
  assert.ok(good.items[0].media.verifiedAt > 0);
  assert.equal(good.candidateItems[0].media.runtime, 1320);
  const dead = await relay(metadata, 403).hydrateIaQueue({ candidateItems: [candidate], minRuntimeSeconds: 900 }, 1, 'https://relay.invalid', ctx, ['movies']);
  assert.equal(dead.ready, 0, 'metadata or a plausible URL does not prove a playable transport');
});

test('cached and emergency URL-only shelves are qualified at the relay response boundary', async () => {
  const f = relay({ metadata: { language: 'eng' }, files: [{ name: 'episode.mp4', format: 'h.264', length: 1320, width: 640, height: 480 }] });
  const raw = { channel: '10', ready: 1, items: [{ identifier: 'series::episode.mp4', title: 'Full sitcom episode', media: { type: 'video', url: 'https://archive.org/download/series/episode.mp4' } }] };
  const result = await f.qualifyIaQueueResponse(Response.json(raw), { iaRepair: true, channel: '10', count: 1, mediaTypes: ['movies'], minRuntimeSeconds: 900 }, 'https://relay.invalid', { waitUntil() {} });
  const payload = await result.json();
  assert.equal(payload.ready, 1);
  assert.equal(payload.items[0].media.runtime, 1320);
  assert.equal(payload.items[0].media.verification, 'transport');
  const legacy = Response.json(raw);
  assert.equal(await f.qualifyIaQueueResponse(legacy, {}, 'https://relay.invalid', {}), legacy);
});

test('underfill recovery retains unresolved original candidates behind the playable shelf', async () => {
  const original = { identifier: 'temporarily-unresolved::episode.mp4', title: 'Full sitcom episode' };
  const f = relay({ metadata: { language: 'eng' }, files: [] });
  const response = await f.qualifyIaQueueResponse(Response.json({ candidateItems: [original], items: [], ready: 0 }),
    { iaRepair: true, channel: '10', count: 3, mediaTypes: ['movies'], minRuntimeSeconds: 900 },
    'https://relay.invalid', { waitUntil() {} });
  const payload = await response.json();
  assert.ok(payload.ready > 0, 'known recovery episodes should fill the shelf');
  assert.ok(payload.candidateItems.some(item => item.identifier === original.identifier),
    'a temporary metadata miss must not erase the original candidate from the deeper catalog');
});

test('a deep collection cannot monopolize foreground qualification ahead of other shows', async () => {
  const rows = ['Alpha', 'Alpha', 'Alpha', 'Beta', 'Gamma'].map((seriesId, i) => ({
    ...verified, identifier: seriesId + '::episode-' + i + '.mp4', seriesId,
    sourceIdentifier: seriesId, title: seriesId + ' · Complete Episode Collection · Episode ' + i,
    media: { ...verified.media, url: 'https://archive.org/download/' + seriesId + '/episode-' + i + '.mp4' },
  }));
  const raw = { candidateItems: rows, items: rows.slice(0, 3), ready: 3 };
  const response = await relay().qualifyIaQueueResponse(Response.json(raw),
    { iaRepair: true, channel: '10', count: 3, mediaTypes: ['movies'], diversity: { maxPerFamily: 1 } },
    'https://relay.invalid', { waitUntil() {} });
  const payload = await response.json();
  assert.equal(new Set(payload.items.map(item => item.seriesId)).size, 3,
    'qualify across shows before the ready-only rotation gate; later balancing cannot recover unseen families');
  assert.equal(payload.candidateItems.filter(item => item.seriesId === 'Alpha').length, 3,
    'balance the hot shelf, not the deeper inventory');
});

test('a partial classic TV reservation is topped up from different shows', async () => {
  const rows = ['Alpha', 'Alpha', 'Alpha', 'Beta', 'Gamma'].map((seriesId, i) => ({
    ...verified, identifier: seriesId + '::episode-' + i + '.mp4', seriesId,
    sourceIdentifier: seriesId, title: seriesId + ' · Episode ' + i,
    media: { ...verified.media, url: 'https://archive.org/download/' + seriesId + '/episode-' + i + '.mp4' },
  }));
  const response = await relay().qualifyIaQueueResponse(Response.json({ candidateItems: rows }),
    { iaRepair: true, channel: '10', count: 3, mediaTypes: ['movies'], diversity: { maxPerFamily: 1 },
      hydrationPreferredIds: [rows[0].identifier] }, 'https://relay.invalid', { waitUntil() {} });
  const payload = await response.json();
  assert.equal(payload.items[0].identifier, rows[0].identifier);
  assert.deepEqual(payload.items.map(item => item.seriesId), ['Alpha', 'Beta', 'Gamma']);
  assert.equal(payload.candidateItems.filter(item => item.seriesId === 'Alpha').length, 3);
});

test('a classic refill returns verified programs before an unresolved route finishes', async () => {
  let release;
  const stalled = new Promise(resolve => { release = resolve; });
  const f = relay({}, 206, '', async () => stalled);
  const rows = ['Alpha', 'Beta', 'Gamma'].map((seriesId, i) => ({
    ...verified, identifier: seriesId + '::episode.mp4', seriesId, title: seriesId + ' · Episode 1',
    sourceIdentifier: seriesId, year: 1962, subject: 'classic television sitcom',
    media: { ...verified.media, url: 'https://archive.org/download/' + seriesId + '/episode.mp4',
      ...(i === 0 ? { verifiedAt: 0, verification: undefined } : {}) },
  }));
  const waits=[];
  try {
    const result = await f.qualifyIaQueueResponse(Response.json({candidateItems:rows}), {
      iaRepair:true, channel:'2', sessionRefill:true, count:3, mediaTypes:['movies'], diversity:{maxPerFamily:1},
    }, 'https://relay.invalid', {waitUntil:promise=>waits.push(promise)});
    const payload=await result.json();
    assert.deepEqual(payload.items.map(item=>item.seriesId), ['Beta','Gamma']);
    assert.equal(payload.ready, 2);
    assert.ok(payload.candidateItems.some(item=>item.seriesId==='Alpha'));
  } finally {
    release(new Response('x',{status:206,headers:{'content-type':'video/mp4'}}));
    await Promise.all(waits);
  }
});

test('family qualification preserves explicit reservations and genuinely single-series shelves', async () => {
  const rows = Array.from({ length: 3 }, (_, i) => ({ ...verified, identifier: 'Alpha::episode-' + i + '.mp4',
    seriesId: 'Alpha', title: 'Alpha · Episode ' + i,
    media: { ...verified.media, url: 'https://archive.org/download/Alpha/episode-' + i + '.mp4' } }));
  const beta = { ...rows[0], identifier: 'Beta::episode.mp4', seriesId: 'Beta', title: 'Beta · Episode',
    media: { ...rows[0].media, url: 'https://archive.org/download/Beta/episode.mp4' } };
  const f = relay(), body = { iaRepair: true, channel: '10', count: 3, mediaTypes: ['movies'], diversity: { maxPerFamily: 1 } };
  for (const explicit of [false, true]) {
    const response = await f.qualifyIaQueueResponse(Response.json({ candidateItems: explicit ? rows.concat(beta) : rows, ready: 3 }),
      { ...body, ...(explicit ? { hydrationPreferredIds: rows.map(row => row.identifier) } : {}) },
      'https://relay.invalid', { waitUntil() {} });
    const payload = await response.json();
    assert.deepEqual(payload.items.map(item => item.identifier), rows.map(row => row.identifier),
      'do not displace reservations or turn a genuinely constrained series into an empty shelf');
  }
});

test('hydrating a parent cannot sneak a watched child back into the ready shelf', async () => {
  const f = relay({ metadata: { language: 'eng' }, files: [{ name: 'episode.mp4', length: 1320, width: 640, height: 480 }] });
  const response = await f.qualifyIaQueueResponse(Response.json({ candidateItems: [{ identifier: 'series', title: 'Classic series collection' }], ready: 0 }),
    { iaRepair: true, channel: '999', count: 1, mediaTypes: ['movies'], hydrationExcludeIds: ['series::episode.mp4'] },
    'https://relay.invalid', { waitUntil() {} });
  const payload = await response.json();
  assert.equal(payload.ready, 0, 'recheck exclusion after resolving a parent to its actual selected file');
});

test('strict parent hydration returns the selected file identity, not an ambiguous collection identity', async () => {
  const f = relay({ metadata: { language: 'eng' }, files: [{ name: 'episode.mp4', length: 1320, width: 640, height: 480 }] });
  const response = await f.qualifyIaQueueResponse(Response.json({ candidateItems: [{ identifier: 'series', title: 'Classic series collection' }], ready: 0 }),
    { iaRepair: true, channel: '999', count: 1, mediaTypes: ['movies'] },
    'https://relay.invalid', { waitUntil() {} });
  const payload = await response.json();
  assert.equal(payload.items[0].identifier, 'series::episode.mp4');
  assert.equal(payload.items[0].fileName, 'episode.mp4');
});

test('a full verified shelf returns without waiting for unrelated slow metadata', async () => {
  let release;
  const delayed = new Promise(resolve => { release = resolve; });
  const waits = [], f = relay({}, 206, '', async () => { await delayed; return Response.json({ files: [] }); });
  const rows = [{ identifier: 'slow-one' }, { identifier: 'slow-two' },
    ...['Alpha', 'Beta', 'Gamma'].map(name => ({ ...verified, identifier: name + '::episode.mp4',
      title: name + ' full television episode', seriesId: name, sourceIdentifier: name,
      media: { ...verified.media, url: 'https://archive.org/download/' + name + '/episode.mp4',
        sourceIdentifier: name, fileName: 'episode.mp4' } }))];
  const hydration = f.hydrateIaQueue({ candidateItems: rows, minRuntimeSeconds: 900 }, 3,
    'https://relay.invalid', { iaRepair: true, waitUntil: p => waits.push(p) }, ['movies']);
  const first = await Promise.race([hydration, new Promise(resolve => setTimeout(() => resolve(null), 500))]);
  release();
  await hydration;
  await Promise.all(waits);
  assert.ok(first, 'a complete shelf must resolve while unrelated metadata is still pending');
  assert.equal(first.ready, 3);
  assert.ok(waits.length, 'remaining requests must be tracked in the request lifetime');
});

test('a collection parent and its selected episode cannot occupy two ready slots', async () => {
  const f = relay({ metadata: { language: 'eng' }, files: [{ name: 'episode.mp4', length: 1320, width: 640, height: 480 }] });
  const response = await f.qualifyIaQueueResponse(Response.json({ candidateItems: [
    { identifier: 'series', title: 'Classic series collection' },
    { identifier: 'series::episode.mp4', title: 'Classic series episode' },
  ] }), { iaRepair: true, channel: '999', count: 2, mediaTypes: ['movies'] },
  'https://relay.invalid', { waitUntil() {} });
  const payload = await response.json();
  assert.equal(payload.ready, 1, 'deduplicate the selected file after resolving parent metadata');
});

test('seed recovery preserves the learned collection metadata of an excluded child', async () => {
  const f = relay({ metadata: { language: 'eng' }, files: Array.from({ length: 4 }, (_, i) => ({
    name: 'episode-' + i + '.mp4', length: 1320, width: 640, height: 480,
  })) });
  const response = await f.qualifyIaQueueResponse(Response.json({ candidateItems: [{ identifier: 'series', title: 'Classic series collection' }] }),
    { iaRepair: true, channel: '10', count: 3, mediaTypes: ['movies'], hydrationExcludeIds: ['series::episode-0.mp4'] },
    'https://relay.invalid', { waitUntil() {} });
  const payload = await response.json(), parent = payload.candidateItems.find(item => item.identifier === 'series');
  assert.equal(payload.ready, 3);
  assert.equal(parent?.media?.sourceProgramCount, 4, 'fallback cannot erase the complete-series discovery hint');
});

test('failed alternative families do not strand playable unseen episodes', async () => {
  const f = relay({}, 206, '', async url => {
    if (String(url).includes('/metadata/')) return Response.json({ files: [] });
    return new Response('x', { status: String(url).includes('/Alpha/') ? 206 : 403,
      headers: { 'content-type': 'video/mp4' } });
  });
  const rows = ['Alpha', 'Alpha', 'Alpha', 'Beta', 'Gamma'].map((seriesId, i) => ({
    ...verified, identifier: seriesId + '::episode-' + i + '.mp4', seriesId, sourceIdentifier: seriesId,
    title: seriesId + ' full television episode', media: { ...verified.media,
      url: 'https://archive.org/download/' + seriesId + '/episode-' + i + '.mp4',
      sourceIdentifier: seriesId, fileName: 'episode-' + i + '.mp4', verifiedAt: 0, verification: undefined },
  }));
  const response = await f.qualifyIaQueueResponse(Response.json({ candidateItems: rows }),
    { iaRepair: true, channel: '10', count: 3, mediaTypes: ['movies'], diversity: { maxPerFamily: 1 } },
    'https://relay.invalid', { waitUntil() {} });
  const payload = await response.json();
  assert.equal(payload.ready, 3, 'try distinct shows first, then admit unseen episodes when other families fail');
  assert.equal(new Set(payload.items.map(item => item.identifier)).size, 3);
});

test('response qualification persists newly learned collection metadata for background workers', async () => {
  const f = relay({ metadata: { language: 'eng' }, files: Array.from({ length: 4 }, (_, i) => ({ name: 'Formula One Full Race ' + i + '.mp4', length: 5400, width: 640, height: 480 })) });
  const data = new Map(), waits = [], puts = [];
  const env = { REALSIGNAL_QUEUE: { get: async key => JSON.parse(data.get(key) || 'null'), put: async (key, value) => { puts.push(key); data.set(key, value); } } };
  const raw = { channel: '77', lastGoodKey: 'family', candidateItems: [{ identifier: 'races', title: 'Formula One Full Races Collection' }] };
  await f.qualifyIaQueueResponse(Response.json(raw), { iaRepair: true, channel: '77', count: 1, mediaTypes: ['movies'] }, 'https://relay.invalid', { waitUntil: p => waits.push(p) }, env);
  await Promise.all(waits);
  const stored = JSON.parse(data.get('family') || 'null');
  assert.equal(stored?.candidateItems[0].media.sourceProgramCount, 4);
  assert.equal(stored?.candidateItems[0].media.verification, 'transport');
  assert.equal(puts.filter(key => key === 'family').length, 1, 'qualification must not double-write the same KV key');
});

test('broad repaired stations deepen verified collection files behind the hot shelf', async () => {
  const f = relay();
  const data = new Map(), waits = [];
  const env = { REALSIGNAL_QUEUE: {
    get: async key => JSON.parse(data.get(key) || 'null'),
    put: async (key, value) => data.set(key, value),
  } };
  const ctx = { waitUntil: promise => waits.push(Promise.resolve(promise)) };
  const response = await f.qualifyIaQueueResponse(Response.json({
    channel: '10', lastGoodKey: 'family', candidateItems: [], items: [], ready: 0,
  }), {
    iaRepair: true, channel: '10', count: 3, mediaTypes: ['movies'], minRuntimeSeconds: 900,
    diversity: { maxPerFamily: 1 },
  }, 'https://relay.invalid', ctx, env);
  const payload = await response.json();
  assert.equal(payload.ready, 3, 'the foreground response remains a three-program hot shelf');
  for (let cursor = 0; cursor < waits.length; cursor++) await waits[cursor];
  const stored = JSON.parse(data.get('family') || 'null');
  const verifiedDepth = (stored && stored.candidateItems || []).filter(item =>
    item && item.media && item.media.verification === 'transport' && item.media.verifiedAt > 0).length;
  assert.ok(verifiedDepth >= 11,
    `one tune should verify the hot shelf plus a bounded eight-item background batch, got ${verifiedDepth}`);
  assert.equal(payload.items.length, 3, 'deepening must not enlarge or delay the public shelf');
});

test('canary underfill lanes schedule discovery instead of returning an isolated emergency bank', async () => {
  const f = relay({ metadata: { language: 'eng' }, files: Array.from({ length: 4 }, (_, i) => ({ name: 'Formula One Full Race ' + i + '.mp4', length: 5400, width: 640, height: 480 })) });
  const data = new Map(), waits = [], jobs = [];
  const env = { REALSIGNAL_QUEUE: { get: async key => JSON.parse(data.get(key) || 'null'), put: async (key, value) => data.set(key, value) }, IA_HARVEST_QUEUE: { send: async job => jobs.push(job) } };
  const response = await f.worker.fetch(new Request('https://relay.invalid/ia/queue', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ channel: '77', queries: ['mediatype:movies AND title:grandprix'], themeTerms: [], themeMinScore: 0, mediaTypes: ['movies'], count: 3, iaRepair: true }) }), env, { waitUntil: p => waits.push(p) });
  const payload = await response.json();
  await Promise.all(waits);
  assert.equal(response.status, 200);
  assert.match(payload.lastGoodKey || '', /file-1/, JSON.stringify({ source: response.headers.get('X-Afterglow-Source'), jobs: jobs.length }));
  assert.ok(jobs.some(job => job.iaRepair === true && job.channel === '77'));
});

test('a real queued recovery harvest promotes distinct sibling files into the family catalog', async () => {
  const names = Array.from({ length: 12 }, (_, i) => 'S1983E' + (i + 1) + ' - Formula One Full Race ' + i + '.mp4');
  const f = relay({ metadata: { language: 'eng' }, files: names.map(name => ({ name, length: 2400, width: 640, height: 480 })) });
  const data = new Map(), waits = [], jobs = [];
  const env = { REALSIGNAL_QUEUE: { get: async key => JSON.parse(data.get(key) || 'null'), put: async (key, value) => data.set(key, value) }, IA_HARVEST_QUEUE: { send: async job => jobs.push(job) } };
  const ctx = { waitUntil: p => waits.push(p) };
  const response = await f.worker.fetch(new Request('https://relay.invalid/ia/queue', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ channel: '77', queries: ['mediatype:movies AND title:grandprix'], themeTerms: ['formula one'], themeMinScore: 2, mediaTypes: ['movies'], count: 3, iaRepair: true }) }), env, ctx);
  const payload = await response.json();
  await Promise.all(waits);
  await f.worker.queue({ messages: [{ body: jobs.shift(), ack() {}, retry() { assert.fail('harvest should not fail'); } }] }, env, ctx);
  await Promise.all(waits);
  const stored = JSON.parse(data.get(payload.lastGoodKey) || 'null');
  assert.equal(stored.candidateItems.filter(row => names.includes(row.fileName)).length, 12);
  const nextResponse = await f.worker.fetch(new Request('https://relay.invalid/ia/queue', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ channel: '77', queries: ['mediatype:movies AND title:grandprix'], themeTerms: ['formula one'], themeMinScore: 2, mediaTypes: ['movies'], count: 3, iaRepair: true }) }), env, ctx);
  const next = await nextResponse.json();
  assert.equal(next.ready, 3, 'a cold tune must use the deeper verified family, not the small emergency bank');
  assert.ok(next.candidateItems.some(row => row.fileName && row.sourceIdentifier === 'f1-1983-highlights-reviews-grand-prix'), 'the expanded family must reach the cold response too');
});
test('confirmed editorial contamination is rejected without blocking genuine cooking or court TV', () => {
  const f = relay();
  for (const [channel, title, subject] of [
    ['201', 'Office Etiquette', 'secretarial office relations'],
    ['20', 'Judge Roy Bean: Letty Leaves Home', '1956 fictional television western'],
    ['707', 'Christmas Night (1933)', 'Little King cartoon animation'],
    ['19', '6 characters read to Happy Days', 'fan made character reading'],
  ]) assert.equal(f.iaStationQualityGate(channel, { title, subject }), false, channel + ': ' + title);
  assert.equal(f.iaStationQualityGate('201', { title: 'The French Chef with Julia Child', subject: 'cooking food' }), true);
  assert.equal(f.iaStationQualityGate('20', { title: 'Judge Judy episode', subject: 'small claims courtroom television' }), true);
});
test('D1 compaction preserves selected-file qualification instead of erasing duration and geometry', async () => {
  const { compactCatalogItem } = await import(pathToFileURL(path.join(root, 'realsignal_api_v2_worker.js')));
  const record = compactCatalogItem(verified);
  assert.equal(record.duration, 1320); assert.equal(record.aspectRatio, 640 / 480);
  assert.equal(record.width, 640); assert.equal(record.height, 480);
  assert.equal(record.fileName, 'episode.mp4'); assert.equal(record.sourceIdentifier, 'series');
  assert.equal(record.sourceUrl, 'https://archive.org/details/series'); assert.equal(record.language, 'eng');
});
test('canonical manifest does not label portrait or failed media verified', async () => {
  const { normalizeCanonicalItem, canonicalItemAccepted, IA_CANONICAL_PILOT_PROFILES } = await import(pathToFileURL(path.join(root, 'ia_canonical_station.mjs')));
  const profile = IA_CANONICAL_PILOT_PROFILES['classic-tv'];
  const base = { archiveId: 'tv', file: 'episode.mp4', title: 'Leave It to Beaver Full Episode', year: 1960,
    runtimeSeconds: 1320, subject: 'television sitcom episode', mediaUrl: 'https://archive.org/download/tv/episode.mp4' };
  assert.equal(canonicalItemAccepted(normalizeCanonicalItem(base, profile), profile), true);
  assert.equal(normalizeCanonicalItem(base, profile).playability, 'metadata-only');
  const selected = normalizeCanonicalItem({ ...base, file: undefined, mediaUrl: undefined, ...verified, year: 1960 }, profile);
  assert.equal(selected.file, 'episode.mp4');
  assert.equal(selected.media.width, 640);
  assert.equal(selected.media.verification, 'transport');
  assert.equal(canonicalItemAccepted(normalizeCanonicalItem({ ...base, width: 480, height: 640 }, profile), profile), false);
  assert.equal(canonicalItemAccepted(normalizeCanonicalItem({ ...base, playability: 'failed' }, profile), profile), false);
});
test('alternate encodings do not inflate canonical episode depth', async () => {
  const { buildCanonicalManifest, IA_CANONICAL_PILOT_PROFILES } = await import(pathToFileURL(path.join(root, 'ia_canonical_station.mjs')));
  const base = { archiveId: 'beaver', title: 'Leave It to Beaver television sitcom episode', year: 1960, runtimeSeconds: 1320 };
  const manifest = buildCanonicalManifest(IA_CANONICAL_PILOT_PROFILES['classic-tv'], [
    { ...base, file: 'episode.mp4', mediaUrl: 'https://archive.org/download/beaver/episode.mp4' },
    { ...base, file: 'episode_512kb.mp4', mediaUrl: 'https://archive.org/download/beaver/episode_512kb.mp4' },
  ]);
  assert.equal(manifest.catalogDepth, 1);
});

test('IA and H.264 derivatives have the same logical episode identity', async () => {
  const { normalizeIaFileRecord } = await import(pathToFileURL(path.join(root, 'ia_file_contract.js')));
  const key = file => normalizeIaFileRecord({ identifier: 'series::' + file }).logicalId;
  assert.equal(key('Episode 1.ia.mp4'), key('Episode 1.mp4'));
  assert.equal(key('Episode 1_h264.mp4'), key('Episode 1.mp4'));
  assert.notEqual(key('Episode 2.mp4'), key('Episode 1.mp4'));
});

test('Archive hash/original relationships do not inflate collection episode depth', async () => {
  const original = 'Title 1 - Super Bowl X (2023 NFL Network Rebroadcast).mp4';
  const file = (name, extra = {}) => ({name, format:'MPEG4', length:'1800', width:640, height:480, ...extra});
  const f = relay({metadata:{title:'Complete sports collection', language:'eng'},files:[
    file(original,{source:'original',sha1:'eaa862e891787ba54d52b845e8fb201a61f0ba2a',size:'1017282341'}),
    file('Super Bowl X (2023 NFL Network Rebroadcast).ia.mp4',{source:'derivative',original,sha1:'953f9770cf346f8ec0e9a16894278de93550a208',size:'1017282341'}),
    file('Title 1 - Super Bowl X (2023 NFL Network Rebroadcast).ia.mp4',{source:'derivative',original,sha1:'953f9770cf346f8ec0e9a16894278de93550a208',size:'1017282341'}),
    file('Renamed identical copy.mp4',{sha1:'953f9770cf346f8ec0e9a16894278de93550a208',size:'1017282341'}),
    file('Episode 2 Part 1.mp4'),file('Episode 2 Part 2.mp4'),
  ]});
  const rows = await f.expandArchiveContainer({identifier:'sports-collection-fixture',title:'Complete sports collection'},'https://relay.test',{waitUntil(){}},0,0,['movies']);
  assert.equal(rows.length,3,'one complete game and two distinct continuation parts, not six filenames');
  assert.ok(rows.some(row=>row.fileName==='Episode 2 Part 1.mp4'));
  assert.ok(rows.some(row=>row.fileName==='Episode 2 Part 2.mp4'));
  assert.ok(rows.every(row=>decodeURIComponent(new URL(row.media.url).pathname).endsWith('/'+row.fileName)),'identity grouping must never graft one filename onto another media URL');
});

test('the hash-confirmed cached Super Bowl aliases retain one logical program', async () => {
  const {normalizeIaFileRecord}=await import('../ia_file_contract.js');
  const key=(parent,file)=>normalizeIaFileRecord({identifier:parent+'::'+file}).logicalId;
  const movie='Super Bowl X (2023 NFL Network Rebroadcast).ia.mp4';
  assert.equal(key('dvd-transfer-224',movie),key('dvd-transfer-224','Title 1 - '+movie));
  assert.notEqual(key('other-parent',movie),key('other-parent','Title 1 - '+movie),'do not infer equivalence for unreviewed uploads');
  assert.notEqual(key('dvd-transfer-224',movie),key('dvd-transfer-224','Title 2 - Super Bowl Highlights.mp4'));
});

test('ambiguous names, corrupt hashes and original-file cycles cannot merge distinct episodes', () => {
  const groups=relay().archiveEpisodeGroups([
    {name:'Episode 1 Part 1.mp4',title:'Same show',sha1:'a'.repeat(40),size:'100'},
    {name:'Episode 1 Part 2.mp4',title:'Same show',sha1:'a'.repeat(40),size:'200'},
    {name:'Episode 2.mp4',sha1:'not-a-hash',size:'100'},
    {name:'Episode 3.mp4',sha1:'not-a-hash',size:'100'},
    {name:'Episode 4.mp4',source:'derivative',original:'missing-file.mp4'},
    {name:'Episode 5.mp4',source:'derivative',original:'Episode 6.mp4'},
    {name:'Episode 6.mp4',source:'derivative',original:'Episode 5.mp4'},
    {name:'Episode 7 excerpt.mp4',source:'derivative',original:'Episode 8.mp4',length:'900'},
    {name:'Episode 8.mp4',length:'3600'},
  ],'unreviewed-series');
  assert.equal(new Set(groups.values()).size,9);
});

test('collection identity resolves non-playable originals without merging incompatible editions', async () => {
  const file=(name,extra={})=>({name,format:'MPEG4',length:'1800',width:640,height:480,...extra});
  const f=relay({metadata:{title:'Complete episode collection',language:'eng'},files:[
    file('Original master.mkv',{source:'original'}),
    file('Episode Alpha.mp4',{source:'derivative',original:'Original master.mkv'}),
    file('Alternate Alpha.mp4',{source:'derivative',original:'Original master.mkv'}),
    file('Unknown master.mkv',{source:'original',length:''}),
    file('Short edition.mp4',{source:'derivative',original:'Unknown master.mkv',length:'900'}),
    file('Long edition.mp4',{source:'derivative',original:'Unknown master.mkv',length:'3600'}),
    {name:'Poster A.jpg',source:'derivative',original:'Episode Alpha.mp4',sha1:'a'.repeat(40),size:'100'},
    {name:'Poster B.jpg',source:'derivative',original:'Short edition.mp4',sha1:'a'.repeat(40),size:'100'},
  ]});
  const rows=await f.expandArchiveContainer({identifier:'unreviewed-series',title:'Complete episode collection'},'https://relay.test',{waitUntil(){}},0,0,['movies']);
  assert.equal(rows.length,3,'one Alpha encoding plus both distinct-duration editions; artwork cannot bridge programs');
  assert.ok(rows.some(row=>row.fileName==='Short edition.mp4'));
  assert.ok(rows.some(row=>row.fileName==='Long edition.mp4'));
});

test('relay freshness and hydration exclusions share the reviewed cached copy identity', () => {
  const f=relay(),sourceIdentifier='dvd-transfer-224',name='Super Bowl X (2023 NFL Network Rebroadcast).ia.mp4';
  const item=fileName=>({identifier:sourceIdentifier+'::'+fileName,sourceIdentifier,fileName});
  assert.equal(f.iaPlayableIdentity(item(name)),f.iaPlayableIdentity(item('Title 1 - '+name)));
  assert.notEqual(f.iaPlayableIdentity(item(name)),f.iaPlayableIdentity(item('Title 2 - Super Bowl Highlights.mp4')));
});

test('a matching hash on an unknown master cannot bridge conflicting derivative durations in either order', () => {
  const master={name:'Master.mkv',source:'original',sha1:'a'.repeat(40),size:'1000'};
  const long={name:'Long edition.mp4',source:'derivative',original:master.name,length:'3600',sha1:'b'.repeat(40),size:'2000'};
  const short={name:'Short edition.mp4',source:'derivative',original:master.name,length:'900',sha1:master.sha1,size:master.size};
  const f=relay();
  for(const files of [[master,long,short],[master,short,long]]){
    const groups=f.archiveEpisodeGroups(files,'unreviewed-series');
    assert.notEqual(groups.get(long.name),groups.get(short.name),'file order cannot let an unknown runtime connect different known editions');
  }
});

test('strict file shelves are isolated without invalidating legacy cache identities', () => {
  const source = fs.readFileSync(path.join(root, 'afterglow_ais_relay_worker.js'), 'utf8');
  const section = source.slice(source.indexOf('  const fileContract ='), source.indexOf('  const digest = await stableKey(fingerprint);'));
  const policy = source.slice(source.indexOf('const IA_MEASURED_DEPTH_CHANNELS ='), source.indexOf('function iaStrictRecoveryEnabled('));
  const args = { channel: '10', queries: ['tv'], themeTerms: [], denyTerms: [], requiredTitleTerms: [], mediaTypes: ['movies'], themeMinScore: 1, minRuntimeSeconds: 900, diversity: {}, count: 3, rotation: 0, IA_GLOBAL_VIDEO_POLICY_VERSION: 'policy', IA_CATALOG_BUDGET_VERSION: 'budget', stableKey: async value => value };
  const sportsPolicy = source.slice(source.indexOf('function iaSportsChannel('), source.indexOf('function iaSchoolSportsProgram('));
  const run = (body,channel=args.channel) => vm.runInNewContext(policy+sportsPolicy+'\n(async()=>{' + section + ';return {familyFingerprint,fingerprint};})()', { ...args, channel, body });
  return Promise.all([run({}), run({ iaRepair: true }),run({},'65'),run({},'12')]).then(([legacy, strict, measured, unchanged]) => {
    assert.equal(Object.hasOwn(JSON.parse(legacy.familyFingerprint), 'fileContract'), false);
    assert.equal(Object.hasOwn(JSON.parse(legacy.fingerprint), 'fileContract'), false);
    assert.equal(JSON.parse(strict.familyFingerprint).fileContract, 'ia-file-1');
    assert.notEqual(strict.fingerprint, legacy.fingerprint);
    assert.ok(Object.hasOwn(JSON.parse(measured.familyFingerprint),'stationDepthPolicy'),'only the repaired lane gets the targeted cache revision');
    assert.equal(JSON.parse(measured.familyFingerprint).excludeSchoolSports, 1);
    assert.equal(Object.hasOwn(JSON.parse(unchanged.familyFingerprint), 'excludeSchoolSports'), false);
    assert.equal(Object.hasOwn(JSON.parse(unchanged.familyFingerprint),'stationDepthPolicy'),false,'other lane cache identities are unchanged');
  });
});

test('the Two Italian Guys public-access special stays off Halloween Cartoons', async () => {
  const {iaReviewedFileAllowed}=await import('../ia_file_contract.js');
  const item={identifier:'2-italian-guys-halloween::2 Italian Guys Halloween.mp4',media:{url:'https://archive.org/download/2-italian-guys-halloween/2%20Italian%20Guys%20Halloween.mp4'}};
  const gates=[iaReviewedFileAllowed];
  for(const file of ['the_dial_desktop.html','the_dial_mobile.html']){
    const s=fs.readFileSync(file,'utf8'),c={};vm.createContext(c);
    vm.runInContext(s.slice(s.indexOf('function iaReviewedFileAllowed('),s.indexOf('function iaHuntingAllowed(')),c);
    gates.push(c.iaReviewedFileAllowed);
  }
  for(const gate of gates) {
    assert.equal(gate(item,'705'),false);
    assert.equal(gate(item,'708'),true);
  }
});

test('golf and racquet lanes require sport and format evidence on the selected program', async () => {
  const { iaKnownVideoPolicyViolation } = await import('../ia_file_contract.js');
  const { catalogFallbackAllowed } = await import('../realsignal_api_v2_worker.js');
  const { iaStationQualityGate } = relay();
  const cacheContexts = ['the_dial_desktop.html', 'the_dial_mobile.html'].map(file => {
    const source = fs.readFileSync(path.join(root, file), 'utf8'), context = {};
    vm.createContext(context);
    vm.runInContext(source.slice(source.indexOf('function iaKnownVideoPolicyViolation('), source.indexOf('function iaProgramDenyTerms(')), context);
    return context;
  });
  const cases = [
    ['71', '[Home movie: 098670: Florida, 1941, F. W. Heyl]', false],
    ['71', '14-56433 Hermosa on Metropole, LLC v. City of Avalon', false],
    ['71', 'Office Gossip S03E05: Golf Tournament', false],
    ['72', 'Wimbledon Strawberry Festival Documentary', false],
    ['72', 'Everybody Loves Raymond S03E11: The Tennis Match', false],
    ['71', '1993 Ryder Cup Golf Broadcast', true],
    ['71', 'PGA Golf Instruction', true],
    ['72', 'London 2012 Table Tennis Team Gold Medal Match', true],
    ['72', 'Beijing 2008 Badminton Men’s Singles Final', true],
    ['72', 'US Open 2013 Mens Final Rafael Nadal Vs Novak Djokovic', true],
    ['72', '2024 US Open Cup Soccer Final', false],
    ['72', 'Wimbledon 2005 Final Federer vs. Roddick', true],
  ];
  for (const [channel, title, accepted] of cases) {
    const item = { ...verified, title, subject: 'golf tennis racquet sport competition', genreVerified: true, recoveryVerified: true, media: { ...verified.media, runtime: 5400 } };
    assert.equal(iaKnownVideoPolicyViolation(item, { channel }), !accepted, title);
    assert.equal(catalogFallbackAllowed(item, { channel }), accepted, title);
    assert.equal(iaStationQualityGate(channel, item), accepted, title);
    for (const context of cacheContexts) assert.equal(context.iaCachedProgramAllowed({ num: +channel }, item), accepted, title);
  }
});

test('the reviewed Fairway and Racquet Club opening rails mix their program families', () => {
  const { recoverySeeds } = relay();
  const golf = recoverySeeds('71', 0).slice(0, 6).map(row => row.title);
  assert.ok(golf.some(title => /Masters/.test(title)), golf.join(' | '));
  assert.ok(golf.some(title => /Open Championship/.test(title)), golf.join(' | '));
  assert.ok(golf.some(title => /Instruction/.test(title)), golf.join(' | '));
  const racquet = recoverySeeds('72', 0).slice(0, 6).map(row => row.title);
  for (const sport of [/table tennis/i, /badminton/i, /wimbledon|davis cup|serena williams vs/i]) {
    assert.ok(racquet.some(title => sport.test(title)), racquet.join(' | '));
  }
});

test('Regatta and Stock Car Nation serve the balanced verified bank before cold Archive discovery',async()=>{
  for(const [channel,themeTerms,first] of [['75',['regatta','sailing','rowing','swimming','diving','water polo'],'bevcamma-'],['76',['nascar','stock car','dirt track','sprint car','drag racing','arca','nhra'],'1998-arca-']]){
    let searches=0;
    const f=relay({},206,'',async url=>{
      if(/advancedsearch|services\/search/.test(String(url))){searches++;return Response.json({response:{docs:[],numFound:0}});}
      if(/\/metadata\//.test(String(url)))return Response.json({metadata:{},files:[]});
      return new Response('x',{status:206,headers:{'content-type':'video/mp4'}});
    });
    const env={REALSIGNAL_QUEUE:{get:async()=>null,put:async()=>{}},IA_HARVEST_QUEUE:{send:async()=>{}}},pending=[];
    const body={channel,iaRepair:true,count:3,queries:['mediatype:movies AND title:sport'],themeTerms,mediaTypes:['movies']};
    const response=await f.worker.fetch(new Request('https://relay.invalid/ia/queue',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}),env,{waitUntil:p=>pending.push(p)});
    const payload=await response.json();
    assert.equal(response.headers.get('X-Afterglow-Source'),'program-director-strict-recovery',channel);
    assert.equal(payload.ready,3,channel);
    assert.ok(payload.items.some(row=>row.sourceIdentifier.startsWith(first)),channel);
    assert.equal(searches,0,channel);
    await Promise.allSettled(pending);
  }
});
