const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const test = require('node:test');
const { isPublicAddress, proxyMedia, rewritePlaylist } = require('../lib/media.cjs');

test('all LAN, loopback, link-local and mapped addresses are rejected', () => {
  for (const address of ['localhost', '0.0.0.0', '10.1.2.3', '100.64.0.1', '127.0.0.1',
    '169.254.169.254', '172.31.0.1', '192.0.2.20', '192.168.1.1', '198.18.0.1', '224.0.0.1',
    '::', '::1', '::ffff:8.8.8.8', '::ffff:c0a8:101', '64:ff9b::a00:1', '2001:db8::1', '2002:0a00:0001::1',
    'fc00::1', 'fd00:abcd::11', 'fe80::1%lan', 'ff02::1']) {
    assert.equal(isPublicAddress(address), false, address);
  }
  for (const address of ['8.8.8.8', '172.15.0.1', '2606:4700::1111']) {
    assert.equal(isPublicAddress(address), true, address);
  }
});

test('HLS rewriting preserves timing and resolves segment, key, audio, and init URLs', () => {
  const manifest = '#EXTM3U\r\n#EXT-X-STREAM-INF:BANDWIDTH=256000\r\nlow/index.m3u8\r\n' +
    '#EXT-X-MEDIA:TYPE=AUDIO,URI="//radio.example.org/english.m3u8",NAME="English"\r\n' +
    '#EXT-X-KEY:METHOD=AES-128,URI="../secrets/key?token=a,b"\r\n' +
    '#EXT-X-MAP:URI="/media/init.mp4",BYTERANGE="100@10"\r\n' +
    '#EXTINF:5.5,\r\nhttps://media.example.org/video/seg01.ts?token=1\r\n';
  const rewritten = rewritePlaylist(manifest, 'https://media.example.org/video/index.m3u8',
    (url) => `/api/media?url=${encodeURIComponent(url)}`);
  assert.equal(rewritten,
    '#EXTM3U\r\n#EXT-X-STREAM-INF:BANDWIDTH=256000\r\n/api/media?url=https%3A%2F%2Fmedia.example.org%2Fvideo%2Flow%2Findex.m3u8\r\n' +
    '#EXT-X-MEDIA:TYPE=AUDIO,URI="/api/media?url=https%3A%2F%2Fradio.example.org%2Fenglish.m3u8",NAME="English"\r\n' +
    '#EXT-X-KEY:METHOD=AES-128,URI="/api/media?url=https%3A%2F%2Fmedia.example.org%2Fsecrets%2Fkey%3Ftoken%3Da%2Cb"\r\n' +
    '#EXT-X-MAP:URI="/api/media?url=https%3A%2F%2Fmedia.example.org%2Fmedia%2Finit.mp4",BYTERANGE="100@10"\r\n' +
    '#EXTINF:5.5,\r\n/api/media?url=https%3A%2F%2Fmedia.example.org%2Fvideo%2Fseg01.ts%3Ftoken%3D1\r\n');
});

test('a playlist may not leak local resource URIs to the browser', () => {
  assert.throws(() => rewritePlaylist('#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="http://169.254.169.254/key"\n',
    'https://example.com/video.m3u8'));
});

test('short relative HLS entries with a long base cannot expand into an oversized response', () => {
  const input = '#EXTM3U\n' + 'chunk.ts\n'.repeat(1_000);
  const base = `https://example.com/${'a'.repeat(7500)}/stream.m3u8`;
  assert.throws(() => rewritePlaylist(input, base), /too large/i);
});

async function serve(context, handle) {
  const server = http.createServer(handle);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  context.after(() => { server.close(); server.closeAllConnections(); });
  return server.address().port;
}

async function setupProxy(context, handle) {
  const upstreamPort = await serve(context, handle);
  const port = await serve(context, (req, res) => {
    const url = new URL(req.url, 'http://localhost').searchParams.get('url');
    proxyMedia(req, res, url, {
      lookup: async (hostname) => hostname === 'blocked.example.com' ?
        [{ address: '10.0.0.1', family: 4 }] : [{ address: '8.8.8.8', family: 4 }],
      request: (originalUrl, options, onResponse) => {
        assert.match(originalUrl.hostname, /^media\.example\.com$/);
        assert.equal(typeof options.lookup, 'function');
        return http.request(originalUrl, {
          ...options, hostname: '127.0.0.1', port: upstreamPort, lookup: undefined,
        }, onResponse);
      },
    });
  });
  return (path, init) => fetch(`http://127.0.0.1:${port}/?url=${encodeURIComponent(`http://media.example.com${path}`)}`, init);
}

test('the proxy preserves byte range status, headers, and the requested bytes', async (context) => {
  const get = await setupProxy(context, (req, res) => {
    if (req.headers.range !== 'bytes=1-3') return res.writeHead(416).end();
    res.writeHead(206, { 'accept-ranges': 'bytes', 'content-type': 'video/mp4', 'content-range': 'bytes 1-3/5',
      'content-length': 3, 'set-cookie': 'unsafe=true' }).end('bcd');
  });
  const response = await get('/clip.mp4', { headers: { range: 'bytes=1-3' } });
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('content-range'), 'bytes 1-3/5');
  assert.equal(response.headers.get('set-cookie'), null);
  assert.equal(await response.text(), 'bcd');
});

test('a Cast receiver can read media and range headers across origins', async (context) => {
  const get = await setupProxy(context, (req, res) => {
    res.writeHead(206, { 'accept-ranges': 'bytes', 'content-type': 'video/mp4', 'content-range': 'bytes 0-1/3',
      'content-length': 2 }).end('ab');
  });
  const response = await get('/clip.mp4', { headers: { origin: 'https://receiver.example.com', range: 'bytes=0-1' } });
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.match(response.headers.get('access-control-expose-headers') ?? '', /content-range/i);
  assert.equal(await response.text(), 'ab');
});

test('the proxy revalidates redirects before connecting to a resolved private host', async (context) => {
  const get = await setupProxy(context, (req, res) => {
    res.writeHead(302, { location: 'http://blocked.example.com/manifest.m3u8' }).end();
  });
  const response = await get('/starting-path');
  assert.equal(response.status, 403);
});

test('the proxy rewrites extensionless playlists relative to the final redirect URL', async (context) => {
  const get = await setupProxy(context, (req, res) => {
    if (req.url === '/origin') return res.writeHead(302, { location: '/hls/latest' }).end();
    const manifest = '#EXTM3U\n#EXTINF:5,\nnext.ts\n';
    res.writeHead(200, { 'content-type': 'application/x-mpegurl', 'content-length': Buffer.byteLength(manifest) });
    res.end(manifest);
  });
  const response = await get('/origin');
  const body = await response.text();
  assert.equal(response.status, 200);
  assert.equal(body, '#EXTM3U\n#EXTINF:5,\n/api/media?url=http%3A%2F%2Fmedia.example.com%2Fhls%2Fnext.ts\n');
  assert.equal(Number(response.headers.get('content-length')), Buffer.byteLength(body));
});
