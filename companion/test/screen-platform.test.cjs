const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../public/screen.js'), 'utf8');
const markup = fs.readFileSync(path.join(__dirname, '../public/screen.html'), 'utf8');
const hostedScreen = 'https://esfsfestgfse.github.io/Archivetv/companion/public/screen.html';

function display() {
  const posts = [];
  const nodes = new Map();
  const messages = [];
  const intervals = [];
  const timers = new Map();
  let now = 0;
  let nextTimer = 0;
  const parent = { postMessage(packet, origin) { posts.push({ packet, origin }); } };
  const location = new URL(hostedScreen + '?castPlatform=1&launch=receiver-bridge-fixture');
  class Element {
    constructor() {
      this.dataset = {};
      this.children = [];
      this.listeners = {};
      this.lastElementChild = {};
      this.currentTime = 0;
      this.readyState = 0;
      this.open = false;
      this.paused = true;
    }
    addEventListener(type, handler) { this.listeners[type] = handler; }
    querySelector() { return new Element(); }
    querySelectorAll() { return []; }
    append(...nodes) { this.children.push(...nodes); }
    replaceChildren(fragment) { this.children = fragment?.children || []; }
    setAttribute() {}
    removeAttribute(name) { delete this[name]; }
    cloneNode() { return new Element(); }
    replaceWith(element) { nodes.set('video', element); }
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
    load() {}
    showModal() { this.open = true; }
    close() { this.open = false; }
  }
  const document = {
    getElementById(id) {
      if (!nodes.has(id)) nodes.set(id, new Element());
      return nodes.get(id);
    },
    addEventListener() {},
    createElement: () => new Element(),
    createDocumentFragment: () => new Element()
  };
  const window = { parent, addEventListener(type, handler) { if (type === 'message') messages.push(handler); } };
  vm.runInNewContext(source, {
    window, document, location, URL, URLSearchParams,
    EventSource() { throw new Error('Hosted receiver must use the Cast parent'); },
    fetch() { throw new Error('Hosted receiver must not call a companion HTTP endpoint'); },
    performance: { now: () => now },
    setTimeout(handler, delay) { timers.set(++nextTimer, { handler, when: now + delay }); return nextTimer; },
    clearTimeout: id => timers.delete(id), clearInterval() {}, setInterval: (handler, delay) => intervals.push({ handler, delay })
  });
  const send = (data, source = parent, origin = location.origin) => {
    for (const listener of messages) listener({ data, source, origin });
  };
  function advance(ms) {
    const target = now + ms;
    while (timers.size) {
      const [id, timer] = [...timers].sort((a, b) => a[1].when - b[1].when)[0];
      if (timer.when > target) break;
      timers.delete(id);
      now = timer.when;
      timer.handler();
    }
    now = target;
  }
  return { posts, nodes, send, parent, location, intervals, advance };
}

test('the same screen asset URLs resolve in the local companion and on Pages', () => {
  const assets = [...markup.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => match[1]).filter(url => !url.startsWith('#'));
  assert.deepEqual(assets, ['style.css?v=1.1.0', 'vendor/hls.min.js', 'screen.js?v=1.1.0']);
  const expected = ['style.css', 'vendor/hls.min.js', 'screen.js'];
  assert.deepEqual(assets.map(url => new URL(url, hostedScreen).pathname), expected.map(file => '/Archivetv/companion/public/' + file));
  assert.deepEqual(assets.map(url => new URL(url, 'http://localhost:8787/screen?launch=fixture').pathname), expected.map(file => '/' + file));
});

test('hosted RealSignal screen accepts only its parent and reports its complete guide', async () => {
  const tv = display();
  await Promise.resolve();
  assert.equal(tv.posts[0].packet.event, 'ready');
  assert.equal(tv.posts[0].packet.type, 'REALSIGNAL_SCREEN_REPORT');
  assert.equal(tv.posts[0].packet.launch, 'receiver-bridge-fixture');
  assert.equal(tv.posts[0].origin, tv.location.origin);

  const guide = {type: 'REALSIGNAL_GUIDE', open: true, items: Array.from({length: 289}, (_, i) => ({num: i + 1, name: 'Channel ' + i}))};
  tv.send(guide, {}, tv.location.origin);
  tv.send(guide, tv.parent, 'https://elsewhere.example');
  assert.equal(tv.nodes.get('tv-guide').open, false);
  tv.send(guide);
  assert.equal(tv.nodes.get('tv-guide').open, true);
  assert.equal(tv.nodes.get('guide-list').children.length, 289);
  tv.nodes.get('guide-list').children.at(-1).listeners.click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(tv.posts.at(-1).packet.packet.action, 'TUNE');
  assert.equal(tv.posts.at(-1).packet.packet.channel, 289);

  assert.equal(tv.intervals[0].delay, 2800);
  tv.intervals[0].handler();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(tv.posts.at(-1).packet.event, 'heartbeat');
});

