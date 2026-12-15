const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {test} = require('node:test');
const sender = require('../assets/nest-cast-sender.js');
const NS = 'urn:x-cast:com.realsignal.dial';
const flush = async () => { for (let i=0;i<8;i++) await Promise.resolve(); };

function fixture(surface) {
  const source = fs.readFileSync(path.join(__dirname, `../the_dial_${surface}.html`), 'utf8');
  const from = source.indexOf('/* ===================== Chromecast sender + receiver handoff');
  const block = source.slice(from, source.indexOf('</script>', from));
  const nodes={}, events={}, messages=[], timers=new Map(), tunes=[], signals=[];
  let listener, requests=0, killed=0, skips=0, ended=0, id=0, random=0;
  const session={
    getSessionId:()=> 'cast-session-1', getSessionState:()=> 'SESSION_STARTED',
    addMessageListener(ns, fn){ assert.equal(ns,NS);listener=fn; },
    removeMessageListener(ns, fn){if(listener===fn)listener=null;},
    sendMessage(ns, data){ assert.equal(ns,NS);messages.push(data);return Promise.resolve(); },
    endSession(){ended++;}
  };
  const sdkContext={
    setOptions(){}, getCastState:()=> 'NOT_CONNECTED', getCurrentSession:()=>session,
    addEventListener(type,fn){(events[type] ||= []).push(fn);},
    requestSession(){requests++;return Promise.resolve(session);}
  };
  const framework={CastContext:{getInstance:()=>sdkContext},
    CastContextEventType:{CAST_STATE_CHANGED:'cast-state',SESSION_STATE_CHANGED:'session-state'},
    SessionState:{SESSION_STARTED:'SESSION_STARTED',SESSION_RESUMED:'SESSION_RESUMED',SESSION_ENDED:'SESSION_ENDED',SESSION_START_FAILED:'SESSION_START_FAILED'}};
  const get=id=> nodes[id] ||= {hidden:false,disabled:false,addEventListener(type,fn){events[id+type]=fn;},showModal(){this.open=true;},close(){this.open=false;}};
  const movie={id:'movie-1',url:'https://archive.org/download/example/film.mp4',title:'Selected Film'};
  const context={
    URL, URLSearchParams, console, Uint8Array,
    location:new URL(`https://esfsfestgfse.github.io/Archivetv/the_dial_${surface}.html`),
    navigator:{userAgent:'Chrome'}, document:{body:{classList:{add(){},remove(){}}}},
    $:get, store:{get(key,fallback){return fallback;},set(){}},
    powered:true,token:25,curNum:10,vol:0.5,muted:false,tube:null,castLiveSelection:null,gwrap:{classList:{remove(){}}},
    curVideo:{currentTime:84,duration:600,paused:false},
    curItem:{id:movie.id,ch:10,castTuneToken:25,castMedia:movie},
    performance:{now:()=>50}, quickBanner(){}, setSig(name,label){signals.push({name,label});},
    byNum(num){return {num,nm:'Channel '+num,source:num===401?'weather':undefined};},
    publicLineupChannels:()=>Array.from({length:289},(_,i)=>({num:i===288?999:i+1,nm:'Channel '+i,cat:'tv'})),
    setTimeout(fn,delay){timers.set(++id,{fn,delay});return id;},clearTimeout(key){timers.delete(key);},
    setInterval(){return ++id;},clearInterval(){},
    killMedia(){killed++;context.curVideo=null;},
    tuneNum(num,programId,_,resume){tunes.push({num,programId,resume});},skipOne(){skips++;}
  };
  context.window={
    RealSignalNestCast:sender,cast:{framework},__rsCastSdkReady:true,__rsCastSdkRetryCount:0,
    REALSIGNAL_CAST_RECEIVER_ID:'A0A5CD01',location:context.location,
    crypto:{getRandomValues(bytes){bytes.fill(++random);}},
    addEventListener(type,fn){(events[type] ||= []).push(fn);},
    setTimeout:context.setTimeout,clearTimeout:context.clearTimeout,
    setInterval:context.setInterval,clearInterval:context.clearInterval,
    document:context.document
  };
  context.window.parent=context.window;
  context.cast=context.window.cast;
  context.chrome={cast:{AutoJoinPolicy:{ORIGIN_SCOPED:'origin'}}};
  vm.runInNewContext(block,context);
  return {
    context,nodes,events,messages,timers,tunes,signals,session,
    requests:()=>requests,killed:()=>killed,skips:()=>skips,ended:()=>ended,
    report(event,playback={},packet,launch=messages.find(m=>m.type==='REALSIGNAL_COMPANION_HELLO')?.launch){
      listener?.(NS,JSON.stringify({type:'REALSIGNAL_SCREEN_REPORT',launch,event,playback,...(packet?{packet}:{})}));
    },
    lifecycle(state,endedSession=session){for(const fn of events['session-state']||[])fn({sessionState:state,session:endedSession});}
  };
}

