// Local version gate and optional post-publish smoke. No tuning or history writes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
const read = name => fs.readFileSync(name,'utf8').replaceAll('\r\n','\n');
const api = 'https://realsignal-api.tdy1990.workers.dev/api/v3/';
const site = 'https://esfsfestgfse.github.io/Archivetv/';
const build = read('realsignal_api_v2_worker.js').match(/const PLAYER_BUILD = "([\d.]+)"/)?.[1];
assert.ok(build, 'Missing API build');
const files = new Map();
for (const layout of ['desktop','mobile']) {
  const file = 'the_dial_' + layout + '.html';
  const html = read(file);
  assert.ok(html.includes('window.__ATV_BUILD="'+build+'-'+layout+'-'), file+' and API disagree');
  files.set(file+'?build='+build,html);
  for (const path of ['ia-playback-shelf.js','source-program-policy.js','verified-guide-client.js','v6-guide.js','v6-guide.css','viewer-session.js','viewer-settings.js','v6-watching-shell.js','v6-watching-shell.css','live-desk.js','live-desk.css','playback-audit.js']) {
    const ref = html.match(new RegExp('assets/'+path.replace('.', '\\.')+'\\?v=[0-9.]+'))?.[0];
    assert.ok(ref,'Missing versioned '+path);
    files.set(ref,read('assets/'+path));
  }
}
console.log('Matched desktop, mobile and API build', build);
async function get(url) {
  const r = await fetch(url,{signal:AbortSignal.timeout(10000)});
  assert.ok(r.ok,url+' HTTP '+r.status);
  return r;
}
async function check() {
  const health = await (await get(api+'health')).json();
  assert.equal(health.playerBuild,build,'API player build');
  assert.equal(health.status,'ready');
  await Promise.all([...files].map(async ([file,expected]) => {
    const content = await (await get(site+file)).text();
    assert.ok(content.replaceAll('\r\n','\n')===expected,'Stale public file '+file);
  }));
  for(const channel of ['79','animation-desk','christmas-cartoon-club','film-noir-desk','horror-house','ia-war-movies']){
    const guide = await (await get(api+'guide?channel='+channel+'&limit=8')).json();
    assert.ok(guide.verified && guide.items?.length && guide.items.every(item=>item.title),'No verified preview '+channel);
    if(channel==='79')assert.ok(!guide.items.some(item=>/elf bowling|bowling green falcons|maltese bowling pin|snooker balls ups|slinky bowling|insane clown posse/i.test(item.title)),'Unrelated recreation result');
    console.log(channel,guide.items.length,'verified guide titles');
  }
}
if(process.argv.includes('--public')){
  for(let attempt=1;;attempt++){
    try{await check();break;}
    catch(e){
      if(attempt===12||!process.argv.includes('--wait'))throw e;
      console.warn(e.message,'waiting for propagation');await delay(15000);
    }
  }
}
