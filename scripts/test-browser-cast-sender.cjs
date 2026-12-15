const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createBrowser } = require('../assets/nest-cast-sender.js');

const namespace = 'urn:x-cast:com.realsignal.dial';

function castSession(id = 'cast-session-one') {
  const listeners = new Set(), added = [], removed = [], sent = [], ends = [];
  return {
    added, removed, sent, ends,
    getSessionId() { return id; },
    addMessageListener(ns, listener) { added.push({ ns, listener }); listeners.add(listener); },
    removeMessageListener(ns, listener) { removed.push({ ns, listener }); listeners.delete(listener); },
    sendMessage(ns, packet) {
      const pending = { ns, packet };
      pending.promise = new Promise((resolve, reject) => Object.assign(pending, { resolve, reject }));
      sent.push(pending);
      return pending.promise;
    },
    endSession(stop) { ends.push(stop); },
    receive(data, ns = namespace) { for (const listener of listeners) listener(ns, typeof data === 'string' ? data : JSON.stringify(data)); }
  };
}

function fixture(options = {}) {
  assert.equal(typeof createBrowser, 'function', 'the sender exports a browser Cast transport');
  const timers = new Map(), allTimers = [], states = [], packets = [];
  let random = 0, timerId = 0;
  const host = {
    crypto: { getRandomValues(bytes) { bytes.fill(++random); } },
    setTimeout(callback, delay) { timers.set(++timerId, callback); allTimers.push({ id: timerId, callback, delay }); return timerId; },
    clearTimeout(id) { timers.delete(id); },
    ...options
  };
  const transport = createBrowser(host, { onState: state => states.push(state), onPacket: packet => packets.push(packet) });
  function report(session, event, fields = {}) {
    session.receive({ type: 'REALSIGNAL_SCREEN_REPORT', launch: session.sent[0]?.packet.launch, event, ...fields });
  }
  return { transport, timers, allTimers, states, packets, report };
}

const flush = async () => { await Promise.resolve(); await Promise.resolve(); };

test('binds the Cast session before HELLO and gates sending on the hosted screen ready report', () => {
  const f = fixture(), session = castSession();
  assert.equal(f.transport.connect(session), true);
  assert.equal(f.transport.active, true);
  assert.equal(f.transport.connected, false);
  assert.equal(session.added[0].ns, namespace);
  assert.equal(session.sent[0].ns, namespace);
  assert.equal(session.sent[0].packet.type, 'REALSIGNAL_COMPANION_HELLO');
  assert.match(session.sent[0].packet.launch, /^[a-f\d]{32,128}$/);
  assert.equal(f.transport.send({ type: 'REALSIGNAL_STATE' }), false);
  assert.equal(session.sent.length, 1);
  assert.deepEqual(f.states.at(-1), {
    connected: false, active: true, message: 'Opening the Nest Hub screen…', bridgeState: undefined, normal: false
  });
  f.report(session, 'ready', { playback: { paused: true } });
  assert.equal(f.transport.connected, true);
  assert.equal(f.timers.size, 0, 'readiness cancels the startup deadline');
  assert.equal(f.transport.send({ type: 'REALSIGNAL_STATE', channel: 21 }), true);
  assert.deepEqual(session.sent.at(-1).packet, { type: 'REALSIGNAL_STATE', channel: 21 });
});

test('rejects foreign namespace, launch, type, event and malformed reports before accepting ready', () => {
  const f = fixture(), session = castSession();
  f.transport.connect(session);
  const launch = session.sent[0].packet.launch;
  session.receive('not JSON');
  session.receive(null);
  session.receive({ type: 'REALSIGNAL_SCREEN_REPORT', event: 'ready', launch }, 'urn:x-cast:other');
  session.receive({ type: 'OTHER', event: 'ready', launch });
  f.report(session, 'ready', { launch: 'a-stale-launch-0000' });
  f.report(session, 'unrecognized');
  f.report(session, 'heartbeat', { playback: { channel: 21 } });
  f.report(session, 'playback', { playback: { channel: 21 } });
  f.report(session, 'packet', { packet: { type: 'REALSIGNAL_COMMAND', action: 'NEXT' } });
  assert.equal(f.transport.connected, false);
  assert.equal(f.states.length, 1);
  assert.equal(f.packets.length, 0);
  f.report(session, 'ready');
  f.report(session, 'ready');
  assert.equal(f.states.filter(state => state.connected).length, 1, 'a duplicate ready does not hand off twice');
});

