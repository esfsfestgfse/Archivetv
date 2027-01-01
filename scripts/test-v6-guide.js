const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const root = path.resolve(__dirname, '..');

// DOM/clock boundaries only; exercise the actual presenter and command adapter.
function harness(search = '?guidePreview=0') {
  const frames = new Map();
  const ids = new Map(), intervals = new Map(), calls = [], reads = [], layout = [], offscreen = new Set(); let connected = false, serial = 0;
  class Node {
    constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.attrs = {}; this.listeners = {};
      this.dataset = {}; this.style = {}; this.hidden = false; this.textContent = ''; this.value = ''; this.scrollTop = 0; this.tabIndex = 0;
      const classes = new Set(); this.classList = { add: x => classes.add(x), remove: x => classes.delete(x), contains: x => classes.has(x),
        toggle: (x, on) => { on = on == null ? !classes.has(x) : on; on ? classes.add(x) : classes.delete(x); } }; }
    set textContent(v) { this._text = v; if (this.parentNode) layout.push('write'); } get textContent() { return this._text; }
    set id(v) { this._id = v; ids.set(v, this); } get id() { return this._id; }
    appendChild(x) { this.children.push(x); x.parentNode = this; return x; }
    replaceChildren(...xs) { this.children.forEach(x => { x.parentNode = null; }); this.children = []; xs.forEach(x => this.appendChild(x)); }
    setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return this.attrs[k] ?? null; }
    addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
    contains(x) { return this === x || this.children.some(c => c.contains(x)); }
    get isConnected() { return document.body.contains(this); }
    focus() { document.activeElement = this; } blur() { document.activeElement = document.body; }
    scrollIntoView() {} getBoundingClientRect() { layout.push('read'); return offscreen.has(Number(this.dataset.channelNum)) ? { top: 1800, bottom: 1900 } : { top: 0, bottom: 700 }; }
    getClientRects() { return this.hidden ? [] : [this.getBoundingClientRect()]; }
    querySelectorAll() { const out = []; const walk = el => el.children.forEach(c => { if (['BUTTON','INPUT','SELECT'].includes(c.tagName)) out.push(c); walk(c); }); walk(this); return out; }
    dispatch(type, extra = {}) {
      const e = { target: this, key: '', shiftKey: false, defaultPrevented: false, cancelBubble: false,
        preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.cancelBubble = true; }, ...extra };
      for (let at = this; at; at = at.parentNode) { for (const fn of at.listeners[type] || []) fn(e); if (e.cancelBubble) break; }
      if (type === 'keydown' && !e.defaultPrevented && ['Enter',' '].includes(e.key) && this.tagName === 'BUTTON') this.click();
      return e;
    }
    click() { this.dispatch('click'); } press(key, extra) { return this.dispatch('keydown', { key, ...extra }); }
  }
  const document = { createElement: tag => new Node(tag), getElementById: id => ids.get(id) || null,
    addEventListener: (k, fn) => document.body.addEventListener(k, fn) };
  document.body = new Node('body'); document.documentElement = new Node('html'); document.activeElement = document.body;
  const opener = document.body.appendChild(new Node('button')); opener.id = 'rsV6Guide'; opener.focus();
  const legacy = document.body.appendChild(new Node('div')); legacy.id = 'gwrap';
  const rows = [{ num: 150, key: 'toon', nm: 'Classic Cartoons', cat: 'toon' }, { num: 226, key: 'doc', nm: 'Documentary Hour', cat: 'doc' },
    { num: 300, key: 'live', nm: 'Live TV', cat: 'live', source: 'livetv' }];
  const snapshots = {
    150: { channel: { number: 150, name: 'Classic Cartoons' }, state: 'playing', current: { title: '<b>Duck Amuck</b>', provider: 'Internet Archive', durationSeconds: 420 },
      next: { title: 'Popeye', durationSeconds: 480 }, remainingSeconds: 200 },
    226: { channel: { number: 226, name: 'Documentary Hour' }, state: 'ready', next: { title: 'Earth and the Ocean', provider: 'Internet Archive', durationSeconds: 3600 } },
    300: { channel: { number: 300, name: 'Live TV', source: 'livetv' }, state: 'live', live: true, current: { title: 'Select a live channel' } },
  };
  const favorites = new Set([150]);
  const context = { document, URLSearchParams, location: { search }, console, Date, curNum: 150,
    publicLineupChannels: () => rows, isHiddenConsolidatedMember: () => false,
    GUIDE_CATEGORIES: [{ id: 'all', label: 'All channels' }, { id: 'toon', label: 'Cartoons' }, { id: 'doc', label: 'Documentary' }, { id: 'live', label: 'Live' }],
    guideCategoryFor: ch => ({ id: ch.cat, label: ch.cat }), canonicalChannelLabel: ch => ch.nm,
    CHANNEL_META: { 'Documentary Hour': { desc: 'Full documentaries, history and science.' } },
    isFav: n => favorites.has(n), store: { get: () => ['226', '150'] },
    byNum: n => rows.find(x => x.num === n), guidePlaybackSnapshot: ch => { reads.push(ch.num); return snapshots[ch.num]; },
    __rsCastIsConnected: () => connected,
    openGuide: () => { calls.push(['legacy-open']); legacy.classList.add('show'); },
    closeGuide: () => { calls.push(['legacy-close']); legacy.classList.remove('show'); },
    tuneNum: n => calls.push(['tune', n]), toggleFav: n => { calls.push(['favorite', n]); favorites.has(n) ? favorites.delete(n) : favorites.add(n); },
    setInterval: fn => { const id = ++serial; intervals.set(id, fn); return id; }, clearInterval: id => intervals.delete(id),
    setTimeout: () => ++serial, clearTimeout() {},
    requestAnimationFrame: fn => { const id = ++serial; frames.set(id, fn); return id; },
    cancelAnimationFrame: id => frames.delete(id),
    fetch: () => { throw Error('guide must not fetch'); }, primeGuideQueues: () => { throw Error('guide must not prime'); },
  };
  context.window = context; vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'assets/guide-contract-client.js'), 'utf8'), context);
  const script = path.join(root, 'assets/v6-guide.js');
  if (fs.existsSync(script)) vm.runInContext(fs.readFileSync(script, 'utf8'), context);
  return { context, document, opener, legacy, ids, calls, intervals, snapshots, reads, layout, offscreen,
    frame() { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(fn => fn()); },
    connect(v) { connected = v; }, tick() { [...intervals.values()].forEach(fn => fn()); },
    visibleNumbers() { return ids.get('rsV6GuideList').children.map(x => Number(x.dataset.channelNum)); } };
}

