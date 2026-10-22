import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {initialState,transition,view,dayAt} from '../pilot/learning.mjs';
const c=JSON.parse(fs.readFileSync(new URL('../content/pilot-draft.json',import.meta.url)));
test('诊断未想起立即可学习，不强制等待，也不算独立成功',()=>{
 let s=initialState();s=transition(c,s,{type:'start'},'2026-10-21');assert.equal(s.stage,'think');
 s=transition(c,s,{type:'learn'},'2026-10-21');assert.equal(s.stage,'example');assert.equal(s.events[0].assisted,true);assert.equal(s.progress,null);
 assert.equal(JSON.stringify(view(c,s)).includes('reasonAnswer'),false);
});
const act=(s,type,day='2026-10-21',extra={})=>transition(c,s,{type,...extra},day);
function answer(s,day,{cc=true,rc=true}={}){s=act(s,'reveal',day);const q=c.items.find(q=>q.id===s.itemId);s=act(s,'conclusion',day,{optionId:cc?q.answer:q.options.find(o=>o.id!==q.answer).id});return act(s,'reason',day,{optionId:rc?q.reasonAnswer:q.reasons.find(o=>o.id!==q.reasonAnswer).id});}
function train(day='2026-10-21'){let s=answer(act(initialState(),'start',day),day);assert.equal(s.purpose,'training');return answer(s,day);}
test('诊断四种结果正确分流，未锁定双项前不泄漏答案',()=>{
 for(const [cc,rc,stage] of [[true,true,'think'],[true,false,'compare'],[false,true,'example'],[false,false,'example']]){
  let s=act(initialState(),'start');s=answer(s,'2026-10-21',{cc,rc});assert.equal(s.stage,stage);assert.equal(s.progress,null);
 }
 let s=act(initialState(),'start');assert.ok(!('options' in view(c,s)));s=act(s,'reveal');assert.ok(!('reasons' in view(c,s)));s=act(s,'conclusion','2026-10-21',{optionId:'1'});assert.equal(s.feedback,null);assert.throws(()=>act(s,'conclusion','2026-10-21',{optionId:'0'}),/INVALID_ACTION/);
});
test('两步对比和渐隐有辅助记录，之后独立题判分四组合',()=>{
 let s=act(act(initialState(),'start'),'learn');s=act(s,'next');
 for(const kind of ['comparisons','fades'])for(let i=0;i<2;i++){const q=c.materials[kind][i];assert.equal('answer' in view(c,s).material,false);s=act(s,'materialAnswer','2026-10-21',{optionId:q.answer});s=act(s,'next');}
 assert.equal(s.stage,'think');assert.equal(s.purpose,'training');assert.equal(s.events.filter(e=>e.evidence==='scaffolded').length,4);
 for(const [cc,rc,score] of [[true,true,2],[true,false,1],[false,true,0],[false,false,0]]){const t=answer(s,'2026-10-21',{cc,rc});assert.equal(t.feedback.score,score);assert.equal(t.feedback.qualified,cc&&rc);assert.equal(t.progress.due,'2026-10-22');assert.equal(t.feedback.scheduleAdvanced,false);}
});
test('独立错答回补理解；单知识点没有穿插项时延后，不立即刷出独立成功',()=>{
 let s=train();s=act(s,'next');s=act(s,'start');s=answer(s,'2026-10-21',{rc:false});s=act(s,'next');assert.equal(s.stage,'compare');
 for(const kind of ['comparisons','fades'])for(const q of c.materials[kind]){s=act(s,'materialAnswer','2026-10-21',{optionId:q.answer});s=act(s,'next');}
 assert.equal(s.stage,'deferred');assert.equal(s.progress.due,'2026-10-22');assert.equal(s.events.filter(e=>e.scheduleAdvanced).length,0);
});
test('跨日金样为22→25→1→15；同日练习和辅助不能推进',()=>{
 let s=act(train(),'next');
 for(const [day,due] of [['2026-10-22','2026-10-25'],['2026-10-25','2026-11-01'],['2026-11-01','2026-11-15']]){s=answer(act(s,'startReview',day),day);assert.equal(s.progress.due,due);assert.equal(s.feedback.scheduleAdvanced,true);s=act(s,'next',day);}
 const before=s.progress.due;s=answer(act(s,'start','2026-11-01'),'2026-11-01');assert.equal(s.progress.due,before);assert.equal(s.feedback.scheduleAdvanced,false);
 s=act(s,'next','2026-11-01');assert.throws(()=>act(s,'startReview','2026-11-01'),/NOT_DUE/);
});
test('跨日错误、先学习与跨午夜均不能推进，首答错误保留',()=>{
 for(const mode of ['wrong','assisted','midnight']){
  let s=act(train(),'next');s=act(s,'startReview','2026-10-22');
  if(mode==='assisted')s=act(s,'learn','2026-10-22');else s=answer(s,mode==='midnight'?'2026-10-23':'2026-10-22',{rc:mode!=='wrong'});
  assert.equal(s.feedback.scheduleAdvanced,false);assert.equal(s.progress.step,0);assert.equal(s.progress.due,mode==='midnight'?'2026-10-24':'2026-10-23');
 }
 assert.equal(dayAt('2026-10-21T16:00:00Z'),'2026-10-22');
});
test('抽检不推进复习，已曝光题不可重新包装为未见',()=>{
 let s=act(train(),'next');s=act(s,'startProbe','2026-10-28');const id=s.itemId;s=answer(s,'2026-10-28');assert.equal(s.feedback.scheduleAdvanced,false);s=act(s,'next','2026-10-28');assert.throws(()=>act(s,'startProbe','2026-10-28'),/NO_TASK/);s=act(s,'startProbe','2026-11-18');assert.notEqual(s.itemId,id);
});
test('语义版本变化拒绝旧会话；非实质版本变化不改已有事实',()=>{
 const s=act(initialState(),'start');assert.throws(()=>transition({...c,semanticRevision:2},s,{type:'reveal'},'2026-10-21'),/CONTENT_REVISED/);
 const t=transition({...c,revision:2},s,{type:'reveal'},'2026-10-21');assert.equal(t.stage,'conclusion');assert.equal(s.stage,'think');
});
test('答前查看来源必须记辅助；不能看法条后仍冒充跨日独立成功',()=>{
 let s=act(train(),'next');s=act(s,'startReview','2026-10-22');s=act(s,'source','2026-10-22');s=answer(s,'2026-10-22');assert.equal(s.feedback.qualified,false);assert.equal(s.feedback.assisted,true);assert.equal(s.feedback.scheduleAdvanced,false);assert.equal(s.progress.due,'2026-10-23');
});
