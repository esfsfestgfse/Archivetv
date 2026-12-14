const { isIPv4 } = require('node:net');
const tls = require('node:tls');

const PLATFORM = 'receiver-0';
const SENDER = 'sender-0';
const CONNECTION = 'urn:x-cast:com.google.cast.tp.connection';
const HEARTBEAT = 'urn:x-cast:com.google.cast.tp.heartbeat';
const RECEIVER = 'urn:x-cast:com.google.cast.receiver';
const MEDIA = 'urn:x-cast:com.google.cast.media';
const DASHCAST = 'urn:x-cast:com.madmod.dashcast';
const DASHCAST_APP = '84912283';
const SIGNAL_APP = 'A0A5CD01';
const SIGNAL = 'urn:x-cast:com.realsignal.dial';
const MEDIA_APP = 'CC1AD845';
const MAX_FRAME_SIZE = 1024 * 1024;

function varint(value) {
  const bytes = [];
  while (value >= 128) {
    bytes.push((value & 127) | 128);
    value >>>= 7;
  }
  bytes.push(value);
  return Buffer.from(bytes);
}

function stringField(id, value) {
  const bytes = Buffer.from(value);
  return Buffer.concat([Buffer.from([(id << 3) | 2]), varint(bytes.length), bytes]);
}

function encodeFrame(destination, namespace, data) {
  // CastMessage protocol version CASTV2_1_0 (field 1) and STRING payload (field 5).
  const protobuf = Buffer.concat([
    Buffer.from([8, 0]), stringField(2, SENDER), stringField(3, destination),
    stringField(4, namespace), Buffer.from([40, 0]), stringField(6, JSON.stringify(data)),
  ]);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(protobuf.length);
  return Buffer.concat([size, protobuf]);
}

function decodeMessage(protobuf) {
  let offset = 0;
  const fields = {};
  function readVarint() {
    let value = 0;
    for (let bits = 0; bits < 35 && offset < protobuf.length; bits += 7) {
      const byte = protobuf[offset++];
      value += (byte & 127) * 2 ** bits;
      if (byte < 128) return value;
    }
    throw new Error('Invalid Cast protobuf integer');
  }
  while (offset < protobuf.length) {
    const tag = readVarint();
    const field = tag >>> 3;
    const type = tag & 7;
    if (type === 0) {
      readVarint();
      continue;
    }
    if (type === 1 || type === 5) {
      offset += type === 1 ? 8 : 4;
    } else if (type === 2) {
      const length = readVarint();
      if (length > protobuf.length - offset) throw new Error('Truncated Cast protobuf field');
      if (field >= 2 && field <= 6) fields[field] = protobuf.toString('utf8', offset, offset + length);
      offset += length;
    } else {
      throw new Error('Unsupported Cast protobuf field');
    }
    if (offset > protobuf.length) throw new Error('Truncated Cast protobuf field');
  }
  // Some Cast namespaces use binary payloads. Only JSON commands are handled here.
  return fields[6] === undefined ? null : {
    source: fields[2], destination: fields[3], namespace: fields[4], data: JSON.parse(fields[6]),
  };
}

function isLocalAddress(host) {
  if (!isIPv4(host)) return false;
  const [first, second] = host.split('.').map(Number);
  return first === 10 || first === 127 ||
    (first === 172 && second >= 16 && second <= 31) || (first === 192 && second === 168);
}

function checkedUrl(value) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Cast URLs must use HTTP or HTTPS and contain no credentials');
  }
  return url.href;
}

function activeApp(status) {
  return status?.applications?.find(app => app && !app.isIdleScreen) ?? null;
}

function namespaceNames(app) {
  return app?.namespaces?.map(item => item.name) ?? [];
}

function receiverSummary(status) {
  const app = activeApp(status);
  return {
    appId: app?.appId ?? null,
    appName: app?.displayName ?? null,
    sessionId: app?.sessionId ?? null,
    transportId: app?.transportId ?? null,
    namespaces: namespaceNames(app),
    volume: { level: status?.volume?.level ?? null, muted: status?.volume?.muted ?? null },
  };
}

