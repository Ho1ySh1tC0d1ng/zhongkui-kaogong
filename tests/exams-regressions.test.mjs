import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {newAccount,issueReview,submitReview} from '../exams/review.mjs';
import {approve,hash} from '../exams/content.mjs';
const c=JSON.parse(fs.readFileSync(new URL('../content/exams-v2/chapter-draft.json',import.meta.url)));
const q=c.items[0];const spec={bookId:c.bookId,batchId:'first',items:[q],concepts:Object.fromEntries(c.concepts.map(x=>[x.id,x])),base:1,extra:2,multiplier:1};
const initial=()=>({...newAccount(),pending:10,progress:{[q.conceptId]:{step:0,due:'2026-10-22',lastExposureDay:'2026-10-21'}}});
test('未完成批次跨午夜可失效并开启真正到期周期',()=>{const s=issueReview(initial(),spec,{day:'2026-10-22',device:'one'});const next=issueReview(s,{...spec,batchId:'next'},{day:'2026-10-23',device:'one'});assert.equal(next.batches.first.status,'EXPIRED');assert.equal(next.batches.next.status,'ISSUED');});
test('当天已看过的测评不算独立赏金，不推进间隔',()=>{const s=initial();s.progress[q.conceptId].lastExposureDay='2026-10-22';const next=submitReview(issueReview(s,spec,{day:'2026-10-22',device:'one'}),{batchId:'first',answers:[{id:q.id,answer:q.answer}]},{day:'2026-10-22',device:'one'});assert.equal(next.pending,10);assert.equal(next.progress[q.conceptId].step,0);});
test('题干改义不能作为标题润色绕过语义版本',()=>{const next=structuredClone(c);next.revision++;next.items[0].prompt+='（将条件改为不成立）';assert.throws(()=>approve(next,{registry:[c.source],previous:c,expectedHash:hash(next),reviewer:'test'}),/ITEM_VERSION_REQUIRED/);});
