import {semanticHash} from './content-contract.mjs';
const copy=x=>JSON.parse(JSON.stringify(x));
export function dayAt(time){return new Date(time).toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});}
export function plusDays(day,n){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
export function initialState(){return {version:1,revision:0,stage:'ready',purpose:null,itemId:null,events:[],progress:null,diagnosticDone:false,trainingCursor:0,materialIndex:0,materialFeedback:null,conclusion:null,feedback:null,repair:false,assist:false,beginDay:null,eligible:false,probeUsed:[]};}
const item=(c,s)=>c.items.find(q=>q.id===s.itemId);
function open(c,s,purpose,day){
 const pool=c.items.filter(q=>q.purpose===(purpose==='diagnostic'?'diagnostic':purpose==='probe'?'routine_probe':'training'));
 let q=pool[s.trainingCursor%pool.length];
 if(purpose==='probe')q=pool.find((q,i)=>!s.probeUsed.includes(q.id)&&plusDays(s.progress.firstLearnedDay,i===0?7:28)<=day);
 if(!q)throw Error('NO_TASK');
 s.stage='think';s.purpose=purpose;s.itemId=q.id;s.beginDay=day;s.conclusion=null;s.feedback=null;s.assist=false;s.repair=false;
 s.exposureBefore=s.progress?.lastExposureDay||null;
 s.eligible=Boolean(purpose==='review'&&s.progress&&s.progress.lastExposureDay<day&&s.progress.lastAdvancedDay!==day);
 if(s.progress)s.progress.lastExposureDay=day;
 if(purpose==='probe')s.probeUsed.push(q.id);
}
function event(c,s,data,day){s.events.push({id:'event-'+(s.events.length+1),conceptId:c.conceptId,itemId:s.itemId,contentRevision:c.revision,semanticRevision:c.semanticRevision,day,purpose:s.purpose,...data});}
function finish(c,s,reason,day,assisted=false){
 const q=item(c,s),cc=!assisted&&s.conclusion===q.answer,rc=!assisted&&reason===q.reasonAnswer;
 const qualified=cc&&rc&&!assisted&&!s.assist; // MUTATION: both decisions and no assistance
 const score=qualified?2:cc?1:0;
 const advances=qualified&&s.purpose==='review'&&s.eligible&&s.beginDay===day;
 const p=s.progress||{firstLearnedDay:day,lastExposureDay:day,step:0,due:plusDays(day,1),lastAdvancedDay:null};
 if(!qualified||(s.purpose==='review'&&s.beginDay!==day)){p.step=0;p.due=plusDays(day,1);}
 if(advances){p.step=Math.min(3,p.step+1);p.due=plusDays(day,[1,3,7,14][p.step]);p.lastAdvancedDay=day;}
 p.lastExposureDay=day;s.progress=p;s.diagnosticDone=true;
 const result={conclusionCorrect:cc,reasonCorrect:rc,qualified,score,assisted:assisted||s.assist,scheduleAdvanced:advances,exposureBefore:s.exposureBefore,beginDay:s.beginDay,conclusionId:s.conclusion,reasonId:reason,evidence:'answer-key-selection'};
 event(c,s,result,day);s.feedback={...result,correctConclusion:q.answer,correctReason:q.reasonAnswer,explanation:q.explanation,source:c.source.quote};s.stage='feedback';s.trainingCursor++;
}
export function transition(content,state,command,day){
 const s=copy(state),c=content;const type=command?.type;
 if(s.semanticRevision&&(s.semanticRevision!==c.semanticRevision||!s.semanticHash||s.semanticHash!==semanticHash(c)))throw Error('CONTENT_REVISED');
 s.semanticRevision=c.semanticRevision;s.semanticHash=semanticHash(c);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day+'T12:00:00Z')))throw Error('BAD_DAY');
 if(type==='start'||type==='startReview'||type==='startProbe'){
  if(!['ready','summary','deferred'].includes(s.stage))throw Error('ACTIVE_TASK');
  if(type==='startReview'&&(!s.progress||s.progress.due>day))throw Error('NOT_DUE');
  if(type==='startProbe'&&!s.progress)throw Error('NO_TASK');
  open(c,s,type==='startReview'?'review':type==='startProbe'?'probe':s.diagnosticDone?'practice':'diagnostic',day);
 }else if(type==='source'){
  s.assist=true;s.eligible=false;if(s.progress)s.progress.lastExposureDay=day;event(c,s,{assisted:true,evidence:'source-exposure'},day);
 }else if(type==='reveal'&&s.stage==='think'){s.stage='conclusion';}
 else if(type==='learn'&&s.stage==='think'){
  if(s.purpose==='diagnostic'){event(c,s,{assisted:true,evidence:'guided-exposure'},day);s.diagnosticDone=true;s.stage='example';s.repair=false;}
  else{finish(c,s,null,day,true);}
 }else if(type==='conclusion'&&s.stage==='conclusion'){
  if(!item(c,s).options.some(o=>o.id===command.optionId))throw Error('INVALID_OPTION');
  s.conclusion=command.optionId;s.stage='reason';
 }else if(type==='reason'&&s.stage==='reason'){
  if(!item(c,s).reasons.some(o=>o.id===command.optionId))throw Error('INVALID_OPTION');
  if(s.purpose==='diagnostic'){
   const q=item(c,s),cc=s.conclusion===q.answer,rc=command.optionId===q.reasonAnswer;
   const pass=cc&&rc&&!s.assist;
   event(c,s,{conclusionCorrect:cc,reasonCorrect:rc,qualified:pass,assisted:s.assist,evidence:'diagnostic-selection'},day);
   s.diagnosticDone=true;s.stage=pass?'think':cc?'compare':'example';s.materialIndex=0;s.materialFeedback=null;
   if(pass)open(c,s,'training',day);
  }else finish(c,s,command.optionId,day);
 }else if(type==='next'&&s.stage==='example'){s.stage='compare';s.materialIndex=0;s.materialFeedback=null;s.assist=true;}
 else if(type==='materialAnswer'&&['compare','fade'].includes(s.stage)&&!s.materialFeedback){
  const q=(s.stage==='compare'?c.materials.comparisons:c.materials.fades)[s.materialIndex];
  if(!q.options.some(o=>o.id===command.optionId))throw Error('INVALID_OPTION');
  const correct=command.optionId===q.answer;s.materialFeedback={correct,explanation:q.explanation||'请根据法条判断条件和结论，不能扩大为任意案件都无条件允许。'};
  event(c,s,{evidence:'scaffolded',materialId:q.id,correct,assisted:true},day);if(s.progress)s.progress.lastExposureDay=day;
 }else if(type==='next'&&['compare','fade'].includes(s.stage)&&s.materialFeedback){
  if(!s.materialFeedback.correct){s.stage='deferred';s.repair=true;if(!s.progress)s.progress={firstLearnedDay:day,lastExposureDay:day,step:0,due:plusDays(day,1),lastAdvancedDay:null};else{s.progress.step=0;s.progress.due=plusDays(day,1);}}
  else if(++s.materialIndex===2){if(s.stage==='compare'){s.stage='fade';s.materialIndex=0;}else if(s.repair){s.stage='deferred';}else{open(c,s,'training',day);}}
  s.materialFeedback=null;
 }else if(type==='next'&&s.stage==='feedback'){
  if(s.feedback.qualified){s.stage='summary';}
  else{s.repair=true;s.assist=true;s.materialIndex=0;s.materialFeedback=null;s.stage=s.feedback.conclusionCorrect?'compare':'example';}
 }else throw Error('INVALID_ACTION');
 s.revision++;return s;
}
export function view(c,s){
 const v={revision:s.revision,stage:s.stage,purpose:s.purpose,title:c.neutralTitle,progress:s.progress,events:s.events,invalidatedEventIds:s.invalidatedEventIds||[],feedback:s.feedback,repair:s.repair,materialFeedback:s.materialFeedback,source:{title:c.source.title,url:c.source.url,quote:c.source.quote,locator:c.source.locator},contentRevision:c.revision};
 const q=item(c,s);
 if(['think','conclusion','reason','feedback'].includes(s.stage)&&q){v.prompt=q.prompt;v.itemId=q.id;}
 if(['conclusion','reason','feedback'].includes(s.stage))v.options=q.options;
 if(['reason','feedback'].includes(s.stage)){v.reasons=q.reasons;v.reasonPrompt=q.reasonPrompt;v.lockedConclusion=s.conclusion;}
 if(s.stage==='example')v.example=c.materials.example;
 if(['compare','fade'].includes(s.stage)){
  const m=(s.stage==='compare'?c.materials.comparisons:c.materials.fades)[s.materialIndex];
  const {answer,...publicMaterial}=m;v.material=publicMaterial;v.materialStep=s.materialIndex+1;
 }
 return copy(v);
}
