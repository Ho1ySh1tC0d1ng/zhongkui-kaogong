import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),temp=fs.mkdtempSync(path.join(os.tmpdir(),'zk-game-mutants-'));
const tests=['minigame-build.test.mjs','minigame-transport.test.mjs','minigame-ui.test.mjs'];
const cases=[
 ['minigame/runtime/pomodoro.js','后台继续计时','visible=value','visible=true'],
 ['minigame/runtime/pomodoro.js','休息结束不清ready','elapsed=0;ready=false;last=now()','elapsed=0;ready=true;last=now()'],
 ['minigame/runtime/transport.js','网络未知丢弃原请求',"if(e.definitive||['REVISION_CONFLICT'","if(true||['REVISION_CONFLICT'"],
 ['minigame/runtime/transport.js','重试生成新请求键',"request('command',pending)","request('command',{...pending,key:key()})"],
 ['minigame/runtime/transport.js','存储失败仍发送命令',"wx.setStorageSync(prefix+':outbox',next);pending=next;", "try{wx.setStorageSync(prefix+':outbox',next);}catch{}pending=next;"],
 ['minigame/ui/hit-regions.js','负坐标错误命中','x>=r.x&&','true&&'],
 ['minigame/ui/scroll-sheet.js','长文丢最后一行','result.push(row);}return result','/* lost final row */}return result'],
 ['minigame/scenes/pages.js','题组提前逐题揭晓','if(index<t.items.length-1)','if(false)'],
 ['minigame/runtime/app.js','跳过动画帧提交','requestAnimationFrame(frame);render();connect();','/* frame loop removed */render();connect();'],
 ['scripts/minigame.mjs','云包带调试快照',"line=>!line.includes('DEVELOPMENT_SNAPSHOT')","line=>true"],
];
const results=[];
try{
 for(const dir of ['minigame','scripts','assets/brand'])fs.cpSync(path.join(root,dir),path.join(temp,dir),{recursive:true});
 fs.mkdirSync(path.join(temp,'tests'));for(const f of [...tests,'game-loader.mjs'])fs.copyFileSync(path.join(root,'tests',f),path.join(temp,'tests',f));fs.writeFileSync(path.join(temp,'package.json'),'{"type":"module"}');
 const run=()=>spawnSync(process.execPath,['--test',...tests.map(f=>'tests/'+f)],{cwd:temp,encoding:'utf8',timeout:15000});
 const baseline=run();if(baseline.status!==0)throw Error('BASELINE_FAILED '+baseline.stdout+baseline.stderr);
 for(const [file,name,from,to] of cases){const dest=path.join(temp,file),original=fs.readFileSync(dest,'utf8');if(!original.includes(from))throw Error('MISSING_TARGET '+name);const mutant=original.replace(from,to);if(file.startsWith('minigame/'))new Function('require','module','wx',mutant);fs.writeFileSync(dest,mutant);const r=run();fs.writeFileSync(dest,original);const text=r.stdout+r.stderr;const killed=r.status!==0&&!r.error&&!/SyntaxError:|ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND/.test(text);results.push({name,killed,status:r.status});console.log((killed?'KILLED ':'SURVIVED ')+name);}
 fs.mkdirSync(path.join(root,'dist/exams-evidence'),{recursive:true});fs.writeFileSync(path.join(root,'dist/exams-evidence/minigame-mutations.json'),JSON.stringify({baseline:'passed',total:results.length,killed:results.filter(r=>r.killed).length,results},null,2));if(results.some(r=>!r.killed))process.exitCode=1;
}finally{fs.rmSync(temp,{recursive:true,force:true});}
