// Run in a private Chrome profile. Only the selected preview and Archive assets can leave the runner.
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const wait = require('node:timers/promises').setTimeout;
const base = process.env.RS_LAB || 'http://127.0.0.1:8795';
const player = 'https://esfsfestgfse.github.io/Archivetv/';
const print = (type,v) => console.log('SCREEN78 '+type+' '+JSON.stringify(v));
async function boot(){
  for(let i=0;i<35;i++){
    try {
      const res=await fetch(base+(process.env.RS_LAB?'/__ia-canary':'/ready'),{signal:AbortSignal.timeout(1800)});
      if(res.ok && (process.env.RS_LAB || await res.text()==='screen'))return;
    }catch{}
    await wait(1000);
  }
  throw Error('Isolated Worker unavailable');
}

async function watch(page, surface, n){
  const action=await page.evaluate(n=>{
    const prior=curItem?.id;
    const next=n?guidePlaybackSnapshot(byNum(11)).next:null;
    const warm=Object.values(iaMediaWarmers).filter(w=>String(w.channel)==='11').map(w=>w.el.readyState);
    const ch=byNum(11);
    const inventory=RealSignalIAShelf.client().rows('11').map(i=>{
      const w=iaMediaWarmers[iaMediaWarmKey(ch,i)];
      return {series:i.identifier.split('::')[0],deferred:iaWarmDeferred(ch,i),state:w?.el.readyState,
        network:w?.el.networkState,progress:!!w?.receiving,rolling:!!w?.onDecoded,proof:i.media.verification,
        allowed:iaCachedProgramAllowed(ch,i,slotFor(ch,0,{preview:true})),requested:w?.requested,exact:w?.el.currentSrc===i.media.url};
    });
    const start=performance.now();
    if(n)void skipOne();
    else{powered=true;muted=true;document.body.classList.add('atv-powered');void tuneNum(11);}
    return {prior,next:next?.id,title:next?.title,preparing:next?.preparing,start,warm,inventory};
  },n);
  let decoded, lit, result;
  for(let until=Date.now()+18000; Date.now()<until;){
    const frame=await page.evaluate(({prior,start})=>{
      const v=curVideo;
      if(!v||v.paused||v.readyState<2||v.currentTime<0.1||v.videoWidth<=0||curItem?.id===prior||curItem?.ch!==11||
        getComputedStyle(v).visibility==='hidden'||getComputedStyle(v).opacity==='0')return;
      const {x,y,width,height}=v.getBoundingClientRect();
      if(width<8||height<8)return;
      return {id:curItem.id,title:curItem.title,host:new URL(v.currentSrc).hostname,repair:iaRepairEnabled(byNum(11)),
        clip:{x,y,width,height},t:Math.round(performance.now()-start)};
    },action);
    if(frame){
      decoded??=frame.t;
      const still=await page.screenshot({clip:frame.clip,type:'jpeg',quality:76});
      const brightness=await page.evaluate(async jpg=>{
        const img=new Image();img.src='data:image/jpeg;base64,'+jpg;await img.decode();
        const c=document.createElement('canvas');c.width=64;c.height=40;
        const g=c.getContext('2d');g.drawImage(img,0,0,64,40);const data=g.getImageData(0,0,64,40).data;
        let pixels=0;for(let i=0;i<data.length;i+=4)if(data[i]+data[i+1]+data[i+2]>110)pixels++;
        return pixels;
      },still.toString('base64'));
      if(brightness>62){lit=Math.round(await page.evaluate(()=>performance.now())-action.start);result=frame;break;}
    }
    await wait(85);
  }
  const outcome={surface,n,decoded,lit,played:result?.title,listed:action.title,preparing:!!action.preparing,host:result?.host,repair:result?.repair,
    guide:!n?'opening':!action.next?'pending':result?.id===action.next?'match':'mismatch',ready:action.warm};
  print('picture',outcome);if(n&&outcome.guide!=='match')print('candidates',action.inventory);
  return {...outcome,id:result?.id};
}

