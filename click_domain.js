import {lessons,pointById,questionById} from './content.js';
import {dateKey,addDays,daysBetween,restore} from './domain.js';
import {reasonById,variants,variantById,clickContentVersion} from './click_content.js';
export const clickScheduleVersion='click-quality-v1';
const validDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T12:00:00Z'))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
const active=s=>s.session&&s.session.stage!=='result';
const pending=h=>h.status==='pending';
export function freshClickState(){return {version:3,xp:0,completed:[],progress:{},history:[],checks:[],holdouts:[],session:null,rewardDays:[],studyMs:{real:0,demo:0},legacyHistory:[],legacyAssessments:[],migrationNotice:''};}
export function heldClickPoints(state){return new Set(state.holdouts.filter(pending).map(h=>h.pointId));}
export function clickDue(state,today){const held=heldClickPoints(state);return Object.keys(state.progress).filter(id=>state.progress[id].due<=today&&!held.has(id)).sort((a,b)=>state.progress[b].mistakes-state.progress[a].mistakes||state.progress[a].due.localeCompare(state.progress[b].due));}
function touch(state,ids,today,except=null){return {...state,progress:Object.fromEntries(Object.entries(state.progress).map(([id,p])=>[id,ids.includes(id)?{...p,lastExposureDay:today}:p])),holdouts:state.holdouts.map(h=>pending(h)&&h.id!==except&&ids.includes(h.pointId)?{...h,contaminated:true,extraExposureDay:today}:h)};}
function makeSession(kind,ids,extra={}){return {kind,stage:'think',queue:ids,solved:[],turn:0,attempts:{},conclusion:null,feedback:null,questionId:null,revealedDay:null,crossDayEligible:false,...extra};}
export function startClickLesson(state,id,today){
  if(active(state))return state;const l=lessons.find(l=>l.id===id);
  if(!l||(id>1&&!state.completed.includes(id-1)))return state;
  return {...touch(state,l.points.map(p=>p.id),today),session:makeSession('lesson',l.points.map(p=>p.id),{lessonId:id,stage:'learn'})};
}
export function beginClick(state){return state.session?.stage==='learn'?{...state,session:{...state.session,stage:'think'}}:state;}
export function startClickReview(state,today,practice=false){
  if(active(state))return state;const held=heldClickPoints(state),ids=practice?Object.keys(state.progress).filter(id=>!held.has(id)):clickDue(state,today);
  return ids.length?{...state,session:makeSession(practice?'practice':'review',ids)}:state;
}
export function routineDue(state,today){
  const held=heldClickPoints(state),used=new Set(state.checks.map(t=>t.questionId));
  return Object.keys(state.progress).filter(id=>!held.has(id)&&!state.checks.some(t=>t.pointId===id&&t.day===today)).map(id=>{
    const p=state.progress[id];return variants.find(q=>q.pointId===id&&q.pool==='routine'&&!used.has(q.id)&&addDays(p.firstLearnedDay,q.milestone)<=today);
  }).filter(Boolean).map(q=>({pointId:q.pointId,questionId:q.id,targetDay:addDays(state.progress[q.pointId].firstLearnedDay,q.milestone),milestone:q.milestone})).sort((a,b)=>a.targetDay.localeCompare(b.targetDay));
}
export function startRoutineCheck(state,today){
  if(active(state))return state;const tasks=routineDue(state,today).slice(0,3);
  return tasks.length?{...state,session:makeSession('routine',tasks.map(t=>t.pointId),{tasks})}:state;
}
export function holdoutCandidates(state){return Object.keys(state.progress).filter(id=>!state.holdouts.some(h=>h.pointId===id));}
export function enrollClickHoldout(state,id,delay,today){
  if(active(state)||![7,28].includes(delay)||!holdoutCandidates(state).includes(id))return state;
  const p=state.progress[id],q=variants.find(q=>q.pointId===id&&q.pool==='holdout');
  return {...state,holdouts:[...state.holdouts,{id:'holdout-'+(state.holdouts.length+1),pointId:id,questionId:q.id,delay,lastExposureDay:p.lastExposureDay,due:addDays(p.lastExposureDay,delay),createdDay:today,version:clickContentVersion,status:'pending',contaminated:false}]};
}
export function startClickHoldout(state,id,today){
  if(active(state))return state;const h=state.holdouts.find(h=>h.id===id);
  return h&&pending(h)&&h.due<=today?{...state,session:makeSession('holdout',[h.pointId],{holdoutId:id})}:state;
}
export function cancelClickHoldout(state,id,today){
  if(active(state)&&state.session.holdoutId===id)return state;
  return {...state,holdouts:state.holdouts.map(h=>h.id===id&&pending(h)?{...h,status:'cancelled',cancelledDay:today}:h)};
}
export function markClickExposure(state,id,today){return pointById(id)?touch(state,[id],today):state;}
export function clickQuestion(state){
  const s=state.session,id=s?.queue[0];if(!id)return null;
  if(s.kind==='routine')return variantById(s.tasks.find(t=>t.pointId===id).questionId);
  if(s.kind==='holdout')return variantById(state.holdouts.find(h=>h.id===s.holdoutId).questionId);
  if(s.questionId)return questionById(s.questionId);
  const p=pointById(id),views=state.progress[id]?.views||0;return p.questions[(views+(s.kind==='lesson'?0:1))%p.questions.length];
}
export function clickReason(state){const s=state.session,q=clickQuestion(state);if(!q)return null;const r=q.reason||reasonById(s.queue[0]),rotation=s.turn%r.options.length;return {...r,options:r.options.map((_,i)=>r.options[(i+rotation)%r.options.length]),answer:(r.answer-rotation+r.options.length)%r.options.length};}
export function revealClick(state,today){
  const s=state.session;if(s?.stage!=='think')return state;const p=state.progress[s.queue[0]],q=clickQuestion(state);
  const next=touch(state,[s.queue[0]],today,s.holdoutId);
  return {...next,session:{...s,stage:'conclusion',questionId:q.id,revealedDay:today,exposureBefore:p?.lastExposureDay||null,crossDayEligible:Boolean(p&&p.lastExposureDay<today)}};
}
export function chooseConclusion(state,index,today){
  const s=state.session,q=clickQuestion(state);
  if(s?.stage!=='conclusion'||!Number.isInteger(index)||index<0||index>=q.options.length)return state;
  // Do not reveal correctness until both decisions are submitted.
  return {...state,session:{...s,stage:'reason',conclusion:index,choiceDay:today}};
}
function finishAnswer(state,reasonIndex,today,assisted=false){
  const s=state.session,id=s.queue[0],q=clickQuestion(state),r=clickReason(state),before=state.progress[id];
  const conclusionCorrect=!assisted&&s.conclusion===q.answer,reasonCorrect=!assisted&&reasonIndex===r.answer;
  const qualified=conclusionCorrect&&reasonCorrect&&!assisted,score=qualified?2:conclusionCorrect?1:0;
  const old=before||{step:0,due:addDays(today,1),mistakes:0,views:0,reviewCount:0,firstLearnedDay:today,lastExposureDay:today};
  const p={...old,views:old.views+1,lastExposureDay:today,mistakes:old.mistakes+(qualified?0:1)},firstAttempt=!(s.attempts[id]>0);
  let scheduleAdvanced=false;
  if(!qualified){p.step=0;p.due=addDays(today,1);}
  if(s.kind==='review'){
    if(!qualified||today!==s.revealedDay||s.choiceDay!==today){p.step=0;p.due=addDays(today,1);p.lastReview=today;}
    else if(s.crossDayEligible&&p.lastReview!==today){p.step=Math.min(3,p.step+1);p.due=addDays(today,[1,3,7,14][p.step]);p.lastReview=today;p.reviewCount++;scheduleAdvanced=true;}
  }
  if(s.kind==='routine'||s.kind==='holdout'){if(!qualified){p.step=0;p.due=addDays(today,1);}else if(p.due<=today)p.due=addDays(today,1);}
  const event={id:'click-'+(state.history.length+1),pointId:id,questionId:q.id,reasonId:r.id,kind:s.kind,day:today,revealedDay:s.revealedDay||today,choiceDay:s.choiceDay||today,conclusionIndex:s.conclusion,reasonIndex,reasonOptions:r.options,conclusionCorrect,reasonCorrect,assisted,qualified,score,firstAttempt,crossDayEligible:Boolean(s.crossDayEligible&&s.revealedDay===today&&(assisted||s.choiceDay===today)),scheduleAdvanced,evidence:'conclusion-and-reason-selection',contentVersion:clickContentVersion,scheduleVersion:clickScheduleVersion};
  let next=touch({...state,progress:{...state.progress,[id]:p}},[id],today,s.holdoutId);
  if(s.kind==='routine'){
    const task=s.tasks.find(t=>t.pointId===id);
    next={...next,checks:[...state.checks,{...event,milestone:task.milestone,targetDay:task.targetDay,daysSinceFirst:daysBetween(old.firstLearnedDay,today),daysSinceExposure:s.exposureBefore?daysBetween(s.exposureBefore,today):null,practiceCount:old.views,measure:'performance-with-ongoing-review'}]};
  }
  if(s.kind==='holdout'){
    next={...next,holdouts:next.holdouts.map(h=>h.id!==s.holdoutId?h:{...h,status:'complete',testedDay:today,actualDelay:daysBetween(h.lastExposureDay,today),qualified,score,conclusionCorrect,reasonCorrect,assisted,clean:!h.contaminated&&h.version===clickContentVersion&&daysBetween(h.lastExposureDay,today)===h.delay,grading:'answer-key-selection'})};
  }
  return {...next,history:[...state.history,event],session:{...s,stage:'feedback',attempts:{...s.attempts,[id]:(s.attempts[id]||0)+1},feedback:{...event,correctConclusion:q.answer,correctReason:r.answer,explanation:q.explanation,reasonExplanation:r.explanation,label:assisted?'本次先学习，不计独立正确':qualified?'结论与依据均正确':conclusionCorrect?'结论选对了，依据还需纠正':'结论需要纠正，请对照依据'}}};
}
export function chooseReason(state,index,today){const s=state.session,r=clickReason(state);return s?.stage==='reason'&&Number.isInteger(index)&&index>=0&&index<r.options.length?finishAnswer(state,index,today):state;}
export function skipClick(state,today){
  if(state.session?.stage!=='think')return state;return finishAnswer(revealClick(state,today),null,today,true);
}
export function continueClick(state,today){
  const s=state.session;if(s?.stage!=='feedback')return state;
  const [id,...rest]=s.queue,measurement=['routine','holdout'].includes(s.kind),pass=s.feedback.qualified||measurement;
  const queue=pass?rest:[...rest,id],solved=pass?[...s.solved,id]:s.solved;
  if(queue.length)return {...state,session:{...s,queue,solved,stage:'think',turn:s.turn+1,conclusion:null,feedback:null,questionId:null,revealedDay:null,choiceDay:null,crossDayEligible:false}};
  let xp=state.xp,completed=state.completed,rewardDays=state.rewardDays;
  if(s.kind==='lesson'&&!completed.includes(s.lessonId)){xp+=20;completed=[...completed,s.lessonId];}
  if(s.kind==='review'&&!rewardDays.includes(today)){xp+=10;rewardDays=[...rewardDays,today];}
  return {...state,xp,completed,rewardDays,session:{...s,stage:'result',queue:[],solved,feedback:null,reward:xp-state.xp}};
}
export function clickMetrics(state,today){
  const first=state.history.filter(h=>h.firstAttempt&&h.kind==='review'&&h.crossDayEligible),probe=state.checks,clean=state.holdouts.filter(h=>h.status==='complete'&&h.clean);
  const corrected=new Set(state.history.filter(h=>!h.qualified).map(h=>h.pointId));
  return {reviewTotal:first.length,reviewCorrect:first.filter(h=>h.qualified).length,probeTotal:probe.length,probeCorrect:probe.filter(h=>h.qualified).length,probeConclusion:probe.filter(h=>h.conclusionCorrect).length,probeReason:probe.filter(h=>h.reasonCorrect).length,probeDue:routineDue(state,today).length,holdoutPending:state.holdouts.filter(pending).length,holdoutClean:clean.length,holdoutCorrect:clean.filter(h=>h.qualified).length,holdoutCancelled:state.holdouts.filter(h=>h.status==='cancelled').length,recurrence:state.history.filter(h=>h.firstAttempt&&h.kind==='review'&&!h.qualified&&corrected.has(h.pointId)&&state.history.some(prev=>prev.pointId===h.pointId&&prev.day<h.day&&!prev.qualified)).length};
}
export function exportClick(state,today){return {format:'zhongkui-click-v3',exportDay:today,contentVersion:clickContentVersion,scheduleVersion:clickScheduleVersion,grading:'answer-key selection; not proof of covert or free recall; no causal effectiveness claim',state};}
export function restoreClick(raw,legacyRaw=null){
  try{
    const x=JSON.parse(raw||'null');
    if(!x){if(!legacyRaw)return freshClickState();const old=restore(legacyRaw),p=Object.fromEntries(Object.entries(old.progress).map(([id,p])=>[id,{...p,firstLearnedDay:p.firstLearnedDay||p.lastExposureDay}]));return {...freshClickState(),xp:old.xp,completed:old.completed,progress:p,rewardDays:old.rewardDays,studyMs:old.studyMs,legacyHistory:old.history,legacyAssessments:old.assessments,migrationNotice:'已保留旧版进度与原始记录；旧会话需重新作答，旧留出批次归档，不混入新版判分。'};}
    if(x.version!==3||!Number.isInteger(x.xp)||x.xp<0||!Array.isArray(x.completed)||x.completed.some(id=>![1,2,3].includes(id))||!x.progress||Array.isArray(x.progress)||!Array.isArray(x.history)||!Array.isArray(x.checks)||!Array.isArray(x.holdouts)||!Array.isArray(x.rewardDays)||x.rewardDays.some(d=>!validDay(d)))throw Error();
    for(const [id,p] of Object.entries(x.progress))if(!pointById(id)||![p.views,p.mistakes,p.step,p.reviewCount].every(Number.isInteger)||p.views<0||p.mistakes<0||p.step<0||p.step>3||p.reviewCount<0||![p.due,p.lastExposureDay,p.firstLearnedDay].every(validDay))throw Error();
    const goodEvent=e=>e&&pointById(e.pointId)&&(questionById(e.questionId)||variantById(e.questionId))&&validDay(e.day)&&typeof e.qualified==='boolean'&&[0,1,2].includes(e.score);
    if(x.history.some(e=>!goodEvent(e))||x.checks.some(e=>!goodEvent(e)||variantById(e.questionId)?.pool!=='routine'))throw Error();
    if(x.holdouts.some(h=>!h||variantById(h.questionId)?.pointId!==h.pointId||variantById(h.questionId)?.pool!=='holdout'||![7,28].includes(h.delay)||!['pending','complete','cancelled'].includes(h.status)||![h.lastExposureDay,h.due,h.createdDay].every(validDay)||typeof h.contaminated!=='boolean'||h.status==='complete'&&(!validDay(h.testedDay)||typeof h.clean!=='boolean')))throw Error();
    if(x.session){const s=x.session;if(!['lesson','review','practice','routine','holdout'].includes(s.kind)||!['learn','think','conclusion','reason','feedback','result'].includes(s.stage)||!Array.isArray(s.queue)||!Array.isArray(s.solved)||[...s.queue,...s.solved].some(id=>!pointById(id))||s.stage!=='result'&&!s.queue.length||!Number.isInteger(s.turn)||s.turn<0||!s.attempts||s.kind==='lesson'&&!lessons.some(l=>l.id===s.lessonId)||s.kind==='holdout'&&!x.holdouts.some(h=>h.id===s.holdoutId)||s.kind==='routine'&&(!Array.isArray(s.tasks)||s.tasks.some(t=>variantById(t.questionId)?.pointId!==t.pointId))||s.stage==='reason'&&!Number.isInteger(s.conclusion)||s.stage==='feedback'&&!goodEvent(s.feedback))throw Error();}
    if(x.session&&x.session.stage!=='result'){const s=x.session,id=s.queue[0],q=s.kind==='routine'?variantById(s.tasks.find(t=>t.pointId===id)?.questionId):s.kind==='holdout'?variantById(x.holdouts.find(h=>h.id===s.holdoutId)?.questionId):s.questionId?questionById(s.questionId):pointById(id)?.questions[0];if(!q||q.pointId&&q.pointId!==id||s.questionId&&s.questionId!==q.id||['conclusion','reason','feedback'].includes(s.stage)&&!validDay(s.revealedDay)||s.stage==='reason'&&(s.conclusion<0||s.conclusion>=q.options.length))throw Error();}
    if(!x.studyMs||!['real','demo'].every(k=>Number.isFinite(x.studyMs[k])&&x.studyMs[k]>=0))throw Error();
    return {...freshClickState(),...x};
  }catch{return {...freshClickState(),migrationNotice:'记录格式异常，本次从空白界面开始；原存储尚未自动覆盖。'};}
}
