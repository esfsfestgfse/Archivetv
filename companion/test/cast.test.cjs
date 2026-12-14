const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const tls = require('node:tls');
const { test } = require('node:test');
const {
  getReceiverStatus, getMediaStatus, launchDashboard, setReceiverVolume, stopReceiver,
  playMedia, mediaCommand, openSignalReceiver,
} = require('../lib/cast.cjs');

const receiver = 'urn:x-cast:com.google.cast.receiver';
const heartbeat = 'urn:x-cast:com.google.cast.tp.heartbeat';
const connection = 'urn:x-cast:com.google.cast.tp.connection';
const dashboard = 'urn:x-cast:com.madmod.dashcast';
const media = 'urn:x-cast:com.google.cast.media';
const signal = 'urn:x-cast:com.realsignal.dial';
const target = { host: '192.168.1.99', timeoutMs: 120 };
const app = (appId, transportId, namespaces = []) => ({
  appId, transportId, displayName: appId, sessionId: transportId + '-session',
  namespaces: namespaces.map(name => ({ name })),
});

// Hand-built CastMessage fixture with the five required header fields and JSON.
function fromReceiver(namespace, message, source = 'receiver-0') {
  const bytes = Buffer.from(JSON.stringify(message));
  const length = bytes.length < 128
    ? [bytes.length] : [0x80 | (bytes.length & 0x7f), bytes.length >>> 7];
  const header = Buffer.from([8, 0, 18, source.length, ...Buffer.from(source),
    26, 8, ...Buffer.from('sender-0'), 34, namespace.length, ...Buffer.from(namespace),
    40, 0, 50, ...length]);
  const packet = Buffer.alloc(4);
  packet.writeUInt32BE(header.length + bytes.length);
  return Buffer.concat([packet, header, bytes]);
}

function readSenderFrame(frame) {
  assert.equal(frame.readUInt32BE(), frame.length - 4);
  assert.deepEqual([...frame.subarray(4, 6)], [8, 0]);
  const fields = {};
  let offset = 6;
  const readVarint = () => {
    let value = 0;
    let shift = 0;
    let octet;
    do {
      octet = frame[offset++];
      value |= (octet & 127) << shift;
      shift += 7;
    } while (octet & 128);
    return value;
  };
  while (offset < frame.length) {
    const tag = frame[offset++];
    const size = readVarint();
    if (tag === 40) {
      assert.equal(size, 0);
      continue;
    }
    fields[tag] = frame.toString('utf8', offset, offset + size);
    offset += size;
  }
  return { from: fields[18], to: fields[26], namespace: fields[34], data: JSON.parse(fields[50]) };
}

function simulateReceiver(t, react) {
  const socket = new EventEmitter();
  socket.destroy = () => { socket.destroyed = true; };
  const sent = [];
  const reply = (namespace, data, source) => socket.emit('data', fromReceiver(namespace, data, source));
  socket.write = (frame, callback) => {
    const message = readSenderFrame(frame);
    assert.equal(message.from, 'sender-0');
    sent.push(message);
    queueMicrotask(() => {
      if (socket.destroyed) return;
      react(message, reply, socket);
      callback?.();
    });
    return true;
  };
  t.mock.method(tls, 'connect', options => {
    assert.deepEqual(options, { host: target.host, port: 8009, rejectUnauthorized: false });
    queueMicrotask(() => socket.emit('secureConnect'));
    return socket;
  });
  return { sent, socket };
}

function status(requestId, applications = [], volume = { level: 0.35, muted: false }) {
  return { type: 'RECEIVER_STATUS', requestId, status: { applications, volume } };
}

test('decodes a split Cast frame followed by a coalesced frame and replies to heartbeat', async t => {
  const { sent, socket } = simulateReceiver(t, ({ data }, _reply, client) => {
    if (data.type !== 'GET_STATUS') return;
    const ping = fromReceiver(heartbeat, { type: 'PING' });
    const message = fromReceiver(receiver, status(data.requestId, [app('AB12', 'web', [media])]));
    client.emit('data', ping.subarray(0, 2));
    client.emit('data', ping.subarray(2, 40));
    client.emit('data', Buffer.concat([ping.subarray(40), message.subarray(0, 10)]));
    client.emit('data', message.subarray(10));
  });
  assert.deepEqual(await getReceiverStatus(target), {
    appId: 'AB12', appName: 'AB12', sessionId: 'web-session', transportId: 'web',
    namespaces: [media], volume: { level: 0.35, muted: false },
  });
  assert.deepEqual(sent.map(({ to, namespace, data }) => [to, namespace, data.type]), [
    ['receiver-0', connection, 'CONNECT'], ['receiver-0', receiver, 'GET_STATUS'],
    ['receiver-0', heartbeat, 'PONG'],
  ]);
  assert.equal(socket.destroyed, true);
});

