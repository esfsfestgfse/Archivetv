
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');
const { CH } = require('../channel_registry.js');

const relay = {};
vm.createContext(relay);
vm.runInContext(readFileSync(require.resolve('../afterglow_ais_relay_worker.js'), 'utf8')
  .replace('export default', 'const worker =') + '\nglobalThis.qualityGate = iaStationQualityGate;', relay);

const schoolBroadcasts = [
  { title: 'High-School Football State Championship' },
  { title: 'District Final', fileName: '2021_HighSchool_Basketball_Full_Game.mp4' },
  { title: 'State Wrestling Finals', sourceIdentifier: 'nfhs_network_2024' },
  { title: 'Swimming Championships', subject: ['aquatics', 'high school sports'] },
  { title: 'Track and Field Finals', url: 'https://archive.org/download/Junior%20Varsity%20Track/001.mp4' },
  { title: 'Texas UIL 6A Basketball State Final' },
  { title: 'Florida FHSAA State Tennis Championships' },
  { title: 'CIF Southern Section Football Playoffs' },
  { title: 'Division 1 Baseball Championship', name: 'Secondary School Sports' },
  { title: 'High School Football Featuring Future NFL Stars' },
  { title: 'Lincoln HS vs Roosevelt HS' },
  { title: 'Oliver Ames vs. Taunton Varsity Womens Soccer' },
  { title: 'Boys District Basketball: Utica vs. Eisenhower' },
  { title: 'State Track Meet', sourceIdentifier: '1992StateTrackMeetLaidleyFieldCharlestonWestVirginia' }
];

test('every sports station rejects school contests in fresh and legacy admission', async () => {
  const { iaKnownVideoPolicyViolation, iaSchoolSportsProgram } = await import('../ia_file_contract.js');
  const sportsChannels = CH.filter(channel => channel.cat === 'SPORTS').map(channel => channel.num).concat(130,573);
  const browsers = ['desktop', 'mobile'].map(device => {
    const source = readFileSync('the_dial_' + device + '.html', 'utf8');
    const ctx = vm.createContext({ URL });
    vm.runInContext(source.slice(source.indexOf('function iaKnownVideoPolicyViolation('), source.indexOf('function iaProgramDenyTerms(')), ctx);
    return ctx;
  });
  for (const channel of sportsChannels) for (const item of schoolBroadcasts) {
    const check = item.fileName || item.sourceIdentifier || item.title;
    assert.equal(iaKnownVideoPolicyViolation(item, { channel }), true, 'API ' + channel + ' ' + check);
    assert.equal(relay.qualityGate(channel, item), false, 'relay ' + channel + ' ' + check);
    for (const ctx of browsers) assert.equal(ctx.iaKnownVideoPolicyViolation(item, { channel }), true, 'browser ' + channel + ' ' + check);
  }
  for (const title of ['Mossy Oak Turkey School', 'College Varsity Rowing Finals', 'Old-School NBA Basketball', 'JVA Open Adult Volleyball']) {
    assert.equal(iaSchoolSportsProgram({ title }), false, title);
  }
  assert.equal(iaSchoolSportsProgram({ title: 'NFL Films: 1985 Season', description: 'The quarterback played basketball in high school.' }), false);
  assert.equal(iaKnownVideoPolicyViolation({ title: 'High School Musical (2006)' }, { channel: 110 }), false);
});

test('school entries cannot return from a saved Source Suite or official racing catalog', async () => {
  const { catalogFallbackAllowed } = await import('../realsignal_api_v2_worker.js');
  const { nascarReplayAllowed } = await import('../nascar_catalog.js');
  const { NASCAR_VERIFIED_SEED } = await import('../nascar_verified_seed.js');
  assert.equal(catalogFallbackAllowed({ id: 'yt:school-game', title: 'High School Sports Documentary' }, { channel: 'sports-film-room', sourceCatalog: true }), false);
  assert.ok(nascarReplayAllowed(NASCAR_VERIFIED_SEED[0]));
  assert.equal(nascarReplayAllowed({ ...NASCAR_VERIFIED_SEED[0], title: 'High School at Daytona — Full Race Broadcast' }), false);
});

