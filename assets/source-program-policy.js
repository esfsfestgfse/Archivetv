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
    'yt:-MQO_SWiJ0k': '1953:bluegardenia',
    'yt:1HrMID5Sm_0': '2022:marlowe',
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
  var ridgeSource = 'hacksaw.-ridge.-2016.1080-p.-remux.-bluray.-shafilm';
  function archiveWarMirror(item) {
    // The generic redirect missed the player deadline. Only race the exact
    // same file, including on dials that retained the original download URL.
    // A collection has many siblings. Derive the fallback from this exact
    // verified media path, never the parent item's default movie.
    if (item?.provider === 'Internet Archive' && item.type === 'video' && /^ia-war:/.test(item.id) &&
        item.id !== 'ia-war:the-last-hunter' && item.id !== 'ia-war:' + ridgeSource) {
      var match = /^https:\/\/(?:ia|dn)\d+\.us\.archive\.org\/\d+\/items\/([\w.-]+)\/([^?#]+)$/.exec(item.url);
      if (!match || item.sourceUrl !== 'https://archive.org/details/' + match[1]) return null;
      // The reserved secondary is terminal. Do not redirect it back to the primary.
      if (item.url.startsWith('https://ia800106.us.archive.org/21/items/AlansCC1/')) return null;
      // Standalone records use their Archive ID, except this replacement print.
      var sourceId = item.id === 'ia-war:what-price-glory-1926' ? 'what-price-glory-fox-film-corporation-1926' : item.id.slice(7);
      if (!item.id.startsWith('ia-war:film-') && sourceId !== match[1]) return null;
      try {
        // The download redirect for this collection can return the stalled
        // primary itself. Race its verified second host, preserving every
        // path byte (several filenames contain double spaces).
        return { identifier:match[1] + '::' + decodeURIComponent(match[2]),
          url:item.url.startsWith('https://ia600106.us.archive.org/21/items/AlansCC1/')
            ? item.url.replace('https://ia600106.', 'https://ia800106.')
            : 'https://archive.org/download/' + match[1] + '/' + match[2], preferPrimary:true };
      } catch (_) { return null; }
    }
    var source = ridgeSource;
    if (item?.id === 'ia-war:' + source && item.provider === 'Internet Archive' && item.type === 'video') {
      var file = 'Hacksaw.Ridge.2016.1080P.Remux.Bluray.Shafilm.mp4';
      var download = 'https://archive.org/download/' + source + '/' + file;
      var direct = 'https://dn800309.us.archive.org/0/items/' + source + '/' + file;
      if (item.url !== download && item.url !== direct) return null;
      return { identifier:source + '::' + file, url:item.url === direct ? download : direct };
    }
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
  // Exact derivatives only. Measured black/silent openings (seconds),
  // with at least 150 ms left before the earlier of picture or sound.
  var RERUN_OPENINGS = Object.freeze({
    "allo-allo::01 - Allo Allo S1E00 - The British Are Coming [Pilot].mp4": {start:1.85}, // 2.33 / 2.03
    "allo-allo::02 - Allo Allo S1E01 - The Fallen Madonna.mp4": {start:1.85}, // 2.70 / 2.02
    "miss-marple-1984-92::Agatha Christie's Miss Marple (1984 - 92)/01 The Body in the Library (1984)/S01Ep01 The Body in the Library (Part One).mp4": {start:1.9}, // 2.09 / 2.12
    'Shogun_Miniseries::Shogun 1.mp4': {start:0.7}, // 0.88 / 1.16
    'mulaney-season-1-tv-show-2014-mkv::Mulaney - S01E01 - Pilot.mp4': {start:1.05}, // 1.25 / 1.27
    'mulaney-season-1-tv-show-2014-mkv::Mulaney - S01E02 - The Doula.mp4': {start:1.15}, // 1.42 / 1.37
    'pride-and-prejudice-1995-miniseries::Pride.and.Prejudice.1995.S01E01.720p.BluRay.x264-GalaxyTV.mp4': {start:1.95} // 2.17 / 3.08
  });
  function archiveProgramOpening(channel,fileId) {
    if (String(channel) === '11' && Object.hasOwn(RERUN_OPENINGS,fileId)) return RERUN_OPENINGS[fileId];
    // This cut opens with a black musical overture. Start just before the first fade.
    if (String(channel) === '624' && fileId === 'the-sand-pebbles-1966::The Sand Pebbles (1966)/The Sand Pebbles - 1966.mp4') {
      return {start:146, audioBeforePicture:true};
    }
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
  // Reviewed publisher editions. Each row is the YouTube ID, runtime in seconds,
  // measured aspect ratio and guide title.
  var cartoonPublishers = {
    'animation-desk': [
      ["UCIfjjMYDs98SfjJv-MTa4LA", "Anne of Green Gables Kids", [
        ["HYr3j8Emy4s",4845,1.779,"Anne: Journey to Green Gables"],
      ]],
      ["UCFe57hUldf3jWklSRCuztgg", "Babar - Official", [
        ["oZhNEaKeI4U",1341,1.333,"Babar: Witch's Potion"],
      ]],
      ["UCE_0zvmu1pMYZAgqyjW6qsQ", "Bigtime - Free Movies", [
        ["wbF2TgQqsAw",4561,1.779,"The Adventures of Peanut and Pig"],
      ]],
      ["UCG6RbiJb4kgJnb7RKMYXhfg", "Boxoffice | ANIMATION | Full Movies", [
        ["bVhnyjXEza0",5589,1.779,"Bao's Adventures"],
      ]],
      ["UC-DdSQXU9tHT4TKQTEznO-g", "Boxoffice | FAMILY | Full Movies", [
        ["gLBPW0sBB6k",5363,1.779,"Run, Tiger Run!"],
        ["yc6qh4QfbV4",4562,1.779,"Frutopia"],
        ["DZo-8yMaEiA",6406,1.779,"Dalia and the Red Book"],
        ["AYS8-NmHcCI",5050,1.779,"Rise of the Little Insect"],
      ]],
      ["UCw7SNYrYei7F5ttQO3o-rpA", "Disney Channel Animation", [
        ["9_BC9KMNkV8",1761,1.779,"Amphibia: The Hardest Thing"],
        ["sHc_V5ZBY-g",1324,1.779,"DuckTales: Daytrip of Doom!"],
        ["o2E2wLm_LlY",1263,1.779,"Gravity Falls: Tourist Trapped"],
        ["Jt4CsE-gmyQ",1293,1.779,"Gravity Falls: The Deep End"],
      ]],
      ["UCBdEoMbVbs-ZhCgSF_0WXqA", "Enchanted Tales™", [
        ["xIGEh71Zq7M",2912,1.779,"Beauty and the Beast"],
      ]],
      ["UC_0MvcH2bm30rYZGuknfAvA", "Evolutionary Films", [
        ["_6T-xl5Mi7w",5306,1.779,"Riki Rhino"],
      ]],
      ["UC8QHP53g0hSaxJkjI-BV5fg", "Exploration Films", [
        ["BeW0L3qJhvI",5392,1.779,"North: Hans Christian Andersen's The Snow Queen"],
      ]],
      ["UCvRI1Nyvj9pAyHPzX7AviWQ", "Family Central", [
        ["NLfEVPutquk",2790,1.779,"Cinderella"],
        ["Ydk-EnUbpIQ",4703,1.779,"Izzie's Way Home"],
      ]],
      ["UCZyANF9Qqf8bec1HcrNRrvw", "FFF Wholesome | Uplifting & Positive Free Films", [
        ["jnI7m3V0oms",4705,1.779,"Sir Billi, Guardian of the Highlands"],
      ]],
      ["UCoTKGA3yCCAo-CR1Llz3esg", "FilmRise Kids", [
        ["2e7t_jUt8sY",3413,1.333,"The Secret of Anastasia"],
        ["M2qh_snZ7lk",2980,1.333,"The Secret of Mulan"],
      ]],
      ["UC8IHAQMuiJdY6ALuhG7iU8Q", "FilmRise Movies", [
        ["tf7sVfOjWYU",5130,1.779,"Khumba"],
      ]],
      ["UCBmgiPm4j50Z9zNTsUmb9Xw", "Garfield & Friends", [
        ["E8rxENJE5xU",1433,1.333,"Garfield & Friends: Peace and Quiet"],
        ["3xjxD5AqIxg",1425,1.333,"Garfield & Friends: The Great Getaway"],
        ["IKCI14npw6U",1432,1.333,"Garfield & Friends: Box O' Fun"],
        ["WyYxfxEM7Tc",1433,1.333,"Garfield & Friends: Fraidy Cat"],
        ["bHDt5lb1cUU",1389,1.333,"Garfield & Friends: Lemon Aid"],
      ]],
      ["UCm5WcNWIrPNAkcWfVhOtE_A", "Golden Classics by EverGlow Entertainment", [
        ["Z0hNBJlVvXI",4106,1.333,"The Snow Queen"],
      ]],
      ["UCI-lg_sDdzBtYKVpebqasIA", "Inspector Gadget - WildBrain", [
        ["rJKht7IY-Xg",1349,1.779,"Inspector Gadget: The Infiltration"],
        ["euWrpl2y3Mo",1328,1.779,"Inspector Gadget: Monster Lake"],
        ["UqTzJpTwFFc",1349,1.779,"Inspector Gadget: Funny Money"],
        ["vOz3FwTTHfQ",1348,1.778,"Inspector Gadget: Movie Set"],
        ["2ybOh_bpVZ4",1350,1.778,"Inspector Gadget: Smeldorado"],
      ]],
      ["UCRSjrFCIdhEv_5Sz-h2mUEA", "MovieSphere Family - Full Movies", [
        ["x3L3akHhkRA",5672,1.779,"Tarzan"],
      ]],
      ["UCrNnk0wFBnCS1awGjq_ijGQ", "PBS KIDS", [
        ["6DHRzt48mmg",1608,1.778,"Arthur: Mr. Ratburn and the Special Someone / The Feud"],
        ["gYn1Em-4CQ4",1609,1.778,"Arthur: Blabbermouth / All Grown Up"],
        ["4ETDmav5CmQ",908,1.779,"Arthur: Muffy Misses Out"],
        ["ZwO5_ZnqXxY",913,1.778,"Arthur: Arthur's Numbers Nightmare"],
        ["L--qJaTUBzA",1432,1.778,"Clifford the Big Red Dog: Towel Team Go! / Puppy Preschool"],
        ["Mt4srJxjMsw",1432,1.775,"Clifford the Big Red Dog: Walkin' In a Clifford Wonderland / Bye Bye, Big Bluey!"],
        ["YiUPaJiI1BY",1432,1.778,"Clifford the Big Red Dog: Things That Go Bump / Sherlock Bones"],
        ["J6NCneLtMgg",1432,1.775,"Clifford the Big Red Dog: The Halloween Costume Crisis / Clifford's Howl-o-ween!"],
        ["XSrxAlngLGs",1610,1.778,"Cyberchase: Sustainable by Design"],
        ["SAiBCFAKY-o",1585,1.778,"Cyberchase: Living in Disharmony"],
        ["VVJlBsZbeE8",1538,1.778,"Cyberchase: Trees, Please"],
        ["AHlgFH1QO68",1611,1.778,"Cyberchase: A Berry Special Mother's Day"],
        ["SXdUCQ10mRE",1568,1.778,"Cyberchase: Clean-Up on Isle 8"],
        ["Tfsj20nS-GU",1519,1.778,"Let's Go Luna!: Old School / Yankee Doodle Andy"],
        ["lbSxz3B4ypo",1519,1.778,"Let's Go Luna!: She is the Moon of Moons / Beats of Beijing"],
        ["OPfr2cGGAHU",1518,1.778,"Let's Go Luna!: You Can't Move The Moon / Lizardzilla!"],
        ["wbLRQVEwVaY",1520,1.778,"Let's Go Luna!: Elementary My Dear Watsons / Way Down In London Town"],
        ["nlxQTHwSakM",1519,1.778,"Let's Go Luna!: D’Orsay Day / Honey in Paris"],
        ["q5VXb9oeXK4",1429,1.778,"Let's Go Luna!: Blue Orleans / Bonjour, Au Revoir, Adios"],
        ["O6bqD9fHBSM",1519,1.778,"Let's Go Luna!: Guitar to Sitar / Spring has Sprung"],
        ["D6Y8FNsvwf0",3411,1.778,"Curious George: A Halloween Boo Fest"],
        ["Xp3H_erhPMU",1457,1.778,"Nature Cat: Nature Dance Party / Bad Dog Bart Junior"],
        ["9XyaqwFyeek",1446,1.778,"Nature Cat: Spring Hunter 3000/The Case of the Missing Moon"],
        ["eJ6hS2OB1w0",3210,1.778,"Nature Cat: The Nature-tastic Four Movie!"],
        ["Vz-_yROohPI",1447,1.778,"Nature Cat: Happy Halentine’s Day / The Groundhog Way"],
        ["N4OhLZ_pTag",1537,1.778,"Nature Cat: The Bumblebee Queen/Tree Love"],
        ["Y3QrtPhNcyo",1447,1.778,"Nature Cat: Tally Ho! A Volcano! / No Rest For The Squeeky"],
        ["8AwZgAZqNag",3212,1.778,"Nature Cat MOVIE: Nature Cat’s Nature Movie Special Extraordinaire"],
        ["hb8G7Um9prM",1591,1.778,"Ready Jet Go!: Jet's First Halloween Parts 1 & 2"],
        ["0i_FGHo6jt4",3425,1.778,"Elinor Wonders Why: A Wonderful Journey"],
        ["FR8l_CkKAgc",1534,1.778,"Elinor Wonders Why: The Science of Staying Warm / The Seed of an Idea"],
        ["knpbWLIgHaU",1431,1.778,"Elinor Wonders Why: Adventure in Moose Mountain"],
        ["aPphdm_i00A",1496,1.778,"Elinor Wonders Why: Bird Song / No Need to Shout"],
        ["vpP_LsaEYpo",1534,1.775,"Elinor Wonders Why: The Town Picnic / The Amazing Expandable Clubhouse"],
        ["Rq0V-E2C3-8",1430,1.778,"Elinor Wonders Why: Mother's Day/Tricks of the Jade"],
        ["7SNAEQVbnPM",1431,1.778,"Elinor Wonders Why: The Festival of the Moon"],
        ["MJvGkX7rR1o",3049,1.778,"Molly of Denali: Wise Raven and Old Crow"],
        ["VOAtLR3d8RE",1553,1.778,"Molly of Denali: Seal Dance/Snowboarding Qyah Style"],
        ["58mEKQkc93c",1565,1.778,"Molly of Denali: Puppy Palooza Part 1 & 2"],
        ["XWDHBrkYsgA",1567,1.778,"Molly of Denali: Berry Itchy Day/Herring Eggs or Bust"],
      ]],
      ["UCTJVG4j7embib_4K4vm-iIw", "Retro Rerun", [
        ["owPKQ3-o0ko",1262,1.779,"6teen: Episode 1"],
        ["2XXdKVtTEYI",1262,1.779,"6teen: Episode 43"],
        ["Bqd88avWKv8",1261,1.779,"6teen: Episode 18"],
        ["Qbb-019gK80",1262,1.779,"6teen: Episode 85"],
        ["fS5f0fbgdvc",1306,1.779,"Tales from the Cryptkeeper: Episode 1"],
        ["NoteFXaMLlU",1307,1.779,"Tales from the Cryptkeeper: Episode 3"],
        ["MSmiyVH_j9Q",1306,1.779,"Tales from the Cryptkeeper: Episode 2"],
        ["QxEMhZ5tUlQ",1305,1.778,"Tales from the Cryptkeeper: Episode 13"],
        ["3xCYiQXBm2Q",1305,1.778,"Tales from the Cryptkeeper: Episode 20"],
        ["rDFnLzvtXVQ",1305,1.778,"Tales from the Cryptkeeper: Episode 19"],
        ["6BQX67Yof5w",1304,1.779,"Tales from the Cryptkeeper: Episode 26"],
        ["gctCU8Tbrv4",1306,1.778,"Tales from the Cryptkeeper: Episode 8"],
      ]],
      ["UCpHaAKu74UHvcYCi2g_PvBQ", "Shout! Studios", [
        ["MdMhe5BEw_w",5392,1.779,"A Monster in Paris"],
        ["QrnXZgFYMbk",5445,1.779,"Cats"],
        ["-N_OsCn4lww",5328,1.779,"Swift"],
        ["K_H5APFGGvM",5527,1.779,"Ginger's Tale"],
        ["01Yb_kC4Glg",4919,1.779,"Quackerz"],
        ["jmb4R2F-6UI",4923,1.779,"Vic the Viking and the Magic Sword"],
        ["h7Piwq21Yoc",5509,1.779,"Spark: A Space Tail"],
        ["Awsn9yLF6ic",5064,1.779,"AINBO: Spirit of the Amazon"],
        ["e3EtgCCBjJ8",4838,1.779,"The Little Alien"],
        ["sXuXuVoQrJ0",4829,1.779,"Dreambuilders"],
        ["ginVeOgYhF0",5840,1.779,"The Jungle Bunch"],
      ]],
      ["UCQeaaygt1I71F15PMa4QTZA", "Sonic The Hedgehog - WildBrain", [
        ["1M7QU3Pw2AY",1269,1.779,"Adventures of Sonic the Hedgehog: Pseudo Sonic"],
        ["Hodl39duLN8",1313,1.779,"Sonic the Hedgehog: Sonic and Sally"],
        ["x-Z_q-yZ7Ko",1269,1.779,"Adventures of Sonic the Hedgehog: Lovesick Sonic"],
        ["VuXL96q2Tkk",1273,1.779,"Adventures of Sonic the Hedgehog: Super Special Sonic Search and Smash Squad"],
        ["sVt3Z1Rx2eU",1268,1.778,"Adventures of Sonic the Hedgehog: Spaceman Sonic"],
        ["StEbugAQgIA",1271,1.779,"Adventures of Sonic the Hedgehog: Magnificent Sonic"],
      ]],
      ["UCURCSaXYhIsnsiK-jFFZg3w", "Strawberry Shortcake - WildBrain", [
        ["1f4nhhq4VOU",2580,1.778,"Meet Strawberry Shortcake"],
      ]],
      ["UCDMaQBqZgKqzSmdBzORas3w", "Studio100 GIRLS", [
        ["Wbcnfdt74ks",4602,1.778,"Heidi"],
      ]],
      ["UCi7STzPDqcOvmjm7-bEsvDg", "The Magic School Bus", [
        ["dBgW3totsIQ",1496,1.779,"The Magic School Bus: Getting Energized"],
        ["mCBNFuWgwU0",1497,1.779,"The Magic School Bus: Works Out"],
        ["XueopDICfKA",1497,1.779,"The Magic School Bus: Sees Stars"],
        ["eET9BNpTmWk",1495,1.779,"The Magic School Bus: Shows and Tells"],
      ]],
      ["UCcJT_hEkkQ03NAzp_6NEBiw", "Treehouse Direct", [
        ["2ynbC24fUB0",1400,1.333,"Babar: School Days"],
        ["yiM8Xlu8cDc",1396,1.333,"Babar: All Player Out"],
        ["84ixynI8njU",1400,1.333,"Babar: The Intruder"],
        ["pfRK8Vn-XuI",1394,1.333,"Babar's First Step"],
        ["CKG8KXSiehs",1398,1.333,"Babar: The Elephant Express"],
        ["MzXV0avlgOQ",1397,1.333,"Babar's Triumph"],
      ]],
      ["UCVPQQtEV26rzNdNlMbXE-Qw", "Viva Kids Films", [
        ["XFDVlJ2cvs4",5112,1.779,"Harvie & the Magic Museum"],
        ["PW-gKFGQgNY",4531,1.857,"Rabbit School: Guardians of the Golden Egg"],
        ["g54pInKVfsg",5165,1.779,"My Freaky Family"],
        ["hsHGpEhYOE4",5527,1.779,"Back to the Sea"],
        ["LEf82C-WWr0",5090,1.779,"Hitpig!"],
        ["QRxgJ2G78aY",5183,1.779,"Elli & Her Monster Team"],
        ["Hx93Q_BJyEg",5062,1.779,"Alien High"],
        ["shCEDXlqe2w",5467,1.779,"Night of the Zoopocalypse"],
        ["E7sUYWVD8Fw",5432,1.779,"Epic Tales"],
        ["60an7LVUQY0",5562,1.779,"Monster Family"],
        ["4S0slvwwFmw",4715,1.779,"Luis & the Aliens"],
        ["tzX3PaupM7Y",6154,1.779,"Monster Family 2"],
        ["4thRvGyZGk8",5696,1.779,"100% Wolf"],
        ["xnxWGVYVbwc",4493,1.779,"The Princess and the Dragon"],
        ["w-M9skumzfw",4481,1.779,"Two Tails"],
        ["2kIODRt_UA0",4736,1.779,"Turu the Wacky Hen"],
        ["UpUs0G3Ct8w",5055,1.779,"The Ogglies: Welcome to Smelliville"],
      ]],
      ["UCnfXrqwaKL1swpwLcyrObcQ", "WildBrain Family Cinema", [
        ["duFsNHWuQI8",4668,1.778,"Spookiz: The Movie"],
        ["81SbCR6p3Z0",4121,1.333,"The Secret Garden (1994)"],
      ]],
      ["UCUVnfQaEmCIhFZC5d_JniyQ", "WildBrain Hero Tower", [
        ["35oGfiMCSIU",1321,1.779,"Adventures of Sonic the Hedgehog: Musta Been a Beautiful Baby"],
        ["VRRNzWyRNVw",1271,1.779,"Adventures of Sonic the Hedgehog: Untouchable Sonic"],
        ["wJKNaPYdiAs",1327,1.363,"Adventures of Sonic the Hedgehog: Subterranean Sonic"],
        ["f1W6XzbsIW4",1320,1.361,"Adventures of Sonic the Hedgehog: Grounder the Genius"],
      ]],
      ["UCrHPqtgUlQo15ReAe-dzJwQ", "WildBrain North Pole", [
        ["bImglNhqjCA",1273,1.778,"Adventures of Sonic the Hedgehog: Sonic Breakout"],
      ]],
    ],
    'christmas-cartoon-club': [
      ["UCG6RbiJb4kgJnb7RKMYXhfg", "Boxoffice | ANIMATION | Full Movies", [
        ["wkjy5zC_JJU",5749,1.779,"Crazy Pets"],
      ]],
      ["UC4yQCVlLhTmOqX5kUkAGr0g", "Caillou - WildBrain", [
        ["Re0m4vI92T8",4364,1.779,"Caillou's Holiday Movie"],
      ]],
      ["UCw7SNYrYei7F5ttQO3o-rpA", "Disney Channel Animation", [
        ["v0NfMEPsgM8",1381,1.778,"Phineas and Ferb: Holiday Special"],
        ["qAmijhkUUwo",1398,1.779,"Big City Greens: Forever Christmas / Skate Expectations"],
        ["F49JQPo5W7A",1413,1.775,"Big City Greens: Green Christmas"],
        ["WBoWBI_sYvc",1475,1.779,"Prep & Landing: The Snowball Protocol"],
      ]],
      ["UCNcdbMyA59zE-Vk668bKWOg", "Disney Jr.", [
        ["6Qb2ooHQFB0",1442,1.779,"Little Einsteins: The Christmas Wish"],
        ["cC03A0OgMuA",1485,1.779,"Mickey Mouse Clubhouse: Mickey Saves Santa"],
        ["_pCkDjU5hbU",1414,1.779,"SuperKitties: Merry Mousemas"],
      ]],
      ["UC7Gf2tZ8coTX2ckTPgn62iQ", "Disney Kids", [
        ["yGuQLvdzRiE",3952,1.779,"Mickey's Once Upon a Christmas"],
        ["dTM-eT5HICI",1542,1.779,"Mickey's Christmas Carol"],
      ]],
      ["UCSAi9j3EHr0kAeFEAPGTjiQ", "DLT Entertainment LTD", [
        ["UW1zl46gGJg",2812,1.333,"Animated Classics: A Christmas Carol"],
      ]],
      ["UCBdEoMbVbs-ZhCgSF_0WXqA", "Enchanted Tales™", [
        ["PTYOkmeiRj0",3083,1.779,"The Christmas Elves"],
      ]],
      ["UC8QHP53g0hSaxJkjI-BV5fg", "Exploration Films", [
        ["s51ne_Pis-I",1389,1.779,"Christopher the Christmas Tree"],
        ["RKiVq-rb9QY",2099,1.779,"Hermie: A Fruitcake Christmas"],
      ]],
      ["UCvRI1Nyvj9pAyHPzX7AviWQ", "Family Central", [
        ["7yQVCdIFICk",1691,1.779,"On Angel Wings"],
        ["OHLXw7OyvF4",4815,1.779,"The Nutcracker Sweet"],
        ["dPR0uaRZhBw",4862,1.778,"Finding Santa: A Christmas Adventure"],
      ]],
      ["UCi_iKv5NXxFbplYn6KXiXRw", "FamilyTime", [
        ["5jeoTsltwNE",2565,1.363,"The Christmas Tree"],
      ]],
      ["UC8IHAQMuiJdY6ALuhG7iU8Q", "FilmRise Movies", [
        ["OakUVmbZdnM",2750,1.333,"Santa and the Three Bears"],
      ]],
      ["UCBmgiPm4j50Z9zNTsUmb9Xw", "Garfield & Friends", [
        ["TbL-uxd4ZVw",1415,1.5,"A Garfield Christmas Special"],
      ]],
      ["UCI-lg_sDdzBtYKVpebqasIA", "Inspector Gadget - WildBrain", [
        ["jcyAd9dphE4",1391,1.778,"Inspector Gadget Saves Christmas"],
      ]],
      ["UCWV0Qgo4Yz7E5_oNF4VJ6Rg", "Masters of the Universe: He-Man & She-Ra", [
        ["pJgeO2wL8zE",2665,1.25,"He-Man & She-Ra: A Christmas Special"],
      ]],
      ["UCrNnk0wFBnCS1awGjq_ijGQ", "PBS KIDS", [
        ["KjQ_u2T7-CE",3294,1.779,"Arthur's Perfect Christmas"],
        ["4dWkU1v1jR4",2869,1.779,"Wild Kratts: A Creature Christmas"],
        ["DVA4rAD52i0",3438,1.779,"Curious George: A Very Monkey Christmas"],
        ["rS6EjuG6gTY",3236,1.779,"Nature Cat: A Nature Carol"],
        ["H2avDFWhV9o",1548,1.779,"Super Why!: 'Twas the Night Before Christmas"],
        ["38YPODkV3ck",1520,1.779,"Rosie's Rules: Rosie's Christmas in Mexico"],
        ["5fJDUViNvcM",1646,1.779,"WordWorld: The Christmas Star / A Christmas Present for Dog"],
        ["uzCNiIv9ouI",2749,1.779,"Let's Go Luna!: Luna's Christmas Around the World"],
        ["TtoYbMahhag",1405,1.779,"Weather Hunters: Christmas in Africa"],
        ["NI5RQSwxxyA",1519,1.778,"Pinkalicious & Peterrific: Gingerbread House / Christmas Tree Trouble"],
        ["xzmVaDZpi3Y",1639,1.778,"Peg + Cat: The Christmas Problem"],
        ["skT2XXn9sXs",1596,1.778,"Ready Jet Go!: Holidays in Boxwood Terrace"],
      ]],
      ["UCTJVG4j7embib_4K4vm-iIw", "Retro Rerun", [
        ["cghPiXQr434",1295,1.779,"6teen: Deck the Mall"],
        ["pn4UHlZ-mR0",1295,1.778,"6teen: In a Retail Wonderland"],
        ["ihit8VQn9D0",1295,1.779,"6teen: How the Rent-a-Cop Stole Christmas"],
        ["og2TaEOAYp0",1422,1.779,"A Cosmic Christmas"],
      ]],
      ["UCpHaAKu74UHvcYCi2g_PvBQ", "Shout! Studios", [
        ["R1ECB6I_Orc",4575,1.779,"Niko 2: Little Brother, Big Trouble"],
      ]],
      ["UCQeaaygt1I71F15PMa4QTZA", "Sonic The Hedgehog - WildBrain", [
        ["K11Ie81myMQ",1240,1.333,"Sonic Christmas Blast"],
      ]],
      ["UCgDFVgTnw_W5DftgN2NQApQ", "THE GARFIELD SHOW OFFICIAL 🇺🇸", [
        ["-1BKIEhr4jo",1397,1.779,"The Garfield Show: Garfield Wishes You a Merry Christmas"],
      ]],
      ["UCi7STzPDqcOvmjm7-bEsvDg", "The Magic School Bus", [
        ["ZVwhNEufR3s",1497,1.778,"The Magic School Bus: Holiday Special"],
      ]],
      ["UCO7rp36D0HAMq8BkxEzsuWQ", "The Raccoons", [
        ["ErqTowlNDtI",1428,1.779,"The Christmas Raccoons"],
      ]],
      ["UCeY4C8Sbx8B4bIyREPSvORQ", "The Smurfs • Official Channel!", [
        ["8cZzK28LSig",1269,1.779,"The Smurfs: Baby's First Christmas"],
        ["iDYXVPVvcFY",1386,1.779,"The Smurfs' Christmas"],
      ]],
      ["UCcJT_hEkkQ03NAzp_6NEBiw", "Treehouse Direct", [
        ["iEEwyS71vJY",1476,1.333,"Babar and Father Christmas"],
        ["lLuZXsLSpIU",3167,1.333,"Franklin's Magic Christmas"],
        ["MRpg3Y-NS_8",1415,1.333,"Max & Ruby: Grandma's Present"],
        ["IYiBocle7Ug",1416,1.772,"Max & Ruby: Ruby's Perfect Christmas Tree"],
        ["PEoMIKd7M48",1415,1.333,"Max & Ruby: Max's Christmas"],
        ["HIFvsM7anmE",1449,1.333,"Rolie Polie Olie: Snowie / Jingle Jangle Day's Eve"],
        ["2A503X99v68",1384,1.333,"The Backyardigans: The Action Elves Save Christmas Eve"],
        ["_Q7blaNJ2BQ",1411,1.779,"Little Charmers: A Charming Christmas"],
      ]],
      ["UC9X5Cb72t8fQuUPl8RnMAsA", "WildBrain Family Fun House", [
        ["bw8lpXfgh8Q",4016,1.333,"Charles Dickens' A Christmas Carol (1997)"],
      ]],
    ],
  };

  // The browser and Worker use the same edition identity, including when D1
  // has an older title for an upload. The table adds to normal discovery.
  var cartoonEditions = new Map();
  for (var [station, publishers] of Object.entries(cartoonPublishers)) {
    for (var [channelId, account, works] of publishers) {
      for (var [videoId, seconds, ratio, label] of works) {
        var series = label.match(/^(?:Arthur|Clifford the Big Red Dog|Cyberchase|Let's Go Luna|Nature Cat|Elinor Wonders Why|Molly of Denali|6teen|Babar|The Smurfs|Max & Ruby|Inspector Gadget|Garfield & Friends|Big City Greens|Gravity Falls|The Magic School Bus|Tales from the Cryptkeeper|Monster Family|(?:Adventures of )?Sonic the Hedgehog)\b/i);
        cartoonEditions.set('yt:' + videoId, {
          station, videoId, channelId, account, seconds, ratio, label,
          seriesTitle:series ? series[0].replace(/^Adventures of /,'') : '',
          key:cartoonKey(label)
        });
      }
    }
  }

  function reviewedCartoon(profileKey, item) {
    var edition = cartoonEditions.get(item?.id);
    if (!edition || edition.station !== profileKey || item.provider !== 'YouTube') return null;
    var url = 'https://www.youtube-nocookie.com/embed/' + edition.videoId;
    if (item.embedAllowed === false || item.channelId && item.channelId !== edition.channelId
      || (item.embedUrl || item.url) !== url || item.url && item.url !== url
      || !(Math.abs(Number(item.duration) - edition.seconds) <= 3)) return null;
    return edition;
  }

  // A publisher is a discovery anchor, never sufficient evidence on its own.
  // Recognize the episode numbers used by Retro Rerun across title changes.
  function cartoonEpisode(profileKey, item) {
    if (item?.provider !== 'YouTube' || !item.channelId || !item.title || item.duration < 900
        || !Object.prototype.hasOwnProperty.call(cartoonPublishers,profileKey)
        || !cartoonPublishers[profileKey].some(function(row){ return row[0] === item.channelId; })) return null;
    var title = clean(item.title).trim();
    if (/\b(?:promo|shorts?|trailer|preview|parody|audio only|clip|reaction|review|tutorial|fan[ -]?(?:made|film|edit)|behind the scenes|podcast|explained|compilation|marathon|recap|interview|commentary|songs?|sing[ -]?along|music video|how[ -]to|making of|live[ -]?action)\b/i.test(title)) return null;
    if (profileKey === 'christmas-cartoon-club') {
      if (!/\b(?:christmas|santa claus|santa's|santa’s|merry mousemas)\b/i.test(title)
          || !/\b(?:full (?:episode|special|movie)|christmas special)\b/i.test(title)) return null;
      if (!/^(?:UCrNnk0wFBnCS1awGjq_ijGQ|UCNcdbMyA59zE-Vk668bKWOg|UCw7SNYrYei7F5ttQO3o-rpA|UCcJT_hEkkQ03NAzp_6NEBiw|UCeY4C8Sbx8B4bIyREPSvORQ)$/.test(item.channelId)) return null;
      return {label:title};
    }
    if (item.duration > 3600 || /\b(?:christmas|santa claus|halloween special)\b/i.test(title)) return null;
    var numbered = title.match(/^(?:#TBT:\s*)?Episode\s+(\d+)\s*-\s*(6teen|Tales from the Cryptkeeper)\b/i);
    if (numbered && item.channelId === 'UCTJVG4j7embib_4K4vm-iIw') {
      var series = /^6/i.test(numbered[2]) ? '6teen' : 'Tales from the Cryptkeeper';
      return {label:series + ': Episode ' + Number(numbered[1]), seriesTitle:series};
    }
    if (item.channelId === 'UCcJT_hEkkQ03NAzp_6NEBiw' && /^Babar[: -].+\bEp\.\s*\d+\b/i.test(title)) {
      return {label:title.replace(/\s*-\s*Ep\.\s*\d+.*$/i,'').replace(/^Babar - /i,'Babar: '),seriesTitle:'Babar'};
    }
    if (item.channelId === 'UCw7SNYrYei7F5ttQO3o-rpA' && /\bfull episode\b/i.test(title) && /\bS\d+\s*E\d+\b/i.test(title)) {
      var show = title.match(/\b(?:DuckTales|Gravity Falls|Big City Greens|Amphibia|Phineas and Ferb|The Owl House|Kim Possible|Recess|The Proud Family|Darkwing Duck|Gargoyles|Wander Over Yonder)\b/i);
      if (show) return {label:title,seriesTitle:show[0]};
    }
    return null;
  }

  function cartoonKey(label) {
    return 'source:cartoon:' + label.toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  }

  function cartoonCatalog(profileKey) {
    if (!Object.prototype.hasOwnProperty.call(cartoonPublishers,profileKey)) return [];
    var items = [];
    for (var [id, edition] of cartoonEditions) {
      if (edition.station !== profileKey) continue;
      var url = 'https://www.youtube-nocookie.com/embed/' + edition.videoId;
      items.push({
        id, title:edition.label, account:edition.account, channelId:edition.channelId,
        duration:edition.seconds, aspectRatio:edition.ratio, language:'en',
        provider:'YouTube', type:'embed', rights:'Standard YouTube license', embedAllowed:true,
        url, embedUrl:url, sourceUrl:'https://www.youtube.com/watch?v=' + edition.videoId
      });
    }
    return items;
  }

  function cartoonShelf(rows) {
    var represented = new Set(), opening = [], rest = [];
    for (var item of rows) {
      var series = item.seriesTitle || item.account;
      if (series && represented.has(series)) rest.push(item);
      else { opening.push(item); represented.add(series); }
    }
    return opening.concat(rest);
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
      ids:['yt:04vOiOgbnjo','yt:gYJLCX087mw','yt:om6OYVm3CJk','yt:1Iml9-T00bI','yt:jokm0jtFhDc'] },
    { key:'source:special:1998:rudolph the red nosed reindeer', minimum:4500,
      ids:['yt:6BgmlAoAd7M','yt:SqQeHVpx08w','yt:WxB4ufNf2yg'] },
    { key:'source:special:1976:frostys winter wonderland', minimum:1320,
      ids:['yt:DbD1jPxV0PA','yt:HfYTfTKYVsY'] },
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
    'yt:x-Z_q-yZ7Ko','yt:tf7sVfOjWYU',
    'yt:2A503X99v68','yt:UW1zl46gGJg',
  ]);
  // All PBS entries in this batch passed the in-app frame test.
  for (var [reviewedId, entry] of cartoonEditions) {
    if (entry.channelId === 'UCrNnk0wFBnCS1awGjq_ijGQ') fastCartoons.add(reviewedId);
  }
  function cartoonNext(state, currentId, recent) {
    var items = state.items, pending = state.pendingId;
    var current = items.find(function(item) { return item.id === currentId; });
    var skipped = state.nextSkipped || [];
    // Tuning back while an opening was still pending is a pass, never a play.
    if (!currentId && pending) skipped = [pending].concat(skipped);
    var seen = sourceProgramAges(items, recent), passed = sourceProgramAges(items, skipped);
    // Series and publisher are tie-breakers only among new, unpassed programs.
    // Include return visits, when there is no current player yet.
    var lastIds = new Set(recent.filter(function(id){ return /^yt:/.test(id); }).slice(0,4));
    var recentShows = new Set(), previous = current;
    for (var row of items) {
      if (!previous && row.id === recent[0]) previous = row;
      if (row.seriesTitle && lastIds.has(row.id)) recentShows.add(row.seriesTitle);
    }
    var first = -1, best = -1, retry = -1, oldest = -1, retryAge = -1, oldestAge = -1;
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
        var sameSeries = previous?.seriesTitle && previous.seriesTitle === item.seriesTitle;
        var samePublisher = previous?.channelId && previous.channelId === item.channelId;
        var quick = fastCartoons.has(item.id);
        var score = (sameSeries ? 0 : 8) + (quick ? 4 : 0)
          + (recentShows.has(item.seriesTitle) ? 0 : 2) + (samePublisher ? 0 : 1);
        if (score === 15) return index;
        if (score > best) { best = score; first = index; }
      }
    }
    if (first >= 0) return first;
    if (retry >= 0) return retry;
    return state.catalogExhausted === true ? oldest : -1;
  }

  function sourceProgramRotation(profileKey) {
    return /^(?:animation-desk|movie-house|modern-free-cinema|indie-feature-house|horror-house|western-screen|black-stage|(?:holiday|christmas|halloween)-(?:movie-house|cartoon-club))$/.test(profileKey);
  }

  // Release credits checked against the distributor or the festival program.
  var verifiedSourceFilmYears = {
    'yt:1LwP9kuZeQ8': 2020, // Ten Thirty-One Pictures, One of the Good Ones.
    'yt:CvCaI4v8qOk': 2019, // SXSW and 1091 Pictures, Pink Wall.
    'yt:gRet96jLR8o': 2015, // SXSW world premiere, Lamb.
  };

  // These publisher titles omit the original credit or advertise the cast.
  // Preserve both delivery routes for The Terror under one viewing history.
  var horrorCredits = {
    'yt:_B4mPKYppfM': 'The Terror (1963)',
    'yt:y-MB5a9F6PA': 'The Terror (1963)',
    'yt:344EzgdPvM8': 'Whispers (2015)',
    'yt:7CotITET2Qk': 'Attack of the Giant Leeches (1959)',
    'yt:C9mhagpLe6g': 'Freshwater (2016)',
    'yt:EJizyBez6A0': 'Nightmare (1964)',
    'yt:F4c0mAYztlI': 'True Bloodthirst (2012)',
    'yt:m1Ac8roRanQ': 'Ogre (2008)',
    'yt:w0LtJZFAprY': 'Dark Haul (2014)',
    'yt:wtGPmxtcVT8': 'Deadly Descent (2013)',
  };

  function sourceProgram(profileKey, item) {
    if (!item || !sourceProgramRotation(profileKey)) return item;
    var reviewed = reviewedCartoon(profileKey,item);
    if (reviewed) return { ...item, title:reviewed.label, seriesTitle:reviewed.seriesTitle, sourceProgramKey:reviewed.key };
    if (profileKey === 'animation-desk') {
      var episode = cartoonEpisode(profileKey,item);
      return episode ? { ...item, seriesTitle:episode.seriesTitle, sourceProgramKey:cartoonKey(episode.label) } : item;
    }
    if (profileKey === 'christmas-cartoon-club') {
      var edition = christmasEdition(item);
      if (edition) return { ...item, sourceProgramKey: edition.key, seriesTitle: edition.key.includes('rudolph') ? 'Rudolph' : item.seriesTitle };
    }
    if (profileKey === 'horror-house' && Object.prototype.hasOwnProperty.call(horrorCredits,item.id)) {
      item = { ...item, title: horrorCredits[item.id] + ' | Full Movie | Horror Film' };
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
    if(cartoonEditions.has(item?.id) && (profileKey==='animation-desk'||profileKey==='christmas-cartoon-club'))return !!reviewedCartoon(profileKey,item);
    if(profileKey==='animation-desk')return !!cartoonEpisode(profileKey,item) || animationDeskProgram(item);
    // Playing a challenge with a Grinch costume or a "frosty" morning
    // isn't a Christmas special, even if discovery used those search terms.
    if(profileKey==='christmas-cartoon-club' && /\b(?:floor is lava|brain break|frosty frenzy|frosty morning|frosty fun|supermarket adventure|finally (?:caught|put a[n]?\s+end to) the grinch|grinch cancels christmas|grinch reads|grinch grinches the cat|eva niksen hides)\b/i.test(title))return false;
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
  // The shuffled or rotated input decides which title leads each era.
  // Only interleave unseen titles. A missing release credit is never a modern release.
  function balanceFilmEras(items, age) {
    var eras = [[], [], []], uncredited = [], played = [];
    items.forEach(function(item) {
      if (age && age(item) !== Number.MAX_SAFE_INTEGER) { played.push(item); return; }
      var year = Number(item.releaseYear);
      if (!Number.isInteger(year) || year < 1900) { uncredited.push(item); return; }
      var era = year >= 2000 ? 0 : year < 1980 ? 1 : 2;
      eras[era].push(item);
    });
    var first = Number(items[0]?.releaseYear);
    if (first >= 1900 && first < 1980) eras.unshift(eras.splice(1, 1)[0]);
    var out = [], depth = Math.max.apply(null, eras.map(function(rows) { return rows.length; }));
    for (var i = 0; i < depth; i++) {
      eras.forEach(function(rows) { if (i < rows.length) out.push(rows[i]); });
    }
    // A lone undated upload should not take the fourth slot every time.
    return out.concat(uncredited, played);
  }
  // Keep 624's modern releases interleaved even late in the catalog. The
  // caller has already shuffled the unseen and watched pools separately.
  function archiveWarOrder(eras) {
    var decades = new Map();
    eras[0].forEach(function(item) {
      var decade = Math.floor(item.year / 10);
      if (!decades.has(decade)) decades.set(decade, []);
      decades.get(decade).push(item);
    });
    var modern = interleaveWarEras(Array.from(decades.values()));
    var classics = interleaveWarEras(eras.slice(1));
    if (!modern.length) return classics;
    var total = classics.length + modern.length, result = [], next = 0;
    modern.forEach(function(item, i) {
      var slot = Math.floor(i * total / modern.length);
      while (result.length < slot) result.push(classics[next++]);
      result.push(item);
    });
    return result.concat(classics.slice(next));
  }
  function interleaveWarEras(eras) {
    var result = [];
    for (var i = 0; eras.some(function(group) { return i < group.length; }); i++) {
      eras.forEach(function(group) { if (i < group.length) result.push(group[i]); });
    }
    return result;
  }
  function balanceWarFilmEras(items) {
    var eras = [[], [], [], []], unknown = [];
    items.forEach(function(item) {
      var year = Number(item.year);
      if (!Number.isInteger(year) || year < 1900) { unknown.push(item); return; }
      var era = year >= 2000 ? 0 : year >= 1980 ? 2 : year >= 1939 ? 1 : 3;
      eras[era].push(item);
    });
    var archive = items.length && String(items[0]?.id || '').startsWith('ia-war:');
    var balanced = archive ? archiveWarOrder(eras) : interleaveWarEras(eras);
    // A long black leader plus a cold redirect made this edition a poor
    // opener. Preserve it as the immediate, preloaded Next selection.
    if (balanced.length > 1 && balanced[0].id === 'ia-war:' + ridgeSource) {
      [balanced[0], balanced[1]] = [balanced[1], balanced[0]];
    }
    return balanced.concat(unknown);
  }
  return {allow:allow, okTVTitleEvidence:okTVTitleEvidence, okTVIdentityAllowed:okTVIdentityAllowed, canonicalOKCuratedProgram:canonicalOKCuratedProgram, archiveMusicProgramAllowed:archiveMusicProgramAllowed, archiveMusicProgramTitle:archiveMusicProgramTitle, archiveJazzMaster:archiveJazzMaster, archiveMusicProgramKey:archiveMusicProgramKey, archiveProgramOpening:archiveProgramOpening, archiveHolidayProgramAllowed:archiveHolidayProgramAllowed, archiveHolidayProgramKey:archiveHolidayProgramKey, warFilmProfile:warFilmProfile, balanceWarFilmEras:balanceWarFilmEras, balanceFilmEras:balanceFilmEras, archiveWarMirror:archiveWarMirror, documentaryPilot:documentaryPilot,
    sourceProgram:sourceProgram, sourceProgramRotation:sourceProgramRotation, sourceProgramAges:sourceProgramAges, sourceProgramSeats:sourceProgramSeats, sourceProgramNext:sourceProgramNext,
    cartoonEpisode:cartoonEpisode, reviewedCartoon:reviewedCartoon, cartoonCatalog:cartoonCatalog, cartoonShelf:cartoonShelf,
    christmasEdition:christmasEdition, cartoonNext:cartoonNext, completeCartoonCatalog:completeCartoonCatalog,
    noirFilmKey:noirFilmKey, noirFilmSeats:noirFilmSeats, noirFilmRecent:noirFilmRecent, withNoirFilmYear:withNoirFilmYear};
});
