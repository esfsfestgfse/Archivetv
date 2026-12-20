// Inline copies are needed by the standalone player and the classic relay Worker.
// Edit the IA contract and desktop originals, then run with --write.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const desktop = 'the_dial_desktop.html';
const read = file => fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
function definition(s, name) {
  const start = s.indexOf('function ' + name + '(');
  assert.ok(start >= 0 && start === s.lastIndexOf('function ' + name + '('), name);
  const first = s.slice(start, s.indexOf('\n', start)).trimEnd();
  if (first.endsWith('}')) return first;
  const end = s.indexOf('\n}', start);
  assert.ok(end > start && !s.slice(start, end).includes('\nfunction '), name);
  return s.slice(start, end + 2);
}
const canonical = {iaFinalSportsAllowed: read('ia_file_contract.js'),
  guidePlaybackSnapshot: read(desktop), v2NextFreshIndex: read(desktop)};
for (const file of [desktop, 'the_dial_mobile.html', 'afterglow_ais_relay_worker.js']) {
  const original = read(file);
  let result = original;
  for (const [name, source] of Object.entries(canonical)) {
    if (name !== 'iaFinalSportsAllowed' && file !== 'the_dial_mobile.html') continue;
    const expected = definition(source, name);
    result = result.replace(definition(result, name), () => expected);
  }
  if (result === original) continue;
  assert.ok(process.argv.includes('--write'), file + ' drifted. Run node scripts/sync-playback-contracts.mjs --write');
  const crlf = fs.readFileSync(file, 'utf8').includes('\r\n');
  fs.writeFileSync(file, crlf ? result.replaceAll('\n', '\r\n') : result);
}
