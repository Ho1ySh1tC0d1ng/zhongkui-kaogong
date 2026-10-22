import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import assert from 'node:assert/strict';import {spawn} from 'node:child_process';
const value=name=>{const i=process.argv.indexOf(name);return i<0?null:process.argv[i+1];};
const project=value('--project'),evidence=value('--evidence'),fixture=value('--fixture');
if(!project||!evidence||!fixture||![project,evidence,fixture].every(path.isAbsolute))throw Error('Require absolute --project --evidence --fixture; uses only an existing isolated fixture.');
const meta=JSON.parse(fs.readFileSync(path.join(project,'BUILD.json')));if(meta.mode!=='LOCAL_FIXTURE')throw Error('LOCAL_FIXTURE_ONLY');
fs.mkdirSync(evidence,{recursive:true});const steps=[];
const cli=process.env.WECHATIDE_CLI||path.join(os.homedir(),'.local/bin/wechatide');
async function call(tool,args={}){
 const flags=Object.entries(args).flatMap(([k,v])=>['--'+k,String(v)]);
 const out=await new Promise((resolve,reject)=>{const p=spawn('/usr/bin/script',['-q','/dev/null',cli,'-c','Codex',tool,'--project',project,...flags],{stdio:['inherit','pipe','pipe']});let data='';const timeout=setTimeout(()=>{p.kill();reject(Error('CLI_TIMEOUT '+tool));},40000);p.stdout.on('data',c=>data+=c);p.stderr.on('data',c=>data+=c);p.on('close',()=>{clearTimeout(timeout);resolve(data);});});
 const start=out.indexOf('{'),end=out.lastIndexOf('}');if(start<0)throw Error('CLI_NO_RESULT '+tool);
 const parsed=JSON.parse(out.slice(start,end+1));if(!parsed.ok||parsed.result?.success===false)throw Error('CLI_FAILED '+tool+' '+(parsed.message||parsed.result?.error||''));return parsed.result;
}
async function snapshot(){const r=await call('automation_evaluate',{'fn-source':'function(){return wx.getStorageSync("zk-exams-v2:ui-snapshot")}'});return JSON.parse(r.result);}
async function waitDay(day){for(let i=0;i<8;i++){const s=await snapshot();if(s.view?.day===day)return s;await new Promise(r=>setTimeout(r,150));}throw Error('SERVER_DAY_NOT_REFRESHED '+day);}
async function capture(name){await call('simulator_screenshot',{path:path.join(evidence,name+'.jpg'),wait:1});}
async function tap(type,fields={}){
 let s;
 for(let i=0;i<8;i++){
  s=await snapshot();const r=s.regions.find(r=>r.action.type===type&&Object.entries(fields).every(([k,v])=>r.action[k]===v));
  if(r){await call('automation_game_action',{action:'tap',x:r.x+r.w/2,y:r.y+r.h/2});
   const server=['start','submit','next','learn','teach','finish','bank','review','fortune','wish','draw','equip','resume'].includes(type);
   for(let check=0;check<8;check++){const after=await snapshot();if(after.notice&&!after.pending)throw Error('UI_NOTICE '+after.notice);if(!server||after.view.revision>s.view.revision)return after;await new Promise(r=>setTimeout(r,150));}
   throw Error('UI_RESULT_TIMEOUT '+type);}
  const x=s.width/2;await call('automation_game_action',{action:'touchstart',x,y:s.height-180});await call('automation_game_action',{action:'touchmove',x,y:230});await call('automation_game_action',{action:'touchend',x,y:230});
 }
 throw Error('VISIBLE_ACTION_NOT_FOUND '+type+' '+JSON.stringify(fields)+' '+s.notice);
}
function record(name,s){steps.push({name,scene:s.scene,revision:s.view.revision,balance:s.view.balance,pending:s.view.pending,phase:s.view.task?.phase,day:s.view.day});console.log('PASS '+name);}
async function answer(choice='a',reason){let s=await snapshot();const id=s.view.task.items[0].id;await tap('select',{id,field:'answer',value:choice});if(reason)await tap('select',{id,field:'reason',value:reason});return tap('submit');}
try{
 let s=await snapshot();assert.ok(s.view);assert.equal(s.view.revision,0,'Use a fresh isolated fixture');assert.equal(s.view.scope,'L1_LOCAL_TEST');record('小游戏真实入口与服务连接',s);await capture('01-room');
 s=await tap('start',{conceptId:'classification'});assert.equal(s.view.task.phase,'diagnostic');
 s=await answer('b');assert.equal(s.view.task.feedback[0].passed,false);record('先诊断故意答错，反馈定位',s);await capture('02-error');
 s=await tap('learn');assert.equal(s.view.task.phase,'example');await capture('03-example');
 s=await tap('next');assert.equal(s.view.task.phase,'compare');
 s=await tap('teach',{choice:'b'});assert.equal(s.view.task.phase,'compare');assert.equal(s.view.task.teachingFeedback.passed,false);
 s=await tap('teach',{choice:'a'});assert.equal(s.view.task.phase,'fade');
 s=await tap('teach',{choice:'a'});assert.equal(s.view.task.phase,'question');s=await answer();assert.equal(s.view.task.feedback[0].qualified,false);record('示例→错误对比重选→渐隐→辅助练习',s);
 await tap('finish');
 for(const concept of ['principal','additional']){await tap('start',{conceptId:concept});s=await answer();assert.equal(s.view.task.feedback[0].passed,true);await tap('finish');}
 await tap('start',{conceptId:'classification'});s=await snapshot();assert.equal(s.view.task.items[0].policy,'answer_and_reason');s=await answer('a','rule');assert.equal(s.view.task.feedback[0].qualified,false);record('穿插两个知识点后新变式，保留同日修复限制',s);
 await tap('bank');s=await tap('scene',{scene:'tree'});assert.ok(s.view.branches.some(b=>b.leaves.some(l=>l.scar)));await capture('04-tree');record('知识树曾错留痕、辅助不冒充独立叶',s);
 await tap('scene',{scene:'profile'});s=await tap('fortune');assert.ok(['小吉','中吉','大吉'].includes(s.view.fortune.rank));record('日签鼓励',s);
 // Advance only the isolated server clock; never change the real user/system clock.
 fs.writeFileSync(path.join(fixture,'day.txt'),'2026-10-23');await call('simulator_refresh');
 s=await waitDay('2026-10-23');assert.equal(s.view.day,'2026-10-23');await tap('review');
 for(let i=0;i<3;i++){s=await snapshot();const q=s.view.task.items[i];await tap('select',{id:q.id,field:'answer',value:i===1?'b':'a'});if(i<2)await tap('question',{index:i+1});}
 s=await tap('submit');assert.equal(s.view.task.feedback.length,3);assert.deepEqual(s.view.task.feedback.map(r=>r.passed),[true,false,true]);await capture('05-group-feedback');record('次日共享材料整组提交，逐题奖励与分概念排期',s);
 const failedId=s.view.task.items[1].id;await tap('repair');await tap('select',{id:failedId,field:'answer',value:'a'});s=await tap('submit');assert.equal(s.view.task.feedback[1].passed,false);assert.equal(s.view.task.repairResult[0].passed,true);assert.equal(s.view.concepts.find(c=>c.id==='principal').step,0);record('点击纠错只补原槽，不改首答与间隔',s);
 await tap('bank');
 for(const [day,purpose] of [['2026-10-29','probe7'],['2026-11-19','probe28']]){
  fs.writeFileSync(path.join(fixture,'day.txt'),day);await call('simulator_refresh');await waitDay(day);await tap('review');s=await snapshot();assert.equal(s.view.task.kind,'assessment');assert.equal(s.view.task.items[0].purpose,purpose);s=await answer();assert.equal(s.view.task.feedback[0].passed,true);record(purpose+'未见变式抽检（模拟日期）',s);await tap('bank');
 }
 await tap('scene',{scene:'collection'});s=await snapshot();assert.ok(s.view.balance>=10);await tap('wish',{itemId:'seal'});s=await tap('draw');assert.equal(Object.keys(s.view.collection.draws).length,1);await capture('06-collection');record('学习铜钱兑换永久藏品',s);
 await tap('scene',{scene:'profile'});s=await snapshot();assert.equal(s.view.assessments.length,2);await capture('07-retention');record('长期验证记录可查看',s);
 const persisted=JSON.parse(fs.readFileSync(path.join(fixture,'store.json'))).accounts.local.state;
 assert.equal(persisted.balance,s.view.balance);assert.equal(persisted.revision,s.view.revision);record('UI结果与服务端持久账本一致',s);
 fs.writeFileSync(path.join(evidence,'flow.json'),JSON.stringify({status:'passed',scope:'L1_REAL_GAME_LOCAL_FIXTURE',dates:'SIMULATED',steps},null,2));
}catch(e){await capture('failure').catch(()=>{});fs.writeFileSync(path.join(evidence,'flow.json'),JSON.stringify({status:'failed',error:e.message,steps},null,2));throw e;}
