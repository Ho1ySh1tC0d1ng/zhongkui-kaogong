import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lessons,points,recallById} from '../content.js';
import {freshState,addDays,dateKey,duePoints,levelFor,startLesson,startReview,currentQuestion,submitRecall,answer,gradeRecall,continueSession,restore} from '../domain.js';
const day='2026-10-21';
function begin(s,id=1,today=day){s=startLesson(s,id,today);return {...s,session:{...s.session,stage:'battle'}};}
function attempt(s,index,today=day){
  if(!s.session.recall)s=submitRecall(s,recallById(s.session.queue[0]).criteria.join('；'),'medium',today);
  s=answer(s,index,today);
  return gradeRecall(s,s.session.feedback.correct&&!s.session.hinted?2:0,'区分责任性质，不能只看名称或付款形式。',today);
}
function finish(s,today=day){
  let turns=0;
  while(s.session.stage==='battle'&&turns++<30){if(!s.session.feedback)s=attempt(s,currentQuestion(s).answer,today);s=continueSession(s,today);}
  assert.equal(s.session.stage,'result');return s;
}
test('three lessons contain nine sourced concepts, recall criteria and eighteen choices',()=>{
  assert.equal(lessons.length,3);assert.equal(points.length,9);
  assert.equal(new Set(points.flatMap(p=>p.questions.map(q=>q.id))).size,18);
  for(const p of points){assert.ok(p.source.url.startsWith('https://'));assert.equal(recallById(p.id).criteria.length,2);for(const q of p.questions){assert.ok(q.options[q.answer]);assert.ok(q.explanation);}}
});
test('calendar arithmetic handles month, year and leap day boundaries',()=>{
  assert.equal(addDays('2026-12-31',1),'2027-01-01');assert.equal(addDays('2028-02-28',1),'2028-02-29');assert.equal(dateKey(1,new Date(2026,9,21,12)),'2026-10-22');
});
test('locked lessons cannot start; first lesson grants 20 XP once',()=>{
  let s=freshState();assert.equal(startLesson(s,2,day),s);s=finish(begin(s));assert.equal(s.xp,20);assert.deepEqual(s.completed,[1]);assert.equal(s.session.reward,20);assert.equal(continueSession(s,day),s);
  s=finish(begin({...s,session:null}));assert.equal(s.xp,20);assert.equal(s.session.reward,0);
});
test('wrong or hinted responses cannot remove a shield',()=>{
  let s=begin(freshState()),q=currentQuestion(s);s=attempt(s,(q.answer+1)%3);
  assert.equal(answer(s,q.answer,day),s);s=continueSession(s,day);assert.equal(s.session.solved.length,0);assert.equal(s.session.queue.length,3);
  s={...s,session:{...s.session,hinted:true}};s=attempt(s,currentQuestion(s).answer);assert.equal(s.session.feedback.qualified,false);
  s=continueSession(s,day);assert.equal(s.session.queue.length,3);s=finish(s);assert.equal(s.xp,20);assert.ok(s.history.some(h=>h.hinted));
});
test('saving retains graded feedback and unfinished queue',()=>{
  let s=begin(freshState());s=attempt(s,currentQuestion(s).answer);const loaded=restore(JSON.stringify(s));assert.deepEqual(loaded,s);assert.equal(finish(loaded).xp,20);
});
test('review intervals, once daily XP, and free practice exposure semantics',()=>{
  let s=finish(begin(freshState()));assert.deepEqual(duePoints(s,day),[]);
  const tomorrow=addDays(day,1);assert.equal(duePoints(s,tomorrow).length,3);s=finish(startReview({...s,session:null},tomorrow),tomorrow);
  assert.equal(s.xp,30);assert.equal(s.progress.c1.due,'2026-10-25');
  const schedule=Object.fromEntries(Object.entries(s.progress).map(([id,p])=>[id,{due:p.due,step:p.step,count:p.reviewCount}]));
  s=finish(startReview({...s,session:null},tomorrow,true),tomorrow);assert.equal(s.xp,30);
  for(const [id,p] of Object.entries(s.progress))assert.deepEqual({due:p.due,step:p.step,count:p.reviewCount},schedule[id]);
  s=finish(begin({...s,session:null},2,day),day);s=finish(startReview({...s,session:null},tomorrow),tomorrow);assert.equal(s.xp,50);assert.equal(s.rewardDays.length,1);
});
test('failed cross-day recall stays due tomorrow after same-session correction',()=>{
  let s=finish(begin(freshState()));const tomorrow=addDays(day,1);s=startReview({...s,session:null},tomorrow);s=attempt(s,(currentQuestion(s).answer+1)%3,tomorrow);s=continueSession(s,tomorrow);s=finish(s,tomorrow);
  assert.equal(s.progress.c1.due,'2026-10-23');assert.equal(s.progress.c1.step,0);assert.equal(s.progress.c1.reviewCount,0);
});
test('three lessons plus four review days reach level 2 without farming',()=>{
  let s=freshState();for(let id=1;id<=3;id++)s=finish(begin({...s,session:null},id));assert.equal(s.xp,60);
  for(const offset of [1,4,11,25]){const d=addDays(day,offset);s=finish(startReview({...s,session:null},d),d);}
  assert.equal(s.xp,100);assert.equal(levelFor(s.xp),2);assert.equal(s.rewardDays.length,4);
});
test('malformed state recovers safely',()=>{
  for(const raw of [null,'invalid','{}',JSON.stringify({...freshState(),xp:-1}),JSON.stringify({...freshState(),session:{kind:'review',stage:'battle',queue:[],solved:[]}})])assert.deepEqual(restore(raw),freshState());
});
