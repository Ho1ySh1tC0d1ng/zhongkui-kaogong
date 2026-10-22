import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {createAccount,command,view} from '../exams/account.mjs';
const c=JSON.parse(fs.readFileSync(new URL('../content/exams-v2/chapter-draft.json',import.meta.url))),ctx={day:'2026-10-22',device:'one',random:()=>0};
const act=(s,type,fields={})=>command(s,c,{type,...fields},ctx);
test('案例对比和渐隐要求点击判断，不能连点下一步当掌握；教学答案不提前下发',()=>{
 let s=act(createAccount(),'start',{conceptId:'classification'});s=act(s,'learn');s=act(s,'next');
 assert.equal(view(s,c,ctx).task.phase,'compare');assert.equal(view(s,c,ctx).task.teaching.answer,undefined);
 assert.throws(()=>act(s,'next'),/TEACHING_REQUIRED/);
 s=act(s,'next',{choice:'b'});assert.equal(view(s,c,ctx).task.phase,'compare');assert.equal(view(s,c,ctx).task.teachingFeedback.passed,false);
 s=act(s,'next',{choice:'a'});assert.equal(view(s,c,ctx).task.phase,'fade');
 s=act(s,'next',{choice:'a'});assert.equal(view(s,c,ctx).task.phase,'question');assert.equal(view(s,c,ctx).task.kind,'learning');assert.deepEqual(s.books[c.bookId].teachingEvents.map(e=>e.passed),[false,true,true]);
 s=act(s,'answer',{answers:[{id:view(s,c,ctx).task.itemId,answer:'a'}]});assert.equal(s.books[c.bookId].facts.at(-1).qualified,false);assert.equal(s.books[c.bookId].review.pending,0);
});
test('下一日过期任务可归档后续学，旧设备不能接着写',()=>{
 let s=act(createAccount(),'start',{conceptId:'classification'});
 const later={...ctx,day:'2026-10-23'};
 s=command(s,c,{type:'resume'},later);assert.equal(view(s,c,later).task,null);
 s=command(s,c,{type:'start',conceptId:'principal'},later);assert.equal(view(s,c,later).task.phase,'diagnostic');
});
test('改变教学判断答案也必须升级概念语义版本',async()=>{
 const {approve,hash}=await import('../exams/content.mjs');const changed=structuredClone(c);changed.revision++;changed.concepts[0].exercises.compare.answer='b';
 assert.throws(()=>approve(changed,{registry:[c.source],previous:c,expectedHash:hash(changed),reviewer:'test'}),/SEMANTIC_VERSION_REQUIRED/);
});
test('同日错后穿插再答新题仍不冒充独立资格或生成额外赏金',()=>{
 let s=act(createAccount(),'start',{conceptId:'classification'});s=act(s,'answer',{answers:[{id:'classification.0',answer:'b'}]});
 for(const conceptId of ['principal','additional']){s=act(s,'start',{conceptId});s=act(s,'answer',{answers:[{id:conceptId+'.0',answer:'a'}]});}
 const previous=s.books[c.bookId].review.pending;s=act(s,'start',{conceptId:'classification'});s=act(s,'answer',{answers:[{id:'classification.1',answer:'a'}]});
 assert.equal(view(s,c,ctx).task.feedback[0].qualified,false);assert.equal(s.books[c.bookId].review.pending,previous);
});
