import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {spawnSync} from 'node:child_process';
import {build,checkArtifact,readConfig,requireAppId,toCommonJS} from '../scripts/wechat.mjs';
const root=path.resolve(import.meta.dirname,'..');
const source=file=>fs.readFileSync(path.join(root,file),'utf8');
function nativeHarness(){
  const modules={};for(const file of ['content','domain']){const module={exports:{}};vm.runInNewContext(toCommonJS(source(file+'.js')),{module,require:()=>modules.content,Date,Set});modules[file]=module.exports;}
  let day='2026-10-21',stored='',page,fail=false,clipboard='';modules.domain.dateKey=()=>day;
  vm.runInNewContext(source('miniprogram/pages/index/index.js'),{Page:p=>page=p,require:p=>p.includes('content')?modules.content:modules.domain,Date,wx:{getStorageSync:()=>stored,setStorageSync:(_,v)=>{if(fail)throw Error('full');stored=v;},showModal:o=>o.success&&o.success({confirm:true}),setClipboardData:o=>clipboard=o.data}});
  page.setData=function(value){this.data={...this.data,...value};};page.onLoad();page.onShow();
  return {page,D:modules.domain,C:modules.content,day:v=>day=v,fail:v=>fail=v,saved:()=>stored,clipboard:()=>clipboard};
}
const event=dataset=>({currentTarget:{dataset}});
function recall(h,text='我的判断和依据',confidence='high'){h.page.input({...event({field:'draft'}),detail:{value:text}});h.page.confidence(event({value:confidence}));h.page.recall();}
function pass(h){recall(h);const q=h.D.currentQuestion(h.page.state);h.page.answer(event({index:q.answer}));h.page.grade(event({score:2}));h.page.next();}
test('构建隔离个人配置、生成同源逻辑、检查缺失与非法产物',()=>{
  const dir=build({}, {demo:true});assert.equal(checkArtifact(dir),12);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'project.config.json'))).appid,'');
  assert.throws(()=>requireAppId({}));assert.doesNotThrow(()=>requireAppId({WECHAT_APP_ID:'wx0000000000000000'}));
  assert.throws(()=>toCommonJS('export default 1;'));
  const evil=path.join(dir,'miniprogram/.env');fs.writeFileSync(evil,'secret');assert.throws(()=>checkArtifact(dir));fs.unlinkSync(evil);
  assert.equal(spawnSync('git',['check-ignore','--quiet','.env'],{cwd:root}).status,0);
  assert.equal(spawnSync('git',['check-ignore','--quiet','dist/wechat/project.config.json'],{cwd:root}).status,0);
  assert.equal(source('.env.example').includes('WECHAT_APP_ID='),true);
});
test('.env 仅按文本解析，保留私钥转义，不执行 shell',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zk-env-test-'));try{
    fs.writeFileSync(path.join(dir,'.env'),'WECHAT_APP_ID=wx0000000000000000\nWECHAT_UPLOAD_PRIVATE_KEY="line1\\nline2"\nUNTRUSTED=$(echo forbidden)\n');
    const c=readConfig(dir);assert.equal(c.UNTRUSTED,'$(echo forbidden)');assert.equal(c.WECHAT_UPLOAD_PRIVATE_KEY,'line1\nline2');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('缺少 AppID 时阻止实际构建和上传，错误不回显凭据',()=>{
  assert.throws(()=>build({WECHAT_APP_ID:'invalid-secret-marker'}),e=>!e.message.includes('invalid-secret-marker'));
  const r=spawnSync(process.execPath,['scripts/wechat.mjs','upload','--version','0.1.0','--desc','test'],{cwd:root,encoding:'utf8'});
  assert.notEqual(r.status,0);assert.match(r.stderr,/WECHAT_APP_ID|confirm-upload/);
});
test('小程序适配器：先回忆、纠错回流、通关、隔日复习、留出与延迟自评、导出',()=>{
  const h=nativeHarness(),p=h.page;p.lesson(event({id:1}));p.begin();
  p.answer(event({index:0}));assert.equal(p.state.history.length,0,'回忆前不可选择答案');
  recall(h,'错误理解');const q=h.D.currentQuestion(p.state);p.answer(event({index:(q.answer+1)%q.options.length}));p.grade(event({score:2}));assert.equal(p.state.session.feedback.graded,false);
  p.grade(event({score:0}));assert.equal(p.state.session.feedback.graded,false,'纠错必填');
  p.input({...event({field:'correctionDraft'}),detail:{value:'正确理解：依据反馈区分概念'}});p.grade(event({score:0}));p.next();
  for(let i=0;i<3;i++)pass(h);assert.equal(p.state.xp,20);assert.equal(p.state.history[0].score,0);assert.equal(p.data.due,0);
  h.day('2026-10-22');p.review(event({}));for(let i=0;i<3;i++)pass(h);assert.equal(p.state.xp,30);assert.equal(p.state.progress.c1.due,'2026-10-25');
  p.enroll(event({id:'c1',delay:7}));assert.equal(p.state.assessments.length,1);
  h.day('2026-10-25');p.refresh();assert.equal(h.D.duePoints(p.state,'2026-10-25').includes('c1'),false);
  p.assess(event({id:'retention-1'}));assert.equal(p.data.tab,'study');assert.notEqual(p.state.session.kind,'assessment','未到期不启动检验');
  h.day('2026-10-29');p.assess(event({id:'retention-1'}));assert.deepEqual(Array.from(p.data.criteria),[]);
  recall(h,'延迟一周后的独立回忆');assert.equal(p.state.session.stage,'assess-grade');p.grade(event({score:2}));assert.equal(p.data.summary.clean,1);assert.equal(p.data.summary.correct,1);
  p.exportRecord();assert.equal(JSON.parse(h.clipboard()).state.assessments[0].tasks[0].clean,true);
  const restored=h.D.restore(h.saved());assert.equal(restored.xp,30);assert.equal(restored.assessments[0].tasks[0].score,2);
});
test('小程序适配器：提示不算独立正确，存储失败不伪造进度',()=>{
  const h=nativeHarness(),p=h.page;p.lesson(event({id:1}));p.begin();p.hint();recall(h);p.answer(event({index:h.D.currentQuestion(p.state).answer}));p.grade(event({score:2}));assert.equal(p.state.session.feedback.graded,false);
  const old=p.state;h.fail(true);p.input({...event({field:'correctionDraft'}),detail:{value:'纠错'}});assert.equal(p.state,old);assert.match(p.data.notice,/保存失败/);
});
test('小程序适配器：三关全流程、重开续学、28 天逾期与额外接触均剔除',()=>{
  const h=nativeHarness(),p=h.page;
  for(let id=1;id<=3;id++){p.lesson(event({id}));p.begin();for(let i=0;i<3;i++)pass(h);}
  assert.equal(p.state.xp,60);assert.equal(p.state.completed.length,3);
  p.enroll(event({id:'c1',delay:28}));p.enroll(event({id:'c2',delay:7}));p.exposure(event({id:'c2'}));
  h.day('2026-10-28');p.assess(event({id:'retention-2'}));recall(h);p.grade(event({score:2}));assert.equal(p.data.summary.clean,0);
  h.day('2026-11-19');p.assess(event({id:'retention-1'}));recall(h);p.onLoad();p.navigate(event({tab:'study'}));assert.equal(p.state.session.stage,'assess-grade');p.grade(event({score:2}));
  assert.equal(p.data.summary.tested,2);assert.equal(p.data.summary.clean,0);assert.equal(p.state.assessments[0].tasks[0].actualDelay,29);
});
test('CI 上传先显式确认；dry-run 不读取私钥、不连接微信且不泄露配置',()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'zk-release-test-'));try{
    for(const file of ['scripts','miniprogram','domain.js','content.js','package.json'])fs.cpSync(path.join(root,file),path.join(temp,file),{recursive:true});
    fs.writeFileSync(path.join(temp,'.env'),'WECHAT_APP_ID=wx0000000000000000\nWECHAT_UPLOAD_PRIVATE_KEY=CANARY_NOT_A_REAL_KEY\n',{mode:0o600});
    const args=['scripts/wechat.mjs','upload','--version','0.1.0','--desc','test'];
    const blocked=spawnSync(process.execPath,args,{cwd:temp,encoding:'utf8'});assert.equal(blocked.status,1);assert.match(blocked.stderr,/confirm-upload/);assert.equal(fs.existsSync(path.join(temp,'dist')),false);
    const dry=spawnSync(process.execPath,[...args,'--confirm-upload','--dry-run'],{cwd:temp,encoding:'utf8'});assert.equal(dry.status,0);assert.match(dry.stdout,/未连接微信、未上传/);assert.equal((dry.stdout+dry.stderr).includes('CANARY'),false);
    assert.equal(checkArtifact(path.join(temp,'dist/wechat')),12);
    const preview=spawnSync(process.execPath,['scripts/wechat.mjs','preview','--dry-run'],{cwd:temp,encoding:'utf8'});assert.equal(preview.status,0);assert.equal(fs.existsSync(path.join(temp,'dist/wechat/preview.jpg')),false);
  }finally{fs.rmSync(temp,{recursive:true,force:true});}
});
