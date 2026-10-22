import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

export const digest=value=>createHash('sha256').update(value).digest('hex');
export const contentHash=content=>digest(JSON.stringify(content));

const root=fileURLToPath(new URL('../',import.meta.url));
export function extractQuote(raw){
 const text=raw.toString('utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/\s+/g,' ');
 const start=text.indexOf('第三十四条'),end=text.indexOf('第三十五条',start);if(start<0||end<0)throw Error('SOURCE_ARTICLE_MISSING');return text.slice(start,end).trim();
}
export function loadSourceSnapshot(directory=path.join(root,'private/pilot')){
 const configured=JSON.parse(fs.readFileSync(path.join(root,'content/pilot-source.json')));
 const snapshot=JSON.parse(fs.readFileSync(path.join(directory,'extraction.json')));
 if(!/^[a-f0-9]{64}$/.test(snapshot.rawSha256))throw Error('SOURCE_SNAPSHOT');
 const raw=fs.readFileSync(path.join(directory,'source-'+snapshot.rawSha256+'.html'));
 for(const key of ['id','url','locator','issuer'])if(snapshot[key]!==configured[key])throw Error('SOURCE_SNAPSHOT');
 if(digest(raw)!==snapshot.rawSha256||extractQuote(raw)!==snapshot.quote||digest(snapshot.quote)!==snapshot.quoteSha256)throw Error('SOURCE_SNAPSHOT');return snapshot;
}
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const itemBody=q=>{const {revision,...body}=q;return body;};
const fingerprint=x=>digest(JSON.stringify(canonical(x)));
const sourceMeaning=s=>{const {title,retrievedAt,useStatus,...meaning}=s;return meaning;};
export const semanticHash=c=>fingerprint({conceptId:c.conceptId,source:sourceMeaning(c.source),items:c.items.map(itemBody),materials:c.materials});
export function assertRevision(previous,next){
 if(!previous||contentHash(previous)===contentHash(next))return;
 if(next.revision<=previous.revision)throw Error('CONTENT_VERSION_REQUIRED');
 if(next.semanticRevision<previous.semanticRevision||(semanticHash(previous)!==semanticHash(next)&&next.semanticRevision<=previous.semanticRevision))throw Error('SEMANTIC_VERSION_REQUIRED');
 for(const q of next.items){const old=previous.items.find(x=>x.id===q.id);if(old&&(q.revision<old.revision||(fingerprint(itemBody(old))!==fingerprint(itemBody(q))&&q.revision<=old.revision)))throw Error('ITEM_VERSION_REQUIRED');}
}
export function validateContent(c,{sourceDirectory}={}){
 const errors=[];const fail=(code,path,message)=>errors.push({code,path,message});
 const goodId=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/.test(x);
 if(!c||c.schemaVersion!==1){fail('SCHEMA','/schemaVersion','仅支持schemaVersion=1');return errors;}
 for(const k of ['id','conceptId','neutralTitle'])if(typeof c[k]!=='string'||!c[k].trim())fail('REQUIRED','/'+k,'缺少文本字段');
 for(const k of ['id','conceptId'])if(!goodId(c[k]))fail('ID','/'+k,'ID须为稳定字母数字点横线下划线');
 for(const k of ['revision','semanticRevision'])if(!Number.isInteger(c[k])||c[k]<1)fail('VERSION','/'+k,'版本须为正整数');
 const s=c.source;
 try{const trusted=loadSourceSnapshot(sourceDirectory);if(!s||['id','url','locator','issuer','quote','rawSha256','quoteSha256'].some(k=>s[k]!==trusted[k]))throw Error('SOURCE_SNAPSHOT');}catch{fail('SOURCE_SNAPSHOT','/source','缺失可信官网快照，或候选引用与已验证快照不一致');}
 if(!s||!s.id||!/^https:\/\/[^/]+\.gov\.cn\//.test(s.url||'')||!s.locator||!s.quote||!s.issuer)fail('SOURCE','/source','需要官方来源、原文及定位');
 if(s&&(!/^[a-f0-9]{64}$/.test(s.rawSha256||'')||typeof s.quote!=='string'||digest(typeof s.quote==='string'?s.quote:'')!==s.quoteSha256))fail('SOURCE_HASH','/source','来源指纹不匹配');
 if(!['internal_review','confirmed'].includes(s?.useStatus))fail('SOURCE_USE','/source/useStatus','使用范围未确认');
 if(!c.generation||c.generation.inputQuoteSha256!==s?.quoteSha256)fail('GENERATION','/generation','AI输入来源不匹配');
 const ids=new Set(),bodies=new Map();
 function choices(q,path,field,answer){
  const list=q?.[field];if(!Array.isArray(list)||list.length<2||list.length>6||list.some(o=>!goodId(o?.id)||typeof o?.text!=='string'||!o.text.trim())||new Set(list.map(o=>o?.id)).size!==list.length){fail('OPTIONS',path+'/'+field,'选项数量/ID/文本不合法');return;}
  if(!list.some(o=>o.id===q[answer]))fail('ANSWER_REF',path+'/'+answer,'答案ID不在选项中');
 }
 if(!Array.isArray(c.items)||c.items.length<1)fail('ITEMS','/items','缺少题目');
 for(const [i,q] of (Array.isArray(c.items)?c.items:[]).entries()){
  const p='/items/'+i;if(!q||ids.has(q.id)||!goodId(q.id)){fail('DUP_ID',p,'题目ID缺失、非法或重复');continue;}ids.add(q.id);
  if(!Number.isInteger(q.revision)||q.revision<1)fail('VERSION',p+'/revision','题目版本须为正整数');
  if(!['diagnostic','training','routine_probe'].includes(q.purpose))fail('PURPOSE',p+'/purpose','非法题池');
  for(const k of ['prompt','reasonPrompt','explanation'])if(typeof q[k]!=='string'||!q[k].trim())fail('REQUIRED',p+'/'+k,'缺少题目文本');
  if(q.sourceId!==s?.id)fail('SOURCE_REF',p+'/sourceId','引用来源不存在');
  choices(q,p,'options','answer');choices(q,p,'reasons','reasonAnswer');
  const body=(q.prompt||'').replace(/\s/g,'');if(bodies.has(body)&&bodies.get(body)!==q.purpose)fail('POOL_LEAK',p,'训练与评估题面重复');bodies.set(body,q.purpose);
 }
 const items=Array.isArray(c.items)?c.items.filter(q=>q&&typeof q==='object'):[];
 if(!items.some(q=>q.purpose==='diagnostic')||items.filter(q=>q.purpose==='training').length<3||items.filter(q=>q.purpose==='routine_probe').length<2)fail('CAPACITY','/items','诊断/训练/7与28天抽检容量不足');
 const m=c.materials;if(!m?.example||!Array.isArray(m.comparisons)||m.comparisons.length!==2||!Array.isArray(m.fades)||m.fades.length!==2)fail('FLOW','/materials','需要完整示例、两种对比和两步渐隐');
 else{
  for(const k of ['facts','condition','rule','conclusion'])if(typeof m.example[k]!=='string'||!m.example[k].trim())fail('FLOW','/materials/example/'+k,'示例步骤缺失');
  for(const [kind,list] of [['comparisons',m.comparisons],['fades',m.fades]])for(const [i,q] of list.entries()){choices(q,'/materials/'+kind+'/'+i,'options','answer');if(!q?.question&&!q?.prompt)fail('FLOW','/materials/'+kind+'/'+i,'缺少任务问题');}
 }
 return errors;
}
export function approveContent(content,expectedHash,reviewer,previous=null,options={}){
 if(validateContent(content,options).length)throw Error('CONTENT_INVALID');
 assertRevision(previous,content);
 if(contentHash(content)!==expectedHash)throw Error('REVIEW_STALE');
 if(typeof reviewer!=='string'||!reviewer.trim())throw Error('REVIEW_REQUIRED');
 return {hash:expectedHash,reviewer,reviewedAt:new Date().toISOString(),scope:'local-pilot',sourceUse:'internal_review'};
}
export function assertApproved(content,receipt){
 if(validateContent(content).length)throw Error('CONTENT_INVALID');
 if(!receipt?.reviewer)throw Error('REVIEW_REQUIRED');
 if(receipt.hash!==contentHash(content))throw Error('REVIEW_STALE');
}
