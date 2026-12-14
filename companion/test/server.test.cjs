const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {setImmediate:nextTurn}=require('node:timers/promises');
const {createCompanion}=require('../server.cjs');
async function fixture(t,{cast={},...options}={}){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'signal-cast-'));
  const launches=[];
  const server=await createCompanion({
    dataDir:dir,deviceHost:'127.0.0.1',localAddress:'127.0.0.1',discover:async()=>[],...options,
    cast:{
      launchDashboard:async p=>{launches.push(p);return {appId:'84912283',sessionId:'dashboard-session'};},
      stopReceiver:async()=>({stopped:true}),
      ...cast,
    },
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  const api=async(route,body,headers={})=>{
    const response=await fetch(base+route,body===undefined?{}:{
      method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body),
    });
    return {status:response.status,value:await response.json()};
  };
  t.after(async()=>{
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
    await fs.rm(dir,{recursive:true,force:true});
  });
  return {server,base,api,launches};
}
async function connect(f,t){const connected=await f.api('/api/signal/connect',{clientId:'a'.repeat(32)});const lease=connected.value.lease;const launch=new URL(f.launches.at(-1).url).searchParams.get('launch');const abort=new AbortController();const response=await fetch(f.base+'/api/signal/events?role=controller&lease='+lease,{signal:abort.signal});const reader=response.body.getReader();await reader.read();t.after(()=>abort.abort());return {lease,launch,reader};}
const packet={type:'REALSIGNAL_TUNE',channel:624,media:{programId:'same-film',sessionId:'current',title:'Signal movie',url:'https://archive.org/download/item/film.mp4',type:'video',currentTime:44,duration:900}};
test('companion is Signal-only and Cast launch alone is not a connection',async t=>{const f=await fixture(t);const data=await f.api('/api/bootstrap');assert.equal(data.value.app,'RealSignal Cast');assert.equal(data.value.catalog,undefined);const c=await connect(f,t);assert.equal((await f.api('/api/state')).value.connected,false);await f.api('/api/signal/report',{launch:c.launch,event:'ready'});assert.equal((await f.api('/api/state')).value.connected,true);assert.equal((await f.api('/api/library',{title:'unrelated'})).status,404);});
test('only the current lease can send a Signal program and offset',async t=>{const f=await fixture(t);const c=await connect(f,t);assert.equal((await f.api('/api/signal/packet',{lease:'wrong',packet})).status,409);assert.equal((await f.api('/api/signal/packet',{lease:c.lease,packet})).status,200);const state=(await f.api('/api/state')).value;assert.equal(state.channel,624);assert.equal(state.program.id,'same-film');assert.equal(state.playback.currentTime,44);});
test('stale receiver endings and replaced launch reports cannot change current Signal session',async t=>{const f=await fixture(t);const c=await connect(f,t);await f.api('/api/signal/packet',{lease:c.lease,packet});const bad=await f.api('/api/signal/report',{launch:c.launch,event:'packet',packet:{type:'REALSIGNAL_CAST_ENDED',channel:624,programId:'same-film',sessionId:'older'}});assert.equal(bad.value.ignored,true);await f.api('/api/signal/disconnect',{lease:c.lease});await f.api('/api/signal/report',{launch:c.launch,event:'ready'});assert.equal((await f.api('/api/state')).value.connected,false);});
test('external pages cannot control the local API and local addresses are not media sources',async t=>{const f=await fixture(t);assert.equal((await f.api('/api/signal/connect',{clientId:'x'.repeat(32)},{origin:'https://attacker.example'})).status,403);const c=await connect(f,t);assert.ok((await f.api('/api/signal/packet',{lease:c.lease,packet:{...packet,media:{...packet.media,url:'http://192.168.1.1/'}}})).status>=400);});
test('guide and channel touch controls return to Signal instead of an independent catalog',async t=>{const f=await fixture(t);const c=await connect(f,t);await f.api('/api/signal/packet',{lease:c.lease,packet});assert.equal((await f.api('/api/remote',{action:'NEXT'})).status,200);let found=false;for(let i=0;i<4;i++){const chunk=await c.reader.read();if(Buffer.from(chunk.value).toString().includes('"action":"NEXT"')){found=true;break;}}assert.equal(found,true);});
test('a replaced controller cannot poll another controller status',async t=>{const f=await fixture(t);const first=await connect(f,t);await f.api('/api/signal/connect',{clientId:'b'.repeat(32)});assert.equal((await f.api('/api/state?lease='+first.lease)).status,409);});
test('remote endpoint cannot be used to send a different protocol packet',async t=>{const f=await fixture(t);await connect(f,t);assert.equal((await f.api('/api/remote',{type:'REALSIGNAL_STATE',action:'NEXT',channel:2})).status,200);assert.equal((await f.api('/api/state')).value.program,null);});
test('disconnect without an owned session cannot stop an unrelated display app',async t=>{const f=await fixture(t);assert.equal((await f.api('/api/signal/disconnect',{})).status,200);assert.equal((await f.api('/api/state')).value.connected,false);});