test('refreshes an existing redirected DashCast session before sending the dashboard URL', async t => {
  const { sent, socket } = simulateReceiver(t, ({ data }, reply) => {
    if (data.type === 'GET_STATUS') reply(receiver, status(data.requestId, [app('84912283', 'old')]));
    if (data.type === 'STOP') reply(receiver, status(data.requestId));
    if (data.type === 'LAUNCH') reply(receiver, status(data.requestId, [app('84912283', 'new', [dashboard])]));
  });
  const url = 'http://192.168.1.10:8765/';
  assert.deepEqual(await launchDashboard({ ...target, url }), {
    appId: '84912283', sessionId: 'new-session', transportId: 'new', url, force: true,
  });
  assert.deepEqual(sent.map(item => item.data.type), [
    'CONNECT', 'GET_STATUS', 'STOP', 'LAUNCH', 'CONNECT', undefined,
  ]);
  assert.equal(sent[2].data.sessionId, 'old-session');
  assert.equal(sent[3].data.appId, '84912283');
  assert.equal(sent[4].to, 'new');
  assert.deepEqual(sent[5], {
    from: 'sender-0', to: 'new', namespace: dashboard,
    data: { url, force: true, reload: false, reload_time: 0, sessionId: 'new-session', requestId: 4 },
  });
  assert.equal(socket.destroyed, true);
});

test('sets the receiver volume to zero without stopping the active app', async t => {
  const live = app('AB12', 'live', [media]);
  const { sent } = simulateReceiver(t, ({ data }, reply) => {
    if (data.type === 'SET_VOLUME') reply(receiver, status(data.requestId, [live], { level: 0, muted: false }));
  });
  const result = await setReceiverVolume({ ...target, level: 0, muted: false });
  assert.deepEqual(result.volume, { level: 0, muted: false });
  assert.deepEqual(sent.map(item => item.data.type), ['CONNECT', 'SET_VOLUME']);
  assert.deepEqual(sent[1].data.volume, { level: 0, muted: false });
});

test('returns an idle stop result without a STOP command', async t => {
  const { sent } = simulateReceiver(t, ({ data }, reply) => {
    if (data.type === 'GET_STATUS') reply(receiver, status(data.requestId));
  });
  assert.deepEqual(await stopReceiver(target), { stopped: false, appId: null });
  assert.deepEqual(sent.map(item => item.data.type), ['CONNECT', 'GET_STATUS']);
});

test('leaves a replacement Cast session running when the expected session differs', async t => {
  const { sent, socket } = simulateReceiver(t, ({ data }, reply) => {
    if (data.type === 'GET_STATUS') reply(receiver, status(data.requestId, [app('CC1AD845', 'replacement')]));
    if (data.type === 'STOP') reply(receiver, status(data.requestId));
  });
  assert.deepEqual(await stopReceiver({ ...target, expectedSessionId: 'previous-session' }),
    { stopped: false, appId: 'CC1AD845' });
  assert.deepEqual(sent.map(item => item.data.type), ['CONNECT', 'GET_STATUS']);
  assert.equal(socket.destroyed, true);
});

test('stops the matching expected Cast session by its session ID', async t => {
  const { sent } = simulateReceiver(t, ({ data }, reply) => {
    if (data.type === 'GET_STATUS') reply(receiver, status(data.requestId, [app('84912283', 'owner')]));
    if (data.type === 'STOP') reply(receiver, status(data.requestId));
  });
  assert.deepEqual(await stopReceiver({ ...target, expectedSessionId: 'owner-session' }),
    { stopped: true, appId: '84912283' });
  assert.deepEqual(sent.map(item => item.data.type), ['CONNECT', 'GET_STATUS', 'STOP']);
  assert.equal(sent.at(-1).data.sessionId, 'owner-session');
});

