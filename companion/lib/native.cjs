// Native Cast playback is used when the display browser requires a physical
// autoplay gesture. Signal remains the only owner of the program and queue.
class NativePlayer {
  constructor({cast,getHost,proxyUrl,onState,onPacket,pollMs=2200}) {
    Object.assign(this,{cast,getHost,proxyUrl,onState,onPacket});
    this.active=false;this.ready=false;this.starting=false;this.generation=0;this.queue=Promise.resolve();this.refreshing=false;
    this.timer=setInterval(()=>this.refresh().catch(()=>{}),pollMs);this.timer.unref();
  }
  identity(){return {channel:this.tune.channel,programId:this.tune.media.programId,sessionId:this.tune.media.sessionId};}
  emit(type,extra={}){this.onPacket({type,...this.identity(),title:this.tune.media.title,...extra});}
  notify(extra={}){this.onState({active:this.active,ready:this.ready,starting:this.starting,lastSeen:this.lastSeen,sessionId:this.sessionId,playback:this.playback,...extra});}
  start(tune,previous={}) {
    const generation=++this.generation;
    this.tune=tune;this.active=true;this.starting=true;this.ready=false;this.confirmed=false;this.ended=false;this.failed=false;this.stopping=false;
    const host=this.getHost(),startTime=tune.media.live?0:Number.isFinite(previous.currentTime)?previous.currentTime:tune.media.currentTime||0;
    this.startTime=startTime;this.liveBaselinePending=!!tune.media.live;
    this.playback={paused:false,currentTime:this.startTime,duration:tune.media.duration||0,volume:tune.state?.volume??.5,muted:!!tune.state?.muted,videoWidth:0,videoHeight:0,decodedFrames:0};
    this.lastSeen=Date.now();this.notify();
    const operation=this.queue.catch(()=>{}).then(async()=>{
      if(generation!==this.generation||!this.active)return;
      const media=tune.media;
      const contentType=media.contentType||(/\.m3u8?(?:[?#]|$)/i.test(media.url)?'application/vnd.apple.mpegurl':media.type==='audio'?(/\.m4a(?:[?#]|$)/i.test(media.url)?'audio/mp4':'audio/mpeg'):'video/mp4');
      let result,error;
      for(const source of [media.url,...(media.alts||[])].slice(0,4)){
        if(generation!==this.generation)return;
        try{result=await this.cast.playMedia({host,media:{url:this.proxyUrl(source),title:media.title,contentType,live:media.live},startTime});break;}catch(e){error=e;}
      }
      if(result)this.owned={host,sessionId:result.sessionId,mediaSessionId:result.mediaSessionId};
      if(generation!==this.generation||!this.active)return;
      if(!result)throw error||Error('The native player could not load this Signal program.');
      this.sessionId=result.sessionId;this.mediaSessionId=result.mediaSessionId;this.starting=false;this.ready=true;this.lastSeen=Date.now();
      await this.cast.setReceiverVolume({host,level:this.playback.volume,muted:this.playback.muted});
      if(generation!==this.generation)return;
      this.update(result);
    }).catch(error=>{
      if(generation!==this.generation||!this.active)return;
      this.starting=false;this.playback.paused=true;this.playback.error=error.message;this.notify();
      this.emit('REALSIGNAL_CAST_ERROR',{message:error.message,reason:'native-load'});
    });
    this.queue=operation;return operation;
  }
  update(result){
    this.lastSeen=Date.now();
    if(this.liveBaselinePending&&Number.isFinite(result.currentTime)){this.startTime=result.currentTime;this.liveBaselinePending=false;}
    if(Number.isFinite(result.currentTime))this.playback.currentTime=result.currentTime;
    if(Number.isFinite(result.duration))this.playback.duration=result.duration;
    this.playback.paused=!['PLAYING','BUFFERING'].includes(result.playerState);
    if(result.playerState==='PLAYING'&&!this.confirmed&&this.playback.currentTime>this.startTime+.1){this.confirmed=true;delete this.playback.error;this.emit('REALSIGNAL_CAST_OK',{currentTime:this.playback.currentTime,reason:'native-playing'});}
    if(result.playerState==='IDLE'&&!this.stopping){
      if(result.idleReason==='FINISHED'&&!this.ended){this.ended=true;this.emit('REALSIGNAL_CAST_ENDED',{reason:'native-ended'});}
      else if(result.idleReason==='ERROR'&&!this.failed){this.failed=true;this.playback.error='The native Cast player could not play this program.';this.emit('REALSIGNAL_CAST_ERROR',{reason:'native-error',message:this.playback.error});}
    }
    this.notify();
  }
  async refresh(){
    if(!this.active||this.starting||this.refreshing)return;
    this.refreshing=true;const generation=this.generation;
    try{const result=await this.cast.getMediaStatus({host:this.getHost(),timeoutMs:3500});if(generation!==this.generation||!this.active)return;if(result.appId!=='CC1AD845'||(this.sessionId&&result.sessionId!==this.sessionId)||(this.mediaSessionId!=null&&result.mediaSessionId!==this.mediaSessionId)){this.active=false;this.ready=false;this.owned=null;this.notify({replaced:true});return;}this.update(result);}
    catch(error){if(generation===this.generation){this.playback.error='The display connection was interrupted. Reconnect from Signal.';this.notify();}}
    finally{this.refreshing=false;}
  }
  async command(packet){
    const generation=this.generation;await this.queue;if(!this.active||generation!==this.generation)return;
    const host=this.getHost(),action=packet.action;
    if(action==='VOLUME'||action==='MUTE'){
      const change={host};if(action==='VOLUME'){change.level=packet.level;this.playback.volume=packet.level;}if(typeof packet.muted==='boolean'){change.muted=packet.muted;this.playback.muted=packet.muted;}await this.cast.setReceiverVolume(change);if(generation===this.generation)this.notify();return;
    }
    const mapped={PLAY:'play',PAUSE:'pause',SEEK:'seek',STOP:'stop'}[action];if(!mapped)return;
    if(action==='STOP')this.stopping=true;
    const result=await this.cast.mediaCommand({host,action:mapped,expectedSessionId:this.sessionId,expectedMediaSessionId:this.mediaSessionId,...(action==='SEEK'?{value:packet.currentTime}:{})});if(generation===this.generation&&this.active)this.update(result);
  }
  reset(){this.generation++;this.active=false;this.ready=false;this.starting=false;this.tune=null;}
  close(){this.reset();clearInterval(this.timer);}
}
module.exports={NativePlayer};