test('the custom receiver relays the same program, frames and complete guide without native UI',async t=>{
 let options,closed=false;const sent=[];
 const f=await fixture(t,{cast:{openSignalReceiver:async input=>{options=input;return {appId:'A0A5CD01',sessionId:'custom-session',send:async p=>{sent.push(p);},close(){closed=true;}};}}});
 const result=await f.api('/api/signal/connect',{clientId:'c'.repeat(32)});
 assert.equal(f.launches.length,0);assert.ok(options);const lease=result.value.lease;
 options.onMessage({type:'REALSIGNAL_SCREEN_REPORT',launch:options.launch,event:'ready'});
 const abort=new AbortController();t.after(()=>abort.abort());const events=await fetch(f.base+'/api/signal/events?role=controller&lease='+lease,{signal:abort.signal});await events.body.getReader().read();
 await f.api('/api/signal/packet',{lease,packet});
 assert.equal(sent.at(-1).media.programId,packet.media.programId);assert.equal(sent.at(-1).media.currentTime,44);
 assert.equal(new URL(sent.at(-1).media.url).searchParams.get('url'),packet.media.url);
 const items=Array.from({length:289},(_,i)=>({num:i===288?999:i+1,name:'Channel '+i}));await f.api('/api/signal/packet',{lease,packet:{type:'REALSIGNAL_GUIDE',open:true,items}});assert.equal(sent.at(-1).items.length,289);
 options.onMessage({type:'REALSIGNAL_SCREEN_REPORT',launch:options.launch,event:'playback',playback:{programId:packet.media.programId,sessionId:packet.media.sessionId,paused:false,currentTime:47,videoWidth:854,videoHeight:480,decodedFrames:100}});
 options.onMessage({type:'REALSIGNAL_SCREEN_REPORT',launch:'older',event:'playback',playback:{currentTime:0}});
 const state=(await f.api('/api/state')).value;assert.equal(state.nativePlayer,false);assert.equal(state.connected,true);assert.equal(state.playback.currentTime,47);assert.equal(state.playback.decodedFrames,100);
 await f.api('/api/signal/packet',{lease,packet:{...packet,media:{...packet.media,sessionId:'new-program'}}});
 const count=sent.length;await f.api('/api/signal/packet',{lease,packet:{type:'REALSIGNAL_COMMAND',action:'PAUSE',programId:packet.media.programId,sessionId:packet.media.sessionId}});
 assert.equal(sent.length,count,'a late pause must not be redirected to the next program');
 await f.api('/api/signal/disconnect',{lease});assert.equal(closed,true);
});

test('unexpected custom transport loss stops only its captured receiver session',async t=>{
 let callbacks;const stops=[];
 const f=await fixture(t,{cast:{openSignalReceiver:async options=>{callbacks=options;return {sessionId:'our-custom-session',send:async()=>{},close(){}};},stopReceiver:async p=>{stops.push(p);return {stopped:true};}}});
 await f.api('/api/signal/connect',{clientId:'d'.repeat(32)});callbacks.onClose(Error('Network interrupted'));await nextTurn();
 assert.equal((await f.api('/api/state')).value.connected,false);assert.equal(stops.length,1);assert.equal(stops[0].expectedSessionId,'our-custom-session');
});

const nativeStatus={
  appId:'CC1AD845',sessionId:'native-session',mediaSessionId:61,playerState:'BUFFERING',
  currentTime:62.25,duration:900,
};