test('carries screen playback identity and measured position unchanged to state and unwraps packets', () => {
  const f = fixture(), session = castSession();
  f.transport.connect(session);
  f.report(session, 'ready');
  for (const event of ['heartbeat', 'playback', 'packet']) {
    const playback = { channel: 21, programId: 'movie-1', sessionId: 'program-session', currentTime: 324.5, duration: 600, paused: false };
    const packet = { type: 'REALSIGNAL_CAST_OK', channel: 21, programId: 'movie-1', sessionId: 'program-session' };
    f.report(session, event, { playback, packet });
    assert.deepEqual(f.states.at(-1), {
      connected: true, active: true, message: 'Nest Hub connected.', normal: false,
      bridgeState: { channel: 21, program: { id: 'movie-1', sessionId: 'program-session' }, playback, nativePlayer: false }
    });
  }
  assert.deepEqual(f.packets, [{ type: 'REALSIGNAL_CAST_OK', channel: 21, programId: 'movie-1', sessionId: 'program-session' }]);
  f.report(session, 'packet', { packet: {} });
  assert.equal(f.packets.length, 1);
});

test('duplicate SDK events for the same session preserve the listener and launch identity', () => {
  const f = fixture(), session = castSession();
  f.transport.connect(session);
  const launch = session.sent[0].packet.launch;
  f.transport.connect(session);
  f.transport.connect(castSession('cast-session-one'));
  f.report(session, 'ready');
  f.transport.connect(session);
  assert.equal(session.added.length, 1);
  assert.equal(session.sent.length, 1);
  assert.equal(session.sent[0].packet.launch, launch);
  assert.equal(f.states.length, 2);
  assert.equal(f.allTimers.length, 1);
  assert.equal(f.transport.connected, true);
});

test('replacement sessions ignore retired listeners, timeouts and async HELLO failures', async () => {
  const f = fixture(), first = castSession(), second = castSession('cast-session-two');
  f.transport.connect(first);
  const oldListener = first.added[0].listener, oldTimer = f.allTimers[0].callback;
  f.transport.connect(second);
  assert.deepEqual(first.removed, first.added);
  assert.equal(first.ends.length, 0, 'replacing the SDK session does not end a different active session');
  assert.notEqual(first.sent[0].packet.launch, second.sent[0].packet.launch);
  oldListener(namespace, JSON.stringify({ type: 'REALSIGNAL_SCREEN_REPORT', event: 'ready', launch: first.sent[0].packet.launch }));
  oldTimer();
  first.sent[0].reject(new Error('old session vanished'));
  await flush();
  assert.equal(f.transport.active, true);
  assert.equal(f.transport.connected, false);
  assert.equal(second.ends.length, 0);
  f.report(second, 'ready', { launch: first.sent[0].packet.launch });
  assert.equal(f.transport.connected, false);
  f.report(second, 'ready');
  assert.equal(f.transport.connected, true);
});

test('the startup deadline restores local state and removes the captured listener', () => {
  const f = fixture(), session = castSession();
  f.transport.connect(session);
  assert.equal(f.allTimers[0].delay, 45000);
  f.allTimers[0].callback();
  assert.equal(f.transport.active, false);
  assert.equal(f.transport.connected, false);
  assert.equal(f.states.at(-1).active, false);
  assert.equal(f.states.at(-1).normal, false);
  assert.match(f.states.at(-1).message, /screen.*ready|screen.*connect/i);
  assert.deepEqual(session.removed, session.added);
  assert.equal(f.timers.size, 0);
  assert.deepEqual(session.ends, [true]);
});