test('resolves a LOAD from Cast media status and preserves direct media metadata', async t => {
  const { sent } = simulateReceiver(t, ({ data }, reply) => {
    if (data.type === 'GET_STATUS') reply(receiver, status(data.requestId));
    if (data.type === 'LAUNCH') reply(receiver, status(data.requestId, [app('CC1AD845', 'player', [media])]));
    if (data.type === 'LOAD') reply(media, {
      type: 'MEDIA_STATUS', requestId: data.requestId, status: [{
        mediaSessionId: 61, playerState: 'BUFFERING', currentTime: 5,
        media: { duration: 100, contentId: data.media.contentId }, supportedMediaCommands: 3,
      }],
    }, 'player');
  });
  const url = 'http://192.168.1.10/media.mp4';
  const poster = 'http://192.168.1.10/cover.jpg';
  assert.deepEqual(await playMedia({ ...target, media: { url, contentType: 'video/mp4', title: 'Show', poster }, startTime: 5 }), {
    appId: 'CC1AD845', sessionId: 'player-session', mediaSessionId: 61, playerState: 'BUFFERING', currentTime: 5,
    duration: 100, idleReason: null, contentId: url, supportedMediaCommands: 3,
  });
  assert.deepEqual(sent.at(-1), {
    from: 'sender-0', to: 'player', namespace: media,
    data: { type: 'LOAD', autoplay: true, currentTime: 5, sessionId: 'player-session', requestId: 3,
      media: { contentId: url, contentType: 'video/mp4', streamType: 'BUFFERED',
        metadata: { metadataType: 0, title: 'Show', images: [{ url: poster }] } } },
  });
});

test('queries the active media channel and returns duration and idle reason from the receiver', async t => {
  const { sent } = simulateReceiver(t, ({ namespace, data }, reply) => {
    if (namespace === receiver && data.type === 'GET_STATUS') {
      reply(receiver, status(data.requestId, [app('CC1AD845', 'player', [media])]));
    }
    if (namespace === media && data.type === 'GET_STATUS') reply(media, {
      type: 'MEDIA_STATUS', requestId: data.requestId,
      status: [{ mediaSessionId: 32, playerState: 'IDLE', idleReason: 'FINISHED', currentTime: 23,
        media: { duration: 23, contentId: 'movie' }, supportedMediaCommands: 0 }],
    }, 'player');
  });
  assert.deepEqual(await getMediaStatus(target), {
    appId: 'CC1AD845', sessionId: 'player-session', mediaSessionId: 32, playerState: 'IDLE', currentTime: 23,
    duration: 23, idleReason: 'FINISHED', contentId: 'movie', supportedMediaCommands: 0,
  });
  assert.deepEqual(sent.map(({ to, namespace, data }) => [to, namespace, data.type]), [
    ['receiver-0', connection, 'CONNECT'], ['receiver-0', receiver, 'GET_STATUS'],
    ['player', connection, 'CONNECT'], ['player', media, 'GET_STATUS'],
  ]);
});

test('reports an idle media app when its status list is empty', async t => {
  simulateReceiver(t, ({ namespace, data }, reply) => {
    if (namespace === receiver && data.type === 'GET_STATUS') {
      reply(receiver, status(data.requestId, [app('CC1AD845', 'player', [media])]));
    }
    if (namespace === media && data.type === 'GET_STATUS') {
      reply(media, { type: 'MEDIA_STATUS', requestId: data.requestId, status: [] }, 'player');
    }
  });
  assert.deepEqual(await getMediaStatus(target), {
    appId: 'CC1AD845', sessionId: 'player-session', mediaSessionId: null, playerState: 'IDLE',
    currentTime: null, duration: null, idleReason: null, contentId: null, supportedMediaCommands: null,
  });
});

test('does not send media commands to an app without a media channel', async t => {
  const { sent } = simulateReceiver(t, ({ data }, reply) => {
    if (data.type === 'GET_STATUS') {
      reply(receiver, status(data.requestId, [app('84912283', 'dashboard', [dashboard])]));
    }
  });
  const result = await getMediaStatus(target);
  assert.equal(result.appId, '84912283');
  assert.equal(result.playerState, 'IDLE');
  assert.equal(result.mediaSessionId, null);
  assert.deepEqual(sent.map(item => item.data.type), ['CONNECT', 'GET_STATUS']);
});

