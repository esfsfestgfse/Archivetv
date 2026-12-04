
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
  ['106', '12th Silk Road International Film Festival China Open Feed 1080i', '12th-silk-road-international-film-festival-china-open-feed-2025-09-26'],
  ['112', 'A Colombian Requiem 2', '02-eng-requiem-feb-17'],
  ['112', '12 Angry Men (1957)', '12-angry-men_202605'],
  ['114', '1995 NCCMAA Show in Its Entirety', '1995-nccmaa-show-in-its-entirety-copy-2'],
  ['115', 'Ultraman: Operation Ultra No. 1', 'ultraman1'],
  ['115', 'Ultra Q — Goro and Goroh', 'UQ2BN'],
  ['115', 'Gammera The Invincible — 4K Restoration Reconstruction', '1966-gammera-the-invincible-4-k-sdr-reconstruction'],
  ['117', '2016 Golden Film Award GFA Winners Long Version', '2016GoldenFilmAwardGFAWinnersLongVersion'],
  ['119', 'The Discarnates', 'the-discarnates-1988_202409'],
  ['119', 'Rubbers Lover (1996)', 'rubbers-lover-1996'],
  ['119', 'Samurai X', 'samurai-x_202607'],
  ['120', 'Markus Lanz', 'DW_20200904_173000_Markus_Lanz'],
  ['120', 'Dateline', 'MSNOW_20261102_060000_Dateline'],
  ['120', 'The Late Show With Stephen Colbert', 'KPIX_20200129_073500_The_Late_Show_With_Stephen_Colbert'],
  ['122', 'The Saturday Night Showdown', 'GBN_20240525_190000_The_Saturday_Night_Showdown'],
  ['122', 'Wait in the Wings: Every Musical This Year, But I’m Drunk & Didn’t See Any', 'every-musical-this-year-but-im-drunk-didnt-see-any'],
  ['122', 'Red Dwarf — US Pilot', 'RedDwarfUSPilot1992'],
  ['122', 'Marblehead Manor — Full Dress', 'marblehead-manor-full-dress-episode-7'],
  ['122', 'Mr Bean · Unseen Bean', 'mr-bean-unseen-bean-1995']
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
    ['107','The Four Horsemen of the Apocalypse (1921)'], ['109','Flash Gordon — Chapter 11'], ['121','BBC Television News — Full Programme'], ['122','Red Dwarf — Series Pilot']]){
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



test('the same film in different Archive cuts cannot occupy two slots', async () => {
  const { archiveFilmKey } = await import('../ia_movie_programs.js');
  const { SessionRotation } = await import('../realsignal_api_rotation.js');
  const { rotationContext } = require('./ia-storage-test-helper.js');
  const row=(identifier,title)=>({identifier,title,year:1990,media:{type:'video',url:'https://archive.org/download/'+identifier+'/feature.mp4',runtime:5500,width:640,height:480}});
  for(const [channel,a,b] of [
    ['115',row('thereturnofgodzilla1984','The Return of Godzilla (1984)'),row('godzilla-1984-americanized-version','Godzilla 1985')],
    ['117',row('Delbanco_D_1990','Delbanco'),row('Delbanco_D1990_155minextversion','Delbanco — Extended Edition')]
  ]){
    assert.ok(archiveFilmKey(a));
    assert.equal(archiveFilmKey(a),archiveFilmKey(b));
    const rotation=new SessionRotation(rotationContext(),{});
    async function select(recent=[]){
      const response=await rotation.fetch(new Request('https://rotation.internal/select',{method:'POST',
        body:JSON.stringify({stationChannel:channel,requirePlayable:true,playedOnly:true,viewerRecentIds:recent,count:3,
          items:[a,b,row('different','An Unseen Feature (1963)')]})}));
      assert.equal(response.status,200);
      return (await response.json()).items;
    }
    assert.equal((await select()).length,2);
    assert.deepEqual((await select([a.identifier])).map(x=>x.identifier),['different']);
  }
});

test('new monster and samurai films and original British sitcom episodes survive cold recovery', () => {
  const relay=vm.createContext({URL});
  vm.runInContext(readFileSync('afterglow_ais_relay_worker.js','utf8').replace('export default','const worker=')+
    '\nglobalThis.policy={orderedIaEmergencySeeds,iaStationQualityGate};',relay);
  const seeds=lane=>relay.policy.orderedIaEmergencySeeds(lane,0)
    .filter(item=>relay.policy.iaStationQualityGate(lane,item));
  const monster=seeds('115'),samurai=seeds('119'),britcom=seeds('122');
  assert.ok(monster.some(x=>x.title==='Gamera: Guardian of the Universe (1995)'&&x.media.runtime>3600));
  assert.ok(monster.some(x=>x.title==='Shin Godzilla (2016)'&&x.media.runtime>3600));
  assert.ok(samurai.some(x=>x.title==='Love and Honor (2006)'&&x.media.runtime>3600));
  assert.ok(samurai.some(x=>x.title==='The Sword of Doom (1966)'&&x.media.runtime>3600));
  assert.ok(new Set(britcom.filter(x=>Number(x.media?.runtime)>=900).map(x=>x.seriesTitle).filter(Boolean)).size>=7);
  assert.ok(britcom.some(x=>x.sourceIdentifier==='unseen-bean-1995-uk-vhs'));
  assert.ok(britcom.every(x=>!/\bUS Pilot\b/.test(x.title)&&x.sourceIdentifier!=='mr-bean-unseen-bean-1995'));
});


test('Monster Island uses different creature franchises when it has ready films from several', async () => {
  const { SessionRotation } = await import('../realsignal_api_rotation.js');
  const { rotationContext } = require('./ia-storage-test-helper.js');
  const titles=['Gamera vs. Barugon','Gamera vs. Viras','Gamera: Guardian of the Universe','King Kong Escapes','Rodan'];
  const items=titles.map((title,i)=>({
    identifier:'kaiju-'+i+'::feature.mp4',title,year:1966+i,
    media:{type:'video',url:'https://archive.org/download/kaiju-'+i+'/feature.mp4',runtime:4800,width:640,height:480}
  }));
  for(const params of [
    {stationChannel:'115',requirePlayable:true,playedOnly:true,diversity:{maxPerFamily:1}},
    {mode:'reserve',rules:{channel:'115',requireTransport:false},diversity:{maxPerFamily:1}}
  ]){
    const rotation=new SessionRotation(rotationContext(),{});
    const outcome=await rotation.fetch(new Request('https://rotation.internal/select',{method:'POST',
      body:JSON.stringify({...params,items,count:3})}));
    const result=await outcome.json();
    assert.equal(result.items.filter(x=>x.title.startsWith('Gamera')).length,1);
    assert.equal(result.items.length,3);
  }
});
