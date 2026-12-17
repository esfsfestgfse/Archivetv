const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
(async()=>{
  for(const file of ['the_dial_desktop.html','the_dial_mobile.html']){
    const html=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
    const tune=html.slice(html.indexOf('async function tuneV2Preview('),html.indexOf('\nfunction v2TuneRefreshed'));
    const items=Array.from({length:6},(_,i)=>({id:`youtube:item-${i}`,type:'embed',provider:'YouTube',title:`Full program ${i}`,duration:1500,meta:{}}));
    let rejects=0,remembers=0,retries=0;
    const state={items,cursor:0};
    const ctx={window:{},token:1,powered:true,curNum:555,V2_PREVIEW_PROFILES:{cartoons:{name:'Cartoons'}},v2PreviewState:{555:state},v2PreviewInflight:{},V2_SOURCE_READY_BUFFER:5,v2FreshCursor(){},v2YouTubeSDKEnabled:()=>true,playV2Embed:async()=>null,v2Reject(){rejects++;},v2Remember(){remembers++;},refreshGuideData(){},setChanStatus(){},showOv(){},clearTimeout(){},setTimeout(){retries++;},retryTimer:null};
    for(const name of ['v2SourceProgramAllowed','v2PruneSourcePrograms','v2CanPrepareYouTube']){const line=html.split(/\r?\n/).find(line=>line.startsWith('function '+name+'('));if(line)vm.runInNewContext(line,ctx);}
    vm.runInNewContext(tune,ctx);await ctx.tuneV2Preview({num:555,previewKey:'cartoons'},null,1);
    assert.equal(state.items.length,6,`${file}: transient player startup must preserve the catalog`);
    assert.equal(rejects,0,`${file}: startup timeout is not a bad-video rejection`);
    assert.equal(remembers,0,`${file}: unplayed item must not enter viewing history`);
    assert.equal(retries,0,`${file}: do not rebuild the player endlessly`);
    assert.ok(items.every(item=>!item.meta.verification),`${file}: do not poison media verification`);
    ctx.window.__rsCastIsConnected=()=>true;ctx.playFile=async()=>true;await ctx.tuneV2Preview({num:555,previewKey:'cartoons'},null,1);
    assert.equal(remembers,1,`${file}: successful Cast playback retains YouTube freshness history`);
    const order=[];let finishCatalog;
    const early={...ctx,curNum:555,token:1,window:{RealSignalYouTubeEmbed:{prepare(){order.push('prepare');}}},vol:.7,muted:false,screenArea:{},setSig(){},v2PreviewState:{555:{items:[],cursor:0}},V2_PREVIEW_PROFILES:{cartoons:{name:'Cartoons',profileKey:'cartoon-time-machine',providers:['youtube']}},withTO:p=>p,v2LoadProfile(){order.push('catalog');return new Promise(resolve=>{finishCatalog=()=>{early.v2PreviewState[555].items=items;resolve(items);};});}};
    for(const name of ['v2SourceProgramAllowed','v2PruneSourcePrograms','v2CanPrepareYouTube']){const line=html.split(/\r?\n/).find(line=>line.startsWith('function '+name+'('));if(line)vm.runInNewContext(line,early);}
    vm.runInNewContext(tune,early);const waiting=early.tuneV2Preview({num:555,previewKey:'cartoons'},null,1);
    assert.deepEqual(order,['prepare','catalog'],`${file}: prepare synchronously before the catalog await`);finishCatalog();await waiting;
    let destroyed=0,cleared=0;
    const clean={window:{RealSignalYouTubeEmbed:{stop(){destroyed++;}}},screenArea:{querySelectorAll:()=>[]},stopTVPlayback(){},stopRadioHls(){}};
    vm.runInNewContext(html.slice(html.indexOf('function killMedia('),html.indexOf('/* FIX (structural, flagged many times)')),clean);
    clean.killMedia(true);assert.equal(destroyed,0,'compatible handoff preserves the physical YouTube player');clean.killMedia();assert.equal(destroyed,1,'leaving playback still destroys it');
    const unblock=html.slice(html.indexOf('function tryUnblockSound('),html.indexOf('\ndocument.addEventListener("pointerdown",tryUnblockSound'));
    let unmuted=0;
    const sound={window:{RealSignalYouTubeEmbed:{volume(level,muted){assert.equal(level,0.7);assert.equal(muted,false);unmuted++;return true;}}},lastGesture:0,soundBlocked:true,curVideo:null,muted:false,vol:0.7,pendingMusicRestart:null,needSound(on){this.soundBlocked=on;}};
    vm.runInNewContext(unblock,sound);sound.tryUnblockSound();
    assert.equal(unmuted,1,`${file}: user gesture restores blocked YouTube sound through the owning player`);
    let sdkCalls=0,legacyCalls=0;
    const playerCtx={window:{RealSignalYouTubeEmbed:{play(){sdkCalls++;return Promise.resolve({status:'pending'});}}},URLSearchParams,location:{search:''},token:1,powered:true,curNum:555,killMedia(){},screenArea:{innerHTML:''},performance:{now:()=>0},chanRT:{teardowns:[]},vol:.5,muted:false,playLegacyYouTubeEmbed:async()=>{legacyCalls++;return true;}};
    const enabled=html.match(/^function v2YouTubeSDKEnabled\(.*$/m);
    if(enabled)vm.runInNewContext(enabled[0],playerCtx);
    const play=html.slice(html.indexOf('function v2RecoverSourceEmbed('),html.indexOf('async function tuneV2Preview('));
    assert.ok(play.includes('onPending:'),file+' contains the playback status callback');
    vm.runInNewContext(play,playerCtx);
    assert.equal(await playerCtx.playV2Embed(items[0],{num:555},null,1),null,`${file}: the verified prepared player owns normal playback`);
    assert.equal(legacyCalls,0);assert.equal(sdkCalls,1);
    const stages=[],signals=[],banners=[],guide=[],events=[];
    let playerOptions,started=0;
    Object.assign(playerCtx,{
      hideOv(){},hideBuffer(){},setSig(state,label){signals.push(label);},
      setChanStatus(channel,label){guide.push(label);},quickBanner(label){banners.push(label);},
      curVideo:null,setCurItem(){started++;},showNow(){},bug:{classList:{remove(){}}},
      V2_PREVIEW_PROFILES:{},v2PreviewState:{},refreshGuideData(){},
    });
    playerCtx.window.__rsPlaybackAudit={source:()=> (stage,data)=>stages.push({stage,...data})};
    playerCtx.window.__rsRelease2Telemetry={record(event){events.push(event.type);}};
    playerCtx.window.RealSignalYouTubeEmbed.play=options=>{playerOptions=options;return Promise.resolve({status:'pending'});};
    await playerCtx.playV2Embed(items[0],{num:555},null,1);
    playerOptions.onPending({code:'startup-timeout',ready:false});
    assert.equal(signals.at(-1),'CONNECTING TO YOUTUBE');
    assert.equal(stages.at(-1).ready,false);
    playerOptions.onReady();
    playerOptions.onPending({code:'startup-timeout',ready:true});
    assert.equal(signals.at(-1),'STARTING YOUTUBE');
    assert.equal(stages.at(-1).ready,true);
    assert.equal(stages.at(-1).code,'startup-timeout');
    assert.deepEqual(banners,[],file+' leaves pre-roll unobstructed');
    assert.deepEqual(guide,[],file+' does not label the channel stuck from its timer');
    assert.equal(started,0,'timeout never counts as playing');
    playerOptions.onStarted();
    assert.equal(started,1,'program can start after the timeout');
    assert.equal(signals.at(-1),'ON AIR');
    assert.deepEqual(stages.map(row=>row.stage),['embed-selected','embed-pending','embed-ready','embed-pending','embed-clock-started']);
    assert.deepEqual(events,['embed-pending','embed-pending','source-success']);

    await playerCtx.playV2Embed(items[0],{num:555},null,1);
    playerOptions.onPending({code:'sdk-unavailable',ready:false});
    assert.equal(banners.at(-1),'YOUTUBE PLAYER UNAVAILABLE · USE NEXT');
    playerOptions.onPending({code:5,ready:true});
    assert.equal(banners.at(-1),'YOUTUBE PLAYER ERROR · USE PLAY OR NEXT');
    const failed={...items[0],id:'yt:failed'},seen={id:'pt:seen',type:'video',provider:'PeerTube',url:'https://example.net/seen.mp4'},fresh={...seen,id:'pt:fresh'};
    const documentary={num:539,previewKey:'documentary-desk'},documentaryState={items:[failed,seen,fresh],cursor:0,currentId:seen.id,pendingId:failed.id};
    const recovered=[],cooldowns=[];
    Object.assign(playerCtx,{curNum:539,token:2,V2_PREVIEW_PROFILES:{'documentary-desk':{name:'Documentary Desk',profileKey:'documentary-desk'}},v2PreviewState:{539:documentaryState},
      v2DocumentaryPilot:()=>null,v2Recent:()=>[seen.id],v2Rejected:()=>[],v2SourceProgramAllowed:()=>true,
      v2Reject:(key,item,delay)=>cooldowns.push([key,item.id,delay]),tuneNum:(...args)=>{recovered.push(args);playerCtx.token++;},
    });
    playerCtx.window.RealSignalYouTubeEmbed.stop=()=>{};
    await playerCtx.playV2Embed(failed,documentary,null,2);
    playerOptions.onPending({code:'startup-timeout',ready:true});
    assert.deepEqual(recovered,[],file+' leaves an ambiguous YouTube wait with the official player');
    playerOptions.onPending({code:'sdk-unavailable',ready:false});
    assert.equal(recovered.length,1,file+' recovers from confirmed SDK failure to an unseen native documentary');
    assert.deepEqual(recovered[0].slice(0,2),[539,fresh.id]);
    assert.equal(documentaryState.pendingId,fresh.id);
    assert.equal(documentaryState.items[documentaryState.cursor].id,fresh.id);
    assert.ok(!documentaryState.items.includes(failed));
    assert.equal(cooldowns[0][1],failed.id);
    assert.ok(cooldowns[0][2]>0&&cooldowns[0][2]<=120000);
    playerOptions.onPending({code:'sdk-unavailable',ready:false});
    assert.equal(recovered.length,1,'superseded SDK callback cannot tune again');
    const comedy={num:535,previewKey:'comedy-circuit'},other={...failed,id:'yt:uN9XBbUua2M'};
    const alreadyPlayed={...failed,id:'yt:lzhv6B545L0'};
    const comedyState={items:[failed,alreadyPlayed,{...failed,id:'yt:unknown'},other],cursor:0,pendingId:failed.id};
    Object.assign(playerCtx,{curNum:535,token:3,V2_PREVIEW_PROFILES:{'comedy-circuit':{name:'Comedy Circuit',profileKey:'comedy-circuit'}},v2PreviewState:{535:comedyState},v2Recent:()=>[alreadyPlayed.id]});
    await playerCtx.playV2Embed(failed,comedy,null,3);
    assert.equal(playerOptions.startupBudgetMs,8000);
    playerOptions.onPending({code:'startup-timeout',ready:true});
    assert.equal(recovered.length,1,'a soft timeout does not replace the current player');
    playerOptions.onStartupFailure({code:'startup-inactive',ready:true});
    assert.deepEqual(recovered.at(-1),[535,other.id,true],'confirmed inactivity prefers an unseen, browser-proven replacement');
    assert.equal(comedyState.pendingId,other.id);
    await playerCtx.playV2Embed(other,comedy,null,4,true);
    playerOptions.onStartupFailure({code:'startup-inactive',ready:true});
    assert.equal(recovered.length,2,'recovery cannot become a chain of automatic retunes');
    for (const [num, previewKey] of [[561,'animation-desk'],[579,'christmas-cartoon-club']]) {
      const profile = {name:previewKey, profileKey:previewKey};
      const ch = {num,previewKey,source:'v2preview'};
      const first = {...items[0], id:'yt:starting'};
      const fast = {...items[1], id:num === 561 ? 'yt:8mQk4dtQx8w' : 'yt:DbD1jPxV0PA'};
      const queue = {items:[first,items[2],fast,items[3]], cursor:0, pendingId:first.id};
      const policy = require('../assets/source-program-policy.js');
      const chosen = [];
      Object.assign(playerCtx, {
        curNum:num, byNum:()=>ch, v2PreviewState:{[num]:queue}, V2_PREVIEW_PROFILES:{[previewKey]:profile},
        v2Recent:()=>[], V2_SOURCE_READY_BUFFER:2, v2PruneSourcePrograms(){},
        tuneNum:(channel,id)=>chosen.push(id)
      });
      playerCtx.window.RealSignalSourcePrograms=policy;
      for (const prefix of ['function v2NextFreshIndex(', 'window.__v2PreviewNext=function']) {
        vm.runInNewContext(html.split(/\r?\n/).find(line=>line.startsWith(prefix)),playerCtx);
      }
      const startToken=playerCtx.token;
      await playerCtx.playV2Embed(first,ch,null,startToken);
      assert.equal(playerOptions.startupBudgetMs,8000);
      playerOptions.onPending({code:'startup-timeout',ready:true});
      assert.deepEqual(chosen,[], 'a moving pre-roll keeps its player');
      assert.equal(playerCtx.v2NextFreshIndex(profile,queue,first.id),2);
      playerOptions.onStartupFailure({code:'startup-inactive',ready:true});
      assert.deepEqual(chosen,[fast.id],'recovery honors the same unseen choice as the guide');
      assert.equal(queue.pendingId,fast.id);
      playerCtx.window.__v2PreviewNext(true);
      playerCtx.window.__v2PreviewNext(true);
      assert.deepEqual(chosen,[fast.id,items[3].id,items[2].id],'rapid presses reserve different programs before playback');
      assert.equal(queue.pendingId,items[2].id);
      assert.equal(queue.items.length,3,'only the stalled file is cooling');
    }
    playerCtx.curNum=555;playerCtx.token=1;
    playerCtx.location.search='?youtubeSDK=0';
    assert.equal(await playerCtx.playV2Embed(items[0],{num:555},null,1),true);assert.equal(legacyCalls,1);
  }
  console.log('Desktop/mobile pending YouTube startup preserves catalogs/history and stops automatic rejection loops.');
})().catch(error=>{console.error(error);process.exitCode=1;});
