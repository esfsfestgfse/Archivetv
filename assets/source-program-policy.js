/* Shared Source Suite editorial guard. No I/O, catalog mutation, or viewing history. */
(function(root,factory){var api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.RealSignalSourcePrograms=api;})(typeof window!=='undefined'?window:this,function(){
  'use strict';
  function clean(value){return String(value||'').replace(/<[^>]*>/g,' ').replace(/\bA\.I\./gi,'AI').replace(/[\u2010-\u2015]/g,'-');}
  function synthetic(item){
    if(!item)return false;
    if(item.containsSyntheticMedia===true||item.status&&item.status.containsSyntheticMedia===true)return true;
    // Confirmed on the player: EyeBible's Judith movie carries YouTube's AI
    // disclosure. Match uploader identity, never a passing mention in a story.
    if(String(item.channelId||'')==='UCEKndy_m0UI1TALDsivTDUg'||/^@?eyebible$/i.test(String(item.account||item.channelTitle||'').trim()))return true;
    // Ai Clash Zone's ant movie was also confirmed with the player's AI label.
    // Keep that evidence effective for old catalog rows missing disclosure data.
    if(String(item.channelId||'')==='UCa56NpS_ul3xsCBatFQ7kgA'||/^@?ai\s*clash\s*zone$/i.test(String(item.account||item.channelTitle||'').trim()))return true;
    if([item.id,item.identifier,item.embedUrl,item.url,item.sourceUrl].some(function(value){return /(?:^|[:/=])(?:0yGHkKFFvE0|Sx05wFa494k)(?:[?&#/]|$)/.test(String(value||''));}))return true;
    var title=clean(item.title),description=clean(item.description),ai='(?:AI|artificial intelligence)',made='(?:generated|created|animated|produced|made)',tools='(?:AI|artificial intelligence|Sora|Veo(?:\\s*\\d+(?:\\.\\d+)?)?|Midjourney|Runway|Pika|Kling)',qualifier='(?:(?:entirely|fully|solely|completely|partially|100%)\\s+)*',production=made+'\\s+'+qualifier+'(?:with|using|by)\\s+(?:the\\s+assistance\\s+of\\s+)?'+tools;
    function disclosed(sentence){
      // A negated disclosure is not evidence that the program was generated.
      var value=sentence.trim().replace(/\b(?:no|not|without)\s+(?:any\s+)?AI[-\s]+(?:generated|created|animated|produced|made)(?:\s+content)?\b/gi,'')
        .replace(new RegExp('\\b(?:not|never)\\s+'+qualifier+production+'\\b','gi'),'');
      return new RegExp('\\b(?:this|our|the)\\s+(?:video|film|movie|animation|footage|content)\\s+(?:contains?|includes?)\\s+'+ai+'[-\\s]+'+made+'\\b','i').test(value)
        ||new RegExp('\\b(?:this|our|the)\\s+(?:video|film|movie|animation)\\s+(?:is|was)\\s+(?:created|produced|made)\\s+as\\s+(?:an?\\s+)?(?:cinematic\\s+)?'+ai+'[-\\s]+'+made+'\\b','i').test(value)
        ||new RegExp('(?:^|[|[(])\\s*'+ai+'[-\\s]+'+made+'\\b','i').test(value)
        ||new RegExp('(?:^|\\s[-]\\s)'+qualifier+production+'\\b','i').test(value)
        ||new RegExp('\\bthis\\s+is\\s+(?:an?\\s+)?'+qualifier+ai+'[-\\s]+'+made+'\\b','i').test(value)
        ||new RegExp('\\b(?:this|our|the|all)\\s+(?:video|film|movie|animation|visuals?|images?|footage|content)\\s+(?:(?:is|are|was|were|has|have|been|uses)\\s+)*'+qualifier+'(?:'+ai+'[-\\s]+'+made+'|'+production+')\\b','i').test(value);
    }
    return /(?:^|[|[(—–])\s*AI\s+reconstruction(?:\s*[)\]]|\s*$)/i.test(title)
      ||/\bfull(?:\s+[a-z-]+){0,4}\s+(?:movie|film)\b[^|\n]{0,40}\b(?:4k|uhd)\s+AI\s*$/i.test(title)
      ||disclosed(title)||description.split(/[.!?\n]+/).some(disclosed);
  }
  // Reviewed release identities for these exact public uploads.
  var reviewedNoirWorks = {
    'yt:5r4H3CAMeJg': '1955:bigcombo',
    'yt:PKNXaoVfQhI': '1955:bigcombo',
    'yt:iIkCXF9Y4ow': '1955:bigcombo',
    'pt:vod.newellijay.tv/377d9c33-3f18-407b-aa21-383a1d814df4': '1955:manwiththegoldenarm',
    'yt:zaa6lFN0KaY': '1949:portofnewyork',
    'yt:s7tfQVsxC3Y': '1975:farewellmylovely',
  };
  function reviewedNoirWork(item) {
    var id = item && (item.id || item.identifier);
    return Object.prototype.hasOwnProperty.call(reviewedNoirWorks, id) ? reviewedNoirWorks[id] : '';
  }
  function noirFilmKey(item) {
    var reviewed = reviewedNoirWork(item);
    if (reviewed) return 'noir:' + reviewed;
    var title = clean(item && item.title).trim();
    var credit = title.match(/^(.+?)\s*[([]((?:19|20)\d{2})[)\]]/) ||
      title.match(/^(.+?)\s+(?:-\s+)?((?:19|20)\d{2})(?=\s*(?:[|,-]|$))/);
    var name = (credit ? credit[1] : title.split(/\s*\|\s*|\s+-\s+/)[0])
      .replace(/\b(?:full|complete|feature)[ -]+(?:movie|film)\b.*$/i, '');
    name = name.toLowerCase().replace(/^\s*the\s+/, '').replace(/[^\p{L}\p{N}]/gu, '');
    // Provider year is the upload year. Use a release credit or the known
    // title alias, and leave ambiguous uploads independent.
    var year = Number(item && item.releaseYear || credit && credit[2] || (/^(?:the\s+)?big combo(?:\s*(?:\||-)\s*(?:full (?:film|movie)|(?:classic )?film noir).*)?$/i.test(title) ? 1955 : 0));
    return name.length >= 3 && Number.isInteger(year) && year >= 1900 && year <= new Date().getUTCFullYear()
      ? "noir:" + year + ":" + name : "";
  }
  function withNoirFilmYear(item) {
    var year = Number(noirFilmKey(item).slice(5, 9));
    return year ? { ...item, year: year, releaseYear: year } : { ...item, year: '' };
  }
  function noirFilmAllowed(item) {
    if (!item || Number(item.duration) < 3000 || !Number(item.duration) || item.isLive === true || item.liveBroadcastContent === 'live') return false;
    var title = clean(item.title), opening = clean(item.description).trim().split(/[.!?](?:\s+|$)|\n/)[0];
    if (/\b(?:documentar(?:y|ies)|retrospective|video essay|history of|film noir history|interviews?|analysis|explained|lectures?|commentary|rank(?:ed|ings?)|countdown|top\s+(?:\d+|ten)|clips?|trailers?|teasers?|reaction|recap|fan[ -]?(?:edit|film|made)|shorts|making of|behind the scenes|gameplay|live[ -]?stream|bringing darkness to light|personal journey through film noir)\b/i.test(title)) return false;
    if (/^(?:an?\s+)?documentary\b|\bthis (?:video|film|programme|program) is (?:an?\s+)?documentary\b/i.test(opening)) return false;
    if (reviewedNoirWork(item) || noirFilmKey(item) === 'noir:1955:bigcombo') return true;
    var topic = /\b(?:film[ -]noir|neo[ -]noir|noir (?:movie|film|feature|classic)|detective (?:movie|film)|black and white crime)\b/i;
    var full = /\b(?:full|complete|feature)[ -]+(?:movie|film)\b|\bfull[ -]length\b/i;
    return topic.test([title, item.description, item.tags, item.subject].join(' ')) &&
      (full.test(title) || Boolean(noirFilmKey(item)) && (topic.test(title) || full.test(opening)));
  }
  function noirFilmSeats(items) {
    var seen = new Set();
    return items.filter(function(item) {
      var key = noirFilmKey(item);
      if (!key) return true;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  function noirFilmRecent(items, recent) {
    var ages = new Map(recent.map(function(id, age) { return [id, age]; }));
    items.forEach(function(item) {
      var key = noirFilmKey(item), age = ages.get(String(item.id || item.identifier || ''));
      if (key && age !== undefined) ages.set(key, Math.min(age, ages.get(key) ?? age));
    });
    return ages;
  }
  function archiveWarMirror(item) {
    var filePath = '/8/items/the-last-hunter/The%20Last%20Hunter.mp4';
    if (item?.id !== 'ia-war:the-last-hunter' || item?.provider !== 'Internet Archive' ||
        item?.type !== 'video' || item.url !== 'https://ia903202.us.archive.org' + filePath) return null;
    return { identifier:'the-last-hunter::The Last Hunter.mp4', url:'https://ia803202.us.archive.org' + filePath };
  }
  // NASA's film catalogs link these official embeds. Each public PeerTube mirror
  // identifies the same upload and retains the full NASA film.
  var documentaryPilotRows = [
    {youtubeId:'SgYrj5zJAKQ',title:'Apollo 16: Nothing So Hidden',year:1972,duration:1705,
      peerId:'97c3d401-1358-4c85-b1de-935d77e6d9a1',playlist:'6d65dc08-2825-4d27-a290-c587b4eb62ef'},
    {youtubeId:'DL8Ql0p2qzo',title:'Apollo 17: On the Shoulders of Giants',year:1973,duration:1710,
      peerId:'39627eba-bc8e-4091-a0b7-bbf6f65a272c',playlist:'110dd1b8-c91f-4866-ad55-f82696689c5e'},
    {youtubeId:'xhLkDOEPWzA',title:'Apollo 15: In the Mountains of the Moon',year:1971,duration:1671,
      peerId:'144ae7fb-cae3-4e47-bafe-572095c334e4',playlist:'302174ce-cdf5-436d-b052-fa14444a949e'},
    {youtubeId:'3Wc5ts7m9iE',title:'Apollo 11: The Goddard Connection',year:1989,duration:942,
      credit:'NASA Goddard Space Flight Center',
      peerId:'b32c2edf-48d4-4823-936c-fe63c2638ddb',playlist:'6130ea97-8002-4099-84f0-4808f16ada56'}
  ];
  var documentaryPeer = 'https://peertube.dngr.us';
  function documentaryPilotRow(id) {
    return documentaryPilotRows.find(function(row){return id==='yt:'+row.youtubeId;});
  }
  var documentaryPilot = {
    items:function(){
      return documentaryPilotRows.map(function(row){
        var embed='https://www.youtube-nocookie.com/embed/'+row.youtubeId,credit=row.credit||'NASA Johnson Space Center';
        return {id:'yt:'+row.youtubeId,title:row.title,year:row.year,duration:row.duration,
          description:credit+' spaceflight history documentary. Original English-language NASA film.',
          account:credit,language:'en',aspectRatio:4/3,genreVerified:true,recoveryVerified:true,
          provider:'YouTube',type:'embed',url:embed,embedUrl:embed,embedAllowed:true,
          sourceUrl:'https://www.youtube.com/watch?v='+row.youtubeId,rights:'Standard YouTube license'};
      });
    },
    has:function(id){return !!documentaryPilotRow(id);},
    isCopy:function(item){return documentaryPilotRows.some(function(row){
      return item?.id==='pt:peertube.dngr.us/'+row.peerId;
    });},
    direct:function(item){
      var row=documentaryPilotRow(item?.id);
      if(!row||item.provider!=='YouTube'||item.type!=='embed')return null;
      var official='https://www.youtube-nocookie.com/embed/'+row.youtubeId;
      if(item.url!==official||(item.embedUrl&&item.embedUrl!==official))return null;
      return Object.assign({},item,{provider:'PeerTube',type:'video',embedUrl:'',embedAllowed:false,
        copyId:'pt:peertube.dngr.us/'+row.peerId,meta:Object.assign({},item.meta,{source:'PeerTube'}),
        url:documentaryPeer+'/static/streaming-playlists/hls/'+row.peerId+'/'+row.playlist+'-master.m3u8',
        sourceUrl:documentaryPeer+'/videos/watch/'+row.peerId,
        rights:'Public domain U.S. government work; '+(row.credit||'NASA Johnson Space Center')});
    }
  };
  var okSubtitleLanguage='(?:arabic|ara|arb|ar|farsi|persian|hindi|urdu|turkish|rus(?:sian)?|castellano|latino|spanish|espa[nñ]ol|french|fran[cç]ais|german|deutsch|italian|portugu[eê]s|korean|japanese|mandarin|chinese)';
  var okForeignSubtitleLabel=new RegExp('\\b(?:'+okSubtitleLanguage+'\\s*(?:hard\\s*)?sub(?:s|bed|titles?|titled)?|sub(?:s|bed|titles?|titled)?\\s*(?:in\\s+)?'+okSubtitleLanguage+')\\b','i');
  // Specific provider editions verified in the player or its release metadata.
  var blockedOKEditions = /(?:^|[:/=])(?:4557434915362|6305084476145|6100553960177)(?:[?#&/]|$)/;
  function okEditionAllowed(item) {
    var audio=String(item?.defaultAudioLanguage||'').trim();
    if(audio&&!/^(?:en(?:g|glish)?(?:[-_][a-z0-9]+)*|und|unknown)$/i.test(audio))return false;
    if(item?.okForeignSubtitles===true)return false;
    if([item?.id,item?.identifier,item?.url,item?.embedUrl].some(function(value){
      return blockedOKEditions.test(String(value||''));
    }))return false;
    var title=[item?.title,item?.okReleaseTitle].map(clean).join(' | ').replace(/[._/()-]/g,' ').replace(/\s+/g,' ');
    var notes=clean(item?.description).slice(0,1800).replace(/[._/-]/g,' ').replace(/\s+/g,' ');
    if(/\p{Script=Arabic}/u.test(title)||okForeignSubtitleLabel.test(title)||okForeignSubtitleLabel.test(notes))return false;
    if(/\b(?:hard\s*sub(?:s|bed|titles?|titled)?|hard\s*coded\s+subtitles?|burn(?:ed|t)?\s+in\s+subtitles?|vostfr|subesp|trdub|rudub|rusdub|ardub|arabs?dub|hindidub|my\s*cima)\b/i.test(title)
      || /\[\s*(?:ar|ara|arb|arabic|rus|russian|turkish)\s*\]/i.test(title))return false;
    // Bare DUB credits a dubbed release and provides no English-audio evidence.
    // Ignore only an explicit English-dub marker, including on OK Anime.
    var dubLabels=title.replace(/\b(?:(?:en|eng|english)\s+dub(?:bed)?|dub(?:bed)?\s+(?:en|eng|english))\b/gi,'');
    return !/\b(?:dub|dubbed|dublado|dublaj|dual\s+audio)\b/i.test(dubLabels)
      && !/\b(?:this|the)\s+(?:upload|release|edition|version|copy)\s+(?:is|has|contains)\s+(?:hard\s*coded|burn(?:ed|t)?\s+in|hard\s*sub)/i.test(notes);
  }
  // Match the program itself. Provider tags and credits can contain these
  // channels' broad search words for entirely unrelated reasons.
  var topicConflicts = {
    'public-health-archive': /\b(?:harvests for tomorrow|soil health|crop rotation|the angel of death.{0,20}magic syringe|the mormon war on porn|garbage truck|learn cardiology in one video|please watch this video)\b/i,
    'signal-room': /\b(?:house on telegraph hill|public footpath|window film radio interview|the engineer behind the lens|making of a newspaper|fall asleep|for sleep|sleep documentary|boring history sleep)\b/i,
    'darkroom': /\b(?:ibm 3101|display station keyboard|film photography hacks|old hollywood giants|behind.the.scenes photos of old hollywood|25 historical photos that look fake)\b/i,
    'restoration-row': /\b(?:golden lion tamarin conservation|the book of joel|the repair room.{0,32}christian movie)\b/i,
    'consumer-report': /\b(?:open.source assessment for open education|standardizing corporate open source risk|students as consumers of higher education|a\/v geeks lunch|the internet of things|kinyarwanda version)\b/i,
    'map-room': /\b(?:minecraft|industrial hygiene surveying|surveying the universe|through indian eyes|surveying the landscape.{0,20}panel)\b/i,
    'military-archive': /\b(?:full (?:war action )?movie|war action movie|wartime british naval drama|facts to fall asleep|sleep documentary|fall asleep to history|wartime music|historian reacts|wartime kitchen and garden|wartime farm)\b/i,
    'public-works': /\b(?:conseil municipal|committee meeting|joint standing (?:committee )?on public works|operations markup|machine agency|infrastructure for creative automation|infrastructure de recherche|online infrastructure|civil infrastructure platform|municipal collaboration on open source software|film production as a driver for infrastructure|engineering audiobook)\b/i,
    'sound-lab': /\b(?:demo reel|wikipedia audio article)\b/i,
    'workshop': /\b(?:libocon(?:20\d{2})?|open source seed saving workshop|3d printing workshop\s*[-:–]?\s*parte\s*[12]|marketing plan workshop|press release workshop|tension shifting in groups|solarpunk workshop|ttrpg jam|bullet journal|inkscape|calcolo numerico|feature film|the definitive guide to the film|i designed posters for movies|why i dont film in the workshop)\b/i,
    'newsreel-exchange': /\b(?:the case of julian assange\s*-\s*sub eng|twmt:\s*week ending)\b/i,
    'wild-earth-desk': /\b(?:no man[’']s sky|strain hunters|scholarship.{0,50}info session|wheels across (?:india|australia)|dodge automobiles across africa|a siamese journey|the batanga expedition)\b/i,
    'mission-control': /\b(?:reacts to moon landing deniers|10 most powerful space rocket launch|my blue origin flight to space)\b/i,
    'backroad-journal': /\b(?:standard time talk show|top \d+ vacations that ended in horror|converting the suburbs into an urban\/forest utopia|roadside picnic \(full film\))/i,
    'storm-lab': /\b(?:all weather instrument flight techniques|asmr (?:history|whispering)|davis vantage pro.{0,62}review)\b/i,
    'atomic-age-files': /\bbritain[’']s home front put that light out\b/i,
    'local-signal': /\b(?:conseil municipal|free software activism|open source software in european local governments|showcasing plasma bigscreen|history of early australian public access internet|full christmas (?:rom com|romance) movie|the community iceberg explained|public access limited.{0,48}fantasy horror film)\b/i,
    'rhythm-archives': /\b(?:bestselling country songs|moody blues:\s*videobiography|the other side of pink floyd|jay z in 8.{0,60}review and explanation|the ajrakh story|a sick foundation)\b/i,
    'freedom-stories': /\blast week tonight with john oliver\b/i,
    'black-stage': /\b(?:act\s+(?:[ivx]+|\d+)\s*[-:]?\s*scene\s+(?:[ivx]+|\d+)|raisin in the sun\s+act\s+(?:[ivx]+|\d+)\s*$|fences\s*[-:]\s*act\s+(?:[ivx]+|\d+)|the shawshank redemption play|ralphie may\s*\|\s*big black comedy show)\b/i,
    'invention-files': /\btowards biotechnology design consultancies\b/i,
    'blueprint': /\b(?:software architecture|human microservices|20 years of arc42|inverse conway|agile meets architecture|wardley maps|open software ecosystem|how blender can help)\b/i,
    'flight-deck': /\bhow did dubai become so rich\b/i,
    'animal-care': /\b(?:exploring an abandoned zoo|monkey crime scene|sesame street|the human zoo|cussing out animals at a wildlife rehab center|no mercy in the wild|massive cattle processing factories)\b/i,
    'food-lab': /\b(?:food exports quietly dominating global markets|the economics of eating|fafu.china:\s*integrated fermentation of bioethanol|bombay high court.s own canteen|servsafe manager exam practice test|seed swap in the ozarks)\b/i,
    'language-lab': /\b(?:dopcom creechers|non-negotiable linguistics lesson|how our brain judges people in a split second)\b/i,
    'legal-record': /\b(?:tei source files and the zenodo archive|unfiltered talk with gen z law students)\b/i,
    'textile-archive': /^(?:\[FR\]\s*\[Chobitty\])|\b(?:weaving tides.{0,25}découverte|weaving paths\s*\|\s*english subtitles\s*\|\s*fundaec)\b/i,
    'stage-door': /\b(?:goldberg variations complete.{0,42}with score|never mind the gigwork|full concert.{0,48}capitol theatre|father john misty live at the capitol theatre|built my dream home movie theatre|top \d+ greatest dance routines|live at sydney opera house.{0,24}full concert)\b/i,
    'print-shop': /\b(?:publishing 14000 businesses to openstreetmap|audiodump edition|hope xv.{0,32}the history of leaks|3d animation\s*&\s*3d printing for stop-motion production)\b/i,
    'memory-bank': /\b(?:suitcase murder suspect wrote a memoir|charles manson.s first prison interview|keffe d drove tupac|confessed to tupac shakur.s murder in a memoir|the real papillon escaped prison)\b/i,
    'cartoon-time-machine': /\b(?:the forgotten kingdom\s*\|\s*full movie in english|the valley where memories come alive|toy story treats\s*-\s*4k uhd|ballerina\s*\|\s*leap\s*\|\s*subscribe for more)\b/i,
    'tv-time-machine': /\b(?:the race for space 1959 early space flight history documentary|uss daniel joy at guantanamo bay naval base|uss forrestal & nuclear navy 1956|the legacy of the thresher)\b/i,
    'cooks-table': /\bcolumbo outsmarts suspects\b/i,
    'gearhead-garage': /\basmr car restoration\b/i,
    'green-culture': /\b(?:plant stress and cannabinoid relationships with dr\. monique mchenry|phenohunt masterclass)\b/i,
    'animation-desk': /\b(?:stuff you missed in history class|non farò mai storia dell.animazione in africa|show[ -]?reels?|producing independent global animation films|animation as a therapy during a full-scale war)\b/i,
    'screen-test': /\b(?:men of gloucester.{0,72}fishing industry|desert victory.{0,40}(?:africa|afrika)|their cameras capture an alternate reality)\b/i,
    'classic-sitcom-room': /\b(?:anger management\s*-\s*charlie|reba full episode.{0,150}best comedy moments)\b/i,
    'film-noir-desk': /\bgentleman killer\s*\(1954\)/i,
    'horror-house': /\b(?:little monsters.{0,54}adventures with the monster under the bed|monsters of man\s*\|\s*full movie\s*\|\s*awesome action sci-fi survival)\b/i,
    'western-screen': /\b(?:dead frontier.{0,38}playthrough|deadwater saloon.{0,42}découverte)\b/i,
    'sci-fi-signal': /\b(?:director.s commentary|full audiobook|the science of star trek full documentary|h\.g\. wells\s*\|\s*the father of science fiction|watch the skies.{0,42}documentary|why i love classic sci-fi|classic vs modern science fiction|journey to andromeda.{0,90}space documentary|the universe:.{0,80}black holes|most controversial deaths in sci-fi tv history|(?:top\s+)?\d+ (?:incredible |forgotten |most |lost )?.{0,30}sci[ -]?fi tv shows (?:that|from))\b/i,
    'game-show-archive': /\b(?:guess the pokemon quiz|the fascinating history of game shows|pop the balloon or find love\s*\|\s*with nons miraj)\b|^\[NEW TODAY\]\s+Wheel of Fortune.*\|\s*GameShow US\b/i,
    'variety-hour': /\b(?:doobie or not doobie.{0,44}what.s happening|caffeine academy|viva esoterica variety special)\b/i,
    'travel-reel': /\b(?:(?:time|space|interstellar|alien) travel|debian travels around the world|bigbrotherawards.{0,60}deutsche bahn|standard time talk show)\b/i,
    'family-tv-club': /\b(?:zee cine awards|rimjhim\s*-\s*choti umar bada safar|dr\.?\s*phil show|soap\s*\|\s*s1e1\s+full episode)\b/i,
    'sports-film-room': /\b(?:to fall asleep|history for sleep|one girl gets a chance to change her life)\b/i,
    'jukebox-television': /\[\s*audio\s*\]|\b(?:full band rehearsal|audio-reactive visuals)\b/i,
    'holiday-movie-house': /\b(?:kiff halloween full episode|caillou.s holiday movie)\b/i,
    'holiday-cartoon-club': /\b(?:24 christmas cartoons.{0,60}never see again|tom jarry holiday special|pluto stole christmas.{0,75}epic cartoon world)\b/i,
    'christmas-movie-house': /\b(?:classic christmas cartoons\s+#vintage|tootles the tooting reindeer|the night before christmas\s*\(cartoon(?=\)))\b/i,
    'christmas-cartoon-club': /\b(?:opening to the legend of frosty|frosty the snowman and other christmas cartoons.{0,40}reversed|police minions vs grinch|office romance gets frosty|you.re a mean one, mr grinch.{0,65}\[1 hour(?=\]))\b/i,
    'halloween-movie-house': /\b(?:mother.s monster|she raised a dragon.{0,65}black dragon|cat meme\s*:\s*a halloween movie|movie park germany halloween horror festival|der start des halloween horror festivals|cozy autumn ambience|screen test movie quiz|ultimate halloween horror movie survival guide|pooh.s heffalump halloween movie|monster family 2.{0,55}animated film)\b/i,
    'halloween-cartoon-club': /\b(?:halloween (?:lofi|picnic) with snoopy|peanuts abridged|5 halloween cartoon specials that traumatized)\b/i,
    'field-notes': /\b(?:free software for environmental sciences|foss4g(?:e)?|spectralindices|focus sur l.astrophysique|hacking ecology)\b/i,
  };
  // Verified same-name editions. Year credits on ordinary runs can be episode
  // air years, so only use this list to invalidate a persisted series match.
  var okTVConflictingPremieres = new Map([
    ['tvmaze:1253',[2021]], ['tvmaze:1123',[2016]], ['tvmaze:805',[2023]],
    ['tvmaze:1502',[2015]], ['tvmaze:1490',[2017]], ['tvmaze:1776',[2016,2017]],
    ['tvmaze:40940',[2004]], ['tvmaze:214',[2019]], ['tvmaze:64',[2020]],
  ]);
  function okTVTitleEvidence(value) {
    var title = clean(value).replace(/^\s*\[[^\]]+\]\s*/, '').replace(/[._]+/g, ' ');
    var episode = /\b(?:s(?:eason)?\s*(\d{1,2})\s*e(?:p(?:isode)?)?\s*\d{1,3}|(\d{1,2})\s*x\s*\d{1,3})\b/i.exec(title);
    if (!episode) return { year: 0, season: 0 };
    var prefix = title.slice(0, episode.index);
    var year = /(?:\s|\(|\[)((?:19|20)\d{2})[\s)\]-]*$/.exec(prefix);
    return { year: Number(year?.[1]) || 0, season: Number(episode[1] || episode[2]) || 0 };
  }
  function okTVIdentityAllowed(profileKey,item) {
    var evidence = okTVTitleEvidence(item?.okReleaseTitle || item?.title);
    var series = String(item?.seriesId || '');
    if (okTVConflictingPremieres.get(series)?.includes(evidence.year)) return false;
    // The 2018 documentary has three seasons. Season five belongs to the
    // separately indexed 2003 drama.
    if (series === 'tvmaze:59081' && evidence.season > 3) return false;
    // Seasons 1–5 started in the 1970s. The unsplit TV channel keeps later SNL.
    return profileKey !== 'ok-tv-1970s' || series !== 'tvmaze:361' || evidence.season <= 5;
  }
  function canonicalOKCuratedProgram(item) {
    var family = item?.curatedFamily;
    if (family !== 'wildlife' && family !== 'casefiles') return item;
    var title = clean(item.title).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    var seriesTitle = item.seriesTitle, seriesId = item.seriesId, episode = item.episodeIdentity;
    if (family === 'casefiles') {
      if (/\bthe first 48 presents critical minutes\b/.test(title)) {
        seriesTitle = 'The First 48 Presents Critical Minutes';
        seriesId = 'realsignal-ok:casefiles:thefirst48presentscriticalminutes';
      } else if (/\b(?:homicide hunter american detective|american detective with (?:lt )?joe kenda)\b/.test(title)) {
        seriesTitle = 'Homicide Hunter: American Detective';
        seriesId = 'realsignal-ok:casefiles:homicidehunteramericandetective';
      }
    } else if (seriesId === 'realsignal-ok:wildlife:planetearthii') {
      // BBC's six episodes and one compilation are sometimes catalogued as
      // franchise season 2 or as the seventh episode.
      var renumbered = /\bplanet earth ii s02\s*e(0[1-6])\b.*\bcimala5bta\b/.exec(title);
      if (renumbered) episode = 's01e' + renumbered[1];
      if (/\bworld of wonder\b/.test(title)) episode = 'special-worldofwonder';
    }
    if (seriesId === item.seriesId && episode === item.episodeIdentity) return item;
    var revised = Object.assign({}, item, {seriesId:seriesId, seriesTitle:seriesTitle, episodeIdentity:episode});
    if (item.canonicalProgramKey && episode) revised.canonicalProgramKey = seriesId + ':' + episode;
    return revised;
  }
  // Measured from the selected transfers, in media seconds. The offset is
  // before the earliest audible sample and never removes program content.
  var SOUL_TRAIN_OPENINGS = Object.freeze({
    'SoulTrain-Episode15WithChampaignDeBarge-5141983::Soul Train with Champaign DeBarge.mp4': {start:5.8},
    'soul-train-season-14-episode-15-with-whodini-and-teena-marie::Soul Train - Season 14 - Episode 15 - with Whodini and Teena Marie.mp4': {start:5.3},
    'SoulTrainWithTheFatBoysTheTemptations151985::Soul Train with The Fat Boys The Temptations 1 5 1985.mp4': {start:5.85},
    'soul-train-aired-on-may-19-1979-with-the-gap-band-carrie-lucas-gq::Soul Train - aired on May 19, 1979 - with The Gap Band, Carrie Lucas & GQ.mp4': {start:5.25,audioBeforePicture:true}
  });
  function archiveProgramOpening(channel,fileId) {
    return String(channel) === '927' && Object.hasOwn(SOUL_TRAIN_OPENINGS,fileId) ? SOUL_TRAIN_OPENINGS[fileId] : null;
  }
  function archiveJazzMaster(item) {
    var id = String(item?.identifier || item?.id || '');
    var credit = [item?.title || item?.meta?.title, item?.artist, item?.creator, item?.meta?.creator,
      item?.media?.sourceIdentifier || item?.sourceIdentifier || id.split('::')[0]].filter(Boolean).join(' ').replace(/[._-]+/g, ' ');
    return /\b(?:duke ellington|louis armstrong|count basie|miles davis|john coltrane|thelonious monk|charlie parker|billie holiday|ella fitzgerald|cab calloway|fletcher henderson|art tatum|ma rainey|bessie smith|dizzy gillespie|sarah vaughan|lester young|coleman hawkins|charles mingus|oscar peterson|clifford brown|max roach|art blakey|sonny rollins|erroll garner|benny goodman|stan getz|dave brubeck|nat king cole|earl hines|django reinhardt|sidney bechet|mary lou williams|bud powell|dinah washington|nina simone|chet baker)\b/i.exec(credit)?.[0].toLowerCase() || '';
  }
  function archiveMusicProgramKey(channel,item) {
    if (String(channel) !== '929') return '';
    var id = String(item?.identifier || item?.id || '');
    var source = String(item?.media?.sourceIdentifier || item?.sourceIdentifier || id.split('::')[0]);
    var file = String(item?.media?.fileName || item?.fileName || id.split('::')[1] || '');
    return /^experience_957$/i.test(source) && /\bexperience\b/i.test(file) ? 'archive:78:victor:4905' : '';
  }
  function archiveMusicProgramAllowed(channel,item) {
    var station = String(channel);
    if (!['908','909','912','913','920','922','926','928','929'].includes(station)) return true;
    var id = String(item?.identifier || item?.id || item?.meta?.identifier || '');
    var source = clean(item?.media?.sourceIdentifier || item?.sourceIdentifier || item?.meta?.sourceIdentifier || id.split('::')[0]).replace(/^ia:/i, '').toLowerCase();
    var title = String(item?.title || item?.meta?.title || '').trim();
    var subject = String(item?.subject || item?.subjects || item?.meta?.subject || '');

    var musicText = [title,subject,item?.creator,item?.artist,item?.collection,item?.meta?.creator,item?.meta?.collection,source].filter(Boolean).join(' ').replace(/[_-]+/g,' ');
    if (station === '912') {
      if (/^(?:00-srivalli-voice|001pilotorgrandtheftaudience|002-svoboda-simfoniya-v-proze)$/.test(source) || /\b(?:ths\s*(?:band|banf|mp\s*3)|tennessee high school band|high school marching band|breakcore|castlevania)\b|\b(?:19)?7[0-4]ths\b|брейкор/i.test(musicText)) return false;
      if (/\b(?:marching band|audio[ -]?book|podcast|spoken word|devotional introduction|symphony (?:in prose|muprose)|great gildersleeve)\b/i.test(musicText) || /\b(?:interviews?|video ?games?|sega saturn|playstation|nintendo)\b/i.test(title)) return false;
      return /\b(?:classical (?:music|recording|album|guitar|orchestral)|baroque music|symphon(?:y|ies|ie)|concerto|opera|operatic|adagio|sonata|chamber music|string quartet|piano recital|bach|mozart|beethoven|tchai?kovsky|mahler|prokofiev|schubert|haydn|grieg|h[aä]ndel|vivaldi|debussy|brahms|chopin)\b/i.test(musicText) || /(?:^|[;|,])\s*(?:classical|baroque)\s*(?:[;|,]|$)/i.test(subject) && /\b(?:orchestra|ensemble|piano|violin|cello|recital|soprano|tenor|quartet|78\s*rpm)\b/i.test(musicText);
    }
    if (station === '913') {
      return !/\b(?:drum corps|world championships|marching band|classical guitar|audio[ -]?book|podcast|spoken word)\b/i.test(musicText)
        && /\b(?:traditional pop|pop vocal|vintage pop|popular music|easy listening|beautiful music|standards|vocal jazz|crooners?|torch songs?|american songbook|tin pan alley|cabaret|big band vocals?|sinatra|bing crosby|dean martin|nat king cole|ella fitzgerald|doris day|astrud gilberto|peggy lee|julie london)\b/i.test(musicText);
    }
    if (station === '920') {
      return !/^voices.of.christmas.past.1898.to.1922$/i.test(source) && !/^voices of christmas past\s*[-—·]\s*1898\b/i.test(title)
        && /\b(?:78\s*rpm|georgeblood|shellac|gramophone|victrola|phonograph|edison (?:cylinder|diamond disc))\b/i.test(musicText);
    }
    if (station === '926') {
      var file = String(item?.media?.fileName || item?.fileName || id.split('::')[1] || '').replace(/[._-]+/g,' ');
      if (source === 'afrs-22' || /basic ?music ?library|\bquick as a flash\b|\b(?:game show|quiz show|podcast|music concert)\b/i.test(musicText+' '+file)) return false;
      return /\b(?:radio (?:play|drama|theat(?:er|re)|comedy|suspense|mystery|detective|thriller|western|serial|fiction)|suspense (?:radio|old time radio)|the (?:shadow|whistler|mysterious traveler)|inner sanctum|x minus one|dimension x|quiet please|lights out|mercury theat(?:er|re)|johnny dollar|dragnet|gunsmoke|have gun will travel|jack benny|fibber mcgee|gildersleeve|our miss brooks|duffy.s tavern|the lone ranger|fred allen show|cbs radio workshop|escape (?:radio|old time radio))\b/i.test(musicText);
    }
    if (station === '928') return !/\b(?:interviews?|podcasts?|netlabel|artist tribute|full movie|recorcholis)\b/i.test(musicText)
      && (Boolean(archiveJazzMaster(item)) || /\b(?:1944 esquire all american jazz concert|1947 esquire jazz concert)\b/i.test(musicText));
    if (station === '929') {
      var year = Number(item?.year || item?.releaseYear || item?.meta?.year || 0);
      return !(year > 1925 && year < 2000) && !/\b(?:al jolson old time radio|big band mix recordings 1935|leo reisman victor recordings collection 1929)\b/i.test(musicText)
        && !/^(?:bigbandmixrecordings1935-1945|leoreismanvictorrecordingscollection1929-1933|completepaulwhiteman1931-1937victorrecordings78rpmcollection|al_jolson_otr)$/.test(source);
    }
    if (station === '922' && (/^(?:04-my-phantom-limb|005thebeatcasterteamrussia|007-europe-the-final-countdown|008-cold-war-boogie|01-oasis-dont-go-away|01-aaron-lee-tasjan-12-bar-blues|004-top-100-country-songs-of-2020.*)$/.test(source) || /\b(?:michael gira|delmore brothers|harderstate|country hard battle|cold war boogie|silvester 2027)\b/i.test(musicText) || /^004 top 100 country songs of 2020\b/i.test(title))) return false;
    if (station === '908' || station === '922') {
      if (/^(?:clubdelcountry|087335c5-4510-4be2-afb1-dfd790462ac3|01_20260414_20260414_1755|002-have-love-will-travel-part-1-20140214|002-wwl-new-orleans-la-road-gang-15-september-1998-b)$/.test(source)
        || /^(?:club del country|\d+ - have love will travel)(?:\s*[·—:-]|$)/i.test(title)
        || /^claudia and david\b/i.test(title)
        || /\bdick clark.s (?:national|natural) music (?:surve?y|survery|show)\b/i.test(title)) return false;
      // A global genre category, a place name, or a word in a title does not
      // establish country music. Keep old recordings with explicit genre tags.
      var labels = subject.replace(/\bfolk[\s,]+world[\s,]+(?:&|and)\s*country\b/gi,'');
      var evidence = [title,labels,item?.creator,item?.artist,item?.meta?.creator,item?.media?.sourceTitle,source].filter(Boolean).join(' ').replace(/[_-]+/g,' ');
      if (station === '922' && /\b(?:nachtmix|hardstyle|hardcore techno|dance mix|sound collage)\b/i.test(evidence)) return false;
      return station === '922' && /\b(?:americana|outlaw country|alt country|alternative country|red dirt|nashville sound|modern country|country pop|charley crockett|dolly parton|george strait|reba mcentire|alan jackson|garth brooks|tyler childers|chris stapleton|buddy miller|andrew combs)\b/i.test(evidence)
        || /(?:^|[;,|])\s*country\s*(?:[;,|]|$)/i.test(labels)
        || /\b(?:country (?:music|rock|hoedown|style usa|and western)|bluegrass|honky[ -]tonk|western swing|hillbilly|singing cowboy|cowboy songs?|hank (?:williams|snow|thompson)|loretta lynn|patsy cline|jim reeves|roy acuff|ernest tubb|willie nelson|waylon jennings|george jones|merle haggard|jimmie rodgers|the louvin brothers|the carter family|gene autry|roy rogers|bob wills|johnny cash|freddy fender|marty robbins|bakersfield sound)\b/i.test(evidence.replace(/\bcountry (?:dance|blues)\b/gi,''));
    }
    if (/\bh\.?\s*m\.?\s*s\.?\s*richards\b/i.test(title + ' ' + subject)
      || /^(?:the )?(?:complete |full |audio )?(?:audio bible|bible reading|qur['’]?an\b.*(?:surahs?|recitation|translation|qari))|\b(?:complete|full) qur['’]?an\b/i.test(title)
      || /^(?:ifionlyhadababygrandpiano|00\.firstlovechurchspiritualdeterminants21\.09\.14|00-srivalli-voice|0-beatitudes|000-adhaan-call-to-prayer|001alfaatiha_201403)(?:\.*)$/.test(source)) return false;
    if (/(?:^|[;|,])\s*(?:sermons?|spoken word|podcasts?|audio[ -]?books?|religious broadcasts?|bible (?:studies|study|readings?))\s*(?:[;|,]|$)/i.test(subject)
      || /\b(?:read by|narrated by|audio[ -]?books?|scripture readings?|gospel of (?:matthew|mark|luke|john)|bible (?:studies|study|readings?))\b|^(?:sermon|podcast)\s*[:·—-]/i.test(title)) return false;
    // "Gospel", "Bible", and "spiritual" are also topical tags for speech.
    // Require music evidence beyond those tags, or a credited gospel act.
    var evidence = [title,subject,item?.creator,item?.artist,item?.meta?.creator,item?.media?.sourceTitle,source].filter(Boolean).join(' ').replace(/[_-]+/g,' ');
    return /\b(?:gospel (?:music|songs?|choirs?|concerts?|quartets?|albums?|vocals?|spirituals?|sacred music|sacred songs?)|(?:southern|black|urban|contemporary|country|bluegrass) gospel|sacred (?:music|songs?)|spirituals|hymns?|praise (?:and worship|worship)|worship music|choral|choir)\b/i.test(evidence)
      || /\b(?:mahalia jackson|sister rosetta tharpe|andr[aá][eé] crouch|clara ward|soul stirrers|theophilus sunday|dunamis voices|travis greene|the hoppers|dixie hummingbirds|staple singers|shirley caesar|fisk jubilee singers|(?:bebe|cece) winans|kirk franklin|washington phillips|blackwood brothers|golden gate quartet|edwin hawkins|walter hawkins|mighty clouds of joy|mr\.? m (?:&|and) revelation)\b/i.test(evidence);
  }
  function archiveMusicProgramTitle(channel,item) {
    var title = String(item?.title || item?.meta?.title || '').trim();
    var station = String(channel);
    if (archiveMusicProgramKey(station,item)) return 'Ada Jones · Experience (1906)';
    if ((station !== '903' && station !== '913') || title.includes(' · ')) return title;
    var id = String(item?.identifier || item?.id || '');
    var source = String(item?.sourceIdentifier || item?.media?.sourceIdentifier || id.split('::')[0]).toLowerCase();
    var reviewedConcert = ['red-rodney-ira-sullivan-chicago-jazz-1980-wbez','jay-mc-shann-wbez-1980-chicago-jazz-festival'].includes(source);
    var reviewedAlbum = source === 'the-art-of-charlie-parker-vol.-2-jazztone-j-1017';
    if (station === '913') {
      if (!/^lp_(?:a-swingin-love-affair_|music-to-remember-in-the-mood_)/i.test(source)) return title;
      var vinyl = String(item?.media?.fileName || item?.fileName || id.split('::')[1] || '').split('/').pop();
      var side = /disc\d+side([12])\.(?:flac|mp3)$/i.exec(vinyl)?.[1];
      var song = /^\d{2}\.\d{2}\.\s+(.+)\.(?:flac|mp3)$/i.exec(vinyl)?.[1];
      return side ? title + ' · Side ' + side : song?.trim() ? title + ' · ' + song.trim() : title;
    }
    if (!reviewedConcert && !reviewedAlbum) return title;
    var file = String(item?.media?.fileName || item?.fileName || id.split('::')[1] || '');
    var name = file.split('/').pop();
    var track = reviewedAlbum ? /Jazztone J-1017 Side [AB] - (.+)\.(?:mp3|flac|ogg|m4a)$/i.exec(name)?.[1]
      : /^\d{1,2}[-_ ]+(.+)\.(?:mp3|flac|ogg|m4a)$/i.exec(name)?.[1];
    if (!track || !/[a-z]{2}/i.test(track) || /^(?:unknown|track\b|part\b|untitled)/i.test(track)) return title;
    return title + ' · ' + track.replace(/_/g, ' ').trim();
  }
  function archiveHolidayProgramAllowed(channel,item) {
    var station = String(channel);
    if (!/^70[012456789]$/.test(station)) return true;
    var title = clean(item?.title);
    var id = String(item?.identifier || item?.id || item?.meta?.identifier || '');
    var media = item?.media || item?.meta?.media || {};
    var source = String(media.sourceIdentifier || item?.sourceIdentifier || item?.meta?.sourceIdentifier || id.split('::')[0]);
    var file = String(media.fileName || item?.fileName || item?.meta?.fileName || id.split('::')[1] || '');
    if (!file) {
      try { file = decodeURIComponent(new URL(media.url || item?.url || item?.mediaUrl).pathname.split('/').pop()); }
      catch (_) { /* an unresolved parent can still be checked by title */ }
    }
    var selected = file.split('/').pop().replace(/[._-]+/g, ' ');
    var label = title.replace(/[_-]+/g, ' ') + ' ' + selected;
    if (/\b(?:home movies?|home (?:christmas |thanksgiving )?videos?|video lecture series|fan[ -]+recreations?)\b/i.test(label)) return false;
    if (station === '700' && /^Christmas TV\s*[·—]/i.test(title)) return false;
    if (station === '700' && /\b(?:beverly hillbillies|christmas at the clampetts|jiminy cricket.s christmas|claymation christmas celebration|christmas yule log)\b/i.test(label)) return false;
    if (station === '702' && (/^(?:CNNW|CSPAN[2-3]?|FOXNEWSW|PAKISTANTV|PRESSTV)_\d{8}_/i.test(source)
      || /:\s*(?:CNNW|CSPAN[2-3]?|FOXNEWSW|PAKISTANTV|PRESSTV)\s*:/i.test(title))) return false;
    if (station === '702' && !/\b(?:thanksgiving|turkey day|turkeys away|the mayflower|pilgrims|harvest festival|planes[ ,]+trains[ ,]+and automobiles|suddenly susan.*cold turkey)\b/i.test(label + ' ' + source.replace(/[._-]+/g, ' '))) return false;
    if (station === '704' && /\b(?:1972 traffic santa monica|1989 santa barbara drum circle|ford television theatre.*heart of gold)\b/i.test(label)) return false;
    if (['702','704','705','706'].includes(station) && /\b(?:opening\s*(?:\/|and)\s*closing|only (?:opening|closing) credits)\b/i.test(label)) return false;
    // The Thanksgiving parent also contains a different Garfield special.
    if (station === '706' && /\bgarfield.s thanksgiving\b/i.test(title) && /\b(?:a )?garfield christmas\b/i.test(selected)) return false;
    if (station === '707') {
      if (!/\b(?:christmas|xmas|yuletide|santa claus|santa s|noel)\b/i.test(label + ' ' + source.replace(/[._-]+/g, ' '))) return false;
      if (/\b(?:celebration parade\s*\(rerun\)|sing[ -]along songs|12 days of christmas eve|12 days of giving|james goes buzz buzz)\b/i.test(label)) return false;
    }
    if (station === '708' && (/^Halloween\s*\(?1978\)?\s*$/i.test(title)
      || /\b(?:bar wrestling|halloween class party|panama racing club|national lampoon.s european vacation|the christmas (?:witch|wish)|halloween con la familia addams|trash[ -]o[ -]rama|2017 halloween special remake)\b/i.test(label))) return false;
    // A holiday tape can contain unrelated programs. Its label is not the
    // identity of the child file extracted from it.
    if (station === '709' && /\bblank vhs tape\b/i.test(title) && /\s[·—]\s/.test(title)
      && !/\b(?:thanksgiving|turkey day|turkeys away)\b/i.test(title.split(/\s[·—]\s/).at(-1) + ' ' + selected)) return false;
    return true;
  }
  function archiveHolidayProgramKey(channel,item) {
    if (String(channel) !== '706') return '';
    var runtime = Number(item?.media?.runtime || item?.runtimeSeconds || item?.duration || item?.duration_seconds || item?.runtime);
    if (!(runtime >= 1100 && runtime <= 2100)) return '';
    var title = clean(item?.title).toLowerCase().replace(/[^a-z0-9]+/g, ' ');
    if (/\ba charlie brown thanksgiving\b/.test(title)) return 'archive:tv:peanuts:thanksgiving';
    if (/\bgarfield s thanksgiving\b/.test(title)) return 'archive:tv:garfield:thanksgiving';
    if (/\b(?:charlie brown|this is america)\b.*\bthe mayflower voyagers\b/.test(title)) return 'archive:tv:peanuts:mayflower-voyagers';
    return '';
  }
  function animationDeskProgram(item) {
    var title = clean(item?.title).trim();
    var description = clean(item?.description).trim();
    var opening = description.split(/[.!?](?:\s+|$)|\n/)[0];
    // These exact franchise productions were found in the live catalog.
    if (/^(?:yt:)(?:mGBkOH3mziY|v_36FkiFk7c|yph_MhmaG3M)$/.test(item?.id)) return false;
    if (/\b(?:programme? launch|program launch|lineup reveal|schedule announcement)\b/i.test(title)
      || /\b(?:fan[ -]?(?:made|film|animation|production|project)|animation parod(?:y|ies))\b|#(?:fanfilm|parodyanimation)\b/i.test(description)) return false;
    if (/\b(?:documentary|making of|making an?|behind the scenes|history|lecture|tutorial|how[ -]to|interview|panel|webinar|seminar|conference|explained|video essay|retrospective|show[ -]?reel|fan[ -]?(?:made|film|edit)|parody|reaction|trailer|teaser|shorts)\b/i.test(title)
      || /^(?:an?\s+)?(?:documentary|video essay|tutorial|interview)\b|\bthis (?:is|video is) (?:an?\s+)?(?:documentary|video essay|tutorial)\b/i.test(opening)) return false;
    return /\b(?:animation festival|animation anthology|animation showcase)\b/i.test(title)
      || /\b(?:animated|stop[ -]motion)\b.{0,30}\b(?:feature|full film|full movie|indie masterpiece|anthology)\b/i.test(title)
      || /\b(?:full|feature[ -]length)\b.{0,24}\b(?:animated|animation|stop[ -]motion)\b/i.test(title)
      || /^sita sings the blues\b/i.test(title);
  }

  // Reviewed full-length specials often carry only their release title.
  // Multiple transfers of the same production share a rotation key.
  var christmasEditions = [
    { key:'source:special:1979:rudolph and frostys christmas in july', minimum:5400,
      ids:['yt:04vOiOgbnjo','yt:gYJLCX087mw','yt:om6OYVm3CJk'] },
    { key:'source:special:1998:rudolph the red nosed reindeer', minimum:4500,
      ids:['yt:6BgmlAoAd7M','yt:SqQeHVpx08w','yt:WxB4ufNf2yg'] },
    { key:'source:special:1976:frostys winter wonderland', minimum:1320,
      ids:['yt:DbD1jPxV0PA'] },
    { key:'source:special:1968:the little drummer boy', minimum:1440,
      ids:['yt:RpltAtG6DHQ'] },
    { key:'source:special:2001:rudolph and the island of misfit toys', minimum:4200,
      ids:['yt:TMnk3WEzK48'] },
    { key:'source:special:collection:christmas cartoons from the 1980s', minimum:10800,
      ids:['yt:ixCCEp2wr0o'] },
  ];
  function christmasEdition(item) {
    return item?.provider === 'YouTube' && christmasEditions.find(function(edition) {
      return edition.ids.includes(item.id) && Number(item.duration) >= edition.minimum;
    });
  }
  function completeCartoonCatalog(profileKey, payload, recent) {
    if (profileKey !== 'animation-desk' && profileKey !== 'christmas-cartoon-club') return false;
    if (payload?.source !== 'd1-source-catalog' || payload.hydrating || !(payload.unseenCatalogItems > 0)) return false;
    var seen = new Set(recent), supplied = new Set();
    for (var row of payload.candidateItems || []) {
      if (!row?.id || seen.has(row.id)) continue;
      var key = sourceProgram(profileKey, row).sourceProgramKey || row.id;
      if (!seen.has(key)) supplied.add(key);
    }
    return supplied.size >= payload.unseenCatalogItems;
  }

  // Browser first-picture samples are a tie-breaker within the unseen pool.
  // They never grant admission or displace a title from the catalog.
  var fastCartoons = new Set([
    'yt:8mQk4dtQx8w','yt:__HCP6g4woU','yt:DY2gyADL2Eg','yt:e8TcXaOxHwk','yt:xCyuRH6VKMM',
    'yt:gYJLCX087mw','yt:om6OYVm3CJk','yt:6BgmlAoAd7M','yt:SqQeHVpx08w','yt:WxB4ufNf2yg',
    'yt:DbD1jPxV0PA','yt:TMnk3WEzK48',
  ]);
  function cartoonNext(state, currentId, recent) {
    var items = state.items, pending = state.pendingId;
    var current = items.find(function(item) { return item.id === currentId; });
    var skipped = state.nextSkipped || [];
    // Tuning back while an opening was still pending is a pass, never a play.
    if (!currentId && pending) skipped = [pending].concat(skipped);
    var seen = sourceProgramAges(items, recent), passed = sourceProgramAges(items, skipped);
    var first = -1, retry = -1, oldest = -1, retryAge = -1, oldestAge = -1;
    var start = (Number(state.cursor) || 0) + (currentId ? 1 : 0);
    for (var step = 0; step < items.length; step++) {
      var index = (start + step) % items.length, item = items[index];
      if (!item.id || item.id === currentId || item.sourceProgramKey && item.sourceProgramKey === current?.sourceProgramKey) continue;
      var key = item.sourceProgramKey || item.id;
      if (seen.has(key)) {
        if (seen.get(key) > oldestAge) { oldest = index; oldestAge = seen.get(key); }
      } else if (passed.has(key)) {
        if (passed.get(key) > retryAge) { retry = index; retryAge = passed.get(key); }
      } else {
        if (fastCartoons.has(item.id)) return index;
        if (first < 0) first = index;
      }
    }
    if (first >= 0) return first;
    if (retry >= 0) return retry;
    return state.catalogExhausted === true ? oldest : -1;
  }

  function sourceProgramRotation(profileKey) {
    return /^(?:movie-house|modern-free-cinema|indie-feature-house|horror-house|western-screen|black-stage|(?:holiday|christmas|halloween)-(?:movie-house|cartoon-club))$/.test(profileKey);
  }

  // Release credits checked against the distributor or the festival program.
  var verifiedSourceFilmYears = {
    'yt:1LwP9kuZeQ8': 2020, // Ten Thirty-One Pictures, One of the Good Ones.
    'yt:CvCaI4v8qOk': 2019, // SXSW and 1091 Pictures, Pink Wall.
    'yt:gRet96jLR8o': 2015, // SXSW world premiere, Lamb.
  };

  function sourceProgram(profileKey, item) {
    if (!item || !sourceProgramRotation(profileKey)) return item;
    if (profileKey === 'christmas-cartoon-club') {
      var edition = christmasEdition(item);
      if (edition) return { ...item, sourceProgramKey: edition.key };
    }
    var title = clean(item.title).trim();
    if (profileKey === 'black-stage') {
      // Both uploads are the Bill Duke television production. Other companies
      // and performances of the same script have independent histories.
      return /^(?:yt:jzfgwxENvLk|yt:WZzAxAzcGzM)$/.test(item.id)
        ? { ...item, sourceProgramKey: 'source:stage:1989:a-raisin-in-the-sun' } : item;
    }
    var isCartoon = /-cartoon-club$/.test(profileKey);
    var yearCredit = title.match(/[([]((?:19|20)\d{2})[)\]]/)
      || title.match(/(?:\s|[|,])((?:19|20)\d{2})(?=\s*(?:[|,)]|$|(?:full (?:movie|film|special)|(?:4k|1080p|hd)\b)))/i);
    var verifiedYear = verifiedSourceFilmYears[item.id];
    var year = Number(verifiedYear || item.releaseYear || yearCredit?.[1]);
    if (!Number.isInteger(year) || year < 1900 || year > new Date().getUTCFullYear()) year = 0;
    var name = title.split(/\s*\|\s*|\s+-\s+/)[0]
      .replace(/\s*[([]\s*(?:19|20)\d{2}.*$/i, '')
      .replace(/\s*(?:[([])?\b(?:full|complete|feature)[ -]+(?:movie|film|special)\b.*$/i, '')
      .replace(/\s+(?:19|20)\d{2}(?=\s|$).*$/, '')
      .replace(/\b(?:4k|1080p|720p|uhd|hd)(?:\s+restoration)?\s*$/i, '')
      .replace(/&/g, ' and ').replace(/['’]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    var episodic = isCartoon && /\b(?:episode|season|part|s\d+e\d+)\b/i.test(title);
    var part = title.match(/\bpart\s+(\d+)\s+of\s+\d+\b/i);
    var key = year && name.length >= 3 && !episodic ? 'source:' + (isCartoon ? 'special' : 'film') + ':' + year + ':' + name + (part ? ':part:' + part[1] : '') : '';
    // Preserve the original title for metadata checks, while correcting the
    // on-air year in titles whose distributor supplied a different date.
    var label = verifiedYear && yearCredit && Number(yearCredit[1]) !== year
      ? item.title.replace(yearCredit[1], String(year)) : item.title;
    var result = isCartoon ? item : { ...item, title: label, year: year || '', ...(year ? { releaseYear: year } : {}) };
    return key ? { ...result, sourceProgramKey: key } : result;
  }

  function sourceProgramAges(items, ids) {
    var ages = new Map(ids.map(function(id, age) { return [id, age]; }));
    items.forEach(function(item) {
      var key = item.sourceProgramKey, age = ages.get(item.id);
      if (key && age !== undefined) ages.set(key, Math.min(age, ages.get(key) ?? age));
    });
    return ages;
  }

  function sourceProgramSeats(items) {
    var seen = new Set();
    return items.filter(function(item) {
      var key = item.sourceProgramKey || item.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function sourceProgramNext(items, currentId, recent, skipped, start, exhausted) {
    var current = items.find(function(item) { return item.id === currentId; });
    var previous = current || items.find(function(item) { return item.id === recent[0]; });
    var lastYear = Number(previous?.releaseYear) || 0;
    var seen = sourceProgramAges(items, recent), skippedIds = new Set(skipped);
    var oldest = -1, oldestAge = -1, first = -1;
    for (var step = 0; step < items.length; step++) {
      var index = (start + step) % items.length, item = items[index], id = item.id, key = item.sourceProgramKey;
      if (!id || id === currentId || key && key === current?.sourceProgramKey) continue;
      var age = seen.get(key) ?? seen.get(id);
      if (age === undefined) {
        if (skippedIds.has(id)) continue;
        if (first < 0) first = index;
        if (!lastYear || item.releaseYear && Math.floor(item.releaseYear / 10) !== Math.floor(lastYear / 10)) return index;
      } else if (age > oldestAge) {
        oldest = index;
        oldestAge = age;
      }
    }
    return first >= 0 ? first : exhausted ? oldest : -1;
  }

  function allow(profileKey,item){
    if (/^ok-tv-(?:channel|(?:19|20)\d0s)$/.test(profileKey) && !okTVIdentityAllowed(profileKey,item)) return false;
    if (profileKey === 'ok-gearhead-channel' && /^\s*(?:\[[^\]]+\]\s*)?top[ ._-]+gear[ ._:-]+france\b/i.test(clean(item?.okReleaseTitle || item?.title))) return false;
    if (/^ok-/.test(String(profileKey||'')) && !item?.musicVerified && !okEditionAllowed(item)) return false;
    if (profileKey === "film-noir-desk" && !noirFilmAllowed(item)) return false;
    // These retired Archive files stalled at startup. Their replacements keep the film identities.
    if(profileKey==='ia-war-movies'){
      var archiveUrl=String(item&&item.url||'');
      if(/\/(?:download|items)\/what-price-glory-1926\//i.test(archiveUrl) ||
        /^https:\/\/(?:www\.)?archive\.org\/download\/the-last-hunter\//i.test(archiveUrl))return false;
    }
    if(!/^(?:ok|vimeo)-/.test(String(profileKey||''))){
      if(synthetic(item))return false;
      // A podcast named in the program title is its format. A companion
      // podcast link in a later description/footer is not that evidence.
      var formatTitle=clean(item&&item.title);
      // Explicit no-picture editions are audio formats even when the provider
      // reports a landscape video track. Recheck retained catalogs and guides.
      var pictureTitle=formatTitle.replace(/\b(?:no|not|without)\s+(?:an?\s+)?(?:black[ -]?screen|blank[ -]?screen|screen[ -]?off|audio[ -]+only)\b/gi,'');
      var pictureParts=pictureTitle.split(/\s+-\s+|[|()[\]]/);
      if(pictureParts.some(function(part){
        var subject=/^(?:(?:why|how|what|when)\b|(?:the\s+)?(?:history|science|story)\s+of\b|(?:a\s+)?documentary\s+(?:about|on)\b)/i.test(part.trim())&&/\bdocumentary\b/i.test(formatTitle);
        if(/\b(?:screen[ -]?off|no[ -]+(?:video|picture)|audio[ -]+only)\b/i.test(part))return true;
        return /\b(?:black[ -]?screen|blank[ -]?screen)\b/i.test(part)&&!subject;
      }))return false;
      var podcastSubject=/\b(?:history of|documentary (?:about|on)|rise of)\s+(?:pod\s?casts?|vodcasts?)\b/i.test(formatTitle)
        && /\bdocumentary\b/i.test([formatTitle,item&&item.description].join(' '));
      if(/\b(?:pod\s?casts?|vodcasts?)\b/i.test(formatTitle)&&!podcastSubject)return false;
      // Program self-identification belongs to the opening sentence. Later
      // companion-podcast promotions must not veto a real documentary.
      var introduction=clean(item&&item.description).trim().split(/[.!?](?:\s+|$)|\n/)[0];
      if(/\bthis podcast (?:releases?|is|covers?|features?|explores?|discusses?)\b|\bin this episode of\b[^.!?\n]{0,100}\bpodcast\b/i.test(introduction))return false;
      // Spoken-language metadata takes precedence over title/description locale.
      var language=String(item&&(item.defaultAudioLanguage||item.language||item.defaultLanguage)||'').trim();
      if(language&&!/^en(?:[-_]|$)/i.test(language))return false;
      // Official player checked: German speech-derived captions, no alternate
      // audio selector. Its English subtitles/metadata are not English audio.
      if([item&&item.id,item&&item.identifier,item&&item.sourceUrl,item&&item.embedUrl].some(function(value){return /(?:^|[:/=])c5PIN8CRSzs(?:[?&#/]|$)/.test(String(value||''));}))return false;
      // Reviewed uploads: Bin Bole Bol exposes Hindi speech captions with no
      // English audio track. The competition upload's English ASR label does
      // not verify an English performance; hold that exact item for review.
      // This is not a publisher/country ban or a provider-failure cooldown.
      if([item&&item.id,item&&item.identifier,item&&item.sourceUrl,item&&item.embedUrl].some(function(value){return /(?:^|[:/=])(?:SpSsy62IImo|ggG8Jn0r7ks)(?:[?&#/]|$)/.test(String(value||''));}))return false;
      // Old normalized PeerTube rows lost language. These three were checked
      // against the original provider; future rows retain the declared code.
      if(/^(?:pt:indymotion\.fr\/)(?:2f2b99fa-3fe2-4141-8520-14296e580125|bf85b376-fad9-41df-b97f-f9453743d0d9|db41bbcc-fb64-4526-92c1-520756c638fd)$/.test(String(item&&item.id||'')))return false;
    }
    var title=String(item&&item.title||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
    if(Object.prototype.hasOwnProperty.call(topicConflicts,profileKey)&&topicConflicts[profileKey].test(title))return false;
    if(profileKey==='animation-desk')return animationDeskProgram(item);
    if(profileKey==='christmas-cartoon-club' && /\b(?:movie roast|hungarian full movie|instrumental track|strangest secrets|lost media)\b/i.test(title))return false;
    if(/^(?:holiday|christmas|halloween)-(?:movie-house|cartoon-club)$/.test(profileKey)
      &&/\b(?:full|complete)\s+(?:album|soundtrack)\b/i.test(title))return false;
    if(/^(?:documentary-desk|rail-archive|ocean-desk|blueprint|food-lab)$/.test(profileKey)
      &&/\b(?:fall asleep|history for sleep|sleep history)\b/i.test(title))return false;
    if(/^(?:language-lab|legal-record|earth-lab|textile-archive|gearhead-garage)$/.test(profileKey)
      &&/\b(?:to fall asleep|for sleep|sleep documentary|sleep story|bedtime history)\b/i.test(title))return false;
    if(profileKey==='comedy-circuit'){
      // A performer in the subject or description does not establish the program's format.
      if(/\bat:\s*debconf(?:\d{2,4})?\b/i.test(introduction)
        || /\b(?:documentary|biograph(?:y|ical)|retrospective|video essay|behind the scenes|history of (?:stand[ -]*up|comedy)|the story behind|interview(?: with)?)\b/i.test(title))return false;
      var performance=/\b(?:stand[ -]*up|sketch (?:comedy|show)|comedy (?:sketch(?:es)?|special|set|show|monologue)|(?:improv|improvised|improvisational) comedy|roast battle)\b/i;
      var fullSet=/\b(?:full|complete)\s+(?:special|show|set|performance)\b/i;
      var venue=/\bcomedy club\b/i;
      return performance.test(title)
        || fullSet.test(title)&&performance.test([item&&item.account,introduction].join(' '))
        || venue.test(title)&&/\b(?:performance|live at|full show)\b/i.test(title)
        || /\bcomedian\b/i.test(title)&&/\blive performance\b/i.test(title);
    }
    // A sitcom/cast retrospective is not a home-project or craft program.
    // Keep this title-format rule local; garden/project history remains valid.
    if(profileKey==='comfort-television'&&/\b(?:cast\s*[:|-]?\s*then\s+(?:and|&)\s+now|where\s+are\s+they\s+now|who(?:['’]s|\s+is)\s+still\s+alive)\b/i.test(title))return false;
    if(profileKey==='comfort-television'&&/\b(?:new yankee workshop|norm abram)\b/i.test(title)
      &&/\b(?:what happened to|the real reason|officially ended|(?:really|suddenly) ended|finally (?:admits|revealed)|tells the truth)\b/i.test(title))return false;
    if(profileKey==='garden-ledger'){
      var gardenIdentity=[title,item&&item.account,item&&item.channelTitle].join(' ');
      var gardenOpening=clean(item&&item.description).trim().split(/[.!?](?:\s+|$)|\n/)[0];
      if(/^(?:an?\s+)?(?:gardening\s+|garden\s+|horticulture\s+)?podcast\b|^(?:an?\s+)?political (?:commentary|debate)\b|\b(?:this|our)\s+(?:full\s+)?(?:program|programme|episode|video)\s+is\s+(?:an?\s+)?(?:how[ -]+to\s+)?(?:tutorial|political commentary|commentary)\b/i.test(gardenOpening))return false;
      if(/\b(?:podcasts?|commentary|political|politics|debate|livestock|animal husbandry|horse meat|horsemeat|horse slaughter|meat processing|tractor|hunting|fishing)\b|farm needs animals/i.test(title))return false;
      if(/guerrilla gardening/i.test(title)&&/corbett|episode\s*299/i.test([gardenIdentity,item&&item.description,item&&item.sourceUrl].join(' ')))return false;
      if(!/\b(?:gardening|gardeners?|horticulture|botanical|permaculture|greenhouse|vegetable|pollinator|compost)\b|garden (?:tour|design|restoration)|food forest|plant cultivation|growing a greener world|gardensmart/i.test(gardenIdentity))return false;
    }
    if(profileKey==='restoration-row'){
      // Restoring objects and buildings is the programme subject. Software,
      // medical restoration and upload-restoration credits are different uses.
      var restorationTitle=clean(title);
      if(/\b(?:software game|software restoration|software preservation|sight restoration|restor(?:ing|ation of) (?:eyesight|vision)|eye banks?|organ donations?|team presentations?|conference talks?|keynote|seminars?|webinars?)\b/i.test(restorationTitle)
        || /\bhome movies?\b.{0,100}\brestoration by\b/i.test(restorationTitle))return false;
    }
    if(profileKey==='game-show-archive'&&/\b(?:timelapse|gameplay|walkthrough|longplay|speedrun|final fantasy|ffxiv|fan festival)\b/i.test(title))return false;
    if(profileKey==='documentary-desk'&&/\bdeep dive\s*:\s*(?:ep\.?|episode)\s*\d+/i.test(title))return false;
    if(!/^(?:cartoon-time-machine|(?:holiday|christmas|halloween)-cartoon-club)$/.test(String(profileKey||'')))return true;
    if(!title)return false;
    var opening=clean(item&&item.description).trim().split(/[.!?](?:\s+|$)|\n/)[0];
    if(/\b(?:my first video essay|watch adults talk about cartoons)\b/i.test(opening)
      ||/\bthis is not an official (?:movie|film)\s*[.!]/i.test(clean(item&&item.description)))return false;
    if(/\b(?:minecraft animation|speedpaint|shady market of public domain)\b|^it came from public domain[!:]/i.test(title))return false;
    if(/\b(?:ambience|ambient|fireplace|relaxing jazz|sleep music)\b|\bdeep dive\s*[!:]/i.test(title))return false;
    if(/\b(?:gameplay|walkthrough|longplay|speedrun|let['’]?s play|(?:guess|name)\s+(?:the\s+)?(?:cartoon\s+)?theme\s+song|theme\s+song\s+(?:quiz|challenge)|the life and times of public domain vhs)\b/i.test(title))return false;
    // Match the video's editorial framing, not account/description boilerplate.
    // "Just the Facts (Full Episode)" is not the same as "Facts About [show]".
    return !/\b(?:facts?\s+(?:about|you)|things\s+you\s+(?:didn['’]?t|never)\s+know|trivia|rankings?|ranked|countdown|top\s+(?:\d+|ten)|video\s+essay|analysis|explained|explored|retrospective|history\s+of|what\s+happened\s+to|why\s+you\s+should|reviews?|reactions?|animation\s+(?:history|tutorial)|made\s+in\s+blender)\b/i.test(title);
  }
  function warFilmProfile(key) {
    return /^(?:ok|youtube|ia)-war-movies$/.test(String(key || ''));
  }
  function balanceWarFilmEras(items) {
    var eras = [[], [], [], []], unknown = [];
    items.forEach(function(item) {
      var year = Number(item.year);
      if (!Number.isInteger(year) || year < 1900) { unknown.push(item); return; }
      var era = year >= 2000 ? 0 : year >= 1980 ? 2 : year >= 1939 ? 1 : 3;
      eras[era].push(item);
    });
    var balanced = [], depth = Math.max.apply(null, eras.map(function(era) { return era.length; }));
    for (var index = 0; index < depth; index++) {
      eras.forEach(function(era) { if (index < era.length) balanced.push(era[index]); });
    }
    return balanced.concat(unknown);
  }
  return {allow:allow, okTVTitleEvidence:okTVTitleEvidence, okTVIdentityAllowed:okTVIdentityAllowed, canonicalOKCuratedProgram:canonicalOKCuratedProgram, archiveMusicProgramAllowed:archiveMusicProgramAllowed, archiveMusicProgramTitle:archiveMusicProgramTitle, archiveJazzMaster:archiveJazzMaster, archiveMusicProgramKey:archiveMusicProgramKey, archiveProgramOpening:archiveProgramOpening, archiveHolidayProgramAllowed:archiveHolidayProgramAllowed, archiveHolidayProgramKey:archiveHolidayProgramKey, warFilmProfile:warFilmProfile, balanceWarFilmEras:balanceWarFilmEras, archiveWarMirror:archiveWarMirror, documentaryPilot:documentaryPilot,
    sourceProgram:sourceProgram, sourceProgramRotation:sourceProgramRotation, sourceProgramAges:sourceProgramAges, sourceProgramSeats:sourceProgramSeats, sourceProgramNext:sourceProgramNext,
    christmasEdition:christmasEdition, cartoonNext:cartoonNext, completeCartoonCatalog:completeCartoonCatalog,
    noirFilmKey:noirFilmKey, noirFilmSeats:noirFilmSeats, noirFilmRecent:noirFilmRecent, withNoirFilmYear:withNoirFilmYear};
});
