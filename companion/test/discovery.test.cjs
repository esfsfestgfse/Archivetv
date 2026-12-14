const assert = require('node:assert/strict');
const dgram = require('node:dgram');
const { EventEmitter } = require('node:events');
const { test } = require('node:test');
const { parseDnsRecords, collectCastDevices, discoverCastDevices } = require('../lib/discovery.cjs');

const service = ['_googlecast', '_tcp', 'local'];
const localAddress = '192.168.1.171';

function dnsName(labels) {
  return Buffer.concat([...labels.map(label => {
    const bytes = Buffer.from(label);
    return Buffer.concat([Buffer.from([bytes.length]), bytes]);
  }), Buffer.from([0])]);
}

function pointer(offset) {
  return Buffer.from([0xc0 | (offset >>> 8), offset & 0xff]);
}

function rr(owner, type, data, ttl = 120) {
  const header = Buffer.alloc(10);
  header.writeUInt16BE(type);
  header.writeUInt16BE(0x8001, 2);
  header.writeUInt32BE(ttl, 4);
  header.writeUInt16BE(data.length, 8);
  return Buffer.concat([owner, header, data]);
}

function message(records, question = Buffer.alloc(0), flags = 0x8400) {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(flags, 2);
  header.writeUInt16BE(question.length ? 1 : 0, 4);
  header.writeUInt16BE(records.length, 6);
  return Buffer.concat([header, question, ...records]);
}

const question = Buffer.concat([dnsName(service), Buffer.from([0, 12, 0, 1])]);
const kitchenInstance = dnsName(['Kitchen.Hub', ...service]);
const kitchenHost = dnsName(['hub', 'local']);
const servicePort = Buffer.from([0, 0, 0, 0, 0x1f, 0x49]);
const namedTxt = (...values) => Buffer.concat(values.map(value => {
  const bytes = Buffer.from(value);
  return Buffer.concat([Buffer.from([bytes.length]), bytes]);
}));

const expected = { name: 'Kitchen Hub', model: 'Google Nest Hub', address: '192.168.1.99', port: 8009 };

function castFixture(details = {}) {
  const { address = [192, 168, 1, 99], owner = kitchenInstance, ttl = 120 } = details;
  const compressedKitchen = Buffer.concat([Buffer.from([11]), Buffer.from('Kitchen.Hub'), pointer(12)]);
  const compressedHost = Buffer.concat([Buffer.from([3]), Buffer.from('HUB'), pointer(29)]);
  return [
    message([rr(pointer(12), 12, compressedKitchen)], question),
    message([
      rr(owner, 33, Buffer.concat([servicePort, compressedHost]), ttl),
      rr(owner, 16, namedTxt('fn=Kitchen Hub', 'md=Google Nest Hub', 'other=value')),
    ], question),
    message([rr(kitchenHost, 1, Buffer.from(address), ttl)]),
  ];
}

test('joins separately received discovery records, compressed names, and mixed DNS casing', () => {
  const packets = castFixture();
  assert.deepEqual(parseDnsRecords(packets[0]), [{
    labels: service, type: 12, ttl: 120, data: ['Kitchen.Hub', ...service],
  }]);
  const records = packets.flatMap(parseDnsRecords);
  assert.deepEqual(collectCastDevices(records), [expected]);
  assert.deepEqual(collectCastDevices([...records, ...records]), [expected]);
});

test('rejects subtype artifact owners and non-LAN or expired addresses', () => {
  const subtype = dnsName(['_abc', '_sub', ...service]);
  const castLikeGroup = dnsName(['Cast Group', ...service]);
  const packets = [
    ...castFixture({ address: [93, 184, 216, 34] }),
    ...castFixture({ address: [127, 0, 0, 1] }),
    ...castFixture({ owner: subtype }),
    ...castFixture({ owner: castLikeGroup, ttl: 0 }),
  ];
  const records = packets.flatMap(parseDnsRecords);
  assert.deepEqual(collectCastDevices(records), []);
  const withGoodbye = [...castFixture(), message([rr(kitchenHost, 1, Buffer.from([192, 168, 1, 99]), 0)])];
  assert.deepEqual(collectCastDevices(withGoodbye.flatMap(parseDnsRecords)), []);
});