function mediaSummary(app, status) {
  return {
    appId: app?.appId ?? null,
    sessionId: app?.sessionId ?? null,
    mediaSessionId: status?.mediaSessionId ?? null,
    playerState: status?.playerState ?? 'IDLE',
    currentTime: status?.currentTime ?? null,
    duration: status?.media?.duration ?? null,
    idleReason: status?.idleReason ?? null,
    contentId: status?.media?.contentId ?? null,
    supportedMediaCommands: status?.supportedMediaCommands ?? null,
  };
}

async function withReceiver({ host, port = 8009, timeoutMs = 10000 }, operation) {
  if (!isLocalAddress(host)) throw new Error('Use the local IPv4 address of your Cast receiver');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid Cast receiver port');
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('Invalid Cast connection timeout');

  // Cast devices present their own certificates. This connection is scoped to an explicit LAN address.
  const socket = tls.connect({ host, port, rejectUnauthorized: false });
  let fail;
  const failure = new Promise((_resolve, reject) => { fail = reject; });
  const timeout = setTimeout(() => fail(new Error(`Cast request timed out after ${timeoutMs} ms`)), timeoutMs);
  let heartbeat;
  let buffer = Buffer.alloc(0);
  let requestId = 0;
  let pending;
  const listeners = new Map();
  const channels = new Set();

  function send(destination, namespace, data) {
    socket.write(encodeFrame(destination, namespace, data));
  }

  function connect(destination) {
    if (channels.has(destination)) return;
    channels.add(destination);
    send(destination, CONNECTION, { type: 'CONNECT', origin: {}, userAgent: 'Hub TV' });
  }

  function request(destination, namespace, data, responseType) {
    connect(destination);
    const id = ++requestId;
    return new Promise((resolve, reject) => {
      pending = { id, namespace, destination, command: data.type, appId: data.appId, responseType, resolve, reject };
      send(destination, namespace, { ...data, requestId: id });
    });
  }

  function onMessage(message) {
    if (!message?.data || ![SENDER, '*'].includes(message.destination)) return;
    const { source, namespace, data } = message;
    const listener = listeners.get(source + '\n' + namespace);
    if (listener) { try { listener(data); } catch (_) {} }
    if (namespace === HEARTBEAT && data.type === 'PING') {
      send(source, HEARTBEAT, { type: 'PONG' });
      return;
    }
    if (namespace === CONNECTION && data.type === 'CLOSE') {
      channels.delete(source);
      if (pending?.destination === source || [...listeners.keys()].some(key => key.startsWith(source + '\n'))) fail(new Error('Cast receiver closed the application channel'));
      return;
    }
    if (!pending || pending.id !== data.requestId || pending.namespace !== namespace ||
        pending.destination !== source) return;

    if (data.type === pending.responseType) {
      const result = pending;
      pending = undefined;
      result.resolve(data.status);
    } else if (data.type?.includes('ERROR') || data.type?.includes('FAILED') ||
               ['INVALID_REQUEST', 'INVALID_PLAYER_STATE', 'LOAD_CANCELLED'].includes(data.type)) {
      const result = pending;
      pending = undefined;
      const action = result.appId ? `${result.command} ${result.appId}` : result.command;
      const channel = namespace === RECEIVER ? 'receiver' : 'media';
      const detail = data.reason ? `${data.type}: ${data.reason}` : data.type;
      const error = new Error(`Cast receiver rejected ${action} on the ${channel} channel (${detail})`);
      result.reject(Object.assign(error, { responseType: data.type, reason: data.reason }));
    }
  }

  socket.on('data', chunk => {
    try {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 4) {
        const length = buffer.readUInt32BE();
        if (!length || length > MAX_FRAME_SIZE) throw new Error('Invalid Cast frame length');
        if (buffer.length < length + 4) return;
        const message = decodeMessage(buffer.subarray(4, length + 4));
        buffer = buffer.subarray(length + 4);
        onMessage(message);
      }
    } catch (error) {
      fail(error);
    }
  });
  socket.on('error', fail);
  socket.on('close', () => fail(new Error('Cast receiver closed the connection')));

  const connected = new Promise(resolve => socket.once('secureConnect', resolve));
  const client = {
    keepAlive() { clearTimeout(timeout); },
    subscribe(app, namespace, callback) { listeners.set(app.transportId + '\n' + namespace, callback); connect(app.transportId); },
    custom(app, namespace, data) {
      connect(app.transportId);
      return new Promise((resolve, reject) => socket.write(encodeFrame(app.transportId, namespace, data), error => error ? reject(error) : resolve()));
    },
    receiver(type, fields = {}) {
      return request(PLATFORM, RECEIVER, { type, ...fields }, 'RECEIVER_STATUS');
    },
    media(app, type, fields = {}) {
      return request(app.transportId, MEDIA, { type, ...fields, sessionId: app.sessionId }, 'MEDIA_STATUS');
    },
    writeDashboard(app, data) {
      connect(app.transportId);
      const message = { ...data, sessionId: app.sessionId, requestId: ++requestId };
      return new Promise((resolve, reject) => {
        socket.write(encodeFrame(app.transportId, DASHCAST, message), error => error ? reject(error) : resolve());
      });
    },
  };
  try {
    await Promise.race([connected, failure]);
    heartbeat = setInterval(() => send(PLATFORM, HEARTBEAT, { type: 'PING' }), 5000);
    return await Promise.race([operation(client), failure]);
  } finally {
    clearTimeout(timeout);
    clearInterval(heartbeat);
    socket.destroy();
  }
}

