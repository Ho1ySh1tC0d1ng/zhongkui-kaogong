import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const tests=['tests/pilot-content.test.mjs','tests/pilot-learning.test.mjs','tests/pilot-service.test.mjs','tests/pilot-native.test.mjs','tests/pilot-p1.test.mjs'];
const baseline=spawnSync(process.execPath,['--test',...tests],{cwd:root,encoding:'utf8'});
if(baseline.status!==0)throw Error('BASELINE_FAILED: not counting any mutant as killed');
const mutations=[
 ['M01','pilot/learning.mjs','const qualified=cc&&rc&&!assisted&&!s.assist;','const qualified=(cc||rc)&&!assisted&&!s.assist;'],
 ['M02','pilot/learning.mjs',"qualified&&s.purpose==='review'&&s.eligible&&s.beginDay===day","qualified"],
 ['M03','pilot/learning.mjs','s.eligible&&s.beginDay===day','s.eligible'],
 ['M04','pilot/learning.mjs','p.due=plusDays(day,[1,3,7,14][p.step])','p.due=plusDays(p.firstLearnedDay,[1,3,7,14][p.step])'],
 ['M05','pilot/learning.mjs','if(!qualified||(s.purpose===\'review\'&&s.beginDay!==day))','if(false)'],
 ['M06','pilot/learning.mjs',"else if(s.repair){s.stage='deferred';}","else if(s.repair){open(c,s,'training',day);}"],
 ['M07','pilot/content-contract.mjs',"if(!receipt?.reviewer)throw Error('REVIEW_REQUIRED');","if(!receipt?.reviewer)return;"],
 ['M08','pilot/content-contract.mjs',"if(receipt.hash!==contentHash(content))throw Error('REVIEW_STALE');","if(false)throw Error('REVIEW_STALE');"],
 ['M09','pilot/content-contract.mjs',"if(contentHash(content)!==expectedHash)throw Error('REVIEW_STALE');","if(false)throw Error('REVIEW_STALE');"],
 ['M10','pilot/content-contract.mjs',"if(!list.some(o=>o.id===q[answer]))","if(false)"],
 ['M11','pilot/content-contract.mjs','if(bodies.has(body)&&bodies.get(body)!==q.purpose)','if(false)'],
 ['M12','pilot/service.mjs',"if(prior.fingerprint!==fingerprint)","if(false)"],
 ['M13','pilot/service.mjs',"if(!id)throw Error('AUTH_REQUIRED');","if(!id)return 'local-pilot';"],
 ['M14','pilot/service.mjs',"if(b.revision!==a.state.revision)","if(false)"],
 ['M15','pilot/learning.mjs','!s.probeUsed.includes(q.id)&&',''],
 ['M16','pilot/learning.mjs',"if(['conclusion','reason','feedback'].includes(s.stage))v.options=q.options;","if(q)v.options=q.options;"],
 ['M17','pilot/learning.mjs',"if(['reason','feedback'].includes(s.stage)){v.reasons=q.reasons;","if(q){v.reasons=q.reasons;"],
 ['M18','pilot/service.mjs',"await write(dbFile,next);db=next;return send(res,200,response);","db=next;await write(dbFile,next);return send(res,200,response);"],
 ['M19','pilot/learning.mjs','const qualified=cc&&rc&&!assisted&&!s.assist;','const qualified=cc&&rc&&!assisted;'],
 ['M20','pilot/learning.mjs',"if(s.semanticRevision&&(s.semanticRevision!==c.semanticRevision||!s.semanticHash||s.semanticHash!==semanticHash(c)))throw Error('CONTENT_REVISED');","if(false)throw Error('CONTENT_REVISED');"],
 ['M21','pilot/content-contract.mjs',"if(!s||['id','url','locator','issuer','quote','rawSha256','quoteSha256'].some(k=>s[k]!==trusted[k]))","if(false)"],
 ['M22','pilot/content-contract.mjs','digest(raw)!==snapshot.rawSha256||',''],
 ['M23','pilot/content-contract.mjs','if(next.semanticRevision<previous.semanticRevision||(semanticHash(previous)!==semanticHash(next)&&next.semanticRevision<=previous.semanticRevision))','if(false)'],
 ['M24','pilot/content-contract.mjs','if(old&&(q.revision<old.revision||(fingerprint(itemBody(old))!==fingerprint(itemBody(q))&&q.revision<=old.revision)))','if(false)'],
 ['M25','pilot/learning.mjs','||!s.semanticHash||s.semanticHash!==semanticHash(c)',''],
 ['M26','miniprogram/pages/pilot/pilot.js',"this.save(this.data.v,null);this.pending=null;this.accept(await this.request('/api/state'));","this.accept(await this.request('/api/state'));"],
 ['M27','miniprogram/pages/pilot/pilot.js',"this.accept(await this.request('/api/state'));}}else",'throw e;}}else'],
 ['M28','pilot/service.mjs',"if(prior.semanticRevision!==c.semanticRevision||prior.semanticHash!==semanticHash(c))throw Error('CONTENT_REVISED');",''],
 ['M29','pilot/service.mjs',"'本人确认（本地联调）',published?.content)","'本人确认（本地联调）')"],
];
const results=[];
for(const [id,file,before,after] of mutations){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zk-mutation-'));
 try{
  for(const f of ['package.json','pilot','content','miniprogram/pages/pilot'])fs.cpSync(path.join(root,f),path.join(dir,f),{recursive:true});
  const sourceDir=path.join(root,'private/pilot'),targetSource=path.join(dir,'private/pilot');fs.mkdirSync(targetSource,{recursive:true});const extraction=JSON.parse(fs.readFileSync(path.join(sourceDir,'extraction.json')));for(const name of ['extraction.json','source-'+extraction.rawSha256+'.html'])fs.copyFileSync(path.join(sourceDir,name),path.join(targetSource,name));
  fs.mkdirSync(path.join(dir,'tests'));fs.mkdirSync(path.join(dir,'scripts'));fs.copyFileSync(path.join(root,'scripts/content-pilot.mjs'),path.join(dir,'scripts/content-pilot.mjs'));
  for(const f of tests)fs.copyFileSync(path.join(root,f),path.join(dir,f));
  const filename=path.join(dir,file),text=fs.readFileSync(filename,'utf8');if(!text.includes(before))throw Error('MUTATION_TARGET_MISSING '+id);
  fs.writeFileSync(filename,text.replace(before,after));
  const syntax=spawnSync(process.execPath,['--check',filename],{encoding:'utf8'});if(syntax.status!==0)throw Error('INVALID_MUTANT '+id);
  const run=spawnSync(process.execPath,['--test',...tests],{cwd:dir,encoding:'utf8',timeout:15000});
  const killed=run.status!==0&&!run.error;results.push({id,file,status:run.error?'timeout':killed?'killed':'survived',assertionFailures:(run.stdout||'').split('\n').filter(x=>/^✖|^not ok/.test(x)).slice(0,4)});
  console.log(id+' '+results.at(-1).status);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
fs.mkdirSync(path.join(root,'dist/pilot-evidence'),{recursive:true});
const report={baseline:'passed',mutants:results,killed:results.filter(x=>x.status==='killed').length,total:results.length,scope:'targeted source mutations; not a general coverage percentage'};
fs.writeFileSync(path.join(root,'dist/pilot-evidence/mutations.json'),JSON.stringify(report,null,2));
if(report.killed!==report.total)process.exitCode=1;
