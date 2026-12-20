import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker,{requestCatalogRefill} from '../realsignal_api_v2_worker.js';
import {sourceProfile} from '../realsignal_source_catalog.js';

function fixture(){
  const db=new DatabaseSync(':memory:');
  db.exec(fs.readFileSync('migrations/0001_realsignal_catalog.sql','utf8'));
  const jobs=[], work=[];
  const env={realsignal_catalog:{async batch(statements){return statements.map(statement=>statement.run())},prepare(sql){return {bind(...args){return {run:()=>db.prepare(sql).run(...args),first:async()=>db.prepare(sql).get(...args),all:async()=>({results:db.prepare(sql).all(...args)})}}}}},
    realsignal_catalog_refresh:{async send(job){ jobs.push(job); }}};
  return {env,jobs,db,ctx:{waitUntil(p){work.push(p)}},work};
}
test('a nearly depleted viewer or old inventory triggers one bounded, anonymous job per station',async()=>{
  const {env,ctx,jobs,work,db}=fixture();
  const now=Date.now(), p=sourceProfile({profileKey:'animation-desk'});
  const fresh={newestProgramAt:now,viewerUnseen:38,unique:50};
  assert.equal(requestCatalogRefill(env,ctx,p,fresh,now),false);
  assert.equal(requestCatalogRefill(env,ctx,sourceProfile({profileKey:'ok-tv-channel'}),{...fresh,viewerUnseen:0},now),false);
  for(let i=0;i<5;i++)requestCatalogRefill(env,ctx,p,{...fresh,viewerUnseen:3},now);
  assert.equal(jobs.length,0,'request did not wait for queue');
  await Promise.all(work);
  assert.equal(jobs.length,1);
  assert.deepEqual(Object.keys(jobs[0]).sort(),['profileKey','rotation','type']);
  requestCatalogRefill(env,ctx,p,{...fresh,viewerUnseen:3},now+600000);
  await Promise.all(work);
  assert.equal(jobs.length,1,'D1 lease survives separate requests');
  requestCatalogRefill(env,ctx,p,fresh,now+48*3600000);
  await Promise.all(work);
  assert.equal(jobs.length,2);
  assert.notEqual(jobs[0].rotation,jobs[1].rotation);
  assert.equal(db.prepare("select count(*) n from source_health where failures>0").get().n,0);
  db.close();
});
test('queued refresh uses approved sources, rotates upload pages and never spends search quota',async()=>{
  const {env,db}=fixture();
  db.prepare('INSERT INTO programs(id,provider,title,first_seen_at,last_seen_at) VALUES(?,?,?,?,?)').run('last-good','YouTube','Playable',1,1);
  const original=globalThis.fetch, urls=[];
  globalThis.fetch=async url=>{
    urls.push(String(url));
    if(String(url).includes('/channels?'))return Response.json({items:[{contentDetails:{relatedPlaylists:{uploads:'UUabcdefghijklmnopqrstuvwxyz'}}}]});
    return Response.json({items:[],data:[]});
  };
  let ack=0;
  try {
    await worker.queue({messages:[{body:{type:'source-refill',profileKey:'animation-desk',rotation:7},ack(){ack++},retry(){assert.fail('retry')}}]}, {...env,YOUTUBE_API_KEY:'unit-test-key'});
    assert.equal(ack,1);
    assert.ok(urls.some(url=>url.includes('/playlistItems?')),JSON.stringify(urls));
    assert.ok(!urls.some(url=>url.includes('/search?') && url.includes('googleapis')));
    assert.equal(db.prepare('SELECT status FROM programs WHERE id=?').get('last-good').status,'active');
  }finally{globalThis.fetch=original;db.close()}
});

test('newly verified uploads join the existing catalog once, including on redelivery',async()=>{
  const {env,db}=fixture();
  const real=globalThis.fetch, id='ggw00000998';
  const snippet={title:'Growing a Greener World Episode 998',description:'Botanical garden tour and vegetable gardening.',channelTitle:'Growing a Greener World',defaultAudioLanguage:'en'};
  globalThis.fetch=async url=>{
    const path=new URL(url).pathname;
    if(path.endsWith('/channels'))return Response.json({items:[{contentDetails:{relatedPlaylists:{uploads:'ggw'}}}]});
    if(path.endsWith('/playlistItems'))return Response.json({items:[{snippet:{...snippet,resourceId:{videoId:id}}}],nextPageToken:'more'});
    if(path.endsWith('/videos'))return Response.json({items:[{id,snippet,contentDetails:{duration:'PT25M'},status:{embeddable:true}}]});
    return Response.json({items:[],data:[]});
  };
  const message={body:{type:'source-refill',profileKey:'garden-ledger',rotation:4},ack(){},retry(){assert.fail('job failed')}};
  try{
    await worker.queue({messages:[message,message]}, {...env,YOUTUBE_API_KEY:'unit-test'});
    const ids=db.prepare("SELECT program_id FROM channel_programs WHERE channel_key='garden-ledger'").all().map(row=>row.program_id);
    assert.deepEqual(ids,['yt:'+id]);
  }finally{globalThis.fetch=real;db.close()}
});
