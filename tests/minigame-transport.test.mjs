import test from 'node:test';import assert from 'node:assert/strict';import {loadGame} from './game-loader.mjs';
const {createTransport}=loadGame(new URL('../minigame/runtime/transport.js',import.meta.url).pathname);
function setup(){const storage=new Map(),requests=[];let lose=false,failStorage=false,revision=0;
 const wx={getStorageSync:k=>storage.get(k),setStorageSync:(k,v)=>{if(failStorage)throw Error('STORAGE_FAILED');storage.set(k,v);},removeStorageSync:k=>storage.delete(k),request:r=>{requests.push(r);if(lose){r.fail({});return;}r.success({statusCode:200,data:r.url.endsWith('/api/session')?{token:'test-token',view:{revision}}:{view:{revision:++revision}}});}};
 const transport=createTransport(wx,{mode:'LOCAL_FIXTURE',environment:'test',baseURL:'http://127.0.0.1:1'},{key:()=>String(requests.length)});
 return {transport,requests,storage,lose:v=>lose=v,failStorage:v=>failStorage=v};
}
test('响应丢失保留同一请求和选择，刷新与重启后可重试，不生成新奖励机会',async()=>{
 const x=setup();await x.transport.connect();x.lose(true);await assert.rejects(x.transport.send({type:'answer',answers:[{id:'q1',answer:'b'}]}),/NETWORK_UNKNOWN/);
 const first=x.requests.at(-1).data;assert.equal(x.transport.pending.key,first.key);await assert.rejects(x.transport.send({type:'fortune'}),/PENDING_COMMAND/);
 x.lose(false);await x.transport.retry();assert.equal(x.requests.at(-1).data.key,first.key);assert.equal(x.transport.pending,null);
});
test('本地存储失败不发命令；明确业务拒绝清理待核实，读取最新状态',async()=>{
 const x=setup();await x.transport.connect();x.failStorage(true);await assert.rejects(x.transport.send({type:'start'}),/STORAGE_FAILED/);assert.equal(x.requests.length,1);
 x.failStorage(false);const last=x.requests.length;const original=x.transport;
 // The HTTP adapter treats a conflict as definitive; the refreshed projection stays authoritative.
 const wx={getStorageSync:()=>'',setStorageSync:()=>{},removeStorageSync:()=>{},request:r=>r.url.endsWith('/api/command')?r.success({statusCode:409,data:{error:'ACTIVE_TASK'}}):r.success({statusCode:200,data:{view:{revision:4}}})};
 const t=createTransport(wx,{mode:'LOCAL_FIXTURE',baseURL:'http://localhost'});await t.connect();await assert.rejects(t.send({type:'start'}),/ACTIVE_TASK/);assert.equal(t.pending,null);assert.equal(t.view.revision,4);
});
test('云连接失败不会回退固定本机身份，云调用携带设备而非自报账号',async()=>{
 let data;const wx={getStorageSync:()=>'',setStorageSync:()=>{},cloud:{init:()=>{},callFunction:async r=>{data=r.data;return {result:{error:'CLOUD_CONNECTION_FAILED'}};}}};
 const t=createTransport(wx,{mode:'CLOUD',environment:'test',functionName:'test'});await assert.rejects(t.connect(),/CLOUD_CONNECTION_FAILED/);assert.equal(data.operation,'session');assert.equal(data.account,undefined);
});
test('新进程恢复待提交书笺仍用旧请求键，不因重启生成新键',async()=>{
 const x=setup();await x.transport.connect();x.lose(true);await assert.rejects(x.transport.send({type:'fortune'}),/NETWORK_UNKNOWN/);
 const pending=x.transport.pending;let sent;
 const wx={getStorageSync:k=>x.storage.get(k),setStorageSync:(k,v)=>x.storage.set(k,v),removeStorageSync:k=>x.storage.delete(k),request:r=>{sent=r.data;r.success({statusCode:200,data:r.url.endsWith('/api/session')?{token:'replacement-token',view:{revision:0}}:{view:{revision:1}}});}};
 const t=createTransport(wx,{mode:'LOCAL_FIXTURE',environment:'test',baseURL:'http://localhost'});await t.connect();await t.retry();assert.equal(sent.key,pending.key);assert.equal(t.pending,null);
});
