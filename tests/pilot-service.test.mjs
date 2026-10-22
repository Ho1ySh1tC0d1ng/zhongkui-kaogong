import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createPilotServer} from '../pilot/service.mjs';
import {approveContent,contentHash} from '../pilot/content-contract.mjs';
const c=JSON.parse(fs.readFileSync(new URL('../content/pilot-draft.json',import.meta.url)));
test('真实HTTP要求身份与审核，确认后开题且未答前无答案字段',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zk-pilot-'));
 const app=await createPilotServer({directory:dir,content:c,allowLocalIdentity:true});await new Promise(r=>app.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.address().port;
 try{
  assert.equal((await fetch(base+'/api/state')).status,401);
  const login=await (await fetch(base+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'local'})})).json();
  const headers={Authorization:'Bearer '+login.token,'Content-Type':'application/json'};
  assert.equal((await fetch(base+'/api/command',{method:'POST',headers,body:JSON.stringify({type:'start',key:'1',revision:0})})).status,409);
  const admin=await (await fetch(base+'/admin/data')).json();assert.equal(admin.approved,false);
  const approve=await fetch(base+'/admin/approve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nonce:admin.nonce,hash:admin.hash,confirmed:true})});assert.equal(approve.status,200);
  const r=await (await fetch(base+'/api/command',{method:'POST',headers,body:JSON.stringify({type:'start',key:'1',revision:0})})).json();
  assert.equal(r.stage,'think');assert.ok(!JSON.stringify(r).includes('reasonAnswer'));assert.ok(!('options' in r));
 }finally{await new Promise(r=>app.close(r));fs.rmSync(dir,{recursive:true,force:true});}
});
test('幂等提交、版本冲突、服务重启恢复与写失败不伪造成功',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zk-pilot-durable-'));let day='2026-10-21T04:00:00Z',writeFails=false;
 fs.writeFileSync(path.join(dir,'published.json'),JSON.stringify({content:c,receipt:approveContent(c,contentHash(c),'独立测试夹具')}));
 const durableWrite=async(file,value)=>{if(writeFails)throw Error('DISK_FULL');fs.writeFileSync(file+'.tmp',JSON.stringify(value));fs.renameSync(file+'.tmp',file);};
 let app=await createPilotServer({directory:dir,content:c,clock:()=>new Date(day),allowLocalIdentity:true,write:durableWrite});
 await new Promise(r=>app.listen(0,'127.0.0.1',r));let base='http://127.0.0.1:'+app.address().port;
 const login=await (await fetch(base+'/api/login',{method:'POST',body:'{"mode":"local"}'})).json();
 const headers={Authorization:'Bearer '+login.token,'Content-Type':'application/json'};
 const cmd=async b=>{const r=await fetch(base+'/api/command',{method:'POST',headers,body:JSON.stringify(b)});return {status:r.status,data:await r.json()};};
 try{
  const start={type:'start',key:'start',revision:0};const first=await cmd(start);assert.equal(first.status,200);assert.deepEqual((await cmd(start)).data,first.data);
  assert.equal((await cmd({...start,type:'learn'})).data.error,'IDEMPOTENCY_CONFLICT');
  assert.equal((await cmd({type:'learn',key:'bad-revision',revision:0})).data.error,'REVISION_CONFLICT');
  assert.equal((await cmd({type:'learn',key:'client-time',revision:1,day:'2099-01-01'})).data.error,'SCHEMA_INVALID');
  writeFails=true;assert.equal((await cmd({type:'learn',key:'learn',revision:1})).status,500);writeFails=false;
  assert.equal((await (await fetch(base+'/api/state',{headers})).json()).stage,'think');
  const learned=await cmd({type:'learn',key:'learn',revision:1});assert.equal(learned.data.stage,'example');
  await new Promise(r=>app.close(r));app=await createPilotServer({directory:dir,content:c,allowLocalIdentity:true});await new Promise(r=>app.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+app.address().port;
  const restored=await (await fetch(base+'/api/state',{headers})).json();assert.equal(restored.stage,'example');assert.equal(restored.events.length,1);
  assert.equal((await fetch(base+'/admin/approve',{method:'POST',body:JSON.stringify({nonce:'fake',hash:contentHash(c),confirmed:true})})).status,409);
 }finally{await new Promise(r=>app.close(r));fs.rmSync(dir,{recursive:true,force:true});}
});
test('正式身份未配置时拒绝登录，不能静默回退假微信账号',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zk-auth-'));const app=await createPilotServer({directory:dir,content:c});await new Promise(r=>app.listen(0,'127.0.0.1',r));
 try{const r=await fetch('http://127.0.0.1:'+app.address().port+'/api/login',{method:'POST',body:'{"mode":"local"}'});assert.equal(r.status,503);}finally{await new Promise(r=>app.close(r));fs.rmSync(dir,{recursive:true,force:true});}
});
test('实质修订拒绝在途旧题，恢复时保留原事件并标失效',async()=>{
 const candidate=structuredClone(c),dir=fs.mkdtempSync(path.join(os.tmpdir(),'zk-revision-'));
 const app=await createPilotServer({directory:dir,content:candidate,allowLocalIdentity:true});await new Promise(r=>app.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+app.address().port;
 const post=async(route,data,headers={})=>{const r=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(data)});return {status:r.status,data:await r.json()};};
 const approve=async()=>{const a=await (await fetch(base+'/admin/data')).json();return post('/admin/approve',{nonce:a.nonce,hash:a.hash,confirmed:true});};
 try{
  await approve();const login=await post('/api/login',{mode:'local'});const h={Authorization:'Bearer '+login.data.token};
  await post('/api/command',{type:'start',key:'s',revision:0},h);await post('/api/command',{type:'learn',key:'l',revision:1},h);
  candidate.semanticRevision=2;candidate.revision=2;await approve();
  const stale=await post('/api/command',{type:'next',key:'n',revision:2},h);assert.equal(stale.data.error,'CONTENT_REVISED');
  const s=await (await fetch(base+'/api/state',{headers:h})).json();assert.equal(s.stage,'ready');assert.equal(s.events.length,1);assert.deepEqual(s.invalidatedEventIds,['event-1']);assert.equal(s.progress,null);
 }finally{await new Promise(r=>app.close(r));fs.rmSync(dir,{recursive:true,force:true});}
});
