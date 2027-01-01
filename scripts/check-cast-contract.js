#!/usr/bin/env node
/* Static Chromecast wiring check. This intentionally does not call Google services in CI. */
const fs = require('node:fs');
const path = require('node:path');
const repo = path.resolve(__dirname, '..');
const issues = [];
for (const file of ['the_dial_desktop.html', 'the_dial_mobile.html']) {
  const html = fs.readFileSync(path.join(repo, file), 'utf8');
  const settings = fs.readFileSync(path.join(repo, 'assets/viewer-settings.js'), 'utf8');
  const source = html + (html.includes('<script src="assets/viewer-settings.js?') ? settings : '');
  for (const [token, reason] of [
    ['cast_sender.js?loadCastFramework=1', 'must load the Google Cast sender SDK'],
    ['window.__onGCastApiAvailable', 'must register the SDK availability callback before the SDK'],
    ['urn:x-cast:com.realsignal.dial', 'must use the RealSignal receiver namespace'],
    ['function request(){', 'must expose a Cast session request'],
    ['window.__rsCastSync=sync', 'must expose live state synchronization'],
    ['castReceiverIdInput', 'must expose one-time receiver ID setup'],
    ['castBridgeUrlInput', 'must expose optional local FFmpeg bridge setup'],
    ['REALSIGNAL_STATE', 'must send a normalized receiver state packet'],
    ['A0A5CD01', 'must carry the published RealSignal receiver ID'],
    ['__rsCastSdkRetryCount', 'must support recovery when the Cast SDK is delayed'],
    ['rsRetry=', 'must retry a failed Cast SDK load'],
    ['display-mode: standalone', 'must diagnose Android standalone/PWA Cast limitations'],
    ['CAST_STATE_CHANGED', 'must report Cast discovery state'],
    ['NO CAST DEVICES FOUND', 'must explain a discovery failure'],
    ['cast-remote-mode', 'must hide the sender player during a Cast session'],
    ['__rsCastIsConnected', 'must expose Cast ownership to playback paths'],
    ['__rsCastCommand', 'must expose receiver remote commands'],
    ['SESSION_ENDED', 'must restore local playback after Cast ends'],
    ['SESSION_STARTED', 'must enter remote mode when Cast starts'],
    ['castEmbed', 'must identify Source Suite embeds for the receiver'],
    ['embedUrl', 'must carry Source Suite embed URLs to the receiver'],
    ['setVolume', 'must control receiver volume from the sender'],
    ['setMute', 'must control receiver mute from the sender'],
    ['REALSIGNAL_COMMAND', 'must use the receiver remote-control protocol'],
  ]) if (!source.includes(token)) issues.push(`${file}: ${reason}`);
  const stamp = (source.match(/window\.__ATV_BUILD\s*=\s*"([^"]+)"/) || [])[1];
  if (!/^(?:[3-5]\.\d+\.\d+|[67]\.\d+\.\d+(?:-rc\.[1-9]\d*)?)-(?:desktop|mobile|source-suite)[.-][a-z0-9-]+$/.test(stamp || '')) issues.push(`${file}: must carry a current release build stamp`);
}
const receiver = fs.readFileSync(path.join(repo, 'realsignal_cast_receiver.html'), 'utf8');
for (const token of ['cast_receiver_framework.js', 'addCustomMessageListener', 'REALSIGNAL_STATE', 'REALSIGNAL_TUNE', 'REALSIGNAL_GUIDE', 'REALSIGNAL_CAST_ERROR', 'REALSIGNAL_CAST_ENDED', 'sendCustomMessage', 'desiredChannel', 'cast-media-player', 'getPlayerManager', 'mediaContentType', 'renderGuide', 'playableEmbedUrl', 'loadEmbed', 'embedCommand', 'pauseVideo', 'playVideo', 'MEDIA_FINISHED', 'PAUSE', 'VOLUME', 'ensureDirector', 'directorActive', 'pendingState', 'postToApp(data)']) if (!receiver.includes(token)) issues.push(`receiver: missing ${token}`);
if (/director-open cast-media-player\{display:none/.test(receiver)) issues.push('receiver: guide must not remove the native video surface from Android TV layout');
if (/const key=url\.href/.test(receiver)) issues.push('receiver: channel changes must not recreate the director iframe');
for (const file of ['the_dial_desktop.html', 'the_dial_mobile.html']) {
  const source = fs.readFileSync(path.join(repo, file), 'utf8');
  for (const token of ['__rsCastPublishMedia', '__rsCastGuideSync', 'REALSIGNAL_TUNE', 'REALSIGNAL_GUIDE', 'castReceiverFrame', 'postToCastReceiver']) if (!source.includes(token)) issues.push(`${file}: must use the direct receiver protocol (${token})`);
}
const bridge = fs.readFileSync(path.join(repo, 'scripts', 'realsignal-cast-bridge.mjs'), 'utf8');
for (const token of ["/health", "/live.m3u8", "libx264", "-c:a', 'aac"]) if (!bridge.includes(token)) issues.push(`bridge: missing ${token}`);
for (const token of ["mode === 'audio'", "0:V:0", "!old.exit", "/hls/", "playlistReady", "'-re'"]) if (!bridge.includes(token)) issues.push(`bridge: missing media safety ${token}`);
for (const token of ['loadTimer', 'force:true', 'SOURCE UNAVAILABLE']) if (!receiver.includes(token)) issues.push(`receiver: missing load recovery ${token}`);
for (const file of ['the_dial_desktop.html', 'the_dial_mobile.html']) for (const token of ['directAlts', 'fallbackAlts', 'castSessionFor']) if (!fs.readFileSync(path.join(repo, file), 'utf8').includes(token)) issues.push(`${file}: missing hybrid Cast fallback ${token}`);
for (const file of ['the_dial_desktop.html', 'the_dial_mobile.html']) for (const token of ['castSessionFor', 'session+"_a"']) if (!fs.readFileSync(path.join(repo, file), 'utf8').includes(token)) issues.push(`${file}: missing isolated Cast session ${token}`);
const pages = fs.readFileSync(path.join(repo, '.github/workflows/pages.yml'), 'utf8');
if (!pages.includes('cp realsignal_cast_receiver.html')) issues.push('pages workflow: receiver is not published');
console.log(`cast contract: ${issues.length ? 'FAILED' : 'passed'}`);
for (const issue of issues) console.log(`P0 ${issue}`);
if (issues.length) process.exitCode = 1;
