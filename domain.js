import {lessons,pointById,questionById,recallById,contentVersion} from './content.js';
export const intervals=[1,3,7,14];
export const scheduleVersion='recall-v2';
export function dateKey(offset=0,base=new Date()) {
  const d=new Date(base);d.setDate(d.getDate()+offset);
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
export function addDays(day,count) {
  const [y,m,d]=day.split('-').map(Number);return dateKey(count,new Date(y,m-1,d,12));
}
export function daysBetween(a,b) {return Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000);}
const validDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T12:00:00Z'))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
const confidenceValues=['low','medium','high'];
const holding=t=>['pending','responded'].includes(t.status);
const clockFor=state=>state.dayOffset?'demo':'real';
const cappedText=s=>typeof s==='string'&&s.trim().length>0&&s.length<=3000;
export function freshState() {return {version:2,xp:0,completed:[],progress:{},session:null,dayOffset:0,rewardDays:[],history:[],assessments:[],studyMs:{real:0,demo:0}};}
export const levelFor=xp=>Math.floor(xp/100)+1;
export function heldPoints(state) {return new Set(state.assessments.flatMap(b=>b.tasks.filter(holding).map(t=>t.pointId)));}
export function duePoints(state,today) {
  const held=heldPoints(state);
  return Object.entries(state.progress).filter(([id,p])=>p.due<=today&&!held.has(id))
    .sort((a,b)=>((b[1].highConfidenceMistakes||0)-(a[1].highConfidenceMistakes||0))||(b[1].mistakes-a[1].mistakes)||a[1].due.localeCompare(b[1].due)).map(([id])=>id);
}
function touch(state,ids,today,reason) {
  const progress={...state.progress};
  for(const id of ids)if(progress[id])progress[id]={...progress[id],lastExposureDay:today};
  const assessments=state.assessments.map(b=>({...b,tasks:b.tasks.map(t=>holding(t)&&ids.includes(t.pointId)?{...t,contaminated:true,contaminationReason:reason,extraExposureDay:today}:t)}));
  return {...state,progress,assessments};
}
function session(kind,ids,extra={}) {return {kind,stage:'battle',queue:ids,solved:[],turn:0,hinted:false,feedback:null,attempts:0,draft:'',confidence:null,recall:null,correctionDraft:'',...extra};}
export function startLesson(state,id,today=dateKey()) {
  if(state.session&&state.session.stage!=='result')return state;
  const lesson=lessons.find(l=>l.id===id);
  if(!lesson||(id>1&&!state.completed.includes(id-1)))return state;
  const ids=lesson.points.map(p=>p.id);
  return {...touch(state,ids,today,'重新阅读知识卡'),session:session('lesson',ids,{lessonId:id,stage:'learn'})};
}
export function startReview(state,today,practice=false) {
  if(state.session&&state.session.stage!=='result')return state;
  const ids=practice?Object.keys(state.progress):duePoints(state,today);
  return ids.length?{...state,session:session(practice?'practice':'review',ids)}:state;
}
export function currentQuestion(state) {
  const s=state.session,p=s&&pointById(s.queue[0]);
  if(!p||s.kind==='assessment')return null;
  const views=state.progress[p.id]?.views||0;
  return p.questions[(views+(s.kind==='lesson'?0:1))%p.questions.length];
}
export function submitRecall(state,text,confidence,today) {
  const s=state.session;
  if(!s||s.kind==='assessment'||s.stage!=='battle'||s.feedback||s.recall||!cappedText(text)||!confidenceValues.includes(confidence))return state;
  const old=state.progress[s.queue[0]],eligible=Boolean(old?.lastExposureDay&&old.lastExposureDay<today);
  return {...touch(state,[s.queue[0]],today,'日常练习或回忆'),session:{...s,draft:text.trim(),confidence,recall:{text:text.trim(),confidence,day:today},crossDayEligible:eligible,questionId:currentQuestion(state).id}};
}
export function answer(state,index,today) {
  const s=state.session,q=s?.questionId?questionById(s.questionId):currentQuestion(state);
  if(!s||s.stage!=='battle'||s.feedback||!s.recall||!q||!Number.isInteger(index)||index<0||index>=q.options.length)return state;
  const id=s.queue[0],correct=index===q.answer;
  const old=state.progress[id]||{step:0,due:addDays(today,1),mistakes:0,views:0,lastReview:null,reviewCount:0,firstLearnedDay:today};
  const p={...old,views:old.views+1,mistakes:old.mistakes+(correct?0:1),lastExposureDay:today};
  const crossDayEligible=s.crossDayEligible&&s.recall.day===today;
  const event={day:s.recall.day,choiceDay:today,pointId:id,questionId:q.id,kind:s.kind,correct,hinted:s.hinted,repeat:old.views>0,recall:s.recall.text,confidence:s.recall.confidence,score:null,correction:'',crossDayEligible,clock:clockFor(state),contentVersion,scheduleVersion};
  return {...state,progress:{...state.progress,[id]:p},session:{...s,crossDayEligible,attempts:s.attempts+1,feedback:{index,correct,qualified:false,questionId:q.id,graded:false,day:today,clock:clockFor(state)}},history:[...state.history,event].slice(-1000)};
}
export function gradeRecall(state,score,correction,today) {
  const s=state.session,f=s?.feedback;
  if(!f||f.graded||!Number.isInteger(score)||score<0||score>2||today<f.day||clockFor(state)!==f.clock)return state;
  if((!f.correct||s.hinted)&&score===2)return state;
  if(score<2&&!cappedText(correction))return state;
  const id=s.queue[0],old=state.progress[id],p={...old,lastExposureDay:today};
  if(score<2&&f.correct)p.mistakes++;
  if(score<2&&s.recall.confidence==='high')p.highConfidenceMistakes=(p.highConfidenceMistakes||0)+1;
  if(s.kind==='review') {
    if(score<2||today!==f.day||s.recall.day!==today){p.step=0;p.due=addDays(today,1);p.lastReview=today;}
    else if(s.crossDayEligible&&p.lastReview!==today){p.step=Math.min(3,p.step+1);p.due=addDays(today,intervals[p.step]);p.lastReview=today;p.reviewCount++;}
  }
  const history=[...state.history],i=history.length-1;
  history[i]={...history[i],score,gradeDay:today,correction:score<2?correction.trim():'',qualified:score===2};
  return {...state,progress:{...state.progress,[id]:p},history,session:{...s,feedback:{...f,qualified:score===2,score,graded:true,scheduleAdvanced:p.reviewCount>old.reviewCount},correctionDraft:correction}};
}
export function continueSession(state,today) {
  const s=state.session;
  if(!s?.feedback?.graded)return state;
  const [id,...rest]=s.queue,pass=s.feedback.qualified;
  const queue=pass?rest:[...rest,id],solved=pass?[...s.solved,id]:s.solved;
  if(queue.length)return {...state,session:{...s,queue,solved,turn:s.turn+1,hinted:false,feedback:null,draft:'',confidence:null,recall:null,correctionDraft:'',questionId:null,crossDayEligible:false}};
  let xp=state.xp,completed=state.completed,rewardDays=state.rewardDays;
  if(s.kind==='lesson'&&!completed.includes(s.lessonId)){xp+=20;completed=[...completed,s.lessonId];}
  if(s.kind==='review'&&!rewardDays.includes(today)){xp+=10;rewardDays=[...rewardDays,today];}
  return {...state,xp,completed,rewardDays,session:{...s,queue:[],solved,stage:'result',feedback:null,reward:xp-state.xp}};
}
export function assessmentCandidates(state) {
  const used=new Set(state.assessments.flatMap(b=>b.tasks.map(t=>t.pointId)));
  return Object.keys(state.progress).filter(id=>state.progress[id].views>0&&!used.has(id));
}
export function recordExposure(state,id,today) {
  return pointById(id)?touch(state,[id],today,'用户标记在其他地方接触'):state;
}
export function enrollAssessment(state,ids,delay,today) {
  if(![7,28].includes(delay)||!Array.isArray(ids)||!ids.length||state.session&&state.session.stage!=='result')return state;
  const available=assessmentCandidates(state),unique=[...new Set(ids)];
  if(unique.some(id=>!available.includes(id)))return state;
  const id='retention-'+(state.assessments.length+1);
  const tasks=unique.map(pointId=>{const lastExposureDay=state.progress[pointId].lastExposureDay;return {pointId,promptId:recallById(pointId).assessment.id,status:'pending',lastExposureDay,due:addDays(lastExposureDay,delay),contentVersion,contaminated:false};});
  return {...state,assessments:[...state.assessments,{id,delay,createdDay:today,clock:clockFor(state),tasks}]};
}
export function startAssessment(state,id,today) {
  if(state.session&&state.session.stage!=='result')return state;
  const b=state.assessments.find(b=>b.id===id);
  if(!b||b.clock!==clockFor(state))return state;
  const ids=b.tasks.filter(t=>t.status==='pending'&&t.due<=today).map(t=>t.pointId);
  return ids.length?{...state,session:session('assessment',ids,{batchId:id,assessmentIds:ids,drafts:[],gradeIndex:0})}:state;
}
export function submitAssessment(state,text,confidence,today) {
  const s=state.session,b=state.assessments.find(b=>b.id===s?.batchId);
  if(s?.kind!=='assessment'||s.stage!=='battle'||!b||b.clock!==clockFor(state)||!cappedText(text)||!confidenceValues.includes(confidence))return state;
  const pointId=s.queue[0],task=b.tasks.find(t=>t.pointId===pointId);
  if(!task||task.status!=='pending'||task.due>today)return state;
  const draft={pointId,text:text.trim(),confidence,day:today,delay:daysBetween(task.lastExposureDay,today),contaminated:task.contaminated,versionMatches:task.contentVersion===contentVersion};
  const queue=s.queue.slice(1),drafts=[...s.drafts,draft];
  return {...state,assessments:state.assessments.map(x=>x.id!==b.id?x:{...x,tasks:x.tasks.map(t=>t.pointId!==pointId?t:{...t,status:'responded'})}),session:{...s,queue,drafts,draft:'',confidence:null,stage:queue.length?'battle':'assess-grade'}};
}
export function gradeAssessment(state,score,today) {
  const s=state.session,b=state.assessments.find(b=>b.id===s?.batchId);
  if(s?.kind!=='assessment'||s.stage!=='assess-grade'||!b||!Number.isInteger(score)||score<0||score>2)return state;
  const response=s.drafts[s.gradeIndex],task=b.tasks.find(t=>t.pointId===response?.pointId);
  if(!task||task.status!=='responded')return state;
  const clean=!response.contaminated&&!task.contaminated&&response.versionMatches&&response.delay===b.delay;
  let next={...state,assessments:state.assessments.map(x=>x.id!==b.id?x:{...x,tasks:x.tasks.map(t=>t.pointId!==response.pointId?t:{...t,status:'complete',response:response.text,confidence:response.confidence,testedDay:response.day,actualDelay:response.delay,score,clean,grading:'self',gradedDay:today})})};
  const p=next.progress[response.pointId];
  next={...next,progress:{...next.progress,[response.pointId]:{...p,lastExposureDay:today,step:0,due:addDays(today,1),lastReview:today}}};
  const gradeIndex=s.gradeIndex+1,done=gradeIndex===s.drafts.length;
  return {...next,session:{...s,gradeIndex,stage:done?'result':'assess-grade',solved:done?s.assessmentIds:s.solved,reward:0}};
}
export function cancelAssessment(state,id,today) {
  if(state.session?.kind==='assessment'&&state.session.batchId===id&&state.session.stage!=='result')return state;
  return {...state,assessments:state.assessments.map(b=>b.id!==id?b:{...b,tasks:b.tasks.map(t=>holding(t)?{...t,status:'cancelled',cancelledDay:today}:t)})};
}
export function assessmentSummary(state) {
  const tasks=state.assessments.filter(b=>b.clock==='real').flatMap(b=>b.tasks);
  const tested=tasks.filter(t=>t.status==='complete'),clean=tested.filter(t=>t.clean);
  return {planned:tasks.length,tested:tested.length,clean:clean.length,correct:clean.filter(t=>t.score===2).length,pending:tasks.filter(holding).length,contaminated:tasks.filter(t=>t.contaminated).length,cancelled:tasks.filter(t=>t.status==='cancelled').length};
}
export function exportLearning(state,today) {return {format:'zhongkui-memory-v2',exportDay:today,grading:'learner self-assessment; not an objective effectiveness trial',scheduleVersion,contentVersion,state};}
export function restore(raw) {
  try {
    let s=JSON.parse(raw);
    if(!s||![1,2].includes(s.version)||!Number.isInteger(s.xp)||s.xp<0||!Array.isArray(s.completed)||!Array.isArray(s.history)||!Array.isArray(s.rewardDays)||!s.progress||Array.isArray(s.progress)||!Number.isInteger(s.dayOffset)||s.dayOffset<0||s.dayOffset>3650)return freshState();
    if(s.completed.some(id=>![1,2,3].includes(id))||s.rewardDays.some(d=>!validDay(d)))return freshState();
    if(s.history.some(h=>!h||!pointById(h.pointId)||!questionById(h.questionId)||!validDay(h.day)||!['lesson','review','practice'].includes(h.kind)||typeof h.correct!=='boolean'||typeof h.hinted!=='boolean'))return freshState();
    for(const [id,p] of Object.entries(s.progress))if(!pointById(id)||!p||!Number.isInteger(p.views)||p.views<0||!Number.isInteger(p.mistakes)||p.mistakes<0||!Number.isInteger(p.step)||p.step<0||p.step>3||!validDay(p.due)||!Number.isInteger(p.reviewCount)||p.reviewCount<0)return freshState();
    if(s.version===1) {
      const progress=Object.fromEntries(Object.entries(s.progress).map(([id,p])=>[id,{...p,lastExposureDay:[...s.history].reverse().find(h=>h.pointId===id)?.day||p.lastReview||addDays(p.due,-1)}]));
      // Preserve earned progress; legacy in-flight choice answers are not new recall evidence.
      const old=s.session;
      const migrated=old&&old.stage!=='result'?session(old.kind,old.queue,{lessonId:old.lessonId,stage:old.stage,solved:old.solved,turn:old.turn,attempts:old.attempts}):old;
      s={...s,version:2,progress,session:migrated,assessments:[],history:s.history.map(h=>({...h,legacy:true,clock:s.dayOffset?'unknown':'real'}))};
    }
    if(!Array.isArray(s.assessments))return freshState();
    s={...s,studyMs:s.studyMs||{real:0,demo:0}};
    if(!['real','demo'].every(k=>Number.isFinite(s.studyMs[k])&&s.studyMs[k]>=0))return freshState();
    for(const p of Object.values(s.progress))if(!validDay(p.lastExposureDay))return freshState();
    if(s.assessments.some(b=>!b||typeof b.id!=='string'||![7,28].includes(b.delay)||!['real','demo'].includes(b.clock)||!validDay(b.createdDay)||!Array.isArray(b.tasks)||!b.tasks.length||b.tasks.some(t=>!pointById(t.pointId)||t.promptId!==recallById(t.pointId).assessment.id||!['pending','responded','complete','cancelled'].includes(t.status)||!validDay(t.lastExposureDay)||!validDay(t.due)||typeof t.contaminated!=='boolean'||t.status==='complete'&&(!Number.isInteger(t.score)||t.score<0||t.score>2||!validDay(t.testedDay)||typeof t.clean!=='boolean'))))return freshState();
    if(s.session) {
      const t=s.session;
      if(!['lesson','review','practice','assessment'].includes(t.kind)||!['learn','battle','assess-grade','result'].includes(t.stage)||!Array.isArray(t.queue)||!Array.isArray(t.solved)||[...t.queue,...t.solved].some(id=>!pointById(id))||(t.kind==='lesson'&&![1,2,3].includes(t.lessonId))||(t.stage==='battle'&&!t.queue.length)||(t.feedback&&!questionById(t.feedback.questionId)))return freshState();
      if(!Number.isInteger(t.attempts)||t.attempts<0||!Number.isInteger(t.turn)||t.turn<0||typeof t.hinted!=='boolean'||(t.stage==='result'&&(!Number.isInteger(t.reward)||t.reward<0)))return freshState();
      if(t.recall&&(!cappedText(t.recall.text)||!confidenceValues.includes(t.recall.confidence)||!validDay(t.recall.day)))return freshState();
      if(t.feedback&&(!t.recall||typeof t.feedback.correct!=='boolean'||typeof t.feedback.graded!=='boolean'||!validDay(t.feedback.day)))return freshState();
      if(t.kind==='assessment'&&(!s.assessments.some(b=>b.id===t.batchId)||!Array.isArray(t.drafts)||!Array.isArray(t.assessmentIds)||!Number.isInteger(t.gradeIndex)||t.gradeIndex<0||t.gradeIndex>t.drafts.length||t.drafts.some(d=>!pointById(d.pointId)||!cappedText(d.text)||!validDay(d.day))))return freshState();
      if(t.stage==='assess-grade'&&(t.kind!=='assessment'||t.gradeIndex>=t.drafts.length||t.queue.length))return freshState();
    }
    return s;
  }catch{return freshState();}
}
