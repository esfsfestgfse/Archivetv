/* Per-session rotation state for the Version 2 API. A session+channel is the
 * coordination atom; one viewer's Next action cannot consume another's. */
import { normalizeIaFileRecord, qualifyIaFileRecord, iaKnownVideoPolicyViolation, iaSportingLifeAllowed, iaCourtroomAllowed, iaCookingAllowed, iaHuntingAllowed, iaReviewedFileAllowed, iaReviewedTvFamily, iaGameShowYear } from './ia_file_contract.js';
import { archiveFilmKey, archiveMovieChannel, balanceArchiveMovieEras } from './ia_movie_programs.js';
import Sports from './assets/sports-programs.js';
import SourcePrograms from './assets/source-program-policy.js';
import { handleIaOwnedState, readIaChunkedState, writeIaChunkedState } from './ia_durable_state.js';

/* Keep enough verified candidates in the session shelf that a fresh tune is
 * not forced back onto the same five rows. The public player still receives a
 * small immediate shelf; this is only the hidden rotation window. */
const MAX_SEEN = 1024;
const MAX_ITEMS = 96;
const MAX_RESERVATION_ITEMS = 1024;
const ARCHIVE_IDENTITY_PILOTS = new Set(['502', '150', '929']);
export function archiveIdentityPilot(channel, requested) { return requested === true && ARCHIVE_IDENTITY_PILOTS.has(String(channel)); }
const REVIEWED_BROADCAST_CHANNELS = new Set(['14', '15', '17', '18', '19', '20', '57', '60', '61', '62', '63', '65', '79', '81', '82', '119', '122', '127', '129', '134', '202', '205', '208', '227']);

function itemId(item) {
  const value = item && (item.identifier || item.id || (item.media && item.media.url));
  return String(value || "").trim().slice(0, 500);
}

