import {newAccount,gradeItem,addDays,issueReview,submitReview,repairReview} from './review.mjs';
import {publicItem} from './content.mjs';
const clone=x=>structuredClone(x);
export const pool=[{id:'lantern',name:'书斋小灯',probability:0.6},{id:'scroll',name:'勤学书笺',probability:0.3},{id:'seal',name:'钟馗朱印',probability:0.1}];
export function createAccount(){return {revision:0,balance:0,books:{},claims:{},ledger:[],orders:{},collection:{owned:{},draws:{},pity:0,wish:null,equipped:null},fortunes:{},examDays:[],pomodoro:{seconds:0,ready:false,claimDay:null},issues:[]};}
function book(s,c){return s.books[c.bookId]||={review:newAccount(),seen:{},facts:[],task:null,startedDay:null,repairs:{},sequence:0,category:c.categories[0]};}
function credit(s,key,amount,kind){if(s.claims[key])return;s.claims[key]=true;s.balance+=amount;s.ledger.push({key,amount,kind});}
function exposed(b,q,day){b.seen[q.id]=day;const p=b.review.progress[q.conceptId];if(p)p.lastExposureDay=day;}
function taskItems(t,c){return t.itemIds.map(id=>c.items.find(q=>q.id===id));}
function setTask(b,c,items,ctx,kind='new',phase='question'){
 if(!items.length)throw Error('NO_UNSEEN_TASK');
 b.sequence++;b.startedDay||=ctx.day;b.task={id:c.bookId+':'+b.sequence,itemIds:items.map(q=>q.id),itemId:items[0].id,conceptId:items[0].conceptId,kind,phase,device:ctx.device,day:ctx.day,assisted:{},answers:[],feedback:null};
 for(const q of items)exposed(b,q,ctx.day);
}
function recordNew(s,b,c,t,answers,ctx){
 const qs=taskItems(t,c);const results=qs.map(q=>gradeItem(q,{...answers.find(a=>a.id===q.id),assisted:Boolean(t.assisted[q.id])}));
 for(const [i,q] of qs.entries()){
  const r=results[i],key=c.bookId+':NEW:'+q.lineage;
  r.independent=!r.assisted&&t.kind!=='learning'&&b.repairs[q.conceptId]?.day!==ctx.day;r.qualified=r.qualified&&r.independent;
  b.facts.push({...r,independent:!r.assisted&&t.kind!=='learning'&&b.repairs[q.conceptId]?.day!==ctx.day,itemId:q.id,conceptId:q.conceptId,day:ctx.day,purpose:t.kind,semanticRevision:c.concepts.find(x=>x.id===q.conceptId).semanticRevision});
  if(r.passed)credit(s,key,1,'new-base');
  const p=b.review.progress[q.conceptId]||={step:0,due:addDays(ctx.day,1),lastExposureDay:ctx.day,lastAdvancedDay:null};p.lastExposureDay=ctx.day;
  if(!r.passed){p.step=0;p.due=addDays(ctx.day,1);b.repairs[q.conceptId]={day:ctx.day,after:b.facts.length,need:2};}
 }
 if(results.every(x=>x.qualified))b.review.pending+=qs.length*2;
 else if(results.some(x=>!x.passed)){b.review.losses.push({id:'loss:'+t.id,amount:b.review.pending,day:ctx.day,items:results.filter(x=>!x.passed).map(x=>x.id)});b.review.pending=0;}
 return results;
}
function syncReview(s,b,next,bookId){const start=b.review.ledger.length;s.balance=next.balance;for(const row of next.ledger.slice(start))s.ledger.push({...row,key:bookId+':REVIEW:'+row.key});b.review=next;}
export function command(state,c,input,ctx){
 const s=clone(state),b=book(s,c),t=b.task;const {day,device}=ctx;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||new Date(day+'T12:00:00Z').toISOString().slice(0,10)!==day)throw Error('BAD_DAY');
 const guarded=['next','answer','hint','learn','repair','bank'];if(guarded.includes(input.type)&&t&&t.device!==device)throw Error('DEVICE_TAKEN_OVER');
 if(guarded.includes(input.type)&&t&&t.day!==day)throw Error('TASK_EXPIRED');
 switch(input.type){
 case 'start':{
  if(t&&!['feedback','done'].includes(t.phase))throw Error('ACTIVE_TASK');
  const concept=c.concepts.find(x=>x.id===input.conceptId)||c.concepts.find(x=>!b.facts.some(f=>f.conceptId===x.id))||c.concepts[0];
  const repair=b.repairs[concept.id];if(repair&&repair.day===day){const interleaved=new Set(b.facts.slice(repair.after).filter(f=>f.qualified&&f.conceptId!==concept.id).map(f=>f.conceptId));if(interleaved.size<2)throw Error('INTERLEAVE_REQUIRED');}
  const q=c.items.find(q=>q.conceptId===concept.id&&q.purpose==='diagnostic'&&!b.seen[q.id])||c.items.find(q=>q.conceptId===concept.id&&q.purpose==='training'&&!b.seen[q.id]);
  setTask(b,c,q?[q]:[],ctx,'new',q?.purpose==='diagnostic'?'diagnostic':'question');break;
 }
 case 'review':{
  if(t&&!['feedback','done'].includes(t.phase))throw Error('ACTIVE_TASK');
  const due=c.concepts.filter(x=>b.review.progress[x.id]?.due<=day);
  if(!due.length)throw Error('NOT_DUE');
  const age=Math.floor((Date.parse(day)-Date.parse(b.startedDay))/86400000);
  const probe=due.flatMap(x=>c.items.filter(q=>q.conceptId===x.id&&q.purpose===(age>=28?'probe28':'probe7')&&!b.seen[q.id]&&(age>=7)))[0];
  if(probe){setTask(b,c,[probe],ctx,'assessment');break;}
  const group=c.groups?.find(g=>g.itemIds.every(id=>due.some(x=>x.id===c.items.find(q=>q.id===id)?.conceptId)));
  const qs=group?group.itemIds.map(id=>c.items.find(q=>q.id===id)):due.map(x=>c.items.find(q=>q.conceptId===x.id&&q.purpose==='training'));
  const spec={bookId:c.bookId,batchId:c.bookId+':review:'+day,items:qs,concepts:Object.fromEntries(c.concepts.map(x=>[x.id,x])),base:1,extra:2,multiplier:input.mode==='patrol'?2:1};
  const next=issueReview({...b.review,balance:s.balance},spec,ctx);b.review=next;setTask(b,c,qs,ctx,'review');b.task.batchId=spec.batchId;break;
 }
 case 'resume':if(t&&t.day!==day){if(t.device!==device)throw Error('DEVICE_TAKEN_OVER');if(t.batchId&&b.review.batches[t.batchId]?.status==='ISSUED')b.review.batches[t.batchId].status='EXPIRED';b.task=null;}break;
 case 'takeover':if(t){t.device=device;if(t.batchId)b.review.batches[t.batchId].device=device;}break;
 case 'hint':if(!t||!['question','diagnostic'].includes(t.phase))throw Error('BAD_PHASE');for(const id of t.itemIds)t.assisted[id]=true;break;
 case 'learn':{
  if(!t)throw Error('BAD_PHASE');t.phase='example';t.kind='learning';t.feedback=null;break;
 }
 case 'next':{
  if(!t)throw Error('BAD_PHASE');const phases=['example','compare','fade'];const at=phases.indexOf(t.phase);
  if(at===0)t.phase='compare';
  else if(at===1||at===2){
   const exercise=c.concepts.find(x=>x.id===t.conceptId)?.exercises?.[t.phase];
   if(!exercise||!exercise.options.some(o=>o.id===input.choice))throw Error('TEACHING_REQUIRED');
   const passed=input.choice===exercise.answer;t.teachingFeedback={passed};b.teachingEvents||=[];b.teachingEvents.push({taskId:t.id,conceptId:t.conceptId,phase:t.phase,choice:input.choice,passed,day});
   if(!passed)break;t.teachingEvidence||=[];t.teachingEvidence.push({phase:t.phase,choice:input.choice,day});t.teachingFeedback=null;
   if(at===1){t.phase='fade';break;}const q=c.items.find(q=>q.conceptId===t.conceptId&&q.purpose==='training'&&!b.seen[q.id]);setTask(b,c,q?[q]:[],ctx,'learning');for(const id of b.task.itemIds)b.task.assisted[id]=true;}
  else if(t.phase==='feedback')t.phase='done';else throw Error('BAD_PHASE');break;
 }
 case 'answer':{
  if(!t||!['diagnostic','question'].includes(t.phase))throw Error('BAD_PHASE');
  const answers=input.answers;if(!Array.isArray(answers)||answers.length!==t.itemIds.length||new Set(answers.map(a=>a.id)).size!==answers.length||answers.some(a=>!t.itemIds.includes(a.id)))throw Error('INCOMPLETE');
  if(t.kind==='review'){
   const safe=answers.map(a=>({...a,assisted:Boolean(t.assisted[a.id])}));const next=submitReview({...b.review,balance:s.balance},{batchId:t.batchId,answers:safe},ctx);syncReview(s,b,next,c.bookId);t.feedback=next.batches[t.batchId].results;
  }else if(t.kind==='assessment'){
   const q=taskItems(t,c)[0],r=gradeItem(q,{...answers[0],assisted:Boolean(t.assisted[q.id])});b.facts.push({...r,itemId:q.id,conceptId:q.conceptId,day,purpose:'assessment',probe:q.purpose});credit(s,c.bookId+':ASSESSMENT:'+q.purpose+':'+q.conceptId,1,'assessment-completion');t.feedback=[r];
  }else t.feedback=recordNew(s,b,c,t,answers,ctx);
  t.phase='feedback';t.answers=clone(answers);break;
 }
 case 'repair':{
  if(!t?.batchId)throw Error('NO_BATCH');const next=repairReview({...b.review,balance:s.balance},{batchId:t.batchId,answers:input.answers,assisted:true},ctx);syncReview(s,b,next,c.bookId);t.repairResult=next.events.filter(e=>e.kind==='repair'&&e.batchId===t.batchId).slice(-input.answers.length);break;
 }
 case 'bank':credit(s,c.bookId+':BANK:'+b.sequence,b.review.pending,'bank');b.review.pending=0;break;
 case 'category':if(!c.categories.includes(input.category))throw Error('CATEGORY');b.category=input.category;break;
 case 'draw':{
  const a=s.collection;if(a.draws[input.key])return state;if(!/^[\w.-]{1,96}$/.test(input.key||''))throw Error('KEY');if(s.balance<10)throw Error('INSUFFICIENT');
  const random=ctx.random();if(!(random>=0&&random<1))throw Error('RANDOM');let selected=pool.at(-1),sum=0;for(const x of pool){sum+=x.probability;if(random<sum){selected=x;break;}}
  if(a.pity>=4&&a.wish)selected=pool.find(x=>x.id===a.wish);
  s.balance-=10;s.ledger.push({key:'DRAW:'+input.key,amount:-10,kind:'box'});const duplicate=Boolean(a.owned[selected.id]);a.owned[selected.id]=1;if(duplicate)credit(s,'REFUND:'+input.key,2,'duplicate-refund');
  a.pity++;if(selected.id===a.wish){a.wish=null;a.pity=0;}a.draws[input.key]={itemId:selected.id,duplicate,refund:duplicate?2:0};break;
 }
 case 'wish':if(!pool.some(x=>x.id===input.itemId))throw Error('ITEM');s.collection.wish=input.itemId;break;
 case 'equip':if(!s.collection.owned[input.itemId])throw Error('NOT_OWNED');s.collection.equipped=input.itemId;break;
 case 'fortune':{
  if(!s.fortunes[day])s.fortunes[day]={rank:s.examDays.includes(day)?'大吉':['小吉','中吉','大吉'][Math.min(2,Math.floor(ctx.random()*3))],message:'一页一得，积学成光。'};
  if(s.examDays.includes(day))s.fortunes[day].rank='大吉';break;
 }
 case 'examDate':if(!/^\d{4}-\d{2}-\d{2}$/.test(input.day)||new Date(input.day+'T12:00:00Z').toISOString().slice(0,10)!==input.day)throw Error('BAD_DAY');if(!s.examDays.includes(input.day))s.examDays.push(input.day);if(s.fortunes[input.day])s.fortunes[input.day].rank='大吉';break;
 case 'purchase':throw Error('BOOK_NOT_READY');
 case 'refundFixture':if(!ctx.testMode)throw Error('TEST_ONLY');if(s.orders[input.orderId])s.orders[input.orderId].active=false;break;
 case 'report':if(!t||!['feedback','done'].includes(t.phase))throw Error('BAD_PHASE');s.issues.push({itemId:t.itemId,day,status:'pending'});break;
 default:throw Error('UNKNOWN_COMMAND');
 }
 s.revision++;return s;
}
export function view(state,c,ctx){
 const s=clone(state),b=book(s,c),t=b.task;
 const facts=[...b.facts,...b.review.events.filter(x=>x.kind==='review-item')];
 const leaves=[...new Set(facts.map(f=>f.itemId))].map(itemId=>{const f=facts.filter(x=>x.itemId===itemId),independent=f.filter(x=>x.independent??!x.assisted);return {itemId,conceptId:f[0].conceptId,count:independent.length,green:independent.length?Math.round(independent.filter(x=>x.passed).length/independent.length*100):null,scar:f.some(x=>!x.passed)};});
 const branches=c.concepts.filter(x=>leaves.some(l=>l.conceptId===x.id)).map(x=>{const ls=leaves.filter(l=>l.conceptId===x.id),p=b.review.progress[x.id];return {id:x.id,title:x.title,leaves:ls,due:p?.due,weakness:ls.reduce((n,l)=>n+(l.green===null?0:100-l.green),0)+(p?.due<=ctx.day?100:0)};}).sort((a,b)=>b.weakness-a.weakness);
 let task=null;if(t){const concept=c.concepts.find(x=>x.id===t.conceptId);task={...t,items:taskItems(t,c).map(q=>({...publicItem(q),...(t.assisted[q.id]?{shownHint:q.hint}:{}),...(['feedback','done'].includes(t.phase)?{explanation:q.explanation,correctAnswer:q.answer,correctReason:q.reasonAnswer}:{})})),sharedMaterial:c.groups?.find(g=>g.itemIds.length===t.itemIds.length&&g.itemIds.every(id=>t.itemIds.includes(id)))?.material||null,teaching:concept.exercises?.[t.phase]?{prompt:concept.exercises[t.phase].prompt,options:concept.exercises[t.phase].options}:null,material:['example','compare','fade'].includes(t.phase)?concept[{example:'example',compare:'comparison',fade:'fade'}[t.phase]]:null};}
 return {concepts:c.concepts.map(x=>({id:x.id,title:x.title,due:b.review.progress[x.id]?.due||null,step:b.review.progress[x.id]?.step||0,learned:b.facts.some(f=>f.conceptId===x.id)})),assessments:b.facts.filter(f=>f.purpose==='assessment').map(f=>({day:f.day,passed:f.passed,qualified:f.qualified,assisted:f.assisted,probe:f.probe,conceptId:f.conceptId})),revision:s.revision,title:'钟馗考试',bookId:c.bookId,chapter:c.title,categories:c.categories,category:b.category,balance:s.balance,pending:b.review.pending,task,branches,due:c.concepts.filter(x=>b.review.progress[x.id]?.due<=ctx.day).length,adfree:Object.values(s.orders).some(x=>x.active),collection:s.collection,pool,fortune:s.fortunes[ctx.day]||null,day:ctx.day,scope:'L1_LOCAL_TEST',payment:'BLOCKED_BOOK_NOT_READY',cloud:ctx.cloud||'NOT_CONNECTED'};
}
