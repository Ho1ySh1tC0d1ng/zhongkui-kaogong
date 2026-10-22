import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {spawnSync} from 'node:child_process';
import {writeItemsCSV} from '../scripts/content-pilot.mjs';
import {validateContent,digest,contentHash,approveContent,assertRevision} from '../pilot/content-contract.mjs';
import {initialState,transition} from '../pilot/learning.mjs';
import {createPilotServer} from '../pilot/service.mjs';
const draft=()=>JSON.parse(fs.readFileSync(new URL('../content/pilot-draft.json',import.meta.url)));
const native=fs.readFileSync(new URL('../miniprogram/pages/pilot/pilot.js',import.meta.url),'utf8');
function pageFor(base){let p;const routes=[],storage={};let drop=false;
 const wx={getNetworkType({success}){success({networkType:'wifi'});},setStorageSync(k,v){storage[k]=structuredClone(v);},request(o){routes.push(o.url.replace(base,''));if(drop){o.fail();return;}fetch(o.url,{method:o.method,headers:o.header,body:o.method==='GET'?undefined:JSON.stringify(o.data)}).then(async r=>o.success({statusCode:r.status,data:await r.json()})).catch(o.fail);}};
 vm.runInNewContext(native.replace("http://127.0.0.1:8781",base),{Page:x=>p=x,wx,setInterval,clearInterval,Date,Math,Promise});p.data=structuredClone(p.data);p.setData=x=>Object.assign(p.data,x);p.pending=null;return {p,routes,storage,drop:x=>drop=x};
}
test('可信来源：所有自报指纹同时替换仍拒绝，缺失或损坏快照拒绝',()=>{
 const c=draft();c.source.quote='非官方原文';c.source.quoteSha256=digest(c.source.quote);c.source.rawSha256='0'.repeat(64);c.generation.inputQuoteSha256=c.source.quoteSha256;
 assert.ok(validateContent(c).some(e=>e.code==='SOURCE_SNAPSHOT'));assert.throws(()=>approveContent(c,contentHash(c),'fixture'),/CONTENT_INVALID/);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zk-source-'));try{
 assert.ok(validateContent(draft(),{sourceDirectory:dir}).some(e=>e.code==='SOURCE_SNAPSHOT'));
 fs.writeFileSync(path.join(dir,'extraction.json'),JSON.stringify(draft().source));const raw=fs.readFileSync(new URL('../private/pilot/source-'+draft().source.rawSha256+'.html',import.meta.url));fs.writeFileSync(path.join(dir,'source-'+draft().source.rawSha256+'.html'),Buffer.concat([raw,Buffer.from(' ')]));
 assert.ok(validateContent(draft(),{sourceDirectory:dir}).some(e=>e.code==='SOURCE_SNAPSHOT'));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('发布差异：答案/条件/示例必须升语义版，同题变更必须升题版，装饰变更保留资格',()=>{
 const c=draft();for(const change of [n=>n.items[0].answer=n.items[0].options.find(o=>o.id!==n.items[0].answer).id,n=>n.items[0].prompt+='条件变化',n=>n.materials.example.condition+='条件变化',n=>n.source.scope+='适用范围变化']){
 const n=structuredClone(c);change(n);n.revision++;assert.throws(()=>assertRevision(c,n),/SEMANTIC_VERSION_REQUIRED/);n.semanticRevision++;if(n.items[0].prompt!==c.items[0].prompt||n.items[0].answer!==c.items[0].answer)assert.throws(()=>assertRevision(c,n),/ITEM_VERSION_REQUIRED/);else assert.doesNotThrow(()=>assertRevision(c,n));
 }
});
test('版本回退与同版本换内容被拒；合法语义变更和标题润色允许',()=>{
 const c=draft(),n=structuredClone(c);n.neutralTitle+='（标题）';assert.throws(()=>assertRevision(c,n),/CONTENT_VERSION_REQUIRED/);n.revision++;assert.doesNotThrow(()=>assertRevision(c,n));n.semanticRevision=0;assert.throws(()=>assertRevision(c,n),/SEMANTIC_VERSION_REQUIRED/);
 const changed=structuredClone(c);changed.revision++;changed.semanticRevision++;changed.items[0].revision++;changed.items[0].prompt+='条件变化';assert.doesNotThrow(()=>assertRevision(c,changed));
});
test('在途题绑定语义指纹，声明版本不变也不能换答案重判；标题润色可继续',()=>{
 const c=draft(),day='2026-10-21';let s=transition(c,initialState(),{type:'start'},day);s=transition(c,s,{type:'reveal'},day);const q=c.items.find(q=>q.id===s.itemId);s=transition(c,s,{type:'conclusion',optionId:q.answer},day);
 const n=structuredClone(c);n.items[0].answer=n.items[0].options.find(o=>o.id!==q.answer).id;assert.throws(()=>transition(n,s,{type:'reason',optionId:q.reasonAnswer},day),/CONTENT_REVISED/);
 assert.equal(transition({...c,neutralTitle:'新标题',revision:2},s,{type:'reason',optionId:q.reasonAnswer},day).events[0].qualified,true);
});
test('真实HTTP与原生页面：冲突恢复、重查再断网、语义更新旧幂等响应、再次作答',async()=>{
 const content=draft(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'zk-p1-flow-'));const server=await createPilotServer({directory:dir,content,allowLocalIdentity:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const post=async(route,b)=>{const r=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});return {status:r.status,data:await r.json()};};
 const approve=async()=>{const a=await(await fetch(base+'/admin/data')).json();return post('/admin/approve',{nonce:a.nonce,hash:a.hash,confirmed:true});};
 try{
 const original=content.source.quote;content.source.quote='非官方';content.source.quoteSha256=digest(content.source.quote);content.generation.inputQuoteSha256=content.source.quoteSha256;assert.equal((await approve()).data.error,'CONTENT_INVALID');Object.assign(content,draft());assert.equal((await approve()).status,200);
 const h=pageFor(base);await h.p.connect();assert.equal(h.p.data.v.stage,'ready');const saved={type:'start',revision:0,key:'lost-start'};h.p.pending=saved;h.p.save(h.p.data.v,saved);await h.p.restore();assert.equal(h.p.data.v.stage,'think');
 h.p.pending={type:'learn',revision:0,key:'conflict'};await h.p.restore();assert.equal(h.p.pending,null);assert.equal(h.p.data.connected,true);assert.equal(h.p.data.v.stage,'think');assert.equal(h.routes.at(-1),'/api/state');
 // A terminal response is known even if its follow-up state query loses the network.
 const originalRequest=h.p.request;h.p.request=async function(route,...args){if(route==='/api/state')throw Error('NETWORK_UNAVAILABLE');return originalRequest.call(this,route,...args);};h.p.pending={type:'learn',revision:0,key:'conflict-2'};await h.p.restore();assert.equal(h.p.pending,null);assert.equal(h.p.data.connected,false);h.p.request=originalRequest;await h.p.restore();assert.equal(h.p.data.connected,true);
 content.items[0].answer=content.items[0].options.find(o=>o.id!==content.items[0].answer).id;content.revision++;assert.equal((await approve()).data.error,'SEMANTIC_VERSION_REQUIRED');content.semanticRevision++;assert.equal((await approve()).data.error,'ITEM_VERSION_REQUIRED');content.items[0].revision++;assert.equal((await approve()).status,200);
 h.p.pending=saved;await h.p.restore();assert.equal(h.p.data.v.stage,'ready');assert.equal(h.p.pending,null);assert.equal(h.p.data.connected,true);
 await h.p.act({currentTarget:{dataset:{type:'start'}}});assert.equal(h.p.data.v.stage,'think');await h.p.act({currentTarget:{dataset:{type:'learn'}}});assert.equal(h.p.data.v.stage,'example');assert.equal(h.p.data.v.events.at(-1).assisted,true);
 const oldCommand=JSON.parse(fs.readFileSync(path.join(dir,'accounts.json'))).accounts['local-pilot'].commands;const oldKey=Object.keys(oldCommand).at(-1);content.revision++;content.semanticRevision++;assert.equal((await approve()).status,200);h.p.pending={type:'learn',revision:h.p.data.v.revision-1,key:oldKey};await h.p.restore();assert.equal(h.p.data.v.stage,'ready');assert.ok(h.p.data.v.invalidatedEventIds.length>0);
 }finally{await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}
});

test('JSON/CSV导入都拒绝伪造引文，不能绕过共享来源门禁',()=>{
 const root=new URL('../',import.meta.url),dir=fs.mkdtempSync(path.join(os.tmpdir(),'zk-import-gate-'));
 try{
 for(const name of ['pilot','scripts/content-pilot.mjs','content','package.json'])fs.cpSync(new URL(name,root),path.join(dir,name),{recursive:true});
 const source=draft().source,privateDir=path.join(dir,'private/pilot');fs.mkdirSync(privateDir,{recursive:true});for(const name of ['extraction.json','source-'+source.rawSha256+'.html'])fs.copyFileSync(new URL('private/pilot/'+name,root),path.join(privateDir,name));
 const c=draft();c.source.quote='伪造引文';c.source.quoteSha256=digest(c.source.quote);c.generation.inputQuoteSha256=c.source.quoteSha256;
 const file=path.join(dir,'bad.json');fs.writeFileSync(file,JSON.stringify(c));const csv=path.join(dir,'csv');fs.mkdirSync(csv);const {items,...meta}=c;fs.writeFileSync(path.join(csv,'content.json'),JSON.stringify(meta));fs.writeFileSync(path.join(csv,'items.csv'),writeItemsCSV(items));
 for(const input of [file,csv]){const result=spawnSync(process.execPath,[path.join(dir,'scripts/content-pilot.mjs'),'import',input],{encoding:'utf8'});assert.equal(result.status,1);assert.match(result.stdout,/SOURCE_SNAPSHOT/);assert.equal(fs.existsSync(path.join(privateDir,'imported-draft.json')),false);}
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