function cleanItems(items, limit = MAX_ITEMS) {
  if (!Array.isArray(items)) return [];
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const id = itemId(item);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

function resolvedMedia(item) {
  return /^https?:\/\//i.test(String(item?.media?.url || item?.mediaUrl || item?.url || '').trim());
}

function mergeCatalog(existing, incoming, seenIds, limit = MAX_ITEMS, requirePlayable = false, historyIdentity = itemId) {
  const played = new Set(Array.isArray(seenIds) ? seenIds : []);
  const merged = [];
  const positions = new Map();
  for (const item of [...(Array.isArray(existing) ? existing : []), ...(Array.isArray(incoming) ? incoming : [])]) {
    const id = itemId(item);
    if (!id) continue;
    if (positions.has(id)) {
      const index = positions.get(id), previous = merged[index];
      const known = Object.fromEntries(Object.entries(item).filter(([, value]) => value !== undefined && value !== null && value !== ""));
      merged[index] = { ...previous, ...known };
      if (previous.media || item.media) merged[index].media = { ...previous.media, ...item.media };
      continue;
    }
    positions.set(id, merged.length);
    merged.push(item);
  }
  if (merged.length <= limit) return merged;
  /* Keep the session catalog stable, but make room for newly discovered rows
     by evicting played entries before unseen ones. This preserves the union
     of the active upstream windows without letting the DO grow unbounded. */
  const unseen = merged.filter((item) => !played.has(historyIdentity(item)));
  const playedItems = merged.filter((item) => played.has(historyIdentity(item)));
  // Pending discovery cannot occupy every bounded rotation slot while a
  // resolved first-play item waits outside the window. D1 keeps the full index.
  if (requirePlayable) return [...unseen.filter(resolvedMedia), ...playedItems.filter(resolvedMedia),
    ...unseen.filter(item => !resolvedMedia(item)), ...playedItems.filter(item => !resolvedMedia(item))].slice(0, limit);
  return unseen.concat(playedItems).slice(0, limit);
}

function rotate(items, offset) {
  if (items.length < 2) return items;
  const start = Math.abs(Number(offset) || 0) % items.length;
  return items.slice(start).concat(items.slice(0, start));
}

function normalizedFamily(value) {
  return String(value || "")
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Audited single-series parents, not mixed-show or multi-film collections.
// Their legacy display labels cannot manufacture extra rotation families.
const IA_REVIEWED_SINGLE_SERIES_FAMILIES = Object.freeze({
  'pokemon-indigo-league-season-1-1998': 'pokemon',
  'american-experience-episodes': 'american experience',
  'blackadder-remastered': 'blackadder',
  'ghost-stories-for-christmas-2000': 'ghost stories for christmas',
  'thequatermassconclusion1979': 'quatermass',
  'freakylinks-complete-series-2000': 'freakylinks',
});

function familyId(item) {
  const source = item.sourceIdentifier || itemId(item).split("::")[0];
  const explicit = item.seriesTitle || item.family || item.seriesId;
  const title = String(item.title || "").trim();
  const gameTitle = normalizedFamily(title).replace(/^the /, '');
  if (/^(?:\d+ )*pyramid(?: |$)/.test(gameTitle)) return 'pyramid';
  const gameShow = gameTitle.match(/^(what s my line|to tell the truth|i ve got a secret|beat the clock|price is right|family feud|match game|password plus|super password|password|card sharks|press your luck|wheel of fortune|jeopardy|deal or no deal|supermarket sweep|weakest link|figure it out|family game night|nickelodeon guts|divided|crystal maze|hollywood squares|newlywed game|let s make a deal|sale of the century|tic tac dough|joker s wild|concentration|you bet your life|queen for a day|strike it rich|treasure hunt|truth or consequences|do you trust your wife)(?: |$)/);
  if (gameShow) return gameShow[1];
  const titleParts = title.split(/\s+[·—]\s+/, 2);
  const explicitIsUploadId = explicit && normalizedFamily(explicit) === normalizedFamily(source);
  const reviewedParent = String(source).toLowerCase();
  const reviewedFamily = Object.hasOwn(IA_REVIEWED_SINGLE_SERIES_FAMILIES, reviewedParent) ? IA_REVIEWED_SINGLE_SERIES_FAMILIES[reviewedParent] : null;
  if (reviewedFamily && (!explicit || explicitIsUploadId || normalizedFamily(explicit) === reviewedFamily)) return reviewedFamily;
  // Old and refreshed complete-series labels identify the same Benson show.
  // Preserve an explicitly different editorial series; a title mention alone
  // must not overwrite its identity.
  if ((!explicit || explicitIsUploadId || normalizedFamily(explicit) === 'benson') &&
    /\bbenson\b/.test(normalizedFamily([titleParts[0], source, explicit].join(' ')))) return 'benson';
  // Re-score old guest-based labels using the host title, not episode guests.
  const televisionShow = normalizedFamily(titleParts[0]).match(/\b(jack benny|burns and allen|i love lucy|honeymooners|dick van dyke|mary tyler moore|andy griffith|leave it to beaver|green acres|addams family|munsters|bewitched|i dream of jeannie|get smart|clutch cargo|space angel|top cat|pink panther show|new scooby doo movies|scooby doo show|flintstones|jetsons)\b/);
  if (televisionShow) return televisionShow[1];
  const titleFamily = titleParts.length > 1 && titleParts[0].trim().length >= 3 ? titleParts[0].trim() : "";
  /* Archive commonly copies each upload identifier into `seriesId`, which
     makes three episodes of the same show look like three unrelated families.
     When that synthetic value matches the source identifier, prefer the
     editorial series prefix already present in our normalized display title. */
  return normalizedFamily(titleFamily && (!explicit || explicitIsUploadId) ? titleFamily : (explicit || titleFamily || source));
}

function monsterFilmFamily(item) {
  const title = normalizedFamily(item.title || item.sourceIdentifier || itemId(item));
  const franchise = title.match(/\b(?:godzilla|gojira|gamera|king kong|ultraman|mothra|rodan)\b/)?.[0];
  return franchise ? 'kaiju:' + (franchise === 'gojira' ? 'godzilla' : franchise) : familyId(item);
}

function reviewedVhsEpisode({sourceIdentifier, fileName}) {
  const source = sourceIdentifier.toLowerCase();
  const file = normalizedFamily(fileName);
  if (['01-sidekicks-1986-are-these-your-kicks','01-la-theorie-de-la-relativite-aka.-are-these-your-kicks-french-tv-english'].includes(source)
    && /\bare these your kicks\b/.test(file)) return 'archive:tv:sidekicks 1986:s1e1';
  if (['02-sidekicks-1986-open-house','02-la-fete-de-l-ecole-aka.-open-house-french-tv-english'].includes(source)
    && /\bopen house\b/.test(file)) return 'archive:tv:sidekicks 1986:s1e2';
  if (['03-sidekicks-1986-i-hate-the-neighbors-1986-10-17','03-i-hate-the-neighbors-abc-1986-10-17'].includes(source)
    && /\bi hate the neighbors\b/.test(file)) return 'archive:tv:sidekicks 1986:s1e3';
  return '';
}

function episodeKey(item, channel) {
  const record = normalizeIaFileRecord(typeof item === 'string' ? { identifier: item } : item);
  return (channel === '502' && reviewedVhsEpisode(record)) || SourcePrograms.archiveHolidayProgramKey(channel, record) || record.logicalId;
}

const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');

function classicBroadcastDate(text, lastYear = 1979) {
  for (const match of text.matchAll(/\b(19[4-9]\d|20[0-2]\d)\s*(0[1-9]|1[0-2])\s*(0[1-9]|[12]\d|3[01])\b/g)) {
    const [year, month, day] = match.slice(1).map(Number);
    if (year <= lastYear && day <= new Date(Date.UTC(year, month, 0)).getUTCDate()) return match.slice(1).join('-');
  }
  for (const match of text.matchAll(/\b(?:([a-z]{3,9})\s+(0?[1-9]|[12]\d|3[01]),?|(0?[1-9]|[12]\d|3[01])\s+([a-z]{3,9}))\s+(19[4-9]\d|20[0-2]\d)\b/gi)) {
    const month = MONTHS.indexOf((match[1] || match[4]).slice(0, 3).toLowerCase()) + 1;
    const year = Number(match[5]), day = Number(match[2] || match[3]);
    if (month && year <= lastYear && day <= new Date(Date.UTC(year, month, 0)).getUTCDate()) {
      return [year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
    }
  }
  return '';
}

function classicProgramKey(item, channel) {
  const { sourceIdentifier, fileName, logicalId } = item;
  const title = String(item.title || '');
  const series = familyId(item);
  if (!series || series === normalizedFamily(sourceIdentifier) && !(channel === '11' && normalizedFamily(item.seriesTitle) === series)) return logicalId;
  const text = [fileName, title].join(' ').replace(/[_.-]+/g, ' ');
  if (/\b(?:(?:part|disc|volume)\s+\d+|compilation|marathon|double feature)\b/i.test(text)) return logicalId;
  if (channel === '2' || channel === '12') {
    const date = classicBroadcastDate(text);
    if (date) return ['classic', channel, series, date].join(':');
  }
  const releaseOrder = channel === '150' && text.match(/\bs?(19[2-7]\d)\s*e(?:p)?\s*(\d{1,3})\b/i);
  if (releaseOrder) return ['classic', channel, series, releaseOrder[1] + 'e' + Number(releaseOrder[2])].join(':');
  const episode = text.match(/\bs(?:eason)?\s*(\d{1,2})\s*e(?:pisode|p)?\s*(\d{1,3})\b/i)
    || text.match(/\b(\d{1,2})\s*x\s*(\d{1,3})\b/i);
  if (episode) return ['classic', channel, series, 's' + Number(episode[1]) + 'e' + Number(episode[2])].join(':');
  const short = channel === '150' && title.match(/\s[·—]\s(.{4,120}?)\s+\((19[2-7]\d)\)$/);
  if (short && !/\b(?:episode|cartoon|unknown|collection)\s*\d*$/i.test(short[1])) {
    return ['classic', channel, series, normalizedFamily(short[1]), short[2]].join(':');
  }
  return logicalId;
}

function classicDecade(item, channel) {
  if (channel === '22') {
    const year = iaGameShowYear(item);
    return year >= 1980 && year <= 2026 ? Math.floor(year / 10) * 10 : 0;
  }
  if (channel === '11' || channel === '13') {
    const year = Number(item.broadcastYear || item.year);
    return Number.isInteger(year) && year >= 1930 && year <= 2026 ? Math.floor(year / 10) * 10 : 0;
  }
  const text = [item.broadcastYear, item.fileName, item.title, item.year].join(' ');
  const year = Number(text.match(/(?:^|[^0-9])(19[2-8]\d)(?=[^0-9]|$)/)?.[1]);
  return year ? Math.floor(year / 10) * 10 : 0;
}


// These exact tapes repeatedly held up startup or a decoded guide backup.
const SOUL_TRAIN_LATE_START_FILE = "SoulTrain-Episode15WithChampaignDeBarge-5141983::Soul Train with Champaign DeBarge.mp4";
const VHS_LATE_START_FILES = new Set([
  '01-14-1997-wtol-cbs-tape-3pt-1yr-2026::01-14-1997-Wtol-cbs-tape3pt1yr2026.mp4',
  'vintage-commercials-t42a-wpwr-tng-neutral-zone-abc-twin-peaks-may-1990-part-1::tape.mp4',
  'vintage-commercials-v25a-wttw-newshour-chicago-tonight-mystery-jan-1999-part-1::tape.mp4',
  'vintage-commercials-tvh8a-nbc5-unsolved-mysteries-apr-21-1995-oct-6-1993-disc-a::tape.mp4',
  'vintage-commercials-v24b-sci-fi-taken-encore-marathon-dec-14-2002-part-2::tape.mp4',
]);

function archiveVhsSeries(item) {
  const source = String(item.sourceIdentifier || itemId(item).split('::')[0]).toLowerCase();
  if (source === '01-la-theorie-de-la-relativite-aka.-are-these-your-kicks-french-tv-english') return 'sidekicks 1986';
  if (source === 'wbgu-2-wdcrv-nywrk') return 'wbgu workshop broadcasts';
  const title = normalizedFamily(item.seriesTitle || item.title).replace(/^(?:\d+ |premiere )+/, '');
  if (/^(?:disney s )?sidekicks (?:19)?86\b/.test(title)) return 'sidekicks 1986';
  if (/^(?:disney s )?dumbo(?: s)? circus\b/.test(title)) return 'dumbo s circus';
  if (/^(?:the )?adventures? (?:of )?sonic the hedgehog\b/.test(title)) return 'adventures of sonic the hedgehog';
  if (/^sonic the hedgehog (?:sat ?am|1993)\b/.test(title)) return 'sonic satam';
  if (/^mtv (?:120 minutes|loveline)\b/.test(title) && /\b120 minutes\b/.test(title)) return 'mtv 120 minutes';
  return '';
}

// Prefer the label on the selected file over a mixed host's collection title.
function lateNightHost(item) {
  const id = itemId(item).split('::');
  const source = item.sourceIdentifier || id[0];
  const patterns = [
    ['steve allen', /\b(?:tonight (?:starring|with) steve allen|steve allen show)\b/],
    ['jack paar', /\b(?:tonight (?:starring|with) jack paar|jack paar show)\b/],
    ['johnny carson', /\b(?:tonight show ?(?:starring|with) johnny carson|johnny carson show)\b/],
    ['jay leno', /\btonight show (?:with|starring) jay leno\b/],
    ['conan o brien', /\b(?:late night|tonight show) (?:with|starring) conan o brien\b/],
    ['david letterman', /\b(?:late night|late show) with david letterman\b/],
    ['dick cavett', /\bdick cavett (?:show|interview)\b/],
    ['merv griffin', /\bmerv griffin show\b/],
    ['mike douglas', /\bmike douglas show\b/],
    ['roseanne barr', /\broseanne show\b/],
    ['phil donahue', /\b(?:phil donahue show|donahue show)\b/],
    ['tom snyder', /\b(?:tom snyder|tomorrow (?:monsters and movies|show))\b/],
    ['arsenio hall', /\barsenio(?: hall(?: show)?|199[0-9])\b/],
  ];
  for (const value of [item.media?.fileName || item.fileName || id[1], item.title, source]) {
    const label = normalizedFamily(value).split(/\bs\d{1,2}e\d{1,3}\b/)[0];
    const match = patterns.find(([, pattern]) => pattern.test(label));
    if (match) return match[0];
  }
  return '';
}

const IA_MUSIC_BALANCE_CHANNELS = new Set(['901', '903', '905', '908', '909', '913', '914', '919', '920', '921', '922', '926', '928', '929']);
function archiveFamilyId(item, channel) {
  if (channel === '928') return SourcePrograms.archiveJazzMaster(item) || familyId(item);
  if (IA_MUSIC_BALANCE_CHANNELS.has(channel) && channel !== '929') {
    const creator = Array.isArray(item.creator) ? item.creator[0] : item.creator;
    const prefix = String(item.title || '').match(/^(.+?)\s+[·—]\s+/)?.[1];
    const credit = normalizedFamily(item.artist || creator || prefix || '');
    if (channel === '922' && /\bmark heard\b/i.test(item.title || '')) return 'performer:mark heard';
    if (credit && !/\b(?:archive|various|collection|compilation|unknown)\b/.test(credit)) return 'performer:' + credit;
  }
  if (channel === '243' || channel === '251') {
    const label = normalizedFamily([item.seriesTitle, item.title, item.sourceIdentifier].filter(Boolean).join(' '));
    if (channel === '243') {
      return label.match(/\b(bonanza|dragnet|meet corliss archer|allo allo|the dennis day show|the colgate comedy hour|colgate comedy hour|friday night dinner|dangerous assignment)\b/)?.[0] || familyId(item);
    }
    return label.match(/\b(newshour|american masters|american experience|great performances|frontline|nova|independent lens|an american family|the french chef|julia child (?:and )?more company|the new yankee workshop|club connect|pbs kids|mpt kids)\b/)?.[0] || familyId(item);
  }
  if (channel === '211' || channel === '213') {
    const label = normalizedFamily([item.seriesTitle, item.title, item.sourceIdentifier || itemId(item)].filter(Boolean).join(' '));
    const series = label.match(/\b(the french chef|julia child(?: and company| more company)?|america s test kitchen|yan can cook|good eats|great chefs|essential pepin|nasa destination tomorrow)\b/)?.[0];
    if (series) return series;
  }
  if (channel === '223') {
    const label = normalizedFamily([item.seriesTitle, item.title, item.sourceIdentifier || itemId(item)].filter(Boolean).join(' '));
    return label.match(/\b(rap city|yo mtv raps)\b/)?.[0] || familyId(item);
  }
  if (channel === '220') {
    const label = normalizedFamily([item.seriesTitle, item.title, item.sourceIdentifier || itemId(item)].filter(Boolean).join(' '));
    if (/\b(?:bob ross|joy of painting)\b/.test(label)) return 'the joy of painting';
    if (/\b(?:reading rainbow|levar burton)\b/.test(label)) return 'reading rainbow';
    if (/\b(?:this old house|toh s\d+)\b/.test(label)) return 'this old house';
  }
  if (channel === '154') {
    const label = normalizedFamily([item.seriesTitle, item.title, item.sourceIdentifier || itemId(item)].filter(Boolean).join(' '));
    const series = label.match(/\b(dragnet|hill street blues|adam 12|columbo|hawaii five o)\b/)?.[0];
    if (series) return series;
  }
  if (['126', '127', '130'].includes(channel)) {
    const label = normalizedFamily([item.title, item.seriesTitle, item.sourceIdentifier || itemId(item)].filter(Boolean).join(' '));
    if (channel === '126') {
      return label.match(/\b(the professionals|the sweeney|minder|prime suspect|midsomer murders|inspector morse|agatha christie|poirot|miss marple)\b/)?.[0] || familyId(item);
    }
    if (channel === '127') {
      if (/\b(?:top of the pops|totp)\b/.test(label)) return 'top of the pops';
      return label.match(/\b(beatles anthology|thebeatlesanthology|the chart show|ready steady go|old grey whistle test|later with jools holland)\b/)?.[0] || familyId(item);
    }
    if (/\b(?:tottenham|spurs)\b/.test(label)) return 'tottenham hotspur';
    if (/\b(?:manchester city|man city|manchester united|man utd|man united)\b/.test(label)) return 'manchester clubs';
    if (/\b(?:celtic|rangers)\b/.test(label)) return 'scottish clubs';
    return label.match(/\b(arsenal|chelsea|liverpool|everton|blackpool|bolton wanderers|west bromwich albion|preston north end|newcastle united|leeds united|england)\b/)?.[0] || familyId(item);
  }
  const television = iaReviewedTvFamily(item, channel);
  if (television) return television;
  if (channel === '17') return lateNightHost(item) || familyId(item);
  if (channel === '15') {
    const source = normalizedFamily(item.sourceIdentifier || itemId(item).split('::')[0]);
    const label = normalizedFamily([item.title, item.subject, item.subjects, item.meta?.subject].filter(Boolean).join(' '));
    if (/\btake it to the auction\b/.test(label) || /^(?:00\d{2}\s*auction|bcmmev auction\s*\d+)$/.test(source)) return 'take it to the auction';
    if (/\ba new vaudeville revue\b/.test(label) || /^0\d{2} vaudeville(?: ?20\d{2})?$/.test(source)) return 'a new vaudeville revue';
    if (/\bcoffee (?:and )?connections\b/.test(source + ' ' + label) || /^0\d{2} cnc (?:with )?town planner\b/.test(source)) return 'coffee and connections';
  }
  if (channel === '502') return archiveVhsSeries(item) || familyId(item);
  if (channel === '929') {
    // Title prefixes and credited performers are supplied by the recording
    // catalog. Generic compilation labels still use the existing family.
    const title = String(item.title || '');
    const prefix = title.match(/^(.+?)\s+[·—]\s+/)?.[1];
    const creator = Array.isArray(item.creator) ? item.creator[0] : item.creator;
    const credit = String(item.artist || creator || prefix || '').split(/\s+(?:and|with|feat\.?|&)\s+|\s*;\s*/i)[0];
    const artist = normalizedFamily(credit);
    if (artist && !/\b(?:78rpm|collection|compilation|archive|unknown|various)\b/.test(artist)) return 'performer:' + artist;
  }
  return familyId(item);
}

export function archiveProgramIdentity(item, channel) {
  return archiveProgramKey(normalizeIaFileRecord(typeof item === 'string' ? { identifier: item } : item),String(channel));
}

function archiveProgramKey(record, channel) {
  const { sourceIdentifier, fileName, logicalId } = record;
  const reviewedProgram = SourcePrograms.archiveHolidayProgramKey(channel, record) || SourcePrograms.archiveMusicProgramKey(channel, record);
  if (reviewedProgram) return reviewedProgram;
  // These two Tamers file labels identify the same third-season episode.
  if (channel === '151' && /^digimon-digital-monsters-the-complete-seasons-1-4-collection/i.test(sourceIdentifier)) {
    const episode = normalizedFamily(fileName).match(/\bdigimon (?:tamers 1x|3x)(\d{1,2})\b/)?.[1];
    if (episode) return 'archive:tv:digimon tamers:e' + Number(episode);
  }
  if (channel === '205' && /^01\.withoutchristwecandonothingzacpoonen(?:720|1080)p$/i.test(sourceIdentifier)) {
    return 'archive:sermon:zac poonen:dubai meetings 2017:without christ we can do nothing';
  }
  if (channel === '502') {
    // These source archives contain two transfers of reviewed Sidekicks episodes.
    // Restrict the alias to its selected episode file, even inside a collection.
    const reviewedEpisode = reviewedVhsEpisode(record);
    if (reviewedEpisode) return reviewedEpisode;
    const series = archiveVhsSeries(record);
    const text = [fileName, record.title].filter(Boolean).join(' ').replace(/[_.-]+/g, ' ');
    if (series && !/\b(?:block|marathon|compilation|(?:part|disc|volume)\s+\d+|double feature)\b/i.test(text)) {
      const episode = text.match(/\bs(?:eason)?\s*(\d{1,2})\s*e(?:pisode|p)?\s*(\d{1,3})\b/i)
        || text.match(/\b(\d{1,2})\s*x\s*(\d{1,3})\b/i);
      if (episode) return ['archive','tv',series,'s'+Number(episode[1])+'e'+Number(episode[2])].join(':');
    }
  }
  if (channel === '929' && (record.media.type === 'audio' || /\.(?:mp3|ogg|flac|m4a|wav)$/i.test(fileName))) {
    const filename = normalizedFamily(fileName.split('/').pop());
    const side = filename.match(/^\d*\s*((?:rca )?victor|columbia|brunswick)\s+(?:record\s+)?(\d{3,7})\s*([ab])\b/);
    if (side) {
      const take = normalizedFamily([fileName,record.title].join(' ')).match(/\btake\s+(\d+)\b/)?.[1];
      return ['archive','78',side[1].replace(/^rca /,''),side[2]+side[3],take||''].join(':');
    }
  }
  if (channel === '17') {
    const host = lateNightHost(record);
    const text = [fileName, record.title].join(' ').replace(/[_.-]+/g, ' ');
    const date = host && !/\b(?:compilation|marathon|highlights|bonus|promo)\b/i.test(text) && classicBroadcastDate(text, 2026);
    if (date) return ['archive', 'talk', host, date].join(':');
  }
  if (['18', '19', '20'].includes(channel)) {
    const series = iaReviewedTvFamily(record, channel);
    const selected = [fileName, record.title].join(' ').replace(/[_.-]+/g, ' ');
    if (series && !/\b(?:compilation|marathon|(?:part|disc|volume)\s+\d+)\b/i.test(selected)) {
      const episode = selected.match(/\b(?:s(?:eason)?\s*(\d{1,2})\s*e(?:pisode|p)?\s*(\d{1,4})|(\d{1,2})\s*x\s*(\d{1,4}))\b/i);
      if (episode) return ['archive', 'tv', series, 's'+Number(episode[1] || episode[3])+'e'+Number(episode[2] || episode[4])].join(':');
    }
  }
  if (channel === '22' && familyId(record) === 'jeopardy') {
    const date = classicBroadcastDate([fileName, record.title].join(' ')
      .replace(/\bj(?=(?:19|20)\d{6}\b)/gi, ' ').replace(/[_.-]+/g, ' '), 2026);
    if (date && Number(date.slice(0,4)) >= 1980) return 'archive:tv:jeopardy:' + date;
  }
  if (channel === '3') return archiveFilmKey(record) || logicalId;
  return ['2', '10', '11', '12', '150'].includes(channel) ? classicProgramKey(record,channel) : logicalId;
}

function firstCopyPerProgram(rows, keyFor, preferred = new Map()) {
  const programs = new Map();
  for (const item of rows) {
    const key = keyFor(item);
    if (!programs.has(key) || preferred.get(key) === itemId(item)) programs.set(key,item);
  }
  return programs;
}

function reservationCatalog(existing, incoming, seen, keyFor = episodeKey, keepCopies = false) {
  const rows = mergeCatalog(existing, incoming, seen, keepCopies ? MAX_RESERVATION_ITEMS * 2 : MAX_RESERVATION_ITEMS);
  if (keepCopies) {
    if (rows.length <= MAX_RESERVATION_ITEMS) return rows;
    const programs = [...firstCopyPerProgram(rows, keyFor).values()];
    const representatives = new Set(programs.map(itemId));
    return programs.concat(rows.filter(item => !representatives.has(itemId(item)))).slice(0, MAX_RESERVATION_ITEMS);
  }
  const positions = new Map(), result = [];
  for (const item of rows) {
    const key = keyFor(item);
    if (positions.has(key)) {
      // Keep one complete encoding record; never graft another file's identity onto its URL.
      const index = positions.get(key);
      if (Number(item.media && item.media.verifiedAt) > Number(result[index].media && result[index].media.verifiedAt)) result[index] = item;
    } else { positions.set(key, result.length); result.push(item); }
  }
  return result;
}

/* Apply editorial balance to the small shelf, never to the stored inventory.
   A sparse family pool may relax the cap only after all other families get a
   turn; the result explicitly reports that constrained condition. */
function appendBalanced(selected, pool, count, diversity = {}, allowRelaxation = true, familyFor = familyId) {
  const ids = new Set(selected.map(itemId)), families = new Map();
  selected.forEach(item => families.set(familyFor(item), (families.get(familyFor(item)) || 0) + 1));
  const cap = Math.max(1, Math.min(count, Number(diversity.maxPerFamily) || count));
  let relaxed = false;
  for (const loosen of allowRelaxation ? [false, true] : [false]) {
    for (const item of pool) {
      if (selected.length >= count) return relaxed;
      const id = itemId(item), family = familyFor(item);
      if (ids.has(id) || (!loosen && (families.get(family) || 0) >= cap)) continue;
      if (loosen && (families.get(family) || 0) >= cap) relaxed = true;
      selected.push(item); ids.add(id); families.set(family, (families.get(family) || 0) + 1);
    }
  }
  return relaxed;
}

export class SessionRotation {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; }

  async state(limit = MAX_ITEMS, requirePlayable = false) {
    const prefix = limit === MAX_RESERVATION_ITEMS ? 'ia-reservation' : requirePlayable ? 'ia-rotation' : '';
    const value = (prefix && await readIaChunkedState(this.ctx.storage, prefix)) || await this.ctx.storage.get("rotation");
    if (!value || typeof value !== "object") return { version: 2, catalog: [], seen: [], cursor: 0, updatedAt: 0 };
    return {
      version: 2,
      catalog: cleanItems(value.catalog, limit),
      seen: Array.isArray(value.seen) ? value.seen.filter(Boolean).slice(-MAX_SEEN) : [],
      cursor: Number(value.cursor) || 0,
      cycleGeneration: Number(value.cycleGeneration) || 0,
      updatedAt: Number(value.updatedAt) || 0,
      reserved: Array.isArray(value.reserved) ? value.reserved.slice(0, 5) : [],
      cooldowns: value.cooldowns && typeof value.cooldowns === "object" ? value.cooldowns : {},
      playing: String(value.playing || ""),
      sportsSeen: Array.isArray(value.sportsSeen) ? value.sportsSeen.filter(x => typeof x === "string").slice(-MAX_SEEN) : [],
      sportsChannel: Sports.enabled(value.sportsChannel) ? String(value.sportsChannel) : '',
      seenPrograms: Array.isArray(value.seenPrograms) ? value.seenPrograms.filter(key => typeof key === 'string').slice(-MAX_SEEN) : [],
    };
  }

  async fetch(request) {
    if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
    let body;
    try { body = await request.json(); } catch (_) { return Response.json({ error: "invalid rotation payload" }, { status: 400 }); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return Response.json({ error: "invalid rotation payload" }, { status: 400 });
    if (body.mode === 'ia-state') return handleIaOwnedState(this.ctx, body);
    if (["reserve", "commit", "release", "peek"].includes(body.mode)) {
      const run = () => this.reservation(body);
      return this.ctx.blockConcurrencyWhile ? this.ctx.blockConcurrencyWhile(run) : run();
    }
    const allowed = item => body.requirePlayable !== true || (!iaKnownVideoPolicyViolation(item, { channel: body.stationChannel })
      && iaReviewedFileAllowed(item, body.stationChannel)
      && (String(body.stationChannel) !== '80' || iaHuntingAllowed(item))
      && (String(body.stationChannel) !== '201' || iaCookingAllowed(item))
      && (String(body.stationChannel) !== '20' || iaCourtroomAllowed(item))
      && (String(body.stationChannel) !== '65' || iaSportingLifeAllowed(item)));
    const rawCandidates = cleanItems(body && body.items).filter(allowed);
    const recent = new Set((Array.isArray(body && body.recentIds) ? body.recentIds : [])
      .map((value) => String(value || "").trim().slice(0, 500))
      .filter(Boolean)
      .slice(-48));
    const current = await this.state(MAX_ITEMS, body.requirePlayable === true);
    // Standard IA clients report actual plays separately from the hot shelf.
    // Old state counted every prefetched tail as watched and reset a 65-item
    // catalog after only ~22 viewed programs. Never inherit that queued ledger
    // when an explicit played-only history is available. Source Suite and the
    // guarded reserve/commit protocol retain their existing ownership.
    const playedOnly = body.requirePlayable === true && body.playedOnly === true && Array.isArray(body.viewerRecentIds);
    const viewerIds = playedOnly ? body.viewerRecentIds.filter(id => typeof id === 'string' && !/[\r\n]/.test(id))
      .map(id => id.trim().slice(0, 500)).filter(Boolean).slice(-256) : current.seen;
    const sportsChannel = body.stationChannel, sportsEnabled = Sports.enabled(sportsChannel);
    const movieVersions = playedOnly && ['115', '117', '124', '125', '134'].includes(String(sportsChannel));
    const playedIdentity = item => {
      const record = typeof item === 'string' ? {identifier:item} : item;
      return (movieVersions ? archiveFilmKey(record) : '') || (['151', '205'].includes(String(sportsChannel)) ? archiveProgramIdentity(record, sportsChannel) : episodeKey(item, String(sportsChannel)));
    };
    const knownSportsItems = [...current.catalog, ...rawCandidates];
    const knownById = new Map(knownSportsItems.map(item => [itemId(item), item]));
    const historyIdentity = item => sportsEnabled && typeof item !== 'string' && Sports.describe(item,sportsChannel).eventId || (playedOnly ? playedIdentity(item) : itemId(item));
    const prior = new Set(viewerIds.map(id => knownById.has(id) ? historyIdentity(knownById.get(id)) : playedOnly ? playedIdentity(id) : id));
    if (sportsEnabled && playedOnly) for (const key of current.sportsSeen || []) prior.add(key);
    // Legacy playback reports may name the parent alias while this same row
    // now carries its actual file. Resolve only matching reported row IDs;
    // do not ban every unplayed sibling in that collection.
    if (playedOnly) for (const item of [...current.catalog, ...rawCandidates]) {
      if (prior.has(episodeKey(itemId(item)))) prior.add(episodeKey(item));
    }
    const catalogIdentities = new Set();
    const catalog = mergeCatalog(current.catalog.filter(allowed), rawCandidates, [...prior], MAX_ITEMS, body.requirePlayable === true, historyIdentity)
      .filter(item => {
        if (!playedOnly) return true;
        const key = playedIdentity(item);
        if (catalogIdentities.has(key)) return false;
        catalogIdentities.add(key); return true;
      });
    // Keep discovery records in the durable catalog, but never select them as
    // on-air media or mark them seen while their playback URL is unresolved.
    const eligible = body.requirePlayable === true
      ? catalog.filter(resolvedMedia)
      : catalog;
    const globallyFresh = recent.size ? eligible.filter((item) => !recent.has(itemId(item))) : eligible;
    const sessionFresh = globallyFresh.filter((item) => !prior.has(historyIdentity(item)));
    /* Prefer rows outside the cross-session freshness window, but fall back to
       any session-unseen row before resetting. The pool is the persisted union,
       not the latest upstream shelf, so changing relay pages cannot replay an
       item that this session has already consumed. */
    const alternateSessionFresh = eligible.filter((item) => !prior.has(historyIdentity(item)));
    const candidates = cleanItems([...sessionFresh, ...alternateSessionFresh]);
    let fresh = candidates;
    let cycleReset = false;
    if (!fresh.length && eligible.length) { fresh = eligible; cycleReset = true; }
    const limit = Math.max(1, Math.min(5, Number(body && body.count) || 3));
    /* When a catalog is genuinely exhausted, begin the new cycle at a shelf
       boundary. Advancing by one record here made the first post-exhaustion
       shelf overlap the tail of the previous cycle, even though repeats were
       correctly allowed at that point. Keep the normal cursor behavior for
       unseen material; only the reset path needs a full-shelf step. */
    const offset = cycleReset ? current.cursor * limit : current.cursor;
    const nonrecent = fresh.filter(item => !recent.has(itemId(item)));
    const recentOnly = fresh.filter(item => recent.has(itemId(item)));
    const ordered = rotate(nonrecent, offset).concat(rotate(recentOnly, offset));
    const stationChannel = String(sportsChannel);
    const stationVariety = ['126', '127', '130', '151', '153', '154', '211', '213', '220', '223', '243', '251'].includes(stationChannel);
    const balanceFamilies = body.requirePlayable === true && (stationVariety || Number(body.diversity?.maxPerFamily) > 0);
    const selected = sportsEnabled ? Sports.select(ordered, {channel:sportsChannel,count:limit,
      history:Sports.history(knownSportsItems,viewerIds),seenKeys:cycleReset?[]:[...prior]}) : balanceFamilies ? [] : ordered.slice(0, limit);
    if (balanceFamilies && !sportsEnabled) appendBalanced(selected, ordered, limit,
      stationVariety ? { ...body.diversity, maxPerFamily: 1 } : body.diversity, true,
      stationChannel === "115" ? monsterFilmFamily : stationVariety ? item => archiveFamilyId(item, stationChannel) : familyId);
    const selectedIds = selected.map(itemId).filter(Boolean);
    const selectionRepeatIds = cycleReset ? [] : selectedIds.filter((id) => prior.has(knownById.has(id) ? historyIdentity(knownById.get(id)) : playedOnly ? playedIdentity(id) : id));
    const seenAfterSelection = new Set(playedOnly ? [...prior] : cycleReset ? selectedIds : current.seen.concat(selectedIds));
    const seenInCatalogBeforeSelection = eligible.filter((item) => prior.has(historyIdentity(item))).length;
    const unseenAfterSelection = eligible.filter((item) => !seenAfterSelection.has(historyIdentity(item))).length;
    const seenInCatalog = eligible.length - unseenAfterSelection;
    const next = {
      version: 2,
      catalog,
      seen: (playedOnly ? viewerIds : cycleReset ? selectedIds : current.seen.concat(selectedIds)).slice(-MAX_SEEN),
      cursor: current.cursor + 1,
      ...(sportsEnabled ? {sportsSeen:(cycleReset ? [] : [...prior].filter(key => key.startsWith('sports:'))).slice(-MAX_SEEN)} : {}),
      updatedAt: Date.now(),
    };
    if (body.requirePlayable === true && (new TextEncoder().encode(JSON.stringify(next)).length >= 120_000
      || await this.ctx.storage.get('ia-rotation:index'))) {
      await this.ctx.storage.transaction(storage => writeIaChunkedState(storage, 'ia-rotation', next));
    } else await this.ctx.storage.put("rotation", next);
    return Response.json({
      items: selected,
      catalog,
      cursor: next.cursor,
      cycleReset,
      seen: next.seen.length,
      catalogSize: catalog.length,
      catalogAdded: Math.max(0, catalog.length - current.catalog.length),
      ...(body.requirePlayable === true ? { playableCatalogSize: eligible.length, pendingCatalogSize: catalog.length - eligible.length } : {}),
      unseen: unseenAfterSelection,
      exhaustion: {
        catalogSize: catalog.length,
        ...(body.requirePlayable === true ? { scope: 'resolved-session-window', playableCatalogSize: eligible.length, pendingCatalogSize: catalog.length - eligible.length } : {}),
        seenInCatalog,
        seenInCatalogBeforeSelection,
        unseenBeforeSelection: cycleReset ? 0 : fresh.length,
        unseenAfterSelection,
        catalogExhausted: cycleReset,
        cycleReset,
        repeatAllowed: cycleReset,
      },
      selectionRepeatIds,
    });
  }

  async reservation(body) {
    const current = await this.state(MAX_RESERVATION_ITEMS);
    const channel = String(body.rules?.channel || body.stationChannel || '');
    const classic = ['2', '10', '11', '12', '150'].includes(channel);
    const pilot = archiveIdentityPilot(channel, body.archiveProgramIdentity || body.rules?.archiveProgramIdentity);
    const movie = channel === '3' || archiveMovieChannel(channel);
    const copyAware = pilot || movie || ['17', '18', '19', '20', '22', '151', '205', '706', '929'].includes(channel);
    const prioritizeVariety = IA_MUSIC_BALANCE_CHANNELS.has(channel) || ['15', '17', '18', '19', '20', '22', '115', '126', '127', '130', '151', '153', '154', '211', '213', '220', '223', '243', '251'].includes(channel);
    const diversity = prioritizeVariety ? { ...body.diversity, maxPerFamily: 1 } : body.diversity;
    const families = new Map();
    const familyFor = channel === "115" ? monsterFilmFamily : copyAware || prioritizeVariety ? item => {
      const id = itemId(item);
      if (!families.has(id)) families.set(id,movie ? archiveFilmKey(item) || familyId(item) : archiveFamilyId(item,channel));
      return families.get(id);
    } : familyId;
    const incoming = cleanItems(body.items, MAX_RESERVATION_ITEMS);
    const identities = new Map();
    if (classic || copyAware) for (const item of [...current.catalog, ...incoming]) {
      const normalized = normalizeIaFileRecord(item);
      const key = movie ? archiveFilmKey(normalized) || normalized.logicalId : archiveProgramKey(normalized, channel);
      identities.set(itemId(item), key);
      identities.set(normalized.logicalId, key);
      if (normalized.fileName) identities.set(normalized.sourceIdentifier + '::' + normalized.fileName, key);
    }
    const keyFor = item => identities.get(typeof item === 'string' ? item : itemId(item)) || (pilot || channel === '205' ? archiveProgramIdentity(item,channel) : episodeKey(item, channel));
    const now = Date.now();
    // Older shelves used a bare Archive parent ID even after resolving a file.
    // Preserve that exact episode when later discovery upgrades it to parent::file.
    const anExactFile = item => {
      const record = normalizeIaFileRecord(item);
      return record.fileName ? record.sourceIdentifier + '::' + record.fileName : itemId(item);
    };
    const fileIds = rows => new Map([...current.catalog, ...rows].map(item => [itemId(item),anExactFile(item)]));
    let canonicalIds = copyAware ? fileIds(incoming) : null;
    const canonicalId = id => canonicalIds?.get(id) || id;
    const copyKey = item => {
      const raw = typeof item === 'string' ? item : itemId(item);
      return copyAware ? canonicalId(raw) : keyFor(canonicalId(raw));
    };
    const requestedDeferrals = body.rules?.warmDeferredIds || body.warmDeferredIds;
    const deferred = new Set((['2', '3', '10', '108', '234', '241', '251', '502'].includes(channel) || REVIEWED_BROADCAST_CHANNELS.has(channel)) && body.mode === 'reserve' && Array.isArray(requestedDeferrals)
      ? requestedDeferrals.slice(0,32).filter(id => typeof id === 'string' && id.length > 0 && id.length <= 500).map(copyKey)
      : []);
    const rejectionKey = copyAware ? copyKey : keyFor;
    const rejected = new Set((body.rejectedIds || []).map(rejectionKey));
    const qualified = item => !rejected.has(rejectionKey(item)) && (!body.rules || qualifyIaFileRecord(item, body.rules).accepted);
    const catalog = reservationCatalog(current.catalog.filter(qualified), incoming.filter(qualified), current.seen, keyFor, copyAware);
    if (!copyAware) canonicalIds = fileIds(catalog);
    const pending = body.rules?.pendingPlaybackIds;
    const pendingPrograms = new Set((['2', '3', '10', '234', '241', '251', '502'].includes(channel) || REVIEWED_BROADCAST_CHANNELS.has(channel)) && ['reserve', 'peek'].includes(body.mode) && Array.isArray(pending)
      ? pending.map(id => keyFor(canonicalId(id))) : []);
    const deferredForSelection = item => deferred.has(copyKey(item)) || pendingPrograms.has(keyFor(item));
    const byId = new Map(catalog.map(item => [itemId(item),item]));
    const seen = new Set(current.seen.map(canonicalId));
    const seenEpisodes = new Set((current.seenPrograms || []).concat([...seen].map(keyFor)));
    const sportsChannel = body.rules?.channel || body.stationChannel || current.sportsChannel, sportsEnabled = Sports.enabled(sportsChannel);
    const sportsById = new Map([...current.catalog,...catalog].flatMap(row => [[itemId(row),row],[canonicalId(itemId(row)),row]]));
    const sportsHistory = values => values.map(id => sportsById.get(id)).filter(Boolean);
    const sportsSeen = new Set(sportsEnabled ? (current.sportsSeen || []).concat(sportsHistory(current.seen).map(row => Sports.key(row,sportsChannel))) : []);
    const hasSeen = id => seenEpisodes.has(keyFor(canonicalId(id))) || sportsEnabled && sportsById.has(id) && sportsSeen.has(Sports.key(sportsById.get(id),sportsChannel));
    const cooldowns = Object.fromEntries(Object.entries(current.cooldowns || {}).filter(([, until]) => Number(until) > now).map(([id, until]) => [copyKey(id), until]));
    // An old pilot state can still contain one unexpired program cooldown.
    const available = copyAware
      ? item => !Object.hasOwn(cooldowns, copyKey(item)) && !Object.hasOwn(cooldowns, keyFor(item))
      : item => !cooldowns[keyFor(item)];
    const findCopy = copyAware
      ? id => byId.get(id) || catalog.find(item => copyKey(item) === copyKey(id))
      : id => catalog.find(item => keyFor(item) === keyFor(id));
    // Legacy recovery can show a healthy file while the reservation API is
    // unreachable. Keep that actual play out of the next shelf when other
    // programs are available. The server ledger remains authoritative.
    const viewerHistory = body.rules?.viewerRecentIds;
    const locallyPlayed = new Set(REVIEWED_BROADCAST_CHANNELS.has(channel) && Array.isArray(viewerHistory)
      ? viewerHistory.slice(-256).filter(id => typeof id === 'string' && id.length > 0 && id.length <= 500)
        .map(id => keyFor(canonicalId(id))) : []);
    const selectUnseen = locallyPlayed.size > 0 && catalog.some(item =>
      available(item) && !deferredForSelection(item) && !hasSeen(itemId(item)) &&
      keyFor(item) !== keyFor(canonicalId(current.playing)) && !locallyPlayed.has(keyFor(item)));
    const playedForSelection = item => hasSeen(itemId(item)) || (selectUnseen && locallyPlayed.has(keyFor(item)));
    const reservedRows = (current.reserved || []).map(findCopy).filter(item => {
      const id = itemId(item);
      return item && !deferredForSelection(item) && (copyAware ? available(item) : !cooldowns[keyFor(canonicalId(id))])
        && keyFor(canonicalId(id)) !== keyFor(canonicalId(current.playing)) && !playedForSelection(item);
    });
    let reserved = copyAware ? [...firstCopyPerProgram(reservedRows,keyFor).values()].map(itemId)
      : [...new Set(reservedRows.map(itemId))];
    const requestedId = String(body.id || "").trim().slice(0, 500);
    const id = itemId(findCopy(requestedId)) || requestedId;
    let committed = false;
    if (body.mode === "commit" || body.mode === "release") {
      // The bounded catalog can evict an already played episode while a large
      // collection is imported. Its terminal acknowledgement is still owned by
      // this session's durable seen ledger. Rejecting it poisons the client's
      // ordered outbox, so every later refill retries the same 400 forever.
      // This is acknowledgement only: it cannot admit or start unknown media.
      const terminal = body.mode === "commit" && (body.event === "completed" || body.event === "skipped");
      if (!id || !byId.has(id) && !(terminal && hasSeen(id))) {
        // A release of an absent file has nothing to cool down or remove.
        if (id && body.mode === "release" && body.event === "failed") return Response.json({ disposition: "obsolete" });
        return Response.json({ error: "unknown program identity" }, { status: 400 });
      }
      const previousSlot = reserved.indexOf(id);
      reserved = reserved.filter(value => value !== id);
      if (body.mode === "commit") {
        if (!classic || !terminal) {
          committed = !hasSeen(id);
          seen.add(canonicalId(id));
          if (sportsEnabled && sportsById.has(id)) sportsSeen.add(Sports.key(sportsById.get(id),sportsChannel));
          seenEpisodes.add(keyFor(canonicalId(id)));
        }
        if (!terminal) current.playing = id;
        else if (keyFor(canonicalId(current.playing)) === keyFor(canonicalId(id))) current.playing = "";
      } else {
        cooldowns[copyKey(id)] = now + 5 * 60_000;
        if (current.playing === id) current.playing = "";
        if (copyAware && previousSlot >= 0 && !hasSeen(id)) {
          const backup = catalog.find(item => keyFor(item) === keyFor(id) && available(item));
          if (backup) reserved.splice(previousSlot,0,itemId(backup));
        }
      }
    }
    const count = Math.max(1, Math.min(5, Number(body.count) || 3));
    const recent = new Set((Array.isArray(body.recentIds) ? body.recentIds : []).map(id => keyFor(canonicalId(id))));
    const playable = catalog.filter(item => keyFor(item) !== keyFor(canonicalId(current.playing)) && available(item) && !deferredForSelection(item));
    const preferred = new Map(reserved.map(id => [keyFor(id),id]));
    const eligible = copyAware ? [...firstCopyPerProgram(playable,keyFor,preferred).values()] : playable;
    let fresh = eligible.filter(item => !playedForSelection(item));
    /* Exact-episode freshness is necessary but not sufficient for television.
       A 500-item catalog can still feel repetitive when the next shelf chooses
       another Jack Benny episode while dozens of entirely unseen shows remain.
       Derive show history from committed items and exhaust unseen families
       before returning to a different episode of a recently played series.
       Reservations are deliberately excluded: preload alone is not a watch. */
    const catalogByEpisode = new Map(catalog.map(item => [keyFor(item), item]));
    const seenFamilies = new Set([...seen].map(id => catalogByEpisode.get(keyFor(id))).filter(Boolean).map(familyFor));
    const cycleReset = body.mode === "reserve" && !body.deferCycleReset && !deferred.size && !pendingPrograms.size && !fresh.length && eligible.length > 0;
    const cycleGeneration = (current.cycleGeneration || 0) + (cycleReset ? 1 : 0);
    if (cycleReset) { seen.clear(); seenEpisodes.clear(); sportsSeen.clear(); fresh = eligible; reserved = []; }
    const selected = reserved.map(id => byId.get(id)).filter(Boolean);
    const soulTrainSlow = channel === "927" && (item => anExactFile(item) === SOUL_TRAIN_LATE_START_FILE);
    let relaxed = false;
    if (body.mode === "reserve") {
      // Keep the slow transfer available near exhaustion, but do not let
      // an old reservation displace a full shelf of other unseen episodes.
      if (soulTrainSlow && selected.some(soulTrainSlow) && fresh.filter(item => !soulTrainSlow(item)).length >= count) {
        selected.splice(0, selected.length, ...selected.filter(item => !soulTrainSlow(item)));
      }
      if (prioritizeVariety && selected.length > 1) {
        const balanced = [];
        appendBalanced(balanced, selected, count, diversity, false, familyFor);
        selected.splice(0, selected.length, ...balanced);
      }
      const offset = current.cursor || Number(body.rotation) || (movie ? Number(body.openingSeed) || 0 : 0);
      const unseenFamilies = fresh.filter(item => !seenFamilies.has(familyFor(item)));
      const repeatFamilies = fresh.filter(item => seenFamilies.has(familyFor(item)));
      let pools = [
        unseenFamilies.filter(item => !recent.has(keyFor(item))),
        unseenFamilies.filter(item => recent.has(keyFor(item))),
        repeatFamilies.filter(item => !recent.has(keyFor(item))),
        repeatFamilies.filter(item => recent.has(keyFor(item))),
      ].map(pool => rotate(pool, offset));
      if (channel === '502' || soulTrainSlow) {
        const slow = soulTrainSlow || (item => VHS_LATE_START_FILES.has(anExactFile(item)));
        pools = pools.map(pool => pool.filter(item => !slow(item)))
          .concat(pools.map(pool => pool.filter(slow)));
      }
      if (classic || channel === '13' || channel === '22') {
        const lastDecade = new Map();
        [...seen].forEach((id, index) => {
          const item = catalogByEpisode.get(keyFor(id));
          const decade = item && classicDecade(item, channel);
          if (decade) lastDecade.set(decade, index);
        });
        const eraPriority = item => {
          const decade = classicDecade(item, channel);
          return decade ? lastDecade.get(decade) ?? -1 : seen.size + 1;
        };
        for (const pool of pools) pool.sort((a,b) => eraPriority(a) - eraPriority(b));
      }
      if (movie) {
        const movieHistory = [...seen].map(id => catalogByEpisode.get(keyFor(id))).filter(Boolean);
        pools = pools.map(pool => balanceArchiveMovieEras(pool, movieHistory));
      }
      if (!movie && !selected.length && !seen.size && Number.isSafeInteger(body.openingSeed) && body.openingSeed >= 0) {
        const families = new Map();
        for (const item of pools.find(pool => pool.length) || []) {
          const family = familyFor(item);
          if (!families.has(family)) families.set(family, item);
        }
        if (families.size) {
          const openers = [...families.values()];
          selected.push(openers[body.openingSeed % openers.length]);
        }
      }
      // Priority does not waive diversity. Try every eligible series before
      // filling duplicate-series slots from a genuinely constrained catalog.
      for (const pool of pools) {
        if (selected.length >= count) break;
        appendBalanced(selected, pool, count, diversity, false, familyFor);
      }
      if (selected.length < count) relaxed = appendBalanced(selected, pools.flat(), count, diversity, true, familyFor);
      if (sportsEnabled) selected.splice(0,selected.length,...Sports.select([...selected,...pools.flat()],{channel:sportsChannel,count,
        history:sportsHistory([...seen]),seenKeys:[...sportsSeen]}));
      reserved = selected.map(itemId);
    }
    const next = { version: 3, catalog, seen: [...seen].slice(-MAX_RESERVATION_ITEMS), reserved,
      ...(classic || copyAware || channel === '502' ? {seenPrograms:[...seenEpisodes].filter(key => /^(?:classic|archive|film):/.test(key)).slice(-MAX_SEEN)} : {}),
      cooldowns, ...(sportsEnabled ? {sportsChannel:String(sportsChannel),sportsSeen:[...sportsSeen].slice(-MAX_SEEN)} : {}), playing: current.playing || "", cursor: current.cursor + (committed ? 1 : 0), cycleGeneration, updatedAt: now };
    if (body.mode !== "peek") {
      const write = storage => writeIaChunkedState(storage, 'ia-reservation', next);
      await this.ctx.storage.transaction(write);
    }
    const programs = copyAware ? [...catalogByEpisode.values()] : catalog;
    const unseen = programs.filter(item => !hasSeen(itemId(item))).length;
    const priorDepth = copyAware ? firstCopyPerProgram(current.catalog,keyFor).size : current.catalog.length;
    return Response.json({ items: selected.slice(0, count), catalog, cursor: next.cursor, cycleReset, cycleGeneration,
      seen: seen.size, seenIds: next.seen, cooldownIds: Object.keys(cooldowns), reservationIds: reserved, reserved: reserved.length, playing: next.playing, catalogSize: programs.length,
      ...(copyAware ? { fileCatalogSize: catalog.length } : {}),
      catalogAdded: Math.max(0, programs.length - priorDepth), unseen,
      diversityRelaxed: relaxed, committed, selectionRepeatIds: [],
      exhaustion: { catalogSize: programs.length, seenInCatalog: programs.length - unseen,
        unseenBeforeSelection: fresh.length, unseenAfterSelection: unseen,
        catalogExhausted: cycleReset, cycleReset, repeatAllowed: cycleReset } });
  }
}

export { itemId, cleanItems, familyId, archiveFamilyId, IA_MUSIC_BALANCE_CHANNELS, mergeCatalog };
