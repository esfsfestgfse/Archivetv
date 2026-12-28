import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';
const base = 'http://127.0.0.1:8794/';
for (let i = 0; i < 45; i++) {
  try {
    const response = await fetch(base+'ready', {signal: AbortSignal.timeout(1800)});
    if (response.ok && await response.text() === 'ready') break;
  } catch {}
  await wait(1000);
}
for (const channel of ['10','11','150']) {
  if (channel !== '10') await wait(15000);
  const r = await fetch(base+channel, {method:'POST',signal:AbortSignal.timeout(12000)});
  assert.equal(r.status,200);
  const sample = await r.json();
  console.log('RS78 '+JSON.stringify(sample));
  assert.equal(sample.parity,true);
  assert.equal(sample.warm,sample.baselineWarm);
  assert.equal(sample.cold,0,'No foreground wait on D1 with opt-in disabled');
  if (sample.io > 1000) throw Error('Slow database, stop sampling');
  if (!sample.candidate) console.log('RS78 no prepared inventory, needs relay. No playback claim.');
}
