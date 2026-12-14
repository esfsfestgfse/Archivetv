const http=require('node:http');
const fs=require('node:fs/promises');
const fsSync=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {randomUUID}=require('node:crypto');
const {proxyMedia}=require('./lib/media.cjs');
const {NativePlayer}=require('./lib/native.cjs');
const {normalizePacket,receiverPacket,localDevice,SIGNAL_URL,fault,num}=require('./lib/signal.cjs');
const address=()=>Object.values(os.networkInterfaces()).flat().find(x=>x.family==='IPv4'&&!x.internal&&/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address))?.address||'127.0.0.1';
function json(res,value,status=200){if(res.destroyed||res.writableEnded)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(value));}
async function body(req){const parts=[];let size=0;for await(const b of req){size+=b.length;if(size>256000)throw fault('Signal packet is too large.',413);parts.push(b);}try{const value=JSON.parse(Buffer.concat(parts).toString('utf8')||'{}');if(!value||typeof value!=='object'||Array.isArray(value))throw Error();return value;}catch{throw fault('Send a JSON object.');}}
async function createCompanion(options={}){
 const dataDir=options.dataDir||process.env.SIGNAL_CAST_DATA_DIR||path.join(__dirname,'data');await fs.mkdir(dataDir,{recursive:true});
 const cast=options.cast||require('./lib/cast.cjs');const discover=options.discover||(o=>require('./lib/discovery.cjs').discoverCastDevices(o));
 const localAddress=options.localAddress||process.env.SIGNAL_CAST_ADDRESS||address();const now=options.now||Date.now;
 const configPath=path.join(dataDir,'settings.json');let config={};try{config=JSON.parse(await fs.readFile(configPath,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 let deviceHost=localDevice(options.deviceHost||process.env.SIGNAL_CAST_DEVICE||config.host||'192.168.1.99');let deviceName=config.name||'Texas Tea RGS display';
 const platformMode=options.receiverMode!=='dashcast'&&typeof cast.openSignalReceiver==='function';let platform=null,platformGeneration=0;
 const controllers=new Set(),screens=new Map();let lease=null,launch=null,busy=false,lastSeen=0,lastPeer=null,lastAgent=null,sequence=0,lastError=null,signalState=null,tune=null,guide=null,ownedSession=null,ownedHost=null,orphanTimer=null;
 const empty=()=>({paused:true,currentTime:0,duration:0,volume:.5,muted:false,videoWidth:0,videoHeight:0,decodedFrames:0});let playback=empty();
 const localUrl=()=>`http://${localAddress}:${server.address()?.port||8787}`;
 const settings=()=>({deviceHost,deviceName,localUrl:localUrl(),screenUrl:localUrl()+'/screen',signalUrl:options.signalUrl||process.env.SIGNAL_CAST_APP_URL||SIGNAL_URL});
 const state=()=>{const ready=native.active?(native.starting||native.ready)&&now()-(native.lastSeen||0)<15000:lastSeen>0&&now()-lastSeen<15000;return {connected:!!lease&&ready&&controllers.size>0,screenConnected:ready,controllerConnected:!!lease&&controllers.size>0,nativePlayer:native.active,receiverMode:platformMode?'signal':'dashcast',lastSeen,lastPeer,lastAgent,deviceHost,channel:tune?.channel||signalState?.channel||0,channelName:tune?.media.channelName||'',program:tune?{...tune.media,id:tune.media.programId}:null,playback,lastError};};
 const send=(res,event,data)=>{if(!res.destroyed&&!res.writableEnded)res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);};
 const pushState=()=>{for(const res of controllers)send(res,'state',state());};
 const toController=packet=>{for(const res of controllers)send(res,'packet',packet);};
 const toScreen=packet=>{let delivered=0;const wire={...packet,sequence:++sequence};if(packet.type==='REALSIGNAL_COMMAND'&&tune){wire.programId=tune.media.programId;wire.sessionId=tune.media.sessionId;}for(const[res,s]of screens)if(s.device&&s.launch===launch&&!res.destroyed){send(res,'packet',wire);delivered++;}return delivered;};
 const native=new NativePlayer({cast,getHost:()=>deviceHost,proxyUrl:u=>localUrl()+'/api/media?url='+encodeURIComponent(u),pollMs:options.nativePollMs||2200,onState:s=>{if(!lease)return;if(s.replaced){ownedSession=null;invalidate();return;}if(s.active&&tune&&native.tune?.media.sessionId===tune.media.sessionId){playback={...s.playback};if(s.sessionId){ownedSession=s.sessionId;ownedHost=deviceHost;}if(s.ready){lastSeen=now();lastPeer=deviceHost;lastAgent='Google Cast native player';}lastError=playback.error||null;pushState();}},onPacket:p=>{if(tune&&p.sessionId===tune.media.sessionId&&p.programId===tune.media.programId)toController(p);}});
 async function deliver(p){if(p.type==='REALSIGNAL_COMMAND'&&((!tune&&(p.sessionId||p.programId))||(tune&&((p.sessionId&&p.sessionId!==tune.media.sessionId)||(p.programId&&p.programId!==tune.media.programId)))))return 0;if(platform){const link=platform,wire={...p,sequence:++sequence};if(p.type==='REALSIGNAL_COMMAND'&&tune){wire.programId=tune.media.programId;wire.sessionId=tune.media.sessionId;}if(p.type==='REALSIGNAL_TUNE'&&p.media.playback==='direct'){const proxy=u=>localUrl()+'/api/media?url='+encodeURIComponent(u);wire.media={...p.media,url:proxy(p.media.url),alts:p.media.alts.map(proxy)};}await link.send(wire);if(platform!==link)throw fault('The display session has ended.',409);return 1;}if(native.active){if(p.type==='REALSIGNAL_COMMAND'){await native.command(p);return 1;}if(p.type==='REALSIGNAL_GUIDE')return 1;if(p.type==='REALSIGNAL_STATE'){if(!p.powered)await native.command({action:'STOP'});else await native.command({action:'VOLUME',level:p.volume,muted:p.muted});return 1;}}return toScreen(p);}
 const actual=req=>(req.socket.remoteAddress||'').replace(/^::ffff:/,'')===deviceHost;
 const checkLease=value=>{if(!lease||value!==lease)throw fault('This Signal casting session has ended or was replaced.',409);};
 const transition=async fn=>{if(busy)throw fault('The display is connecting. Please try again in a moment.',409);busy=true;try{return await fn();}finally{busy=false;}};
 async function stopOwned(){await native.queue.catch(()=>{});const owner=native.owned;native.owned=null;const sid=owner?.sessionId||ownedSession,host=owner?.host||ownedHost;ownedSession=null;ownedHost=null;if(sid){if(owner?.mediaSessionId!=null){const current=await cast.getMediaStatus({host});if(current.mediaSessionId!==owner.mediaSessionId||current.sessionId!==sid)return;}return cast.stopReceiver({host,expectedSessionId:sid,expectedMediaSessionId:owner?.mediaSessionId});}}
 function invalidate(){platformGeneration++;const old=platform;platform=null;old?.close();native.reset();clearTimeout(orphanTimer);lastSeen=0;launch=null;lease=null;tune=null;guide=null;signalState=null;playback=empty();pushState();for(const res of screens.keys())res.end();for(const res of controllers)res.end();}
 function acceptReport(data,peer,agent){if(!['ready','heartbeat','playback','packet'].includes(data.event))throw fault('Unknown display report.');if(native.active)return {ok:true,isDevice:true,ignored:true};
    if(data.playback){const p=data.playback;const matches=tune?p.sessionId===tune.media.sessionId&&p.programId===tune.media.programId:!p.sessionId&&!p.programId;if(matches){const next={...playback};for(const key of ['currentTime','duration','volume','videoWidth','videoHeight','decodedFrames'])if(p[key]!==undefined&&p[key]!==null&&Number.isFinite(p[key]))next[key]=num(p[key],0,0,key==='volume'?1:key==='decodedFrames'?1e12:604800);if(typeof p.paused==='boolean')next.paused=p.paused;if(typeof p.muted==='boolean')next.muted=p.muted;if(p.error)next.error=String(p.error).slice(0,500);else delete next.error;playback=next;}}
    if(data.packet){const p=receiverPacket(data.packet,tune);if(!p)return {ok:true,isDevice:true,ignored:true};if(p.type==='REALSIGNAL_CAST_ERROR'){lastError=p.message||'This Signal program could not play on the display.';playback.error=lastError;}if(p.type==='REALSIGNAL_CAST_OK'){lastError=null;delete playback.error;}toController(p);}
    lastSeen=now();lastPeer=peer;lastAgent=agent;pushState();
    if(options.nativeFallback===true&&data.playback?.autoplayBlocked&&tune?.media.playback==='direct'&&data.playback.sessionId===tune.media.sessionId&&data.playback.programId===tune.media.programId&&typeof cast.playMedia==='function'){const selected=tune,position={...playback};setImmediate(()=>{if(lease&&tune===selected&&!native.active)native.start(selected,position).catch(e=>{lastError=e.message;pushState();});});}
    return {ok:true,isDevice:true};
 }
 function scheduleOrphan(){const old=lease;clearTimeout(orphanTimer);if(!old||controllers.size)return;orphanTimer=setTimeout(()=>{if(lease===old&&!controllers.size){if(busy){scheduleOrphan();return;}transition(async()=>{invalidate();await stopOwned();}).catch(e=>{lastError=e.message;});}},options.controllerGraceMs||8000);orphanTimer.unref();}
 async function staticFile(req,res,file,root,signal=false){
  const target=path.resolve(root,'.'+file);if(!target.startsWith(path.resolve(root)+path.sep))throw fault('File not found.',404);
  const relative=path.relative(path.resolve(root),target).split(path.sep).map(x=>x.toLowerCase());
  if(signal&&(!/\.(html|js|json|css|svg|png|jpe?g|webp|ico|woff2?)$/i.test(target)||relative.some(x=>x.startsWith('.'))||['companion','scripts','node_modules'].includes(relative[0])))throw fault('File not found.',404);
  let stat;try{stat=await fs.stat(target);}catch{throw fault('File not found.',404);}if(!stat.isFile())throw fault('File not found.',404);
  const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
  const headers={'content-type':types[path.extname(target)]||'application/octet-stream','content-length':stat.size,'cache-control':'no-cache','referrer-policy':'strict-origin-when-cross-origin'};
  if(!signal)headers['content-security-policy']="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; media-src 'self' blob: https:; connect-src 'self'; worker-src 'self' blob:; frame-src https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://ok.ru https://www.ok.ru; object-src 'none'; base-uri 'none'; frame-ancestors https://madmod.github.io";
  res.writeHead(200,headers);if(req.method==='HEAD')return res.end();const handle=await fs.open(target);const stream=handle.createReadStream();res.on('close',()=>stream.destroy());stream.on('error',()=>res.destroy());stream.pipe(res);
 }
 const server=http.createServer(async(req,res)=>{try{
  const url=new URL(req.url,'http://'+(req.headers.host||'localhost'));
  if(!new Set([localAddress,'localhost','127.0.0.1']).has(url.hostname))throw fault('Use the local RealSignal Cast address.',403);
  if(req.method==='POST'&&((req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)||req.headers['sec-fetch-site']==='cross-site'))throw fault('Other websites cannot control this companion.',403);
  const route=url.pathname;
  if(route==='/api/media'&&req.method==='OPTIONS'){res.writeHead(204,{'access-control-allow-origin':'*','access-control-allow-methods':'GET,HEAD,OPTIONS','access-control-allow-headers':'Range'});return res.end();}
  if(route==='/api/media'&&['GET','HEAD'].includes(req.method))return await proxyMedia(req,res,url.searchParams.get('url'));
  if(route==='/api/bootstrap'&&req.method==='GET')return json(res,{app:'RealSignal Cast',version:'1.1.0',settings:settings(),state:state()});
  if(route==='/api/state'&&req.method==='GET'){if(url.searchParams.has('lease'))checkLease(url.searchParams.get('lease'));return json(res,state());}
  if(route==='/api/devices'&&req.method==='GET')return json(res,{devices:await discover({localAddress,timeoutMs:2200}),current:deviceHost});
  if(route==='/api/signal/events'&&req.method==='GET'){
   const role=url.searchParams.get('role');if(role==='controller')checkLease(url.searchParams.get('lease'));else if(role!=='screen'||!launch||url.searchParams.get('launch')!==launch)throw fault('This display session has been replaced.',409);
   res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache',connection:'keep-alive'});res.write(': connected\n\n');
   if(role==='controller'){clearTimeout(orphanTimer);controllers.add(res);send(res,'state',state());}else{screens.set(res,{device:actual(req),launch});if(signalState)send(res,'packet',signalState);if(tune)send(res,'packet',tune);if(guide)send(res,'packet',guide);}
   const timer=setInterval(()=>res.write(': heartbeat\n\n'),10000);timer.unref();res.on('close',()=>{clearInterval(timer);controllers.delete(res);screens.delete(res);if(role==='controller'&&server.listening)scheduleOrphan();});return;
  }
  if(req.method==='POST'&&route.startsWith('/api/')){const data=await body(req);
   if(route==='/api/device'){if(lease||busy)throw fault('End casting before choosing another display.',409);deviceHost=localDevice(data.host);deviceName=String(data.name||deviceHost).slice(0,120);await fs.writeFile(configPath,JSON.stringify({host:deviceHost,name:deviceName}));return json(res,{ok:true,settings:settings()});}
   if(route==='/api/signal/connect')return await transition(async()=>{
    if(typeof data.clientId!=='string'||!/^[a-z0-9_-]{16,128}$/i.test(data.clientId))throw fault('The Signal connection is missing its session nonce.');
    invalidate();await native.queue.catch(()=>{});native.owned=null;lease=randomUUID();launch=randomUUID();lastError=null;const thisLease=lease;
    try{let opened;if(platformMode){const generation=platformGeneration,screenLaunch=launch;opened=await cast.openSignalReceiver({host:deviceHost,launch:screenLaunch,onMessage:data=>{if(generation!==platformGeneration||lease!==thisLease||data?.type!=='REALSIGNAL_SCREEN_REPORT'||data.launch!==screenLaunch)return;try{acceptReport(data,deviceHost,'RealSignal custom receiver');}catch(e){lastError=e.message;pushState();}},onClose:(error,closed)=>{if(generation!==platformGeneration||lease!==thisLease)return;const owner={sessionId:closed?.sessionId||ownedSession,host:ownedHost||deviceHost};ownedSession=null;ownedHost=null;lastError=error.message;invalidate();if(owner.sessionId)cast.stopReceiver({host:owner.host,expectedSessionId:owner.sessionId,timeoutMs:4000}).catch(()=>{});}});if(generation!==platformGeneration||lease!==thisLease){opened.close();throw fault('The display session was replaced.',409);}platform=opened;}else opened=await cast.launchDashboard({host:deviceHost,url:settings().screenUrl+'?launch='+launch,force:true});ownedSession=opened.sessionId||null;ownedHost=deviceHost;}catch(e){invalidate();lastError=e.message;throw fault('Could not open the display: '+e.message,502);}
    scheduleOrphan();return json(res,{lease:thisLease,state:state()});
   });
   if(route==='/api/signal/disconnect')return await transition(async()=>{if(data.lease)checkLease(data.lease);if(!lease)return json(res,{ok:true});invalidate();await stopOwned();return json(res,{ok:true});});
   if(route==='/api/signal/packet'){
    checkLease(data.lease);const p=normalizePacket(data.packet);if(p.type==='REALSIGNAL_TUNE'&&busy)throw fault('The display is connecting. Please try again in a moment.',409);let delivered=0;
    if(p.type==='REALSIGNAL_STATE'){if(signalState&&p.channel!==signalState.channel){tune=null;playback=empty();}signalState=p;playback.volume=p.volume;playback.muted=p.muted;if(!p.powered){tune=null;playback=empty();}}
    if(p.type==='REALSIGNAL_TUNE'){const changed=!tune||p.channel!==tune.channel||p.media.sessionId!==tune.media.sessionId||p.media.programId!==tune.media.programId;tune=p;signalState=p.state;if(changed)playback={...empty(),currentTime:p.media.currentTime,duration:p.media.duration,volume:p.state.volume,muted:p.state.muted};lastError=null;if(native.active&&p.media.playback==='direct'){if(changed)await native.start(p,playback);pushState();return json(res,{ok:true,delivered:1});}if(native.active){const opened=await transition(async()=>{native.reset();await native.queue.catch(()=>{});native.owned=null;launch=randomUUID();return cast.launchDashboard({host:deviceHost,url:settings().screenUrl+'?launch='+launch,force:true});});ownedSession=opened.sessionId;ownedHost=deviceHost;pushState();return json(res,{ok:true,delivered:1,pending:true});}}
    if(p.type==='REALSIGNAL_GUIDE')guide=p;
    delivered=await deliver(p);pushState();return json(res,{ok:true,delivered});
   }
   if(route==='/api/signal/report'){
    if(!['ready','heartbeat','playback','packet'].includes(data.event))throw fault('Unknown display report.');
    const isDevice=actual(req)&&!!launch&&data.launch===launch;if(!isDevice)return json(res,{ok:true,isDevice:false,ignored:true});
    if(native.active)return json(res,{ok:true,isDevice:true,ignored:true});
    return json(res,acceptReport(data,req.socket.remoteAddress,req.headers['user-agent']));

   }
   if(route==='/api/remote'){
    if(!lease)throw fault('Open Cast in RealSignal to connect first.',409);const p=normalizePacket({...data,type:'REALSIGNAL_COMMAND'});let delivered=0;
    if(['PLAY','PAUSE','SEEK','VOLUME','MUTE','STOP'].includes(p.action))delivered=await deliver(p);else{toController(p);delivered=controllers.size;}
    return json(res,{ok:true,delivered});
   }
  }
  if(route.startsWith('/api/'))return json(res,{error:'This is the RealSignal casting companion.'},404);
  if(!['GET','HEAD'].includes(req.method))throw fault('Method not allowed.',405);
  const decoded=decodeURIComponent(route);
  const signalRoot=options.signalRoot||process.env.SIGNAL_CAST_SOURCE;
  if(decoded.startsWith('/signal/')&&signalRoot)return await staticFile(req,res,decoded.slice(7),path.resolve(signalRoot),true);
  const mapped={'/':'/index.html','/connect':'/connect.html','/screen':'/screen.html'}[decoded]||decoded;
  await staticFile(req,res,mapped,path.join(__dirname,'public'));
 }catch(e){if(res.headersSent)res.destroy();else json(res,{error:e.message||'The companion could not complete this request.'},e.status||(e instanceof TypeError||e instanceof RangeError?400:500));}});
 server.requestTimeout=30000;server.headersTimeout=20000;
 server.on('close',()=>{platformGeneration++;platform?.close();platform=null;native.close();clearTimeout(orphanTimer);for(const res of screens.keys())res.end();for(const res of controllers)res.end();});
 return server;
}
module.exports={createCompanion};
if(require.main===module){const port=Number(process.env.SIGNAL_CAST_PORT||8787);createCompanion().then(server=>{server.on('error',e=>{console.error(e.message);process.exitCode=1;});server.listen(port,'0.0.0.0',()=>console.log(`RealSignal Cast: http://${address()}:${port}`));for(const s of ['SIGTERM','SIGINT'])process.on(s,()=>{server.closeAllConnections();server.close(()=>process.exit(0));});}).catch(e=>{console.error(e.message);process.exitCode=1;});}
