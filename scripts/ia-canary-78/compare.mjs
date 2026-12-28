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
const samples = [];
for (let n = 0; n < 3; n++) {
  for (const channel of ['10','11','150']) {
    const r = await fetch(base+channel, {method:'POST', signal:AbortSignal.timeout(12000)});
    assert.equal(r.status, 200);
    const data = await r.json();
    console.log('RS78 ' + JSON.stringify(data));
    samples.push(data);
  }
}
for (const {candidate:a,baseline:b,parity} of samples) {
  assert.ok(b.rows > 0 && b.pages >= 1 && a.pages >= 1, 'Missing D1 evidence');
  assert.equal(parity, true, 'Prepared inventory changed');
  assert.equal(a.warm,b.warm);
  if (!a.depth) {
    assert.equal(a.cold,0);
    assert.equal(a.warm,0);
    console.log('RS78 no prepared inventory, relay playback must be tested separately');
  } else {
    assert.ok(a.depth >= 24 && a.warm === 3);
    assert.equal(a.cold,3,'Missed the cold opening budget');
  }
}
