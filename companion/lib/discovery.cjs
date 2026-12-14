const dgram = require('node:dgram');
const { isIPv4 } = require('node:net');

const SERVICE = ['_googlecast', '_tcp', 'local'];
const MULTICAST_ADDRESS = '224.0.0.251';
const MDNS_PORT = 5353;
const MAX_RECORDS = 4096;
const A = 1;
const PTR = 12;
const TXT = 16;
const SRV = 33;

function isPrivateAddress(address) {
  if (!isIPv4(address)) return false;
  const [first, second] = address.split('.').map(Number);
  return first === 10 || (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168);
}

function readName(packet, offset, limit = packet.length) {
  const labels = [];
  const pointers = new Set();
  let end;
  let wireLength = 1;
  while (offset < limit) {
    const size = packet[offset];
    if (size === 0) return { labels, end: end ?? offset + 1 };
    if ((size & 0xc0) === 0xc0) {
      if (offset + 1 >= limit) throw new Error('Truncated DNS pointer');
      const target = (size & 0x3f) * 256 + packet[offset + 1];
      if (target < 12 || target >= offset || pointers.has(target)) throw new Error('Invalid DNS pointer');
      pointers.add(target);
      end ??= offset + 2;
      offset = target;
      limit = packet.length;
      continue;
    }
    wireLength += size + 1;
    if (size > 63 || wireLength > 255 || offset + size + 1 > limit) throw new Error('Invalid DNS label');
    labels.push(packet.toString('utf8', offset + 1, offset + size + 1));
    offset += size + 1;
  }
  throw new Error('Truncated DNS name');
}

function readText(packet, offset, end) {
  const fields = Object.create(null);
  while (offset < end) {
    const length = packet[offset++];
    if (offset + length > end) throw new Error('Truncated DNS TXT field');
    const field = packet.toString('utf8', offset, offset + length);
    const equals = field.indexOf('=');
    if (equals > 0) fields[field.slice(0, equals).toLowerCase()] = field.slice(equals + 1);
    offset += length;
  }
  return fields;
}

function readRecordData(packet, offset, end, type) {
  if (type === A) {
    if (end - offset !== 4) throw new Error('Invalid IPv4 record length');
    return [...packet.subarray(offset, end)].join('.');
  }
  if (type === TXT) return readText(packet, offset, end);
  if (type === PTR || type === SRV) {
    const name = readName(packet, type === SRV ? offset + 6 : offset, end);
    if (name.end !== end) throw new Error('Invalid DNS record length');
    if (type === PTR) return name.labels;
    return { target: name.labels, port: packet.readUInt16BE(offset + 4) };
  }
}

function parseDnsRecords(packet) {
  if (!Buffer.isBuffer(packet) || packet.length < 12 || !(packet.readUInt16BE(2) & 0x8000)) return [];
  const answerCount = packet.readUInt16BE(6) + packet.readUInt16BE(8) + packet.readUInt16BE(10);
  if (answerCount > MAX_RECORDS) return [];
  try {
    let offset = 12;
    const questionCount = packet.readUInt16BE(4);
    for (let index = 0; index < questionCount; index++) {
      offset = readName(packet, offset).end + 4;
      if (offset > packet.length) throw new Error('Truncated DNS question');
    }
    const records = [];
    for (let index = 0; index < answerCount; index++) {
      const { labels, end } = readName(packet, offset);
      if (end + 10 > packet.length) throw new Error('Truncated DNS record');
      const type = packet.readUInt16BE(end);
      const recordClass = packet.readUInt16BE(end + 2) & 0x7fff;
      const ttl = packet.readUInt32BE(end + 4);
      offset = end + 10 + packet.readUInt16BE(end + 8);
      if (offset > packet.length) throw new Error('Truncated DNS record data');
      const data = recordClass === 1 ? readRecordData(packet, end + 10, offset, type) : undefined;
      if (data !== undefined) records.push({ labels, type, ttl, data });
    }
    return records;
  } catch {
    // Ignore malformed packets without losing records from other replies.
    return [];
  }
}

function nameKey(labels) {
  return JSON.stringify(labels.map(label => label.toLowerCase()));
}

function isCastInstance(labels) {
  return labels.length === SERVICE.length + 1 && labels[0].toLowerCase() !== '_sub' &&
    SERVICE.every((label, index) => labels[index + 1].toLowerCase() === label);
}

function rememberRecord(records, record) {
  const suffix = record.type === A ? record.data : '';
  const key = [record.type, nameKey(record.labels), suffix].join('|');
  if (record.ttl === 0) records.delete(key);
  else if (records.size < MAX_RECORDS || records.has(key)) records.set(key, record);
}

