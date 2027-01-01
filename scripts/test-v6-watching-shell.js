// Run the real presentation code against a small DOM/clock boundary; browser QA owns CSS geometry.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
function harness(search = '?v6=1') {
  const ids = new Map(), timers = new Map(), intervals = [], calls = [], frames = [];
  let clock = 0, connected = false;
  class Node {
    constructor(tag) {
      this.tagName = tag; this.children = []; this.dataset = {}; this.attrs = {}; this.listeners = {};
      this.style = {}; this.hidden = false; this.textContent = ''; this.disabled = false;
      const classes = new Set();
      this.classList = { add: (...xs) => xs.forEach(x => classes.add(x)), remove: (...xs) => xs.forEach(x => classes.delete(x)), contains: x => classes.has(x), toggle: (x, on) => { const add = on == null ? !classes.has(x) : on; add ? classes.add(x) : classes.delete(x); return add; } };
    }
    set id(x) { this._id = x; ids.set(x, this); } get id() { return this._id; }
    appendChild(x) { this.children.push(x); x.parentNode = this; return x; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return this.attrs[k] ?? null; }
    addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
    dispatch(k, props = {}) { const e = { target: this, preventDefault() {}, ...props }; for (const fn of this.listeners[k] || []) fn(e); }
    click() { this.dispatch('click'); }
    press(key) {
      const e = { key, target: this, defaultPrevented: false, cancelBubble: false,
        preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.cancelBubble = true; } };
      for (let at = this; at; at = at.parentNode) {
        for (const fn of at.listeners.keydown || []) fn(e);
        if (e.cancelBubble) break;
      }
      if (!e.defaultPrevented && (key === 'Enter' || key === ' ')) this.click();
    }
    contains(x) { return this === x || this.children.some(c => c.contains(x)); }
    focus() { document.activeElement = this; this.dispatch('focusin'); }
    blur() { if (document.activeElement === this) document.activeElement = null; this.dispatch('focusout'); }
  }
  const document = { createElement: tag => new Node(tag), getElementById: id => ids.get(id) || null, activeElement: null, addEventListener(k, f) { body.addEventListener(k, f); } };
  const body = document.body = new Node('body'); document.documentElement = new Node('html');
  const screen = body.appendChild(new Node('div')); screen.id = 'screenArea';
  const video = screen.appendChild(new Node('video')); video.currentTime = 123;
  const guide = body.appendChild(new Node('div')); guide.id = 'gwrap';
  const legacy = body.appendChild(new Node('button')); legacy.id = 'glassGuide';
  const info = body.appendChild(new Node('div')); info.id = 'infoPanel'; info.classList.add('hide');
  const menu = body.appendChild(new Node('div')); menu.id = 'osdMenu'; menu.classList.add('hide');
  const snapshot = { channel: { number: 150, name: 'Classic Cartoons' }, current: { title: '<b>Cartoon A</b>', provider: 'Internet Archive', durationSeconds: 420 }, state: 'playing', ready: 3 };
  const context = { document, URLSearchParams, location: { search }, console, muted: false,
    Date: class extends Date { constructor(...xs) { super(...(xs.length ? xs : ['2026-10-22T12:00:00'])); } },
    curNum: 150, byNum: () => ({}), guidePlaybackSnapshot: () => snapshot,
    __rsCastIsConnected: () => connected,
    setTimeout: (fn, delay) => { const id = ++clock; timers.set(id, { fn, delay }); return id; }, clearTimeout: id => timers.delete(id),
    setInterval: fn => { intervals.push(fn); return intervals.length; },
    requestAnimationFrame: fn => { frames.push(fn); return frames.length; },
    fetch: () => { throw Error('presentation must not fetch'); },
    addEventListener(k, fn) { body.addEventListener(k, fn); },
  };
  for (const name of ['step', 'setVol', 'toggleMute', '__rsCastRequest', 'skipOne', 'togglePower', 'toggleInfo', 'toggleOsd', 'tuneNum']) context[name] = (...args) => calls.push([name, ...args]);
  context.openGuide = () => { guide.classList.add('show'); calls.push(['openGuide']); };
  context.closeGuide = () => { guide.classList.remove('show'); calls.push(['closeGuide']); };
  context.window = context; vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'assets/guide-contract-client.js'), 'utf8'), context);
  const shell = path.join(root, 'assets/v6-watching-shell.js');
  assert.ok(fs.existsSync(shell), 'V6 watching presentation must exist');
  vm.runInContext(fs.readFileSync(shell, 'utf8'), context);
  return { context, ids, body, document, screen, video, guide, legacy, snapshot, calls, timers, intervals,
    connect(value) { connected = value; },
    paint() { frames.splice(0).forEach(fn => fn()); },
    idle() { const entries = [...timers]; timers.clear(); entries.forEach(([, t]) => t.fn()); }
  };
}
test('opt-in activates a labeled dock without touching the current media node', () => {
  const h = harness();
  assert.ok(h.document.documentElement.classList.contains('rs-v6-watch'));
  assert.equal(h.screen.children[0], h.video); assert.equal(h.video.currentTime, 123);
  for (const id of ['Settings','Guide','Next','Menu','ChDown','ChUp']) assert.ok(h.ids.get('rsV6' + id)?.textContent);
  assert.equal(h.calls.length, 0);
});
test('flag-off and Cast receivers cannot change the existing presentation', () => {
  for (const search of ['?v6=0', '?castReceiver=1&v6=1']) {
    const h = harness(search);
    assert.equal(h.document.documentElement.classList.contains('rs-v6-watch'), false);
    assert.ok(!h.ids.get('rsV6Dock') || h.ids.get('rsV6Dock').hidden);
    assert.equal(h.calls.length, 0);
  }
});
test('the full release activates the labeled V6 dock by default', () => {
  const h = harness('');
  assert.ok(h.document.documentElement.classList.contains('rs-v6-watch'));
  assert.ok(h.ids.get('rsV6Guide'));
  assert.equal(h.ids.get('rsV6More'), undefined);
  h.ids.get('rsV6Menu').click();
  assert.deepEqual(h.calls, [['toggleOsd']]);
});
test('explicit controls issue one command each through the latest playback wrappers', () => {
  const h = harness('?guidePreview=0'); h.context.skipOne = () => h.calls.push(['latestNext']);
  for (const id of ['Next','ChDown','ChUp','VolDown','VolUp','Power','Mute','Info','Menu','Cast']) h.ids.get('rsV6' + id).click();
  assert.deepEqual(h.calls, [['latestNext'],['step',-1],['step',1],['setVol',-.1],['setVol',.1],['togglePower'],['toggleMute'],['toggleInfo'],['toggleOsd'],['__rsCastRequest']]);
});
test('invalid channel and volume steps are rejected before playback sees them', () => {
  const h = harness();
  for (const n of [0, 2, NaN, '1', null, undefined]) assert.equal(h.context.RealSignalPresentation.command('channel-step', n), false);
  for (const n of [0, 1, -1, NaN, '.1']) assert.equal(h.context.RealSignalPresentation.command('volume-step', n), false);
  assert.equal(h.calls.length, 0);
});

