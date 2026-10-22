import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));const temp=fs.mkdtempSync(path.join(os.tmpdir(),'zk-exams-mutants-'));
const tests=fs.readdirSync(path.join(root,'tests')).filter(x=>/^exams-.*\.test\.mjs$/.test(x));
const cases=[
 ['account.mjs','绕过教学必答判断',"if(!exercise||!exercise.options.some(o=>o.id===input.choice))","if(false)"],
 ['account.mjs','错误对比仍进入渐隐',"if(!passed)break;t.teachingEvidence","if(false)break;t.teachingEvidence"],
 ['account.mjs','同日修复伪造独立赏金',"r.qualified=r.qualified&&r.independent;","r.qualified=r.qualified;"],
 ['review.mjs','slot不含题目谱系',"slots[q.id]=key+':'+q.lineage;","slots[q.id]=key;"],
 ['review.mjs','逐题重复推进周期','for(const key of new Set(Object.values(b.cycleKeys)))','for(const key of Object.values(b.cycleKeys))'],
 ['review.mjs','任意正确覆盖周期错误','rs.every(r=>r.qualified)','rs.some(r=>r.qualified)'],
 ['review.mjs','题组失败污染其他概念','rs.every(r=>r.qualified)&&c.eligible','rs.every(r=>r.qualified)&&c.eligible&&results.every(r=>r.qualified)'],
 ['review.mjs','基础奖错误乘倍率',"b.base,'review-base'","b.base*b.multiplier,'review-base'"],
 ['review.mjs','排序误用集合判定',"q.kind==='order'?JSON.stringify(a.answer)===JSON.stringify(x):equal(a.answer,x)",'equal(a.answer,x)'],
 ['review.mjs','忽略辅助','assisted:Boolean(a.assisted),qualified:passed&&!a.assisted','assisted:false,qualified:passed'],
 ['review.mjs','忽略必填依据',"q.policy==='answer_and_reason'&&a.reason===undefined","false"],
 ['review.mjs','全局强制双项',"q.policy!=='answer_and_reason'||equal(a.reason,q.reasonAnswer)","a.reason!==undefined&&equal(a.reason,q.reasonAnswer)"],
 ['review.mjs','同日曝光仍算独立','r.qualified=r.qualified&&s.cycles[b.cycleKeys[q.id]].eligible','r.qualified=r.qualified'],
 ['review.mjs','重复回放再发奖',"if(b.status==='ACCEPTED')return s;","if(false)return s;"],
 ['review.mjs','设备抢占旁路',"if(b.device!==device)throw Error('DEVICE_TAKEN_OVER');","if(false)throw Error('DEVICE_TAKEN_OVER');"],
 ['content.mjs','来源门禁旁路',"if(!source||['id','url','issuer','locator','rawHash','quote'].some(k=>source[k]!==c.source?.[k]))","if(false)"],
 ['content.mjs','未请求即泄漏提示','steps,explanation,hint,...v','steps,explanation,...v'],
 ['content.mjs','题干版本检查遗漏','const {revision,...v}=q;','const {revision,prompt,...v}=q;'],
 ['account.mjs','提示标记信任客户端','assisted:Boolean(t.assisted[q.id])','assisted:false'],
 ['account.mjs','跳过盲盒扣币','s.balance-=10;','s.balance-=0;'],
 ['account.mjs','跳过心愿保底','if(a.pity>=4&&a.wish)','if(false)'],
 ['account.mjs','退款误撤其他权益','Object.values(s.orders).some(x=>x.active)','Object.values(s.orders).every(x=>x.active)'],
 ['account.mjs','补录考试日不升级',"if(s.fortunes[input.day])s.fortunes[input.day].rank='大吉';","if(false)s.fortunes[input.day].rank='大吉';"],
 ['service.mjs','旧回执回滚当前投影','receipt:old,view:view(a.state,c,ctx)','receipt:old,view:view(createAccount(),c,ctx)'],
 ['service.mjs','漏掉存储故障门禁','function commit(next){beforeCommit();','function commit(next){'],
];
const results=[];let failed=false;
try{
 fs.cpSync(path.join(root,'exams'),path.join(temp,'exams'),{recursive:true});fs.cpSync(path.join(root,'content/exams-v2'),path.join(temp,'content/exams-v2'),{recursive:true});fs.mkdirSync(path.join(temp,'tests'));for(const t of tests)fs.copyFileSync(path.join(root,'tests',t),path.join(temp,'tests',t));fs.writeFileSync(path.join(temp,'package.json'),'{"type":"module"}');
 const run=()=>spawnSync(process.execPath,['--test',...tests.map(t=>'tests/'+t)],{cwd:temp,encoding:'utf8',timeout:15000});
 const baseline=run();if(baseline.status!==0)throw Error('BASELINE_FAILED '+baseline.stdout+baseline.stderr);
 for(const [file,name,from,to] of cases){const dest=path.join(temp,'exams',file),original=fs.readFileSync(dest,'utf8');if(!original.includes(from))throw Error('MUTATION_TARGET_MISSING '+name);fs.writeFileSync(dest,original.replace(from,to));const r=run();fs.writeFileSync(dest,original);const killed=r.status!==0&&!r.error&&!/SyntaxError:|ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND/.test(r.stdout+r.stderr);results.push({name,killed,exit:r.status});console.log((killed?'KILLED ':'SURVIVED ')+name);if(!killed)failed=true;}
 fs.mkdirSync(path.join(root,'dist/exams-evidence'),{recursive:true});fs.writeFileSync(path.join(root,'dist/exams-evidence/mutations.json'),JSON.stringify({baseline:'passed',total:results.length,killed:results.filter(r=>r.killed).length,results},null,2));if(failed)process.exitCode=1;
}finally{fs.rmSync(temp,{recursive:true,force:true});}
