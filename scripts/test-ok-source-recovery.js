/* Regression tests for the two reported OK.ru failures; no network or secrets. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');

(async () => {
  const source = await import(pathToFileURL(path.join(root, 'realsignal_source_catalog.js')));
  const helpers = await import(pathToFileURL(path.join(root, 'ok_public_search.js')));
  const movie = source.sourceProfile({ profileKey: 'ok-movie-channel' });
  const tv = source.sourceProfile({ profileKey: 'ok-tv-channel' });
  const item = { id: 'ok:123', provider: 'OK.ru', title: 'Tombstone.1993.1080p.BluRay', duration: 7777, aspectRatio: 2.4, type: 'video', url: 'https://ok.ru/videoembed/123', embedAllowed: true, language: 'en', identityProvider: 'Wikidata', identityReference: 'https://www.wikidata.org/wiki/Q1420651' };
  assert.equal(source.qualifySourceItem(movie, item).type, 'embed', 'old HTML-as-video rows must be repaired');
  assert.equal(source.qualifySourceItem(movie, { ...item, duration: 3599 }), null);
  assert.equal(source.qualifySourceItem(movie, { ...item, aspectRatio: .6 }), null);
  assert.equal(source.qualifySourceItem(movie, { ...item, title: 'Mandala Full Set Movie 4K' }), null);
  assert.equal(source.qualifySourceItem(movie, { ...item, title: 'Tombstone.1993.1080p.TRUEFRENCH' }), null);
  assert.equal(source.qualifySourceItem(movie, { ...item, title: 'Rambo.III.1988.BDRip.1080p.UKR.DVO' }), null);
  assert.equal(source.qualifySourceItem(movie, { ...item, title: 'Terminator.1984.1080p.AUDIO COMMENTARY ONLY' }), null);
  assert.equal(source.qualifySourceItem(tv, { ...item, title: 'BTTH S01E01 1080p', duration: 1600 }), null);
  const wrongEditions = [
    { ...item, title: 'The.Astronaut.2025.DUB.BDRip.x264.seleZen' },
    { ...item, title: 'Sew.Torn.2024.DUB.BDRip.720p.x264.seleZen' },
    { ...item, title: 'Tombstone.1993.1080p.BluRay.ENG.ARSubs' },
    { ...item, title: 'Tombstone 1080p [AR SUB]' },
    { ...item, title: 'Tombstone 1080p [Arabic Subtitles]' },
    { ...item, title: 'Tombstone.1993.1080p.BluRay', okReleaseTitle: 'Tombstone.1993.1080p.BluRay.Hardsubbed' },
    { ...item, defaultAudioLanguage: 'ru' },
    { ...item, title: 'Devotion 2022 TRDUB 1080p' },
    { ...item, title: 'Tombstone 1080p [AR]' },
    { ...item, okForeignSubtitles: true },
    { ...item, title: 'Tombstone.1993.1080p.BluRay.MyCima.TO' },
    { ...item, title: 'Tombstone 1993 1080p', description: 'This upload has hardcoded Arabic subtitles.' }
  ];
  for (const edition of wrongEditions) assert.equal(source.qualifySourceItem(movie, edition), null, edition.okReleaseTitle || edition.title);
  const episode = { ...item, title: 'Taxi.S01E01.DVDRip.x264', duration: 1481, language: 'en', seriesTitle: 'Taxi', seriesId: 'tvmaze:2627', identityProvider: 'TVmaze', identityReference: 'https://www.tvmaze.com/shows/2627/taxi' };
  assert.ok(source.qualifySourceItem(tv, episode), 'episode filenames must be admitted without literal full-episode wording');
  const legacyAnimation = { ...episode, title: 'Perfect World Episode 176 #1080p', language: '', identityProvider: '', identityReference: '', seriesId: '' };
  assert.equal(source.qualifySourceItem(tv, legacyAnimation), null, 'legacy foreign animation must not be resurrected from D1');
  assert.equal(source.qualifySourceItem(movie, { ...item, identityReference: '' }), null, 'release words alone do not verify a film identity');
  assert.equal(source.qualifySourceItem(tv, { ...episode, duration: 899 }), null);
  assert.ok(tv.deny.includes('donghua'), 'the full deny list must survive profile normalization');
  const attr = value => JSON.stringify(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const rows = helpers.okSearchRows(`<div data-props="${attr({ searchQuery: '1080p', videos: { list: [{ movie: { id: '123', title: episode.title, duration: 1481000, width: 640, height: 480 } }] } })}"></div>`);
  assert.equal(rows[0].duration_seconds, 1481);
  const meta = helpers.okEmbedMetadata(`<div data-options="${attr({ isIframePlayer: false, flashvars: { metadata: JSON.stringify({ movie: { id: '123', status: 'OK', title: item.title, duration: 7777, width: 1920, height: 800 }, videos: [{ url: 'signed-private-link' }] }) } })}"></div>`, '123');
  assert.equal(meta.duration, 7777);
  assert.equal(meta.url, item.url);
  const captioned = track => helpers.okEmbedMetadata(`<div data-options="${attr({ flashvars: { metadata: { movie: { id: "123", status: "OK", title: item.title, duration: 7777, width: 1920, height: 800, subtitleTracks: [track] } } } })}"></div>`, '123');
  assert.equal(captioned({ language: 'ar', isDefault: true }).okForeignSubtitles, true);
  assert.equal(captioned({ language: 'es', isForced: true }).okForeignSubtitles, true);
  assert.equal(captioned({ language: 'en', isDefault: true }).okForeignSubtitles, undefined);
  assert.equal(captioned({ language: 'ar', isDefault: false }).okForeignSubtitles, undefined);
  assert.ok(!JSON.stringify(meta).includes('signed-private-link'));
  assert.equal(helpers.okEmbedMetadata(`<div data-options="${attr({ flashvars: { metadata: { movie: { id: '123', status: 'BLOCKED', width: 1920, height: 800 } } } })}"></div>`, '123'), null);
  const balanced = helpers.okBalancedCandidates([[...Array(8)].map((_, i) => ({ id: `a${i}`, title: `Taxi S01E0${i} DVDRip` })), [{ id: 'b1', title: 'Friends S01E01 1080p' }]], 'tv', 3);
  assert.equal(balanced[1].id, 'b1', 'one page/series cannot consume the hydration budget');
  let identityCalls = 0;
  const identities = await helpers.okMovieIdentities([item], async url => {
    identityCalls++;
    return url.includes('en.wikipedia') ? { query: { pages: { 1: { title: 'Tombstone (film)', pageprops: { wikibase_item: 'Q1420651', 'wikibase-shortdesc': '1993 film' } } } } }
      : { entities: { Q1420651: { claims: { P364: [{ mainsnak: { datavalue: { value: { id: 'Q1860' } } } }] } } } };
  });
  assert.equal(identityCalls, 2, 'film identities must be batched');
  assert.equal(identities.get(item.id).language, 'en');

  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response('provider temporarily unavailable', { status: 429 });
    const { default: worker } = await import(pathToFileURL(path.join(root, 'realsignal_api_v2_worker.js')));
    for (const profile of [movie, tv]) {
      const plan = source.sourceCatalogTasks({ profileKey: profile.profileKey }, {}, 0, { firstLane: true });
      const lanes = await Promise.all(plan.tasks);
      const shelf = lanes.flatMap(lane => lane.items);
      assert.ok(shelf.length >= 5, `${profile.profileKey}: provider outage must not empty the verified shelf`);
      assert.ok(shelf.every(row => row.type === 'embed' && row.duration >= profile.minRuntimeSeconds));
      assert.ok(shelf.every(row => source.qualifySourceItem(profile, row)));
      const inserted = [];
      const db = {
        prepare(sql) { return { bind(...values) { return { sql, values, async all() { return { results: [] }; } }; } }; },
        async batch(statements) { inserted.push(...statements.filter(s => s.sql.startsWith('INSERT INTO programs'))); return []; }
      };
      const response = await worker.fetch(new Request('https://api.example/api/v3/source/catalog', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ profileKey: profile.profileKey, maintenance: true }) }), { realsignal_catalog: db }, { waitUntil() {} });
      const result = await response.json();
      assert.equal(response.status, 200);
      assert.equal(inserted.length, result.items.length, 'every admitted program must survive the database write gate');
      assert.ok(inserted.length >= 20, 'release filenames must not collapse a deep catalog to five rows');
      assert.ok(inserted.every(row => row.values[7] === 'embed'));
    }
  } finally { globalThis.fetch = originalFetch; }

  const listeners = new Set(), timers = new Map(); let seq = 0;
  const window = { addEventListener: (_, fn) => listeners.add(fn), removeEventListener: (_, fn) => listeners.delete(fn) };
  const frames = [], deadlines = new Map();
  let now = 0;
  const context = {
    window, URL, Date: { now: () => now },
    document: { createElement: () => ({ dataset: {}, style: {}, contentWindow: {}, remove() { this.removed = true; } }) },
    setTimeout(fn, delay) { timers.set(++seq, fn); deadlines.set(seq, now + delay); return seq; },
    clearTimeout(id) { timers.delete(id); deadlines.delete(id); }
  };
  function advance(ms) {
    now += ms;
    for (const [id, deadline] of deadlines) {
      if (deadline > now) continue;
      const callback = timers.get(id);
      context.clearTimeout(id);
      callback();
    }
  }
  vm.runInNewContext(fs.readFileSync(path.join(root, 'assets/ok-embed-runtime.js'), 'utf8'), context);
  assert.equal(window.RealSignalOKEmbed.qualify(movie, item), true);
  window.RealSignalSourcePrograms = require('../assets/source-program-policy.js');
  for (const edition of wrongEditions) assert.equal(window.RealSignalOKEmbed.qualify(movie, edition), false, 'saved OK editions are rechecked in the browser');

  assert.equal(window.RealSignalOKEmbed.qualify(tv, legacyAnimation), false, 'the browser must reject contaminated legacy caches too');
  assert.equal(window.RealSignalOKEmbed.qualify(tv, episode), true);
  assert.equal(window.RealSignalOKEmbed.normalize(item).type, 'embed');
  const ordered = window.RealSignalOKEmbed.order(tv, [{ ...episode, id: '1', seriesId: 'taxi' }, { ...episode, id: '2', title: 'Taxi S01E02 DVDRip', seriesId: 'taxi' }, { ...episode, id: '3', title: 'Friends S01E01 1080p', seriesId: 'friends' }]);
  assert.equal(ordered[1].id, '3');
  let started = 0, ended = 0, failed = 0;
  const options = { item, container: { appendChild: frame => frames.push(frame) }, isCurrent: () => true, onReady() {}, onStarted: () => started++, onEnded: () => ended++, onError: () => failed++ };
  const ready = window.RealSignalOKEmbed.play(options);
  const frame = frames[0]; frame.onload(); assert.equal(await ready, true);
  const send = (event, origin = 'https://ok.ru', owner = frame.contentWindow) => { for (const fn of [...listeners]) fn({ origin, source: owner, data: { event } }); };
  send('started', 'https://wrong.example'); assert.equal(started, 0);
  send('started'); assert.equal(started, 1);
  send('paused'); for (const fn of [...timers.values()]) fn(); assert.equal(ended, 0); assert.equal(failed, 0);
  send('ended'); send('ended'); assert.equal(ended, 1, 'real EOF advances exactly once');
  window.RealSignalOKEmbed.stop(); assert.equal(listeners.size, 0); assert.equal(timers.size, 0);

  const preparedItem = { ...item, id: 'ok:1234', url: 'https://ok.ru/videoembed/1234', embedUrl: 'https://ok.ru/videoembed/1234' };
  const priorLength = frames.length;
  const playerApi = window.RealSignalOKEmbed;
  playerApi.prepare(preparedItem, options.container);
  const prepared = frames.pop();
  const messages = [];
  prepared.contentWindow.postMessage = (data, origin) => messages.push([data.action, origin]);
  assert.equal(prepared.hidden, true);
  assert.equal(new URL(prepared.src).searchParams.get('autoplay'), '0');
  assert.equal(playerApi.preparedFrame(preparedItem.id), null, 'an uninitialized iframe cannot skip the normal load');
  send('inited', 'https://wrong.example', prepared.contentWindow);
  assert.equal(playerApi.preparedFrame(preparedItem.id), null);
  send('inited', 'https://ok.ru', prepared.contentWindow);
  assert.equal(playerApi.preparedFrame(preparedItem.id), null, 'provider readiness before the document load still needs the normal tune');
  prepared.onload();
  assert.equal(playerApi.preparedFrame(preparedItem.id), prepared);
  assert.equal(playerApi.preparedFrame(item.id), null);
  assert.deepEqual(messages, [], 'preparation must never start a background program');
  playerApi.stop(prepared);
  assert.equal(await playerApi.play({ ...options, item: preparedItem, onStarted() {} }), true);
  assert.deepEqual(messages, [['play', 'https://ok.ru']]);
  assert.equal(prepared.hidden, false);
  assert.equal(frames.length, priorLength, 'promotion reuses the same provider iframe');
  playerApi.stop();
  assert.equal(listeners.size, 0);
  assert.equal(timers.size, 0);
  const liveReady = window.RealSignalOKEmbed.play({ ...options, startSeconds: () => 125 });
  const liveFrame = frames.pop();
  assert.equal(new URL(liveFrame.src).searchParams.get('fromTime'), '125');
  liveFrame.onload(); await liveReady;
  const postTime = (event, time) => {
    for (const listener of listeners) listener({ origin: 'https://ok.ru', source: liveFrame.contentWindow, data: { event, time } });
  };
  postTime('started', 0); postTime('timeupdate', 2);
  assert.equal(started, 1, 'a live join must wait for the requested position');
  postTime('timeupdate', 126);
  assert.equal(started, 2);
  window.RealSignalOKEmbed.stop();
  const nextReady = window.RealSignalOKEmbed.play(options); const nextFrame = frames[1]; nextFrame.onload(); await nextReady;
  send('error', 'https://ok.ru', nextFrame.contentWindow); assert.equal(failed, 1);
  assert.equal(listeners.size, 0);
  const silentReady = window.RealSignalOKEmbed.play(options); frames[2].onload(); await silentReady;
  send('inited', 'https://ok.ru', frames[2].contentWindow);
  for (const fn of [...timers.values()]) fn();
  assert.equal(failed, 2, 'an iframe page with no media start must not hang forever');
  const pausedReady = window.RealSignalOKEmbed.play(options); frames[3].onload(); await pausedReady;
  send('autoplaySoundProhibited', 'https://ok.ru', frames[3].contentWindow);
  for (const fn of [...timers.values()]) fn();
  assert.equal(failed, 2, 'autoplay restrictions must not silently skip the selected program');
  window.RealSignalOKEmbed.stop();
  for (const event of ['paused', 'autoplaySoundProhibited', 'adStarted']) {
    const beforeLoadReady = window.RealSignalOKEmbed.play(options), beforeLoadFrame = frames.at(-1);
    send(event, 'https://ok.ru', beforeLoadFrame.contentWindow);
    beforeLoadFrame.onload(); await beforeLoadReady;
    for (const fn of [...timers.values()]) fn();
    assert.equal(failed, 2, `${event} before iframe load must remain protected after load`);
    send(event === 'adStarted' ? 'adCompleted' : 'resumed', 'https://ok.ru', beforeLoadFrame.contentWindow);
    assert.equal(timers.size, 1, 'resuming an unstarted player re-enables bounded recovery');
    window.RealSignalOKEmbed.stop();
  }
  let readyAfterStart = 0;
  const earlyStart = window.RealSignalOKEmbed.play({ ...options, onReady: () => readyAfterStart++ });
  const earlyFrame = frames.at(-1);
  send('started', 'https://ok.ru', earlyFrame.contentWindow);
  let earlyResult = null;
  earlyStart.then(value => { earlyResult = value; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(earlyResult, true, 'a trusted provider start settles the tune even if the iframe load is still pending');
  earlyFrame.onload();
  assert.equal(earlyFrame.dataset.playbackState, 'playing', 'a late iframe load must not replace playing with ready');
  assert.equal(readyAfterStart, 0, 'a late load must not revive the waiting UI');
  window.RealSignalOKEmbed.stop();
  let empty = 0;
  const blank = window.RealSignalOKEmbed.play({ ...options, onUnavailable: () => empty++ });
  const blankFrame = frames.at(-1);
  for (const fn of [...timers.values()]) fn();
  assert.equal(await blank, null, 'an embed with no provider response must be treated as temporarily unavailable');
  assert.equal(empty, 1);
  assert.equal(failed, 2, 'an unavailable provider must not mark the individual episode bad');
  assert.equal(blankFrame.removed, true);
  assert.equal(timers.size, 0);
  const blankDocument = window.RealSignalOKEmbed.play({ ...options, onUnavailable: () => empty++ });
  frames.at(-1).onload(); await blankDocument;
  for (const fn of [...timers.values()]) fn();
  assert.equal(empty, 2, 'a loaded document without player events must also report the provider unavailable');
  assert.equal(failed, 2);
  const stallErrors = [];
  const stalled = window.RealSignalOKEmbed.play({ ...options, onError: error => stallErrors.push(error) });
  const stalledFrame = frames.at(-1);
  advance(1700);
  stalledFrame.onload();
  await stalled;
  send('inited', 'https://ok.ru', stalledFrame.contentWindow);
  advance(10299);
  assert.equal(stallErrors.length, 0);
  advance(1);
  assert.equal(stalledFrame.removed, true, 'an initialized stalled embed must make way for the next program within one 12-second budget');
  assert.equal(stallErrors[0]?.reason, 'startup-timeout', 'a startup stall is transient');
  const late = window.RealSignalOKEmbed.play({ ...options, onError: error => stallErrors.push(error) });
  const lateFrame = frames.at(-1);
  advance(8500);
  lateFrame.onload();
  await late;
  send('inited', 'https://ok.ru', lateFrame.contentWindow);
  advance(5300);
  send('started', 'https://ok.ru', lateFrame.contentWindow);
  assert.equal(lateFrame.dataset.playbackState, 'playing', 'a slow document still has time to start its video');
  assert.equal(stallErrors.length, 1);
  window.RealSignalOKEmbed.stop();
  const afterAd = window.RealSignalOKEmbed.play({ ...options, onError: error => stallErrors.push(error) });
  const afterAdFrame = frames.at(-1);
  advance(7700);
  send('adStarted', 'https://ok.ru', afterAdFrame.contentWindow);
  send('adCompleted', 'https://ok.ru', afterAdFrame.contentWindow);
  advance(800);
  afterAdFrame.onload();
  await afterAd;
  advance(6500);
  send('started', 'https://ok.ru', afterAdFrame.contentWindow);
  assert.equal(afterAdFrame.dataset.playbackState, 'playing', 'late document load keeps the newer post-ad grace period');
  assert.equal(stallErrors.length, 1);
  window.RealSignalOKEmbed.stop();
  const api = fs.readFileSync(path.join(root, 'realsignal_api_v2_worker.js'), 'utf8');
  assert.ok(api.includes('metadata_json=excluded.metadata_json'), 'catalog repairs must replace stale metadata');
  for (const file of ['the_dial_desktop.html', 'the_dial_mobile.html']) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    assert.match(html, /assets\/ok-embed-runtime\.js\?v=\d+\.\d+\.\d+/);
    assert.ok(html.includes('function playOKEmbed'));
    assert.ok(html.includes('window.RealSignalOKEmbed.qualify(profile,item)'));
    const store = new Map();
    const one = { id: 'ok:slow', canonicalProgramKey: 'episode:1' }, two = { id: 'ok:next', canonicalProgramKey: 'episode:2' };
    const state = { items: [one, two], cursor: 0, pendingId: one.id };
    const retunes = [];
    const dialect = {
      Date: { now: () => now }, store: { get: key => store.get(key), set: (key, value) => store.set(key, value) },
      v2PreviewState: { 585: state }, V2_PREVIEW_PROFILES: { 'ok-tv-channel': { name: 'OK TV' } }, V2_SOURCE_READY_BUFFER: 5,
      token: 7, powered: true, curNum: 585, setChanStatus() {}, quickBanner() {},
      setTimeout(fn) { fn(); }, tuneNum: channel => retunes.push(channel)
    };
    for (const name of ['v2Rejected','v2Reject','v2RejectEmbed']) {
      const source = html.split(/\r?\n/).find(line => line.startsWith('function '+name+'('));
      assert.ok(source);
      vm.runInNewContext(source, dialect);
    }
    dialect.v2RejectEmbed(one, { num: 585, previewKey: 'ok-tv-channel' }, 7, { reason: 'startup-timeout' });
    assert.deepEqual(state.items, [two], 'recovery leaves the other program ready');
    assert.deepEqual(retunes, [585], 'recovery retunes the same channel');
    assert.ok(dialect.v2Rejected('OK TV').includes(one.id));
    const ch = { num: 585, previewKey: 'ok-tv-channel' };
    const profile = { name: 'OK TV', profileKey: ch.previewKey };
    let requests = 0;
    Object.assign(dialect, {
      window: { RealSignalOKEmbed: { normalize: item => item, qualify: () => true, programKey: window.RealSignalOKEmbed.programKey, order: (_, items) => items, reconcileShelf: (_, items) => ({ items, cursor: 0 }) } },
      v2PreviewInflight: {}, V2_SOURCE_CACHE_VERSION: 65, V2_SOURCE_CATALOG_SIZE: 512, V2_SOURCE_MIN_CATALOG: 1, V2_SOURCE_CACHE_TTL: 720000,
      v2SourceProgramAllowed: () => true, v2Landscape: () => true, v2ProfileRuntimeOkay: () => true, v2Recent: () => [],
      v2ServerSourceCatalog: async () => { requests++; return { items: [one, two] }; },
      v2NextRotation: () => 1, v2SourceHealth: () => ({}), refreshGuideData() {}, nlog() {},
      v2Unique: rows => [...new Map(rows.map(item => [item.id, item])).values()],
      v2MergeCatalog: (_, before, found) => dialect.v2Unique(found.concat(before)),
      v2CatalogOrder: (key, items) => items.filter(item => !dialect.v2Rejected(key).includes(item.id))
    });
    const prune = html.slice(html.indexOf('function v2PruneSourcePrograms('), html.indexOf('\n', html.indexOf('function v2PruneSourcePrograms(')));
    vm.runInNewContext(prune, dialect);
    const restore = html.match(/^function v2RestoreOKStartupItems\([\s\S]*?^}/m);
    if (restore) vm.runInNewContext(restore[0], dialect);
    const loadStart = html.indexOf('async function v2LoadProfile(');
    vm.runInNewContext(html.slice(loadStart, html.indexOf('\nfunction v2RejectEmbed(', loadStart)), dialect);
    await dialect.v2LoadProfile(ch, profile, 7, true);
    assert.ok(store.get('v2source:OK TV').items.some(item => item.id === one.id), 'refresh must keep temporarily cooled media in the cache');
    dialect.v2PreviewState[585] = { items: [], cursor: 0 };
    await dialect.v2LoadProfile(ch, profile, 7);
    assert.ok(!dialect.v2PreviewState[585].items.some(item => item.id === one.id), 'a warm reload holds the cooled item off the shelf');
    now += 121000;
    dialect.v2PruneSourcePrograms(profile, dialect.v2PreviewState[585]);
    assert.ok(dialect.v2PreviewState[585].items.some(item => item.id === one.id), 'the same browser can select the episode after cooldown without a server refresh');
    assert.equal(requests, 1, 'the initial catalog pull is enough');
    const alternate = { ...one, id: 'ok:alternate' };
    const selected = { items: [alternate, two], cursor: 0, currentId: alternate.id, okStartupItems: [one] };
    dialect.v2PruneSourcePrograms(profile, selected);
    assert.deepEqual(selected.items, [alternate, two], 'cooldown expiry preserves the on-air upload and never adds a second copy of the episode');
    dialect.v2Reject('OK TV', two);
    assert.ok(!dialect.v2Rejected('OK TV').includes(one.id), 'a slow file becomes eligible again after the short cooldown');
    assert.ok(dialect.v2Rejected('OK TV').includes(two.id), 'confirmed provider errors retain the normal cooldown');
    assert.match(html, /V2_SOURCE_CACHE_VERSION=(?:6[4-9]|[7-9]\d|[1-9]\d{2,})/);
  }
  console.log('OK source recovery passed: title metadata, runtime/genre/cache gates, fair hydration, official iframe, actual EOF, spoof rejection and cleanup.');
})().catch(error => { console.error(error); process.exitCode = 1; });
