
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');

const cases = [
  ['100', 'Epicuros - Alien Landscapes (Ambient, PsyChill, Chillout)', '004.-epicuros-alien-landscapes-video'],
  ['100', "01 Let's Read Platformdecay Murderbot 13 8 By Martha Wells May 2026", '01-lets-read-platformdecay-murderbot-13-8'],
  ['102', 'Malizia. SP', 'Malizia.SP'],
  ['104', 'Ferndale High Marching Band — Holiday Parade', 'wrokmi-Ferndale_HS_Marching_Band_at_the_2012_Holiday_Magic_Parade.'],
  ['105', 'Final Girl Friday: The Horror Filmography of Director Jordan Peele!', '16-final-girl-friday-the-horror-filmography-of-director-jordan-peele-special-gue'],
  ['105', 'A BUCKET OF BLOOD (1959) FULL MOVIE 4k | Roger Corman’s Classic Black Comedy Horror', 'a-bucket-of-blood_202607'],
  ['105', '3000 Miles to Graceland', '3000-miles-to-graceland'],
  ['105', 'Andy Warhol’s Bad (1977)', 'andy-warhols-bad-1977-from-laserdisc-1'],
  ['105', 'A New Leaf (1971)', 'a-new-leaf-1971-br_202402'],
  ['105', "A Grunt's Life (2019)", 'a_grunts_life'],
  ['105', 'Black Panther Discussion', 'Blackpantherforthefinalgoddamntimesohelpmegodalsoconnoriswrong'],
  ['107', 'The Four Horsemen of the Apocalypse (1921) · Reel 1', 'The_Four_Horsemen_of_the_Apocalypse', 'fh1_512kb.mp4'],
  ['109', 'JUNGLE QUEEN (1945) Part 3 with commentary', '011-jungle-queen-pt-3', '011 Jungle Queen Pt 3.ia.mp4'],
  ['111', 'Murder a la Mod (1968)', 'murder-_a_la_mod_1968', 'videoplayback (12).mp4'],
  ['101', 'Down with the Sickness: A Psychological Horror Excursion', 'twitch-vod-v2910735426'],
  ['105', 'American Beauty (1999) eng dub + esp sub', 'american-beauty.mp-4'],
  ['105', 'Boogiie Byrd Spike Lee Official Hip Hop Music Video', 'BoogiieByrdSpikeLeeOfficialHipHopMusicVideo'],
  ['105', 'CNN Tonight', 'CNNW_20150605_020000_CNN_Tonight'],
  ['105', 'Squawk on the Street', 'CNBC_20130813_130000_Squawk_on_the_Street'],
  ['106', '12th Silk Road International Film Festival China Open Feed 1080i', '12th-silk-road-international-film-festival-china-open-feed-2025-09-26']
];

test('the reproduced film contaminants stay out of browser, relay, and persisted API shelves', async () => {
  const { iaKnownVideoPolicyViolation, qualifyIaFileRecord } = await import('../ia_file_contract.js');
  const { catalogFallbackAllowed } = await import('../realsignal_api_v2_worker.js');
  const relay = vm.createContext({ URL });
  vm.runInContext(readFileSync('afterglow_ais_relay_worker.js', 'utf8').replace('export default', 'const worker=') +
    '\nglobalThis.gate = iaStationQualityGate;', relay);
  const clients = ['desktop', 'mobile'].map(surface => {
    const text = readFileSync('the_dial_' + surface + '.html', 'utf8');
    const state = vm.createContext({ URL });
    vm.runInContext(text.slice(text.indexOf('function iaKnownVideoPolicyViolation('), text.indexOf('function iaProgramDenyTerms(')), state);
    return state;
  });
  for (const [channel, title, sourceIdentifier, fileName = 'video.mp4'] of cases) {
    const row = { title, sourceIdentifier, fileName, identifier: sourceIdentifier + '::' + fileName,
      genreVerified: true, recoveryVerified: true, media: {type:'video',runtime:3600,width:640,height:480,
        url:'https://archive.org/download/'+encodeURIComponent(sourceIdentifier)+'/'+encodeURIComponent(fileName)} };
    assert.equal(iaKnownVideoPolicyViolation(row, { channel }), true, 'file policy: ' + title);
    assert.equal(qualifyIaFileRecord(row,{channel,mediaTypes:['movies']}).accepted,false,'persisted session file: '+title);
    assert.equal(catalogFallbackAllowed(row, { channel, mediaTypes:['movies'] }), false, 'saved catalog: ' + title);
    assert.equal(relay.gate(channel, row), false, 'relay: ' + title);
    for (const client of clients) assert.equal(client.iaKnownVideoPolicyViolation(row, { channel }), true, 'browser: ' + title);
  }
  assert.equal(iaKnownVideoPolicyViolation({title:'Murder à la Mod',sourceIdentifier:'murder-a-la-mod-brian-de-palma-1968'},{channel:111}),false);
  for(const [channel,title] of [['100','Decay (2012)'], ['104','Sita Sings the Blues (2008)'],
    ['107','The Four Horsemen of the Apocalypse (1921)'], ['109','Flash Gordon — Chapter 11']]){
    assert.equal(iaKnownVideoPolicyViolation({ title }, {channel}),false,title);
  }
});

test('the same Batman chapter across different uploads has one rotation identity', async () => {
  const { archiveFilmKey } = await import('../ia_movie_programs.js');
  const original = {title:'Batman (1943)', sourceIdentifier:'batman-1943-01.-the-electrical-brain',fileName:'BATMAN (1943) 01. The Electrical Brain.mp4'};
  const colorized = {title:'Batman 1943 Colorized',sourceIdentifier:'batman-1943-colorized',fileName:'01 The Electrical Brain.mp4'};
  assert.ok(archiveFilmKey(original));
  assert.equal(archiveFilmKey(original),archiveFilmKey(colorized));
  assert.notEqual(archiveFilmKey(original),archiveFilmKey({...colorized,fileName:'02 The Bat’s Cave.mp4'}));
});

