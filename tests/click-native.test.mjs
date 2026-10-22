import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {toCommonJS} from '../scripts/wechat.mjs';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
function harness(legacy=''){
 const modules={};for(const file of ['content','domain','click_content','click_domain']){const module={exports:{}};vm.runInNewContext(toCommonJS(read(file+'.js')),{module,require:ref=>modules[ref.replace('./','').replace('.js','')],Date,Set});modules[file]=module.exports;}
 let day='2026-10-21',fail=false,confirm=true,clipboard='',page;const storage=new Map([['zhongkui-miniprogram-v2',legacy]]);modules.domain.dateKey=()=>day;
 vm.runInNewContext(read('miniprogram/pages/index/index.js'),{require:ref=>modules[ref.split('/').at(-1).replace('.js','')],Page:p=>page=p,Date,wx:{getStorageSync:k=>storage.get(k)||'',setStorageSync:(k,v)=>{if(fail)throw Error('full');storage.set(k,v);},showModal:o=>o.success&&o.success({confirm}),setClipboardData:o=>clipboard=o.data}});
 page.setData=function(p){this.data={...this.data,...p};};page.onLoad();page.onShow();return {page,day:v=>day=v,fail:v=>fail=v,confirm:v=>confirm=v,clipboard:()=>clipboard};
}
const e=dataset=>({currentTarget:{dataset}});
function pass(p){p.reveal();p.conclusion(e({index:p.data.question.answer}));p.reason(e({index:p.data.reason.answer}));p.next();}
function learn(p){p.lesson(e({id:1}));p.begin();for(let i=0;i<3;i++)pass(p);}
test('native click handlers lock conclusion until reason and resume unfinished decision',()=>{
 const {page:p}=harness();p.lesson(e({id:1}));p.begin();assert.equal(p.data.question,null);p.reveal();p.conclusion(e({index:p.data.question.answer}));assert.equal(p.data.session.feedback,null);p.onLoad();assert.equal(p.state.session.stage,'reason');p.reason(e({index:(p.data.reason.answer+1)%3}));assert.equal(p.state.session.feedback.score,1);assert.ok(p.data.reason.options.length);p.next();assert.equal(p.state.session.queue.at(-1),'c1');
});
test('native storage failure does not pretend to save; retry completes quality path',()=>{
 const h=harness(),p=h.page;p.lesson(e({id:1}));p.begin();const before=p.state;h.fail(true);p.reveal();assert.equal(p.state,before);assert.match(p.data.notice,/保存失败/);h.fail(false);pass(p);assert.equal(p.state.session.queue.length,2);
});
test('native optional holdout requires explicit confirmation; default routine never freezes',()=>{
 const h=harness(),p=h.page;learn(p);assert.equal(p.data.experimentsExpanded,false);assert.equal(p.state.holdouts.length,0);h.day('2026-10-28');p.refresh();assert.equal(p.data.metrics.probeDue,3);assert.equal(p.data.due,3);
 h.confirm(false);p.enroll(e({id:'c1',delay:7}));assert.equal(p.state.holdouts.length,0);h.confirm(true);p.enroll(e({id:'c1',delay:7}));assert.equal(p.state.holdouts.length,1);assert.equal(p.data.due,2);
});
test('native legacy migration and exports retain origin, reset prevents duplicate migration',()=>{
 const legacy={version:2,xp:20,completed:[1],progress:{},session:null,dayOffset:0,rewardDays:[],history:[],assessments:[],studyMs:{real:0,demo:0}};
 const h=harness(JSON.stringify(legacy)),p=h.page;assert.equal(p.state.xp,20);assert.ok(p.data.migrationNotice);p.exportRecord();assert.equal(JSON.parse(h.clipboard()).format,'zhongkui-click-v3');p.reset();p.onLoad();assert.equal(p.state.xp,0);
});