test('open reads verified programs without tuning, priming or touching the legacy guide', () => {
  const h = harness(); h.context.openGuide();
  assert.ok(h.ids.get('rsV6GuidePanel') && !h.ids.get('rsV6GuidePanel').hidden, 'new guide is the active owner');
  assert.equal(h.legacy.classList.contains('show'), false); assert.deepEqual(h.calls, []);
  assert.equal(h.ids.get('rsV6GuideNow-150').textContent, '<b>Duck Amuck</b>');
  assert.equal(h.ids.get('rsV6GuideNext-150').textContent, 'Popeye');
  assert.match(h.ids.get('rsV6GuideRuntime').textContent, /7 min/);
  assert.equal(h.ids.get('rsV6GuideNow-300').textContent, 'Select a live channel');
  assert.match(h.ids.get('rsV6GuideNext-300').textContent, /unavailable/i);
});
test('the cable details show known Next data and clear unknown Next when selection changes', () => {
  const h = harness(''); h.context.openGuide();
  const next = h.ids.get('rsV6GuideFollowing');
  assert.equal(next.hidden, false);
  assert.match(next.textContent, /Popeye/);
  h.ids.get('rsV6GuideRow-226').click();
  assert.equal(h.ids.get('rsV6GuideProgram').textContent, 'Earth and the Ocean');
  assert.match(h.ids.get('rsV6GuideRuntime').textContent, /1 hr.*Internet Archive/);
  assert.equal(next.hidden, true);
  h.ids.get('rsV6GuideRow-150').click();
  assert.equal(next.hidden, false);
  assert.match(next.textContent, /Popeye/);
});
test('selection only previews; Watch issues exactly one tune then restores opener', () => {
  const h = harness(); h.context.openGuide(); h.ids.get('rsV6GuideRow-226').click();
  assert.equal(h.ids.get('rsV6GuideChannelName').textContent, 'Documentary Hour'); assert.deepEqual(h.calls, []);
  h.ids.get('rsV6GuideWatch').press('Enter');
  assert.deepEqual(h.calls, [['tune',226]]); assert.equal(h.ids.get('rsV6GuidePanel').hidden, true);
  assert.equal(h.document.activeElement, h.opener); assert.equal(h.intervals.size, 0);
});

test('the cable guide distinguishes what is tuned from what is selected and keeps tuned playback on Watch', () => {
  const h = harness(''); h.context.openGuide();
  const current = h.ids.get('rsV6GuideRow-150'), other = h.ids.get('rsV6GuideRow-226');
  assert.equal(current.getAttribute('aria-current'), 'true');
  current.press('ArrowDown');
  assert.equal(other.getAttribute('aria-pressed'), 'true');
  assert.equal(current.getAttribute('aria-current'), 'true');
  assert.equal(h.ids.get('rsV6GuideNow-150').textContent, '<b>Duck Amuck</b>');
  assert.equal(h.ids.get('rsV6GuideChannelName').textContent, 'Documentary Hour');
  assert.deepEqual(h.calls, []);
  current.press('Enter');
  assert.deepEqual(h.calls, []);
  assert.equal(h.ids.get('rsV6GuidePanel').hidden, true);
});

