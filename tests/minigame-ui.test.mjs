import test from 'node:test';import assert from 'node:assert/strict';import {loadGame} from './game-loader.mjs';
const base=new URL('../minigame/',import.meta.url).pathname;
const {createPomodoro}=loadGame(base+'runtime/pomodoro.js');const {lines,leafColor}=loadGame(base+'ui/scroll-sheet.js');const {hit}=loadGame(base+'ui/hit-regions.js');const {pages}=loadGame(base+'scenes/pages.js');
test('番茄钟仅前台学习计时，切后台不虚增，休息可继续而不必等待广告',()=>{
 let now=0;const t=createPomodoro(()=>now,1000);t.learning(true);now=400;t.visibility(false);now=5000;assert.equal(t.tick().elapsed,400);t.visibility(true);now=5600;assert.equal(t.tick().ready,true);t.restart();assert.equal(t.tick().ready,false);t.learning(false);now=7000;assert.equal(t.tick().elapsed,0);
});
test('长书笺按中文宽度完整换行；重叠区域命中最上层且边界不越界',()=>{
 const content='卷'.repeat(2000),result=lines({measureText:s=>({width:s.length*18})},content,180);assert.equal(result.join(''),content);assert.equal(result.length,200);
 const regions=[{x:0,y:0,w:44,h:44,id:'paper'},{x:10,y:10,w:44,h:44,id:'button'}];assert.equal(hit(regions,20,20).id,'button');assert.equal(hit(regions,-1,20),undefined);
});
test('共享材料整组提交前不泄漏解析，依据必须可选；纠错仍需重新点击作答',()=>{
 const q={id:'q1',prompt:'题目',kind:'single',policy:'answer_and_reason',options:[{id:'a',text:'选项'}],reasons:[{id:'r',text:'依据'}]};
 const v={task:{id:'t1',day:'2026-10-22',phase:'question',kind:'review',items:[q,{...q,id:'q2'}],sharedMaterial:'材料'},day:'2026-10-22'};
 let b=pages('learn',v,{answers:{},questionIndex:0});assert.equal(b.some(x=>x.action?.type==='submit'),false);assert.equal(b.some(x=>x.action?.field==='reason'),true);
 b=pages('learn',v,{answers:{},questionIndex:1});assert.equal(b.find(x=>x.action?.type==='submit').text,'整组提交 · 统一揭晓');
 v.task.phase='feedback';v.task.feedback=[{passed:false},{passed:true}];b=pages('learn',v,{answers:{},repair:true});assert.ok(b.some(x=>x.action?.type==='select'));assert.ok(b.some(x=>x.action?.type==='submit'));
});
test('书笺交互按需提交到真实动画帧，重绘会合并而非只改状态',async()=>{
 const frames=[],storage=new Map(),handlers={},calls=[];
 const context=new Proxy({measureText:s=>({width:s.length*9})},{get:(o,k)=>k in o?o[k]:(...args)=>calls.push([k,...args])});
 const wx={getSystemInfoSync:()=>({windowWidth:390,windowHeight:844,pixelRatio:2}),createCanvas:()=>({getContext:()=>context}),createImage:()=>({width:0}),getStorageSync:k=>storage.get(k),setStorageSync:(k,v)=>storage.set(k,v),onTouchStart:f=>handlers.start=f,onTouchMove:f=>handlers.move=f,onTouchEnd:f=>handlers.end=f,onHide:()=>{},onShow:()=>{},request:r=>r.fail({})};
 const {start}=loadGame(base+'runtime/app.js',{requestAnimationFrame:f=>frames.push(f)});start(wx,{mode:'LOCAL_FIXTURE',environment:'test'});
 assert.equal(frames.length,1);frames.shift()();assert.ok(calls.some(c=>c[0]==='fillText'&&c[1]==='钟 馗 考 试'));
 await new Promise(r=>setImmediate(r));frames.shift()();frames.shift()();
 const before=calls.length;handlers.start({touches:[{clientX:350,clientY:770}]});handlers.end({changedTouches:[{clientX:350,clientY:770}]});assert.ok(frames.length);assert.equal(calls.length,before);frames.shift()();assert.ok(calls.length>before);
});

test('叶色连续反映独立正确比例，辅助中性',()=>{assert.equal(leafColor(null),'#AFAC94');assert.notEqual(leafColor(0),leafColor(50));assert.notEqual(leafColor(50),leafColor(100));assert.equal(leafColor(-1),leafColor(0));});