function blockedPlayback(launch,identity={}){
  return {
    event:'playback',launch,
    playback:{programId:packet.media.programId,sessionId:packet.media.sessionId,currentTime:62.25,
      duration:900,paused:true,autoplayBlocked:true,...identity},
  };
}

test('DashCast remains the default player when autoplay requires a physical tap',async t=>{
 const starts=[];const f=await fixture(t,{cast:{playMedia:async request=>{starts.push(request);return nativeStatus;},setReceiverVolume:async()=>{}}});
 const c=await connect(f,t);await f.api('/api/signal/packet',{lease:c.lease,packet});
 await f.api('/api/signal/report',blockedPlayback(c.launch));await nextTurn();
 assert.deepEqual(starts,[]);const state=(await f.api('/api/state')).value;
 assert.equal(state.nativePlayer,false);assert.equal(state.program.id,packet.media.programId);
});

test('a blocked report for the current program loads that URL and its reported offset in native Cast',
  {timeout:2000},async t=>{
    const starts=[];
    const fallbackReady=Promise.withResolvers();
    const f=await fixture(t,{
      cast:{
        playMedia:async request=>{starts.push(request);return nativeStatus;},
        setReceiverVolume:async()=>{fallbackReady.resolve();},
      },
      nativePollMs:60000,
      nativeFallback:true,
    });
    const c=await connect(f,t);
    assert.equal((await f.api('/api/signal/packet',{lease:c.lease,packet})).status,200);
    assert.equal((await f.api('/api/signal/report',blockedPlayback(c.launch))).status,200);
    await fallbackReady.promise;
    assert.deepEqual(starts,[{
      host:'127.0.0.1',
      media:{
        url:f.base+'/api/media?url='+encodeURIComponent(packet.media.url),
        title:packet.media.title,contentType:'video/mp4',live:false,
      },
      startTime:62.25,
    }]);
    const {value:state}=await f.api('/api/state');
    assert.equal(state.nativePlayer,true);
    assert.equal(state.program.id,packet.media.programId);
    assert.equal(state.playback.currentTime,62.25);
  });

test('stale autoplay reports cannot start native casting for the replacement program',async t=>{
  const starts=[];
  const f=await fixture(t,{
    cast:{playMedia:async request=>{starts.push(request);return nativeStatus;},setReceiverVolume:async()=>{}},
    nativePollMs:60000,
  });
  const c=await connect(f,t);
  await f.api('/api/signal/packet',{lease:c.lease,packet});
  for(const identity of [{sessionId:'older'},{programId:'unrelated-film'},{sessionId:null}]){
    assert.equal((await f.api('/api/signal/report',blockedPlayback(c.launch,identity))).status,200);
  }
  await nextTurn();
  assert.deepEqual(starts,[]);
  const {value:state}=await f.api('/api/state');
  assert.equal(state.nativePlayer,false);
  assert.equal(state.playback.currentTime,44);
});

test('disconnect does not stop another sender’s media in the same native app session',
  {timeout:2000},async t=>{
    const fallbackReady=Promise.withResolvers();
    const stoppedApps=[];
    const stoppedMedia=[];
    const foreignStatus={...nativeStatus,mediaSessionId:62};
    const f=await fixture(t,{
      cast:{
        playMedia:async()=>nativeStatus,
        setReceiverVolume:async()=>{fallbackReady.resolve();},
        getMediaStatus:async()=>foreignStatus,
        stopReceiver:async options=>{stoppedApps.push(options);return {stopped:true};},
        mediaCommand:async options=>{
          if(options.expectedMediaSessionId===nativeStatus.mediaSessionId)return foreignStatus;
          stoppedMedia.push(options);
          return foreignStatus;
        },
      },
      nativePollMs:60000,
      nativeFallback:true,
    });
    const c=await connect(f,t);
    await f.api('/api/signal/packet',{lease:c.lease,packet});
    await f.api('/api/signal/report',blockedPlayback(c.launch));
    await fallbackReady.promise;
    assert.equal((await f.api('/api/signal/disconnect',{lease:c.lease})).status,200);
    assert.deepEqual(stoppedApps,[]);
    assert.deepEqual(stoppedMedia,[]);
    assert.equal((await f.api('/api/state')).value.nativePlayer,false);
  });
