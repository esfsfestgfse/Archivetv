const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('visible previews are bounded, cancelled on scroll, never supersede active or local programming',async()=>{
  const calls=[], window={};
  const env={window,IA_API_BASE:'https://test.invalid',curNum:561,AbortController,clearTimeout,setTimeout,setInterval(){},
    byNum:num=>num===950?{num,cat:'LDATA'}:{num,source:'v2preview',previewKey:'station-'+num},
    fetch(url,{signal}){return new Promise(resolve=>calls.push({url,signal,send:title=>resolve({ok:true,json:async()=>({verified:true,items:[{id:'1',title,duration:1500},{id:'1',title:'same id'},{id:'2',title:title.toUpperCase()},{id:'3',title:'Another film'}]})})}));}};
  vm.runInNewContext(fs.readFileSync('assets/verified-guide-client.js','utf8'),env);
  const previews=window.RealSignalGuidePreviews;
  let paints=0;
  previews.show([561,950,562,563,564,565],()=>paints++);
  assert.equal(calls.length,3);
  assert.ok(calls.every(c=>!c.url.includes('561')&&!c.url.includes('950')));
  previews.show([562,565],()=>paints++);
  assert.equal(calls.length,4);
  assert.ok(calls[1].signal.aborted);
  calls[1].send('stale');calls[0].send('available');await tick();
  assert.equal(paints,1);
  assert.equal(previews.read(563),null);
  assert.equal(previews.read(562).title,'available');
  assert.equal(previews.read(562).alternative.title,'Another film');
  assert.equal(previews.read(562).next,undefined);
  env.curNum=562;assert.equal(previews.read(562),null);
  previews.show([],null);
  assert.ok(calls[3].signal.aborted);
  calls[3].send('late');await tick();assert.equal(paints,1);
});
