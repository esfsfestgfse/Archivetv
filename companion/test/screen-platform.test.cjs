const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../public/screen.js'), 'utf8');

function display() {
  const posts = [];
  const nodes = new Map();
  const messages = [];
  const intervals = [];
  const parent = { postMessage(packet, origin) { posts.push({ packet, origin }); } };
  const location = new URL('https://esfsfestgfse.github.io/Archivetv/assets/signal-tv/screen.html?castPlatform=1&launch=receiver-bridge-fixture');
  class Element {
    constructor() {
      this.dataset = {};
      this.children = [];
      this.listeners = {};
      this.lastElementChild = {};
      this.currentTime = 0;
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
    setTimeout() {}, clearTimeout() {}, clearInterval() {}, setInterval: (handler, delay) => intervals.push({ handler, delay })
  });
  const send = (data, source = parent, origin = location.origin) => {
    for (const listener of messages) listener({ data, source, origin });
  };
  return { posts, nodes, send, parent, location, intervals };
}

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
