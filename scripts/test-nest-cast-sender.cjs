const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { create, companionOrigin, initialCompanionAddress, captureProgram, mediaFor, matchesProgram } = require('../assets/nest-cast-sender.js');

const protocol = 'REALSIGNAL_HUB_V1';
const appOrigin = 'https://esfsfestgfse.github.io';
const localOrigin = 'http://127.0.0.1:8787';

function fixture({ blocked = false, senderOrigin = appOrigin } = {}) {
  const listeners = {};
  const sent = [];
  const openNames = [];
  const statuses = [];
  const packets = [];
  let time = 1000;
  let opened;
  let timer;
  let randomByte = 0xaa;
  const popup = {
    closed: false,
    focus() {},
    postMessage(data, origin) { sent.push({ data, origin }); }
  };
  const host = {
    location: { origin: senderOrigin },
    crypto: { getRandomValues(bytes) { bytes.fill(++randomByte); } },
    open(url, name) { opened = new URL(url); openNames.push(name); return blocked ? null : popup; },
    addEventListener(type, callback) { listeners[type] = callback; },
    setInterval(callback) { timer = callback; return 1; },
    clearInterval() { timer = null; }
  };
  const transport = create(host, {
    now: () => time,
    onState(state) { statuses.push(state); },
    onPacket(packet) { packets.push(packet); }
  });
  const receive = (type, fields = {}, options = {}) => {
    const nonce = new URLSearchParams(opened.hash.slice(1)).get('nonce');
    listeners.message({
      source: popup, origin: localOrigin,
      data: { protocol, nonce, type, ...fields },
      ...options
    });
  };
  return { sent, statuses, packets, popup, transport, receive, openNames, url: () => opened, tick(ms) { time += ms; timer?.(); } };
}

test('opens the companion synchronously and only sends HELLO to the selected popup', () => {
  const f = fixture();
  assert.equal(f.transport.open(localOrigin), true);
  assert.equal(f.url().pathname, '/connect');
  const hash = new URLSearchParams(f.url().hash.slice(1));
  assert.equal(hash.get('origin'), appOrigin);
  assert.match(hash.get('nonce'), /^[a-f\d]{32,}$/);
  f.receive('READY', {}, { origin: 'http://127.0.0.1:9999' });
  f.receive('READY', {}, { source: {} });
  f.receive('READY', { nonce: 'spoofed' });
  f.receive('READY', { protocol: 'OTHER' });
  f.receive('STATE', { state: { connected: true } });
  assert.equal(f.sent.length, 0);
  assert.equal(f.transport.connected, false);
  f.receive('READY');
  f.receive('READY');
  assert.deepEqual(f.sent, [{ data: { protocol, nonce: hash.get('nonce'), type: 'HELLO' }, origin: localOrigin }]);
  assert.equal(f.transport.send({ type: 'REALSIGNAL_STATE' }), false);
  f.receive('STATE', { state: { connected: true } });
  assert.equal(f.transport.send({ type: 'REALSIGNAL_STATE' }), true);
  assert.equal(f.sent.at(-1).data.type, 'PACKET');
  f.receive('PACKET', { packet: { type: 'REALSIGNAL_CAST_OK' } });
  assert.deepEqual(f.packets, [{ type: 'REALSIGNAL_CAST_OK' }]);
});

test('recovers locally if the popup is blocked, closes, or stops sending state', () => {
  const blocked = fixture({ blocked: true });
  assert.equal(blocked.transport.open(localOrigin), false);
  assert.match(blocked.statuses.at(-1).message, /popup/i);
  for (const stop of ['closed', 'expired', 'error']) {
    const f = fixture();
    f.transport.open(localOrigin);
    f.receive('READY');
    f.receive('STATE', { state: { connected: true } });
    if (stop === 'closed') { f.popup.closed = true; f.tick(1000); }
    else if (stop === 'expired') f.tick(19000);
    else f.receive('ERROR', { message: 'Receiver unavailable' });
    assert.equal(f.transport.connected, false);
    assert.equal(f.transport.send({ type: 'REALSIGNAL_STATE' }), false);
    assert.equal(f.statuses.at(-1).connected, false);
  }
  const waiting = fixture();
  waiting.transport.open(localOrigin);
  waiting.tick(46000);
  assert.equal(waiting.transport.active, false);
});

