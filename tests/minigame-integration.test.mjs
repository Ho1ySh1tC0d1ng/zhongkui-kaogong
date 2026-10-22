import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {createServer} from '../exams/service.mjs';import {loadGame} from './game-loader.mjs';
const content=JSON.parse(fs.readFileSync(new URL('../content/exams-v2/chapter-draft.json',import.meta.url)));
test('完整游戏客户端→真实HTTP→原子文件：纠错、穿插、次日组题、7/28抽检、收藏并核对账本',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zk-game-flow-'));let day='2026-10-22';
 const server=createServer({directory:dir,content,registry:[content.source],clock:()=>day,allowLocalIdentity:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 const storage=new Map(),frames=[],events={};
 const context=new Proxy({measureText:s=>({width:s.length*9})},{get:(o,k)=>k in o?o[k]:()=>{}});
 const wx={getSystemInfoSync:()=>({windowWidth:390,windowHeight:844,pixelRatio:2}),createCanvas:()=>({getContext:()=>context}),createImage:()=>({width:0}),getStorageSync:k=>storage.get(k),setStorageSync:(k,v)=>storage.set(k,structuredClone(v)),removeStorageSync:k=>storage.delete(k),onTouchStart:f=>events.start=f,onTouchMove:f=>events.move=f,onTouchEnd:f=>events.end=f,onHide:f=>events.hide=f,onShow:f=>events.show=f,
 request:r=>fetch(r.url,{method:r.method,headers:r.header,body:r.method==='GET'?undefined:JSON.stringify(r.data)}).then(async res=>r.success({statusCode:res.status,data:await res.json()})).catch(r.fail)};
 const {start}=loadGame(new URL('../minigame/runtime/app.js',import.meta.url).pathname,{requestAnimationFrame:f=>frames.push(f),console:{error:()=>{},warn:()=>{},log:()=>{}}});
 const flush=()=>{for(let n=0;n<2;n++)if(frames.length)frames.shift()();};
 const snap=()=>{flush();return JSON.parse(storage.get('zk-exams-v2:ui-snapshot'));};
 async function settled(predicate){for(let i=0;i<150;i++){await new Promise(r=>setTimeout(r,3));const s=snap();if(predicate(s))return s;}throw Error('UI_NOT_SETTLED '+JSON.stringify(snap().notice));}
 async function tap(type,fields={}){
  let s=snap();for(let n=0;n<8;n++){
   const r=s.regions.find(r=>r.action.type===type&&Object.entries(fields).every(([k,v])=>r.action[k]===v));
   if(r){const before=s.view.revision;events.start({touches:[{clientX:r.x+r.w/2,clientY:r.y+r.h/2}]});events.end({changedTouches:[{clientX:r.x+r.w/2,clientY:r.y+r.h/2}]});flush();
    if(['select','scene','question','repair','timer'].includes(type))return snap();
    return settled(s=>s.view.revision>before&&!s.busy);
   }
   events.start({touches:[{clientX:200,clientY:650}]});events.move({touches:[{clientX:200,clientY:230}]});events.end({changedTouches:[{clientX:200,clientY:230}]});s=snap();
  }throw Error('ACTION_NOT_VISIBLE '+type);
 }
 const answer=async(value='a',reason)=>{const q=snap().view.task.items[0];await tap('select',{id:q.id,field:'answer',value});if(reason)await tap('select',{id:q.id,field:'reason',value:reason});return tap('submit');};
 try{
  const admin=await(await fetch(url+'/admin/data')).json();assert.equal(admin.errors.length,0);assert.equal((await fetch(url+'/admin/approve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nonce:admin.nonce,hash:admin.hash,confirmed:true})})).status,200);
  start(wx,{mode:'LOCAL_FIXTURE',environment:'fixture',baseURL:url});await settled(s=>s.view?.revision===0);
  await tap('start',{conceptId:'classification'});let s=await answer('b');assert.equal(s.view.task.feedback[0].passed,false);
  await tap('learn');await tap('next');s=await tap('teach',{choice:'b'});assert.equal(s.view.task.phase,'compare');await tap('teach',{choice:'a'});await tap('teach',{choice:'a'});s=await answer();assert.equal(s.view.task.feedback[0].qualified,false);await tap('finish');
  for(const conceptId of ['principal','additional']){await tap('start',{conceptId});await answer();await tap('finish');}
  await tap('start',{conceptId:'classification'});s=await answer('a','rule');assert.equal(s.view.task.feedback[0].qualified,false);await tap('bank');
  s=await tap('scene',{scene:'tree'});assert.ok(s.view.branches.some(b=>b.leaves.some(l=>l.scar)));await tap('scene',{scene:'profile'});s=await tap('fortune');assert.ok(s.view.fortune.rank);
  day='2026-10-23';events.show();await settled(s=>s.view.day===day);await tap('scene',{scene:'room'});await tap('review');
  for(let i=0;i<3;i++){const q=snap().view.task.items[i];await tap('select',{id:q.id,field:'answer',value:i===1?'b':'a'});if(i<2)await tap('question',{index:i+1});}
  s=await tap('submit');assert.deepEqual(s.view.task.feedback.map(r=>r.passed),[true,false,true]);const failed=s.view.task.items[1];await tap('repair');await tap('select',{id:failed.id,field:'answer',value:'a'});s=await tap('submit');assert.equal(s.view.task.feedback[1].passed,false);assert.equal(s.view.task.repairResult[0].passed,true);await tap('bank');
  for(const [date,purpose] of [['2026-10-29','probe7'],['2026-11-19','probe28']]){day=date;events.show();await settled(s=>s.view.day===day);await tap('scene',{scene:'room'});await tap('review');assert.equal(snap().view.task.items[0].purpose,purpose);await answer();await tap('bank');}
  await tap('scene',{scene:'collection'});await tap('wish',{itemId:'seal'});s=await tap('draw');assert.equal(Object.keys(s.view.collection.draws).length,1);assert.equal(s.view.assessments.length,2);
  const persisted=JSON.parse(fs.readFileSync(path.join(dir,'store.json'))).accounts.local.state;assert.equal(persisted.balance,s.view.balance);assert.equal(persisted.revision,s.view.revision);
 }finally{await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}
});
