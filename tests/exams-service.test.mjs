import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {createServer} from '../exams/service.mjs';
const content=JSON.parse(fs.readFileSync(new URL('../content/exams-v2/chapter-draft.json',import.meta.url)));
test('真实HTTP暂存审核→学习→持久化→并发/重放/旧版本拒绝',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zk-exams-'));let day='2026-10-22';let rejectWrite=false;
 const app=createServer({directory:dir,content,registry:[content.source],clock:()=>day,allowLocalIdentity:true,beforeCommit:()=>{if(rejectWrite)throw Error('STORAGE_FAILED');}});await new Promise(r=>app.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+app.address().port;
 const req=async(p,data,token)=>{const r=await fetch(url+p,{method:data?'POST':'GET',headers:{...(data?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:data?JSON.stringify(data):undefined});return {status:r.status,...await r.json()};};
 try{
  let x=await req('/api/session',{device:'one'});assert.equal(x.status,409);
  const admin=await req('/admin/data');assert.equal(admin.errors.length,0);
  assert.equal((await req('/admin/approve',{nonce:'invalid',hash:admin.hash,confirmed:true})).status,403);
  assert.equal((await req('/admin/approve',{nonce:admin.nonce,hash:admin.hash,confirmed:true})).status,200);
  x=await req('/api/session',{device:'one'});assert.equal(x.status,200);const token=x.token;
  const op={key:'first',revision:x.view.revision,command:{type:'start',conceptId:'classification'}};x=await req('/api/command',op,token);assert.equal(x.view.task.phase,'diagnostic');assert.equal(x.view.task.items[0].answer,undefined);
  const submit={key:'answer',revision:x.view.revision,command:{type:'answer',answers:[{id:'classification.0',answer:'a'}]}};rejectWrite=true;assert.equal((await req('/api/command',submit,token)).status,503);assert.equal((await req('/api/state',null,token)).view.balance,0);rejectWrite=false;
  x=await req('/api/command',submit,token);assert.equal(x.view.balance,1);const saved=x.view.revision;
  const sign={key:'sign',revision:saved,command:{type:'fortune'}};x=await req('/api/command',sign,token);const newest=x.view.revision;
  x=await req('/api/command',submit,token);assert.equal(x.view.revision,newest);assert.equal(x.view.balance,1);
  assert.equal((await req('/api/command',{...submit,command:{type:'hint'}},token)).error,'KEY_CONFLICT');
  assert.equal((await req('/api/command',{key:'old',revision:0,command:{type:'fortune'}},token)).error,'REVISION_CONFLICT');
  assert.equal((await req('/api/state')).status,401);
  assert.equal((await req('/admin/approve',{hash:admin.hash,confirmed:true},token)).status,403);
  const raced=await Promise.all(['r1','r2'].map(key=>req('/api/command',{key,revision:newest,command:{type:'fortune'}},token)));assert.deepEqual(raced.map(r=>r.status).sort(),[200,409]);
  day='2026-10-23';x=await req('/api/state',null,token);assert.equal(x.view.due,1);assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'store.json'))).accounts.local.state.balance,1);
 }finally{await new Promise(r=>app.close(r));fs.rmSync(dir,{recursive:true,force:true});}
});
