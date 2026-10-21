import {lessons,pointById,questionById} from './content.js';
export const intervals = [1,3,7,14];
export function dateKey(offset=0,base=new Date()) {
  const d=new Date(base); d.setDate(d.getDate()+offset);
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
export function addDays(day,count) {
  const [y,m,d]=day.split('-').map(Number);
  return dateKey(count,new Date(y,m-1,d,12));
}
export function freshState() {
  return {version:1,xp:0,completed:[],progress:{},session:null,dayOffset:0,rewardDays:[],history:[]};
}
export const levelFor = xp => Math.floor(xp/100)+1;
export function duePoints(state,today) {
  return Object.entries(state.progress).filter(([,p])=>p.due<=today)
    .sort((a,b)=>(b[1].mistakes-a[1].mistakes)||a[1].due.localeCompare(b[1].due)).map(([id])=>id);
}
export function startLesson(state,id) {
  if (!lessons.some(l=>l.id===id) || (id>1&&!state.completed.includes(id-1))) return state;
  return {...state,session:{kind:'lesson',lessonId:id,stage:'learn',queue:lessons[id-1].points.map(p=>p.id),solved:[],turn:0,hinted:false,feedback:null,attempts:0}};
}
export function startReview(state,today,practice=false) {
  const ids=practice?Object.keys(state.progress):duePoints(state,today);
  if (!ids.length) return state;
  return {...state,session:{kind:practice?'practice':'review',stage:'battle',queue:ids,solved:[],turn:0,hinted:false,feedback:null,attempts:0}};
}
export function currentQuestion(state) {
  const s=state.session;
  const p=s&&pointById(s.queue[0]);
  if (!p) return null;
  const views=state.progress[p.id]?.views||0;
  return p.questions[(views+(s.kind==='lesson'?0:1))%p.questions.length];
}
export function answer(state,index,today) {
  const s=state.session,q=currentQuestion(state);
  if (!s||s.stage!=='battle'||s.feedback||!q||!Number.isInteger(index)||index<0||index>=q.options.length) return state;
  const id=s.queue[0],correct=index===q.answer,qualified=correct&&!s.hinted;
  const old=state.progress[id]||{step:0,due:addDays(today,1),mistakes:0,views:0,lastReview:null,reviewCount:0};
  const p={...old,views:old.views+1,mistakes:old.mistakes+(correct?0:1)};
  // Free practice changes exposure history, never scheduling or daily rewards.
  if (s.kind==='review') {
    if (!qualified) { p.step=0;p.due=addDays(today,1);p.lastReview=today; }
    else if (p.lastReview!==today) {
      p.step=Math.min(3,old.step+1); p.due=addDays(today,intervals[p.step]);
      p.lastReview=today; p.reviewCount=old.reviewCount+1;
    }
  }
  return {...state,progress:{...state.progress,[id]:p},
    session:{...s,attempts:s.attempts+1,feedback:{index,correct,qualified,questionId:q.id}},
    history:[...state.history,{day:today,pointId:id,questionId:q.id,kind:s.kind,correct,hinted:s.hinted,repeat:old.views>0}].slice(-1000)};
}
export function continueSession(state,today) {
  const s=state.session;
  if (!s?.feedback) return state;
  const [id,...rest]=s.queue,pass=s.feedback.qualified;
  const queue=pass?rest:[...rest,id];
  const solved=pass?[...s.solved,id]:s.solved;
  if (queue.length) return {...state,session:{...s,queue,solved,turn:s.turn+1,hinted:false,feedback:null}};
  let xp=state.xp,completed=state.completed,rewardDays=state.rewardDays;
  if (s.kind==='lesson'&&!completed.includes(s.lessonId)) {xp+=20;completed=[...completed,s.lessonId];}
  if (s.kind==='review'&&!rewardDays.includes(today)) {xp+=10;rewardDays=[...rewardDays,today];}
  return {...state,xp,completed,rewardDays,session:{...s,queue:[],solved,stage:'result',feedback:null,reward:xp-state.xp}};
}
export function restore(raw) {
  try {
    const s=JSON.parse(raw);
    if(s.version!==1||!Number.isInteger(s.xp)||s.xp<0||!Array.isArray(s.completed)||!Array.isArray(s.history)||!Array.isArray(s.rewardDays)||!s.progress||!Number.isInteger(s.dayOffset)||s.dayOffset<0||s.dayOffset>3650) return freshState();
    if(s.completed.some(id=>![1,2,3].includes(id))) return freshState();
    const validDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d);
    if(s.rewardDays.some(d=>!validDay(d))||s.history.some(h=>!h||!pointById(h.pointId)||!questionById(h.questionId)||!validDay(h.day)||!['lesson','review','practice'].includes(h.kind)||typeof h.correct!=='boolean'||typeof h.hinted!=='boolean')) return freshState();
    for(const [id,p] of Object.entries(s.progress)) {
      if(!pointById(id)||!Number.isInteger(p.views)||p.views<0||!Number.isInteger(p.mistakes)||p.mistakes<0||!Number.isInteger(p.step)||p.step<0||p.step>3||!/^\d{4}-\d{2}-\d{2}$/.test(p.due)||!Number.isInteger(p.reviewCount)||p.reviewCount<0) return freshState();
    }
    if(s.session) {
      const t=s.session;
      if(!['lesson','review','practice'].includes(t.kind)||!['learn','battle','result'].includes(t.stage)||!Array.isArray(t.queue)||!Array.isArray(t.solved)||[...t.queue,...t.solved].some(id=>!pointById(id))|| (t.kind==='lesson'&&![1,2,3].includes(t.lessonId))|| (t.stage==='battle'&&!t.queue.length)|| (t.feedback&&!questionById(t.feedback.questionId))) return freshState();
      if(!Number.isInteger(t.attempts)||t.attempts<0||!Number.isInteger(t.turn)||t.turn<0||typeof t.hinted!=='boolean'||(t.stage==='result'&&(!Number.isInteger(t.reward)||t.reward<0))) return freshState();
    }
    return s;
  } catch {return freshState();}
}