test('a ready connection survives a throttled browser startup timer and has no heartbeat watchdog', () => {
  const f = fixture(), session = castSession();
  f.transport.connect(session);
  const delayedStartupTimer = f.allTimers[0].callback;
  f.report(session, 'ready');
  delayedStartupTimer();
  assert.equal(f.transport.connected, true);
  assert.equal(f.transport.active, true);
  assert.equal(f.timers.size, 0);
  assert.equal(session.ends.length, 0);
});

test('async HELLO and later packet rejection cleanly restore local state', async () => {
  for (const ready of [false, true]) {
    const f = fixture(), session = castSession();
    f.transport.connect(session);
    if (ready) {
      f.report(session, 'ready');
      assert.equal(f.transport.send({ type: 'REALSIGNAL_TUNE', channel: 21 }), true);
    }
    session.sent.at(-1).reject(new Error('link disconnected'));
    await flush();
    assert.equal(f.transport.active, false);
    assert.equal(f.transport.connected, false);
    assert.equal(f.states.at(-1).normal, false);
    assert.match(f.states.at(-1).message, /could not|lost|failed/i);
    assert.equal(f.transport.send({ type: 'REALSIGNAL_STATE' }), false);
    assert.deepEqual(session.removed, session.added);
    assert.equal(f.timers.size, 0);
    assert.deepEqual(session.ends, [true]);
  }
});

test('a pending old program send cannot fail or end a replacement session', async () => {
  const f = fixture(), first = castSession(), second = castSession('cast-session-two');
  f.transport.connect(first);
  f.report(first, 'ready');
  f.transport.send({ type: 'REALSIGNAL_TUNE', channel: 21 });
  const pending = first.sent.at(-1);
  f.transport.connect(second);
  f.report(second, 'ready');
  pending.reject(new Error('first sender gone'));
  await flush();
  assert.equal(f.transport.connected, true);
  assert.equal(second.ends.length, 0);
  assert.equal(f.states.at(-1).connected, true);
});

test('disconnect ends its captured SDK session once while ended only cleans external session loss', () => {
  for (const external of [false, true]) {
    const f = fixture(), session = castSession();
    f.transport.connect(session);
    f.report(session, 'ready');
    const lateListener = session.added[0].listener;
    if (external) f.transport.ended('The display ended casting.');
    else f.transport.disconnect('Casting ended here.');
    f.transport.disconnect();
    f.transport.ended();
    assert.equal(f.transport.active, false);
    assert.deepEqual(session.ends, external ? [] : [true]);
    assert.deepEqual(session.removed, session.added);
    assert.equal(f.states.at(-1).normal, true);
    assert.equal(f.states.at(-1).message, external ? 'The display ended casting.' : 'Casting ended here.');
    const before = f.states.length;
    lateListener(namespace, JSON.stringify({ type: 'REALSIGNAL_SCREEN_REPORT', launch: session.sent[0].packet.launch, event: 'ready' }));
    assert.equal(f.states.length, before);
  }
});

test('synchronous SDK failures and missing secure randomness leave no half-open transport', () => {
  for (const broken of ['crypto', 'id', 'listener', 'hello', 'end']) {
    const f = fixture(broken === 'crypto' ? { crypto: undefined } : {}), session = castSession();
    if (broken === 'id') session.getSessionId = () => { throw new Error('closed'); };
    if (broken === 'listener') session.addMessageListener = () => { throw new Error('closed'); };
    if (broken === 'hello') session.sendMessage = () => { throw new Error('closed'); };
    if (broken === 'end') {
      session.endSession = () => { throw new Error('already closed'); };
      f.transport.connect(session);
      assert.doesNotThrow(() => f.transport.disconnect());
    } else assert.equal(f.transport.connect(session), false, broken);
    assert.equal(f.transport.active, false, broken);
    assert.equal(f.timers.size, 0, broken);
    assert.equal(f.states.at(-1).connected, false, broken);
    assert.match(f.states.at(-1).message, /cast|screen|session|secure|connect/i, broken);
  }
});
