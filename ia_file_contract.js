/* File qualification is distinct from discovery and from decoded-frame
   telemetry. Transport verification never claims device decode success. */
import { archiveMovieAllowed } from './ia_movie_programs.js';
import SourcePrograms from './assets/source-program-policy.js';

const SHORT_FORM = new Set(['13', '236', '501', '509']);
// Complete original cartoons, not arbitrary short uploads. The relay has the
// same reviewed collection identities; admission parity is covered by tests.
const COMPLETE_CARTOON_SHORT_PARENTS = new Set([
  'looney-tunes-complete', 'popeye-the-sailor-the-complete-series',
  'the-pink-panther-cartoon-collection', 'roger-ramjet', 'felix-the-cat-1959',
  '017-betty-boop-rudy-vallee-melodies-1932-screen-songs-ld-rip',
  'woody-woodpecker-filmography', 'dudley-do-right-complete-720-540',
  'tennessee-tuxedo-season-1', 'tennessee-tuxedo-season-2', 'tennessee-tuxedo-season-3',
  'walt-disneys-silly-symphonies-the-complete-collection-1929-39',
  'WDTWaveTwo_TheCompleteGoofy', 'WDTWaveFour_TheCompletePluto',
  'mighty-mouse_202305', 'colonelbleep_s1',
]);
const INTERNATIONAL = new Set(['106', '107', '114', '115', '119', '120', '151']);
const FEATURES = new Set(['100', '101', '102', '103', '105', '106', '108', '110', '111', '112', '114', '115', '116', '119', '120', '124', '125', '132', '135', '701']);