test('the replacement guide keeps its dock awake and exposes expanded state without opening the legacy guide', () => {
  const h = harness(); h.context.RealSignalGuide = { isOpen: () => true };
  h.context.RealSignalWatchingShell.refresh(); h.idle();
  assert.equal(h.ids.get('rsV6Guide').getAttribute('aria-expanded'), 'true');
  assert.equal(h.ids.get('rsV6Dock').classList.contains('is-idle'), false);
  assert.equal(h.guide.classList.contains('show'), false);
});
test('refresh renders real title, channel, local date and state as text without restarting media', () => {
  const h = harness(); h.context.RealSignalWatchingShell.refresh();
  assert.equal(h.ids.get('rsV6Title').textContent, '<b>Cartoon A</b>');
  assert.equal(h.ids.get('rsV6Channel').textContent, '150');
  assert.match(h.ids.get('rsV6Date').textContent, /OCT.*22/i);
  assert.match(h.ids.get('rsV6Time').textContent, /12:00/);
  assert.equal(h.ids.get('rsV6Status').textContent, 'PLAYING · Classic Cartoons');
  assert.equal(h.calls.length, 0); assert.equal(h.screen.children[0], h.video);
});
test('idle fading is cancelled by focus, touch, open guide, and standby', () => {
  const h = harness(); h.idle(); assert.ok(h.ids.get('rsV6Dock').classList.contains('is-idle'));
  h.body.dispatch('pointerdown'); assert.equal(h.ids.get('rsV6Dock').classList.contains('is-idle'), false);
  h.ids.get('rsV6Guide').focus(); h.body.dispatch('focusin'); h.idle(); assert.equal(h.ids.get('rsV6Dock').classList.contains('is-idle'), false);
  h.document.activeElement = null; h.guide.classList.add('show'); h.context.RealSignalWatchingShell.refresh(); h.idle();
  assert.equal(h.ids.get('rsV6Dock').classList.contains('is-idle'), false);
  h.guide.classList.remove('show'); h.snapshot.state = 'standby'; h.context.RealSignalWatchingShell.refresh(); h.idle();
  assert.equal(h.ids.get('rsV6Dock').classList.contains('is-idle'), false);
});
test('guide dismissal returns focus to the dock without changing the channel', () => {
  const h = harness(); h.ids.get('rsV6Guide').click(); h.context.RealSignalWatchingShell.refresh();
  h.context.closeGuide(); h.context.RealSignalWatchingShell.refresh();
  assert.equal(h.document.activeElement, h.ids.get('rsV6Guide'));
  assert.deepEqual(h.calls, [['openGuide'],['closeGuide']]);
});
test('connecting Cast exits the canary and disables its commands; disconnect can restore it', () => {
  const h = harness(); h.connect(true); h.context.RealSignalWatchingShell.refresh();
  assert.equal(h.document.documentElement.classList.contains('rs-v6-watch'), false);
  assert.equal(h.ids.get('rsV6Dock').hidden, true);
  h.ids.get('rsV6Next').click(); assert.equal(h.calls.length, 0);
  h.connect(false); h.context.RealSignalWatchingShell.refresh();
  assert.equal(h.ids.get('rsV6Dock').hidden, false);
  assert.ok(h.document.documentElement.classList.contains('rs-v6-watch'));
});
for (const file of ['the_dial_mobile.html', 'the_dial_desktop.html']) {
  test(file + ": tune and program commits update the dock before the next paint", async () => {
    const h = harness(), source = fs.readFileSync(path.join(root, file), "utf8");
    const stations = new Map([150, 151, 152].map(num => [num, { num, nm: "Station " + num, source: "v2preview" }]));
    const node = () => h.document.createElement("div");
    const noop = () => {};
    let snapshots = 0;
    Object.assign(h.context, {
      powered: true, justPowered: false, token: 0, adQueue: 0, retryTimer: null,
      curVideo: null, curItem: { ch: 150, title: "Previous program" },
      byNum: n => stations.get(n), canonicalTuneNum: n => n, canonicalChannelLabel: ch => ch.nm,
      store: { set: noop }, renderRail: noop, slotFor: ch => ({ source: ch.source, show: ch.nm }),
      chNum: node(), nowName: node(), nowMeta: node(), lProg: node(), lTitle: node(), lMeta: node(),
      bug: node(), lower: node(), volHint: node(), showBanner: noop, isFav: () => false,
      setSig: noop, sfxStatic: noop, CATNAME: {}, showOv: noop, rollDialTo: noop, flashIdent: noop,
      screenArea: h.screen, v2CanPrepareYouTube: () => false, V2_PREVIEW_PROFILES: {},
      clearScreen() { h.context.curItem = null; }, tuneV2Preview: noop,
      clockBug: null, pushHistory: noop, applyAspect: noop,
      guidePlaybackSnapshot(ch) {
        snapshots++;
        const current = h.context.curItem?.ch === ch.num ? h.context.curItem : null;
        return { channel: { number: ch.num, name: ch.nm }, current, state: current ? "playing" : "pending" };
      },
    });
    for (const name of ["async function tuneNum(", "function showNow("]) {
      const start = source.indexOf(name);
      assert.ok(start >= 0);
      const end = /\r?\n\}/.exec(source.slice(start));
      vm.runInContext(source.slice(start, start + end.index + end[0].length), h.context);
    }
    await h.context.tuneNum(151);
    await h.context.tuneNum(152);
    h.paint();
    assert.equal(h.ids.get("rsV6Channel").textContent, "152");
    assert.equal(h.ids.get("rsV6Title").textContent, "Station 152");
    assert.equal(h.ids.get("rsV6Status").textContent, "TUNING", "station name belongs in the title, not twice in the readout");
    assert.equal(snapshots, 1, "rapid tunes share one snapshot of the latest state");
    h.context.curItem = { ch: 152, title: "New program" };
    h.context.showNow(stations.get(152), { show: "Station 152" }, "New program", "");
    h.paint();
    assert.equal(h.ids.get("rsV6Title").textContent, "New program");
    assert.equal(h.ids.get("rsV6Status").textContent, "PLAYING · Station 152");
    assert.equal(snapshots, 2);
  });
  test(`${file}: native Enter activation survives the real channel-entry key handler`, () => {
    const h = harness(), source = fs.readFileSync(path.join(root, file), 'utf8');
    const start = source.indexOf('document.addEventListener("keydown",e=>{');
    assert.ok(start >= 0);
    h.context.osdOpen = () => false; h.context.gwrap = h.guide;
    h.context.commitEntry = () => h.calls.push(['unwanted-channel-entry']);
    vm.runInContext(source.slice(start, source.indexOf('\n});', start) + 4), h.context);
    h.ids.get('rsV6Next').press('Enter');
    assert.deepEqual(h.calls, [['skipOne']]);
  });
  test(`${file}: numeric channel entry releases dock focus so Enter cannot open settings`, () => {
    const h = harness(), source = fs.readFileSync(path.join(root, file), 'utf8');
    const start = source.indexOf('document.addEventListener("keydown",e=>{');
    h.context.osdOpen = () => false; h.context.gwrap = h.guide;
    h.context.pressDigit = n => h.calls.push(['digit', n]);
    h.context.commitEntry = () => h.calls.push(['commit']);
    vm.runInContext(source.slice(start, source.indexOf('\n});', start) + 4), h.context);
    h.ids.get('rsV6Settings').focus();
    for (const key of ['1', '5', '0', 'Enter']) (h.document.activeElement || h.body).press(key);
    assert.deepEqual(h.calls, [['digit','1'],['digit','5'],['digit','0'],['commit']]);
  });
}

