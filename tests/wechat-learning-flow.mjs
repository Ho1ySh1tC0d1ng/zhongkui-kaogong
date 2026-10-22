// WeChat simulator E2E for the low-input v3 prototype. Test-account build only.
// Date fixtures are synthetic. Both storage keys are preserved; no real clipboard writes.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {freshClickState} from '../click_domain.js';
import {addDays} from '../domain.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),project=path.join(root,'dist/wechat-test');
const output=process.env.WECHAT_E2E_OUTPUT||path.join(root,'dist/wechat-evidence');
const cli=process.env.WECHATIDE_CLI||path.join(process.env.HOME,'.local/bin/wechatide');
assert.equal(JSON.parse(fs.readFileSync(path.join(project,'BUILD.json'))).mode,'test-account');
fs.mkdirSync(output,{recursive:true});
const report={kind:'wechat-low-input-v3-e2e',startedAt:new Date().toISOString(),syntheticDateFixtures:true,checks:[],steps:[],screenshots:[]};
function call(tool,params={}){
 const args=['-q','/dev/null',cli,'-c','Codex',tool,'--project',project];for(const [k,v] of Object.entries(params))args.push('--'+k,typeof v==='string'?v:JSON.stringify(v));
 const run=spawnSync('/usr/bin/script',args,{encoding:'utf8',timeout:45000,maxBuffer:4*1024*1024,stdio:['ignore','pipe','pipe']});
 let body;try{body=JSON.parse((run.stdout||'').slice((run.stdout||'').indexOf('{')).trim());}catch{throw Error('Invalid CLI response: '+tool+' '+(run.error?.message||''));}
 report.steps.push({tool,ok:body.ok});if(!body.ok||body.result?.success===false)throw Error(tool+': '+(body.message||body.result?.error||'failed'));
 let result=body.result;while(result&&typeof result==='object'&&'result' in result)result=result.result;return result;
}
function evaluate(fn,args=[]){return call('automation_evaluate',{'fn-source':'function(){return ('+fn+').apply(null,'+JSON.stringify(args)+');}'});}
function read(){const d=call('automation_page_action',{action:'getData','wait-for-selector':'.container'}).data;return {...d,progress:Object.fromEntries(d.progress.map(p=>[p.id,p]))};}
function tap(action,extra=''){const selector='button[data-action="'+action+'"]'+extra;return call('automation_element_action',{action:'tap',selector,'wait-for-selector':selector});}
function nav(tab){tap('navigate','[data-tab="'+tab+'"]');}
function check(name,fn){fn();report.checks.push(name);console.log('PASS '+name);}
function shot(name){const file=path.join(output,name+'.jpg');call('simulator_screenshot',{path:file});report.screenshots.push(file);}
function answer({conclusion=true,reason=true}={}){tap('reveal');let d=read();tap('conclusion','[data-index="'+(conclusion?d.question.answer:(d.question.answer+1)%3)+'"]');d=read();tap('reason','[data-index="'+(reason?d.reason.answer:(d.reason.answer+1)%3)+'"]');}
function pass(){answer();tap('next');}
function finish(){for(let i=0;i<15;i++){if(read().session.stage==='result')return;pass();}throw Error('Session did not finish');}
const backupFile=path.join(output,'.simulator-storage-backup.json');
let backup=fs.existsSync(backupFile)?JSON.parse(fs.readFileSync(backupFile,'utf8')):null;
function recoverBackup(){if(!backup)return;const r=evaluate('function(raw,legacy){var a=getApp(),p=getCurrentPages()[0];if(a.__clickApis){wx.showModal=a.__clickApis.showModal;wx.setClipboardData=a.__clickApis.setClipboardData;}if(raw)wx.setStorageSync("zhongkui-miniprogram-v3",raw);else wx.removeStorageSync("zhongkui-miniprogram-v3");if((wx.getStorageSync("zhongkui-miniprogram-v2")||"")!==(legacy||""))throw Error("legacy storage changed");p.onLoad();p.setData({tab:"map",experimentsExpanded:false});p.startedAt=Date.now();delete a.__clickApis;delete a.__clickConfirm;delete a.__clickModals;delete a.__clickExport;return {restored:(wx.getStorageSync("zhongkui-miniprogram-v3")||"")===(raw||"")};}',[backup.raw,backup.legacy]);assert.equal(r.restored,true);fs.rmSync(backupFile,{force:true});}
try{
 if(backup){recoverBackup();backup=null;}
 call('simulator_open_page',{page:'pages/index/index'});
 report.compiler={wxml:call('compile_wxml',{'file-path':'pages/index/index.wxml','compile-type':'miniprogram'}),wxss:call('compile_wxss',{'file-path':'pages/index/index.wxss','compile-type':'miniprogram'})};
 call('automation_page_action',{action:'getData','data-path':'tab',wait:2,'wait-for-selector':'.container'});
 check('微信 WXML/WXSS 编译成功且页面就绪',()=>{assert.equal(report.compiler.wxml.success,true);assert.equal(report.compiler.wxss.success,true);});
 backup=evaluate('function(){return {raw:wx.getStorageSync("zhongkui-miniprogram-v3"),legacy:wx.getStorageSync("zhongkui-miniprogram-v2")};}');
 fs.writeFileSync(backupFile,JSON.stringify(backup),{mode:0o600,flag:'wx'});
 evaluate('function(state){var p=getCurrentPages()[0];p.persist(state);p.setData({tab:"map",notice:"",experimentsExpanded:false});p.refresh();var a=getApp();a.__clickApis={showModal:wx.showModal,setClipboardData:wx.setClipboardData};a.__clickConfirm=true;a.__clickModals=[];wx.showModal=function(o){a.__clickModals.push(o.title);if(o.success)o.success({confirm:a.__clickConfirm,cancel:!a.__clickConfirm});};wx.setClipboardData=function(o){a.__clickExport=JSON.parse(o.data);if(o.success)o.success({});};return true;}',[freshClickState()]);
 check('日常页面没有输入框且默认不冻结知识',()=>{assert.equal(call('automation_page_action',{action:'querySelectorAll',selector:'textarea,input'}).elements.length,0);assert.equal(read().holdouts.length,0);});shot('01-map');
 tap('lesson','[data-id="1"]');tap('begin');check('遮住选项先回想，无强制等待',()=>{const d=read();assert.equal(d.session.stage,'think');assert.equal(d.question,null);assert.equal(d.point.title,'财产返还');});shot('02-think');
 tap('skip');check('没想起可直接学习，记录辅助且不能独立通过',()=>{const f=read().session.feedback;assert.equal(f.assisted,true);assert.equal(f.qualified,false);});tap('next');
 tap('reveal');let d=read();tap('conclusion','[data-index="'+d.question.answer+'"]');check('结论提交后不泄露对错，必须继续判断依据',()=>{assert.equal(read().session.stage,'reason');assert.equal(read().session.feedback,null);});
 d=read();tap('reason','[data-index="'+((d.reason.answer+1)%3)+'"]');check('结论对依据错自动记部分掌握，无需手填纠错',()=>{const d=read();assert.equal(d.session.feedback.score,1);assert.match(d.session.feedback.label,/依据/);});shot('03-correction');tap('next');
 tap('reveal');d=read();tap('conclusion','[data-index="'+d.question.answer+'"]');nav('record');
 // Recompile clears in-runtime mocks, so only persistent decisions are tested here.
 call('simulator_open_page',{page:'pages/index/index'});call('automation_page_action',{action:'getData','data-path':'tab',wait:2,'wait-for-selector':'.container'});nav('study');
 check('重开页面保留未完成的结论，继续依据阶段',()=>assert.equal(read().session.stage,'reason'));
 d=read();tap('reason','[data-index="'+d.reason.answer+'"]');tap('next');finish();
 check('纠错项穿插后回流，通过第一关仅获20XP',()=>{const d=read();assert.equal(d.xp,20);assert.equal(d.completed,1);assert.equal(d.history.some(h=>h.assisted),true);});
 for(const id of [2,3]){nav('map');tap('lesson','[data-id="'+id+'"]');tap('begin');if(id===2){answer({conclusion:false});check('结论错误不能被正确依据抵消',()=>assert.equal(read().session.feedback.qualified,false));tap('next');}finish();}
 check('三关九项零打字完成',()=>{const d=read();assert.equal(d.completed,3);assert.equal(d.xp,60);assert.equal(Object.keys(d.progress).length,9);});shot('04-complete');
 const today=read().today,yesterday=addDays(today,-1);
 evaluate('function(day,today){var p=getCurrentPages()[0],progress={};Object.keys(p.state.progress).forEach(function(id){progress[id]=Object.assign({},p.state.progress[id],{firstLearnedDay:day,lastExposureDay:day,due:today,lastReview:null});});p.persist(Object.assign({},p.state,{progress:progress}));p.refresh();return true;}',[yesterday,today]);
 nav('review');tap('review');finish();
 check('跨日双项首答正确推进3天，复习奖励每日一次',()=>{const d=read();assert.equal(d.xp,70);assert.equal(d.progress.c1.due,addDays(today,3));assert.equal(d.metrics.reviewCorrect,9);});
 nav('review');tap('review','[data-practice="yes"]');finish();check('同日自由温习不延长间隔或刷经验',()=>{const d=read();assert.equal(d.xp,70);assert.equal(d.progress.c1.due,addDays(today,3));});
 evaluate('function(day){var p=getCurrentPages()[0],progress={};Object.keys(p.state.progress).forEach(function(id){progress[id]=Object.assign({},p.state.progress[id],{firstLearnedDay:day});});p.persist(Object.assign({},p.state,{progress:progress}));p.refresh();return true;}',[addDays(today,-7)]);
 nav('validation');check('默认是正常复习中的变式抽检，留出实验折叠且无自动冻结',()=>{const d=read();assert.equal(d.metrics.probeDue,9);assert.equal(d.experimentsExpanded,false);assert.equal(d.holdouts.length,0);assert.equal(call('automation_page_action',{action:'querySelectorAll',selector:'button[data-action="enroll"]'}).elements.length,0);});
 tap('routine');check('每次抽检最多3项，使用预留情境题',()=>{assert.equal(read().session.queue.length,3);assert.equal(read().question,null);});answer({reason:false});tap('next');finish();
 check('抽检只记首次成绩，错误不回流刷分且不奖励XP',()=>{const d=read();assert.equal(d.metrics.probeTotal,3);assert.equal(d.metrics.probeCorrect,2);assert.equal(d.metrics.probeDue,6);assert.equal(d.xp,70);});shot('05-routine');
 for(let i=0;i<2;i++){nav('validation');tap('routine');finish();}
 evaluate('function(first,oldDay){var p=getCurrentPages()[0],progress={};Object.keys(p.state.progress).forEach(function(id){progress[id]=Object.assign({},p.state.progress[id],{firstLearnedDay:first});});p.persist(Object.assign({},p.state,{progress:progress,checks:p.state.checks.map(function(c){return Object.assign({},c,{day:oldDay});})}));p.refresh();return true;}',[addDays(today,-28),addDays(today,-21)]);
 nav('validation');tap('routine');finish();check('28天变式使用另一题池，保留实际接触和练习次数',()=>{const d=read();assert.equal(d.metrics.probeTotal,12);assert.equal(d.checks[0].milestone,28);assert.equal(d.checks[0].questionId.endsWith('-reserved-1'),true);assert.ok(d.checks[0].practiceCount>0);});
 // Restore safe modal/clipboard mocks after the earlier recompile.
 evaluate('function(){var a=getApp();a.__clickApis={showModal:wx.showModal,setClipboardData:wx.setClipboardData};a.__clickConfirm=false;a.__clickModals=[];wx.showModal=function(o){a.__clickModals.push(o.title);if(o.success)o.success({confirm:a.__clickConfirm,cancel:!a.__clickConfirm});};wx.setClipboardData=function(o){a.__clickExport=JSON.parse(o.data);if(o.success)o.success({});};return true;}');
 nav('validation');tap('toggleExperiment');tap('enroll','[data-id="c1"][data-delay="7"]');check('拒绝确认不会开启留出实验',()=>assert.equal(read().holdouts.length,0));
 evaluate('function(){getApp().__clickConfirm=true;return true;}');
 for(const [id,delay] of [['c1',7],['c2',28],['c3',7],['a1',7]])tap('enroll','[data-id="'+id+'"][data-delay="'+delay+'"]');
 check('7/28天留出仅主动确认后开启，未到期不能开始',()=>{const d=read();assert.equal(d.holdouts.length,4);assert.equal(d.holdouts[0].canStart,false);assert.equal(d.progress.c1.held,true);});
 tap('exposure','[data-id="c3"]');tap('cancel','[data-id="holdout-4"]');check('额外接触有标记，取消后恢复复习',()=>{const d=read();assert.equal(d.holdouts[2].contaminated,true);assert.equal(d.metrics.holdoutCancelled,1);assert.equal(d.progress.a1.held,false);});
 evaluate('function(today,d7,d28){var p=getCurrentPages()[0];p.persist(Object.assign({},p.state,{holdouts:p.state.holdouts.map(function(h){return h.status!=="pending"?h:Object.assign({},h,{lastExposureDay:h.delay===28?d28:d7,due:today});})}));p.refresh();return true;}',[today,addDays(today,-7),addDays(today,-28)]);
 for(const [id,correct] of [['holdout-1',true],['holdout-2',false],['holdout-3',true]]){nav('validation');tap('assess','[data-id="'+id+'"]');answer({conclusion:correct});tap('next');}
 check('留出结果保留失败分母，污染排除，7/28与默认抽检分开',()=>{const d=read();assert.equal(d.metrics.holdoutClean,2);assert.equal(d.metrics.holdoutCorrect,1);assert.equal(d.holdouts[1].actualDelay,28);assert.equal(d.metrics.probeTotal,12);assert.equal(d.xp,70);});shot('06-holdout');
 nav('record');tap('exportRecord');check('导出包含双项判分与限制声明，不伪造文字回忆',()=>{const x=evaluate('function(){var a=getApp();return {format:a.__clickExport.format,grading:a.__clickExport.grading,count:a.__clickExport.state.history.length,recallPresent:a.__clickExport.state.history.some(function(h){return "recall" in h;}),confirmed:a.__clickModals.indexOf("复制完整学习记录")>=0};}');assert.equal(x.format,'zhongkui-click-v3');assert.match(x.grading,/not proof/);assert.equal(x.recallPresent,false);assert.equal(x.confirmed,true);assert.ok(x.count>30);});
 tap('privacy');evaluate('function(){getApp().__clickConfirm=false;return true;}');tap('reset');check('拒绝清空时数据不变',()=>assert.equal(read().xp,70));evaluate('function(){getApp().__clickConfirm=true;return true;}');tap('reset');check('确认清空恢复初始界面',()=>{assert.equal(read().xp,0);assert.equal(read().metrics.probeTotal,0);});
 report.consoleErrors=call('get_simulator_console',{command:'grep -i error'});check('完整流程未发现应用控制台错误',()=>assert.equal(report.consoleErrors,''));report.status='passed';
}catch(error){report.status='failed';report.error=error.message;process.exitCode=1;console.error(error.message);}
finally{
 if(backup){try{recoverBackup();report.originalStorageRestored=true;}catch(error){report.originalStorageRestored=false;report.cleanupError=error.message;report.status='failed';process.exitCode=1;}}
 report.endedAt=new Date().toISOString();fs.writeFileSync(path.join(output,'learning-flow.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,checks:report.checks.length,originalStorageRestored:report.originalStorageRestored,report:path.join(output,'learning-flow.json')}));
}