function collectCastDevices(records) {
  const current = new Map();
  for (const record of records) rememberRecord(current, record);
  const addresses = new Map();
  const metadata = new Map();
  for (const { labels, type, data } of current.values()) {
    if (type === A && isPrivateAddress(data)) {
      const host = nameKey(labels);
      if (!addresses.has(host)) addresses.set(host, []);
      addresses.get(host).push(data);
    } else if (type === TXT && isCastInstance(labels)) {
      metadata.set(nameKey(labels), data);
    }
  }

  const devices = new Map();
  for (const { labels, type, data } of current.values()) {
    if (type !== SRV || !data.port || !isCastInstance(labels)) continue;
    const txt = metadata.get(nameKey(labels));
    if (txt?.md?.trim().toLowerCase() === 'google cast group') continue;
    const name = txt?.fn?.trim() || labels[0];
    const model = txt?.md?.trim() || 'Google Cast';
    for (const address of addresses.get(nameKey(data.target)) ?? []) {
      const key = `${address}:${data.port}`;
      if (!devices.has(key)) devices.set(key, { name, model, address, port: data.port });
    }
  }
  return [...devices.values()].sort((a, b) => a.name.localeCompare(b.name) ||
    a.address.localeCompare(b.address) || a.port - b.port);
}

function makeQuery(wantsUnicastResponse) {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(1, 4);
  const labels = SERVICE.map(label => Buffer.concat([Buffer.from([label.length]), Buffer.from(label)]));
  return Buffer.concat([header, ...labels, Buffer.from([0, 0, PTR, wantsUnicastResponse ? 0x80 : 0, 1])]);
}

function closeSocket(socket) {
  try { socket?.close(); } catch { /* The socket may not have bound. */ }
}

async function discoverCastDevices({ localAddress, timeoutMs = 2200 } = {}) {
  if (!isPrivateAddress(localAddress)) throw new Error('Cast discovery requires the PC’s private IPv4 address');
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 10000) {
    throw new Error('Cast discovery timeout must be between 1 and 10000 ms');
  }

  return new Promise((resolve, reject) => {
    const records = new Map();
    const paths = [
      { port: 0, bindAddress: localAddress, query: makeQuery(true) },
      { port: MDNS_PORT, bindAddress: '0.0.0.0', query: makeQuery(false) },
    ];
    let finished = false;
    const deadline = setTimeout(() => finish(), timeoutMs);
    const retry = timeoutMs > 1000 ? setTimeout(() => {
      for (const path of paths) if (path.ready && !path.closed) send(path);
    }, 850) : undefined;

    function finish(error) {
      if (finished) return;
      finished = true;
      clearTimeout(deadline);
      clearTimeout(retry);
      for (const path of paths) {
        if (!path.closed) closeSocket(path.socket);
        path.closed = true;
      }
      if (error) reject(error);
      else resolve(collectCastDevices(records.values()));
    }

    function unavailable(path, error) {
      if (path.closed) return;
      path.closed = true;
      path.error = error;
      closeSocket(path.socket);
      if (!paths.every(entry => entry.closed)) return;
      if (paths.some(entry => entry.sent) || records.size) finish();
      else finish(new Error(`Could not start Cast mDNS discovery: ${paths.map(entry => entry.error.message).join('; ')}`));
    }

    function send(path) {
      try {
        path.socket.send(path.query, MDNS_PORT, MULTICAST_ADDRESS, error => {
          if (error) unavailable(path, error);
          else path.sent = true;
        });
      } catch (error) {
        unavailable(path, error);
      }
    }

    for (const path of paths) {
      try {
        const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
        path.socket = socket;
        socket.on('error', error => unavailable(path, error));
        socket.on('message', (packet, peer) => {
          if (path.closed || !isPrivateAddress(peer.address)) return;
          for (const record of parseDnsRecords(packet)) rememberRecord(records, record);
        });
        socket.bind(path.port, path.bindAddress, () => {
          if (path.closed) return closeSocket(socket);
          try {
            socket.setMulticastInterface(localAddress);
            socket.setMulticastTTL(255);
            if (path.port === MDNS_PORT) socket.addMembership(MULTICAST_ADDRESS, localAddress);
            path.ready = true;
            send(path);
          } catch (error) {
            unavailable(path, error);
          }
        });
      } catch (error) {
        unavailable(path, error);
      }
    }
  });
}

module.exports = { discoverCastDevices, parseDnsRecords, collectCastDevices };
