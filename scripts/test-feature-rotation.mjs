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
  ['film-noir-desk', 75, 24], ['horror-house', 80, 30], ['ia-war-movies', 65, 25]
]) {
  const rows = reviewedWarFilms(profileKey) || featureEditions(profileKey);
  const key = item => profileKey === 'film-noir-desk' ? policy.noirFilmKey(item)
    : profileKey === 'horror-house' ? policy.sourceProgram(profileKey,item).sourceProgramKey
    : item.title.toLowerCase();
  test(profileKey + ' admits distinct, dated features on both dials', () => {
    const profile = sourceProfile({ profileKey });
    assert.ok(rows.length >= minimum);
    assert.ok(rows.filter(x => x.year >= 2000).length >= modern);
    assert.ok(rows.some(x => x.year >= 2020));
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

test('624 spreads modern decades through the rotation and keeps siblings from one Archive item distinct', async () => {
  const rows = reviewedWarFilms('ia-war-movies');
  const movies = rows.filter(row => row.year >= 2000);
  assert.ok(movies.length >= 25);
  assert.equal(new Set(rows.map(row => row.url)).size, rows.length);
  for (const row of rows) {
    assert.equal(row.provider, 'Internet Archive');
    assert.match(new URL(row.url).hostname, /(^|\.)archive\.org$/);
  }
  // Even if the input arrives grouped by decade, the viewer gets a mix.
  const sorted = rows.slice().sort((a,b) => a.year - b.year);
  const ordered = policy.balanceWarFilmEras(sorted);
  assert.equal(new Set(ordered).size, rows.length);
  assert.deepEqual(new Set(ordered.filter(x=>x.year>=2000).slice(0,3).map(x=>Math.floor(x.year/10))), new Set([200,201,202]));
  for (let i=0; i+10<=ordered.length; i+=10) {
    const recent = ordered.slice(i,i+10).filter(row=>row.year>=2000).length;
    assert.ok(recent>=3 && recent<=6, 'modern and classic features throughout, including at '+i);
  }
  const first = movies.find(row=>movies.some(other=>row!==other && row.sourceUrl===other.sourceUrl));
  assert.ok(first);
  const siblings = movies.filter(row=>row!==first && row.sourceUrl===first.sourceUrl);
  const response = await open('ia-war-movies',1,rows.filter(x=>!siblings.includes(x)).map(x=>x.id));
  assert.equal(response.unseenCatalogItems,siblings.length);
  assert.ok(response.items.every(row=>siblings.some(x=>x.id===row.id && x.url===row.url)));
  assert.equal(qualifySourceItem(sourceProfile({profileKey:'ia-war-movies'}),{...first,url:siblings[0].url}),null);
});

test('624 can retry a measured direct route only at its own IA file', () => {
  const rows = reviewedWarFilms('ia-war-movies');
  const targets = rows.filter(row => row.id.startsWith('ia-war:film-') && !row.url.startsWith('https://archive.org/'));
  assert.ok(targets.length > 0);
  for (const film of targets) {
    const backup = policy.archiveWarMirror(film);
    assert.equal(backup.preferPrimary,true);
    const path = new URL(film.url).pathname.replace(/^\/\d+\/items\//, '');
    const prefix = film.sourceUrl === 'https://archive.org/details/AlansCC1'
      ? 'https://ia800106.us.archive.org/21/items/' : 'https://archive.org/download/';
    assert.equal(backup.url, prefix + path);
    assert.equal(backup.identifier, decodeURIComponent(path).replace('/', '::'));
    assert.equal(policy.archiveWarMirror({...film,sourceUrl:'https://archive.org/details/wrong'}),null);
    assert.equal(policy.archiveWarMirror({...film,url:film.url.replace('.us.archive.org/','.example.com/')}),null);
    assert.equal(policy.archiveWarMirror({...film,url:backup.url}),null);
  }
});

test('624 starts from an Archive media host with recovery for the very same file', () => {
  for (const film of reviewedWarFilms('ia-war-movies')) {
    const primary = new URL(film.url);
    assert.match(primary.hostname,/^(?:ia|dn)\d+\.us\.archive\.org$/, film.title);
    const backup = policy.archiveWarMirror(film);
    assert.ok(backup, film.title);
    const path = url => decodeURIComponent(new URL(url).pathname.replace(/^\/(?:download|\d+\/items)\//, ''));
    assert.equal(path(backup.url), path(film.url), film.title);
    assert.notEqual(new URL(backup.url).hostname, primary.hostname);
    assert.equal(backup.identifier, path(film.url).replace('/', '::'));
    assert.equal(policy.archiveWarMirror({...film, provider:'YouTube'}), null);
  }
});