// A narrow, synchronous admission gate for old catalogs and playback caches.
// Unknown geometry/runtime normally defers; combat channels require runtime for ready files.
// Full file qualification is separate. Original cartoon shorts and TV satire remain allowed.
export function iaKnownVideoPolicyViolation(item = {}, rules = {}) {
  const meta = item.meta || {}, media = item.media || meta.media || {};
  const channel = String(rules.channel || '');
  if (iaSportsChannel(channel) && iaSchoolSportsProgram(item)) return true;
  if (String(media.type || item.type || item.mediaType || item.mediatype || meta.mediatype || '').toLowerCase() === 'audio') return false;
  if (/^(?:1(?:0\d|1[0-79]|2[024-79]|3[013-6]|5[248])|20[258]|21[136]|22[34679]|23[14]|24[123]|251|50[1789]|511)$/.test(channel)) {
    const id = String(item.identifier || item.id || '');
    const label = [item.title, meta.title, item.fileName || media.fileName || meta.fileName || id.split('::')[1]].filter(Boolean).join(' ')
      .toLowerCase().replace(/[^a-z0-9]+/g,' ');
    const source = String(item.sourceIdentifier || media.sourceIdentifier || id).split('::')[0]
      .toLowerCase().replace(/[^a-z0-9]+/g,' ');
    if (/^twitch vod\b/.test(source) || channel !== '129' && /^(?:cnn[wi]?|cnbc|msnbc|msnow|foxnewsw?|dw|gbn|kpix|aljaz)\s+(?:19|20)\d{6}\b/.test(source)
      || /\bfilm festival\b.{0,72}\b(?:open|clean|satellite) feed\b/.test(label)) return true;
    // Use the actual title and file identity to keep unrelated programs out of these lanes.
    const program = label + ' ' + source;
    if (channel === '227' && /\b(?:hd nation|popcorn hour c 200|(?:snes|ssnes|game) longplay)\b/.test(program)) return true;
    if (channel === '241' && /\b(?:city of geneva illinois live stream|historic preservation commission meeting|stormwater management advisory commission|(?:corvallis|common|city|village|town) (?:city )?council|(?:county|city) commission (?:regular |special )?meeting|(?:transportation licensing|planning) commission meeting|standing committees?|planning commissions?|certificate of appropriateness committee|committee on public works meeting|public works committee|board of public works|zoning board of appeals|golden apple award ceremony|connecting dots from a dean s perspective|from boom to bust insights into the current economic downturn|public affairs events|miami beach youth athletics|community planning group meeting|inauguration of bongbong marcos|24 oras)\b/.test(program)) return true;
    if (channel === '241') {
      // Municipal tags include routine public meetings and unrelated lectures.
      // Look for evidence of a civic program in the selected title or file.
      const originalTitle = String(item.title || meta.title || '').trim();
      const scheduledMeeting = /^\(?\d{1,2}[/-]\d{1,2}[/-](?:(?:19|20)?\d{2})\b/.test(originalTitle);
      if (scheduledMeeting && !/\b(?:documentary|public information film|educational film)\b/i.test(originalTitle)) return true;
      const civicTitle = originalTitle.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
      const programTopic = /\b(?:civic (?:film|documentary)|public service|public information film|public housing|public shelter|civil defense|radiological defense|ground observer corps|dynamic american city|city on the move|city of quality|city within a city|story of a city|form design and the city|the green city|urban sprawl|urban renewal|housing in chile|problems of housing|community growth|community health in action|community development with|city planning documentary|urban planning film|urban planning documentary|public works film|public works documentary|transit construction documentary|neighborhood redevelopment documentary|sustainable cities documentary)\b/;
      const reviewedTitle = /^(?:the city(?: part [ivx0-9]+)?|changing city|open road a|for the living|does tv kill|granny gets the point|in our children s food|place to live a|a place to live|day called x(?: a)?(?: part [ivx0-9]+)?)$/;
      if (!programTopic.test(label) && !reviewedTitle.test(civicTitle)) return true;
    }
    if (channel === '242' && /\b(?:we who are lost|conservation commission|art conservation|relaxing jungle sounds|the williamsburg file|city commission meeting|city council meeting|yoga nidra|yoga with melissa)\b/.test(program)) return true;
    if (channel === '243' && /\[partial\]|\|\s*\(\s*1\s*\/\s*[2-9]\s*\)\s*$/i.test(String(item.title || meta.title || ''))) return true;
    if (channel === '251') {
      const provenance = [item.collection, item.collections, meta.collection, meta.collections].flat().join(' ').replace(/[^a-z0-9]+/gi, ' ').toLowerCase();
      if (!/\b(?:pbs(?: kids)?|pbs public broadcasting service|frontline|nova|american experience|american masters|nature pbs|masterpiece (?:theat(?:re|er)|classic|mystery)|great performances|independent lens|newshour|an american family|the french chef|julia child (?:and )?more company|the new yankee workshop|club connect|mister rogers)\b/.test(program + ' ' + provenance)) return true;
    }
    if (channel === '501' && /\b(?:nightfire pc|alien rogue incursion|gameplay|video game|ps[345]|xbox|steam release|nintendo switch)\b/.test(program)) return true;
    if (channel === '511' && /\bhellraiser\b/.test(program)) return true;
    if (channel === '507' && (/\b(?:donald duck og vennene hans|balamory)\b/.test(program) || /^bbcnews\s+(?:19|20)\d{6}\b/.test(source))) return true;
    if (channel === '508' && /\b(?:cocos island sharks|safety story time|random vhs|aclu marijuana|aclu marihuana|alive ?from ?off ?center|clips of billy mays|possible lost billy mays)\b/.test(program)) return true;
    if (channel === '509' && /\b(?:emulations?|emulator|simulators?|simulations?|made with clipchamp|(?:weather channel|weatherscan|twc) music|music mix|backwards|sped up nightcore|promo for)\b/.test(program)) return true;
    if (channel === '125' && /^cspan\d*\s+(?:19|20)\d{6}\b/.test(source)) return true;
    if (channel === '127' && /\bkraft ?music ?hall/.test(program)) return true;
    if (channel === '129' && (/\b(?:1 minute ago|podcasts?|h3podcast|university challenge|queen of the seas|queensoftheseas|cunardwhitestar|george martin larry king|getting there is half the fun)\b/.test(program)
      || /\b(?:royal family tensions|prince william s alleged royal ultimatum|ba alroom blitz|rms queen|coming fall of the house of windsor|pennsylvania.{0,24}travelogue)\b/.test(program)
      || /\b(?:cunard white star|ocean liner queen|windsor shad|joshua t berglan|a walk in the garden with liz davey|veggie tales credits|worst case scenario|descendants the royal wedding)\b/.test(program)
      || /^breaking (?:king|prince(?:ss)?|queen|royal)\b/.test(source)
      || /^(?:007 the return 1995|2007 05 07 queen elizabeth white house arrival|8hpyivazgpk469eawljwh7ijioyukn)$/.test(source))) return true;
    if (channel === '131' && /\b(?:dracula hammer horror film anth(?:ology|logy)|house of master vyle presents|photos by harold|all six parts compiled)\b/.test(program)) return true;
    if (channel === '133' && /\b(?:high school|middle school|elementary school|interviews?|daves gone by|dave s gone by|the ultimate rym sampler|playwrighting directing styles|entertainment now|grade \d+ dance|talent show|a taste of theater|arts culture court square)\b/.test(program)) return true;

    if (channel === '134' && (/^big trouble in little china fully engorged edition$/.test(source.trim()) || /\b(?:partial recording|on tnt clip|trailer|teaser)\b/.test(program)
      || !/\b(?:joe ?bob(?: ?briggs)?|monster ?vision|(?:the )?last drive in)\b/.test(program))) return true;
    if (['135','136'].includes(channel) && (/^(?:12 angry men 202605|12 to the moon|20261021 20261021 1937|31 days in marshall north carolina|a very long carriage ride(?: (?:2 d|stop motion))?)$/.test(source.trim())
      || /\b(?:movie night (?:w|with)|east side kids|eastsidekids|colombian requiem|eng requiem feb|365 nights in hollywood|nostalgia merchant kronos)\b/.test(program))) return true;
    if (channel === '152' && /\b(?:arcade fire|vtubers?|feedback week of|video game rumors|gameplay comentado)\b/.test(program)) return true;
    if (channel === '154') {
      const show = /\b(?:adam 12|baretta|barnaby jones|barney miller|cagney (?:and )?lacey|charlie s angels|chi ?ps|columbo|dragnet|hawaii five (?:o|0)|hill street blues|highway patrol|ironside|kojak|magnum p i|mannix|matlock|miami vice|murder she wrote|perry mason|police story|police woman|quincy m e|rockford files|rookies|s w a t|starsky (?:and )?hutch|streets of san francisco|t j hooker|21 jump street)\b/i;
      const evidence = (program + ' ' + String(item.seriesTitle || meta.seriesTitle || '').toLowerCase().replace(/[^a-z0-9]+/g,' ')).trim();
      if (/\b(?:graduation ceremony|school commencement|brigade band|fireworks parade|july parade|4th of july in cannon falls|high school graduation|federal appeals court|a generation of sociopaths|gerri cannon|cannon and the boxes|real stories of the highway patrol|academy awards part)\b/.test(evidence)
        || /^(?:16 55471 fernandez california|2021 06 18 21 09 41|1986 nov waltons miami vice)$/.test(source)) return true;
      if (!show.test(evidence) && !/^cannon\b/.test(label.trim()) && !/^(?:1 hypobandit|521218agunforchristmas|dragnet\w+)\s*$/.test(source)) return true;
    }
    if (channel === '158' && /puppet ?s?of ?praise|\b(?:puppets of praise|children s tv almanac extra)\b/.test(program)) return true;
    if (channel === '202' && (/\b(?:indigen episode 274|suasa candlelight vigil|new ?world ?next ?week|tv guide awards|chikan densha|japanese pink films?)\b/.test(program)
      || /^(?:1981 music programs|00008 202603|00 00 00 000 01 02 19 961|00001 1 20260113|00001 1 1|00001 2 1 202602|00001 2 202602)$/.test(source.trim()))) return true;
    if (channel === '202' && !/\b(?:stand ?up|sketch comedy|television satire|satirical sketch|peter kay|comedy (?:special|performance|vehicle|show|hour|club|central|festival)|just for laughs|funny or die|saturday night live|snl|sctv|mad ?tv|monty python|late knight|the new rainbow hour|the sandra west diaries|top story weekly|mongrels|2 ?dtv|richard pryor|lee evans|bo burnham|george lopez|buster keaton|charlie chaplin|laurel and hardy|w c fields|uhf 1989)\b/.test(program)) return true;
    if (channel === '205' && /\b(?:qur ?an|surah|al ?faatiha|al ?fatiha|al ?kahf|bible verse of the day|king james bible verses|winter concert jazz choir)\b|^\d+al(?:faa?tiha|kahf)\b/.test(program)) return true;
    if (channel === '208' && (/^(?:0e8pqxnunilgy9ujjbr5bhub0fhcbz|18 sfp 9233|10 years of thomas 202609)\s*$/.test(source) || /\b(?:thomas and friends|thomas the tank engine|duke the lost engine|jack benny|10 3 23 railroad forum|mountain climber explorer jack graham|footage of olympic stadium in berlin)\b/.test(program))) return true;
    if (channel === '211' && (!iaCookingAllowed(item) || /\bi ve got munchies\b|^igm\s*\d+/.test(program.trim()) || /^igm\s*\d+/.test(source))) return true;
    if (channel === '213' && /\b(?:shoutout for nasa tv|expedition \d+ b roll|crew profile version|suni s shoutout)\b/.test(program)) return true;
    if (channel === '223' && (/^(?:01opening 20180320|027 20200429)$/.test(source.trim()) || /\b(?:jesus the anarchist|fabulous funny fridays)\b/.test(label))) return true;
    if (channel === '224' && /^wrc 20120113 120000 today$/.test(source.trim())) return true;
    if (channel === '226' && /\bmondo topless\b/.test(program)) return true;
    if (channel === '227' && (/^(?:311 pedoorthocatholicmuslim|charlie rose 2008 08 15)$/.test(source.trim()) || /\bjames may(?: ?s)? (?:on the moon|toy stories)\b/.test(program))) return true;
    if (channel === '227' && !/\b(?:top gear|grand tour|jay leno s garage|jay leno garage|fifth gear|wheeler dealers|motor ?week|motor trend|chasing classic cars|road (?:test|and track)|test drive|automotive|automobiles?|motor cars?|car (?:culture|show|restoration|manufacturing|dealerships?|design|reviews?|repair)|(?:classic|super|muscle) cars?|classic car|ford model t|corvette|hot rods?|master hands|ford the river rouge|all steel automobile body)\b/.test(program)) return true;
    if (channel === '216' && (/^what ?the ?tech\b/.test(source) || /\b(?:what the tech|black friday trends|fallout 4|gaming stream)\b/.test(label))) return true;
    if (channel === '223' && !/\b(?:hip ?hop|rap (?:music|city|culture|documentary)|yo mtv raps|break ?danc(?:e|ing)|breakin (?:2|york|in the usa|and rappin)|b ?boy|b ?girl|style wars|wild style|beat street|graffiti bridge|turntablism|scratch (?:2001|documentary)|the freshest kids|dj (?:kool|qbert)|freestyle (?:battle|rap))\b/.test(program)) return true;
    if (channel === '227' && /\b(?:grand tour scenic railway|dragon ball|top gear style race|encyclopedia bombastica|old games|caravan top gear movie|assembly line yeah)\b/.test(program)) return true;
    if (channel === '229' && (/^mtv 120 minutes\b/.test(label.trim()) || /\b(?:bronx ?talk|epicuros|psy ?chill|between the lions|lionels antlers|100 years of horror|pbs kids|frugal gourmet|through the league lens|tech ?tv|screen savers|hot tuna pink floyd|in concert with csn)\b/.test(program))) return true;
    if (channel === '229' && !/\b(?:ken burns|florentine films|american experience|american masters|frontline|independent lens|nova|60 minutes|nightline|dateline|the national parks|the civil war|the roosevelts|the gulf war|vietnam a television history|an american family|historic(?:al)? documentary|history documentary|oral history|gulf war|the west documentary|jubilee singers|dinosaur planet|planet earth ii|guns drugs and the cia|documenting hate)\b/.test(program)) return true;
    if (channel === '231' && (/\bassembly line yeah\b/.test(program) || /^charlie rose 2008 08 15$/.test(source.trim()))) return true;
    if (channel === '234' && (/^openpublica sarasota florida\b/.test(source) || /\b(?:city commission|city council|county commission|planning board) (?:regular |special |workshop |strategic |study )?(?:meeting|workshop|strategic plan)\b|\b(?:regular|special) (?:sarasota )?city commission meeting|god is the ultimate cause of natural disaster\b/.test(label))) return true;
    if (channel === '234' && !/\b(?:disaster|earth ?quake|tornado|hurricane|typhoon|cyclone|tsunami|flood(?:ing|waters)?|wild ?fire|volcan(?:o|ic)|eruption|avalanche|mudslide|landslide|storm damage|emergency (?:response|preparedness|management|services)|rescue operation|radiological defense|civil defense|do or die natgeo|do or die national geographic)\b/.test(program)) return true;
    if (channel === '100' && /\b(?:epicuros|psychill|chillout|space ambient|ambient music|lets read|let s read|audiobooks?)\b/.test(label+' '+source)) return true;
    if (channel === '102' && (/^malizia(?: sp)?\b/.test(label.trim()) || /^malizia sp$/.test(source))) return true;
    if (channel === '104' && /\bmarching band\b/.test(label+' '+source) && /\bparade\b/.test(label+' '+source)) return true;
    if (channel === '105' && (/\b(?:final girl friday|horror filmography|a bucket of blood|(?:3 000|3000) miles to graceland|a new leaf 1971|andy warhol s bad|a grunt s life|a grunts life)\b/.test(label+' '+source)
      || /\b(?:official (?:hip hop )?music video|american beauty 1999)\b/.test(label)
      || /^blackpantherforthefinal|^american beauty mp 4$/.test(source))) return true;
    if (channel === '107' && (/\breel +0*[1-9]\d*\b/.test(label) || source === 'the four horsemen of the apocalypse' && /\bfh[1-9]\d* 512kb\b/.test(label))) return true;
    if (channel === '109' && /\b(?:with commentary|commentary track|audio commentary)\b/.test(label+' '+source)) return true;
    if (channel === '112' && /\b(?:colombian requiem|12 angry men)\b/.test(label+' '+source)) return true;
    if (channel === '114' && /\bnccmaa show\b/.test(label+' '+source)) return true;
    if (channel === '115' && (/^(?:ultraman1|uq2bn|1966 gammera the invincible 4 k sdr reconstruction)$/.test(source)
      || /\b(?:ultraman|ultra q) (?:episode|episodio|capitulo)\b/.test(label))) return true;
    if (channel === '117' && /\b(?:golden film award.+winners|2016goldenfilmawardgfawinnerslongversion)\b/.test(label+' '+source)) return true;
    if (channel === '119' && /\b(?:the discarnates|rubbers lover|rubber s lover|samurai x)\b/.test(label+' '+source)) return true;
    if (channel === '122' && (/\b(?:red dwarf us pilot|reddwarfuspilot1992|every musical this year|marblehead manor|stephen fry carpool|ashens nerdcubed advent calendars|william pattison s bloodbath theatre)\b/.test(label+' '+source)
      || source === 'mr bean unseen bean 1995')) return true;
    // Keep the normal-length transfer of this feature instead of the second, overlong upload.
    if (channel === '111' && source === 'murder a la mod 1968') return true;
  }
  if (channel === '82' && /\b(?:home[ _-]+movies?|virtual[ _-]+hikes?)\b/i.test([item.title,item.fileName,media.fileName,meta.title].join(' '))) return true;
  if (channel === '65' && !iaSportingLifeAllowed(item)) return true;
  if (channel === '66' && !iaSurfSkateSnowAllowed(item)) return true;
  if (channel === '68' && !iaCoachingAllowed(item)) return true;
  if (channel === '69' && !iaSportsNewsreelAllowed(item)) return true;
  if (channel === '70' && !iaRodeoAllowed(item)) return true;
  if (['77','78','79'].includes(channel) && !iaFinalSportsAllowed(item,channel)) return true;
  if (channel === '76' && !iaStockCarAllowed(item)) return true;
  if (channel === '75' && !iaWaterSportsAllowed(item)) return true;
  if (channel === '74' && !iaWinterSportsAllowed(item)) return true;
  if (channel === '73' && !iaEquestrianAllowed(item)) return true;
  if (channel === '64') {
    const titleParts=String(item.title||'').split(' \u00b7 ');
    if (titleParts.length>2&&titleParts.slice(0,-1).some((part,index,parts)=>parts.indexOf(part)!==index)) return true;
    const selected=[item.title,item.fileName,media.fileName,meta.title,meta.fileName].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/&/g,' and ').replace(/[_./-]+/g,' ');
    const identity=[selected,item.identifier||item.id,item.sourceIdentifier,media.sourceIdentifier].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ');
    if (/\b(?:game ?boy|longplay|gameplay|playthrough|simulation|video games?|nintendo|xbox|playstation|dance marathon|state of the city|city council|board meeting|shadow government|conspiracy|cspan|case on|bombers?|lecture|speech|book discussion|chariots of fire|running brave|prefontaine full movie|oakland athletics|baseball|basketball|swimming|diving|soccer|football|nfl|nhl|hockey|motor racing|race car|road racing motorcycle|isle of man|horse rac(?:e|ing)|equestrian|cycling|skiing|cross country ski|full movie)\b/.test(identity)) return true;
    if (/\b(?:highlights?|clips?|recaps?|condensed|abridged|incomplete|partial|previews?|trailers?|promos?|podcasts?|interviews?|press conference|tutorials?|how to|coaching|training|workout|technique|newscast|television news|reviews?|reviewed|talk show|bombing|terrorist|audio only|commentary only|(?:russian|spanish|portuguese|french|german|italian|japanese) (?:commentary|broadcast|audio))\b/.test(selected)) return true;
    const athletics=/\b(?:track and field|track meet|track feed|athletics|road running|running race|falmouth road race|cross country (?:running|championships?|meet|race)|marathon|race walk(?:ing)?|decathlon|heptathlon|steeplechase|hurdles|javelin|discus|shot put|pole vault|high jump|long jump|triple jump)\b/;
    const athlete=/\b(?:jesse owens|steve prefontaine|wilma rudolph|carl lewis|usain bolt|mo farah|eliud kipchoge|abebe bikila|haile gebrselassie|sebastian coe|paula radcliffe|jackie joyner kersee|faith kipyegon|sifan hassan)\b/;
    // The old label called this mixed-sports TV container an athletics collection.
    const source=String(item.sourceIdentifier||media.sourceIdentifier||String(item.identifier||item.id||'').split('::')[0]);
    const file=String(item.fileName||media.fileName||String(item.identifier||item.id||'').split('::')[1]||'').split('/').pop().toLowerCase().replace(/[_./-]+/g,' ');
    if (['Olympics.2012.BBC','2008_Beijing_Olympics','2016_Rio_Olympics_Track_and_Field'].includes(source)&&!athletics.test(file)) return true;
    const topic=athletics.test(selected)||athlete.test(selected);
    if (!topic) return true;
    const documentary=(athletics.test(selected)||athlete.test(selected))&&/\b(?:documentary|documentaries|history|biography|this is your life|american experience|fire on the track)\b/.test(selected);
    const event=athletics.test(selected)&&/\b(?:meet|championship|championships|olympic(?:s)?|session|final|finals|race|marathon|competition|trials|grand prix|diamond league|(?:vs?|versus))\b/.test(selected);
    const index=!media.url&&!item.url&&!item.mediaUrl&&!item.fileName&&!String(item.identifier||item.id||'').includes('::');
    if (!event&&!documentary&&!(index&&/\b(?:collection|games|athletics)\b/.test(selected))) return true;
  }
  if (channel === '63') {
    // Generic soccer/world-cup tags cannot turn coaching, news or another sport into a match.
    const selected=[item.title,item.fileName,media.fileName,meta.title,meta.fileName].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ').replace(/\b(?:with|without|no)(?: original)? commercials\b/g,' ');
    const identity=[selected,item.identifier||item.id,item.sourceIdentifier,media.sourceIdentifier].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ');
    const context=selected+' '+[item.seriesTitle,item.subject,item.subjects,meta.subject,meta.subjects].filter(Boolean).join(' ').toLowerCase();
    if (/\b(?:4chan|babbies|fifa\s+(?:[0-2]?\d)|ea sports|efootball|pro evolution soccer|pes\s+\d+|football manager|video games?|gameplay|longplay|playthrough|simulation|nintendo|xbox|playstation|playboy|escape to victory|bend it like beckham)\b/.test(identity)) return true;
    if (/\b(?:highlights?|clips?|recaps?|condensed|abridged|incomplete|partial|previews?|trailers?|promos?|podcasts?|interviews?|talks to|discussion|press conference|hot tips?|improve your|how to|tutorials?|coaching|training|workout|aerobics|great goals|best goals|tribute|home movie|team preparation|awards|newscast|television news|news at|fox \d news|season review|pre match|post match|trophy lift|all time xi|where are they now|compilation|watch along|audio only|commentary only|(?:first|second|1st|2nd) half|(?:italian|spanish|portuguese|russian|french|german|arabic|japanese) (?:commentary|broadcast|audio)|latino|dublado)\b/.test(identity)) return true;
    if (/\b(?:basketball|fibau?\d*|cricket|icc|t20|rugby|american football|nfl|gridiron|baseball|volleyball|hockey|futsal|beach soccer|full (?:hd )?movie)\b/.test(context)) return true;
    const topic=/\b(?:soccer|association football|fifa|uefa|premier league|la liga|bundesliga|serie a|fa cup|football club|champions league|world cup|olympic football)\b/.test(context);
    const documentary=topic&&/\b(?:documentary|documentaries|soccer history|football history|history of|official centenary|soccer legends|premier league years)\b/.test(selected);
    const match=topic&&/\b(?:vs?|versus|at|full match|complete match|full broadcast|final|soccer game|soccer match|soccer championship)\b/.test(selected);
    const index=!media.url&&!item.url&&!item.mediaUrl&&!item.fileName&&!String(item.identifier||item.id||'').includes('::');
    if (!match&&!documentary&&!(index&&topic&&/\b(?:matches|games|collection|classics)\b/.test(selected))) return true;
    const fileRuntime=['runtime','duration','length'].some(key=>Object.prototype.hasOwnProperty.call(media,key));
    const value=String((fileRuntime?media.runtime||media.duration||media.length:item.runtimeSeconds||item.durationSeconds||item.runtime||item.duration||meta.runtime)||'');
    const parts=value.split(':').map(Number),runtime=parts.every(Number.isFinite)?parts.reduce((n,x)=>n*60+x,0):0;
    if (!documentary&&runtime>0&&runtime<(/\b(?:high school|school soccer|boys soccer|girls soccer)\b/.test(context)?3600:4500)) return true;
  }
  if (channel === '52') {
    // Promotion names in tags are not proof of an actual combat-sports program.
    const selected = [item.title,item.fileName,media.fileName,meta.title,meta.fileName].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ');
    const identity = [selected,item.identifier || item.id,item.sourceIdentifier,media.sourceIdentifier,meta.sourceIdentifier].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ');
    const classification = [item.subject,item.subjects,item.collection,meta.subject,meta.subjects,meta.collection].filter(Boolean).join(' ').toLowerCase();
    if (/\b(?:video games?|gameplay|longplay|playthrough|simulation|ufc undisputed|ea sports|ufc 3 game|ufc 4 game|ufc league|mma onslaught|fight night champion|playstation|xbox|free download|kung ?fu monk|chuck norris|wwe|wwf|wrestlemania|professional wrestling)\b/.test(identity)) return true;
    if (/\b(?:highlights?|clips?|recaps?|condensed|abridged|incomplete|partial|previews?|trailers?|press conference|interviews?|podcasts?|tutorials?|workout|training demo|gym demo|weigh[ -]?ins?|seminars?|lectures?|panel discussion|countdown show|best of|top ufc|trilogies|compilations?|watch[ -]?alongs?|watch part(?:y|ies)|no (?:fight|bout|event|match) footage|commentary only|audio only|reaction streams?|predictions?|news analysis|sports diplomacy|teatime|political speech|fight analysis|fight breakdown)\b/.test(selected)) return true;
    if (/\b(?:cartoons?|animation|anime|sitcom|feature film|fiction film|fictional)\b/.test(classification) || /\b(?:full (?:hd )?movie|formula (?:one|1)|latino|espa[nñ]ol|dublado|(?:japanese|thai|russian|spanish|portuguese) (?:broadcast|commentary|audio))\b/.test(selected)) return true;
    // This reviewed parent explicitly contains the original Japanese live editions.
    if (/\b2002 08 28 dynamite summer night fever in kunitachi\b/.test(identity)) return true;
    const source = String(media.sourceIdentifier || item.sourceIdentifier || String(item.identifier || item.id || '').split('::')[0]).replace(/^ia:/i,'');
    let file = String(media.fileName || item.fileName || String(item.identifier || item.id || '').split('::')[1] || '');
    try { if (!file) file = decodeURIComponent(new URL(media.url || item.url || item.mediaUrl).pathname.split('/').pop()); } catch (_) {}
    // These originals reproduced audio-only playback; their H.264 derivatives render video.
    if (source === 'BigFight_Bellator-237-plus-BONUS-FIGHTS-12.28.19' && /(?:^|\/)(?:9|10|12|13)\s*-/.test(file) && /\.mp4$/i.test(file) && !/\.ia\.mp4$/i.test(file)) return true;
    const promotion = /\b(?:ufc|ultimate fighting championship|pride (?:fc|fighting)|bellator|strikeforce|pancrase|one championship|pfl|invicta|iafc|k 1|glory kickboxing)\b/.test(selected);
    const discipline = /\b(?:mma|mixed martial arts|vale tudo|kickboxing|muay thai|cage fighting|lethwei)\b/.test(selected+' '+classification);
    if (/\b(?:strikeforce|pfl|invicta)\b/.test(selected) && !discipline) return true;
    const event = (promotion || discipline) && (/\b(?:vs?|versus|full (?:fight|bout|card|event|broadcast)|tournament|championship|grand prix|main card|preliminary card|prelims)\b/.test(selected) || promotion && /\b(?:ufc|pride(?: fc)?|bellator|pancrase|one championship)\s*\d{1,4}\b/.test(selected));
    const documentary = (promotion || discipline) && /\b(?:documentary|documentaries|ringside history|mma history)\b/.test(selected);
    if (!event && !documentary) return true;
  }
  if (channel === '53') {
    // The flagship carries substantial programs, not anything tagged sports.
    // Incidental halftime interviews/commercials inside a full broadcast stay.
    const selected = [item.title,item.fileName,media.fileName,meta.title,meta.fileName].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ');
    const identity = [selected,item.identifier || item.id,item.sourceIdentifier,media.sourceIdentifier,meta.sourceIdentifier].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ');
    const classification = [item.subject,item.subjects,item.collection,meta.subject,meta.subjects,meta.collection].filter(Boolean).join(' ').toLowerCase();
    if (/\b(?:countdown clock|torch relay|medal display|olympic medals|home movies?|training|tutorials?|practice|workout|ski with a ranger|highlights?|clips?|recaps?|condensed|quick ?cut|abridged|incomplete|partial|previews?|trailers?|podcasts?|press conference|security update|ceremonies|parades?|watch[ -]?along|watch party|no (?:game|event|fight) footage|commentary only|audio only|reaction streams?|gameplay|longplay|playthrough|simulation|video games?|madden|ncaa football (?:0[0-9]|1[0-4])|ea sports college football \d{2}|nintendo|playstation|xbox)\b/.test(identity)) return true;
    if (/\b(?:cartoons?|animation|anime|sitcom|feature film|fiction film|fictional|video ?games?|sports simulation|variety show|reality (?:tv|television|series))\b/.test(classification) || /\b(?:full (?:hd )?movie|rocky balboa|peeping tom|basketball diaries|golf specialist|invincible baseball)\b/.test(selected)) return true;
    const topic = /\b(?:baseball|basketball|football|gridiron|cfl|usfl|xfl|ufl|grey cup|pancrase|strikeforce|pfl|invicta|one championship|muay thai|vale tudo|glory kickboxing|hockey|boxing|mma|ufc|pride fc|bellator|kickboxing|wrestling|roller ?derby|rollergames|olympic(?:s)?|golf|masters tournament|tennis|soccer|rugby|cricket|cycling|athletics|track and field|swimming|skiing|skating|snowboarding|volleyball|rodeo|nascar|indycar|formula (?:one|[123e])|grand prix|nfl|nba|wnba|aba|mlb|nhl|fifa|world series|rose bowl|sugar bowl|orange bowl|cotton bowl|fiesta bowl|peach bowl|camellia bowl|super bowl|sports documentary)\b/.test(selected+' '+classification);
    if (!topic) return true;
  }
  if (channel === '57') {
    const selected = [item.title,item.fileName,media.fileName,meta.title,meta.fileName].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/([a-z])([0-9])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ');
    const identity = [selected,item.identifier || item.id,item.sourceIdentifier,media.sourceIdentifier,meta.sourceIdentifier].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/([a-z])([0-9])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ');
    const classification = [item.subject,item.subjects,item.collection,meta.subject,meta.subjects,meta.collection].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase();
    if (/\b(?:soccer|fifa|uefa|premier league|champions league|australian rules|gaelic football|rugby|madden|ncaa football (?:0[0-9]|1[0-4])|ea sports college football \d{2}|bowl bound college football|video games?|gameplay|longplay|playthrough|simulation|nintendo|playstation|xbox|remember the titans|the waterboy|n3on|my final stream|just chatting)\b/.test(identity)) return true;
    if (/\bworld cup\b/.test(identity) && !/\b(?:ifaf|american football world cup)\b/.test(selected)) return true;
    if (/\b(?:highlights?|clips?|recaps?|condensed|quick ?cut|sports weekly|college gameday|abridged|incomplete|partial|previews?|trailers?|interviews?|podcasts?|tutorials?|workout|training|practice|security update|security briefing|cartoons?|carebears|childrens shows|action news|press conference|lectures?|seminars?|panel discussion|watch[ -]?alongs?|no (?:game|event) footage|commentary only|audio only|reaction streams?|(?:first|second|1st|2nd)\s*half|reel\s*[1-9]|seinfeld|television news|newscast)\b/.test(selected+' '+identity)) return true;
    if (/\b(?:parades?|tournament of roses|statues?|unveiling|ceremonies|stadium tour|stadium dedication|groundbreaking|pep rally|luncheon|banquet)\b/.test(selected) && !/\b(?:full|complete) game\b/.test(selected)) return true;
    if (/\b(?:cartoons?|animation|anime|sitcom|feature film|fiction film|fictional)\b/.test(classification) || /\b(?:full (?:hd )?movie|hockey|nhl|basketball|nba|baseball|mlb|latino|espa[nñ]ol|dublado|(?:japanese|russian|spanish|portuguese) (?:broadcast|commentary|audio))\b/.test(selected)) return true;
    if (/\b(?:video ?games?|gameplay|sports simulation|electronic arts)\b/.test(classification)) return true;
    const topic = /\b(?:college football|high school football|prep football|varsity football|american football|gridiron|nfl|ncaa football|cfl|usfl|xfl|ufl|super bowl|grey cup|rose bowl|sugar bowl|orange bowl|cotton bowl|fiesta bowl|peach bowl|football bowl)\b/.test(selected+' '+classification) || /\bfootball\b/.test(selected+' '+classification) && /\b(?:high ?school|prep|varsity|college|university)\b/.test(selected+' '+classification);
    const documentary = topic && /\b(?:documentary|documentaries|football history|history of the gridiron|football biography|nfl films|breaking the huddle)\b/.test(selected);
    const game = topic && /\b(?:vs?|versus|at|full game|complete game|full broadcast|game\s*\d+|football broadcast|football game|football championship|super bowl|grey cup|rose bowl|sugar bowl|orange bowl|cotton bowl|fiesta bowl|peach bowl|football on (?:abc|fox|cbs|nbc)|week\s*\d+)\b|\bfootball\s*\d{8}\b/.test(selected);
    const index = !media.url && !item.url && !item.mediaUrl && !item.fileName && !String(item.identifier || item.id || '').includes('::');
    if (!game && !documentary && !(index && topic && /\b(?:games?|season|collection|classics)\b/.test(selected))) return true;
    const fileRuntime=['runtime','duration','length'].some(key=>Object.prototype.hasOwnProperty.call(media,key));
    const value=String((fileRuntime ? media.runtime || media.duration || media.length : item.runtimeSeconds || item.durationSeconds || item.runtime || item.duration || meta.runtime) || '');
    const parts=value.split(':').map(Number), runtime=parts.every(Number.isFinite)?parts.reduce((n,x)=>n*60+x,0):0;
    if (!documentary && runtime>0 && runtime<2700) return true;
  }
  if (channel === '62') {
    const selected=[item.title,item.fileName,media.fileName,meta.title,meta.fileName].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./()\[\]-]+/g,' ').replace(/\s+/g,' ');
    const context=[selected,item.seriesTitle,meta.seriesTitle,item.subject,item.subjects,meta.subject,meta.subjects].filter(Boolean).join(' ').toLowerCase();
    const identity=[selected,item.identifier || item.id,item.sourceIdentifier,media.sourceIdentifier,meta.sourceIdentifier].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ');
    if (/\b(?:nfl|nba|wnba|mlb|nhl|usfl|cfl|xfl|ufl|high school|prep football|prep basketball|varsity high|junior varsity|madden|ncaa football (?:0[0-9]|1[0-4])|ea sports college football \d{2}|gameplay|longplay|playthrough|simulation|video games?|nintendo|playstation|xbox|animal house|revenge of the nerds)\b/.test(identity) || /\bhigh school\b/.test(context)) return true;
    if (/\b(?:ban college football|intelligence squared|debates?|after the whistle|raptor report|year in review|highlights?|clips?|recaps?|condensed|quick ?cut|abridged|incomplete|partial|(?:first|second|1st|2nd)\s*half|rained out|rainout|ring ceremon(?:y|ies)|podcasts?|previews?|trailers?|interviews?|press conference|press club|lectures?|seminars?|panel discussion|recruiting|signing day|training|practice|workout|tutorials?|watch[ -]?alongs?|no (?:game|event) footage|commentary only|audio only|reaction streams?|security update)\b/.test(identity)) return true;
    if (/\b(?:homecoming|parades?|pep rally|statue|unveiling|banquet|stadium tour)\b/.test(selected) && !/\b(?:full|complete) (?:game|match|broadcast)\b/.test(selected)) return true;
    if (/\b(?:cartoons?|animation|anime|sitcom|feature films?|fiction films?|fictional|sports simulation)\b/.test(context) || /\b(?:full (?:hd )?movie|language (?:spanish|french|russian|german|portuguese)|(?:spanish|russian|portuguese) (?:broadcast|commentary|audio)|dublado)\b/.test(selected)) return true;
    const collegiate=/\b(?:college|university|ncaa|naia|njcaa|intercollegiate|collegiate|community college)\b/.test(context);
    const sport=/\b(?:football|basketball|baseball|volleyball|soccer|softball|lacrosse|hockey|wrestling|swimming|diving|gymnastics|tennis|golf|rowing|track|athletics|cross country|fencing|water polo)\b/.test(context);
    const documentary=/\b(?:documentary|documentaries|sports history|athletics history|breaking the huddle)\b/.test(context);
    const game=/\b(?:vs?|versus|at|full (?:game|match|meet|broadcast|event)|complete (?:game|match|meet|broadcast|event)|championship|tournament|final|semi final|game\s*\d+|bowl|football on (?:abc|cbs|nbc|fox))\b|@/.test(selected);
    const index=!media.url && !item.url && !item.mediaUrl && !item.fileName && !String(item.identifier || item.id || '').includes('::');
    if (!collegiate || !sport || !game && !documentary && !(index && /\b(?:games?|season|collection)\b/.test(selected))) return true;
    const fileRuntime=['runtime','duration','length'].some(key=>Object.prototype.hasOwnProperty.call(media,key)),value=String((fileRuntime?media.runtime||media.duration||media.length:item.runtimeSeconds||item.durationSeconds||item.runtime||item.duration||meta.runtime)||''),parts=value.split(':').map(Number),runtime=parts.every(Number.isFinite)?parts.reduce((n,x)=>n*60+x,0):0;
    if (!documentary && runtime>0 && runtime<(/\b(?:football|baseball)\b/.test(context)?2700:/\bbasketball\b/.test(context)?1800:900)) return true;
  }
  if (channel === '61') {
    // Require the selected Olympic program, not a passing news/guest mention.
    if (/\bspecial[-_ ]+olympics\b/i.test([item.title,item.fileName,item.identifier||item.id,meta.title].filter(Boolean).join(' '))) return true;
    const selected = [item.title,item.fileName,media.fileName,meta.title,meta.fileName].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./()\[\]-]+/g,' ').replace(/\s+/g,' ');
    const identity = [selected,item.identifier || item.id,item.sourceIdentifier,media.sourceIdentifier,meta.sourceIdentifier].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./()\[\]-]+/g,' ').replace(/\s+/g,' ');
    const classification = [item.subject,item.subjects,item.collection,meta.subject,meta.subjects,meta.collection].filter(Boolean).join(' ').toLowerCase().replace(/[_-]+/g,' ');
    if (/\b(?:world news|newshour|newscast|capitol hill|hearings|cspan|late night with|jimmy fallon|seth meyers|maria bartiromo|benson|tv land|countdown|torch relay|medal display|olympic medals|home movies?|highlights?|clips?|recaps?|condensed|abridged|incomplete|partial|podcasts?|press conference|security update|watch[ -]?alongs?|no (?:game|event) footage|commentary only|audio only|reaction streams?|differences between|computers and the olympics|gameplay|longplay|playthrough|simulation|video games?|mario|sonic|nintendo|playstation|xbox|trojan games|pain olympics|sex olympics|terrytoons|cartoons?|anime|running man philippines)\b/.test(identity)) return true;
    if (/\b(?:cartoons?|animation|anime|sitcom|feature films?|fiction films?|fictional|adult sex|erotic|video games?|sports simulation)\b/.test(classification)) return true;
    if (/\b(?:language (?:spanish|french|russian|german|portuguese)|(?:spanish|french|russian|german|portuguese|italian) (?:broadcast|commentary|audio)|dublado|dubbed (?:russian|spanish))\b/.test(selected)) return true;
    const topic=/\bolympic(?:s)?\b/.test(selected) || /\b(?:this is your life jesse owens|flame in the snow)\b/.test(selected);
    if (!topic) return true;
  }
  if (channel === '59') {
    // Reviewed parent packages old-time radio audio inside MP4 containers.
    const source=String(media.sourceIdentifier || item.sourceIdentifier || String(item.identifier || item.id || '').split('::')[0]).replace(/^ia:/i,'');
    if(source==='MajorLeagueBaseball1948WorldSeriesGame5BostonBravesAtClevelandIndians_201705')return true;
    const selectedFile=String(media.fileName || item.fileName || String(item.identifier || item.id || '').split('::')[1] || '');
    if(source==='therewasalwayssunshiningsomeplacelifeinthenegroleagues' && /reel[12](?:\.ia)?\.mp4$/i.test(selectedFile))return true;
    const selected = [item.title,item.fileName,media.fileName,meta.title,meta.fileName].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ');
    const identity = [selected,item.identifier || item.id,item.sourceIdentifier,media.sourceIdentifier,meta.sourceIdentifier].filter(Boolean).join(' ').toLowerCase().replace(/[_./-]+/g,' ');
    const classification = [item.subject,item.subjects,item.collection,meta.subject,meta.subjects,meta.collection].filter(Boolean).join(' ').toLowerCase();
    if (/\b(?:video games?|gameplay|longplay|playthrough|simulation|mlb the show|mlb\s*2k\d*|mvp baseball|rbi baseball|nintendo|playstation|xbox|field of dreams|the sandlot|league of their own|bad news bears|race across the world|babies their wonderful world|hetalia|klay world|stampy|transhuman|world series of (?:golf|poker))\b/.test(identity)) return true;
    if (/\b(?:highlights?|clips?|recaps?|condensed|abridged|incomplete|partial|previews?|trailers?|interviews?|podcasts?|tutorials?|workout|training|practice|commissioner on|luncheon|speech|press club|panel discussion|lectures?|seminars?|battle of the movies|tonight show|(?:11|10|6|5)pm news|performs?|concert|music video|watch[ -]?alongs?|no (?:game|event) footage|commentary only|audio only|reaction streams?|reel\s*[1-9]|inning [1-9]|innings [1-9]|seinfeld|family matters|television news|newscast)\b/.test(selected) || /\(most\)/i.test(String(item.title||''))) return true;
    if (/\b(?:cartoons?|animation|anime|sitcom|feature film|fiction film|fictional)\b/.test(classification) || /\b(?:full (?:hd )?movie|football|nfl|hockey|nhl|basketball|nba|soccer|softball|latino|espa[nñ]ol|dublado|(?:japanese|russian|spanish|portuguese) (?:broadcast|commentary|audio))\b/.test(selected)) return true;
    const topic = /\b(?:baseball|mlb|world series|negro leagues)\b/.test(selected+' '+classification);
    const documentary = topic && /\b(?:documentary|documentaries|baseball history|story of the negro leagues|life in the negro leagues)\b/.test(selected+' '+classification);
    const game = topic && /\b(?:vs?|versus|at|full game|complete game|full broadcast|all star game|game\s*\d+|baseball broadcast|baseball tournament|baseball championship|baseball classic)\b|\bbaseball\s*\d{8}\b/.test(selected);
    const index = !media.url && !item.url && !item.mediaUrl && !item.fileName && !String(item.identifier || item.id || '').includes('::');
    if (!game && !documentary && !(index && topic && /\b(?:games?|season|collection|classics)\b/.test(selected))) return true;
    const fileRuntime=['runtime','duration','length'].some(key=>Object.prototype.hasOwnProperty.call(media,key));
    const value=String((fileRuntime ? media.runtime || media.duration || media.length : item.runtimeSeconds || item.durationSeconds || item.runtime || item.duration || meta.runtime) || '');
    const parts=value.split(':').map(Number), runtime=parts.every(Number.isFinite)?parts.reduce((n,x)=>n*60+x,0):0;
    if (!documentary && runtime>0 && runtime<2700) return true;
  }
  if (channel === '58') {
    // Reviewed recording explicitly states that its first quarter is missing.
    const source=String(media.sourceIdentifier || item.sourceIdentifier || String(item.identifier || item.id || '').split('::')[0]).replace(/^ia:/i,'');
    if(source==='nba-1977-all-star-game-west-vs-east-erving-30pts-12rbs-4stl-mc-adoo-30pts-10rbs-3stl')return true;
    const selected = [item.title,item.fileName,media.fileName,meta.title,meta.fileName].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ');
    const identity = [selected,item.identifier || item.id,item.sourceIdentifier,media.sourceIdentifier,meta.sourceIdentifier].filter(Boolean).join(' ').toLowerCase().replace(/[_./-]+/g,' ');
    const classification = [item.subject,item.subjects,item.collection,meta.subject,meta.subjects,meta.collection].filter(Boolean).join(' ').toLowerCase();
    if (/\b(?:nba\s*2k\d*|nba jam|nba live \d+|video games?|gameplay|longplay|playthrough|simulation|nintendo|snes|playstation|xbox|basketball diaries|space jam|hang time full 1995|mutant league|furious finishes)\b/.test(identity)) return true;
    if (/\b(?:highlights?|clips?|recaps?|condensed|abridged|incomplete|partial|previews?|trailers?|interviews?|podcasts?|tutorials?|workout|training|practice|watch[ -]?alongs?|no (?:game|match|event) footage|commentary only|audio only|reaction streams?|(?:first|second|1st|2nd) half|reel [1-9]|quarter [1-4])\b/.test(selected)) return true;
    if (/\b(?:cartoons?|animation|anime|sitcom|feature film|fiction film|fictional)\b/.test(classification) || /\b(?:full (?:hd )?movie|football|nfl|hockey|nhl|baseball|mlb|soccer|latino|espa[nñ]ol|dublado|(?:japanese|russian|spanish|portuguese) (?:broadcast|commentary|audio))\b/.test(selected)) return true;
    const topic = /\b(?:basketball|nba|wnba|aba all star|college hoops)\b/.test(selected+' '+classification);
    const documentary = topic && /\b(?:documentary|documentaries|basketball history|nba history|basketball biography)\b/.test(selected);
    const game = topic && /\b(?:vs?|versus|at|full (?:game|match|broadcast)|all star games?|finals|game \d+|basketball broadcast|basketball tournament|basketball championship)\b|\bbasketball\s*\d{8}\b|\bbasketball.{0,100}\b(?:home|away)\b/.test(selected);
    const index = !media.url && !item.url && !item.mediaUrl && !item.fileName && !String(item.identifier || item.id || '').includes('::');
    if (!game && !documentary && !(index && topic && /\b(?:games?|season|collection|classics)\b/.test(selected))) return true;
    const value=String(media.runtime || media.duration || item.runtimeSeconds || item.durationSeconds || item.runtime || item.duration || '');
    const parts=value.split(':').map(Number), runtime=parts.every(Number.isFinite)?parts.reduce((n,x)=>n*60+x,0):0;
    if (!documentary && runtime>0 && runtime<2700) return true;
  }
  if (channel === '55') {
    const selected = [item.title,item.fileName,media.fileName,meta.title,meta.fileName].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ');
    const identity = [selected,item.identifier || item.id,item.sourceIdentifier,media.sourceIdentifier,meta.sourceIdentifier].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ');
    const classification = [item.subject,item.subjects,item.collection,meta.subject,meta.subjects,meta.collection].filter(Boolean).join(' ').toLowerCase();
    const source = String(media.sourceIdentifier || item.sourceIdentifier || String(item.identifier || item.id || '').split('::')[0]).replace(/^ia:/i,'');
    // These reviewed legacy collections explicitly reconstruct the broadcast from fan edits.
    if (['wce93','wce96v3','recdub94','recdub2000540','re-c-dub-1995-complete','Roller_Derby'].includes(source)) return true;
    if (/\b(?:video games?|gameplay|longplay|playthrough|simulation|wwe ?2k\d*|wwf no mercy|wrestlemania 2000 nintendo|nintendo 64|n64|playstation|xbox|rollerball|whip it|the wrestler 2008|ready to rumble|no holds barred|oil wrestling|mud wrestling|bikini wrestling|straight outta compton)\b/.test(identity)) return true;
    if (/\b(?:highlights?|clips?|recaps?|condensed|abridged|incomplete|partial|trailers?|previews?|shoot interviews?|interviews?|podcasts?|tutorials?|workout|training|practice|seminars?|lectures?|watch[ -]?alongs?|no (?:match|event|fight) footage|commentary only|audio only|reaction streams?)\b/.test(selected)) return true;
    if (/\b(?:cartoons?|anime|sitcom|feature film|fiction film|fictional)\b/.test(classification) || /\b(?:full (?:hd )?movie|latino|espa[nñ]ol|dublado|(?:japanese|thai|russian|spanish|portuguese) (?:broadcast|commentary|audio))\b/.test(selected)) return true;
    const derby = /\b(?:roller derby|roller games|rollergames)\b/.test(selected);
    const wrestling = /\b(?:professional wrestling|pro wrestling|world (?:class championship|championship|wrestling federation)|wrestling society x|wrestling championship|wrestling television|wrestling tv|wrestling broadcast|wrestling match|wrestling event|wcw|wccw|njpw|wwf|wwe|ecw|tna wrestling|aew)\b/.test(selected) || /\b(?:awa|nwa)\b/.test(selected) && /\bwrestling\b/.test(selected+' '+classification);
    const program = /\bs\d{1,3}e\d{1,3}\b/.test(selected) || /\b(?:vs?|versus|full (?:show|match|event|broadcast)|episode|raw|nitro|smackdown|superstars|saturday night|wrestlemania|royal rumble|championship|wrestling society x|complete collection)\b/.test(selected) || /\b(?:19|20)\d{2}\b/.test(selected);
    const documentary = /\b(?:documentary|documentaries|ringside history|banked track history)\b/.test(selected);
    if ((!derby && !wrestling) || (!program && !documentary)) return true;
    if (/\bwwf\b/.test(selected) && /\b(?:wildlife|conservation|pandas?|nature)\b/.test(selected)) return true;
  }
  if (channel === '56') {
    // Subject tags can describe a guest actor rather than the program. Require
    // boxing-program evidence in the selected title/file, including on old shelves.
    const selected = [item.title,item.fileName,media.fileName,meta.title,meta.fileName].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ');
    const identity = [selected,item.identifier || item.id,item.sourceIdentifier,media.sourceIdentifier,meta.sourceIdentifier].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ').replace(/\b(?:with|without)(?: original)? commercial(?: break)?s\b/g,' ');
    const classification = [item.subject,item.subjects,item.collection,meta.subject,meta.subjects,meta.collection].filter(Boolean).join(' ').toLowerCase();
    if (/\b(?:killer'?s? wife|abbott and costello|rocky balboa|apollo creed|bloodsport|fox[yie] boxing|sports talk|striptease|erotic|video games?|boxing games?|gameplay|longplay|playthrough|simulation|fight night champion|fight night round|punch out|ea sports)\b/.test(identity)) return true;
    if (/\b(?:highlights?|clips?|recaps?|condensed|abridged|incomplete|partial|previews?|trailers?|press conference|interviews?|meet the press|talk of the town|rose city report|tutorials?|mittwork|workout|injuries|training|countdown show|pre fight countdown|watch[ -]?alongs?|watch part(?:y|ies)|no (?:fight|bout|event|match) footage|commentary only|audio only|reaction streams?|boxing (?:analysis|predictions?|breakdown)|fight analysis|fight predictions?|fight breakdown|now sanctioned|still fixed|fights (?:pt|part))\b/.test(selected)) return true;
    if (/\b(?:cartoons?|animation|anime|sitcom|feature film|fiction film|fictional)\b/.test(classification) || /\b(?:ufc|mma|mixed martial arts|professional wrestling|wwe|wwf)\b/.test(identity)) return true;
    const boxing = /\b(?:boxing|golden gloves|prizefight(?:ing)?|pugilis[mt]|muhammad ali|cassius clay|mike tyson|lennox lewis|evander holyfield|floyd patterson|sonny liston|jack dempsey|joe louis|max schmeling|max baer|james braddock|manny pacquiao|floyd mayweather|roberto duran|sugar ray leonard|marvin hagler|roy jones|george foreman)\b/.test(selected+' '+classification);
    const event = boxing && (/\b(?:vs?|versus)\b/.test(selected) || /\b(?:full (?:fight|bout|card|event|broadcast)|boxing (?:match|tournament|broadcast|night)|championship boxing|golden gloves)\b/.test(selected) || /\bboxing\b/.test(selected) && /\b(?:19|20)\d{2}\b/.test(selected));
    const documentary = boxing && /\b(?:documentary|documentaries|ringside history|boxing history|fallen champ)\b/.test(selected);
    if (!event && !documentary) return true;
  }
  if (['60','71','72'].includes(channel)) {
    // Judge the selected program and original identity, not incidental words
    // in descriptions of intermission coverage inside a complete broadcast.
    const sportsText = [item.title,item.identifier || item.id,item.sourceIdentifier,item.fileName,media.fileName,meta.title,meta.sourceIdentifier,meta.fileName].filter(Boolean).join(' ').toLowerCase().replace(/[_./-]+/g,' ').replace(/\b(?:with|without)(?: original)? commercial(?: break)?s\b/g,' ');
    if (/\b(?:highlights?|clips?|recaps?|condensed|abridged|incomplete|partial|previews?|trailers?|promos?|commercials?|interviews?|post match|press conference|gameplay|longplay|playthrough|video games?|simulation|ytp|youtube poop|grand slam tennis 2|andre agassi tennis|asg golf)\b/.test(sportsText)) return true;
    if (channel === '71' || channel === '72') {
      const id = String(item.identifier || item.id || '');
      const file = item.fileName || media.fileName || meta.fileName || id.split('::')[1];
      const ready = Boolean(media.url || item.url || item.mediaUrl || file);
      const selected = [item.title || meta.title,file].filter(Boolean).join(' ')
        .replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ');
      if (/\b(?:home movies?|court hearing|district court|city council|planning commission|strawberry festival|video essay|talk show|podcasts?|s\d{1,2}\s*e\d{1,3})\b/.test(selected)) return true;
      const golf = /\b(?:golf|pga|lpga|ryder cup|solheim cup|masters (?:tournament|final round)|the open championship|british open)\b/.test(selected);
      const golfProgram = /\b(?:championships?|tournament|broadcasts?|finals?|full round|first round|second round|third round|fourth round|ryder cup|solheim cup|golf history|history of golf|documentary|instruction(?:al)?|fundamentals|lesson)\b/.test(selected);
      const racquet = /\b(?:tennis|badm(?:inton|ington)|ping pong|squash|racquetball|wimbledon|roland garros|davis cup|indian wells|acapulco|usta pro circuit|wta|atp)\b|\bu ?s open\b(?! cup\b)(?=.{0,30}\b(?:men.?s|women.?s|singles|doubles|tennis)\b)/.test(selected);
      const racquetProgram = /\b(?:vs?|versus|at|match(?:es)?|tournament|finals?|semi finals?|championships?|singles|doubles|medal|session|quarter finals?|opening day|history|documentary)\b/.test(selected);
      if (ready && (channel === '71' ? !golf || !golfProgram : !racquet || !racquetProgram)) return true;
    }
    if (channel === '60' && /\b(?:pickup ?hockey|field hockey|underwater hockey|street hockey|floor hockey)\b/.test(sportsText)) return true;
    if (channel === '60') {
      const selectedTitle = String(item.title || meta.title || '');
      const readyFile = Boolean(media.url || item.url || item.mediaUrl || item.fileName || String(item.identifier || item.id || '').includes('::'));
      const hockeyProgram = /\b(?:ice ?hockey|hockey|nhl|stanley cup|iihf|world junior)\b/.test(sportsText) &&
        /\b(?:vs?|versus|at|games?|matches?|playoffs?|finals?|championships?|tournament|all star|documentary|hockey history|history of hockey|hockey legends|hockey alumni|varsity hockey)\b/.test(sportsText);
      const datedSchoolGame = /\b[a-z]{1,4}hs hockey (?:0[1-9]|1[0-2]) (?:[0-2]\d|3[01]) (?:\d{2}|\d{4})\b/.test(sportsText);
      if (readyFile && (!(hockeyProgram || datedSchoolGame) || /\b(?:podcasts?|sports talk|hockey stick graphs?)\b/.test(sportsText))) return true;
      // Full games can contain local breaks. A continuous tape listing other shows is a different program.
      if (/\b2003 06 09 wabc new york city\b/.test(sportsText) ||
          selectedTitle.includes('|') && /\b(?:nightline|jimmy kimmel live|caroline rhea show|weekend vibe|\d{1,2}\s*(?:am|pm)\s+news)\b/i.test(selectedTitle)) return true;
    }
    if (/\bea sports\b/.test(sportsText) || /\b20020617 2336 channel 5 nhl stanley cup finals and more\b/.test(sportsText)) return true;
    // The Archive source labels this recording incomplete; old editorial
    // shelf titles omitted that fact. Its source identity remains excluded.
    if (channel === '72' && /\bwimbledon wilandermcenroe 19890705\b/.test(sportsText)) return true;
  }
  if (channel) {
    const features = ['100','101','102','103','105','106','108','110','111','112','114','115','116','119','120','124','125','132','135','701'];
    const shorts = ['13','236','501','509'];
    const sportsNhl = channel === '60' && /\bnhl\b|\bstanley[-_. ]cup\b/i.test([item.title,item.identifier || item.id,item.sourceIdentifier,item.fileName,media.fileName,meta.title].filter(Boolean).join(' '));
    const floor = Math.max(Number(rules.minRuntimeSeconds) || 0, sportsNhl ? 3600 : channel === '71' ? 2700 : ['60','72'].includes(channel) ? 1800 : 0, channel === '150' ? 120 : shorts.includes(channel) ? 0 : features.includes(channel) ? 3600 : 900);
    // A selected child with missing/short metadata must not borrow the parent runtime.
    const fileRuntime = ['runtime','duration','length'].some(key => Object.prototype.hasOwnProperty.call(media,key));
    const value = fileRuntime ? media.runtime || media.duration || media.length : item.runtimeSeconds || item.durationSeconds || item.duration || item.runtime || meta.runtimeSeconds || meta.durationSeconds || meta.duration || meta.runtime;
    const parts = String(value || '').split(':').map(Number);
    const runtime = parts.every(Number.isFinite) ? parts.reduce((total,part) => total * 60 + part,0) : 0;
    // A legacy direct URL with no duration must hydrate before it can be ready.
    if (['52','53','55','56','57','58','59','61','62','63','64','65','66','68','69','70','73','74','75','76','77','78','79'].includes(channel) && !runtime && (media.url || item.url || item.mediaUrl)) return true;
    if (runtime > 0 && runtime < floor) return true;
    const international = ['106','107','114','115','119','120','151'];
    const language = String(media.language || item.language || meta.language || '').trim().toLowerCase();
    if (!international.includes(channel) && language && !/^(?:und|unknown|undetermined|n\/a)$/.test(language)
      && !/(?:^|[,; /])(?:eng|en(?:[-_][a-z]+)?|english)(?:$|[,; /])/.test(language)) return true;
  }
  const width = Number(media.width || item.width || item.videoWidth) || 0;
  const height = Number(media.height || item.height || item.videoHeight) || 0;
  const ratio = Number(media.aspectRatio || item.aspectRatio) || 0;
  if ((width > 0 && height >= width) || (ratio > 0 && ratio <= 1)) return true;
  const text = [item.title, item.description, item.subject, item.subjects, item.fileName, media.fileName,
    item.identifier || item.id, meta.title, meta.subject, meta.subjects].filter(Boolean).join(' ')
    .replace(/<[^>]+>/g, ' ').normalize('NFKD').toLowerCase().replace(/[_-]+/g, ' ');
  return /\b(?:pod\s?casts?|vodcasts?|fan\s?(?:made|film|movie|edit|production|fic)|reaction video)\b|\b(?:portrait|vertical)\s+(?:video|format|orientation|mode|footage|clip)\b|\b(?:shot|filmed|recorded|uploaded) in (?:portrait|vertical)\b|9\s*:\s*16|1080\s*[x×]\s*1920|#shorts\b|\byoutube shorts\b/.test(text)
    || /\b(?:unofficial|homemade|bootleg)\b.{0,48}\b(?:film|movie|feature|parody|remake|reconstruction)\b|\b(?:film|movie|feature|parody|remake|reconstruction)\b.{0,48}\b(?:unofficial|homemade|bootleg)\b/.test(text);
}

export function iaSportsChannel(channel) {
  const key = String(channel || '');
  return /^(?:5[0-9]|[67][0-9]|8[0-4]|130|573|nascar-classics|sports-film-room)$/.test(key);
}

export function iaSchoolSportsProgram(item = {}) {
  const meta = item.meta || {}, media = item.media || meta.media || {};
  const identity = [item.title, item.name, item.shortName, item.displayName, item.shortDisplayName, item.headline, item.strEvent, item.strLeague, item.strHomeTeam, item.strAwayTeam,
    item.fileName, item.identifier, item.id, item.sourceIdentifier, item.source_identifier, item.sourceTitle,
    item.subject, item.subjects, item.tags, item.category, item.cat, item.level, item.league,
    item.account, item.channelTitle, item.tvgId, item.provider,
    meta.title, meta.fileName, meta.identifier, meta.sourceIdentifier, meta.subject,
    media.fileName, media.sourceIdentifier, media.sourceTitle,
    ...[item.url, item.mediaUrl, item.sourceUrl, media.url].filter(Boolean)
      .map(value => String(value).replace(/^https?:\/\/[^/]+/i, '').split(/[?#]/, 1)[0])]
    .filter(Boolean).map(value => {
      try { return decodeURIComponent(String(value)); } catch (_) { return String(value); }
    }).join(' ').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2').replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase().replace(/[^a-z0-9\s]+/g, ' ').replace(/\s+/g, ' ');
  // Untagged state-meet tapes are identified as high-school meets in their Archive descriptions.
  if (/\b(?:1990 west virginia|1992) state track meet laidley field charleston west virginia\b/.test(identity)) return true;
  if (/\bvarsity\b/.test(identity) && !/\b(?:college|university|collegiate|ncaa|naia)\b/.test(identity)) return true;
  return /\b(?:high\s*schools?|secondary schools?|interscholastic|junior varsity|nfhs|fhsaa|ghsa|ghsaa|ihsa|ihsaa|mhsaa|nhiaa|ohsaa|osaa|piaa|tssaa|khsaa|nchsaa|uil|wihsaa|wiaa|(?:boys|girls) (?:varsity|(?:(?:district |regional )?(?:basketball|football|baseball|soccer|softball|hockey|volleyball|wrestling)))|cif (?:state|southern|central|north coast|san diego|los angeles)|prep (?:sports|athletics|football|basketball|baseball|soccer|softball|hockey|volleyball|wrestling|championships?)|hs (?:vs|versus|football|basketball|baseball|soccer|softball|hockey|volleyball|wrestling)|jv (?:game|final|football|basketball|baseball|soccer|softball|hockey|volleyball|wrestling))\b/.test(identity);
}

export const IA_REVIEWED_UPSCALE_FILES = Object.freeze({
  "outsidelaw4k": "outsidelaw4k.ia.mp4",
  "love-affair-4-k": "LoveAffair4K.ia.mp4",
  "notre-4-k": "Notre4K.ia.mp4",
  "sage-brush-4-k": "SageBrush4K.ia.mp4",
  "cyrano-4-k": "Cyrano4K.ia.mp4",
  "teenagers-from-outer-4-k": "TeenagersFromOuter4K.ia.mp4",
  "the-star-packer-4-k": "TheStarPacker4K.ia.mp4",
  "nothing-scared-4-k": "NothingScared4K.ia.mp4",
  "danger-lights-4-k": "DangerLights4K.ia.mp4",
  "the-southerner-4-k": "TheSoutherner4K.ia.mp4",
  "the-stranger-4-k": "TheStranger4K.ia.mp4",
  "the-terror-4-k": "TheTerror4K.ia.mp4",
  "red-house-4-k": "RedHouse4K.ia.mp4",
  "doa-4-k": "DOA4K.ia.mp4",
  "golden-arms-4-k": "GoldenArms4K.ia.mp4",
  "the-last-time-isaw-paris-4-k": "TheLAstTimeISawParis4K.ia.mp4",
  "the-chase-pnm": "The.Chase.1946.1080p.BluRay.H264.AAC-RARBG.ia.mp4",
});

export function iaReviewedFileAllowed(item, channel) {
  if (!item || typeof item !== 'object') return false;
  const media = item.media || {}, id = String(item.identifier || item.id || '');
  const source = String(media.sourceIdentifier || item.sourceIdentifier || id.split('::')[0]).replace(/^ia:/i, '');
  let file = String(media.fileName || item.fileName || id.split('::')[1] || '');
  if (!file) { try { file = decodeURIComponent(new URL(media.url || item.mediaUrl || item.url).pathname.split('/').pop()); } catch (_) {} }
  file = file.split('/').pop();

  const station = String(channel);
  const title = String(item.title || '');
  if (!SourcePrograms.archiveHolidayProgramAllowed(station, item) || !SourcePrograms.archiveMusicProgramAllowed(station, item)) return false;
  if (station === '18') {
    const selected = [source, title, file].join(' ').replace(/[_-]+/g, ' ');
    if (!iaReviewedTvFamily(item, station) ||
        /\b(?:emergency call|rescue 911|clinical training|surgical training|medical tutorial|full movie|feature film|behind the scenes|deleted scenes|short clip|title sequence)\b/i.test(selected)) return false;
  }
  if (station === '19') {
    const selected = [source, title, file].join(' ').replace(/[_-]+/g, ' ');
    if (/\b(?:animated series|animation collection|anime|fan remake|reunion special|behind the scenes|deleted scenes|title sequence)\b/i.test(selected)) return false;
    const year = Number(item.broadcastYear || item.meta?.broadcastYear || item.year || item.meta?.year);
    const sitcom = /\b(?:classic (?:television|tv) sitcom|(?:family|domestic|workplace|ensemble) sitcom|situation comedy)\b/i;
    const evidence = [title, file, item.subject, item.subjects, item.meta?.subject].join(' ');
    if (!iaReviewedTvFamily(item, station) && !(year >= 1950 && year <= 1985 && sitcom.test(evidence))) return false;
  }
  if (station === '20') {
    // September's scheduled TV listings survived news preemptions. Admit
    // only reviewed tapes from that stretch of the TV News Archive.
    if (/^judge[_-]rinder[_-]\d{8}[_-]0500$/i.test(source)) return false;
    if (/^[a-z0-9]+[_-]200109(?:1[1-9]|20)[_-]\d{6}(?:[_-]|$)/i.test(source)) {
      const reviewed = [
        'wsbk_20010913_180000_the_peoples_court', 'wsbk_20010914_180000_the_peoples_court',
        'wsbk_20010917_180000_the_peoples_court', 'wsbk_20010914_213000_judge_judy',
        'wsbk_20010917_213000_judge_judy',
      ];
      if (!reviewed.includes(source.toLowerCase())) return false;
    }
  }
  if (station === '14') {
    // Require original collection provenance or a reviewed companion upload.
    const collections = [item.collection, item.collections, item.meta?.collection, item.meta?.collections]
      .join(';').toLowerCase().split(/[,;|\s]+/);
    const reviewed = [
      'themacin1985', 'amigaand1985', 'unix1985', 'lowendco1985', 'cc1301_windows_95', 'cc1232_internet',
      'windows30', 'dvd1011999', 'smarttv95', 'midimusic', 'osbrowse2002', 'wireless2001', 'mp3secre2001',
      'preventi2002', 'easywebc2001', 'cc1337', 'cc1339', 'atarikeepingintouch',
      'engineering6_microcomputer_interface', 'john-brandstetter-aka-johnny-turbo',
      'vcf5johntoolecomputerhistorymuseum', 'terminal-madness-a-1980-documentary-about-personal-computers',
      'the-apple-iie-the-most-personal-computer-1983', 'vcf5jeriellsworth--commodoreone',
      'stateoftheartofcomputeranimation1988', 'vcf5-brucedamer-birthofthegui', 'kansasfest1998keynote-mikewesterfield',
      'kansasfest1998introduction', 'the-machine-that-changed-the-world-5',
    ];
    if (!collections.includes('computerchronicles') && !reviewed.includes(source.toLowerCase())) return false;
    const label = [source, title, file].join(' ').replace(/[_-]+/g, ' ');
    const tags = [item.subject, item.subjects, item.meta?.subject, item.meta?.subjects].join(';').split(/[,;|]/);
    if (/\b(?:serial experiments lain|pax (?:east|west|prime)|lectures?|in hindi)\b/i.test(label) ||
        tags.some(tag => /^\s*(?:anime|anime vhs|retro anime|anime (?:series|episode))\s*$/i.test(tag))) return false;
  }
  if (station === '17') {
    // Topics such as "interview" can match almost anything. Use a broadcast's
    // series or credited host from its actual title or source filename.
    const label = [title, file, source, item.seriesTitle, item.meta?.title, media.sourceTitle]
      .join(' ').toLowerCase().replace(/[^a-z0-9]+/g, ' ');
    const series = /\b(?:dick cavett show|merv griffin show|mike douglas show|arsenio hall show|roseanne show|phil donahue show|graham norton show|tomorrow (?:show|with tom snyder)|later with bob costas|jimmy kimmel live|politically incorrect with bill maher|(?:the )?daily show with (?:jon stewart|craig kilborn))\b/;
    const creditedHost = /\b(?:late night|late show|late late show|tonight show|tonight) (?:with|starring) (?:steve allen|jack paar|johnny carson|jay leno|conan o brien|david letterman|tom snyder|craig kilborn|craig ferguson|jimmy fallon|seth meyers|stephen colbert)\b/;
    if ((!series.test(label) && !creditedHost.test(label)) || /\b(?:jackson s? variety|jacksons variety|variety 77 the year in entertainment|creepshow)\b/.test(label)) return false;
  }
  // This exact cable-access upload decoded but displayed a black screen in Chrome.
  if (station === '15' && source.toLowerCase() === 'kellytv-episode6formanhattanneighborhoodnetworkkellytv263') return false;
  if (station === '11') {
    // Use the original broadcast year, which can differ from the upload date.
    const year = Number(item.broadcastYear || item.meta?.broadcastYear || item.year || item.meta?.year);
    if (Number.isInteger(year) && year >= 1900 && year < 1980) return false;
    if (!year && /\b19[0-7]0s\s+(?:(?:american|family|british|television|tv)\s+){0,2}(?:sitcom|television series|tv series)\b/i.test(title)) return false;
  }
  if (station === '12') {
    if (String(media.type || item.type).toLowerCase() === 'audio' || /\baudio only\b/i.test([source, title, file].join(' ').replace(/[_-]+/g, ' '))) return false;
    // A numismatic video used the name of the actual game show in its title.
    const selected = [title, file, item.meta?.title].filter(Boolean).join(' ').replace(/[_-]+/g, ' ');
    if (/\b(?:strike it rich with (?:these|your) coins|coin collecting|coin roll hunting|(?:washington )?quarters? worth (?:huge )?money)\b/i.test(selected)) return false;
  }
  if (station === '13') {
    // A complete show can carry original ads without being an ad reel.
    const selected = [title, file, item.meta?.title].filter(Boolean).join(' ').replace(/[_-]+/g, ' ');
    if (/\b(?:full (?:episode|broadcast|game|match|film|movie)|with (?:original )?commercials|commercials included)\b/i.test(selected)
      && !/\b(?:(?:commercial|advertising|ad) (?:breaks?|blocks?|reels?|compilation)|compilation of (?:tv )?commercials)\b/i.test(selected)) return false;
  }
  if (station === '2') {
    if (/^brian-hendersons-bandstand(?:-|$)/i.test(source)) return false;
    // A collection tag cannot turn a modern broadcast into vintage network TV.
    const meta = item.meta || {};
    const selected = String(title || meta.title || '').split(/\s+·\s+/).pop();
    const path = String(media.fileName || item.fileName || id.split('::')[1] || file);
    const yearsIn = value => String(value || '').match(/(?:19|20)\d{2}(?=\d{4}(?:\D|$)|\D|$)/g) || [];
    const fileYears = yearsIn([selected, path].join(' '));
    const dateYears = yearsIn(item.broadcastYear || meta.broadcastYear || item.year || meta.year || item.date || meta.date);
    const sourceYears = yearsIn(source);
    const years = fileYears.length ? fileYears : dateYears.length ? dateYears : sourceYears;
    if (!years.length || years.some(year => Number(year) < 1950 || Number(year) > 1969)) return false;
    if (/(?:^|[_-])20\d{6}(?=[_-]|$)/.test(source) && !fileYears.length) return false;
    const program = [title || meta.title, path, item.seriesTitle, meta.seriesTitle].join(' ').replace(/[_-]+/g, ' ');
    const evidence = [program, item.subject, item.subjects, meta.subject, meta.subjects].filter(Boolean).join(' ');
    if (/\b(?:feature film|training film|industrial film|commercial compilation|color bars|reactions?|podcasts?|fan[ -]?made|tv retrospective|title sequence)\b/i.test(evidence)) return false;
    if (!/\b(?:classic (?:television|tv)|network television|television series|sitcom|situation comedy|(?:television )?variety show|television variety|anthology (?:series|drama)|live television|game show|quiz show|public affairs|newsreel|jack benny|burns and allen|i married joan|four star playhouse|you asked for it|your hit parade|garry moore show|beat the clock|price is right|strike it rich|what['’]s my line|i['’]ve got a secret|to tell the truth|password)\b/i.test(evidence)) return false;
  }
  if (/^(?:10[0-9]|11[0-7]|119|120|124|125|13[1-6]|575|70[01])$/.test(station)) {
    // Search terms like "crime" or "western" also match civic events, games
    // and geography. Check the selected file as well as cached upload metadata.
    const meta = item.meta || {};
    const clean = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z0-9]+/g, ' ');
    const program = clean([title, file, source, meta.title, media.sourceTitle].join(' '));
    const subjects = [item.subject, item.subjects, meta.subject, meta.subjects].join(' ').trim();
    const tags = clean([subjects, item.collection, meta.collection, item.category, meta.category].join(' '));
    if (/\b(?:live stream(?:ing)?|livestream(?:ing)?|gameplay|walkthrough|lets play|let s play|book study|bible study|church service|city council meeting|public hearing|interfaith coalition|parking garage committee|(?:hate crime|community|candidate|public|town hall) forum|panel discussion)\b/.test(program)) return false;
    if (/\b(?:public access tv|community access television|government access (?:tv|channel)|college football|college basketball|committee meeting|amherst media|twitch stream|video game playthrough)\b/.test(tags) ||
        /\b(?:live stream|livestream|let s play)\b/.test(tags) && /\bvideo games?\b/.test(tags)) return false;
    if (/\b(?:with (?:audio )?commentary by|audio commentary track)\b/.test(program)) return false;
    if ((station === '102' || station === '108') && /\b(?:version en espanol|dublado)\b/.test(program)) return false;
    // A collection's tags describe the whole upload. Check the actual feature
    // file when a TV season, filmography or producer collection is mixed.
    const selected = clean(file || title);
    if (['100','102','108'].includes(station) &&
        (/\b(?:s\d{1,2} ?e\d{1,3}|season \d+ episode \d+|tv series|complete series)\b/.test(program) ||
         /\b(?:e|ep|episode) ?\d{1,3}\b/.test(program) && /\b(?:complete|episodes|television|series)\b/.test(tags + ' ' + clean([title, meta.title, media.sourceTitle].join(' '))))) return false;
    if (station === '100') {
      if (/\b(?:slasher|horror film|horror movie|monster movie)\b/.test(tags) &&
          !/\b(?:sci ?fi|science fiction|kaiju|godzilla|gamera|alien[s]?|mutant[s]?|atomic|radioactive|spacecraft)\b/.test(tags + ' ' + program)) return false;
      if ((source === '20220110_20220110_1602' || /\bgeorge pal collection\b/.test(program)) &&
          !/\b(?:atlantis the lost continent|destination moon|conquest of space|when worlds collide|war of the worlds|the time machine|the power|doc savage)\b/.test(selected)) return false;
    }
    if (station === '108') {
      if ((source === 'filmography-sydney-greenstreet' || /\bfilmography sydney greenstreet\b/.test(program)) &&
          !/\b(?:maltese falcon|across the pacific|casablanca|background to danger|the mask of dimitrios|the conspirators|the verdict|three strangers|the woman in white|conflict|the unsuspected|the velvet touch|the big steal|flamingo road)\b/.test(selected)) return false;
      if (/\b(?:body cam footage|police recordings|(?:sandy ?hook|crime scene) archive|documents cams calls)\b/.test(program)) return false;
      if (/\b(?:slasher|concert footage)\b/.test(tags) && !/\b(?:neo noir|film noir)\b/.test(tags)) return false;
    }
    if (station === '102') {
      // Reused search keywords on video reuploads can include "western blot"
      // and "cowboy" even on WWII features. Require independent title evidence.
      if (/\b(?:aerial gunner|ww ?(?:ii|2) film)\b/.test(program) ||
          /\bwestern blot\b/.test(tags) && !/\b(?:western|cowboy|gunslinger|frontier)\b/.test(clean(title))) return false;
      // Do not promote unclassified social uploads or religious compilations
      // via promotional cowboy tags on an otherwise unrelated edition.
      if (/\b(?:lds movie|book of mormon)\b/.test(tags) ||
          /^youtube-/i.test(source) && /\bpeople blogs\b/.test(tags) && /^\s*[\u0600-\u06ff]/.test(title)) return false;
      if (/\b(?:miniseries|mini series|anime|tv series)\b/.test(tags) || /\bkamui no ken\b/.test(program)) return false;
      if (/\b(?:western (?:mt|montana|state|county) fair|(?:years of (?:the )?(?:hollywood )?|anos de )western|history of (?:the )?(?:hollywood )?western|america enters the war|stalingrad|world war (?:ii|2|two)|ww ?(?:ii|2)|western (?:europe(?:an)?|germany|hemisphere|civilization))\b/.test(program)) return false;
      // "Western" has to be a genre tag or part of a film description.
      // A place name, railway, or school in the title is not genre evidence.
      const genre = [item.subject, item.subjects, meta.subject, meta.subjects]
        .flat().filter(Boolean).flatMap(s => String(s).split(/[,;|]/)).map(s => clean(s).trim());
      const westernTag = genre.some(t => /^(?:(?:classic|american|italian|spaghetti|neo|revisionist) )?westerns?$/.test(t));
      const westernFilm = /\b(?:(?:spaghetti|neo|revisionist) western|western (?:films?|movies?|feature|drama|comedy)|cowboys?|cowgirls?|gunslingers?|wild west|old west|frontier movie|horse opera)\b/.test(tags + ' ' + program);
      if (!westernFilm && (genre.length && !westernTag ||
          /\b(?:western (?:front|land|europe|germany|civilization|conference|australia|michigan|massachusetts|railway)|war film|war movie|world war (?:ii|2|two)|ww ?(?:ii|2)|documentary)\b/.test(tags + ' ' + program))) return false;
    }
  }
  if (station === '108') {
    if (source.toLowerCase() === 'razor-fist-arcade-fallen-aces') return false;
    // Feature-length documentary episodes can lack TV episode markers.
    const documentarySource = '1-ganandose-la-confianza-del-monstruo';
    if (source.toLowerCase() === documentarySource ||
        id.split('::')[0].replace(/^ia:/i, '').toLowerCase() === documentarySource ||
        /\/(?:download|items)\/1-ganandose-la-confianza-del-monstruo(?:[/?#]|$)/i.test(media.url || item.mediaUrl || item.url || '')) return false;
    const formatTags = [item.subject, item.subjects, item.category, item.meta?.subject, item.meta?.subjects, item.meta?.category]
      .join(';').toLowerCase().split(/[;,|]/).map(tag => tag.trim());
    if (formatTags.some(tag => /^(?:(?:(?:true crime|crime) )?(?:documentary series|docuseries)|(?:true crime|crime) documentar(?:y|ies)|serie documental)$/.test(tag))) return false;
    // A mixed Archive upload can pass a broad Documentary tag to its feature files.
    if (formatTags.some(tag => /^(?:documentary|documentaries|documental)$/.test(tag)) &&
        !formatTags.some(tag => /^(?:film noir|neo[- ]noir|crime drama|crime thriller|fiction feature)$/.test(tag))) return false;
    const seriesLabel = [title, media.sourceTitle, item.seriesTitle, item.meta?.title].join(' ');
    if (/\b(?:conversations with a killer|conversaciones con un asesino serial)\b.{0,120}\b(?:tapes|cintas)\b/i.test(seriesLabel)) return false;
    if (source === 'animal-kingdom-david-michod-2010-spa' && /\)\s+SPA(?:\.|$)/i.test(file || title)) return false;
    const programLabel = [source, title, file].join(' ').replace(/[._-]+/g, ' ');
    if (/^(?:gaming|video games?|lets play)$/i.test(String(item.category || item.meta?.category || '').trim()) ||
        /\b(?:game ?play|longplay|speedrun|playthrough|gaming live ?stream|game live ?stream|live ?stream gaming)\b/i.test(programLabel) ||
        /\b(?:gaming live ?stream|video game (?:playthrough|walkthrough|stream))\b/i.test(String(item.subject || item.subjects || item.meta?.subject || ''))) return false;
    if (source === '11th-hour' || /^(?:ccp-red-house|edgar-von-ghoul[-_]|homv-)/i.test(source) ||
        /\b(?:classic cinema plus|midnight chillers|midnight shock theat(?:er|re)|house of master vyle)\b/i.test(programLabel)) return false;
    // A long TV episode still carries an episode marker even when tagged as noir.
    if (/\b(?:s\s*\d{1,2}\s*e(?:p)?\s*\d{1,3}|season\s*\d{1,2}\s*episode\s*\d{1,3})\b/i.test(programLabel)) return false;
    if (/\b(?:scored with (?:new )?ai music|ai generated (?:score|soundtrack|music))\b/i.test(programLabel)) return false;
    if (/\bcharles[\W_]+laughton[\W_]+directs[\W_]+the[\W_]+night[\W_]+of[\W_]+the[\W_]+hunter\b/i.test([source, title, file].join(' '))) return false;
  }
  if (station === '124') {
    const program = title.split(/\s+[·—]\s+/).at(-1);
    const selected = [program, file].join(' ').replace(/[._-]+/g, ' ');
    const identity = [source, media.sourceTitle, title, file].join(' ').replace(/[._-]+/g, ' ');
    if (/^(?:hammer-frankenstein-film-music|alejandro-jodorowsky-el-ladron-del-arcoiris|homv-)/i.test(source) ||
        /\b(?:hammer frankenstein film music|the rainbow thief|the flesh and the fury|x posing twins of evil|house of master vyle|orwell.s nightmare|masks of death|everyman\b.{0,80}\bfrankenstein|frankenstein\b.{0,80}\beveryman)\b/i.test(identity) ||
        /\b(?:superintendent|school committee|school board)\b.{0,100}\b(?:interview|meeting)\b|\binterview\b.{0,100}\b(?:superintendent|school committee|school board)\b/i.test(identity) ||
        /\b(?:documentary|featurettes?|bonus features?|behind the scenes|making of|trailers?|deleted scenes|dvd menu|tv movie|television movie|tv series|television series|s\s*\d{1,2}\s*e\s*\d{1,3}|episode\s*\d{1,3})\b/i.test(selected) ||
        /\b(?:(?:cast|director|exclusive|extended|bonus) interviews?|interview with (?!the vampire\b))\b/i.test(selected)) return false;
    const subject = item.subject || item.subjects || item.meta?.subject || item.meta?.subjects || '';
    const theme = /\b(?:hammer (?:horror|films?(?: productions)?)|amicus (?:films?|productions)|gothic (?:horror|cinema))\b/i;
    const titleKey = value => value.toLowerCase().replace(/[._-]+/g, ' ').replace(/\bdr\s+(?=jekyll\b)/g, 'doctor ')
      .replace(/^\s*(?:#?\d{1,2}\s+)?(?:the\s+)?/, '').replace(/[^a-z0-9]/g, '');
    const work = titleKey(program.replace(/\b(?:19|20)\d{2}\b.*$/, '').replace(/\b(?:full movie|full film|blu-?ray|dvdrip)\b.*$/i, ''));
    const known = /^(?:bridesofdracula|doctorjekyll|twofacesofdoctorjekyll|xtheunknown|satanicritesofdracula)$/.test(work);
    // Metadata-only parents can be searched and hydrated. A playable row needs
    // a selected file that identifies the same work as the displayed title.
    if (file || media.url || item.url || item.mediaUrl) {
      const runtime = Number(media.runtime || item.runtimeSeconds || item.meta?.runtime || item.runtime);
      if (media.type === 'audio' || item.type === 'audio' || runtime > 0 && runtime < 3000) return false;
      // Transport metadata for this reviewed airing uses a truncated EPG filename.
      if (source === 'The_Woman_in_Black_2_Angel_of_20191127_0100' &&
          file === 'The Woman in Black 2_ Angel of____20191127_0100.mp4' && work === 'womaninblackangelofdeath') return true;
      if (!work || !file || !titleKey(file).startsWith(work)) return false;
      const feature = /\b(?:19|20)\d{2}\b|\b(?:full|complete|feature)[ -]+(?:film|movie)\b/i;
      if (!known && (!theme.test([selected, subject].join(' ')) || !feature.test(selected))) return false;
    }
  }

  if (String(channel) === '575') {
    // Match reviewed Archive files, because a resolution claim in an upload
    // title proves neither the selected derivative's size nor its content.
    const expected = Object.prototype.hasOwnProperty.call(IA_REVIEWED_UPSCALE_FILES, source.toLowerCase()) && IA_REVIEWED_UPSCALE_FILES[source.toLowerCase()];
    if (!expected) return false;
    if (file || media.url || item.mediaUrl || item.url) {
      const height = Number(media.height || item.height), width = Number(media.width || item.width);
      if (file !== expected || String(media.type || item.mediaType || item.type || '') === 'audio'
        || (height > 0 && height < 1080) || (width > 0 && height > 0 && width <= height)) return false;
    }
  }
  if (String(channel) === '502') {
    // These original tape files repeatedly stalled before decoding a frame.
    if (file === 'tape.mp4' && /^vintage-commercials-tvh(?:4a-66th|6b-69th)-academy-awards-/i.test(source)) return false;
    const evidence = [item.title, source, file, item.subject, item.subjects].filter(Boolean).join(' ').replace(/[_-]+/g, ' ');
    if (/\b(?:home movies?|wedding videos?|footage of a wedding|camcorder footage|private party)\b/i.test(evidence)) return false;
    if (!/\b(?:off air|woc|with (?:original )?(?:commercials|ads)|(?:vhs|betamax) (?:capture|recording|aircheck)|(?:broadcast|taped|recorded) (?:on |from )?(?:vhs|betamax)|television aircheck)\b/i.test(evidence)) return false;
  }
  if (String(channel) === '709') {
    if (/\b(?:this week in plymouth|chamber of commerce)\b/i.test(String(item.title || ''))) return false;
    const title = String(item.title || '').replace(/^Thanksgiving TV\s*[·:–—-]\s*/i, '');
    const selected = [title,source,file].join(' ').replace(/[_-]+/g, ' ');
    if (/\b(?:home movies?|personal footage|football|basketball|thanksgiving game|twitch|podcasts?|fan ?made|stock music|b roll|bloopers|highlights?|how to|clip|commercial compilation)\b/i.test(selected)) return false;
    if (!/\b(?:thanksgiving|turkey day)\b|\bmacys?(?:thanksgiving)?(?:day)?parade\b/i.test(selected)
      && !/^(?:Liberace_Thanksgiving|DayofTha1951|AsWeLikeIt|RootieTootieParty11231953|TheGeorgeGobelShow)$/i.test(source)) return false;
    if (/\bparade\b/i.test(selected) && !/\b(?:thanksgiving|turkey day|macy.s)\b|macys?(?:thanksgiving)?(?:day)?parade/i.test(selected)) return false;
  }
  if (String(channel) === '131' && /\b(?:daycare\s*of\s*the\s*dead|halloween safety)\b/i.test([item.title,source,file].join(' ').replace(/[_-]+/g, ' '))) return false;
  // Both uploads of the 1950 premiere repeatedly failed the first-frame check.
  // Other Jack Benny episodes remain eligible.
  if (String(channel) === '10' && /^(?:501028TheJackBennyProgramS01e01PremiereShow|19501028TheJackBennyProgramDinahShore)$/i.test(source)) return false;
  // This original opens in Chromium without a video track. Keep the playable IA derivative.
  if (source === 'get-smart' && file === 'Get Smart S01E01 (Mr. Big).mp4') return false;
  if (String(channel) === '705' && source.toLowerCase() === '2-italian-guys-halloween') return false;
  // This parent's numbered original MP4 names were playlist labels, not files.
  // Only the separately listed numbered .ia.mp4 derivatives actually exist.
  if (source === 'halloween-cartoon-collection_20231022' && /^\d{2}-(?:19|20)\d{2}\b/.test(file) && !/\.ia\.mp4$/i.test(file)) return false;
  // A saved episode must never play another child while retaining its title.
  // Origin/encoding alternatives may differ; the Archive parent and program may not.
  const selected = String(media.fileName || item.fileName || id.slice(id.indexOf('::') + 2));
  if (source === 'colonialnaturalist' && /^colonialnaturalistreel[12]\.mp4$/i.test(selected)) return false;
  if (source === 'mr.-rhodes-s-1e-08-looking-for-mrs.-goodbar-episode-8' && selected === 'Mr Rhodes- s1e06 - Huge - Mr Rhodes - 1.06.ia.mp4') return false;
  if (id.includes('::') && /\.(?:mp4|m4v|webm|ogv|mov|mp3|ogg|m4a|flac)$/i.test(selected)) {
    const decode = value => { try { return decodeURIComponent(value); } catch (_) { return value; } };
    const program = value => String(value).replace(/(?:\.ia)?\.(?:mp4|m4v|webm|ogv|mov|mp3|ogg|m4a|flac)$/i, '').replace(/[._-](?:512kb|h264|h\.264|mpeg4|avc)$/i, '');
    const urls = [media.url || item.mediaUrl || item.url].concat(media.alts || item.alts || []).filter(Boolean);
    for (const url of urls) {
      const path = String(url).match(/^https?:\/\/(?:[a-z0-9.-]+\.)?archive\.org\/(?:download|\d+\/items)\/([^/]+)\/([^?#]+)/i);
      if (path && (decode(path[1]) !== id.split('::')[0].replace(/^ia:/i, '') || program(decode(path[2])) !== program(selected))) return false;
    }
  }
  // This DVD parent has continuation chunks; title _1 alone is not a full episode.
  if (source === 'vts-01-1_20231104' && (!file || /^VTS_\d+_\d+(?:\.ia)?\.mp4$/i.test(file))) return false;
  const identity = [item.title, source, file].join(' ').toLowerCase().replace(/[_-]+/g, ' ');
  if (String(channel) === '51') {
    if (/\b(?:podcast|reactions?|video game|simulation|full audio only|radio only|draft talk|prank(?:s|ed|ing)?\b|vlogs?\b|fantasy football|city council|county commission meeting|pro strategy football|action!? pc football|strat o matic|football mogul|axis football|tecmo (?:super )?bowl|retro bowl|nfl 2k)|(?<!\bjohn )\bmadden\s+(?:(?:nfl\s+)?\d{2,4}|gameplay|playthrough)\b/i.test(identity)) return false;
    const broadcast = source.match(/^([a-z0-9]{3,12})_(?:19|20)\d{6}_\d{6}_(.+)$/i);
    if (broadcast && !/^nfl/i.test(broadcast[1]) && !/\b(?:nfl|football|super bowl|hard knocks|gridiron|america'?s game|america s game)\b/i.test(broadcast[2].replace(/_/g,' '))) return false;
    const topic = /\b(?:nfl|football|super bowl|hard knocks|gridiron|sabol|facenda|a football life|inside the nfl|america'?s game|america s game|steel curtain|doomsday defense|fearsome foursome|monsters of the midway|purple people eaters|new york sack exchange|greatest show on turf|giants (?:yearbook|forever)|jersey guys rooting for big blue)\b|\bwk\s*\d{1,2}\b.*\bgotw\b/i;
    const parts = String(item.title || item.meta && item.meta.title || '').replace(/[_-]+/g,' ').split(/\s+(?:\u00c2)?·\s+/), selectedTitle = parts[parts.length-1];
    const fileTitle = file.replace(/(?:\.ia)?\.[^.]+$/,'').replace(/[._-]+/g,' ');
    if (/\b(?:nba|wnba|76ers|college basketball|bcs championship|mlb|nhl|premier league|rugby|ufc)\b/i.test(selectedTitle + ' ' + fileTitle)) return false;
    const genericName = /^(?:vts\s*\d+(?:\s+\d+)*|(?:episode|ep|part|reel|disc|disk|video|chapter)\s*\d+[a-z]?|\d+)$/i, generic = genericName.test(fileTitle || selectedTitle) && genericName.test(selectedTitle);
    if (!topic.test(selectedTitle) && !topic.test(fileTitle) && !(generic && topic.test(parts.slice(0,-1).join(' ')))) return false;
  }
  // Incidental NFL tags cannot turn a newscast or the wrestling film named
  // "Hard Knocks" into football programming, including in old saved shelves.
  if (String(channel) === '51' && /\b(?:cbs this morning|cbs evening news|nbc nightly news|abc world news|early today|world business|eyewitness news|(?:morning|evening|nightly|world|local) news|news at \d{1,2}|wwf|wwe|wcw|ecw|mick foley|pro wrestling)\b/.test(identity)) return false;
  if (String(channel) === '209') {
    // Collection subjects describe every sibling together. They cannot qualify
    // Peeping Tom just because another film is about missing aircraft.
    const topic = /\b(?:aviation|aircraft|airplanes?|aeroplanes?|airships?|airlines?|airports?|aviators?|helicopters?|zeppelins?|air\s+forces?|flight|flying fortress|fighter jets?|corsair|tomcat|vulcan bomber|dogfights?)\b/i;
    const title = String(item.title || '').replace(/[_-]+/g, ' '), parts = title.split(/\s+·\s+/);
    const child = parts.length > 1 ? parts[parts.length - 1] : title;
    if (/\bled zeppelin\b|\bpublic art\b/i.test(child)) return false;
    const fileTitle = file.replace(/(?:\.ia)?\.[^.]+$/, '').replace(/[._-]+/g, ' ');
    const genericChild = /^(?:(?:episode|ep|part|reel|disc|disk|video|chapter)\s*\d+[a-z]?|\d+)$/i.test(child.trim());
    const reviewed = (source === 'cstmaah_000052' && /^cstmaah_000052_access(?:\.ia)?\.mp4$/i.test(file))
      || (source === 'ARC-39163' && /^ARC-39163(?:\.ia)?\.mp4$/i.test(file))
      || (source === '33-312' && /^33-312-r1(?:\.ia)?\.mp4$/i.test(file))
      || (source === '200594_Hawaii_at_Your_Wingtip' && file === '200594_Hawaii_at_Your_Wingtip_master.intros.mp4')
      || (source === 'the-big-plane-trip-b-1-t-00' && file === 'THE_BIG_PLANE_TRIP-B1_t00.ia.mp4');
    if (/\b(?:commission(?:ers)?|authority|council|board)\s+(?:meetings?|sessions?)\b|\b(?:phone|airplane mode)\b/i.test(child)) return false;
    if (!reviewed && !topic.test(child) && !topic.test(fileTitle)
      && !(parts.length > 1 && genericChild && topic.test(parts.slice(0, -1).join(' ')))) return false;
  }
  // Actor/show names also appear in long discussion programs. Their format
  // identity must not pass as an episode merely because the subject names a sitcom.
  if (station === '10') {
    // Check the file as well as the collection label. Upload year and topic
    // tags alone cannot distinguish a recently digitized sitcom from an event.
    const label = [source, title, file, media.sourceTitle, item.meta?.title, item.name]
      .filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z0-9]+/g, ' ');
    if (/\b(?:american tv with mitchell hadley|(?:television|tv|sitcom) (?:history )?(?:discussion|retrospective|video essay|analysis)|(?:discussion|retrospective|video essay) (?:about|of) (?:classic )?(?:television|tv|sitcoms?))\b/.test(label)) return false;
    if (/\b(?:mufon|ufo (?:conference|convention|symposium)|(?:assembly|congressional|legislative|capitol) (?:update|report|briefing)|teamsters charity show|mtv guest vj hour|nelvanamation|(?:city council|school board|town hall|county commission) (?:meeting|session)|(?:house|senate) (?:v|vs|versus) (?:senate|house))\b/.test(label)) return false;
    const episode = /\b(?:s\d{1,2}\s*e\d{1,3}|\d{1,2}x\d{1,3}|episodes?|season\s*(?:\d+|one|two|three)|complete series|sitcom|airdate)\b/.test(label);
    if (!episode) {
      // Broad comedy and actor tags match theatrical features as well as TV.
      const subjects = [item.subject, item.subjects, item.meta?.subject, item.meta?.subjects, item.collection].filter(Boolean).join(' ')
        .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const tv = /\b(?:classic (?:television|tv)|sitcoms?|situation comedy|(?:tv|television) (?:series|show|comedy|drama|episode)|(?:anthology|comedy|detective|western) series|variety (?:show|hour)|kinescope|golden age television)\b/;
      if (/\b(?:ordinary people vhs|change of habit 1969|college holiday 1936|pray for the wildcats 1974|\d+ years of (?:tv|television)\d*|feature film|full movie|motion picture|theatrical release)\b/.test(label)) return false;
      if (!tv.test(label) && !tv.test(subjects) &&
          /\b(?:feature films?|motion pictures?|theatrical films?|movies?|film noir|vhs rip|dvd rip|full length film|public affairs|community events?|local news|conferences?|sports coverage|press briefings?)\b/.test(subjects)) return false;
    }
    const event = /\b(?:softball|baseball|basketball|football|volleyball|hockey|soccer) (?:game|match|tournament|championship|playoffs?)\b/;
    if (event.test(label) && /\b(?:19[0-9]{2}|20[0-9]{2}|congressional|varsity|high school|vs?|versus|college|charity|annual|little league|state finals)\b/.test(label)
        && !episode) return false;
  }
  // Classify the selected program's format, including persisted subject tags.
  // Incidental description links are not genre evidence. Real eyewitness
  // interviews remain eligible; gaming streams and movie publicity do not.
  if (String(channel) === '234') {
    const disasterFormat = [identity,item.subject,item.subjects,item.tags,item.meta && item.meta.title,item.meta && item.meta.subject,item.meta && item.meta.subjects,item.meta && item.meta.tags].filter(Boolean).join(' ').toLowerCase().replace(/[_-]+/g,' ');
    if (/\b(?:on[ -]set interviews?|(?:movie|film|cast) interviews?|(?:movie|film) (?:trailers?|reviews?|recaps?)|roblox|minecraft|fortnite|war thunder|gameplay|walkthrough|playthrough|speedrun|video games?|twitch(?: ?vod)?|literacy gap)\b/.test(disasterFormat)) return false;
  }
  // A traditional cultural performance is not Saturday-morning children's TV.
  if (String(channel) === '158') {
    if (source.toLowerCase() === 'indonesianpuppetshow') return false;
    // Generic puppet recordings need actual television-program evidence.
    // Do not mistake community/church performances for Saturday-morning TV.
    const puppetFormat = [identity,item.subject,item.subjects,item.seriesTitle,item.meta && item.meta.title,item.meta && item.meta.subject,item.meta && item.meta.subjects].filter(Boolean).join(' ').toLowerCase().replace(/[_-]+/g,' ');
    if (/\bpuppet(?:ry)? shows?\b/.test(puppetFormat)
      && !/\b(?:television|tv series|sesame street|muppets?|colby['’]?s clubhouse|lamb chop|shari lewis|mister rogers|mr\.? rogers|fraggle rock|eureeka['’]?s castle|allegra['’]?s window)\b/.test(puppetFormat)) return false;
  }
  if (String(channel) === '54') {
    if (/\b(?:documentary|highlights?|recap|qualifying|practice|interview|podcast|gameplay|simulation|car review|road test|training|car restoration|crash compilation|race compilation|music video|trailer|feature film|fan movie|fan film|fanmade|fan made|parody|automobile design|f1 challenge|season mod|assetto corsa|i racing|iracing|r factor|arcade|longplay|playthrough|psx|trump|biden|political|campaign speech|organic rally|post race|post gp|rainout|rain out)\b/.test(identity)) return false;
    if (/\b(?:grand prix[ (]*(?:1966|2010)|rush[ (]*2013|days of thunder|ford v ferrari|talladega[ ._-]+nights|ricky[ ._-]+bobby)\b/i.test(String(item.title || ''))) return false;
    const raceTitle = [item.title,file].join(' ').replace(/[._-]+/g,' ');
    const fullRace = /\b(?:full race|complete race|race replay|full broadcast|full event|complete coverage|raw satellite feed)\b/i.test(raceTitle);
    if (!fullRace && /\b(?:on[ -]?board|post gp|post race|pre race|race preview|press conference)\b|\((?:most|partial|incomplete)\)/i.test(raceTitle)) return false;
    const raceParts = String(media.runtime || item.runtime || item.duration || item.meta && item.meta.runtime || 0).split(':').map(Number);
    const raceSeconds = raceParts.every(Number.isFinite) ? raceParts.reduce((total,part) => total * 60 + part,0) : 0;
    const event = /\b(?:nascar|formula [123e]|formula one|grand prix|indycar|indianapolis 500|indy 500|daytona|talladega|le mans|imsa|sebring|nhra|us nationals|world of outlaws|knoxville nationals|wrc|motocross|supercross|truck racing|drag racing|kart racing|karting|usac|world rally|rally racing|rallycross|dakar|rally monte carlo|monte carlo rally|sprint car|dirt track|winston cup|goodwrench|pontiac excitement|budweiser|winston|craftsman truck)\b/i.test(raceTitle);
    const namedEvent = /\b(?:(?:canadian|dutch|japanese|british|italian|belgian|monaco|baltimore|long beach|australian|mexican|chinese|spanish|german|french) grand prix|grand prix of|indianapolis 500|indy 500|daytona 500|talladega 500|knoxville nationals|us nationals|le mans|sebring|winston cup|southern 500|coca cola 600|pontiac excitement|goodwrench|budweiser|pennzoil world of outlaws)\b/i.test(raceTitle);
    const vettedNumberedRace = (item.recoveryVerified === true || item.meta && item.meta.recoveryVerified === true) && /\b(?:nascar|stock car racing)\b/i.test(String(item.subject || item.meta && item.meta.subject || '')) && /\b(?:300|400|500|600)\b/.test(raceTitle) && /\b(?:19|20)\d{2}\b/.test(raceTitle);
    if ((!event && !vettedNumberedRace) || (!fullRace && !vettedNumberedRace && !(namedEvent && raceSeconds >= 3600 && /\b(?:19|20)\d{2}\b/.test(raceTitle)))) return false;
  }
  // Channel-specific editorial evidence must survive stale catalogs and files.
  // A racing subject tag does not turn the 2001 fictional feature into a race.
  if (String(channel) === '54' && /\bdriven\s*\(?2001(?:\)|\b)/.test(identity)) return false;
  if (String(channel) === '54' && /\b(?:\d{1,2}\s+news|news\s+at\s+\d|eyewitness news|nightly news|world news|newscast|television news|news broadcast|journal televise|slide\s*show|watching videos|nascar or gamba|gone in (?:sixty|60) seconds|halicki)\b/.test(identity)) return false;
  if (String(channel) === '225') {
    // A comedian appearing in an interview or podcast is not a stand-up/sketch
    // programme. Use show-format identity, not a guest's name or promo footer.
    const comedyFormat = [identity,item.subject,item.subjects,item.meta && item.meta.subject,item.meta && item.meta.subjects,media.sourceTitle].filter(Boolean).join(' ').toLowerCase();
    if (/\b(?:h3podcast|h3tv|(?:the\s+)?howard stern show|late night with conan o['’]?\s*brien)\b/.test(comedyFormat)) return false;
    if (/\b(?:black baseball|negro leagues|oprah winfrey|the today show|who wants to see past the bs puppet show)\b/.test(identity)) return false;
    const performer = [identity,source.replace(/([a-z])([A-Z])/g,'$1 $2'),item.seriesTitle,media.sourceTitle,item.meta && item.meta.title,item.creator,item.account,item.meta && item.meta.creator].filter(Boolean).join(' ').toLowerCase();
    if (!/\b(?:def comedy jam|def jam comedy|comic\s?view|in living colou?r|chappelle|richard pryor|eddie murphy|chris rock|martin lawrence|bernie mac|cedric the entertainer|steve harvey|d[.\s]*l[.\s]*hughley|katt williams|redd foxx?|paul mooney|robin harris|eddie griffin|kevin hart|wanda sykes|sommore|adele givens|laura hayes|mo['’]?nique|tiffany haddish|hannibal buress|donald glover|jerrod carmichael|lil rel howery|damon wayans|david alan grier|tommy davidson|tracy morgan|arsenio hall|lavell[e]? crawford|drew fraser|kings of comedy|queens of comedy|key\s*(?:and|&)\s*peele|african american stand[ -]?up|black stand[ -]?up|black sketch comedy)\b/.test(performer)
      && !/\b(?:african american stand[ -]?up|black stand[ -]?up|black sketch comedy)\b/i.test([item.subject,item.subjects,item.meta && item.meta.subject,item.meta && item.meta.subjects].join(' '))
      && !(/\bsinbad\b/.test(performer) && /comedy|stand[ -]?up|afros|bellbottoms|brain damaged|preacher/.test([performer,item.subject,item.subjects].join(' ')))) return false;
  }
  if (String(channel) === '905') {
    if (/\bradio\s+(?:adverts?|advertisements?|commercials?)\b/.test(identity)) return false;
    const editorial = [identity,item.description,item.subject,item.subjects,item.creator,item.meta && item.meta.description,item.meta && item.meta.subject,item.meta && item.meta.subjects].filter(Boolean).join(' ').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').toLowerCase();
    if (source === '477-Robert-Johnson-Kavsaktaki-Adam-17-Agustos-2026' || /\b(?:pod\s?casts?|spoken word|talk shows?|radio documentaries|radio documentary|artist interviews?)\b|babil['’]?\s*den\s+sonra|ruzgar[a]?\s+birakilmis\s+sesler/.test(editorial)) return false;
  }

  if (String(channel) === '83' && /\b(?:gta|grand theft auto|gameplay|roblox|minecraft|news conference|press conference)\b/.test(identity)) return false;
  if (String(channel) === '81' && (source === 'daiwa-fishing-video-fun-to-fish-with-lure_202506'
    || /\b(?:home movies?|hm|fishing for fate|tailwaggers|farming of fish|salmon ranch|neets ?bay|fishing with a cop|drupal|wordpress|web development|software tutorial)\b/.test(identity))) return false;
  if (String(channel) === '128' && (source === 'rebecca-1940-film-noir-thirller-hitchcock'
    || /^032[34]_Little_Journey_to_England_and_France_/.test(source))) return false;
  if (String(channel) === '66' && (source === 'Skateboarding-Live_it_Breath_it_Love_it_Dig_it'
    || (source === 'were-people-too' && /^were_people_too8\.mp4$/i.test(file)))) return false;
  return !(String(channel) === '212' && source === 'the_blue_planet' && /^the_blue_planet_(?:09|1[0-3])(?:[_. -]|$)/i.test(file));
}
export function iaReviewedTvFamily(item, channel) {
  const media = item.media || {};
  const label = [item.seriesTitle, item.title, media.fileName || item.fileName,
    item.identifier || item.id, item.sourceIdentifier, media.sourceTitle, item.meta?.title]
    .filter(Boolean).join(' ').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (channel === '18') {
    const named = label.match(/\b(doogie howser|st elsewhere|marcus welby|ben casey|chicago hope|house (?:m d|md)|grey s anatomy|holby city|trapper john|the good doctor)\b/);
    if (named) return named[1].startsWith('house ') ? 'house md' : named[1];
    if (/\b(?:bbc casualty|casualty (?:series|season|episode))\b/.test(label)) return 'casualty';
    if (/\bemergency (?:season\s*\d+|episode\s*\d+|s\d{1,2}(?:e\d{1,3})?|[1-6]x\d{1,3}|the wedsworth townsend act)\b/.test(label)) return 'emergency';
    const marked = label.match(/\b(er|e r|medical center|scrubs|the resident|new amsterdam|general hospital|m a s h) (?:season|series|episode|s\d+e\d+|19\d{2}|20\d{2})\b/);
    return marked?.[1] === 'e r' ? 'er' : marked?.[1] || '';
  }
  if (channel === '19') {
    return label.match(/\b(ozzie and harriet|beverly hillbillies|andy griffith|dick van dyke|donna reed|patty duke|dobie gillis|my three sons|mister ed|green acres|addams family|i love lucy|the lucy show|here s lucy|leave it to beaver|car 54 where are you|phil silvers|sgt bilko|our miss brooks|father knows best|burns and allen|jack benny|my favorite martian|petticoat junction|gomer pyle|hogans heroes|hogan s heroes|the munsters|the honeymooners|bewitched|i dream of jeannie|the brady bunch|the partridge family|the mary tyler moore show|the bob newhart show|the jeffersons|all in the family|three s company|good times|happy days|family ties|the facts of life|diff rent strokes|different strokes|benson|get smart|i married joan|that girl|hazel s\d+e\d+)\b/)?.[1] || '';
  }
  if (channel === '20') {
    const name = label.match(/\b(judge (?:judy|joe brown|greg mathis|mathis|wapner|milian|hatchett|alex|faith|jerry|rinder|mablean|ross|eboni k williams|steve harvey|christina perez|cristina perez)|people s court|peoples court|divorce court|hot bench|paternity court|judy justice|tribunal justice|relative justice|cutlers court|cutler s court|protection court|justice for all with judge|equal justice with judge|we the people with judge|america s court with judge)\b/)?.[1];
    return ({'peoples court':'people s court','judge greg mathis':'judge mathis','cutler s court':'cutlers court'})[name] || name || '';
  }
  return '';
}

export function iaHuntingAllowed(item = {}) {
  if (!item || typeof item !== 'object') return false;
  if (/^HuntingSeason(?:::|$)/i.test(String(item.sourceIdentifier || item.identifier || item.id || ''))) return false;
  // Observed 30-second app advertisement, not a hunting episode. Do not ban
  // the provider's other uploads merely because they share an uploader.
  const source = String(item.media?.sourceIdentifier || item.sourceIdentifier || item.identifier || item.id || '').replace(/^ia:/i, '').split('::')[0];
  if (source === 'youtube-eFJ0FqQIPqc') return false;
  const text = [item.title, item.seriesTitle, item.fileName, item.media?.sourceTitle,
    item.sourceIdentifier, item.identifier || item.id, item.meta?.title]
    .filter(Boolean).join(' ').toLowerCase().replace(/[_./-]+/g, ' ').replace(/\s+/g, ' ');
  if (/\b(?:frontier fremont|bsd|corrupt justice|ensemble|analysis|party foul|funny or die|lemonparty|this past weekend|theo von|caleb pressley|joy behar|wizardworks|dnr prepares|potential problems|news report|politics|political|bureaucrats?|press conference|interview|dr oz|nightly nuge|podcast|sermon|pastor|church service|concert|music video|good will hunting)\b/.test(text)) return false;
  return /\b(?:hunting|bowhunting|whitetail|buckmasters|monster bucks|realtree|mossy oak|american sportsman|north american hunter|outdoor life)\b/.test(text)
    || (/\bted nugent\b/.test(text) && /\b(?:spirit|call) of the wild\b/.test(text));
}
export function iaCookingAllowed(item = {}) {
  if (!item || typeof item !== 'object') return false;
  const text = [item.title, item.seriesTitle, item.fileName, item.media?.sourceTitle,
    item.sourceIdentifier, item.identifier || item.id, item.meta?.title]
    .filter(Boolean).join(' ').toLowerCase().replace(/[_./-]+/g, ' ');
  if (/\b(?:office etiquette|secretarial|sewing|laundry|housekeeping|home nursing|dating|good manners|table manners|city council|press conference|megacast|podcast|who is killing the great chefs|pbs member stations nightmare|recipe (?:view|model|app|application)|web development|software tutorial)\b/.test(text)) return false;
  return /\b(?:cook(?:s|ing|ery|house)?|cuisine|culinary|food|chefs?|recipes?|bak(?:e|ing)|pastry|bread|grill(?:ing)?|barbecue|good eats|america['’]?s test kitchen|julia child|jacques p[eé]pin)\b/.test(text);
}
export function iaCourtroomAllowed(item = {}) {
  if (!item || typeof item !== 'object') return false;
  const text = [item.title, item.seriesTitle, item.fileName, item.media?.sourceTitle,
    item.sourceIdentifier, item.identifier || item.id, item.meta?.title]
    .filter(Boolean).join(' ').toLowerCase().replace(/[_./-]+/g, ' ');
  if (/\b(?:washington week|city council|press conference|political speech|political rally|podcast|legal honoree|leadership awards|interview after|certified master bbq judge|court of public opinion)\b/.test(text)) return false;
  return Boolean(iaReviewedTvFamily(item, '20')) || /\bsmall claims tv (?:show|episode)\b/.test(text);
}
export function iaSportingLifeAllowed(item = {}) {
  if (!item || typeof item !== 'object') return false;
  // These observed legacy uploads are fiction or general home movies, not outdoor programs.
  if (/^(?:HuntingSeason|098909)(?:::|$)/i.test(String(item.sourceIdentifier || item.identifier || item.id || ''))) return false;
  // Identity comes from the program, not incidental tags on a civic upload.
  const meta = item.meta || {};
  const text = [item.title, item.seriesTitle, item.fileName, item.media?.sourceTitle,
    item.sourceIdentifier, item.identifier || item.id, meta.title].filter(Boolean).join(' ').toLowerCase().replace(/[_./-]+/g, ' ');
  if (/\b(?:city council|council meeting|committee hearing|press conference|politics|political|concert|full performance|music video|podcast|commercial breaks|logo compilation|drupal|wordpress|web development|software tutorial|access new jersey 37|healthy fishing for your family|fish consumption advisor(?:y|ies)|ultimate lightweight hunting rifle|ghost hunting|hunting ghosts|ghost hunt|paranormal investigation|ed bassmaster|easy money|good will hunting|funny or die|twitch|full movie|feature film|cartoons?|animation|swimming|basketball|football|baseball|video games?|gameplay|simulation|public lecture|panel discussion|webinars?|seminars?|symposium|conference|home movies?)\b/.test(text)) return false;
  // Equipment-buying listicles are not an outdoor program or field event.
  if (/\b(?:rifles?|guns?|crossbows?|hunting gear|hunting equipment)\b/.test(text) && /\b(?:you should avoid|quietly avoiding|poor accuracy|outdated designs|before you buy|buying guide)\b/.test(text)) return false;
  return /\b(?:fishing|fisherman|fishin'? hole|jerry mckinnis|hunting|angling|angler|archery|bowhunting|realtree|whitetail|bassmaster|buckmasters|mossy oak|trap and skeet|sporting clays|sporting dogs|american sportsman|bill dance|jimmy houston|babe winkelman|orlando wilson)\b/.test(text);
}

export function iaFinalSportsAllowed(item = {}, channel = '') {
  const media=item.media||{},meta=item.meta||{},id=String(item.identifier||item.id||'');
  let source=String(item.sourceIdentifier||media.sourceIdentifier||id.split('::')[0]),file=String(item.fileName||media.fileName||id.split('::')[1]||'');
  const path=String(media.url||item.url||item.mediaUrl||id).match(/^https?:\/\/[^/]+\/(?:download|\d+\/items)\/([^/?#]+)\/([^?#]+)/i);
  if(path){if(!file)file=path[2];if(!item.sourceIdentifier&&!media.sourceIdentifier)try{source=decodeURIComponent(path[1]);}catch(_){}}
  try{file=decodeURIComponent(file);}catch(_){}
  const norm=value=>String(value||'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' '),leaf=file.split('/').pop().replace(/(?:\.ia)?\.[^.]+$/i,''),generic=/^(?:(?:video|videoplayback|program|race|title|vts|r)\W*\d*|[\d _.-]+)$/i.test(leaf);
  const selected=norm(file&&!generic?file:[item.title,meta.title,file].filter(Boolean).join(' ')),index=!file&&!media.url&&!item.url&&!item.mediaUrl;
  const language=String(media.language||item.language||meta.language||'').toLowerCase();
  if(language&&!/^(?:und|unknown|undetermined|n\/a)$/.test(language)&&!/(?:^|[,; /])(?:eng|en(?:[-_][a-z]+)?|english)(?:$|[,; /])/.test(language))return false;
  const value=String((['runtime','duration','length'].some(k=>Object.prototype.hasOwnProperty.call(media,k))?media.runtime||media.duration||media.length:item.runtime||item.duration)||0).split(':').map(Number),runtime=value.every(Number.isFinite)?value.reduce((a,b)=>a*60+b,0):0;
  if(!index&&runtime<900||Number(media.width||item.width)>0&&Number(media.height||item.height)>=Number(media.width||item.width))return false;
  if(/^(?:CNN|FOXNEWS|HLN|KGO|KPIX|KNTV|KRON|WBAL|WJZ|WPVI|WTSP|WUSA|TELEARUBA)[A-Z0-9]*_/i.test(source))return false;
  if(/\b(?:video games?|f1 ?challenge|gameplay|playthrough|longplay|simulation|simulator|nintendo|yoshi|super mario|xbox|playstation|wii fit|podcasts?|watch along|commentary only|audio only|reaction streams?|newscast|news report|press conference|full movie|feature film|fiction film|cartoons?|sitcom|fan film|fanmade|ai generated|fetish|naked|hotties|sex lies|photo slide show|bloopers|trailers?|promos?|incomplete|partial|fragment|clips?)\b/.test(selected)||/F1Challenge|Formula1SeasonMod|roosterteeth/i.test(source))return false;
  if(/\b(?:russian|spanish|portuguese|french|german|arabic|japanese) (?:audio|commentary|broadcast|aerobics|workout)\b|\b(?:latino|dublado)\b/.test(selected))return false;
  if(String(channel)==='77'){
    if(source==='cart-indycar-series-full-races-archival'&&/^(?:2001 Indy Racing League Casino Magic 500k At Texas Motor Speedway|2011 IZOD IndyCar Series Kentucky Indy 300)\.mp4$/i.test(file))return false;
    const reviewed=/^(?:cart-indycar-series-full-races-archival|grandam-americanlemans-imsa-full-race-archival|f1-(?:1990|1998|2000|2001)-full-race-replys?-grand-prix-highlights-and-reviews)$/.test(source);
    if(index&&reviewed)return true;
    if(/\b(?:highlights?|in review|reviews?|recaps?|condensed|abridged|classic telecast version|qualifying|practice|on ?board|post race|pre race only|accident coverage|sportscenter|speed news|start of race|tuesday conclusion|monday coverage|happy hour|cancelled|canceled|rainout|nascar|stock car|moto ?gp|motorcycle|motocross|bowling|cycling|chess|gymnastics|1966 full)\b|\b(?:part|pt|cd|disc)\s*\d+\b/.test(selected))return false;
    const topic=/\b(?:formula ?(?:one|1|two|2|three|3|e)|f[123]|indy ?car|indianapolis 500|indy 500|irl|cart|champ ?car|grand prix|le mans|imsa|alms|endurance rac(?:e|ing))\b/.test(selected);
    const format=/\b(?:race|racing|grand prix|gp|500|200|300|400|600|championship|documentary|history)\b/.test(selected);
    return (topic||reviewed)&&(index||format||reviewed)&&(index||runtime>=3600||/\b(?:full|complete) (?:sprint )?(?:race|broadcast|event)\b|\b(?:documentary|history)\b/.test(selected));
  }
  if(String(channel)==='78'){
    if(/\b(?:friends|elmos?|teletubbies|off topic|meat zone|emergency response|medical|health seminar|politic(?:s|al)|talk show|news|children|kids|sex fiends|watch first|side\s*[12]|part\s*\d+)\b/.test(selected))return false;
    const reviewed=source==='TheChampionWithin'&&/^The\.Infinite\.Voyage\.S03E04\.The\.Champion\.Within\.1989\./i.test(file)||/^Scvtv20-(?:ymffd25537|YM_FFD_240283-2)$/.test(source)&&/^Scvtv20-(?:ymffd25537|YM_FFD_240283)_512kb\.mp4$/i.test(file);
    return reviewed||/\b(?:fitness|workout|work out|exercise|bodybuilding|weightlifting|weight lifting|strength training|aerobics?|pilates|gymnastics|athletic (?:training|conditioning)|physical fitness|pumping iron|balletcise|ab doer)\b/.test(selected);
  }
  if(String(channel)==='79'){
    // This transfer decodes a long black leader before the snooker begins.
    if (source === 'vid-20231030-130126') return false;
    // Cue sports lead this channel. Retain the finals-day specials from these
    // large darts packages, not every long preliminary-day recording.
    if(/^(?:03-wsdt-|wsdt-world-darts-|20260205_20260205_2255)/.test(source)&&!index&&!/\bfinals? day\b/.test(selected))return false;
    if(/\b(?:swimming|swim|pool party|hot tub|swimming pool|hotel|parks and recreation|ozzie and harriet|city council|council meeting|the hustler|the color of money|kingpin|big lebowski|trick shots?|highlights?|recaps?|tutorial shorts|bowling for columbine)\b|\b(?:part|pt|disc)\s*\d+\b/.test(selected))return false;
    // Metadata and visible frames verified these exact VHS programs and community recordings.
    // Generic filenames do not admit the rest of the parent upload.
    const reviewedCueFiles = {
      "music-01_20210326_0814": ["MUSIC01.mp4", "MUSIC02.mp4"],
      "videoplayback_20261119_1527": ["videoplayback.mp4"],
      "AH-the_show_offs_colonial_cues_nov_12_2015": ["AH-the_show_offs_colonial_cues_nov_12_2015.mp4"],
      "AH-the_show_offs_ep3_loree_jon": ["AH-the_show_offs_ep3_loree_jon.mp4"],
      "AH-the_show_offs_ep4_humboldt_pool": ["AH-the_show_offs_ep4_humboldt_pool.mp4"],
    };
    if (Object.hasOwn(reviewedCueFiles,source)) return index || reviewedCueFiles[source].includes(file);
    // These broadcaster filenames name players instead of the sport. Admit
    // only the reviewed media file; unrelated siblings still pass every veto above.
    const poolBroadcasts=['AH-show_offs_strickland_v_reyes_8_ball','AH-the_show_offs_us_amateur_women_3-2016','AH-the_show_offs_apa_pro_women','AH-the_show_offs_massey_vs_morris_3-2017'];
    if(poolBroadcasts.includes(source)&&(index||file===source+'.mp4'))return true;
    // A sport in a filename alone also matches sitcoms, songs and team names.
    if (/\b(?:elf bowling|on the buses|bowling green (?:falcons|state|vs?|basketball|football)|bowling (?:balls|pin|party)|snooker balls ups|temper tantrum|slinky bowling|insane clown posse|jim davidson|full movie|let s watch|lets watch|reaction|prank)\b/.test(selected)) return false;
    const sport = /\b(?:bowling|candlepin|billiards?|snooker|darts?|power pool|pocket pool|(?:9|8|nine|eight) ball|pool (?:tournament|championship|match|competition|exhibition))\b/;
    const evidence = /\b(?:match(?:es|[0-9]+)?|vs?|versus|(?:semi |quarter )?finals?|championships?|champion|tournament|open|league|qualifiers?|competition|round \d+|exhibition|candlepin|power pool|pocket billiards|learn|lessons?|instruction|how to play|play better|standard vid(?:eo)?|techniques?|pro|wpa|wst|pba|usbc|wtba|pdc|wsdt|gods of snooker)\b/;
    return sport.test(selected) && evidence.test(selected);
  }
  return true;
}

export function iaStockCarAllowed(item = {}) {
  const media=item.media||{},meta=item.meta||{},id=String(item.identifier||item.id||'');
  let source=String(item.sourceIdentifier||media.sourceIdentifier||id.split('::')[0]),file=String(item.fileName||media.fileName||id.split('::')[1]||'');
  const path=String(media.url||item.url||item.mediaUrl||id).match(/^https?:\/\/[^/]+\/(?:download|\d+\/items)\/([^/?#]+)\/([^?#]+)/i);
  if(path){if(!file)file=path[2];if(!item.sourceIdentifier&&!media.sourceIdentifier)try{source=decodeURIComponent(path[1]);}catch(_){}}
  try{file=decodeURIComponent(file);}catch(_){}
  // These filenames failed actual MP4 header checks; admit replacements only after format verification.
  if(source==='nascar-cup-series-full-races-archival'&&["2001 Winston All Star Race (Full race).mp4","2022 AutoTrader EchoPark Automotive 500 - NASCAR Cup Series Full Race Replay.mp4","2006 Charlotte 600 NASCAR Cup Full Race May 28, 2006.mp4","2010 Coke Zero 400 (HD).mp4","2011 Daytona 500.mp4","2006 Darlington NASCAR Cup Series Full Race May 13, 2006.mp4","2006 Pocono NASCAR Cup Series Full Race June 11, 2006.mp4","2009 NASCAR Sprint Cup Series Coke Zero 400.mp4","2006 Dover NASCAR Cup Full Race June 6, 2006.mp4","2007 Toyota-Save Mart 350.mp4","2006 Infineon, (aka- Sears Point or Sonoma) NASCAR Cup Full Race June 25, 2006.mp4","2001 NASCAR Winston Cup Series Harrah's 500.mp4","2006 Talladega NASCAR Cup Series Full Race October 8, 2006.mp4","2012 Hollywood Casino 400.mp4","2006 All Star NASCAR Cup Full Race May 20, 2006.mp4","2006 Daytona Dual 150's February 16, 2006 Full Race.mp4","2006 Michigan NASCAR Cup Full Race June 18, 2006.mp4","2006 Daytona Bud Shootout February 2, 2006 Full Race.mp4"].includes(file))return false;
  const norm=value=>String(value||'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' '),leaf=file.split('/').pop().replace(/(?:\.ia)?\.[^.]+$/i,''),generic=/^(?:(?:video|program|race|drag|title|vts)\W*\d*|\d+)$/i.test(leaf);
  const selected=norm(file&&!generic?file:[item.title,meta.title,file].filter(Boolean).join(' ')),text=selected+' '+norm(source);
  if(/^(?:CNN|FOXNEWS|HLN|KGO|KPIX|KNTV|KRON|WBAL|WJZ|WPVI|WTSP|WUSA|TELEARUBA)[A-Z0-9]*_/i.test(source))return false;
  if(/\b(?:newsroom|anderson cooper|fox friends|fox news|hannity|jesse watters|political|politics|newscast|eyewitness news|news report|o reilly factor|bonnie hunt|louder with crowder|podcasts?|press conference|interview|driver education|driver safety|slot cars|model cars|nascar (?:the game|21 ignition|heat [2-5]|thunder 20\d\d)|video games?|gameplay|playthrough|longplay|simulation|nintendo|test drive unlimited|nascar racers|cartoons?|anime|talladega nights|full movie|feature film|tutorial|how to|spark plug|promo|promotional|film trailer)\b/.test(text))return false;
  if(/\b(?:formula (?:one|1|two|2|three|3)|f1|grand prix|indycar|indy car|indianapolis 500|indy 500|imsa|alms|le mans|endurance racing|motorcycle racing|motocross|bicycle racing)\b/.test(text))return false;
  const edition=norm(file.toLowerCase());
  if(/\b(?:dublado|subtitulado)\b|\b(?:russian|german|french|spanish|japanese|portuguese) (?:audio|commentary|broadcast|dubbed|subtitles|720p|1080p|mp4)\b/.test(edition))return false;
  const reviewed=['01-1990-daytona-500-full-broadcast','2004-nascar-nextel-cup-series','nascar-cup-series-full-races-archival'].includes(source),index=!file&&!media.url&&!item.url&&!item.mediaUrl;
  if(index&&reviewed)return true;
  if(/\b(?:partial|incomplete|fragment|highlights?|recaps?|clips?|previews?|trailers?|post race|rainout|year in review|season review|qualifying|practice|happy hour|on ?board|in car only)\b|\b(?:part|pt|cd|disc)\s*\d+\b/.test(selected))return false;
  if(/\bdays of thunder\b/.test(selected)&&!/\b(?:daytona 500|full race|full broadcast)\b/.test(selected))return false;
  if(reviewed&&file&&!/^(?:\d{1,2} +)?(?:(?:nascar|nsc) +)?(?:19|20)\d{2}\b/.test(norm(leaf)))return false;
  const topic=/\b(?:nascar|stock ?car|dirt track|short track|sprint car|world of outlaws|late model (?:racing|championship)|arca|nhra|drag rac(?:e|es|ing)|hot rod rac(?:e|es|ing)|daytona 500|talladega|brickyard)\b/;
  const truckRace=/\b(?:nascar (?:craftsman truck|super ?truck) series|california truck stop 300)\b/.test(selected);
  if(!topic.test(text)&&!truckRace)return false;
  const format=/\b(?:rac(?:e|es|ing)|full broadcast|raw satellite feed|championships?|finals?|event|round|documentary|history)\b/.test(selected);
  const declared=/\b(?:full|complete) (?:race|broadcast|event)|\braw satellite feed\b|\b(?:documentary|history)\b/.test(selected);
  const value=String(media.runtime||item.runtime||item.duration||0).split(':').map(Number),seconds=value.every(Number.isFinite)?value.reduce((sum,v)=>sum*60+v,0):0;
  return (format||reviewed||truckRace)&&(reviewed||declared||seconds>=3600||index);
}

export function iaWaterSportsAllowed(item = {}) {
  const media=item.media||{},meta=item.meta||{},id=String(item.identifier||item.id||'');
  let source=String(item.sourceIdentifier||media.sourceIdentifier||id.split('::')[0]),file=String(item.fileName||media.fileName||id.split('::')[1]||'');
  const path=String(media.url||item.url||item.mediaUrl||id).match(/^https?:\/\/[^/]+\/(?:download|\d+\/items)\/([^/?#]+)\/([^?#]+)/i);
  if(path){if(!file)file=path[2];if(!item.sourceIdentifier&&!media.sourceIdentifier)try{source=decodeURIComponent(path[1]);}catch(_){}}
  try{file=decodeURIComponent(file);}catch(_){}
  if(/twitch/i.test(source))return false;
  const norm=value=>String(value||'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' '),selected=norm(file),text=norm([item.title,meta.title,file,source].filter(Boolean).join(' '));
  // A water-sport tag is not proof of actual competition footage.
  if(/\b(?:video games?|gameplay|playthrough|longplay|simulation|minecraft|sea of thieves|twitch|nintendo|mario|sonic|cartoon|anime|full movie|feature film|podcasts?|talk show|newscast|news report|press conference|home movies?|family scenes|vlog|travelogue|travel diary|sailing the mediterranean|scuba|shipwreck|marine wildlife|tourism|cruise ship|boat building|building a boat|cardboard|model sailboat|toy boat|rubber duck|fishing|opening day|open house|ribbon cutting|fundraiser|music video|concert|tutorial|how to|swimming lesson|workout|training tips)\b/.test(text))return false;
  if(/\b(?:partial|fragment|incomplete|highlights?|clips?|recaps?|previews?|promos?|trailers?|teasers?|opening ceremony|closing ceremony)\b|\b(?:part|pt|cd|disc|p)\s*\d+\b/.test(text))return false;
  const languageFile=norm(file.toLowerCase());
  if(/\b(?:swehd|schaatsen|purjehdus|olympiakisat|naisten|sd slo|dublado|subtitulado)\b/.test(languageFile))return false;
  if(/\b(?:swedish|norsk|finnish|russian|german|italian|spanish|japanese|french) (?:audio|commentary|broadcast|dubbed|subtitles|720p|1080p|hdtv|pdtv|webrip|mp4|m4v|webm)\b|\b(?:audio|commentary|language) (?:swedish|finnish|russian|german|italian|spanish|japanese|french)\b/.test(languageFile))return false;
  if(/\b(?:athletics|equestrian|dressage|basketball|football|hockey|tennis|volleyball|boxing|gymnastics|skiing|snowboard|wrestling)\b/.test(selected))return false;
  const water=/\b(?:sailing|sail regatta|sailboat rac(?:e|ing)|yacht rac(?:e|ing)|regatta|rowing|crew rac(?:e|ing)|canoe(?:ing)?|kayak(?:ing)?|swimming|diving|water ?polo|w polo|w w polo|aquatics)\b/;
  if(['2008_Beijing_Olympics','2016_Rio_Olympics_Aquatics'].includes(source)&&file&&!water.test(selected))return false;
  if(!water.test(text))return false;
  return /\b(?:olympic(?:s)?|championships?|finals?|heats?|repechages?|race|races|racing|regatta|session|coverage|broadcast|full show|program|documentary|history|vs?|match|meet)\b/.test(text);
}

export function iaWinterSportsAllowed(item = {}) {
  const media=item.media||{},meta=item.meta||{},id=String(item.identifier||item.id||'');
  let source=String(item.sourceIdentifier||media.sourceIdentifier||id.split('::')[0]);
  let file=String(item.fileName||media.fileName||id.split('::')[1]||'');
  const path=String(media.url||item.url||item.mediaUrl||id).match(/^https?:\/\/[^/]+\/(?:download|\d+\/items)\/([^/?#]+)\/([^?#]+)/i);
  if(path){if(!file)file=path[2];if(!item.sourceIdentifier&&!media.sourceIdentifier)try{source=decodeURIComponent(path[1]);}catch(_){}}
  try{file=decodeURIComponent(file);}catch(_){}
  const norm=value=>String(value||'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ');
  const selected=norm(file),text=norm([item.title,meta.title,file,source].filter(Boolean).join(' '));
  // Shared winter tags cannot qualify a game, resort promo or unrelated collection child.
  if(/\b(?:gameplay|video games?|gamevideoarchive|c64|playthrough|longplay|simulation|nintendo|anime|cartoon|bob the builder|little bear|full movie|feature film|podcasts?|talk show|news report|newscast|press conference|politics|protest|home movies?|family scenes|vacation|resort tour|opening day|open house|ribbon cutting|fundraiser|music video|concert|hair|hockey|miracle on ice|roller skat(?:e|ing)|water ski(?:ing)?|waterskiing|tutorial|how to|lesson|workout|ski better|ski with a ranger)\b/.test(text))return false;
  if(/\b(?:partial|fragment|incomplete|trailers?|promos?|previews?|teasers?|highlights?|clips?|recaps?|scenes|best of the meet|run of the meet)\b|\b(?:part|pt|cd|disc)\s*\d+\b/.test(text))return false;
  if(/\b(?:opening|closing) ceremon(?:y|ies)\b/.test(text)||/\bceremon(?:y|ies)\b/.test(selected)&&!/\b(?:finals?|competition|runs?)\b/.test(selected))return false;
  if(/\b(?:swedish|swehd|schaatsen|norsk|norwegian|sloveni[ae]n|sd slo|german|russian|rus|italian|japanese|spanish|french|dublado|subtitulado)\b/.test(norm(file.toLowerCase())))return false;
  if(/\b(?:athletics|marathon|football|basketball|volleyball|swimming|tennis|boxing|nascar|wrestling|ice hockey|hockey)\b/.test(selected))return false;
  const winter=/\b(?:winter sports?|winter olympic(?:s)?|ski(?:ing)?|ski jump(?:ing)?|moguls|snowboard(?:ing)?|figure skat(?:e|ing)|speed ?skat(?:e|ing)|short track|ice danc(?:e|ing)|curling|biathlon|bobsle(?:d|igh)|luge|skeleton|nordic combined)\b/;
  if(source==='2010_Vancouver_Olympics'&&file&&!winter.test(selected))return false;
  // Do not count multiple frame-rate conversions of the same Reno VHS broadcast.
  if(source==='salt-lake-olympics'&&file!=='2002olympics-60fps.mp4')return false;
  if(!winter.test(text))return false;
  return /\b(?:olympic(?:s)?|championships?|world cup|finals?|qualif(?:ication|ications|ying)|session|coverage|broadcast|program|documentary|history|film|warren miller|vs?|meet|ski jumping|biathlon|skiing|snowboarding|curling)\b/.test(text);
}

export function iaEquestrianAllowed(item = {}) {
  const media=item.media||{},meta=item.meta||{},id=String(item.identifier||item.id||'');
  let source=String(item.sourceIdentifier||media.sourceIdentifier||id.split('::')[0]);
  let file=String(item.fileName||media.fileName||id.split('::')[1]||'');
  // Old rapid-tune caches stored only a direct URL. Recover the same selected
  // path before checking a mixed collection; a missing field is not a genre exemption.
  const path=String(media.url||item.url||item.mediaUrl||id).match(/^https?:\/\/[^/]+\/(?:download|\d+\/items)\/([^/?#]+)\/([^?#]+)/i);
  if (path) {
    if (!file) file=path[2];
    if (!item.sourceIdentifier&&!media.sourceIdentifier) { try { source=decodeURIComponent(path[1]); } catch (_) {} }
  }
  try { file=decodeURIComponent(file); } catch (_) {}
  const norm=value=>String(value||'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ');
  const selected=norm(file),text=norm([item.title,meta.title,file,source].filter(Boolean).join(' '));
  // Generic horse-sport subject tags cannot qualify a poem, game, movie or unrelated Olympic child.
  if (/\b(?:poetry|poems?|poet|umamusume|uma musume|anime|cartoon|equestria girls|my little pony|video games?|gameplay|playthrough|board games?|android device|nintendo|podcasts?|talk show|people are talking|good morning shrewsbury|sportsline|press conference|simulcast agreement|action news|newscast|news minute|ribbon cutting|statue|portraitist|home movies?|family scenes|firefighting|fire fighting|travelogue|tourism|politics|political|council|gala|party|fundraiser|balloon|steamboat|music video|concert|full movie|feature film|blu ray|dvdrip|tutorial|how to|coaching|instruction(?:al)?|training lesson|road safety|therapy|therapeutic)\b/.test(text)) return false;
  if (/\b(?:partial|incomplete|fragment|trailers?|promos?|previews?|teasers?|dvd menus?|bonus features?)\b|\b(?:part|pt)\s*(?:\d+|[ivx]+)\b/.test(text)) return false;
  if (/\b(?:athletics|marathon|football|basketball|volleyball|swimming|table tennis|t tennis|boxing|badminton|gymnastics|nascar|motor racing|wrestling)\b/.test(selected)) return false;
  const horse=/\b(?:equestrian|dressage|eventing|show jumping|horse rac(?:e|es|ing)|horseracing|thoroughbred|harness horse|kentucky derby|breeders.? cup|belmont stakes|preakness|secretariat|seabiscuit|steeplechase)\b/;
  if (['2008_Beijing_Olympics','Olympics.2012.BBC'].includes(source) && file && !horse.test(selected)) return false;
  if (!horse.test(text)) return false;
  const format=/\b(?:broadcast|championship|finals?|session|event(?:s|ing)?|meet|olympic(?:s)?|grand prix|cross country|documentary|history|story|profile|biography|racing legend|life and times|last race|best of|thrills and spills|saddle up)\b/;
  return format.test(text);
}

export function iaRodeoAllowed(item = {}) {
  const media=item.media||{},meta=item.meta||{},id=String(item.identifier||item.id||'');
  const source=String(item.sourceIdentifier||media.sourceIdentifier||id.split('::')[0]);
  // This identically named legacy upload is a Mack Sennett fictional comedy.
  if (source==='The_Rodeo') return false;
  let file=String(item.fileName||media.fileName||id.split('::')[1]||'');
  try { file=decodeURIComponent(file); } catch (_) {}
  const text=[item.title,meta.title,file,source].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ');
  // Identity comes from the selected program, never the inherited rodeo tags.
  if (/\b(?:fishing|bicycle|bike|motorcycle|mechanical bull|bus|transit|starmetro|roadeo|lineman|lineworker|backhoe|skid steer|truck|traffic|safety fair|city council|policy meeting|frank ?talks|thursday night talk|hit the bricks|not just books|statue unveiling|news report|newscast|talk show|book discussion|panel discussion|politics|political|news minute|news flash|press conference|media day|interview|podcasts?|tutorial|how to|parade|pageant|princess competition|royalty|carnival|vacation|home movies?|family scenes|music video|country music|blue rodeo|concert|song|full movie|feature film|eight seconds|8 seconds|rodeo romeo|cartoon|gameplay|video game|nintendo|playthrough|rental rodeo|rodeo fx|goat rodeo|not my first rodeo|fragment|incomplete)\b/.test(text)) return false;
  if (/\bpart\s+(?:\d+|[ivx]+)\s+(?:of\s+\d+)?\b|\b(?:trailers?|promos?|previews?|teasers?|tv spots?|dvd menus?|bonus features?)\b/.test(text)) return false;
  // A team, queen or clown mentioned in a variety show is not a rodeo event.
  const eventText=text.replace(/\brodeo (?:clowns?|queens?|teams?)\b/g,' ');
  const series=/\b(?:rodeo superstars|rodeo bloopers|winter series rodeo)\b/;
  if (/\bnews\s*(?:(?:and|&)\s*)?views\b/.test(text)) return false;
  if (/\bs\d{1,2}\s*e\d{1,3}\b|\bseason\s+\d+\s+episode\s+\d+\b/.test(text) && !series.test(eventText)) return false;
  const discipline=/\b(?:bull ?riding|professional bull riders|barrel rac(?:e|es|ing)|calf roping|breakaway roping|team roping|steer wrestling|saddle bronc|bareback riding|mutton bust(?:in|ing)|goat tying|pole bending)\b/;
  const event=/\b(?:championships?|finals?|competition|tournament|prca|pbr|stampede|state fair|county fair|annual|documentary|broadcast|callister exhibition park|orick rodeo|rodeo houston|houston rodeo|franklin rodeo|mesquite rodeo|canoe mountain rodeo)\b/;
  return discipline.test(eventText) || /\brodeos?\b/.test(eventText) && (series.test(eventText) || event.test(eventText));
}

export function iaSportsNewsreelAllowed(item = {}) {
  const media=item.media||{},meta=item.meta||{},id=String(item.identifier||item.id||'');
  const source=String(item.sourceIdentifier||media.sourceIdentifier||id.split('::')[0]);
  // These old seeds were fiction and television engineering, respectively.
  if (['On_Your_Toes_P1','Magicint1955'].includes(source)) return false;
  let file=String(item.fileName||media.fileName||id.split('::')[1]||'');
  try { file=decodeURIComponent(file); } catch (_) {}
  const norm=value=>String(value||'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./–-]+/g,' ');
  const selected=norm(file),title=norm(item.title||meta.title),text=title+' '+selected;
  if (/\b(?:dvd menus?|trailers?|bonus features?|podcasts?|movie reviews?|movies you may have missed|city council|policy meeting|video yearbook|high school yearbook|television engineering|full movie|feature film|gameplay|video games?|playthrough|longplay|nintendo|playstation|nfl 2k\d*|nba 2k\d*)\b/.test(text)) return false;
  // A selected child has its own identity; a collection heading cannot turn a game into a report.
  const magazine=/\b(?:abc )?wide world of sports\b/.test(text);
  const report=/\b(?:newsreel|news features?|highlights?|reviews?|yearbook|athlete profile|sports documentary|informal history|the great years|juice on the loose|race film|tales from the vault)\b/;
  const game=/\b(?:full|complete) (?:game|match|race|broadcast)\b|\ball star game\b|\bgame\s+\d{1,2}\b|\b(?:vs?|versus)\b/;
  const edited=/\b(?:highlights?|reviews?|yearbook|athlete profile|documentary|history|race film)\b/;
  // These three inspected files are 41–72-minute edited ABC race reports,
  // despite uploader filenames calling the three-hour events "Full Race".
  const reviewedRaceReport=source==='full-race-broadcast-1970-indianapolis-500' && [
    '1967 Indianapolis 500 Full Race).mp4',
    '1968 Indianapolis 500 _ INDYCAR Classic Full-Race Rewind.mp4',
    'Full Race Broadcast_ 1970 Indianapolis 500.mp4'
  ].includes(file);
  if (game.test(selected) && !edited.test(selected) && !/\bwide world of sports\b/.test(selected) && !reviewedRaceReport) return false;
  if (!game.test(selected) && game.test(title) && !edited.test(title) && !magazine) return false;
  const sport=/\b(?:sports?|athlet(?:e|es|ics)|football|nfl|giants|bears|simpson|basketball|nba|globetrotters|golf|british open|formula 1|grand prix|indianapolis|le mans|olympi(?:c|cs|ad)|tennis|boxing|baseball|soccer|hockey|wrestling|track and field|racing)\b/.test(text);
  const worldSeriesFilm=/\bworld series film\b/.test(selected || title);
  if (!(sport || worldSeriesFilm) || !(report.test(text)||magazine||worldSeriesFilm)) return false;
  // Select the covered event year before an uploader/reissue date. Do not read 1920x1080 as a year.
  const years=value=>[...String(value||'').matchAll(/(?:^|[^\d])((?:19|20)\d{2})(?!\d|\s*[x×]\s*\d)/g)].map(m=>Number(m[1]));
  // A later parenthesized release/reissue year must not replace the leading event year.
  const fileYears=years(file),titleYears=years(item.title||meta.title),year=(fileYears.length?fileYears:titleYears)[0]||Number(item.year||meta.year)||0;
  const parent=!media.url&&!item.url&&!item.mediaUrl&&!file&&!id.includes('::');
  return parent&&!year || year>=1920&&year<=1985;
}

export function iaCoachingAllowed(item = {}) {
  if (!item || typeof item !== 'object') return false;
  const selected = String(item.fileName || item.media?.fileName || String(item.identifier || item.id || '').split('::')[1] || '').replace(/[_./-]+/g,' ');
  if (/\b(?:interviews?|full (?:game|match)|dvd menus?|trailers?|music videos?|bonus features?|podcasts?)\b/i.test(selected)) return false;
  if (/\b(?:full|complete)(?: [a-z]+){0,3} (?:game|match|broadcast)\b/i.test(selected)) return false;
  const selectedLesson = /\b(?:coaching|clinic|instruction(?:al)?|lessons?|drills?|skills?|fundamentals?|tactics|techniques?|training|conditioning|practice)\b/i.test(selected);
  if (!selectedLesson && /\b(?:vs?|versus)\b|\bgame\s+\d{1,3}\b/i.test(selected)) return false;
  const text = [item.title,item.seriesTitle,item.fileName,item.media?.sourceTitle,item.meta?.title,item.sourceIdentifier,item.identifier || item.id]
    .filter(Boolean).join(' ').toLowerCase().replace(/[_./-]+/g,' ');
  if (/\b(?:coach and captains|coach captains|coach & captains|coach shev|coaching news|sports news|news broadcast|tv spot|career|health sciences|health leaders|kinesiology 101|courtside clinician|guilty secrets|doctors tennis|pro evolution soccer|video games?|gameplay|life coaching|business coaching|civic engagement|social skills|panel discussion|project play summit|access spotlight|podcasts?|interviews?|press conference|city council|school committee|retirement|honored following|twitch|funny or die)\b/.test(text)) return false;
  if (/\bcoerver method\b/.test(text)) return true;
  const sport=/\b(?:basketball|baseball|football|soccer|tennis|golf|volleyball|wrestling|swimming|track and field|hockey|kayaking|rowing|boxing|rodeo|track|athletic conditioning|physical education)\b/.test(text);
  const lesson=/\b(?:coaching|clinic|instruction(?:al)?|fundamentals?|skills|drills|techniques?|tactics|playbook|training|conditioning|footwork|ball handling|player development|team play|practice|how to play|lesson with|tennis kqed|vic braden)\b/.test(text);
  return sport && lesson;
}

export function iaSurfSkateSnowAllowed(item = {}) {
  if (!item || typeof item !== 'object') return false;
  const source = String(item.sourceIdentifier || item.media?.sourceIdentifier || item.identifier || item.id || '').replace(/^ia:/i, '').split('::')[0];
  const selected = String(item.fileName || item.media?.fileName || String(item.identifier || item.id || '').split('::')[1] || '').replace(/[_./-]+/g,' ');
  // A parent film identity cannot turn an explicitly labelled DVD extra into the film.
  if (/\b(?:bonus interview|interviews?|music videos?|making of|featurettes?|dvd menus?|deleted scenes?|trailers?)\b/i.test(selected)) return false;
  // Metadata review: these old entries are talk/music/sailing/skydiving, despite shared sports tags.
  if (['ian-and-jay-space-out-2024-07-07','Xcorps16TheMUSIChd2','Xcorps64NoodSailingHD2_201802','Xcorps4AIRBORNEhd2'].includes(source)) return false;
  const text = [item.title,item.seriesTitle,item.fileName,item.media?.sourceTitle,source,item.identifier || item.id,item.meta?.title]
    .filter(Boolean).join(' ').toLowerCase().replace(/[_./-]+/g,' ');
  if (/\b(?:city council|council meeting|public hearing|politics|political|podcasts?|talk show|full movie comedy|surf school|surf nazis|surf ninjas|surf s up|johnny tsunami|johnny kapahala|chalet girl|out cold|balamory|cbeebies|fan made|parody|gameplay|video games?|simulator|press conference|software tutorial)\b/.test(text)) return false;
  // Specific reviewed mixed episodes contain actual skating, unlike the excluded sibling episodes.
  if (['Xcorps21ASRhd2','Xcorps25MOTOSK8hd2','Xcorps47BIGAIRhd2','heroin-roger-homage-2022','element-bams-or-bust-2008','girl-chocolate-badass-meets-dumbass-2007','fourstar-gang-of-fourstar-2009'].includes(source)) return true;
  return /\b(?:surf(?:ing)?|skateboard(?:ing)?|snowboard(?:ing)?|skiing|skate video|skate film|transworld|411 ?vm|411 video magazine|mack dawg|endless summer|september sessions|world industries|tree fort|lo fi skate explosion)\b/.test(text);
}

export function iaReviewedCartoonSource(raw = {}) {
  return COMPLETE_CARTOON_SHORT_PARENTS.has(normalizeIaFileRecord(raw).sourceIdentifier);
}

export function iaGameShowYear(item = {}) {
  // Episode filenames and dates describe the broadcast; Archive year often
  // describes a recent upload of a much older collection.
  for (const text of [normalizeIaFileRecord(item).fileName, item.title]) {
    const years = [...String(text || '').matchAll(/(?:^|[^0-9])((?:19|20)\d{2})(?=[^0-9]|$)/g)]
      .map(match => Number(match[1])).filter(year => year >= 1940 && year <= 2026);
    if (years.length && new Set(years.map(year => year < 1980)).size === 1) return years[0];
  }
  return Number(item.broadcastYear || item.year) || 0;
}

export function iaModernGameShowAllowed(item = {}) {
  const meta = item.meta || {};
  const text = [item.identifier || item.id, item.sourceIdentifier, item.title, item.seriesTitle,
    item.fileName || item.media?.fileName, item.subject, item.subjects, meta.title, meta.subject, meta.subjects].filter(Boolean).join(' ').replace(/[_./-]+/g, ' ').replace(/['’]/g, '');
  if (/\b(?:nickelodeon|nick arcade|guts|figure it out|double dare|legends of the hidden temple|family game night|finders keepers|get the picture|make the grade|wild and crazy kids|brainsurge|brain surge|fun house|funhouse|masters of the maze|junior jeopardy|kids? (?:week|game shows?|edition|tournament)|teen (?:week|tournament|edition)|philippines|filipino|tagalog|family feud ph|concentration camps?|major fraud|podcast|reaction|documentary|retrospective|press conference)\b/i.test(text)) return false;
  // A phrase anywhere in an upload is not a show identity: e.g. a camp
  // documentary is not Concentration, nor a news headline Deal or No Deal.
  return [item.seriesTitle, item.title, meta.title, item.sourceIdentifier, item.identifier || item.id].filter(Boolean).some(value => {
    const identity = String(value).toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(?:the )?(?:new )?/, '');
    return /^(?:(?:19|20)\d{2} )?(?:price is right|wheel of fortune|jeopardy|family feud|who wants to be a millionaire|millionaire|deal or no deal|press your luck|supermarket sweep|match game|weakest link|divided|crystal maze|chase|catch 21|lingo|card sharks|(?:\d+ )*pyramid|hollywood squares|newlywed game|classic concentration|concentration|sale of the century|tic tac dough|jokers wild|(?:super )?password(?: plus)?|lets make a deal|greed|1 vs 100|win ben steins money|tpir)\b/.test(identity);
  });
}

export function iaGameShowEraAllowed(item, channel) {
  if (!['12', '22'].includes(String(channel))) return true;
  if (String(channel) === '22' && !iaModernGameShowAllowed(item)) return false;
  const text = [item.title,item.subject,item.description,item.fileName].filter(Boolean).join(' ');
  if (/\b(?:cryptography|cryptographic|password cracking|password manager|change password|reset password|aula|computer tutorial|software tutorial)\b/i.test(text)) return false;
  if (/\b(?:opening(?: title)? sequences?|opening titles|title sequence compilation|intro compilation)\b/i.test(String(item.title || ''))) return false;
  if (/\b(?:gmod|garry.?s mod|roblox|minecraft|gameplay|walkthrough|speedrun|podcast|reaction|parody|fan[- ]?made|mock game|video essay|retrospective|press conference|interactive dvd|dvd game)\b/i.test(text)) return false;
  const year = iaGameShowYear(item);
  return String(channel) === '12' ? year >= 1940 && year <= 1979 : year >= 1980 && year <= 2026;
}

export function iaMinimumFileRuntimeSeconds(rules = {}) {
  if (Array.isArray(rules.mediaTypes) && rules.mediaTypes.length && !rules.mediaTypes.includes('movies') && !rules.mediaTypes.includes('video')) return 0;
  const requested = Math.max(0, Number(rules.minRuntimeSeconds) || 0), channel = String(rules.channel || '');
  if (channel === '71') return Math.max(requested, 2700);
  if (['60','72'].includes(channel)) return Math.max(requested, 1800);
  if (channel === '150') return Math.max(requested, 120);
  return SHORT_FORM.has(channel) ? requested : Math.max(requested, FEATURES.has(channel) ? 3600 : 900);
}

function seconds(value) {
  if (value == null || value === '') return 0;
  if (Number.isFinite(Number(value))) return Math.max(0, Number(value));
  const parts = String(value).split(':').map(Number);
  if (parts.length === 2 && parts.every(Number.isFinite)) return parts[0] * 60 + parts[1];
  if (parts.length === 3 && parts.every(Number.isFinite)) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

// Publisher-specific identity proof; never merge unrelated same-title uploads.
function iaReviewedEpisodeKey(sourceIdentifier, fileName) {
  const source = String(sourceIdentifier || '').toLowerCase().replace(/^ia:/, '');
  const raw = String(fileName || '').split('/').pop().toLowerCase().replace(/(?:\.ia)?\.(?:mp4|m4v|webm|ogv)$/, '');
  const stem = raw.replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
  // These cached names were verified against Archive's identical SHA-1 and
  // explicit original-file relationship; never strip DVD title numbers globally.
  if (source === 'dvd-transfer-224' && /^(?:title 1 )?super bowl x \(2023 nfl network rebroadcast\)$/.test(stem)) return 'super bowl x (2023 nfl network rebroadcast)';
  if (source === 'the-september-sessions' && ['the september sessions',
    'the september sessions the tommorowland story brought to life in brilliant 16mm film'].includes(stem)) return 'the september sessions';
  if (source !== '411-vm-skateboarding-videos' || /\b(?:disc|part)\s*\d+/.test(stem)) return '';
  const volume = raw.match(/\b411vm[ _-]*(\d+)\.(\d+)/);
  if (volume) return '411vm volume ' + volume[1] + '.' + volume[2];
  const issue = stem.match(/\bissue\s*#?\s*0*(\d+)\b/) || stem.match(/\b411vm\s*#?\s*0*(\d+)\b/);
  if (issue && !/greatest/.test(stem)) return '411vm issue ' + Number(issue[1]);
  const best = stem.match(/best of.*?vol(?:ume)?\s*0*(\d+)/);
  if (best) return '411vm best ' + Number(best[1]);
  const europe = stem.match(/europe.*?((?:19|20)\d{2})/);
  if (europe) return '411vm europe ' + europe[1];
  if (/\blove affair\b/.test(stem)) return '411vm love affair';
  return '';
}
export function normalizeIaFileRecord(raw = {}) {
  const media = raw.media || {};
  const identifier = String(raw.identifier || raw.id || '');
  const url = String(media.url || raw.mediaUrl || raw.url || '');
  const sourceIdentifier = String(media.sourceIdentifier || raw.sourceIdentifier || raw.archiveId || identifier.split('::')[0]).replace(/^ia:/, '');
  let fileName = String(media.fileName || raw.fileName || raw.file || raw.sourceFile || identifier.split('::')[1] || '');
  if (!fileName && url) {
    try { const parsed = new URL(url); fileName = decodeURIComponent(parsed.pathname.split('/').slice(3).join('/')); } catch (_) { /* remains unknown */ }
  }
  const hasFileRuntime = ['runtime', 'duration', 'length'].some(key => Object.prototype.hasOwnProperty.call(media, key));
  const runtime = hasFileRuntime ? seconds(media.runtime || media.duration || media.length) : seconds(raw.runtimeSeconds || raw.durationSeconds || raw.duration || raw.runtime);
  const width = Number(media.width || raw.width || raw.videoWidth) || 0;
  const height = Number(media.height || raw.height || raw.videoHeight) || 0;
  const aspectRatio = width > 0 && height > 0 ? width / height : Number(media.aspectRatio || raw.aspectRatio) || 0;
  const stem = iaReviewedEpisodeKey(sourceIdentifier, fileName) || fileName.toLowerCase().replace(/\.(?:mp4|m4v|mov|ogv|webm|mp3|flac|ogg|oga|wav|m4a|aac)$/i, '')
    .replace(/(?:[._ -](?:ia|h\.?264|avc|x264|mpeg4|webm|ogv|\d{2,4}kb|orig|original|source|low|small|preview|proxy))+$/i, '')
    .replace(/\s*\[comm\]\s*$/i, '').trim()
    // Some collection derivatives repeat a matching episode index twice.
    .replace(/^(\d+)\s+episode\s*,?\s*(\d+)\b/i, (all, index, episode) => Number(index) === Number(episode) ? 'episode ' + Number(episode) : all)
    .replace(/^episode\s*,?\s*(\d+)\b/i, (_, episode) => 'episode ' + Number(episode));
  const logicalId = sourceIdentifier.toLowerCase() + (stem ? '::' + stem : '');
  return { ...raw, sourceIdentifier, fileName, logicalId, runtimeSeconds: runtime, duration: runtime || null,
    width, height, aspectRatio: aspectRatio || null,
    language: String(media.language || raw.language || '').toLowerCase(),
    sourceUrl: String(media.sourceUrl || raw.sourceUrl || (sourceIdentifier ? 'https://archive.org/details/' + encodeURIComponent(sourceIdentifier) : '')),
    rights: String(media.rights || raw.rights || raw.license || ''),
    seriesId: String(raw.seriesId || raw.seriesTitle || raw.family || sourceIdentifier),
    seriesTitle: String(raw.seriesTitle || ''),
    verification: String(media.verification || raw.verification || 'metadata-only'),
    verifiedAt: Number(media.verifiedAt || raw.verifiedAt) || 0,
    metadataVerifiedAt: Number(media.metadataVerifiedAt || raw.metadataVerifiedAt) || 0,
    media: { ...media, url, runtime, width, height, sourceIdentifier, fileName },
  };
}

export function qualifyIaFileRecord(raw, rules = {}, now = Date.now()) {
  const item = normalizeIaFileRecord(raw), type = String(item.media.type || item.mediaType || item.type || 'video');
  const reject = (reason, needsHydration = false) => ({ accepted: false, reason, needsHydration, item });
  if (!item.media.url) return reject('unresolved-media', true);
  if (item.verification === 'failed' || raw.playability === 'failed') return reject('failed-media');
  const transportValid = item.verification === 'transport' && item.verifiedAt > 0 && now - item.verifiedAt <= 86400_000 && item.verifiedAt <= now + 60_000;
  if (type === 'audio') {
    if (['124', '575', '905', '908', '909', '912', '913', '920', '922', '926', '928', '929'].includes(String(rules.channel)) && !iaReviewedFileAllowed(item, rules.channel)) return reject('off-genre-reviewed-collection');
    if (rules.iaRepair === true && rules.requireTransport !== false && !transportValid) return reject('unverified-transport', true);
    return { accepted: !Array.isArray(rules.mediaTypes) || !rules.mediaTypes.length || rules.mediaTypes.includes('audio'), reason: 'audio-contract', item };
  }
  const text = [item.title, item.description, item.subject, item.fileName].filter(Boolean).join(' ').toLowerCase();
  const channel = String(rules.channel || '');
  if (['52','53','55','56','57','58','59','60','61','62','63','64','65','66','68','69','70','71','72','73','74','75','76','77','78','79'].includes(channel) && iaKnownVideoPolicyViolation(item, rules)) return reject('off-genre-sports');
  if (/^(?:1(?:0\d|1[0-79]|2[024-79]|3[013-6]|5[248])|20[258]|21[136]|22[34679]|23[14])$/.test(channel) && iaKnownVideoPolicyViolation(item, rules)) return reject('off-genre-film-format-or-era');
  if (!iaReviewedFileAllowed(item, channel)) return reject('off-genre-reviewed-collection');
  const completeCartoon = channel === '150' && COMPLETE_CARTOON_SHORT_PARENTS.has(item.sourceIdentifier)
    && !/\b(?:clip|trailer|preview|teaser|promo|bumper|intro|introduction|outro|review|reaction|tutorial|interview|bonus|menu|featurette|tiktok|reels)\b|#shorts|youtube shorts/i.test(text);
  if (/\b(?:podcasts?|vodcasts?|fan[- ]?made|fan[- ]?(?:film|movie|edit)|fanfic|unofficial remake|reaction video)\b/i.test(text)) return reject('policy-contamination');
  if (/\b(?:portrait|vertical)\s+(?:video|format|orientation|mode|footage|clip)\b|\b(?:shot|filmed|recorded|uploaded) in (?:portrait|vertical)\b|9\s*:\s*16|#shorts\b|\byoutube shorts\b/i.test(text) || (item.aspectRatio && item.aspectRatio <= 1)) return reject('portrait-media');
  if (!item.aspectRatio) return reject('unknown-geometry', true);
  if (channel === '150' && /\b(?:noods|network ident|logo compilation|bumper compilation|animated background|background video loop|stock animation|stock footage|motion graphics|screensaver)\b/i.test(text)) return reject('off-genre');
  if (channel === '150' && /\b(?:pt[- _.]?br|dublado|dublagem|em portugu[eê]s)\b/i.test(text)) return reject('non-english-edition');
  if (channel === '150' && item.sourceIdentifier === 'fat-albert-72' && /\((?:alternate version|attention study|1984 version|banned and uncensored version)\)/i.test(text)) return reject('duplicate-edition');
  if (!INTERNATIONAL.has(channel) && /\b(?:dansk tale|dublado|dublagem|deutsche fassung|deutschsprachig|(?:french|german|spanish|italian|portuguese|russian|danish) dub(?:bed)?|dubbed in (?:french|german|spanish|italian|portuguese|russian|danish))\b/i.test(text)) return reject('non-english-edition');
  if (!iaGameShowEraAllowed(item, channel)) return reject('wrong-era');
  if (!archiveMovieAllowed(item, channel)) return reject('off-genre-film-format-or-era');
  const floor = iaMinimumFileRuntimeSeconds(rules);
  if (!item.runtimeSeconds) return reject('unknown-runtime', true);
  if (channel === '150' && item.runtimeSeconds < 900 && !completeCartoon) return reject('unreviewed-cartoon-short');
  if (item.runtimeSeconds < floor) return reject('short-runtime');
  if (!INTERNATIONAL.has(channel) && item.language && !/^(?:und|unknown|undetermined|n\/a)$/.test(item.language)
    && !/(?:^|[,; /])(?:eng|en(?:[-_][a-z]+)?|english)(?:$|[,; /])/.test(item.language)) return reject('non-english-edition');
  if (item.verification === 'failed' || raw.playability === 'failed') return reject('failed-media');
  if (rules.requireTransport !== false && !transportValid) return reject('unverified-transport', true);
  return { accepted: true, reason: 'file-qualified', needsHydration: false, item };
}