test('safely drops DNS pointer loops, truncated names, and invalid record payload lengths', () => {
  assert.deepEqual(parseDnsRecords(message([rr(pointer(12), 1, Buffer.from([10, 0, 0, 2]))])), []);
  const previousLabel = Buffer.from([1, 0x78, 0xc0, 12]);
  assert.deepEqual(parseDnsRecords(message([rr(previousLabel, 1, Buffer.from([10, 0, 0, 2]))])), []);
  assert.deepEqual(parseDnsRecords(message([rr(pointer(0x3fff), 1, Buffer.from([10, 0, 0, 2]))])), []);
  assert.deepEqual(parseDnsRecords(message([rr(kitchenInstance, 33, servicePort)])), []);
  assert.deepEqual(parseDnsRecords(message([rr(kitchenInstance, 16, Buffer.from([20, 0x66]))])), []);
  assert.deepEqual(parseDnsRecords(message([rr(pointer(12), 12, Buffer.from([0xc0]))], question)), []);
  assert.deepEqual(parseDnsRecords(castFixture()[0].subarray(0, -1)), []);
  assert.deepEqual(parseDnsRecords(message([], question, 0)), []);
});

function fakeSockets(t, behavior) {
  const sockets = [];
  t.mock.method(dgram, 'createSocket', options => {
    assert.deepEqual(options, { type: 'udp4', reuseAddr: true });
    const socket = new EventEmitter();
    socket.sent = [];
    socket.bind = (port, host, done) => {
      socket.port = port;
      socket.host = host;
      queueMicrotask(() => {
        if (behavior[port] === 'fail') socket.emit('error', new Error('bind failed'));
        else done();
      });
    };
    socket.setMulticastInterface = address => { socket.interface = address; };
    socket.setMulticastTTL = ttl => { socket.ttl = ttl; };
    socket.addMembership = (...args) => { socket.membership = args; };
    socket.send = (packet, port, group, done) => {
      socket.sent.push({ packet, port, group });
      queueMicrotask(() => {
        done();
        if (behavior[socket.port] === 'respond') {
          for (const response of castFixture()) socket.emit('message', response, { address: '192.168.1.99' });
        }
      });
    };
    socket.close = () => { socket.closed = true; };
    sockets.push(socket);
    return socket;
  });
  return sockets;
}

test('uses both unicast-response and multicast-query routes and closes on ordinary silence', async t => {
  const sockets = fakeSockets(t, {});
  assert.deepEqual(await discoverCastDevices({ localAddress, timeoutMs: 20 }), []);
  assert.deepEqual(sockets.map(socket => [socket.port, socket.host, socket.interface, socket.ttl, socket.closed]), [
    [0, localAddress, localAddress, 255, true],
    [5353, '0.0.0.0', localAddress, 255, true],
  ]);
  assert.deepEqual(sockets[1].membership, ['224.0.0.251', localAddress]);
  for (const [index, socket] of sockets.entries()) {
    assert.ok(socket.sent.length > 0);
    for (const { packet, port, group } of socket.sent) {
      assert.equal(port, 5353);
      assert.equal(group, '224.0.0.251');
      assert.equal(packet.readUInt16BE(4), 1);
      assert.deepEqual(packet.subarray(12, -2), question.subarray(0, -2));
      assert.equal(packet.readUInt16BE(packet.length - 2), index ? 1 : 0x8001);
    }
  }
});

test('delivers discovery responses even when the multicast listener cannot bind', async t => {
  const sockets = fakeSockets(t, { 0: 'respond', 5353: 'fail' });
  assert.deepEqual(await discoverCastDevices({ localAddress, timeoutMs: 20 }), [expected]);
  assert.ok(sockets.every(socket => socket.closed));
});

test('rejects total initialization failure and closes both sockets', async t => {
  const sockets = fakeSockets(t, { 0: 'fail', 5353: 'fail' });
  await assert.rejects(discoverCastDevices({ localAddress, timeoutMs: 20 }), /mDNS.*bind failed/i);
  assert.ok(sockets.every(socket => socket.closed));
});
