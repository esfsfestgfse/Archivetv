const {createHash}=require('node:crypto');
const {isIPv4}=require('node:net');
const {publicMediaUrl}=require('./media.cjs');
const SIGNAL_URL='https://esfsfestgfse.github.io/Archivetv/the_dial_desktop.html';
const text=(v,n=200)=>typeof v==='string'?v.slice(0,n):'';
function fault(message,status=400){return Object.assign(new Error(message),{status});}
function num(v,fallback,min=0,max=604800){if(v===undefined||v===null)return fallback;if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw fault('Invalid Signal playback value.');return v;}
function channel(v){const n=Number(v);if(!Number.isInteger(n)||n<1||n>99999)throw fault('Choose a valid Signal channel.');return n;}
function localDevice(host){if(!isIPv4(host))throw fault('Enter a local IPv4 device address.');const[a,b]=host.split('.').map(Number);if(a!==10&&a!==127&&!(a===192&&b===168)&&!(a===172&&b>=16&&b<=31))throw fault('The Cast device must be on your local network.');return host;}
function embedUrl(value){const u=publicMediaUrl(value);const h=u.hostname.toLowerCase();const valid=(['youtube.com','www.youtube.com','youtube-nocookie.com','www.youtube-nocookie.com'].includes(h)&&/^\/(embed\/|live_stream)/.test(u.pathname))||(h==='player.vimeo.com'&&/^\/video\/\d+/.test(u.pathname))||(['ok.ru','www.ok.ru'].includes(h)&&/^\/videoembed\//.test(u.pathname));if(!valid)throw fault('This provider does not expose a supported Cast embed.');return u.href;}
function normalizePacket(p){
 if(!p||typeof p!=='object'||Array.isArray(p))throw fault('Send a Signal packet.');
 if(p.type==='REALSIGNAL_STATE')return {type:p.type,channel:channel(p.channel||2),powered:p.powered!==false,muted:!!p.muted,volume:num(p.volume,.5,0,1),texture:text(p.texture,20),appUrl:SIGNAL_URL,sentAt:num(p.sentAt,Date.now(),0,1e15)};
 if(p.type==='REALSIGNAL_TUNE'){
  const ch=channel(p.channel),m=p.media;if(!m||typeof m!=='object')throw fault('Signal has not resolved a program to cast yet.');
  const playback=m.playback==='embed'?'embed':'direct';const url=playback==='embed'?embedUrl(m.embedUrl||m.url):publicMediaUrl(m.url).href;
  const alts=[];for(const value of (Array.isArray(m.alts)?m.alts:[]).slice(0,10)){try{const alt=publicMediaUrl(value).href;if(alt!==url&&!alts.includes(alt))alts.push(alt);}catch{}}
  const programId=text(String(m.programId||m.id||createHash('sha256').update(url).digest('hex')),300);
  const sessionId=text(String(m.sessionId||p.sessionId||ch+'|'+programId),300);
  return {type:p.type,channel:ch,state:normalizePacket({...(p.state||{}),type:'REALSIGNAL_STATE',channel:ch}),media:{programId,sessionId,url,alts,playback,embedUrl:playback==='embed'?url:'',type:m.type==='audio'?'audio':'video',title:text(m.title||'RealSignal',300),subtitle:text(m.subtitle||'CH '+ch,200),channelName:text(m.channelName||p.channelName,120),provider:text(m.provider,80),contentType:text(m.contentType,100),currentTime:num(m.currentTime??m.position,0),duration:num(m.duration,0),live:!!m.live}};
 }
 if(p.type==='REALSIGNAL_GUIDE')return {type:p.type,open:!!p.open,items:(Array.isArray(p.items)?p.items:[]).slice(0,150).filter(x=>Number.isInteger(Number(x.num))&&Number(x.num)>0).map(x=>({num:channel(x.num),name:text(x.name,120),category:text(x.category,80),now:text(x.now,300)}))};
 if(p.type==='REALSIGNAL_COMMAND'){
  const action=text(p.action,30).toUpperCase();if(!['PLAY','PAUSE','SEEK','VOLUME','MUTE','STOP','POWER','CHANNEL_UP','CHANNEL_DOWN','NEXT','TUNE','GUIDE','BACK','SURF','LAST','MENU','NAV_UP','NAV_DOWN','NAV_LEFT','NAV_RIGHT','NAV_SELECT'].includes(action))throw fault('Unknown Signal remote control.');
  const out={type:p.type,action};if(p.channel)out.channel=channel(p.channel);if(action==='SEEK')out.currentTime=num(p.currentTime??p.value,0);if(action==='VOLUME')out.level=num(p.level??p.value,.5,0,1);if(action==='MUTE'||p.muted!==undefined)out.muted=!!p.muted;if(action==='POWER')out.powered=p.powered!==false;if(p.sessionId)out.sessionId=text(p.sessionId,300);if(p.programId)out.programId=text(p.programId,300);return out;
 }
 throw fault('This companion accepts only RealSignal casting packets.');
}
function receiverPacket(p,tune){
 if(p?.type==='REALSIGNAL_COMMAND'){const out=normalizePacket(p);if(tune&&(p.sessionId!==tune.media.sessionId||p.programId!==tune.media.programId))return null;if(!tune&&(p.sessionId||p.programId))return null;return out;}
 if(!['REALSIGNAL_CAST_OK','REALSIGNAL_CAST_ERROR','REALSIGNAL_CAST_ENDED'].includes(p?.type))throw fault('Unknown receiver event.');
 if(!tune||Number(p.channel)!==tune.channel||p.programId!==tune.media.programId||p.sessionId!==tune.media.sessionId)return null;
 const out={type:p.type,channel:tune.channel,programId:p.programId,sessionId:p.sessionId,title:text(p.title||tune.media.title,300),message:text(p.message||p.reason||p.error,500),reason:text(p.reason,120)};
 for(const key of ['currentTime','duration','videoWidth','videoHeight','decodedFrames'])if(p[key]!==undefined)out[key]=num(p[key],0,0,key==='decodedFrames'?1e12:604800);
 return out;
}
module.exports={normalizePacket,receiverPacket,localDevice,SIGNAL_URL,fault,num};
