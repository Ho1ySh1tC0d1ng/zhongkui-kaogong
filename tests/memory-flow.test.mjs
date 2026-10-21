import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as d from '../domain.js';
import {recallById} from '../content.js';
const day='2026-10-21';
function begin(state=d.freshState(),id=1,today=day){const s=d.startLesson(state,id,today);return {...s,session:{...s.session,stage:'battle'}};}
function response(s,today=day){s=d.submitRecall(s,recallById(s.session.queue[0]).criteria.join('；'),'high',today);s=d.answer(s,d.currentQuestion(s).answer,today);return d.gradeRecall(s,2,'',today);}
function finish(s,today=day){let i=0;while(s.session.stage==='battle'&&i++<30){s=response(s,today);s=d.continueSession(s,today);}assert.equal(s.session.stage,'result');return {...s,session:null};}
function learned(){return finish(begin());}
function enroll(s,ids=['c1'],delay=7){return d.enrollAssessment(s,ids,delay,day);}
function assess(s,when){s=d.startAssessment(s,s.assessments[0].id,when);while(s.session.stage==='battle')s=d.submitAssessment(s,'我根据法律性质、对象与依据区分，不能只按名称判断。','medium',when);while(s.session.stage==='assess-grade')s=d.gradeAssessment(s,2,when);return s;}
test('a choice alone cannot stand in for active recall',()=>{const s=begin();assert.equal(d.answer(s,d.currentQuestion(s).answer,day),s);});
test('recall requires text and pre-answer confidence; submitted recall is locked',()=>{
  const s=begin();assert.equal(d.submitRecall(s,'','high',day),s);assert.equal(d.submitRecall(s,'我记得','',day),s);
  const submitted=d.submitRecall(s,'返还财产属于民事责任，因为着眼于权利恢复。','medium',day);assert.equal(d.submitRecall(submitted,'改答案','high',day),submitted);assert.equal(submitted.session.recall.text,'返还财产属于民事责任，因为着眼于权利恢复。');
});
test('correct choice cannot bypass reasoning self-grade or correction requirement',()=>{
  let s=d.submitRecall(begin(),'想不起','low',day);s=d.answer(s,d.currentQuestion(s).answer,day);
  assert.equal(d.continueSession(s,day),s);assert.equal(d.gradeRecall(s,1,'',day),s);
  s=d.gradeRecall(s,1,'应该根据责任性质区分，不能凭名字。',day);assert.equal(s.session.feedback.qualified,false);assert.equal(s.history[0].score,1);assert.ok(s.history[0].correction);assert.equal(d.continueSession(s,day).session.solved.length,0);
});
test('wrong choice and hints prohibit independent score even when user asks for 2',()=>{
  for(const hint of [false,true]){let s=begin();s={...s,session:{...s.session,hinted:hint}};s=d.submitRecall(s,'按照责任性质分类','high',day);const q=d.currentQuestion(s);s=d.answer(s,hint?q.answer:(q.answer+1)%3,day);assert.equal(d.gradeRecall(s,2,'',day),s);}
});
test('free practice on the review day cannot become fresh cross-day evidence',()=>{
  let s=learned();const next=d.addDays(day,1);s=finish(d.startReview(s,next,true),next);const count=s.progress.c1.reviewCount;s=finish(d.startReview(s,next),next);assert.equal(s.progress.c1.reviewCount,count);assert.equal(s.progress.c1.due,next);
});
test('drafts, confidence and ungraded feedback survive reload',()=>{
  let s=begin();s={...s,session:{...s.session,draft:'尚未提交的回忆',confidence:'medium'}};assert.deepEqual(d.restore(JSON.stringify(s)),s);
  s=d.submitRecall(s,s.session.draft,s.session.confidence,day);s=d.answer(s,d.currentQuestion(s).answer,day);assert.deepEqual(d.restore(JSON.stringify(s)),s);
});
test('feedback left open overnight can be completed without extending a stale review',()=>{
  let s=d.startReview(learned(),'2026-10-22');s=d.submitRecall(s,'根据责任性质判断','medium','2026-10-22');s=d.answer(s,d.currentQuestion(s).answer,'2026-10-22');
  const graded=d.gradeRecall(s,2,'','2026-10-23');assert.notEqual(graded,s);assert.equal(graded.session.feedback.graded,true);assert.equal(graded.progress.c1.reviewCount,0);assert.equal(graded.progress.c1.due,'2026-10-24');
});
test('a recall locked yesterday cannot be promoted as fresh evidence after midnight',()=>{
  let s=d.startReview(learned(),'2026-10-22');s=d.submitRecall(s,'根据责任性质判断','medium','2026-10-22');s=d.answer(s,d.currentQuestion(s).answer,'2026-10-23');s=d.gradeRecall(s,2,'','2026-10-23');assert.equal(s.progress.c1.reviewCount,0);assert.equal(s.progress.c1.due,'2026-10-24');assert.equal(s.history.at(-1).day,'2026-10-22');
});
test('v1 migration preserves earned state but does not manufacture new recall evidence',()=>{
  const current=learned();const legacy={...current,version:1};delete legacy.assessments;for(const p of Object.values(legacy.progress))delete p.lastExposureDay;
  legacy.history=legacy.history.map(({day,pointId,questionId,kind,correct,hinted,repeat})=>({day,pointId,questionId,kind,correct,hinted,repeat}));const loaded=d.restore(JSON.stringify(legacy));assert.equal(loaded.xp,20);assert.deepEqual(loaded.completed,[1]);assert.equal(loaded.version,2);assert.ok(loaded.history.every(h=>h.legacy));assert.equal(loaded.progress.c1.lastExposureDay,day);
});
test('assessment enrollment validates samples and removes holdout from daily due queue',()=>{
  let s=learned();assert.equal(d.enrollAssessment(s,['unknown'],7,day),s);assert.equal(d.enrollAssessment(s,['c1'],14,day),s);s=enroll(s);assert.equal(s.assessments[0].tasks[0].due,'2026-10-28');assert.ok(!d.duePoints(s,'2026-10-28').includes('c1'));assert.equal(d.startAssessment(s,'retention-1','2026-10-27'),s);assert.equal(d.enrollAssessment(s,['c1'],28,day),s);
});
test('7-day and 28-day cohorts reserve different unseen items',()=>{
  let s=enroll(learned(),['c1'],7);s=enroll(s,['c2'],28);assert.equal(s.assessments[1].tasks[0].due,'2026-11-18');assert.deepEqual(d.assessmentCandidates(s),['c3']);
});
test('assessment collects whole batch before showing criteria, persists progress and grants no XP',()=>{
  let s=enroll(learned(),['c1','c2'],7);s=d.startAssessment(s,'retention-1','2026-10-28');s=d.submitAssessment(s,'根据适用性质和权利关系判断','high','2026-10-28');assert.equal(s.session.stage,'battle');assert.equal(s.session.feedback,null);assert.equal(d.gradeAssessment(s,2,'2026-10-28'),s);s=d.restore(JSON.stringify(s));
  s=d.submitAssessment(s,'不能只看付款，要看款项性质与依据','medium','2026-10-28');assert.equal(s.session.stage,'assess-grade');s=d.gradeAssessment(s,2,'2026-10-28');s=d.restore(JSON.stringify(s));s=d.gradeAssessment(s,1,'2026-10-28');assert.equal(s.session.stage,'result');assert.equal(s.xp,20);assert.equal(s.session.reward,0);assert.equal(s.assessments[0].tasks[0].clean,true);assert.equal(s.progress.c1.due,'2026-10-29');assert.equal(d.assessmentSummary(s).correct,1);
});
test('extra exposure stays visible and excludes records from strict retention',()=>{
  let s=enroll(learned());s=d.recordExposure(s,'c1','2026-10-23');s=assess(s,'2026-10-28');assert.equal(s.assessments[0].tasks[0].contaminated,true);assert.equal(s.assessments[0].tasks[0].clean,false);assert.equal(d.assessmentSummary(s).clean,0);
});
test('reopening lesson or free practice marks frozen samples as exposed',()=>{
  let s=enroll(learned());s=d.startLesson(s,1,'2026-10-23');assert.equal(s.assessments[0].tasks[0].contaminated,true);
  s=enroll(learned());s=d.startReview(s,'2026-10-23',true);s=d.submitRecall(s,'按照责任性质判断','medium','2026-10-23');assert.equal(s.assessments[0].tasks[0].contaminated,true);
});
test('late tests retain actual interval rather than masquerading as 7-day data',()=>{
  const s=assess(enroll(learned()),'2026-10-30');assert.equal(s.assessments[0].tasks[0].actualDelay,9);assert.equal(s.assessments[0].tasks[0].clean,false);assert.equal(d.assessmentSummary(s).tested,1);
});
test('simulation cannot start a real batch, and demo outcomes never enter real summary',()=>{
  let s=enroll(learned());s={...s,dayOffset:7};assert.equal(d.startAssessment(s,'retention-1','2026-10-28'),s);
  s=enroll({...learned(),dayOffset:1});s=assess(s,'2026-10-28');assert.equal(s.assessments[0].tasks[0].clean,true);assert.equal(d.assessmentSummary(s).planned,0);assert.equal(d.assessmentSummary(s).tested,0);
});
test('withdrawal restores due review, retains denominator and cannot reuse seen reserve',()=>{
  let s=enroll(learned());s=d.cancelAssessment(s,'retention-1','2026-10-23');assert.ok(d.duePoints(s,'2026-10-23').includes('c1'));assert.equal(d.assessmentSummary(s).planned,1);assert.equal(d.assessmentSummary(s).cancelled,1);assert.ok(!d.assessmentCandidates(s).includes('c1'));
});
test('exports retain raw recall, grading origin, clock and versions',()=>{
  const s=assess(enroll(learned()),'2026-10-28'),out=d.exportLearning(s,'2026-10-28');assert.equal(out.format,'zhongkui-memory-v2');assert.equal(out.state.assessments[0].tasks[0].grading,'self');assert.ok(out.state.history[0].recall);assert.ok(out.state.history[0].contentVersion);assert.equal(out.state.history[0].clock,'real');
});
test('high-confidence partial recall is recorded as a priority weakness',()=>{
  let s=d.startReview(learned(),'2026-10-22');s=d.submitRecall(s,'只记住了一个结论','high','2026-10-22');s=d.answer(s,d.currentQuestion(s).answer,'2026-10-22');s=d.gradeRecall(s,1,'还需要说明责任性质与适用条件。','2026-10-22');assert.equal(s.progress.c1.mistakes,1);assert.equal(s.progress.c1.highConfidenceMistakes,1);
});
test('real 28-day measurements use actual delay and remain separate from practice',()=>{
  const s=assess(enroll(learned(),['c1'],28),'2026-11-18');assert.equal(s.assessments[0].tasks[0].clean,true);assert.equal(d.assessmentSummary(s).correct,1);assert.equal(s.progress.c1.reviewCount,0);
});
test('a changed content version excludes retention from clean results',()=>{
  let s=enroll(learned());s={...s,assessments:s.assessments.map(b=>({...b,tasks:b.tasks.map(t=>({...t,contentVersion:'older-content'}))}))};s=assess(s,'2026-10-28');assert.equal(d.assessmentSummary(s).clean,0);
});
test('malformed new feedback and assessment grade cursor recover without page crashes',()=>{
  let s=begin();s={...s,session:{...s.session,feedback:{questionId:'c1-0',correct:true}}};assert.deepEqual(d.restore(JSON.stringify(s)),d.freshState());
  s=enroll(learned());s=d.startAssessment(s,'retention-1','2026-10-28');s={...s,session:{...s.session,queue:[],stage:'assess-grade',drafts:[]}};assert.deepEqual(d.restore(JSON.stringify(s)),d.freshState());
});
test('v1 in-progress choice feedback restarts at recall and preserves pending queue',()=>{
  const base=learned();const legacy={...base,version:1,session:{kind:'review',stage:'battle',queue:['c1','c2'],solved:['c3'],turn:1,hinted:false,attempts:2,feedback:{questionId:'c1-0',correct:true,index:1,qualified:true}}};
  const s=d.restore(JSON.stringify(legacy));assert.equal(s.xp,20);assert.deepEqual(s.session.queue,['c1','c2']);assert.deepEqual(s.session.solved,['c3']);assert.equal(s.session.feedback,null);assert.equal(s.session.recall,null);
});
