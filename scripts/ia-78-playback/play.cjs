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

async function watch(page, surface, n, channel, pass){
  const action=await page.evaluate(({n,channel})=>{
    const prior=curItem?.id;
    const next=n?guidePlaybackSnapshot(byNum(channel)).next:null;
    const warm=Object.values(iaMediaWarmers).filter(w=>Number(w.channel)===channel).map(w=>w.el.readyState);
    const ch=byNum(channel);
    const inventory=RealSignalIAShelf.client().rows(String(channel)).map(i=>{
      const w=iaMediaWarmers[iaMediaWarmKey(ch,i)];
      return {series:i.identifier.split('::')[0],deferred:iaWarmDeferred(ch,i),state:w?.el.readyState,
        network:w?.el.networkState,progress:!!w?.receiving,rolling:!!w?.onDecoded,proof:i.media.verification,
        allowed:iaCachedProgramAllowed(ch,i,slotFor(ch,0,{preview:true})),requested:w?.requested,exact:w?.el.currentSrc===i.media.url};
    });
    const start=performance.now();
    if(n)void skipOne();
    else{powered=true;muted=true;document.body.classList.add('atv-powered');void tuneNum(channel);}
    return {channel,prior,next:next?.id,title:next?.title,preparing:next?.preparing,start,warm,inventory};
  },{n,channel});
  let decoded, lit, result;
  for(let until=Date.now()+18000; Date.now()<until;){
    const frame=await page.evaluate(({prior,start,channel})=>{
      const v=curVideo;
      if(!v||v.paused||v.readyState<2||v.currentTime<0.1||v.videoWidth<=0||curItem?.id===prior||curItem?.ch!==channel||
        getComputedStyle(v).visibility==='hidden'||getComputedStyle(v).opacity==='0')return;
      const {x,y,width,height}=v.getBoundingClientRect();
      if(width<8||height<8)return;
      return {id:curItem.id,title:curItem.title,host:new URL(v.currentSrc).hostname,cue:new URL(v.currentSrc).hash.match(/^#t=([0-9.]+)$/)?.[1],repair:iaRepairEnabled(byNum(channel)),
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
  const outcome={surface,channel,pass,n,decoded,lit,played:result?.title,listed:action.title,preparing:!!action.preparing,host:result?.host,cue:result?.cue,repair:result?.repair,
    guide:!n?'opening':!action.next?'pending':result?.id===action.next?'match':'mismatch',ready:action.warm};
  print('picture',outcome);if(n&&outcome.guide!=='match')print('candidates',action.inventory);
  return {...outcome,id:result?.id};
}

async function viewerLink(){
  if(process.env.RS_LAB)return {post:(path,body)=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json'},body,signal:AbortSignal.timeout(11000)}),close(){}};
  const ws=new WebSocket(base.replace(/^http/,'ws')+'/viewer'),pending=new Map();
  let seq=0;
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{ws.close();reject(Error('Preview viewer connection timeout'));},11000);
    ws.onopen=()=>{clearTimeout(timer);resolve();};
    ws.onerror=()=>{clearTimeout(timer);reject(Error('Preview viewer connection failed'));};
  });
  ws.onmessage=({data})=>{
    const reply=JSON.parse(data),p=pending.get(reply.seq);
    if(!p)return;
    pending.delete(reply.seq);clearTimeout(p.timer);
    p.resolve(new Response(reply.body||null,{status:reply.status,headers:reply.headers}));
  };
  ws.onclose=()=>{
    for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('Lost preview viewer state'));}
    pending.clear();
  };
  return {
    post(path,body){
      const id=++seq;
      return new Promise((resolve,reject)=>{
        if(ws.readyState!==1)return reject(Error('Preview viewer unavailable'));
        const timer=setTimeout(()=>{pending.delete(id);reject(Error('Preview response timeout'));},11000);
        pending.set(id,{resolve,reject,timer});
        ws.send(JSON.stringify({seq:id,path,body}));
      });
    },
    close(){ws.close();}
  };
}

async function visit(browser,surface){
  const link=await viewerLink();
  const mobile=surface==='mobile';
  const context=await browser.newContext({viewport:mobile?{width:412,height:870}:{width:1440,height:900},
    isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
  const page=await context.newPage();
  let queues=0, viewer, starts=0;
  const instances=new Set();
  // Queue health cannot diagnose Archive edge outages. Keep only host,
  // response status and elapsed time. Never log media URLs or session data.
  const media=new WeakMap(), status={};
  page.on('request',r=>{
    if(r.resourceType()==='media'&&/(^|\.)archive\.org$/.test(new URL(r.url()).hostname))media.set(r,Date.now());
  });
  page.on('response',r=>{
    if(!media.has(r.request()))return;
    const ms=Date.now()-media.get(r.request()),code=r.status();
    status[code]=(status[code]||0)+1;
    if(code>=400||ms>=2000)print('edge',{surface,host:new URL(r.url()).hostname,code,ms});
  });
  page.on('requestfailed',r=>{
    if(!media.has(r))return;
    const code=r.failure()?.errorText||'unknown';
    status[code]=(status[code]||0)+1;
  });
  const seen=new Set();
  const started=new Set();
  page.on('pageerror',e=>print('error',e.message.slice(0,110)));
  await page.route('**/*',async route=>{
    const req=route.request(), url=new URL(req.url());
    if(req.url().startsWith(player)){
      const name=url.pathname.slice('/Archivetv/'.length);
      if(/^(the_dial_(mobile|desktop)\.html|assets\/[a-zA-Z0-9._/-]+|[a-z0-9_-]+\.js)$/.test(name)&&!name.includes('..')&&fs.existsSync(name))return route.fulfill({path:name});
    }
    if(/^\/api\/v3\/ia\/(queue|playback)$/.test(url.pathname)&&req.method()==='POST'){
      const payload=req.postDataJSON();
      viewer ||= payload.sessionId;
      if(!viewer||payload.sessionId!==viewer)throw Error('Viewer continuity lost');
      const t=Date.now();
      try{
        const result=await link.post(url.pathname,req.postData());
        const raw=await result.text();
        const worker=result.headers.get('x-rs-test-instance');
        if(worker&&!instances.has(worker)){
          instances.add(worker);
          print('instance',{surface,number:instances.size,event:payload.event||'queue',channel:payload.channel});
        }
        if(payload.event==='started'&&result.ok){starts++;started.add(payload.id);}
        if(payload.event&&!result.ok)print('reportMiss',{surface,channel:payload.channel,status:result.status,event:payload.event,
          reason:raw.includes('playback identity not reserved')?'unreserved':'other'});
        if(!payload.event&&!payload.sessionRefill)print('resume',{surface,channel:payload.channel,history:payload.viewerRecentIds?.length||0});
        if(url.pathname.endsWith('/queue')){
          const data=JSON.parse(raw), items=data.items||[];
          const deferred=new Set(req.postDataJSON()?.warmDeferredIds||[]);
          const returned=items.filter(i=>deferred.has(i.identifier)).length;
          if(returned)process.exitCode=1;
          if(result.ok&&items.length&&(process.env.RS_LAB||result.headers.get('x-rs-preview')==='7.8'))queues++;
          print('queue',{surface,repair:payload.iaRepair===true,channel:payload.channel,deferred:deferred.size,returned,ms:Date.now()-t,status:result.status,source:result.headers.get('x-realsignal-source'),
            ready:items.length,hosts:items.map(i=>i.media?.url&&new URL(i.media.url).hostname),error:data.error});
        }
        return route.fulfill({status:result.status,body:raw,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'}});
      }catch(e){print('error',e.message.slice(0,106));}
    }
    if(req.method()==='GET'&&/(^|\.)archive\.org$/.test(url.hostname))return route.continue();
    return route.abort();
  });
  try{
    for(const pass of ['initial','return']){
      if(pass==='return'){
        await wait(450);
        const stored=await page.evaluate(()=>localStorage.getItem('realsignal:v2-session'));
        if(!stored||stored!==viewer)throw Error('Viewer was not persisted');
        await page.goto('about:blank');
      }
      await page.goto(player+'the_dial_'+surface+'.html?channel=11&build=7.8.0&telemetry=0&remoteTelemetry=0&r2Telemetry=0&playbackAudit=1&silentCheck=1',{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>typeof tuneNum==='function'&&typeof skipOne==='function'&&window.RealSignalGuideContract!=null);
      await page.evaluate(()=>document.getElementById('splashGo')?.click());
      await wait(400);
      const build=await page.evaluate(()=>window.__ATV_BUILD);
      if(!build?.startsWith('7.8.0-'))throw Error('Unexpected player version');
      print('version',build);
      for(const channel of [11,10]){
        const count=pass==='return'?1:channel===11?5:3;
        const plays=[];
        for(let n=0;n<=count;n++){
          if(n)await wait(750);
          let row;
          if(n===count){
            row=await page.evaluate(async ch=>{
              const tick=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
              const t=performance.now();
              openGuide();await tick();
              const opened=performance.now();
              const now=document.getElementById('rsV6GuideNow-'+ch)?.textContent;
              const next=document.getElementById('rsV6GuideNext-'+ch)?.textContent;
              const visible=!!document.getElementById('rsV6GuideRow-'+ch)?.getClientRects().length;
              const offered=tuneIARepair.guideOffer;
              const preparing=!!offered&&offered.token===token&&offered.channel===ch&&offered.until>Date.now();
              closeGuide();await tick();
              return {now,next,visible,preparing,open:Math.round(opened-t),close:Math.round(performance.now()-opened)};
            },channel);
          }
          const r=await watch(page,surface,n,channel,pass);
          if(row){
            const matched=row.visible&&row.now===plays.at(-1).played&&row.next===r.played&&r.guide==='match';
            print('guide',{surface,channel,pass,...row,atClick:r.listed,matched});
            if(!matched)process.exitCode=1;
          }
          if(!r.lit||!r.repair||n&&r.guide!=='match')process.exitCode=1;
          if(!r.lit)break;
          if(seen.has(r.id)){print('repeat',{channel,pass,title:r.played});process.exitCode=1;}
          seen.add(r.id);plays.push(r);
        }
        print('summary',{surface,channel,pass,visible:plays.length,matched:plays.filter(x=>x.guide==='match').length});
      }
    }
    await wait(450);
    print('history',{surface,queues,starts,distinct:seen.size,instances:instances.size,status});
    const missing=[...seen].filter(id=>!started.has(id));
    if(missing.length)print('unconfirmed',{surface,series:missing.map(id=>id.split('::')[0])});
    if(!queues||starts<14||seen.size!==14||missing.length||!process.env.RS_LAB&&instances.size!==1)process.exitCode=1;
  }finally{link.close();await context.close();}
}
(async()=>{
  await boot();
  const browser=await chromium.launch({headless:true,channel:'chrome',args:['--mute-audio','--autoplay-policy=no-user-gesture-required']});
  try{for(const surface of ['desktop','mobile'])await visit(browser,surface);}
  finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