async function launchApp(client, status, id, namespace, fresh = false) {
  const running = activeApp(status);
  if (running?.appId === id && (fresh || !namespaceNames(running).includes(namespace))) {
    await client.receiver('STOP', { sessionId: running.sessionId });
  } else if (running?.appId === id && running.transportId) {
    return running;
  }

  let launchStatus;
  try {
    launchStatus = await client.receiver('LAUNCH', { appId: id });
  } catch (error) {
    if (error.responseType !== 'LAUNCH_ERROR' || error.reason !== 'CANCELLED') throw error;
    launchStatus = await client.receiver('LAUNCH', { appId: id });
  }
  const changed = activeApp(launchStatus);
  if (changed?.appId === id && changed.transportId && namespaceNames(changed).includes(namespace)) return changed;

  const ready = activeApp(await client.receiver('GET_STATUS'));
  if (ready?.appId === id && ready.transportId && namespaceNames(ready).includes(namespace)) return ready;
  throw new Error(`Cast app ${id} did not expose the requested channel`);
}

async function getReceiverStatus(options) {
  return withReceiver(options, async client => receiverSummary(await client.receiver('GET_STATUS')));
}

async function getMediaStatus(options) {
  return withReceiver(options, async client => {
    const app = activeApp(await client.receiver('GET_STATUS'));
    if (!app?.transportId || !namespaceNames(app).includes(MEDIA)) return mediaSummary(app);
    const status = await client.media(app, 'GET_STATUS');
    return mediaSummary(app, status?.[0]);
  });
}

async function launchDashboard({ url, force = true, timeoutMs = 20000, ...options }) {
  const address = checkedUrl(url);
  if (typeof force !== 'boolean') throw new Error('DashCast force setting must be a boolean');
  return withReceiver({ ...options, timeoutMs }, async client => {
    const status = await client.receiver('GET_STATUS');
    const app = await launchApp(client, status, DASHCAST_APP, DASHCAST, force);
    await client.writeDashboard(app, { url: address, force, reload: false, reload_time: 0 });
    return { appId: app.appId, sessionId: app.sessionId, transportId: app.transportId, url: address, force };
  });
}

async function openSignalReceiver({ launch, onMessage, onClose, timeoutMs = 20000, ...options }) {
  let finish, resolveReady, rejectReady, receiver, opened = false, intentional = false;
  const done = new Promise(resolve => { finish = resolve; });
  const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  withReceiver({ ...options, timeoutMs }, async client => {
    const app = await launchApp(client, await client.receiver('GET_STATUS'), SIGNAL_APP, SIGNAL, true);
    receiver = { appId: app.appId, sessionId: app.sessionId };
    client.subscribe(app, SIGNAL, data => onMessage?.(data));
    await client.custom(app, SIGNAL, { type: 'REALSIGNAL_COMPANION_HELLO', launch });
    client.keepAlive();
    const link = { appId: app.appId, sessionId: app.sessionId,
      send: packet => client.custom(app, SIGNAL, packet),
      close() { intentional = true; finish(); },
    };
    opened = true; resolveReady(link); await done;
  }).catch(error => { finish(); if (!opened) rejectReady(error); else if (!intentional) onClose?.(error, receiver); });
  return ready;
}

