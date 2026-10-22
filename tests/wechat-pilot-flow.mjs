// Real WeChat simulator clicks + real local HTTP; injected server dates are test fixtures.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {digest} from '../pilot/content-contract.mjs';
import {createPilotServer} from '../pilot/service.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)),project=path.join(root,'dist/wechat-test'),out=path.join(root,'dist/pilot-evidence');
fs.mkdirSync(out,{recursive:true});const report={kind:'wechat-pilot-real-http',checks:[],syntheticServerDates:true,realWechatIdentity:false,screenshots:[]};
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zk-pilot-wechat-')),content=JSON.parse(fs.readFileSync(path.join(root,'content/pilot-draft.json')));
const privateConfig=path.join(project,'project.private.config.json');
const privateBackup=fs.existsSync(privateConfig)?fs.readFileSync(privateConfig):null;
let date='2026-10-21T04:00:00Z';const app=await createPilotServer({directory:dir,content,allowLocalIdentity:true,clock:()=>new Date(date)});
await new Promise((resolve,reject)=>{app.once('error',reject);app.listen(8781,'127.0.0.1',resolve);});
const cli=path.join(process.env.HOME,'.local/bin/wechatide');
async function tool(name,params={}){
 report.lastTool={name,action:params.action||null,selector:params.selector||params['wait-for-selector']||null};
 const args=['-q','/dev/null',cli,'-c','Codex',name,'--project',project];for(const [k,v] of Object.entries(params))args.push('--'+k,typeof v==='string'?v:JSON.stringify(v));
 const result=await new Promise((resolve,reject)=>{const p=spawn('/usr/bin/script',args,{stdio:['ignore','pipe','pipe']});let stdout='',stderr='';const timer=setTimeout(()=>{p.kill();reject(Error('TOOL_TIMEOUT '+name));},45000);p.stdout.on('data',x=>stdout+=x);p.stderr.on('data',x=>stderr+=x);p.on('error',reject);p.on('close',()=>{clearTimeout(timer);try{const b=JSON.parse(stdout.slice(stdout.indexOf('{')).trim());if(!b.ok||b.result?.success===false)throw Error(name+': '+(b.message||b.result?.error));let r=b.result;while(r&&typeof r==='object'&&'result' in r)r=r.result;resolve(r);}catch(e){reject(Error(name+': '+e.message+' '+stderr.slice(0,150)));}});});return result;
}
const evaluate=fn=>tool('automation_evaluate',{'fn-source':fn});
const read=async(stage,day)=>(await tool('automation_page_action',{action:'getData','wait-for-selector':(stage?'.pilot-root[data-stage="'+stage+'"]':'.pilot-root')+(day?'[data-day="'+day+'"]':'')})).data;
const tap=async(action,extra='')=>tool('automation_element_action',{action:'tap',selector:'button[data-action="'+action+'"]'+extra,'wait-for-selector':'button[data-action="'+action+'"]'+extra});
function check(name,fn){fn();report.checks.push(name);console.log('PASS '+name);}
async function shot(name){const file=path.join(out,name+'.jpg');await tool('simulator_screenshot',{path:file});report.screenshots.push(file);}
async function next(expected){await tap('next');return read(expected);}
async function answer({correct=true,reason=true}={}){let d=await read('think');const q=content.items.find(q=>q.id===d.v.itemId);await tap('reveal');await read('conclusion');await tap('option','[data-id="'+(correct?q.answer:q.options.find(o=>o.id!==q.answer).id)+'"]');await tap('submit');await read('reason');await tap('option','[data-id="'+(reason?q.reasonAnswer:'name')+'"]');await tap('submit');}
let backup;
try{
 assert.equal(JSON.parse(fs.readFileSync(path.join(project,'BUILD.json'))).mode,'test-account');
 // Local HTTP requires the test-project override; restore exact user bytes below.
 const settings=privateBackup?JSON.parse(privateBackup):{};settings.setting={...settings.setting,urlCheck:false};fs.writeFileSync(privateConfig,JSON.stringify(settings,null,2));
 const wxml=await tool('compile_wxml',{'file-path':'pages/pilot/pilot.wxml','compile-type':'miniprogram'});const wxss=await tool('compile_wxss',{'file-path':'pages/pilot/pilot.wxss','compile-type':'miniprogram'});check('新书笺页面WXML/WXSS真实编译',()=>{assert.equal(wxml.success,true);assert.equal(wxss.success,true);});
 await tool('simulator_refresh');await tool('simulator_open_page',{page:'pages/pilot/pilot'});await read();
 backup=await evaluate('function(){return wx.getStorageSync("zhongkui-pilot-local-v1")||null;}');
 await evaluate('function(){wx.removeStorageSync("zhongkui-pilot-local-v1");var p=getCurrentPages()[0];p.token=null;p.pending=null;p.setData({v:null,connected:false,busy:false});return true;}');
 await tap('connect');await tool('automation_page_action',{action:'getData',wait:1,'wait-for-selector':'.pilot-root'});
 let d=await read();check('未审核真实草稿不能进入学习',()=>{assert.match(d.notice,/审核/);assert.equal(d.connected,false);});
 // Corrupt only the candidate, never the trusted fetched snapshot or actual draft.
 const originalSource=structuredClone(content.source),originalGeneration=structuredClone(content.generation);
 content.source.quote='自动化夹具：不在官网中的引文';content.source.quoteSha256=digest(content.source.quote);content.generation.inputQuoteSha256=content.source.quoteSha256;
 const badAdmin=await (await fetch('http://127.0.0.1:8781/admin/data')).json();const badApproval=await fetch('http://127.0.0.1:8781/admin/approve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nonce:badAdmin.nonce,hash:badAdmin.hash,confirmed:true})});
 check('改引文并重算自报哈希仍不能审核发布',()=>assert.equal(badApproval.status,409));content.source=originalSource;content.generation=originalGeneration;
 const admin=await (await fetch('http://127.0.0.1:8781/admin/data')).json();
 const confirmation=await fetch('http://127.0.0.1:8781/admin/approve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nonce:admin.nonce,hash:admin.hash,confirmed:true})});check('独立临时测试目录走真实审核接口，实际草稿不代审',()=>assert.equal(confirmation.status,200));
 await tap('connect');d=await read('ready');check('联网联调身份可进入，页面无输入框',()=>assert.equal(d.connected,true));const inputs=await tool('automation_page_action',{action:'querySelectorAll',selector:'input,textarea'});assert.equal(inputs.elements.length,0);await shot('pilot-01-ready');
 await tap('start');await read('think');await tap('learn');await read('example');await shot('pilot-02-example');await next('compare');
 for(const kind of ['comparisons','fades'])for(const q of content.materials[kind]){await read(kind==='comparisons'?'compare':'fade');await tap('option','[data-id="'+q.answer+'"]');await tap('submit');await tool('automation_page_action',{action:'getData',wait:0.3,'wait-for-selector':'.pilot-root'});await tap('next');}
 await read('think');check('完整示例、两种对比、两步渐隐完成后才进入独立题',()=>{});await shot('pilot-03-independent');
 await answer({reason:false});d=await read('feedback');check('结论正确依据错误，由服务器记录部分正确且不推进',()=>{assert.equal(d.v.feedback.score,1);assert.equal(d.v.feedback.scheduleAdvanced,false);assert.equal(d.v.progress.due,'2026-10-22');});await shot('pilot-04-feedback');await next('compare');
 for(const kind of ['comparisons','fades'])for(const q of content.materials[kind]){await read(kind==='comparisons'?'compare':'fade');await tap('option','[data-id="'+q.answer+'"]');await tap('submit');await tool('automation_page_action',{action:'getData',wait:0.3,'wait-for-selector':'.pilot-root'});await tap('next');}
 d=await read('deferred');check('单点无其他知识穿插，补学后保留待补练而非当场刷成功',()=>assert.equal(d.v.progress.step,0));
 date='2026-10-22T04:00:00Z';await tool('simulator_open_page',{page:'pages/pilot/pilot'});await read('deferred','2026-10-22');await tap('start');await read('think');await answer();d=await read('feedback');check('注入次日后跨日双项首答推进3天并持久记录',()=>{assert.equal(d.v.feedback.scheduleAdvanced,true);assert.equal(d.v.progress.due,'2026-10-25');});await next('summary');
 await tool('simulator_open_page',{page:'pages/pilot/pilot'});d=await read('summary');check('重开页面通过真实HTTP恢复已确认结果',()=>assert.equal(d.v.progress.due,'2026-10-25'));await shot('pilot-05-summary');
 const disk=JSON.parse(fs.readFileSync(path.join(dir,'accounts.json')));check('服务端记录区分辅助、部分正确和跨日成功',()=>{const events=disk.accounts['local-pilot'].state.events;assert.ok(events.some(x=>x.assisted));assert.ok(events.some(x=>x.score===1));assert.equal(events.filter(x=>x.scheduleAdvanced).length,1);});
 // Seed an outbox left by a lost connection; the user recovers by a real button tap.
 await evaluate('function(){var p=getCurrentPages()[0];p.pending={type:"start",revision:0,key:"wechat-stale-outbox"};p.save(p.data.v,p.pending);p.setData({connected:false});return true;}');
 await tap('restore');d=await read('summary');check('旧进度冲突后恢复按钮查询最新状态并清理待提交命令',()=>assert.equal(d.connected,true));assert.equal(await evaluate('function(){return getCurrentPages()[0].pending===null;}'),true);
 // Reject an unversioned answer change before allowing a correctly versioned publication.
 const q=content.items.find(q=>q.purpose==='diagnostic');q.answer=q.options.find(o=>o.id!==q.answer).id;content.revision++;
 const publish=async()=>{const a=await (await fetch('http://127.0.0.1:8781/admin/data')).json();const r=await fetch('http://127.0.0.1:8781/admin/approve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nonce:a.nonce,hash:a.hash,confirmed:true})});return r.json();};
 const invalidVersion=await publish();check('答案变化未升语义版本必须拒绝',()=>assert.equal(invalidVersion.error,'SEMANTIC_VERSION_REQUIRED'));content.semanticRevision++;assert.equal((await publish()).error,'ITEM_VERSION_REQUIRED');q.revision++;assert.equal((await publish()).approved,true);
 await evaluate('function(){var p=getCurrentPages()[0];p.pending={type:"start",revision:p.data.v.revision,key:"wechat-content-outbox"};p.save(p.data.v,p.pending);p.setData({connected:false});return true;}');
 await tap('restore');d=await read('ready');check('内容实质更新后旧请求拒绝，恢复归档事实而非伪造新版掌握',()=>{assert.equal(d.connected,true);assert.equal(d.v.progress,null);assert.ok(d.v.invalidatedEventIds.length>0);});
 await tap('start');await read('think');await answer();await read('think');await answer();d=await read('feedback');check('恢复后重新完成诊断与独立双项作答并保存新版结果',()=>{assert.equal(d.v.feedback.qualified,true);assert.equal(d.v.events.at(-1).semanticRevision,2);assert.equal(d.v.feedback.scheduleAdvanced,false);});await next('summary');await shot('pilot-06-recovered');
 report.status='passed';report.eventCount=JSON.parse(fs.readFileSync(path.join(dir,'accounts.json'))).accounts['local-pilot'].state.events.length;
}catch(e){report.status='failed';report.error=e.message;process.exitCode=1;console.error(e.message);}
finally{
 try{if(backup!==undefined)await evaluate('function(){var raw='+JSON.stringify(backup)+';if(raw)wx.setStorageSync("zhongkui-pilot-local-v1",raw);else wx.removeStorageSync("zhongkui-pilot-local-v1");return true;}');await tool('simulator_open_page',{page:'pages/index/index'});report.originalPilotStorageRestored=true;}catch(e){report.cleanupError=e.message;}
 if(privateBackup)fs.writeFileSync(privateConfig,privateBackup);else fs.rmSync(privateConfig,{force:true});report.privateConfigRestored=true;
 await new Promise(r=>app.close(r));fs.rmSync(dir,{recursive:true,force:true});fs.writeFileSync(path.join(out,'wechat-flow.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,checks:report.checks.length,report:path.join(out,'wechat-flow.json')}));
}