for (const [name, response, error] of [
  ['explicit failure', { type: 'LOAD_FAILED' }, /LOAD on the media channel.*LOAD_FAILED/],
  ['empty status', { type: 'MEDIA_STATUS', status: [] }, /no media session/i],
  ['idle error', { type: 'MEDIA_STATUS', status: [{ mediaSessionId: 9, playerState: 'IDLE', idleReason: 'ERROR' }] }, /ERROR/],
  ['idle cancellation', { type: 'MEDIA_STATUS', status: [{ mediaSessionId: 9, playerState: 'IDLE', idleReason: 'CANCELLED' }] }, /CANCELLED/],
]) {
  test(`rejects a media LOAD with ${name}`, async t => {
    const { socket } = simulateReceiver(t, ({ data }, reply) => {
      if (data.type === 'GET_STATUS') reply(receiver, status(data.requestId, [app('CC1AD845', 'player', [media])]));
      if (data.type === 'LOAD') reply(media, { ...response, requestId: data.requestId }, 'player');
    });
    await assert.rejects(playMedia({ ...target, media: { url: 'https://example.com/clip.mp4', contentType: 'video/mp4' } }), error);
    assert.equal(socket.destroyed, true);
  });
}

test('seeks the active media session after querying its current id', async t => {
  const { sent } = simulateReceiver(t, ({ namespace, data }, reply) => {
    if (namespace === receiver && data.type === 'GET_STATUS') {
      reply(receiver, status(data.requestId, [app('CC1AD845', 'player', [media])]));
    }
    if (namespace === media) reply(media, {
      type: 'MEDIA_STATUS', requestId: data.requestId,
      status: [{ mediaSessionId: 61, playerState: 'PAUSED', currentTime: data.currentTime ?? 5 }],
    }, 'player');
  });
  const result = await mediaCommand({ ...target, action: 'seek', value: 10 });
  assert.equal(result.currentTime, 10);
  assert.deepEqual(sent.at(-1).data, {
    type: 'SEEK', sessionId: 'player-session', mediaSessionId: 61, currentTime: 10, requestId: 3,
  });
});

test('reports receiver launch rejection and closes the connection', async t => {
  const { socket } = simulateReceiver(t, ({ data }, reply) => {
    if (data.type === 'GET_STATUS') reply(receiver, status(data.requestId));
    if (data.type === 'LAUNCH') reply(receiver, { type: 'LAUNCH_ERROR', requestId: data.requestId, reason: 'APP_NOT_FOUND' });
  });
  await assert.rejects(launchDashboard({ ...target, url: 'http://192.168.1.10/' }),
    /LAUNCH 84912283 on the receiver channel.*LAUNCH_ERROR: APP_NOT_FOUND/);
  assert.equal(socket.destroyed, true);
});

test('native disconnect stops only its exact media session', async t => {
  const { sent } = simulateReceiver(t, ({ namespace, data }, reply) => {
    if (namespace === receiver && data.type === 'GET_STATUS') reply(receiver, status(data.requestId, [app('CC1AD845', 'player', [media])]));
    if (namespace === media) reply(media, {type:'MEDIA_STATUS',requestId:data.requestId,status:[{mediaSessionId:61,playerState:'PLAYING'}]}, 'player');
  });
  await stopReceiver({...target,expectedSessionId:'player-session',expectedMediaSessionId:61});
  assert.equal(sent.filter(x=>x.namespace===receiver&&x.data.type==='STOP').length,0);
  assert.equal(sent.at(-1).namespace,media);
  assert.equal(sent.at(-1).data.mediaSessionId,61);
});

test('native controls reject a replaced media session without sending pause', async t => {
  const { sent } = simulateReceiver(t, ({ namespace, data }, reply) => {
    if (namespace === receiver && data.type === 'GET_STATUS') reply(receiver, status(data.requestId, [app('CC1AD845', 'player', [media])]));
    if (namespace === media) reply(media, {type:'MEDIA_STATUS',requestId:data.requestId,status:[{mediaSessionId:62,playerState:'PLAYING'}]}, 'player');
  });
  await assert.rejects(mediaCommand({...target,action:'pause',expectedSessionId:'player-session',expectedMediaSessionId:61}),/replaced/);
  assert.equal(sent.filter(x=>x.data.type==='PAUSE').length,0);
});

