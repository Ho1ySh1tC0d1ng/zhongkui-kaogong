import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../click_domain.js';
import {dateKey,addDays,freshState as oldFresh} from '../domain.js';
import {variants,reasonById} from '../click_content.js';
import {points} from '../content.js';
const day='2026-10-21';
function begin(id=1,state=D.freshClickState(),today=day){return D.beginClick(D.startClickLesson(state,id,today));}
function submit(s,{correct=true,reason=true,today=day}={}){s=D.revealClick(s,today);const q=D.clickQuestion(s),r=D.clickReason(s);s=D.chooseConclusion(s,correct?q.answer:(q.answer+1)%q.options.length,today);return D.chooseReason(s,reason?r.answer:(r.answer+1)%r.options.length,today);}
function finish(s,today=day){for(let i=0;i<30&&s.session.stage!=='result';i++)s=D.continueClick(submit(s,{today}),today);assert.equal(s.session.stage,'result');return s;}
function learned(){let s=D.freshClickState();for(let id=1;id<=3;id++)s=finish(begin(id,s));return s;}
test('27 reserved cases have disjoint routine/holdout pools, valid keys and reasons',()=>{
  assert.equal(variants.length,27);assert.equal(new Set(variants.map(q=>q.id)).size,27);
  for(const p of points){assert.equal(variants.filter(q=>q.pointId===p.id&&q.pool==='routine').length,2);assert.equal(variants.filter(q=>q.pointId===p.id&&q.pool==='holdout').length,1);assert.ok(reasonById(p.id).options[0]);}
  for(const q of variants)assert.ok(q.options[q.answer]);
});
test('no typing or waiting required; conclusion cannot bypass reason, no feedback leakage',()=>{
  let s=begin();assert.equal(D.chooseConclusion(s,0,day),s);s=D.revealClick(s,day);s=D.chooseConclusion(s,D.clickQuestion(s).answer,day);
  assert.equal(s.session.stage,'reason');assert.equal(s.session.feedback,null);assert.equal(s.history.length,0);
  s=D.chooseReason(s,D.clickReason(s).answer,day);assert.equal(s.session.feedback.qualified,true);assert.equal(s.history[0].evidence,'conclusion-and-reason-selection');assert.equal('recall' in s.history[0],false);
});
test('right conclusion/wrong reason is partial; requeues without extending same-day interval',()=>{
  let s=submit(begin(),{reason:false});assert.equal(s.session.feedback.score,1);assert.match(s.session.feedback.label,/依据/);s=D.continueClick(s,day);assert.equal(s.session.queue.at(-1),'c1');s=finish(s);assert.equal(s.xp,20);assert.equal(s.progress.c1.due,addDays(day,1));
});
test('skip records assistance and requeues; cannot farm XP by repeating lesson',()=>{
  let s=D.skipClick(begin(),day);assert.equal(s.session.feedback.assisted,true);assert.equal(s.session.feedback.score,0);s=finish(D.continueClick(s,day));assert.equal(s.xp,20);s=finish(begin(1,s));assert.equal(s.xp,20);
});
test('cross-day first quality answer advances intervals, practice cannot extend; failed review resets',()=>{
  let s=finish(begin());const tomorrow=addDays(day,1);s=finish(D.startClickReview(s,tomorrow),tomorrow);assert.equal(s.xp,30);assert.equal(s.progress.c1.due,addDays(tomorrow,3));assert.equal(D.clickMetrics(s,tomorrow).reviewCorrect,3);
  s=finish(D.startClickReview(s,tomorrow,true),tomorrow);assert.equal(s.xp,30);assert.equal(s.progress.c1.due,addDays(tomorrow,3));
  const due=addDays(tomorrow,3);s=D.startClickReview(s,due);s=submit(s,{reason:false,today:due});s=finish(D.continueClick(s,due),due);assert.equal(s.progress.c1.due,addDays(due,1));assert.equal(s.progress.c1.step,0);
});
test('leaving a conclusion or reason open overnight cannot advance a stale answer',()=>{
  let s=D.startClickReview(finish(begin()),addDays(day,1));s=D.revealClick(s,addDays(day,1));s=D.chooseConclusion(s,D.clickQuestion(s).answer,addDays(day,1));s=D.chooseReason(s,D.clickReason(s).answer,addDays(day,2));assert.equal(s.session.feedback.scheduleAdvanced,false);assert.equal(s.progress.c1.due,addDays(day,3));
});
test('default routine checks do not freeze learning; limited to 3; checkpoints remain unseen',()=>{
  let s=learned();assert.equal(s.holdouts.length,0);assert.equal(D.routineDue(s,day).length,0);const d7=addDays(day,7);assert.equal(D.routineDue(s,d7).length,9);assert.equal(D.clickDue(s,d7).length,9);
  s=D.startRoutineCheck(s,d7);assert.equal(s.session.queue.length,3);s=finish(s,d7);assert.equal(s.checks.length,3);assert.equal(s.xp,60);assert.equal(D.routineDue(s,d7).length,6);
  assert.equal(new Set(s.checks.map(t=>t.questionId)).size,3);assert.ok(s.checks.every(t=>t.daysSinceFirst===7&&t.measure==='performance-with-ongoing-review'));
});
test('28-day checkpoint is distinct, keeps actual practice exposure and errors do not repeat to improve score',()=>{
  let s=finish(begin()),d7=addDays(day,7);s=finish(D.startRoutineCheck(s,d7),d7);
  const d28=addDays(day,28);s=D.startRoutineCheck(s,d28);const id=s.session.queue[0];s=submit(s,{correct:false,today:d28});s=D.continueClick(s,d28);assert.equal(s.checks.length,4);assert.equal(s.checks[3].milestone,28);assert.equal(s.checks[3].daysSinceExposure,21);assert.equal(s.progress[id].due,addDays(d28,1));assert.equal(s.checks[3].qualified,false);
});
test('voluntary holdout freezes only selected concept; cancel restores and cannot reuse exposed reserve',()=>{
  let s=finish(begin());s=D.enrollClickHoldout(s,'c1',7,day);assert.equal(D.heldClickPoints(s).has('c1'),true);assert.equal(D.clickDue(s,addDays(day,1)).includes('c1'),false);assert.equal(D.routineDue(s,addDays(day,7)).some(t=>t.pointId==='c1'),false);
  assert.equal(D.startClickHoldout(s,'holdout-1',addDays(day,6)),s);s=D.cancelClickHoldout(s,'holdout-1',day);assert.equal(D.clickDue(s,addDays(day,1)).includes('c1'),true);assert.equal(D.holdoutCandidates(s).includes('c1'),false);
});
test('7/28 holdouts record correct delay, exclude contamination, preserve separate denominator',()=>{
  let s=learned();s=D.enrollClickHoldout(s,'c1',7,day);s=D.enrollClickHoldout(s,'c2',28,day);s=D.enrollClickHoldout(s,'c3',7,day);s=D.markClickExposure(s,'c3',addDays(day,2));
  s=finish(D.startClickHoldout(s,'holdout-1',addDays(day,7)),addDays(day,7));s=finish(D.startClickHoldout(s,'holdout-2',addDays(day,28)),addDays(day,28));s=finish(D.startClickHoldout(s,'holdout-3',addDays(day,7)),addDays(day,7));
  assert.equal(s.holdouts[0].clean,true);assert.equal(s.holdouts[1].actualDelay,28);assert.equal(s.holdouts[2].clean,false);assert.equal(D.clickMetrics(s,addDays(day,28)).holdoutClean,2);assert.equal(s.xp,60);
});
test('late or changed-version holdouts never count as clean',()=>{
  let s=D.enrollClickHoldout(finish(begin()),'c1',7,day);s=finish(D.startClickHoldout(s,'holdout-1',addDays(day,8)),addDays(day,8));assert.equal(s.holdouts[0].clean,false);
  s=D.enrollClickHoldout(finish(begin()),'c1',7,day);s={...s,holdouts:s.holdouts.map(h=>({...h,version:'old'}))};s=finish(D.startClickHoldout(s,'holdout-1',addDays(day,7)),addDays(day,7));assert.equal(s.holdouts[0].clean,false);
});
test('migration preserves legacy progress/records, archives old self-assessments, never fabricates new scores',()=>{
  const old=oldFresh();old.xp=20;old.completed=[1];const s=D.restoreClick(null,JSON.stringify(old));assert.equal(s.xp,20);assert.equal(s.checks.length,0);assert.equal(s.history.length,0);assert.ok(s.migrationNotice);assert.equal(D.restoreClick(JSON.stringify(s)).xp,20);
});
test('resume restores every click stage and exports evidence limitations; malformed data recovers',()=>{
  let s=D.revealClick(begin(),day);s=D.chooseConclusion(s,D.clickQuestion(s).answer,day);assert.equal(D.restoreClick(JSON.stringify(s)).session.stage,'reason');s=D.chooseReason(s,D.clickReason(s).answer,day);assert.equal(D.restoreClick(JSON.stringify(s)).session.stage,'feedback');assert.match(D.exportClick(s,day).grading,/not proof/);
  assert.equal(D.restoreClick('{').xp,0);assert.equal(D.restoreClick(JSON.stringify({...s,progress:{c1:{}}})).xp,0);assert.equal(dateKey().length,10);
});
test('a cross-day skipped first answer stays in the denominator after successful same-day repair',()=>{
  const tomorrow=addDays(day,1);let s=D.startClickReview(finish(begin()),tomorrow);s=D.skipClick(s,tomorrow);
  assert.equal(D.clickMetrics(s,tomorrow).reviewTotal,1);assert.equal(D.clickMetrics(s,tomorrow).reviewCorrect,0);
  s=finish(D.continueClick(s,tomorrow),tomorrow);assert.equal(D.clickMetrics(s,tomorrow).reviewTotal,3);assert.equal(D.clickMetrics(s,tomorrow).reviewCorrect,2);
});