async function visit(browser,surface){
  const mobile=surface==='mobile';
  const context=await browser.newContext({viewport:mobile?{width:412,height:870}:{width:1440,height:900},
    isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
  const page=await context.newPage();
  let queues=0;
  page.on('pageerror',e=>print('error',e.message.slice(0,110)));
  await page.route('**/*',async route=>{
    const req=route.request(), url=new URL(req.url());
    if(req.url().startsWith(player)){
      const name=url.pathname.slice('/Archivetv/'.length);
      if(/^(the_dial_(mobile|desktop)\.html|assets\/[a-zA-Z0-9._/-]+|[a-z0-9_-]+\.js)$/.test(name)&&!name.includes('..')&&fs.existsSync(name))return route.fulfill({path:name});
    }
    if(/^\/api\/v3\/ia\/(queue|playback)$/.test(url.pathname)&&req.method()==='POST'){
      const t=Date.now();
      try{
        const result=await fetch(base+url.pathname,{method:'POST',headers:{'content-type':'application/json'},body:req.postData(),signal:AbortSignal.timeout(11000)});
        const raw=await result.text();
        if(url.pathname.endsWith('/queue')){
          const data=JSON.parse(raw), items=data.items||[];
          const deferred=new Set(req.postDataJSON()?.warmDeferredIds||[]);
          const returned=items.filter(i=>deferred.has(i.identifier)).length;
          if(returned)process.exitCode=1;
          if(result.ok&&items.length&&(process.env.RS_LAB||result.headers.get('x-rs-preview')==='7.8'))queues++;
          print('queue',{surface,deferred:deferred.size,returned,ms:Date.now()-t,status:result.status,source:result.headers.get('x-realsignal-source'),
            ready:items.length,hosts:items.map(i=>i.media?.url&&new URL(i.media.url).hostname),error:data.error});
        }
        return route.fulfill({status:result.status,body:raw,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'}});
      }catch(e){print('error',e.message.slice(0,106));}
    }
    if(req.method()==='GET'&&/(^|\.)archive\.org$/.test(url.hostname))return route.continue();
    return route.abort();
  });
  try{
    await page.goto(player+'the_dial_'+surface+'.html?channel=11&build=7.8.0&telemetry=0&remoteTelemetry=0&r2Telemetry=0&playbackAudit=1&silentCheck=1',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>typeof tuneNum==='function'&&typeof skipOne==='function'&&window.RealSignalGuideContract!=null);
    await page.evaluate(()=>document.getElementById('splashGo')?.click());
    await wait(400);
    const build=await page.evaluate(()=>window.__ATV_BUILD);
    if(!build?.startsWith('7.8.0-'))throw Error('Unexpected player version');
    print('version',build);
    const plays=[], ids=new Set();
    for(let n=0;n<=4;n++){
      if(n)await wait(750);
      const r=await watch(page,surface,n);plays.push(r);
      if(!r.lit||!queues)break;
      ids.add(r.id);
    }
    if(plays.length===5&&plays[4].lit) {
      await wait(750);
      const row=await page.evaluate(async()=>{
        const tick=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const t=performance.now();
        openGuide();await tick();
        const opened=performance.now();
        const now=document.getElementById('rsV6GuideNow-11')?.textContent;
        const next=document.getElementById('rsV6GuideNext-11')?.textContent;
        const visible=!!document.getElementById('rsV6GuideRow-11')?.getClientRects().length;
        closeGuide();await tick();
        return {now,next,visible,open:Math.round(opened-t),close:Math.round(performance.now()-opened)};
      });
      const follow=await watch(page,surface,5);
      const matched=row.visible&&row.now===plays[4].played&&row.next===follow.played&&follow.guide==='match';
      print('guide',{surface,...row,matched});
      if(!matched||!follow.lit||ids.has(follow.id)||!follow.repair)process.exitCode=1;
    }
    const summary={surface,queues,visible:plays.filter(x=>x.lit).length,distinct:ids.size,
      matched:plays.filter(x=>x.guide==='match').length,missing:plays.filter(x=>x.guide==='pending').length};
    print('summary',summary);
    if(!queues||ids.size!==5||summary.matched!==4||plays.some(x=>!x.repair))process.exitCode=1;
  }finally{await context.close();}
}
(async()=>{
  await boot();
  const browser=await chromium.launch({headless:true,channel:'chrome',args:['--mute-audio','--autoplay-policy=no-user-gesture-required']});
  try{for(const surface of ['desktop','mobile'])await visit(browser,surface);}
  finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
