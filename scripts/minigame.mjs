import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readConfig,requireAppId} from './wechat.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const defaultOutput=path.join(root,'dist/minigame');
const files=['game.js','game.json','runtime/app.js','runtime/transport.js','runtime/pomodoro.js','ui/scroll-sheet.js','ui/hit-regions.js','scenes/pages.js'];
export function buildGame(config,{output=defaultOutput,localTest=false}={}){
 requireAppId(config);
 if(!localTest&&!config.CLOUDBASE_ENV_ID)throw Error('CLOUD_ENV_REQUIRED');
 fs.mkdirSync(output,{recursive:true});
 fs.rmSync(path.join(output,'game'),{recursive:true,force:true});
 for(const file of files){const dest=path.join(output,'game',file);fs.mkdirSync(path.dirname(dest),{recursive:true});if(!localTest&&file==='runtime/app.js')fs.writeFileSync(dest,fs.readFileSync(path.join(root,'minigame',file),'utf8').split('\n').filter(line=>!line.includes('DEVELOPMENT_SNAPSHOT')).join('\n'));else fs.copyFileSync(path.join(root,'minigame',file),dest);}
 fs.mkdirSync(path.join(output,'game/assets'),{recursive:true});fs.copyFileSync(path.join(root,'assets/brand/zhongkui-avatar-144.png'),path.join(output,'game/assets/zhongkui.png'));
 fs.writeFileSync(path.join(output,'game/runtime/config.js'),'module.exports='+JSON.stringify({mode:localTest?'LOCAL_FIXTURE':'CLOUD',environment:config.CLOUDBASE_ENV_ID||'',functionName:'zkExamV2',...(localTest?{baseURL:'http://127.0.0.1:8783'}:{})})+';\n');
 fs.writeFileSync(path.join(output,'project.config.json'),JSON.stringify({projectname:'zhongkui-exams-game',description:'钟馗考试 · 国风研习与夜巡',compileType:'game',miniprogramRoot:'game/',appid:config.WECHAT_APP_ID,setting:{es6:true,minified:true,urlCheck:!localTest}},null,2));
 fs.writeFileSync(path.join(output,'BUILD.json'),JSON.stringify({platform:'minigame',mode:localTest?'LOCAL_FIXTURE':'CLOUD',createdAt:new Date().toISOString()}));
 checkGame(output);return output;
}
export function checkGame(output=defaultOutput){
 const project=JSON.parse(fs.readFileSync(path.join(output,'project.config.json')));
 if(project.compileType!=='game'||project.miniprogramRoot!=='game/')throw Error('WRONG_RUNTIME');
 const allowed=new Set(['project.config.json','BUILD.json',...files.map(f=>'game/'+f),'game/runtime/config.js','game/assets/zhongkui.png']);
 const walk=d=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name),rel=path.relative(output,p);if(['project.private.config.json'].includes(rel))continue;if(e.isDirectory())walk(p);else{
  if(!allowed.has(rel))throw Error('UNEXPECTED_FILE '+rel);
  allowed.delete(rel);
  if(rel.endsWith('.js')){const s=fs.readFileSync(p,'utf8');new Function('require','module','wx','GameGlobal',s);if(/node:|WECHAT_UPLOAD_PRIVATE_KEY|AppSecret|correctAnswer|reasonAnswer|chapter-draft|require\(['"](?:fs|crypto|http|path)['"]\)/.test(s))throw Error('CLIENT_BOUNDARY '+rel);}
  if(rel.endsWith('.json'))JSON.parse(fs.readFileSync(p,'utf8'));
 }}};walk(output);if(allowed.size)throw Error('MISSING_FILE '+[...allowed].join(','));
 const cfg=fs.readFileSync(path.join(output,'game/runtime/config.js'),'utf8');
 const meta=JSON.parse(fs.readFileSync(path.join(output,'BUILD.json')));
 if(meta.mode!=='LOCAL_FIXTURE'&&fs.readFileSync(path.join(output,'game/runtime/app.js'),'utf8').includes('zk-exams-v2:ui-snapshot'))throw Error('DEBUG_IN_CLOUD');
 if(meta.mode!=='LOCAL_FIXTURE'&&/127\.0\.0\.1|LOCAL_FIXTURE/.test(cfg))throw Error('LOCAL_IDENTITY_IN_CLOUD');
 return true;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const op=process.argv[2];if(op==='build'){buildGame(readConfig(),{localTest:process.argv.includes('--local-test')});console.log('小游戏构建及边界检查通过：dist/minigame');}else if(op==='check'){checkGame();console.log('小游戏产物检查通过');}else throw Error('用法：build [--local-test] / check');}catch(e){console.error(e.message);process.exitCode=1;}
}
