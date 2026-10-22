import test from 'node:test';
import assert from 'node:assert/strict';
import {validateContent,contentHash,approveContent,assertApproved} from '../pilot/content-contract.mjs';
import fs from 'node:fs';
import {writeItemsCSV,readItemsCSV} from '../scripts/content-pilot.mjs';
const draft=()=>JSON.parse(fs.readFileSync(new URL('../content/pilot-draft.json',import.meta.url)));
test('真实AI草稿可校验但未本人确认不可发布；确认绑定精确内容',()=>{
 const c=draft();assert.deepEqual(validateContent(c),[]);
 assert.throws(()=>approveContent(c,'0'.repeat(64),'test'),/REVIEW_STALE/);
 assert.throws(()=>assertApproved(c,null),/REVIEW_REQUIRED/);
 const receipt=approveContent(c,contentHash(c),'测试审核者');
 assert.doesNotThrow(()=>assertApproved(c,receipt));
 c.items[0].answer='missing';assert.throws(()=>assertApproved(c,receipt),/CONTENT_INVALID|REVIEW_STALE/);
});
test('表格CSV含逗号、引号、换行也能无损导入，坏表头与公式被拒绝',()=>{
 const items=draft().items;items[0].prompt+='，包含"引号"\n换行';const csv=writeItemsCSV(items);assert.deepEqual(readItemsCSV(csv),items);
 assert.throws(()=>readItemsCSV(csv.replace('"id"','"bad"')),/HEADER/);
 assert.throws(()=>readItemsCSV(csv.replace('p3.diagnostic','=CMD')),/FORMULA/);
 assert.throws(()=>readItemsCSV('"unclosed'),/UNCLOSED/);
});
test('坏数据报告字段错误，题池与来源不能被篡改后发布',()=>{
 for(const mutate of [c=>c.items[0].answer='x',c=>c.items[0].sourceId='x',c=>c.items[1].id=c.items[0].id,c=>c.materials.fades=[],c=>c.source.quote+='改动',c=>c.items[0].purpose='evil',c=>c.source.useStatus='unknown',c=>c.items[6].prompt=c.items[1].prompt]){const c=draft();mutate(c);assert.ok(validateContent(c).length);assert.throws(()=>approveContent(c,contentHash(c),'test'));}
 for(const items of [null,'bad',{},[null]])assert.ok(validateContent({...draft(),items}).length);
 const c=draft(),r=approveContent(c,contentHash(c),'test');c.items[0].prompt+='修订';assert.throws(()=>assertApproved(c,r),/REVIEW_STALE/);
});
test('录入拒绝非法实体ID、空选项ID和无效题目版本',()=>{
 for(const change of [c=>c.items[0].id='../escape',c=>c.items[0].revision=0,c=>{c.items[0].options[0].id='';c.items[0].answer='';}]){const c=draft();change(c);assert.ok(validateContent(c).length);}
});
