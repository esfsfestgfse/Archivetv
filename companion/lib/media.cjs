const dns = require('node:dns/promises');
const http = require('node:http');
const https = require('node:https');
const { BlockList, isIP } = require('node:net');
const { pipeline } = require('node:stream/promises');

const HLS_TYPE = 'application/vnd.apple.mpegurl';
const HLS_TYPES = new Set([HLS_TYPE, 'application/x-mpegurl', 'application/mpegurl', 'audio/mpegurl', 'audio/x-mpegurl']);
const MAX_PLAYLIST_BYTES = 1024 * 1024;
const MAX_REWRITTEN_BYTES = 4 * MAX_PLAYLIST_BYTES;
const REDIRECT_STATUS = new Set([301, 302, 303, 307, 308]);
const MAX_REDIRECTS = 5;
const DNS_TIMEOUT = 8_000;
const IDLE_TIMEOUT = 30_000;
const baseHeaders = {
  'access-control-allow-origin': '*',
  'access-control-expose-headers': 'Accept-Ranges, Content-Range, Content-Length',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'content-security-policy': "sandbox; default-src 'none'",
};

const reserved = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) reserved.addSubnet(address, prefix, 'ipv4');
for (const [address, prefix] of [
  ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20],
]) reserved.addSubnet(address, prefix, 'ipv6');

const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');

class MediaError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function isPublicAddress(address) {
  if (typeof address !== 'string' || address.includes('%')) return false;
  switch (isIP(address)) {
    case 4: return !reserved.check(address, 'ipv4');
    case 6: return globalV6.check(address, 'ipv6') && !reserved.check(address, 'ipv6');
    default: return false;
  }
}

function hostName(url) {
  return url.hostname.replace(/^\[|\]$|\.$/g, '');
}