test('Signal has a short idle timer and keeps real errors distinct from tuning', () => {
  const h = harness('');
  const node = () => h.document.createElement('div');
  Object.assign(h.context, {
    ov: node(), ovBig: node(), ovStandby: node(), ovSub: node(),
    byNum: () => ({num:150, nm:'Classic Cartoons'}), canonicalChannelLabel: ch => ch.nm
  });
  const shell = h.context.RealSignalWatchingShell;
  assert.ok([...h.timers.values()].some(t => t.delay === 3000));
  assert.equal(shell.tuning("YOU'RE WATCHING", 'CLASSIC CARTOONS'), true);
  assert.equal(h.context.ovBig.textContent, 'CH 150');
  assert.equal(h.context.ovStandby.textContent, 'Classic Cartoons');
  assert.equal(h.context.ovSub.textContent, 'Tuning');
  assert.equal(shell.tuning('NO SIGNAL', 'PLEASE STAND BY'), false);
  assert.equal(h.context.ov.classList.contains('rs-tuning'), false);
  assert.equal(shell.tuning('REALSIGNAL', 'PRESS POWER'), false);
  assert.equal(h.calls.length, 0);
});

test('the remote only offers Start in standby and swaps it for Next while watching', () => {
  const h = harness('');
  const power = h.ids.get('rsV6Power'), next = h.ids.get('rsV6Next');
  assert.equal(power.hidden, true);
  assert.equal(next.hidden, false);
  h.snapshot.state = 'standby';
  h.snapshot.current = null;
  h.context.RealSignalWatchingShell.refresh();
  assert.equal(power.hidden, false);
  assert.equal(next.hidden, true);
  power.click();
  assert.deepEqual(h.calls, [['togglePower']]);
});
