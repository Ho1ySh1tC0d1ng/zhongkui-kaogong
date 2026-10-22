import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const script=fs.readFileSync(new URL('../miniprogram/pages/pilot/pilot.js',import.meta.url),'utf8');
function harness(){let page,online=true,fail=false,storeFail=false,serverError=null;const calls=[],storage={};
 const wx={getNetworkType({success}){success({networkType:online?'wifi':'none'});},setStorageSync(k,v){if(storeFail)throw Error('full');storage[k]=structuredClone(v);},getStorageSync(k){return storage[k];},request(o){calls.push(structuredClone(o.data));if(fail)o.fail({errMsg:'offline'});else if(serverError)o.success({statusCode:500,data:{error:serverError}});else o.success({statusCode:200,data:{revision:1,stage:'think',events:[],title:'test'}});},showModal(){}};
 vm.runInNewContext(script,{Page(p){page=p;},wx,setInterval,clearInterval,Date,Math,Promise});page.data=structuredClone(page.data);page.setData=p=>Object.assign(page.data,p);page.token='test';page.pending=null;page.setData({connected:true,v:{revision:0,stage:'ready',events:[]}});
 return {page,calls,storage,online:x=>online=x,fail:x=>fail=x,storeFail:x=>storeFail=x,serverError:x=>serverError=x};
}
const evt=type=>({currentTarget:{dataset:{type}}});
test('小程序断网不产生新提交，也不显示保存成功',async()=>{const h=harness();h.online(false);await h.page.act(evt('start'));assert.equal(h.calls.length,0);assert.equal(h.page.data.v.stage,'ready');assert.equal(h.page.data.connected,false);assert.match(h.page.data.notice,/网络/);});
test('双击只产生一次命令，客户端不发送day或score',async()=>{const h=harness();await Promise.all([h.page.act(evt('start')),h.page.act(evt('start'))]);assert.equal(h.calls.length,1);assert.deepEqual(Object.keys(h.calls[0]).sort(),['key','revision','type']);assert.equal(h.page.data.v.stage,'think');assert.equal(h.page.pending,null);});
test('请求响应丢失保留原幂等键，恢复时重发同命令而非再造作答',async()=>{const h=harness();h.fail(true);await h.page.act(evt('start'));const pending=structuredClone(h.page.pending);assert.ok(pending.key);assert.equal(h.page.data.v.stage,'ready');h.fail(false);await h.page.restore();assert.deepEqual(h.calls[1],pending);assert.equal(h.page.pending,null);assert.equal(h.page.data.v.stage,'think');});
test('本机写入失败不发送命令，不虚报保存成功',async()=>{const h=harness();h.storeFail(true);await h.page.act(evt('start'));assert.equal(h.calls.length,0);assert.equal(h.page.data.v.stage,'ready');assert.equal(h.page.data.connected,false);});
test('离线查看来源会记待同步暴露，重连先补记辅助再恢复学习',async()=>{const h=harness();h.page.setData({connected:false});await h.page.toggleSource();assert.equal(h.calls.length,0);assert.equal(h.page.sourceReadOffline,true);assert.equal(h.page.data.sourceOpen,true);await h.page.restore();assert.equal(h.calls.at(-1).type,'source');assert.equal(h.page.sourceReadOffline,false);assert.equal(h.page.data.connected,true);});

test('服务端5xx未知结果保留幂等命令，第二次恢复不产生新作答',async()=>{
 const h=harness();h.serverError('SERVICE_OR_STORAGE_FAILURE');await h.page.act(evt('start'));const pending=structuredClone(h.page.pending);assert.ok(pending.key);await h.page.restore();assert.deepEqual(structuredClone(h.page.pending),pending);assert.equal(h.page.data.connected,false);h.serverError(null);await h.page.restore();assert.deepEqual(h.calls.at(-1),pending);assert.equal(h.page.pending,null);assert.equal(h.page.data.connected,true);
});