test('hosted RealSignal screen plays the authorized forwarded proxy URL verbatim', () => {
  const tv = display();
  const url = 'http://192.168.1.7:8787/api/media?url=https%3A%2F%2Fexample.com%2Fprogram.mp4';
  const tune = {type: 'REALSIGNAL_TUNE', channel: 21, media: {title: 'Sample program', type: 'video', url, programId: 'sample', sessionId: 'playing'}};
  tv.send(tune);
  assert.equal(tv.nodes.get('video').src, url);
  assert.equal(tv.nodes.get('video').paused, false);
  assert.equal(tv.nodes.get('tv-title').textContent, 'Sample program');
});

function coldTune(tv) {
  tv.send({type: 'REALSIGNAL_TUNE', channel: 21, media: {
    title: 'Late startup', type: 'video', url: 'https://example.com/slow.mp4', currentTime: 110,
    programId: 'slow-program', sessionId: 'slow-session'
  }});
  return tv.nodes.get('video');
}

test('slow metadata and seek lead to a real frame acknowledgment after the initial grace', async () => {
  const tv = display();
  const video = coldTune(tv);
  tv.advance(45_000);
  assert.equal(tv.nodes.get('tv-message').textContent, '', 'cold startup must survive the old 26-second cutoff');
  video.readyState = 1;
  video.duration = 2_000;
  video.seeking = true;
  video.listeners.loadedmetadata();
  assert.equal(video.currentTime, 110);
  tv.advance(20_000);
  video.seeking = false;
  video.listeners.seeked();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(tv.posts.some(entry => entry.packet.packet?.type === 'REALSIGNAL_CAST_OK'), false, 'metadata and seek do not confirm playback');
  tv.advance(16_000);
  Object.assign(video, {currentTime: 110.25, videoWidth: 640, videoHeight: 480, webkitDecodedFrameCount: 6, readyState: 4});
  video.listeners.timeupdate();
  await new Promise(resolve => setImmediate(resolve));
  const confirmed = tv.posts.find(entry => entry.packet.packet?.type === 'REALSIGNAL_CAST_OK');
  assert.equal(confirmed.packet.packet.sessionId, 'slow-session');
  assert.equal(confirmed.packet.packet.decodedFrames, 6);
  tv.advance(20_000);
  assert.equal(tv.nodes.get('tv-message').textContent, '', 'playback confirmation clears the watchdog');
  assert.equal(tv.posts.some(entry => entry.packet.packet?.type === 'REALSIGNAL_CAST_ERROR'), false);
});

test('startup progress cannot extend the wait beyond the absolute deadline', async () => {
  const tv = display();
  const video = coldTune(tv);
  tv.advance(48_000);
  video.listeners.loadedmetadata();
  tv.advance(25_000);
  video.listeners.seeked();
  tv.advance(16_999);
  assert.equal(tv.nodes.get('tv-message').textContent, '');
  tv.advance(1);
  await new Promise(resolve => setImmediate(resolve));
  assert.match(tv.nodes.get('tv-message').textContent, /Playback did not start/);
  assert.equal(tv.posts.filter(entry => entry.packet.packet?.type === 'REALSIGNAL_CAST_ERROR').length, 1);
  assert.equal(tv.posts.some(entry => entry.packet.packet?.type === 'REALSIGNAL_CAST_OK'), false);
});

test('startup progress and the initial seek respect a deliberate pause', () => {
  const tv = display();
  const video = coldTune(tv);
  tv.send({type: 'REALSIGNAL_COMMAND', action: 'PAUSE'});
  tv.advance(45_000);
  Object.assign(video, {readyState: 1, duration: 2_000, seeking: true});
  video.listeners.loadedmetadata();
  video.seeking = false;
  video.listeners.seeked();
  tv.advance(50_000);
  assert.equal(video.paused, true);
  assert.equal(tv.nodes.get('tv-message').textContent, '', 'a deliberate pause is not a startup failure');
});