test('the guide switches presentation without replacing the player, selection or filter, then tunes once on a tap', () => {
  const h = harness('');
  h.context.openGuide();
  const layout = h.ids.get('rsGuideLayout');
  const input = h.ids.get('rsV6GuideSearch');
  assert.equal(layout.getAttribute('aria-pressed'), 'false');
  input.value = 'earth'; input.dispatch('input');
  const item = h.ids.get('rsV6GuideRow-226');
  layout.click();
  assert.equal(layout.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(h.visibleNumbers(), [226]);
  assert.equal(h.ids.get('rsV6GuideRow-226'), item);
  assert.equal(h.ids.get('rsV6GuideProgram').textContent, 'Earth and the Ocean');
  assert.equal(item.getAttribute('aria-pressed'), 'true');
  item.press('e');
  assert.equal(layout.getAttribute('aria-pressed'), 'false');
  assert.equal(input.value, 'earth');
  assert.deepEqual(h.calls, []);
  item.click();
  assert.deepEqual(h.calls, [['tune',226]]);
  assert.equal(h.ids.get('rsV6GuidePanel').hidden, true);
});
test('switching and closing the grid cleans up the stage and never retunes a playing program', () => {
  const h = harness('');
  h.context.openGuide();
  h.ids.get('rsGuideLayout').click();
  const root=h.document.documentElement;
  assert.equal(root.classList.contains('rs-guide-expanded'),true);
  h.ids.get('rsV6GuideRow-150').click();
  assert.equal(root.classList.contains('rs-guide-expanded'),false);
  assert.equal(root.classList.contains('rs-guide-browsing'),false);
  h.context.openGuide();
  assert.equal(root.classList.contains('rs-guide-expanded'),true);
  h.ids.get('rsGuideLayout').press('Escape');
  assert.equal(root.classList.contains('rs-guide-expanded'),false);
  assert.deepEqual(h.calls, []);
});
test('the guide tunes on a confirmed number or Enter on a focused row', () => {
  const h = harness(''); h.context.openGuide();
  const input = h.ids.get('rsV6GuideSearch');
  input.value = '226'; input.dispatch('input');
  assert.deepEqual(h.calls, []);
  input.press('Enter');
  assert.deepEqual(h.calls, [['tune',226]]);
  h.context.openGuide(); h.ids.get('rsV6GuideRow-226').press('Enter');
  assert.deepEqual(h.calls, [['tune',226], ['tune',226]]);
});
test('search matches real known programs and empty results never invent listings', () => {
  const h = harness(); h.context.openGuide(); const input = h.ids.get('rsV6GuideSearch');
  input.value = 'earth'; input.dispatch('input'); assert.deepEqual(h.visibleNumbers(), [226]);
  input.value = 'nothing matching'; input.dispatch('input'); assert.deepEqual(h.visibleNumbers(), []);
  assert.equal(h.ids.get('rsV6GuideWatch').disabled, true);
  assert.match(h.ids.get('rsV6GuideEmpty').textContent, /No channels/);
});
test('category, favorites and recently watched reuse the existing channel data', () => {
  const h = harness(); h.context.openGuide();
  h.ids.get('rsV6GuideCategory').value = 'doc'; h.ids.get('rsV6GuideCategory').dispatch('change'); assert.deepEqual(h.visibleNumbers(), [226]);
  h.ids.get('rsV6GuideCategory').value = 'all'; h.ids.get('rsV6GuideCategory').dispatch('change');
  h.ids.get('rsV6GuideFavorites').click(); assert.deepEqual(h.visibleNumbers(), [150]);
  h.ids.get('rsV6GuideFav-150').press('Enter'); assert.deepEqual(h.calls, [['favorite',150]]); assert.deepEqual(h.visibleNumbers(), []);
  h.ids.get('rsV6GuideRecent').click(); assert.deepEqual(h.visibleNumbers(), [226,150]);
});
test('background refresh keeps focused rows, selection, search and scroll unchanged', () => {
  const h = harness(); h.context.openGuide(); const row = h.ids.get('rsV6GuideRow-226'); row.click(); row.focus();
  h.ids.get('rsV6GuideList').scrollTop = 360; h.snapshots[226].next.title = 'New documentary'; h.tick();
  assert.equal(h.ids.get('rsV6GuideRow-226'), row); assert.equal(h.document.activeElement, row);
  assert.equal(h.ids.get('rsV6GuideList').scrollTop, 360); assert.equal(h.ids.get('rsV6GuideNow-226').textContent, 'New documentary');
  h.context.closeGuide(); h.context.openGuide(); assert.equal(h.ids.get('rsV6GuideList').scrollTop, 360);
  assert.equal(h.ids.get('rsV6GuideChannelName').textContent, 'Documentary Hour');
  assert.ok(h.ids.get('rsV6GuideRow-226') === row, 'unchanged reopen must reuse its directory nodes');
});
test('keyboard navigation and search stay inside the dialog; Escape restores focus', () => {
  const h = harness(); h.context.openGuide(); let leaked = 0; h.document.body.addEventListener('keydown', () => leaked++);
  const row = h.ids.get('rsV6GuideRow-150'); row.focus(); row.press('ArrowDown');
  assert.equal(h.document.activeElement, h.ids.get('rsV6GuideRow-226'));
  h.ids.get('rsV6GuideSearch').press('2'); assert.equal(leaked, 0); assert.deepEqual(h.calls, []);
  const last = h.ids.get('rsV6GuideWatch'); last.focus(); last.press('Tab'); assert.equal(h.document.activeElement, h.ids.get('rsV6GuideClose'));
  h.ids.get('rsV6GuideSearch').press('Escape'); assert.equal(h.ids.get('rsV6GuidePanel').hidden, true);
  assert.equal(h.document.activeElement, h.opener); assert.equal(leaked, 0);
});
test('explicit rollback and Cast modes keep legacy ownership; mode exit releases the open dialog', () => {
  for (const search of ['?v6=0', '?v6=1&castReceiver=1']) {
    const h = harness(search); h.context.openGuide(); assert.deepEqual(h.calls, [['legacy-open']]);
    assert.ok(!h.ids.get('rsV6GuidePanel'));
  }
  const h = harness(); h.context.openGuide(); h.connect(true); h.tick();
  assert.equal(h.ids.get('rsV6GuidePanel').hidden, true); assert.equal(h.intervals.size, 0); assert.deepEqual(h.calls, []);
  h.context.openGuide(); assert.deepEqual(h.calls, [['legacy-open']]);
});
test('the full release opens the V6 guide without an opt-in URL', () => {
  const h = harness(''); h.context.openGuide();
  assert.equal(h.ids.get('rsV6GuidePanel')?.hidden, false);
  assert.deepEqual(h.calls, []);
});

test('the replacement owner records guide interactions without making telemetry a dependency', () => {
  const h = harness(), events = [];
  h.context.__rsRelease2Telemetry = { record: event => events.push(event) };
  h.context.openGuide(); h.context.closeGuide();
  assert.deepEqual(events.map(x => x.type), ['guide-open','guide-close']);
  assert.ok(events.every(x => Number.isFinite(x.ms) && x.ms >= 0));
  h.context.__rsRelease2Telemetry.record = () => { throw Error('telemetry unavailable'); };
  h.context.openGuide(); h.context.closeGuide();
  assert.equal(h.ids.get('rsV6GuidePanel').hidden, true);
});

test('opening only reads on-screen program rows and the selected channel, not the entire catalog', () => {
  const h = harness(); h.offscreen.add(300); h.context.openGuide();
  assert.ok(!h.reads.includes(300), 'off-screen queue selection must not delay guide opening');
  h.offscreen.delete(300); h.tick();
  assert.equal(h.ids.get('rsV6GuideNow-300').textContent, 'Select a live channel');
});

test('scrolling fills newly visible guide rows on the next frame', () => {
  const h = harness(); h.offscreen.add(300); h.context.openGuide();
  assert.equal(h.ids.get('rsV6GuideNow-300').textContent, 'Program information pending');
  h.offscreen.delete(300);
  h.ids.get('rsV6GuideList').dispatch('scroll');
  h.frame();
  assert.equal(h.ids.get('rsV6GuideNow-300').textContent, 'Select a live channel');
});

test('refresh batches row measurements before text updates instead of forcing a layout per row', () => {
  const h = harness(); h.context.openGuide(); h.layout.length = 0;
  h.snapshots[150].current.title = 'Changed cartoon';
  h.snapshots[226].next.title = 'Changed documentary';
  h.tick();
  assert.ok(h.layout.includes('write'), 'changed queue titles reach the actual rows');
  const firstWrite = h.layout.indexOf('write');
  assert.ok(!h.layout.slice(firstWrite).includes('read'), 'all geometry must be read before row text is written');
  assert.equal(h.ids.get('rsV6GuideNow-226').textContent, 'Changed documentary');
});

test('refresh reads a visible selected program once so detail and row share a consistent snapshot', () => {
  const h = harness(); h.context.openGuide(); h.reads.length = 0; h.tick();
  assert.deepEqual(h.reads, [150,226,300]);
  assert.equal(h.ids.get('rsV6GuideProgram').textContent, '<b>Duck Amuck</b>');
});

test('the real watching shell cannot override focus restored to a non-Guide opener', () => {
  const h = harness('');
  vm.runInContext(fs.readFileSync(path.join(root, 'assets/v6-watching-shell.js'), 'utf8'), h.context);
  const opener = h.ids.get('rsV6Settings'); opener.focus();
  h.context.openGuide(); h.context.closeGuide();
  assert.equal(h.document.activeElement.id, opener.id);
});

test('reopening restores the last focused dialog control along with selection and scroll', () => {
  const h = harness(); h.context.openGuide();
  h.ids.get('rsV6GuideRow-226').click(); h.ids.get('rsV6GuideRow-226').focus();
  h.context.closeGuide(); h.context.openGuide();
  assert.equal(h.document.activeElement.id, 'rsV6GuideRow-226');
});

test('disconnecting Cast cannot leave a legacy guide competing with or blocking the new owner', () => {
  const h = harness(); h.connect(true); h.context.openGuide();
  h.connect(false); h.context.openGuide();
  assert.equal(h.legacy.classList.contains('show'), false);
  assert.equal(h.ids.get('rsV6GuidePanel').hidden, false);
  h.context.closeGuide();
  h.connect(true); h.context.openGuide(); h.connect(false); h.context.closeGuide();
  assert.equal(h.legacy.classList.contains('show'), false, 'close can still dismiss a legacy guide left by Cast');
});


for (const file of ['the_dial_mobile.html', 'the_dial_desktop.html']) {
  test(file + ': only the Settings stack releases the dock lock it acquired', () => {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    assert.match(source, /<script src="assets\/viewer-settings\.js\?v=/);
    const shared = fs.readFileSync(path.join(root,'assets/viewer-settings.js'), 'utf8');
    const stack = shared.slice(shared.indexOf('var settingsOpener='), shared.indexOf('function settingsKey('));
    const picture = shared.slice(shared.indexOf('wire("setPicLink",'), shared.indexOf('wire("setDiagLink",'));
    for (const wasInert of [false, true]) {
      const h = harness();
      function append(tag, id, parent = h.document.body) {
        const node = parent.appendChild(h.document.createElement(tag));
        node.id = id;
        return node;
      }
      const dock = append('section', 'rsV6Dock');
      dock.inert = wasInert;
      const settings = append('div', 'settingsOv');
      const close = append('button', 'settingsClose', settings);
      const pictureLink = append('button', 'setPicLink', settings);
      const picPop = append('div', 'picPop');
      const pictureClose = append('button', 'picClose', picPop);
      settings.querySelector = () => close;
      Object.assign(h.context, {
        $: id => h.ids.get(id), picPop, renderSettings() {},
        wire: (id, handler) => h.ids.get(id).addEventListener('click', handler),
      });
      vm.runInContext(stack + picture, h.context);

      h.context.toggleSettings();
      assert.equal(dock.inert, true, 'opening Settings blocks the dock');
      pictureLink.click();
      assert.equal(h.document.activeElement, pictureClose);
      assert.equal(dock.inert, true, 'Picture keeps the dock blocked');
      pictureClose.click();
      assert.equal(h.document.activeElement, pictureLink);
      assert.equal(dock.inert, true, 'returning to Settings keeps the dock blocked');
      h.context.closeSettings();
      assert.equal(dock.inert, wasInert);
      assert.equal(h.document.activeElement, h.opener);
    }
  });
}

if (process.env.ATV_GUIDE_BROWSER_TEST === '1') {
  test('offline Guide and Settings browser regressions', async t => {
    const { chromium } = require('playwright-core');
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH || undefined,
      args: ['--disable-background-networking', '--mute-audio'],
    });
    t.after(() => browser.close());

    for (const [build, viewport] of [
      ['desktop', { width: 1440, height: 900 }],
      ['mobile', { width: 320, height: 640 }],
    ]) {
      async function check(name, run) {
        await t.test(build + ': ' + name, async subtest => {
          const context = await browser.newContext({ viewport, hasTouch: build === 'mobile', serviceWorkers: 'block' });
          subtest.after(() => context.close());
          const origin = 'https://realsignal.test';
          await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.origin !== origin) return route.abort();
            return route.fulfill({ path: path.resolve(root, '.' + url.pathname) });
          });
          await context.addInitScript(() => {
            localStorage.setItem('atv:splashSeen1', 'true');
            localStorage.setItem('atv:favs', '["Sports Center"]');
          });
          const page = await context.newPage();
          page.setDefaultTimeout(3000);
          await page.goto(origin + '/the_dial_' + build + '.html?autostart=0');
          await run(page);
        });
      }
      await check('automatic startup restores only confirmed viewing and respects explicit links', async page => {
        const url = page.url().split('?')[0];
        await page.evaluate(() => {
          localStorage.setItem('atv:lastPlayingChannel', '108');
          localStorage.setItem('atv:muted', 'true');
        });
        await page.goto(url);
        await page.waitForFunction(() => powered && curNum === 108 && muted);
        await page.locator('#rsV6Guide').click();
        await page.locator('#rsMovieRail button').first().waitFor({state:'attached'});
        assert.equal(await page.locator('#rsMovieRail button[aria-current]').count(), 1);
        await page.locator('#rsGuideLayout').click();
        assert.equal(await page.locator('#rsMovieRail').isVisible(), false);
        await page.goto(url + '?channel=11');
        await page.waitForFunction(() => powered && curNum === 11);
        // With media requests blocked, an attempted tune cannot count as a return visit.
        assert.equal(await page.evaluate(() => store.get('lastPlayingChannel')), 108);
        await page.evaluate(() => { powerOff(); powerOn(); });
        await page.waitForTimeout(550);
        assert.equal(await page.evaluate(() => powered && curNum === 11 && muted && !tube.classList.contains('off')), true);
      });
      async function openSettings(page) {
        await page.locator('#rsV6Settings').press('Enter');
        return page.getByRole('dialog', { name: 'Settings', exact: true });
      }

      await check('standby favorite saves and removes across reopen without provider requests', async page => {
        const guide = page.locator('#rsV6Guide');
        const close = page.locator('#rsV6GuideClose');
        const star = page.locator('#rsV6GuideFav-2');
        const state = () => page.evaluate(() => ({ powered, curNum, favorites: store.get('favs', []) }));
        await guide.click();
        const { curNum } = await state();
        const title = await page.evaluate(() => byNum(2).nm);
        const requests = [];
        page.on('request', request => {
          const url = new URL(request.url());
          // The independent Cast SDK startup can retry while the Guide is open.
          if (url.origin !== 'https://www.gstatic.com' || url.pathname !== '/cv/js/sender/v1/cast_sender.js') {
            requests.push(request.url());
          }
        });
        assert.equal(await star.getAttribute('aria-pressed'), 'false');
        await star.click();
        assert.equal(await star.getAttribute('aria-pressed'), 'true', 'standby save updates the star');
        assert.deepEqual(await state(), { powered: false, curNum, favorites: ['Sports Center', title] });
        await close.click();
        await guide.click();
        assert.equal(await star.getAttribute('aria-pressed'), 'true');
        await star.click();
        await close.click();
        await guide.click();
        assert.equal(await star.getAttribute('aria-pressed'), 'false');
        assert.deepEqual(await state(), { powered: false, curNum, favorites: ['Sports Center'] });
        assert.deepEqual(requests, []);
      });

      await check('guide switches in place and preserves filters at narrow, landscape and desktop widths', async page => {
        const tap = selector => build === 'mobile' ? page.tap(selector) : page.click(selector);
        await tap('#rsV6Guide');
        const layout = page.locator('#rsGuideLayout');
        assert.equal(await layout.getAttribute('aria-pressed'), 'false');
        const numbers = await page.locator('.rsg-row').evaluateAll(rows => rows.map(el => Number(el.dataset.channelNum)));
        assert.ok(numbers.length > 200);
        assert.ok(numbers.every((n,i) => !i || n > numbers[i-1]));
        await page.locator('#rsV6GuideSearch').fill('cartoon');
        const filtered = await page.locator('.rsg-row').count();
        assert.ok(filtered > 0 && filtered < numbers.length);
        for (const [width,height] of build === 'mobile' ? [[320,568],[390,844],[844,390]] : [[1366,768],[1024,576],[768,1024]]) {
          await page.setViewportSize({width,height});
          for (const expanded of [true,false]) {
            await tap('#rsGuideLayout');
            assert.equal(await layout.getAttribute('aria-pressed'),String(expanded));
            assert.equal(await page.locator('.rsg-row').count(),filtered);
            assert.equal(await page.locator('#rsV6GuideSearch').inputValue(),'cartoon');
            const stacked = expanded && width <= 760 && width < height;
            assert.equal(await page.locator('.rsg-columns').isVisible(),expanded && !stacked);
            if (stacked) {
              assert.ok(await page.locator('.rsg-select').first().evaluate(row => {
                const bounds = selector => row.querySelector(selector).getBoundingClientRect();
                const ch = bounds('.rsg-channel'), now = bounds('.rsg-program'), next = bounds('.rsg-next');
                return ch.width >= innerWidth * .7 && ch.bottom <= now.top && now.bottom <= next.top &&
                  next.bottom <= row.getBoundingClientRect().bottom;
              }), 'expanded guide stacks station and titles at ' + width);
            }
            const fits = await page.evaluate(() => {
              const list = document.getElementById('rsV6GuideList');
              const panel = document.getElementById('rsV6GuidePanel');
              return list.clientHeight >= 80 && list.scrollWidth <= list.clientWidth + 1 &&
                panel.scrollWidth <= panel.clientWidth + 1 &&
                ['rsV6GuideClose','rsGuideLayout','rsV6GuideSearch','rsV6GuideCategory','rsV6GuideAll','rsV6GuideList'].every(id => {
                  const b = document.getElementById(id).getBoundingClientRect();
                  return b.width > 0 && b.left >= -1 && b.right <= innerWidth + 1 && b.top >= -1 && b.bottom <= innerHeight + 1;
                });
            });
            assert.ok(fits, 'fits ' + width + ' x ' + height + ' expanded=' + expanded);
          }
        }
        await page.locator('#rsV6GuideSearch').fill('');
        await page.selectOption('#rsV6GuideCategory',{index:1});
        const count = await page.locator('.rsg-row').count();
        assert.ok(count > 0 && count < numbers.length);
        await tap('#rsGuideLayout');
        assert.equal(await page.locator('.rsg-row').count(), count);
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#rsV6GuidePanel').isVisible(), false);
      });

      await check('Settings wraps Tab and restores focus through Picture', async page => {
        const settings = await openSettings(page);
        const close = settings.getByRole('button', { name: 'Close settings' });
        const advanced = settings.getByText('Backup & reset', { exact: true });
        const focused = locator => locator.evaluate(el => el === document.activeElement);

        const dockGuide = page.locator('#rsV6Guide');
        const guidePanel = page.locator('#rsV6GuidePanel');
        async function activateDockGuide() {
          const { x, y, width, height } = await dockGuide.boundingBox();
          if (build === 'mobile') await page.touchscreen.tap(x + width / 2, y + height / 2);
          else await page.mouse.click(x + width / 2, y + height / 2);
        }
        async function assertDockBlocked(dialog) {
          await activateDockGuide();
          assert.equal(await guidePanel.isVisible(), false, 'pointer activation must not open Guide');
          await dockGuide.evaluate(button => button.focus());
          assert.equal(await focused(dockGuide), false, 'the dock must reject keyboard focus');
          await page.keyboard.press('g');
          assert.equal(await guidePanel.isVisible(), false, 'the Guide shortcut stays inside the modal');
          await page.keyboard.press('Tab');
          assert.equal(await dialog.evaluate(el => el.contains(document.activeElement)), true);
        }
        assert.equal(await focused(close), true);
        await assertDockBlocked(settings);
        await settings.getByRole('tab', {name:'Playback'}).press('End');
        assert.equal(await settings.getByRole('tab', {name:'Devices', selected:true}).count(), 1);
        await close.press('Shift+Tab');
        assert.equal(await focused(advanced), true, 'collapsed groups are skipped');
        await advanced.press('Enter');
        const reset = settings.locator('#setReset');
        await reset.press('Tab');
        assert.equal(await focused(close), true, 'Tab wraps from the last Advanced control');
        await close.press('Shift+Tab');
        assert.equal(await focused(reset), true);
        await settings.getByRole('tab',{name:'Appearance'}).click();
        const pictureLink = settings.locator('#setPicLink');
        for (const dismiss of ['Escape', 'Close']) {
          await pictureLink.press('Enter');
          const picture = page.getByRole('dialog', { name: 'Picture controls' });
          const closePicture = picture.getByRole('button', { name: 'Close', exact: true });
          assert.equal(await settings.isVisible(), false);
          assert.equal(await focused(closePicture), true);
          await closePicture.press('Shift+Tab');
          assert.equal(await focused(picture.locator('#picReset')), true);
          await assertDockBlocked(picture);
          if (dismiss === 'Escape') await page.keyboard.press('Escape');
          else await closePicture.click();
          assert.equal(await picture.isVisible(), false);
          assert.equal(await focused(pictureLink), true);
          await assertDockBlocked(settings);
        }
        await settings.getByRole('tab', {name:'Devices'}).click();
        await settings.getByText('Advanced Cast settings').click();
        await settings.locator('#castBridgeUrlInput').press('Escape');
        assert.equal(await settings.isVisible(), false);
        assert.equal(await focused(page.locator('#rsV6Settings')), true);
        await activateDockGuide();
        assert.equal(await guidePanel.isVisible(), true);
      });

      await check('remote actions stay above buffering and cannot retrigger player clicks', async page => {
        await page.evaluate(() => {
          powered = true;
          const media = document.createElement('video');
          let paused = false;
          Object.defineProperties(media, {
            readyState: {value: 4}, paused: {get: () => paused},
            play: {value: () => { paused = false; }},
            pause: {value: () => { paused = true; }}
          });
          screenArea.replaceChildren(media);
          curVideo = media;
          showBuffer();
          RealSignalWatchingShell.refresh();
        });
        const remote = page.locator('#rsV6Menu');
        const menu = page.getByRole('dialog', {name:'Viewing menu'});
        for (const name of ['Pause','Resume']) {
          await remote.click();
          assert.equal(await page.evaluate(() => {
            const z = id => Number(getComputedStyle(document.getElementById(id)).zIndex);
            return z('osdMenu') > z('buffOv');
          }), true);
          await menu.getByRole('button', {name, exact:true}).click();
          assert.equal(await page.evaluate(() => curVideo.paused), name === 'Pause');
          assert.equal(await menu.isVisible(), false);
        }
        await remote.click();
        await page.locator('#rsV6Guide').click();
        assert.equal(await menu.isVisible(), false);
        assert.equal(await page.locator('#rsV6GuidePanel').isVisible(), true);
      });

      await check('Cast closes before Settings and returns focus to its launcher', async page => {
        const settings = await openSettings(page);
        await settings.getByRole('tab', {name:'Devices'}).click();
        const launch = settings.getByRole('button', {name:'Open Cast settings'});
        await launch.press('Enter');
        const native = page.locator('#nestCastDialog');
        await native.waitFor({state:'visible'});
        await page.keyboard.press('Escape');
        await native.waitFor({state:'hidden'});
        assert.equal(await settings.isVisible(), true);
        assert.equal(await launch.evaluate(el => el === document.activeElement), true);
        await page.keyboard.press('Escape');
        assert.equal(await settings.isVisible(), false);
      });

      await check('preference controls expose their names, states and three Night dim values', async page => {
        const settings = await openSettings(page);
        await settings.getByRole('tab',{name:'Appearance'}).click();
        const clock = settings.getByRole('button', { name: 'Clock format 12H', exact: true });
        assert.equal(await clock.count(), 1);
        await clock.click();
        assert.equal(await settings.getByRole('button', { name: 'Clock format 24H', exact: true }).count(), 1);
        assert.equal(await settings.getByRole('button', { name: 'Open picture controls', exact: true }).count(), 1);
        await settings.getByRole('tab',{name:'Playback'}).click();
        for (const [name, key] of [['Commercials', 'ads'], ['Station bumpers', 'bumpers']]) {
          const control = settings.getByRole('switch', { name, exact: true });
          assert.equal(await settings.getByRole('switch', { name, checked: true }).count(), 1, name + ' starts checked');
          await control.click();
          assert.equal(await settings.getByRole('switch', { name, checked: false }).count(), 1);
          assert.equal(await page.evaluate(key => store.get(key), key), false);
        }
        await settings.getByRole('tab',{name:'Appearance'}).click();
        for (const [index, mode] of ['Auto', 'On', 'Off', 'Auto'].entries()) {
          const control = settings.getByRole('button', { name: 'Night dim: ' + mode, exact: true });
          assert.equal(await control.count(), 1, 'Night dim announces ' + mode);
          if (index < 3) await control.click();
        }
      });

      if (build === 'mobile') {
        await check('Settings touch targets stay at least 44 by 44 CSS pixels without overlap', async page => {
          const settings = await openSettings(page);
          for (const section of ['Playback','Channels','Devices','Appearance']) {
            await settings.getByRole('tab', {name:section}).click();
            for (const detail of await settings.locator('summary:visible').all()) await detail.click();
            const targets = await settings.locator('button:visible, input:visible, summary:visible').evaluateAll(elements =>
              elements.map(el => {
                const rect = el.getBoundingClientRect();
                const clip = el.closest('.settings-body')?.getBoundingClientRect();
                const top = Math.max(rect.top, clip?.top ?? 0);
                const bottom = Math.min(rect.bottom, clip?.bottom ?? innerHeight);
                const hit = bottom > top && el.contains(document.elementFromPoint(
                  (rect.left + rect.right) / 2, (top + bottom) / 2));
                return { name: el.id || el.textContent, width: rect.width, height: rect.height,
                  left: rect.left, right: rect.right, top, bottom, hit };
              }));
            for (const [index, target] of targets.entries()) {
              // Translated boxes can round a 44px side down by a fraction of a layout pixel.
              assert.ok(target.width >= 43.99 && target.height >= 43.99, target.name + ': ' + target.width + ' × ' + target.height);
              assert.ok(target.left >= 0 && target.right <= viewport.width, target.name + ' fits in the viewport');
              if (target.bottom <= target.top) continue;
              assert.ok(target.hit, target.name + ' is reachable in its visible area');
              for (const other of targets.slice(index + 1)) {
                if (other.bottom <= other.top) continue;
                assert.ok(target.right <= other.left || other.right <= target.left ||
                  target.bottom <= other.top || other.bottom <= target.top, target.name + ' overlaps ' + other.name);
              }
            }
          }
          const night = settings.locator('#setNight');
          const initialWidth = (await night.boundingBox()).width;
          await night.click();
          assert.equal((await night.boundingBox()).width, initialWidth);
          await night.click();
          assert.equal((await night.boundingBox()).width, initialWidth);
        });
      }
    }
  });
}

test('the compact guide suppresses an identical alternative, never an actual reserved Next', () => {
  const h = harness('');
  h.snapshots[226].available = { title: 'Earth and the Ocean', alternative: { title: 'Earth and the Ocean' } };
  h.snapshots[150].next = { title: h.snapshots[150].current.title };
  h.context.openGuide();
  assert.equal(h.ids.get('rsV6GuideNext-226').textContent, '—');
  assert.equal(h.ids.get('rsV6GuideNext-150').textContent, h.snapshots[150].current.title);
  h.snapshots[226].available.alternative.title = 'Deep Sea';
  h.tick();
  assert.equal(h.ids.get('rsV6GuideNext-226').textContent, 'Deep Sea');
});