test('restricts addresses and never opens from an unrelated public origin', () => {
  assert.equal(companionOrigin('http://localhost:8787/'), 'http://localhost:8787');
  assert.equal(companionOrigin('http://192.168.1.67:8787'), 'http://192.168.1.67:8787');
  for (const value of ['https://example.com', 'http://localhost.example.com', 'http://169.254.169.254', 'http://0.0.0.0', 'http://user@localhost:8787', localOrigin + '/api/state', localOrigin + '?q=1']) {
    assert.equal(companionOrigin(value), '');
  }
  const other = fixture({ senderOrigin: 'https://example.com' });
  assert.equal(other.transport.open(localOrigin), false);
  assert.equal(other.url(), undefined);
  const same = fixture({ senderOrigin: localOrigin });
  assert.equal(same.transport.open(localOrigin), true);
  assert.equal(initialCompanionAddress('?castCompanion=http%3A%2F%2F192.168.1.67%3A8789', localOrigin), 'http://192.168.1.67:8789');
  assert.equal(initialCompanionAddress('?castCompanion=https%3A%2F%2Fexample.com', localOrigin), localOrigin);
});

test('an explicit popup End clears the timer without sending a second disconnect', () => {
  const f = fixture();
  f.transport.open(localOrigin);
  f.receive('READY');
  f.receive('STATE', { state: { connected: true } });
  f.receive('DISCONNECT', { nonce: 'spoof' });
  assert.equal(f.transport.connected, true);
  f.receive('DISCONNECT');
  assert.equal(f.transport.active, false);
  assert.equal(f.statuses.at(-1).normal, true);
  assert.match(f.statuses.at(-1).message, /casting ended/i);
  f.tick(50000);
  assert.match(f.statuses.at(-1).message, /casting ended/i);
  assert.equal(f.sent.filter(message => message.data.type === 'DISCONNECT').length, 0);
});

test('reconnect navigates the same named popup to a fresh document', () => {
  const f = fixture();
  f.transport.open(localOrigin);
  const first = f.url();
  f.receive('READY');
  f.receive('STATE', { state: { connected: true } });
  f.receive('DISCONNECT');
  f.transport.open(localOrigin);
  const second = f.url();
  assert.deepEqual(f.openNames, ['RealSignalNestCast', 'RealSignalNestCast']);
  assert.notEqual(second.origin + second.pathname + second.search, first.origin + first.pathname + first.search);
  const nonce = new URLSearchParams(second.hash.slice(1)).get('nonce');
  assert.ok(!second.search.includes(nonce), 'keeps the handshake nonce in the fragment');
  f.receive('READY', { nonce: new URLSearchParams(first.hash.slice(1)).get('nonce') });
  assert.equal(f.sent.filter(message => message.data.type === 'HELLO').length, 1);
  f.receive('READY');
  assert.equal(f.sent.filter(message => message.data.type === 'HELLO').length, 2);
});

test('captures only the committed tune and carries direct time, formats and provider embed details', () => {
  const movie = { id: 'archive::movie.mp4', url: 'https://archive.org/movie.mp4', alts: ['https://ia.example.org/movie.mp4'], duration: 400, provider: 'Archive', type: 'video', title: 'Movie' };
  const video = { currentTime: 81, duration: 401, paused: true };
  const committed = { ch: 4, castTuneToken: 10, castMedia: movie };
  assert.equal(captureProgram(committed, 5, 10, video), null);
  assert.equal(captureProgram(committed, 4, 11, video), null);
  const media = mediaFor(captureProgram(committed, 4, 10, video), { num: 4, nm: 'Movie House' }, 't-session');
  assert.equal(media.programId, 'archive::movie.mp4');
  assert.equal(media.sessionId, 't-session');
  assert.equal(media.currentTime, 81);
  assert.equal(media.duration, 401);
  assert.equal(media.provider, 'Archive');
  assert.deepEqual(media.alts, movie.alts);
  const vimeo = { id: 15, url: 'https://vimeo.com/123', embedUrl: 'https://player.vimeo.com/video/123', embedded: true, title: 'Vimeo', provider: 'Vimeo', duration: 121 };
  const embed = mediaFor(captureProgram({ ch: 4, castTuneToken: 10, castMedia: vimeo }, 4, 10, video), { num: 4 }, 'embed-session');
  assert.equal(embed.playback, 'embed');
  assert.equal(embed.embedUrl, vimeo.embedUrl);
  assert.equal(embed.currentTime, 0);
  assert.equal(embed.duration, 121);
  const generation = { channel: 4, programId: media.programId, sessionId: media.sessionId };
  assert.equal(matchesProgram({ ...generation, sessionId: 'old' }, generation), false);
  assert.equal(matchesProgram({ channel: 4 }, generation), false);
  assert.equal(matchesProgram(generation, generation), true);
});