async function setReceiverVolume({ level, muted, ...options }) {
  if (level === undefined && muted === undefined) throw new Error('Provide a volume level or mute setting');
  if (level !== undefined && (!Number.isFinite(level) || level < 0 || level > 1)) {
    throw new Error('Volume level must be between 0 and 1');
  }
  if (muted !== undefined && typeof muted !== 'boolean') throw new Error('Muted must be a boolean');
  return withReceiver(options, async client => {
    const status = await client.receiver('SET_VOLUME', { volume: { level, muted } });
    return receiverSummary(status);
  });
}

async function stopReceiver({ expectedSessionId, expectedMediaSessionId, ...options }) {
  return withReceiver(options, async client => {
    const app = activeApp(await client.receiver('GET_STATUS'));
    if (!app?.sessionId || (expectedSessionId !== undefined && app.sessionId !== expectedSessionId)) {
      return { stopped: false, appId: app?.appId ?? null };
    }
    if (expectedMediaSessionId != null) {
      if (!namespaceNames(app).includes(MEDIA)) return { stopped: false, appId: app.appId };
      const status = await client.media(app, 'GET_STATUS');
      if (status?.[0]?.mediaSessionId !== expectedMediaSessionId) return { stopped: false, appId: app.appId };
      await client.media(app, 'STOP', { mediaSessionId: expectedMediaSessionId });
      return { stopped: true, appId: app.appId };
    }
    await client.receiver('STOP', { sessionId: app.sessionId });
    return { stopped: true, appId: app.appId };
  });
}

async function playMedia({ media, startTime = 0, timeoutMs = 20000, ...options }) {
  if (typeof media?.contentType !== 'string' || !media.contentType) throw new Error('Provide a media content type');
  if (!Number.isFinite(startTime) || startTime < 0) throw new Error('Invalid media start time');
  const metadata = { metadataType: 0, title: media.title };
  if (media.poster) metadata.images = [{ url: checkedUrl(media.poster) }];
  const item = {
    contentId: checkedUrl(media.url), contentType: media.contentType,
    streamType: media.live ? 'LIVE' : 'BUFFERED', metadata,
  };
  return withReceiver({ ...options, timeoutMs }, async client => {
    const status = await client.receiver('GET_STATUS');
    const app = await launchApp(client, status, MEDIA_APP, MEDIA);
    const statuses = await client.media(app, 'LOAD', { autoplay: true, currentTime: startTime, media: item });
    const loaded = statuses?.[0];
    if (loaded?.playerState === 'IDLE' && ['ERROR', 'CANCELLED', 'INTERRUPTED'].includes(loaded.idleReason)) {
      throw new Error(`Cast receiver could not load the media (${loaded.idleReason})`);
    }
    if (loaded?.mediaSessionId == null) throw new Error('Cast receiver reported no media session after loading');
    return mediaSummary(app, loaded);
  });
}

async function mediaCommand({ action, value, expectedSessionId, expectedMediaSessionId, ...options }) {
  const command = new Map([['play', 'PLAY'], ['pause', 'PAUSE'], ['seek', 'SEEK'], ['stop', 'STOP']]).get(action);
  if (!command) throw new Error('Unsupported media action');
  if (action === 'seek' && (!Number.isFinite(value) || value < 0)) throw new Error('Invalid seek position');
  return withReceiver(options, async client => {
    const app = activeApp(await client.receiver('GET_STATUS'));
    if (!app?.transportId || !namespaceNames(app).includes(MEDIA)) throw new Error('No active Cast media app');
    if (expectedSessionId != null && app.sessionId !== expectedSessionId) throw new Error('The Cast receiver session was replaced');
    const status = await client.media(app, 'GET_STATUS');
    const mediaSessionId = status?.[0]?.mediaSessionId;
    if (mediaSessionId == null) throw new Error('No active Cast media session');
    if (expectedMediaSessionId != null && mediaSessionId !== expectedMediaSessionId) throw new Error('The Cast media session was replaced');
    const fields = action === 'seek' ? { mediaSessionId, currentTime: value } : { mediaSessionId };
    const updated = await client.media(app, command, fields);
    return mediaSummary(app, updated?.[0]);
  });
}

module.exports = { getReceiverStatus, getMediaStatus, launchDashboard, openSignalReceiver, setReceiverVolume, stopReceiver, playMedia, mediaCommand };
