const copy=x=>structuredClone(x);
export function addDays(day,n){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
export function newAccount(){return {balance:0,pending:0,progress:{},cycles:{},batches:{},claims:{},ledger:[],events:[],losses:[]};}
export function gradeItem(q,a){
 const norm=x=>String(x??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
 const equal=(x,y)=>Array.isArray(y)?Array.isArray(x)&&new Set(x).size===x.length&&JSON.stringify([...x].sort())===JSON.stringify([...y].sort()):norm(x)===norm(y);
 if(!a||a.answer===undefined||a.answer===null||a.answer===''||(q.policy==='answer_and_reason'&&a.reason===undefined)||(q.policy==='answer_and_steps'&&!Array.isArray(a.steps)))throw Error('INCOMPLETE');
 if(q.options&&!Array.isArray(a.answer)&&q.kind!=='fill'&&!q.options.some(o=>o.id===a.answer))throw Error('INVALID_OPTION');
 if(q.options&&Array.isArray(a.answer)&&a.answer.some(x=>!q.options.some(o=>o.id===x)))throw Error('INVALID_OPTION');
 const answerCorrect=(q.acceptedAnswers||[q.answer]).some(x=>q.kind==='order'?JSON.stringify(a.answer)===JSON.stringify(x):equal(a.answer,x));
 const reasonCorrect=q.policy!=='answer_and_reason'||equal(a.reason,q.reasonAnswer);
 const stepsCorrect=q.policy!=='answer_and_steps'||(a.steps.length===q.steps.length&&q.steps.every((v,i)=>equal(a.steps[i],v)));
 const passed=answerCorrect&&reasonCorrect&&stepsCorrect;
 return {id:q.id,answerCorrect,reasonCorrect,stepsCorrect,passed,assisted:Boolean(a.assisted),qualified:passed&&!a.assisted};
}
function credit(s,key,amount,kind,meta={}){if(s.claims[key])return 0;s.claims[key]=true;s.balance+=amount;s.ledger.push({key,amount,kind,...meta});return amount;}
function checkDay(day){if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||(!Number.isFinite(Date.parse(day+'T12:00:00Z'))||new Date(day+'T12:00:00Z').toISOString().slice(0,10)!==day))throw Error('BAD_DAY');}
export function issueReview(state,spec,{day,device}){
 checkDay(day);const s=copy(state);
 if(!Number.isSafeInteger(spec.base)||spec.base<0||spec.base>10||!Number.isSafeInteger(spec.extra)||spec.extra<0||spec.extra>10||![1,2,3].includes(spec.multiplier))throw Error('BAD_BUDGET');
 if(s.batches[spec.batchId]){if(s.batches[spec.batchId].specHash!==JSON.stringify(spec))throw Error('BATCH_CONFLICT');return s;}
 if(!Array.isArray(spec.items)||!spec.items.length||spec.items.length>8||new Set(spec.items.map(q=>q.id)).size!==spec.items.length||new Set(spec.items.map(q=>q.lineage)).size!==spec.items.length)throw Error('SLOT_CONFLICT');
 for(const b of Object.values(s.batches))if(b.status==='ISSUED'&&b.day<day)b.status='EXPIRED';
 if(Object.values(s.batches).some(b=>b.status==='ISSUED'))throw Error('ACTIVE_BATCH');
 const cycleKeys={},slots={};
 for(const q of spec.items){
  const c=spec.concepts[q.conceptId],p=s.progress[q.conceptId];if(!c||!p||p.due>day)throw Error('NOT_DUE');
  const key=q.conceptId+':'+c.semanticRevision+':'+day;
  if(s.cycles[key]&&s.cycles[key].batchId!==spec.batchId)throw Error('CYCLE_FROZEN');
  cycleKeys[q.id]=key;slots[q.id]=key+':'+q.lineage;
  s.cycles[key]||={id:key,conceptId:q.conceptId,batchId:spec.batchId,day,slotIds:[],result:null,exposureBefore:p.lastExposureDay,eligible:p.lastExposureDay<day&&p.lastAdvancedDay!==day};
  s.cycles[key].slotIds.push(q.id);
 }
 const batch={id:spec.batchId,specHash:JSON.stringify(spec),items:copy(spec.items),cycleKeys,slots,day,device,status:'ISSUED',base:spec.base,extra:spec.extra,multiplier:spec.multiplier,checkpoint:Boolean(spec.checkpoint),results:[],repairAttempts:0};
 for(const key of new Set(Object.values(cycleKeys)))s.progress[s.cycles[key].conceptId].lastExposureDay=day;
 s.batches[batch.id]=batch;return s;
}
export function submitReview(state,{batchId,answers},{day,device}){
 checkDay(day);const s=copy(state),b=s.batches[batchId];if(!b)throw Error('NO_BATCH');
 if(b.status==='ACCEPTED')return s;
 if(b.device!==device)throw Error('DEVICE_TAKEN_OVER');if(b.day!==day)throw Error('BATCH_EXPIRED');
 if(!Array.isArray(answers)||answers.length!==b.items.length||new Set(answers.map(a=>a.id)).size!==answers.length||answers.some(a=>!b.items.some(q=>q.id===a.id)))throw Error('INCOMPLETE');
 const results=b.items.map(q=>{const r=gradeItem(q,answers.find(a=>a.id===q.id));r.independent=!r.assisted&&s.cycles[b.cycleKeys[q.id]].eligible;r.qualified=r.qualified&&s.cycles[b.cycleKeys[q.id]].eligible;return r;});b.status='ACCEPTED';b.results=results;b.answers=copy(answers);
 for(const q of b.items){const r=results.find(r=>r.id===q.id);s.events.push({...r,kind:'review-item',itemId:q.id,conceptId:q.conceptId,day,batchId,cycleId:b.cycleKeys[q.id],slotId:b.slots[q.id]});if(r.passed)credit(s,b.slots[q.id]+':base',b.base,'review-base',{batchId,itemId:q.id});}
 for(const key of new Set(Object.values(b.cycleKeys))){
  const c=s.cycles[key],p=s.progress[c.conceptId],rs=results.filter(r=>c.slotIds.includes(r.id));
  const pass=rs.every(r=>r.qualified)&&c.eligible;
  c.result=pass?'PASS':'FAIL';c.firstResults=copy(rs);
  if(pass){p.step=Math.min(3,p.step+1);p.due=addDays(day,[1,3,7,14][p.step]);p.lastAdvancedDay=day;}
  else{p.step=0;p.due=addDays(day,1);}
  p.lastExposureDay=day;s.events.push({kind:'review-cycle',cycleId:key,conceptId:c.conceptId,day,scheduleAdvanced:pass,result:c.result});
 }
 if(results.every(r=>r.qualified)){
  const extra=b.extra*b.items.length*b.multiplier;
  for(const q of b.items)s.claims[b.slots[q.id]+':extra']=true;
  s.pending+=extra;if(b.checkpoint){credit(s,'checkpoint:'+batchId,s.pending,'checkpoint',{batchId});s.pending=0;}
 }else if(results.some(r=>!r.passed)){
  s.losses.push({id:'loss:'+batchId,amount:s.pending,batchId,day,items:results.filter(r=>!r.passed).map(r=>r.id),compensated:false});s.pending=0;
 }
 return s;
}
export function repairReview(state,{batchId,answers,assisted=false},{day,device}){
 const s=copy(state),b=s.batches[batchId];if(!b||b.status!=='ACCEPTED')throw Error('NO_BATCH');
 if(b.device!==device)throw Error('DEVICE_TAKEN_OVER');if(day!==b.day)throw Error('REPAIR_EXPIRED');
 if(b.repairAttempts>=1&&!assisted)throw Error('REPAIR_LIMIT');
 const failed=b.items.filter(q=>!s.claims[b.slots[q.id]+':base']);if(!failed.length)return s;
 if(answers.length!==failed.length||new Set(answers.map(a=>a.id)).size!==answers.length||answers.some(a=>!failed.some(q=>q.id===a.id)))throw Error('INCOMPLETE');
 b.repairAttempts++;
 for(const q of failed){const r=gradeItem(q,{...answers.find(a=>a.id===q.id),assisted});s.events.push({...r,kind:'repair',itemId:q.id,conceptId:q.conceptId,day,batchId});if(r.passed)credit(s,b.slots[q.id]+':base',b.base,'repair-base',{batchId,itemId:q.id});}
 return s;
}
