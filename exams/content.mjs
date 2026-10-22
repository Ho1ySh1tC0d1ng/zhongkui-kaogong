import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
export const hash=x=>createHash('sha256').update(typeof x==='string'||Buffer.isBuffer(x)?x:JSON.stringify(x)).digest('hex');
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9][\w.-]{0,95}$/.test(x);
const text=x=>typeof x==='string'&&x.trim().length>0;
export function extract(raw){const t=raw.toString().replace(/<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>/gi,'').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/\s+/g,' ');const a=t.indexOf('第三十二条'),b=t.indexOf('第三十五条',a);if(a<0||b<0)throw Error('SOURCE_LOCATOR');return t.slice(a,b).trim();}
export function sources(directory){const registry=JSON.parse(fs.readFileSync(path.join(directory,'registry.json')));for(const s of registry){if(!/^[a-f0-9]{64}$/.test(s.rawHash))throw Error('SOURCE_HASH');const raw=fs.readFileSync(path.join(directory,s.rawHash+'.html'));if(hash(raw)!==s.rawHash||extract(raw)!==s.quote)throw Error('SOURCE_SNAPSHOT');}return registry;}
export function validate(c,registry){
 try{return validateChapter(c,registry);}catch{return [{path:'/',code:'SHAPE'}];}
}
function validateChapter(c,registry){
 const errors=[];const fail=(p,code)=>errors.push({path:p,code});
 if(!c||c.schemaVersion!==2)return [{path:'/',code:'SCHEMA'}];
 const allowed=['schemaVersion','id','bookId','title','revision','source','generation','concepts','items','groups','trial','categories'];
 for(const k of Object.keys(c))if(!allowed.includes(k))fail('/'+k,'UNKNOWN_FIELD');
 for(const k of ['id','bookId'])if(!id(c[k]))fail('/'+k,'ID');
 if(!text(c.title)||!Number.isSafeInteger(c.revision)||c.revision<1||c.trial!==true)fail('/','METADATA');
 const source=registry.find(s=>s.id===c.source?.id);
 if(!source||['id','url','issuer','locator','rawHash','quote'].some(k=>source[k]!==c.source?.[k]))fail('/source','SOURCE_SNAPSHOT');
 if(c.generation?.inputHash!==hash(c.source?.quote||'')||c.generation?.status!=='draft')fail('/generation','PROVENANCE');
 const concepts=Array.isArray(c.concepts)?c.concepts:[],items=Array.isArray(c.items)?c.items:[];
 if(concepts.length<3||new Set(concepts.map(x=>x.id)).size!==concepts.length)fail('/concepts','CAPACITY');
 const ids=new Set(),lineages=new Set(),bodies=new Set();
 for(const [i,x] of concepts.entries()){
  if(!id(x.id)||!text(x.title)||!Number.isSafeInteger(x.semanticRevision)||x.semanticRevision<1||!text(x.example)||!text(x.comparison)||!text(x.fade))fail('/concepts/'+i,'CONCEPT');
  if(x.exercises)for(const phase of ['compare','fade']){const e=x.exercises[phase];if(!e||!text(e.prompt)||!Array.isArray(e.options)||e.options.length<2||new Set(e.options.map(o=>o.id)).size!==e.options.length||e.options.some(o=>!id(o.id)||!text(o.text))||!e.options.some(o=>o.id===e.answer))fail('/concepts/'+i+'/exercises/'+phase,'TEACHING');}
  for(const purpose of ['diagnostic','training','probe7','probe28'])if(items.filter(q=>q.conceptId===x.id&&q.purpose===purpose).length<(purpose==='training'?3:1))fail('/concepts/'+i,'CAPACITY_'+purpose);
 }
 for(const [i,q] of items.entries()){
  const p='/items/'+i;
  const allowedQ=['id','lineage','revision','conceptId','kind','policy','purpose','prompt','options','answer','reasons','reasonAnswer','steps','explanation','hint','sourceId','sourceLocator','categories','acceptedAnswers','parentId'];
  for(const k of Object.keys(q))if(!allowedQ.includes(k))fail(p+'/'+k,'UNKNOWN_FIELD');
  if(!id(q.id)||ids.has(q.id)||!id(q.lineage)||lineages.has(q.lineage))fail(p,'IDENTITY');ids.add(q.id);lineages.add(q.lineage);
  if(!concepts.some(x=>x.id===q.conceptId)||q.sourceId!==c.source?.id||!c.source?.quote?.includes(q.sourceLocator))fail(p,'REFERENCE');
  if(!Number.isSafeInteger(q.revision)||q.revision<1||!text(q.prompt)||!text(q.explanation)||!text(q.hint))fail(p,'REQUIRED');
  if(!['single','multi','fill','order'].includes(q.kind)||!['answer_only','answer_and_reason','answer_and_steps'].includes(q.policy)||!['diagnostic','training','probe7','probe28'].includes(q.purpose))fail(p,'ENUM');
  if(bodies.has(q.prompt))fail(p,'POOL_LEAK');bodies.add(q.prompt);
  const opts=q.options||[];
  if(opts.length<2||opts.length>8||new Set(opts.map(o=>o.id)).size!==opts.length||opts.some(o=>!id(o.id)||!text(o.text)))fail(p+'/options','OPTIONS');
  if((Array.isArray(q.answer)?q.answer:[q.answer]).some(a=>!opts.some(o=>o.id===a)))fail(p+'/answer','ANSWER_REF');
  if(q.policy==='answer_and_reason'&&(!q.reasons?.some(r=>r.id===q.reasonAnswer)||q.reasons.length<2))fail(p+'/reasonAnswer','REASON_REF');
  if(q.policy==='answer_and_steps'&&(!Array.isArray(q.steps)||!q.steps.length))fail(p+'/steps','STEPS');
  if(q.parentId&&!items.some(x=>x.id===q.parentId&&x.conceptId===q.conceptId))fail(p+'/parentId','PARENT_REF');
 }
 for(const [i,g] of (c.groups||[]).entries())if(!id(g.id)||!text(g.material)||!Array.isArray(g.itemIds)||g.itemIds.length<2||new Set(g.itemIds).size!==g.itemIds.length||g.itemIds.some(x=>!ids.has(x)))fail('/groups/'+i,'GROUP');
 return errors;
}
const meaning=q=>{const {revision,...v}=q;return v;};
export function approve(c,{registry,previous,expectedHash,reviewer}){
 if(validate(c,registry).length)throw Error('CONTENT_INVALID');
 if(hash(c)!==expectedHash)throw Error('REVIEW_STALE');if(!text(reviewer))throw Error('REVIEW_REQUIRED');
 if(previous&&hash(previous)!==hash(c)){
  if(c.revision<=previous.revision)throw Error('VERSION_REQUIRED');
  for(const x of c.concepts){const old=previous.concepts.find(y=>y.id===x.id);if(old&&(x.semanticRevision<old.semanticRevision||(['example','comparison','fade','exercises'].some(k=>JSON.stringify(x[k])!==JSON.stringify(old[k]))||hash(c.source)!==hash(previous.source))&&x.semanticRevision<=old.semanticRevision))throw Error('SEMANTIC_VERSION_REQUIRED');}
  for(const q of c.items){const old=previous.items.find(x=>x.id===q.id);if(old&&hash(meaning(old))!==hash(meaning(q))){if(q.revision<=old.revision)throw Error('ITEM_VERSION_REQUIRED');const oldC=previous.concepts.find(x=>x.id===old.conceptId),newC=c.concepts.find(x=>x.id===q.conceptId);if(!newC||newC.semanticRevision<=oldC.semanticRevision)throw Error('SEMANTIC_VERSION_REQUIRED');if(q.lineage!==old.lineage)throw Error('LINEAGE_CHANGED');}}
 }
 return {hash:hash(c),reviewer,reviewedAt:new Date().toISOString(),scope:'local-internal-review'};
}
export function publicItem(q){const {answer,acceptedAnswers,reasonAnswer,steps,explanation,hint,...v}=q;return v;}