test('both Signal surfaces install the sender and expose both Cast options', () => {
  const appRoot = path.resolve(__dirname, '..');
  for (const name of ['desktop', 'mobile']) {
    const source = fs.readFileSync(path.join(appRoot, 'the_dial_' + name + '.html'), 'utf8');
    assert.match(source, /src="assets\/nest-cast-sender\.js/);
    assert.match(source, /id="nestCastConnect"/);
    assert.match(source, /id="nestCastBrowser"/);
    assert.match(source, /window\.__rsCastSync\(true\)/);
    assert.match(source, /castTuneToken:token/);
    assert.match(source, /captureProgram\(curItem,curNum,token,curVideo\)/);
    assert.match(source, /playFileOnce\(castResume\.item,ch,sl,my,false,undefined,\{castResumeSeconds:castResume\.seconds\}\)/);
  }
});

test('both real sender blocks retain playback until ready and hand off the selected program once', () => {
  for (const surface of ['desktop', 'mobile']) {
    const source = fs.readFileSync(path.resolve(__dirname, '../the_dial_' + surface + '.html'), 'utf8');
    const from = source.indexOf('/* ===================== Chromecast sender + receiver handoff');
    const block = source.slice(from, source.indexOf('</script>', from));
    const events = {};
    const nodes = {};
    const sent = [];
    const timers = [];
    const tunes = [];
    const telemetry = [];
    const signals = [];
    const popup = { postMessage(message) { sent.push(message); } };
    const get = (id) => nodes[id] ||= {
      addEventListener(type, callback) { events[id + type] = callback; },
      showModal() { this.open = true; },
      close() { this.open = false; }
    };
    let skipped = 0;
    let killed = 0;
    let popupUrl;
    let guideVisible = false, guideRenders = 0;
    const movie = { id: 'movie', url: 'https://source.example/m.mp4', title: 'Current Movie' };
    const context = {
      URL, URLSearchParams,
      $: get,
      location: { origin: appOrigin, protocol: 'https:', hostname: 'esfsfestgfse.github.io', search: '', href: appOrigin + '/Archivetv/the_dial_desktop.html' },
      document: { body: { classList: { add() {}, remove() {} } } },
      store: { get(_, fallback) { return fallback; }, set() {} },
      powered: true, token: 25, curNum: 10, vol: 0, muted: false, tube: null, gwrap: {classList:{add(){guideVisible=true;},remove(){guideVisible=false;}}},
      renderGuide(){guideRenders++;},primeGuideQueues(){},updateClocks(){},
      castLiveSelection: null,
      curVideo: { currentTime: 84, duration: 600 },
      curItem: { id: 'movie', ch: 10, castTuneToken: 25, castMedia: movie },
      performance: { now: () => 50 },
      quickBanner() {},
      setSig(name, label) { signals.push({ name, label }); },
      byNum(num) { return { num, nm: 'Movie channel', source: num === 401 ? 'weather' : undefined }; },
      setTimeout(fn, delay) { timers.push({ fn, delay }); },
      killMedia() { killed++; context.curVideo = null; },
      tuneNum(num, id, _, resume) { tunes.push({ num, id, resume }); },
      skipOne() { skipped++; }
    };
    const lineup=Array.from({length:289},(_,i)=>({num:i===288?999:i+1,nm:'Channel '+(i+1),cat:'tv'}));
    context.publicLineupChannels=()=>lineup;
    context.window = {
      RealSignalNestCast: require('../assets/nest-cast-sender.js'),
      __rsRelease2Telemetry: { record(value) { telemetry.push(value); } },
      addEventListener(type, callback) { (events[type] ||= []).push(callback); },
      location: context.location, crypto: { getRandomValues(bytes) { bytes.fill(8); } },
      open(url) { popupUrl = new URL(url); return popup; },
      setInterval() { return 1; },
      clearInterval() {}
    };
    context.window.parent = context.window;
    vm.runInNewContext(block, context);
    const receive = (type, data) => {
      const nonce = new URLSearchParams(popupUrl.hash.slice(1)).get('nonce');
      for (const fn of events.message) fn({
        source: popup, origin: localOrigin, data: { protocol, nonce, type, ...data }
      });
    };
    context.window.__rsCastConnectionSettings();
    assert.equal(get('nestCastDialog').open, true, surface);
    events.nestCastFormsubmit({ preventDefault() {} });
    receive('READY');
    receive('STATE', { state: { connected: false } });
    assert.equal(killed, 0, surface);
    receive('STATE', { state: { connected: true } });
    assert.equal(killed, 1, surface);
    const [state, tune] = sent.filter(message => message.type === 'PACKET').map(message => message.packet);
    assert.equal(state.type, 'REALSIGNAL_STATE', surface);
    assert.equal(state.volume, 0, surface);
    assert.equal(tune.type, 'REALSIGNAL_TUNE', surface);
    assert.equal(tune.media.currentTime, 84, surface);
    assert.equal(tune.media.duration, 600, surface);
    assert.equal(signals.at(-1).name, 'tuning', surface);
    const identity = { channel: 10, programId: tune.media.programId, sessionId: tune.media.sessionId };
    receive('PACKET', { packet: { ...identity, type: 'REALSIGNAL_CAST_OK', sessionId: 'stale' } });
    assert.equal(telemetry.length, 0, surface);
    receive('PACKET', { packet: { ...identity, type: 'REALSIGNAL_CAST_OK' } });
    assert.equal(telemetry.length, 1, surface);
    assert.equal(signals.at(-1).name, 'live', surface);
    context.window.__rsCastGuideSync(true);
    const guidePacket=sent.at(-1).packet;
    assert.equal(guidePacket.type,'REALSIGNAL_GUIDE',surface);
    assert.equal(guidePacket.items.length,lineup.length,surface+' sends every channel');
    assert.equal(guidePacket.items[0].num,1,surface);
    assert.equal(guidePacket.items.at(-1).num,999,surface+' includes the last channel');
    receive('STATE', { state: { connected: true, channel: 10, program: { id: identity.programId, sessionId: identity.sessionId }, playback: { paused: true } } });
    assert.equal(sent.filter(message => message.packet?.type === 'REALSIGNAL_TUNE').length, 1, surface);
    context.window.__rsCastTogglePlayback();
    assert.equal(sent.at(-1).packet.action, 'PLAY', surface);
    receive('STATE', {state:{connected:true,nativePlayer:true,channel:10,program:{id:identity.programId,sessionId:identity.sessionId},playback:{paused:false}}});
    context.window.__rsCastGuideSync(true);
    assert.equal(guideVisible,true,surface+' uses the local Signal guide during native playback');
    assert.equal(guideRenders,1,surface);
    context.window.__rsCastGuideSync(false);
    assert.equal(guideVisible,false,surface);
    receive('PACKET', { packet: { ...identity, type: 'REALSIGNAL_COMMAND', action: 'NEXT' } });
    assert.equal(skipped, 1, surface);
    receive('PACKET', { packet: { ...identity, type: 'REALSIGNAL_COMMAND', action: 'TUNE', channel: 12 } });
    assert.equal(tunes.at(-1).num, 12, surface);
    context.curNum = 12;
    context.token++;
    context.window.__rsCastSync();
    assert.equal(sent.at(-1).packet.type, 'REALSIGNAL_STATE', surface + ' must not send the previous title');
    assert.equal(sent.at(-1).packet.channel, 12, surface);
    const program = { ...movie, id: 'current-movie', type: 'video' };
    context.window.__rsCastPublishMedia(program, { num: 12, nm: 'Movie channel' });
    const current = sent.at(-1).packet.media;
    receive('PACKET', { packet: { channel: 12, programId: current.programId, sessionId: current.sessionId, type: 'REALSIGNAL_CAST_OK' } });
    receive('STATE', { state: { connected: true, channel: 12, program: { id: current.programId, sessionId: current.sessionId }, playback: { paused: false, duration: 600, currentTime: 324 } } });
    receive('DISCONNECT');
    assert.equal(context.window.__rsCastIsConnected(), false, surface);
    timers.filter(timer => timer.delay === 0).forEach(timer => timer.fn());
    assert.equal(tunes.at(-1).num, 12, surface + ' must restore local channel');
    assert.equal(tunes.at(-1).id, 'current-movie', surface + ' must restore the exact current program');
    assert.equal(tunes.at(-1).resume.item.url, movie.url, surface + ' must reuse its original resolved media');
    assert.equal(tunes.at(-1).resume.seconds, 324, surface + ' must restore the measured playhead');
    context.curNum = 401;
    context.window.__rsCastConnectionSettings();
    events.nestCastFormsubmit({ preventDefault() {} });
    receive('READY');
    receive('STATE', { state: { connected: true } });
    assert.equal(killed, 1, surface + ' must retain interactive playback');
    assert.equal(context.window.__rsCastIsConnected(), false, surface);
    assert.equal(sent.at(-1).type, 'DISCONNECT', surface);
  }
});
