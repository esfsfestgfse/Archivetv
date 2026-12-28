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
for (const s of samples) {
  assert.equal(s.reads, 2*s.pages, 'Expected an identical set of reads from both builds');
  assert.equal(s.parity, true, 'Prepared inventory changed');
  assert.equal(s.warm, s.baselineWarm);
  assert.ok(s.rows > 0, 'No records');
  assert.ok(s.candidate >= 24 && s.warm === 3, 'Insufficient usable opening inventory');
  assert.equal(s.cold, 3, 'Missed the cold opening budget');
}