function publicMediaUrl(value, base) {
  if (typeof value !== 'string' || !value.trim() || value.length > 8192 || /[\u0000-\u001f\u007f\\]/u.test(value)) {
    throw new MediaError(400, 'Enter a valid HTTP or HTTPS media URL.');
  }
  let url;
  try {
    if (!base && !/^https?:\/\//i.test(value.trim())) throw new Error();
    url = new URL(value.trim(), base);
  } catch {
    throw new MediaError(400, 'Enter a complete HTTP or HTTPS media URL.');
  }
  const hasUserInfo = /^(?:https?:)?\/{2,}[^/?#]*@/i.test(value.trim());
  if (!['https:', 'http:'].includes(url.protocol) || hasUserInfo || url.username || url.password || url.port) {
    throw new MediaError(400, 'Media URLs must use standard HTTP or HTTPS without credentials.');
  }
  const host = hostName(url);
  const internalDomain = /(?:^|\.)(?:localhost|local|localdomain|internal|intranet|lan|home|home\.arpa|test|invalid|example|onion)$/i;
  const isPublicHost = isIP(host) ? isPublicAddress(host) : host.includes('.') && !internalDomain.test(host);
  if (!isPublicHost) throw new MediaError(403, 'Only public media hosts are supported.');
  url.hash = '';
  if (url.href.length > 8192) throw new MediaError(400, 'The media URL is too long.');
  return url;
}

function rewritePlaylist(text, baseUrl, makeProxyUrl = (url) => `/api/media?url=${encodeURIComponent(url)}`) {
  let size = Buffer.byteLength(text);
  if (size > MAX_PLAYLIST_BYTES) throw new MediaError(502, 'The media playlist is too large.');
  const base = publicMediaUrl(baseUrl);
  const rewriteUri = (value) => {
    const rewritten = makeProxyUrl(publicMediaUrl(value, base).href);
    size += Buffer.byteLength(rewritten) + 2;
    if (size > MAX_REWRITTEN_BYTES) throw new MediaError(502, 'The rewritten media playlist is too large.');
    return rewritten;
  };
  const rewriteLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;
    if (!trimmed.startsWith('#')) return rewriteUri(trimmed);
    if (!trimmed.startsWith('#EXT-X-')) return line;
    const separator = line.indexOf(':');
    if (separator < 0) return line;
    const attributes = line.slice(separator + 1).replace(
      /(^|,)\s*([A-Z0-9-]+)\s*=\s*("[^"]*"|[^,]*)/g,
      (attribute, delimiter, key, value) => {
        if (key !== 'URI' && key !== 'SERVER-URI') return attribute;
        const uri = value.trim().replace(/^"|"$/g, '');
        return `${delimiter}${key}="${rewriteUri(uri)}"`;
      },
    );
    return line.slice(0, separator + 1) + attributes;
  };
  return text.split(/(\r\n|\n|\r)/).map((line, index) => index % 2 === 0 ? rewriteLine(line) : line).join('');
}

function isManifestPath(url) {
  return /\.m3u8?$/i.test(url.pathname);
}

async function resolveAddress(url, lookup, signal) {
  const hostname = hostName(url);
  if (isIP(hostname)) return { address: hostname, family: isIP(hostname) };
  const timeout = AbortSignal.timeout(DNS_TIMEOUT);
  const resolving = AbortSignal.any([signal, timeout]);
  resolving.throwIfAborted();
  let abortLookup;
  try {
    const aborted = new Promise((resolve, reject) => {
      abortLookup = () => reject(resolving.reason);
      resolving.addEventListener('abort', abortLookup, { once: true });
    });
    const addresses = await Promise.race([lookup(hostname, { all: true }), aborted]);
    if (!addresses.length || addresses.some(({ address, family }) =>
      !isPublicAddress(address) || isIP(address) !== family)) {
      throw new MediaError(403, 'The media host did not resolve to public addresses.');
    }
    return addresses.find(({ family }) => family === 4) ?? addresses[0];
  } finally {
    resolving.removeEventListener('abort', abortLookup);
  }
}

function defaultRequest(url, options, callback) {
  const client = url.protocol === 'https:' ? https : http;
  return client.request(url, options, callback);
}

function requestMedia(url, pinned, method, range, signal, request) {
  return new Promise((resolve, reject) => {
    const headers = { 'accept-encoding': 'identity' };
    if (range && !isManifestPath(url)) headers.range = range;
    const upstreamRequest = request(url, {
      agent: false,
      family: pinned.family,
      autoSelectFamily: false,
      method,
      headers,
      signal,
      lookup: (hostname, options, callback) => {
        if (options.all) callback(null, [pinned]);
        else callback(null, pinned.address, pinned.family);
      },
    }, resolve);
    upstreamRequest.once('error', reject);
    upstreamRequest.setTimeout(IDLE_TIMEOUT, () => upstreamRequest.destroy(new Error('Media source timed out.')));
    upstreamRequest.end();
  });
}

async function fetchMedia(url, method, range, signal, lookup, request) {
  let redirects = 0;
  while (true) {
    const address = await resolveAddress(url, lookup, signal);
    signal.throwIfAborted();
    const response = await requestMedia(url, address, method, range, signal, request);
    if (!REDIRECT_STATUS.has(response.statusCode)) return { url, response };
    response.destroy();
    if (!response.headers.location || redirects >= MAX_REDIRECTS) {
      throw new MediaError(502, 'The media source returned too many or invalid redirects.');
    }
    redirects += 1;
    url = publicMediaUrl(response.headers.location, url);
  }
}

async function readManifest(response) {
  if (Number(response.headers['content-length']) > MAX_PLAYLIST_BYTES) {
    throw new MediaError(502, 'The media playlist is too large.');
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of response) {
    length += chunk.length;
    if (length > MAX_PLAYLIST_BYTES) throw new MediaError(502, 'The media playlist is too large.');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks, length).toString('utf8');
  if (!/^\ufeff?#EXTM3U(?:\r\n|\n|\r|$)/.test(text)) throw new MediaError(502, 'The media playlist is invalid.');
  return text;
}

function mediaType(response) {
  return (response.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
}

function sendMediaError(res, error) {
  if (res.destroyed || res.writableEnded) return;
  if (res.headersSent) {
    res.destroy();
    return;
  }
  const status = error instanceof MediaError ? error.status : 502;
  const message = error instanceof MediaError ? error.message : 'The media source could not be reached.';
  const body = JSON.stringify({ error: message });
  res.writeHead(status, { ...baseHeaders, 'content-type': 'application/json; charset=utf-8' });
  res.end(body);
}

// The optional lookup and request overrides let tests exercise the proxy without Internet access.
async function proxyMedia(req, res, value, { lookup = dns.lookup, request = defaultRequest } = {}) {
  const controller = new AbortController();
  const { signal } = controller;
  const abort = () => {
    if (!res.writableEnded) controller.abort();
  };
  req.once('aborted', abort);
  res.once('close', abort);
  let upstream;
  try {
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.setHeader('allow', 'GET, HEAD');
      throw new MediaError(405, 'Media is available through GET and HEAD.');
    }
    if (req.aborted || res.destroyed) return;
    const initialUrl = publicMediaUrl(value);
    const range = req.headers.range;
    let result = await fetchMedia(initialUrl, req.method, range, signal, lookup, request);
    upstream = result.response;
    if (range && upstream.statusCode === 206 && HLS_TYPES.has(mediaType(upstream))) {
      upstream.destroy();
      result = await fetchMedia(result.url, req.method, undefined, signal, lookup, request);
      upstream = result.response;
    }
    const { statusCode } = upstream;
    const type = mediaType(upstream);
    const isPlaylist = isManifestPath(result.url) || HLS_TYPES.has(type);
    if (statusCode === 416) {
      const headers = { ...baseHeaders };
      if (upstream.headers['content-range']) headers['content-range'] = upstream.headers['content-range'];
      return res.writeHead(416, headers).end();
    }
    if (statusCode < 200 || statusCode > 299) {
      throw new MediaError(statusCode === 404 ? 404 : 502, `The media source returned HTTP ${statusCode}.`);
    }
    if (isPlaylist) {
      const headers = { ...baseHeaders, 'content-type': HLS_TYPE };
      if (req.method === 'HEAD') return res.writeHead(statusCode, headers).end();
      if (statusCode !== 200 || ![undefined, 'identity'].includes(upstream.headers['content-encoding'])) {
        throw new MediaError(502, 'The media source did not return a complete playlist.');
      }
      const timeout = setTimeout(() => upstream.destroy(new Error('Media playlist timed out.')), IDLE_TIMEOUT);
      try {
        const rewritten = rewritePlaylist(await readManifest(upstream), result.url.href);
        res.writeHead(200, { ...headers, 'content-length': Buffer.byteLength(rewritten) });
        res.end(rewritten);
      } finally {
        clearTimeout(timeout);
      }
      return;
    }
    const safeType = /^(?:video\/|audio\/|image\/(?:avif|gif|jpeg|png|webp)$|text\/vtt$|multipart\/byteranges$)/.test(type);
    if (type === 'text/html' || type === 'application/xhtml+xml') {
      throw new MediaError(415, 'The link opens a webpage. Enter a direct media link.');
    }
    const headers = { ...baseHeaders, 'content-type': safeType ? upstream.headers['content-type'] : 'application/octet-stream' };
    for (const name of ['accept-ranges', 'content-range', 'content-length', 'content-encoding']) {
      if (upstream.headers[name] !== undefined) headers[name] = upstream.headers[name];
    }
    res.writeHead(statusCode, headers);
    if (req.method === 'HEAD') return res.end();
    await pipeline(upstream, res);
  } catch (error) {
    if (!signal.aborted) sendMediaError(res, error);
  } finally {
    upstream?.destroy();
    req.off('aborted', abort);
    res.off('close', abort);
  }
}

module.exports = { HLS_TYPE, isPublicAddress, proxyMedia, publicMediaUrl, rewritePlaylist };