test('retries a cancelled receiver launch once and sends LOAD only after the app replies', async t => {
  let launches = 0;
  const { sent } = simulateReceiver(t, ({ data }, reply) => {
    if (data.type === 'GET_STATUS') reply(receiver, status(data.requestId, [app('84912283', 'dashboard', [dashboard])]));
    if (data.type === 'LAUNCH' && ++launches === 1) {
      reply(receiver, { type: 'LAUNCH_ERROR', requestId: data.requestId, reason: 'CANCELLED' });
    } else if (data.type === 'LAUNCH') {
      reply(receiver, status(data.requestId, [app('CC1AD845', 'player', [media])]));
    }
    if (data.type === 'LOAD') reply(media, {
      type: 'MEDIA_STATUS', requestId: data.requestId, status: [{ mediaSessionId: 9, playerState: 'PLAYING' }],
    }, 'player');
  });
  const result = await playMedia({ ...target, media: { url: 'https://example.com/clip.mp4', contentType: 'video/mp4' } });
  assert.equal(result.playerState, 'PLAYING');
  assert.deepEqual(sent.map(item => item.data.type), ['CONNECT', 'GET_STATUS', 'LAUNCH', 'LAUNCH', 'CONNECT', 'LOAD']);
});

test('reports a repeatedly cancelled app launch without sending LOAD or retrying indefinitely', async t => {
  const { sent, socket } = simulateReceiver(t, ({ data }, reply) => {
    if (data.type === 'GET_STATUS') reply(receiver, status(data.requestId));
    if (data.type === 'LAUNCH') reply(receiver, { type: 'LAUNCH_ERROR', requestId: data.requestId, reason: 'CANCELLED' });
  });
  await assert.rejects(playMedia({ ...target, media: { url: 'https://example.com/clip.mp4', contentType: 'video/mp4' } }),
    /LAUNCH CC1AD845 on the receiver channel.*LAUNCH_ERROR: CANCELLED/);
  assert.deepEqual(sent.map(item => item.data.type), ['CONNECT', 'GET_STATUS', 'LAUNCH', 'LAUNCH']);
  assert.equal(socket.destroyed, true);
});

test('times out without a matching reply and closes the connection', async t => {
  const { socket } = simulateReceiver(t, ({ data }, reply) => {
    if (data.type === 'GET_STATUS') reply(receiver, status(data.requestId + 1));
  });
  await assert.rejects(getReceiverStatus({ ...target, timeoutMs: 20 }), /timed out/i);
  assert.equal(socket.destroyed, true);
});

test('rejects non-local endpoints before opening a connection', async t => {
  const connect = t.mock.method(tls, 'connect', () => assert.fail('Network connection attempted'));
  await assert.rejects(getReceiverStatus({ host: '8.8.8.8' }), /local/i);
  assert.equal(connect.mock.callCount(), 0);
});

test('registered receiver keeps the custom channel open and rejects foreign reports',async t=>{
 const reports=[];
 const {sent,socket}=simulateReceiver(t,({namespace,data},reply)=>{
  if(namespace===receiver&&data.type==='GET_STATUS')reply(receiver,status(data.requestId));
  if(namespace===receiver&&data.type==='LAUNCH')reply(receiver,status(data.requestId,[app('A0A5CD01','signal',[signal])]));
  if(namespace===signal&&data.type==='REALSIGNAL_COMPANION_HELLO'){
   reply(signal,{type:'REALSIGNAL_SCREEN_REPORT',event:'ready'},'foreign');
   reply(signal,{type:'REALSIGNAL_SCREEN_REPORT',event:'ready'},'signal');
  }
 });
 const link=await openSignalReceiver({...target,launch:'launch-1',onMessage:p=>reports.push(p)});t.after(()=>link.close());
 assert.equal(link.appId,'A0A5CD01');assert.equal(socket.destroyed,undefined);assert.equal(reports.length,1);
 await link.send({type:'REALSIGNAL_GUIDE',open:true,items:[{num:999,name:'Last channel'}]});
 assert.equal(sent.at(-1).namespace,signal);assert.equal(sent.at(-1).data.items[0].num,999);
 assert.equal(sent.find(p=>p.data.type==='REALSIGNAL_COMPANION_HELLO').data.launch,'launch-1');
 link.close();await new Promise(r=>setImmediate(r));assert.equal(socket.destroyed,true);
});
