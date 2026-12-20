import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { featureEditions } from '../source_feature_catalog.js';
import { reviewedWarFilms } from '../war_film_catalog.js';
import worker from '../realsignal_api_v2_worker.js';
import { sourceProfile, qualifySourceItem } from '../realsignal_source_catalog.js';

const policy = createRequire(import.meta.url)('../assets/source-program-policy.js');
const db = { prepare() { return { bind() { return {
  async all() { return { results: [] }; }, async first() { return null; }
}; } }; } };

async function open(profileKey, rotation, recentIds) {
  const response = await worker.fetch(new Request('https://local.test/api/v3/source/catalog', {
    method: 'POST', headers: {'content-type':'application/json'},
    body: JSON.stringify({ profileKey, count: 5, rotation, recentIds, minimumReady: 12 })
  }), { realsignal_catalog: db }, { waitUntil() {} });
  assert.equal(response.status, 200);
  return response.json();
}

for (const [profileKey, minimum, modern] of [
  ['film-noir-desk', 75, 24], ['horror-house', 80, 30], ['ia-war-movies', 35, 4]
]) {
  const rows = reviewedWarFilms(profileKey) || featureEditions(profileKey);
  const key = item => profileKey === 'film-noir-desk' ? policy.noirFilmKey(item)
    : profileKey === 'horror-house' ? policy.sourceProgram(profileKey,item).sourceProgramKey
    : item.title.toLowerCase();
  test(profileKey + ' admits distinct, dated features on both dials', () => {
    const profile = sourceProfile({ profileKey });
    assert.ok(rows.length >= minimum);
    assert.ok(rows.filter(x => x.year >= 2000).length >= modern);
    assert.ok(rows.some(x => x.year >= 2020 || profileKey === 'ia-war-movies' && x.year >= 2010));
    assert.ok(rows.some(x => x.year < 1970));
    assert.ok(rows.some(x => x.year >= 1980 && x.year < 2000));
    assert.equal(new Set(rows.map(key)).size, rows.length);
    assert.equal(new Set(rows.map(x => x.id)).size, rows.length);
    for (const row of rows) {
      assert.ok(row.duration >= 3600 && row.aspectRatio > 1 && key(row), row.title);
      assert.ok(qualifySourceItem(profile, row), row.title);
    }
    for (const surface of ['desktop','mobile']) {
      const html = readFileSync(new URL('../the_dial_' + surface + '.html',import.meta.url),'utf8');
      const context = vm.createContext({ v2Text: x => String(x || '') });
      vm.runInContext(html.match(/^function v2RightsOkay\(.*$/m)[0], context);
      for (const row of rows) assert.ok(context.v2RightsOkay(row.rights, row.provider, row), row.title);
    }
  });
  test(profileKey + ' rotates every distinct film before replay, including a partial last shelf', async () => {
    const ids = [], seen = new Set();
    for (let turn = 0; ids.length < rows.length; turn++) {
      const result = await open(profileKey,turn,ids);
      assert.equal(result.playableCatalogDepth,rows.length);
      assert.equal(result.unseenCatalogItems,rows.length-ids.length);
      assert.equal(result.items.length,Math.min(5,rows.length-ids.length));
      assert.equal(result.repeatAllowed,false);
      if (turn < 2) {
        assert.ok(result.items.some(x => x.year < 1980));
        assert.ok(result.items.some(x => x.year >= 2000));
      }
      for (const item of result.items) {
        assert.ok(!seen.has(key(item)),item.title);
        seen.add(key(item));
        ids.unshift(item.id);
      }
    }
    const exhausted = await open(profileKey,100,ids);
    assert.equal(exhausted.repeatAllowed,true);
    assert.equal(exhausted.items.length,5);
  });
}

test('era balancing never promotes a watched film or mistakes an upload year for a release', () => {
  const older={releaseYear:1952}, newer={releaseYear:2018}, middle={releaseYear:1990};
  const upload={year:2025}, played={releaseYear:2023};
  assert.deepEqual(policy.balanceFilmEras([older,upload,middle,newer,played],
    row => row===played ? 0 : Number.MAX_SAFE_INTEGER), [older,newer,middle,upload,played]);
});

test('alternate Horror House headlines share one release and watch record', () => {
  const rows = ['yt:_B4mPKYppfM','yt:y-MB5a9F6PA'].map(id =>
    policy.sourceProgram('horror-house', {id,title:'Boris Karloff | Full Movie',year:2026}));
  assert.equal(rows[0].releaseYear,1963);
  assert.equal(policy.sourceProgramSeats(rows).length,1);
  assert.equal(policy.sourceProgramNext(rows,rows[0].id,[rows[0].id],[],1,false),-1);
});

test('a live undated upload does not reopen The Blue Gardenia', () => {
  const upload = {id:'yt:-MQO_SWiJ0k',title:'The Blue Gardenia | Classic Film Noir | Full Movie HD'};
  const film = featureEditions('film-noir-desk').find(item=>item.id==='yt:-CK1T_EV4fw');
  assert.equal(policy.noirFilmKey(upload),'noir:1953:bluegardenia');
  assert.equal(policy.noirFilmSeats([film,upload]).length,1);
  assert.ok(policy.noirFilmRecent([film,upload],[upload.id]).has(policy.noirFilmKey(film)));
});

test('the measured 624 route and the saved download only recover the same file', () => {
  const film = reviewedWarFilms('ia-war-movies').find(row=>row.title==='Hacksaw Ridge (2016)');
  const other = reviewedWarFilms('ia-war-movies').find(row=>row.year===1943);
  assert.deepEqual(policy.balanceWarFilmEras([film,other]),[other,film]);
  assert.deepEqual(policy.balanceWarFilmEras([film]),[film]);
  const backup = policy.archiveWarMirror(film);
  assert.equal(backup.url,'https://archive.org/download/'+backup.identifier.replace('::','/'));
  assert.equal(policy.archiveWarMirror({...film,url:backup.url}).url,film.url);
  assert.equal(policy.archiveWarMirror({...film,url:film.url+'.other'}),null);
  assert.equal(policy.archiveWarMirror({...film,provider:'YouTube'}),null);
  assert.equal(policy.archiveWarMirror({...film,type:'audio'}),null);
});