for(const surface of ['mobile','desktop']) {
  test(`${surface}: Cast connects directly and preserves selected media until the screen is ready`,async()=>{
    const f=fixture(surface);
    f.context.window.__rsCastRequest();
    await flush();
    assert.equal(f.requests(),1,'main Cast action opens the native device chooser');
    assert.notEqual(f.nodes.nestCastDialog?.open,true,'no helper dialog is required');
    const hello=f.messages.find(m=>m.type==='REALSIGNAL_COMPANION_HELLO');
    assert.ok(hello?.launch,'request the hosted custom screen');
    assert.equal(f.killed(),0,'local video survives receiver startup');
    assert.equal(f.context.window.__rsCastPublishMedia({id:'locally-advanced',url:'https://archive.org/download/example/next.mp4'}, {num:10}),false,'local Next during startup cannot bypass the ready gate');
    assert.equal(f.messages.filter(m=>m.type==='REALSIGNAL_TUNE').length,0);
    f.report('ready',{},undefined,'old-launch-identity');
    assert.equal(f.killed(),0,'old receiver cannot steal playback');
    f.report('ready');
    await flush();
    assert.equal(f.killed(),1);
    const tune=f.messages.find(m=>m.type==='REALSIGNAL_TUNE');
    assert.equal(tune.media.url,'https://archive.org/download/example/film.mp4');
    assert.equal(tune.media.currentTime,84);
    assert.equal(tune.state.volume,0.5);
    assert.ok(!tune.media.alts.some(url=>/192\.168\.|127\.0\.0\.1/.test(url)),'no default LAN relay dependency');
    assert.equal(f.signals.at(-1).name,'tuning','wait for real playback before ON AIR');
    f.lifecycle('SESSION_STARTED');f.lifecycle('SESSION_RESUMED');f.report('ready');
    assert.equal(f.messages.filter(m=>m.type==='REALSIGNAL_TUNE').length,1,'duplicate SDK events do not reload media');
    const identity={channel:10,programId:tune.media.programId,sessionId:tune.media.sessionId};
    f.report('packet',identity,{...identity,type:'REALSIGNAL_CAST_OK',sessionId:'old-program'});
    assert.equal(f.signals.at(-1).name,'tuning');
    f.report('packet',{...identity,currentTime:88,paused:false},{...identity,type:'REALSIGNAL_CAST_OK',currentTime:88});
    assert.equal(f.signals.at(-1).name,'live');
    f.lifecycle('SESSION_ENDED',{getSessionId:()=> 'retired-session'});
    assert.equal(f.context.window.__rsCastIsConnected(),true,'old SDK end events cannot terminate the current session');
    f.context.window.__rsCastGuideSync(true);
    const guide=f.messages.at(-1);
    assert.equal(guide.type,'REALSIGNAL_GUIDE');assert.equal(guide.items.length,289);assert.equal(guide.items.at(-1).num,999);
    f.report('packet',identity,{...identity,type:'REALSIGNAL_COMMAND',action:'NEXT'});
    assert.equal(f.skips(),1,'touch Next selects inside Signal');
    f.report('packet',identity,{...identity,type:'REALSIGNAL_COMMAND',action:'TUNE',channel:999});
    assert.equal(f.tunes.at(-1).num,999,'the last guide row can tune through Signal');
    f.report('heartbeat',{...identity,currentTime:324,paused:true});
    f.context.window.__rsCastTogglePlayback();
    assert.equal(f.messages.at(-1).action,'PLAY');
    assert.equal(f.messages.at(-1).sessionId,identity.sessionId,'controls identify the active program');
    f.lifecycle('SESSION_ENDED');
    assert.equal(f.context.window.__rsCastIsConnected(),false);
    for(const timer of [...f.timers.values()].filter(t=>t.delay===0))timer.fn();
    const resumed=f.tunes.at(-1);
    assert.equal(resumed.programId,'movie-1');
    assert.equal(resumed.resume.item.url,tune.media.url);
    assert.equal(resumed.resume.seconds,324,'resume the exact confirmed playhead');
  });

  test(`${surface}: ending startup and an unsupported channel retain local media`,async()=>{
    const f=fixture(surface);
    f.context.window.__rsCastRequest();await flush();
    f.lifecycle('SESSION_ENDED');f.report('ready');await flush();
    assert.equal(f.killed(),0);
    assert.equal(f.context.window.__rsCastIsConnected(),false);
    const g=fixture(surface);g.context.curNum=401;g.context.curItem=null;
    g.context.window.__rsCastRequest();await flush();g.report('ready');await flush();
    assert.equal(g.killed(),0,'data channel continues locally');
    assert.equal(g.context.window.__rsCastIsConnected(),false);
    assert.equal(g.ended(),1,'end the unused owned screen');
  });

  test(`${surface}: a custom receiver can end after a built-in Cast session`,async()=>{
    const f=fixture(surface);f.context.window.__rsCastRequest();await flush();f.report('ready');
    f.lifecycle('SESSION_ENDED');
    f.context.store.get=(key,fallback)=>key==='castReceiverId'?'ABCDEF12':fallback;
    f.session.getSessionId=()=> 'custom-session';
    f.context.window.__rsCastRequest();await flush();
    assert.equal(f.context.window.__rsCastIsConnected(),true);
    f.lifecycle('SESSION_ENDED');
    assert.equal(f.context.window.__rsCastIsConnected(),false,'ending a custom receiver clears remote mode');
  });
}
