const test = require('node:test');
const assert = require('node:assert/strict');
const create = require('../assets/viewer-session.js');
function prefs(initial = {}) {
  const data = { ...initial };
  return { data, get(k, fallback) { return data[k] ?? fallback; }, set(k, v) { data[k] = v; } };
}
const viewer = flags => create(new URLSearchParams(flags));
const choose = (data, requested) => viewer().choose(prefs(data),
  n => [2,11,12,108].includes(+n) ? +n : null,
  name => name === 'Game Show' ? 12 : null, requested);
test('startup honors an explicit playable channel, then a confirmed start, then a valid preference', () => {
  assert.equal(choose({lastPlayingChannel:11}, '108'),108);
  assert.equal(choose({lastPlayingChannel:11,lastRequested:108},'999'),11);
  assert.equal(choose({lastName:'Game Show',last:11}),12);
  assert.equal(choose({lastName:'retired',last:11}),11);
  assert.equal(choose({lastPlayingChannel:999}),2);
  assert.equal(choose({}),2);
});
test('startup runs once and honors standby, disabled presentation, receiver and active sessions', () => {
  let calls = 0;
  const wake = () => ++calls;
  for (const query of ['castReceiver=1','v6=0','autostart=0','silentCheck=1']) viewer(query).start(false,false,wake);
  viewer().start(false,true,wake);
  viewer().start(true,false,wake);
  assert.equal(calls,0);
  const s = viewer();
  s.start(false,false,wake); s.start(false,false,wake);
  assert.equal(calls,1);
});
test('late arrivals and remote playback cannot replace a local start or change sound preferences', () => {
  const p = prefs({lastPlayingChannel:12,muted:true,vol:.2});
  viewer().confirm(p,11,108,false);
  viewer().confirm(p,11,11,true);
  viewer('castReceiver=1').confirm(p,11,11,false);
  assert.equal(p.data.lastPlayingChannel,12);
  viewer().confirm(p,108,108,false);
  assert.deepEqual(p.data,{lastPlayingChannel:108,last:108,muted:true,vol:.2});
});
test('native saves require advancing frames or advancing radio audio, never stale sessions', () => {
  const p = prefs();
  const session = viewer();
  const m = Object.assign(new EventTarget(),{currentTime:0,paused:false,readyState:3,tagName:'VIDEO',videoWidth:0});
  const tick = () => m.dispatchEvent(new Event('timeupdate'));
  try {
    Object.assign(global,{powered:true,curNum:11,store:p});
    session.observe(m,11,()=>true);
    tick(); m.currentTime = 1; tick();
    assert.equal(p.data.lastPlayingChannel,undefined);
    m.videoWidth = 720; tick();
    assert.equal(p.data.lastPlayingChannel,11);
    global.curNum=12; session.observe(m,12,()=>false); m.currentTime=2; tick();
    session.observe(m,12,()=>true); m.dispatchEvent(new Event('emptied')); m.currentTime=3; tick();
    assert.equal(p.data.lastPlayingChannel,11);
    m.tagName='AUDIO'; global.curNum=924;
    session.observe(m,924,()=>true); tick();
    assert.equal(p.data.lastPlayingChannel,11);
    m.currentTime=4; tick(); assert.equal(p.data.lastPlayingChannel,924);
  } finally { delete global.curNum; delete global.powered; delete global.store; }
});
test('After Hours follows film categories without turning on for network, cartoon or retro archives', () => {
  for (const cat of ['MOV','BRIT','SOURCE','HOL']) assert.ok(viewer().movie({cat,ns:'movie'}));
  for (const cat of ['RETRO','TOON','NET']) assert.ok(!viewer().movie({cat,ns:'movie'}));
  assert.ok(!viewer().movie({cat:'SOURCE',ns:'tv'}));
});
