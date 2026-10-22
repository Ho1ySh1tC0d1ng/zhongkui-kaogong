import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {parseEnv} from 'node:util';
import {spawnSync} from 'node:child_process';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const output=path.join(root,'dist/wechat');
const template='# 微信公众平台填写；不要填写微信密码、验证码或 AppSecret。\nWECHAT_APP_ID=\n# 可选：独立的小程序测试号\nWECHAT_TEST_APP_ID=\n# 可选：微信开发者工具 CLI 的绝对路径\nWECHAT_DEVTOOLS_CLI=\n# 可选：仅使用 CI 预览/上传时填写；双引号内用 \\n 表示 PEM 换行\nWECHAT_UPLOAD_PRIVATE_KEY=\n';
export function readConfig(base=root){
  const file=path.join(base,'.env');
  return fs.existsSync(file)?parseEnv(fs.readFileSync(file,'utf8')):{};
}
export function requireAppId(config,key='WECHAT_APP_ID'){if(!/^wx[0-9a-f]{16}$/.test(config[key]||''))throw Error('请在项目根目录 .env 填写有效的 '+key+'。');}
export function toCommonJS(source){
  const names=[...source.matchAll(/export (?:const|function) (\w+)/g)].map(m=>m[1]);
  const body=source.replace(/^import \{([^}]+)\} from '(\.\/\w+\.js)';/gm,'const {$1}=require(\'$2\');').replace(/export (?=(?:const|function) )/g,'');
  if(/\b(?:import|export)\s/.test(body))throw Error('共享模块出现未支持的模块语法，请更新构建器。');
  const result=body+'\nmodule.exports={'+names.join(',')+'};\n';
  new Function('require','module',result);
  return result;
}
export function build(config,{demo=false,testAccount=false}={}){
  if(demo&&testAccount)throw Error('离线包与测试号构建不能同时使用。');
  const output=path.join(root,testAccount?'dist/wechat-test':'dist/wechat');
  const appid=testAccount?config.WECHAT_TEST_APP_ID:config.WECHAT_APP_ID;
  if(!demo)requireAppId(config,testAccount?'WECHAT_TEST_APP_ID':'WECHAT_APP_ID');
  fs.mkdirSync(output,{recursive:true});
  fs.rmSync(path.join(output,'preview.jpg'),{force:true});
  // Only this owned generated tree is replaced. Never copy the project root or .env.
  fs.rmSync(path.join(output,'miniprogram'),{recursive:true,force:true});
  fs.cpSync(path.join(root,'miniprogram'),path.join(output,'miniprogram'),{recursive:true});
  fs.mkdirSync(path.join(output,'miniprogram/shared'),{recursive:true});
  for(const file of ['domain.js','content.js','click_domain.js','click_content.js'])fs.writeFileSync(path.join(output,'miniprogram/shared',file),toCommonJS(fs.readFileSync(path.join(root,file),'utf8')));
  fs.writeFileSync(path.join(output,'project.config.json'),JSON.stringify({description:'钟馗考公 · 主动回忆与间隔复习',projectname:testAccount?'zhongkui-kaogong-test':'zhongkui-kaogong',compileType:'miniprogram',miniprogramRoot:'miniprogram/',appid:demo?'':appid,setting:{urlCheck:!testAccount,es6:true,enhance:true,minified:true,minifyWXML:true,minifyWXSS:true}},null,2));
  fs.writeFileSync(path.join(output,'BUILD.json'),JSON.stringify({mode:demo?'offline-check':testAccount?'test-account':'release-candidate',createdAt:new Date().toISOString(),version:JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).version},null,2));
  return output;
}
export function checkArtifact(directory=output){
  const all=[];function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(dir===directory&&['project.private.config.json','preview.jpg'].includes(e.name))continue;if(e.isDirectory())walk(p);else all.push(p);}}walk(directory);
  for(const file of all){
    const rel=path.relative(directory,file);
    if(!/^(project\.config\.json|BUILD\.json|miniprogram\/(app\.(js|json|wxss)|sitemap\.json|shared\/(domain|content|click_domain|click_content)\.js|pages\/(index\/index|pilot\/pilot)\.(js|json|wxml|wxss)|assets\/zhongkui\.svg))$/.test(rel))throw Error('产物含未授权文件：'+rel);
    if(file.endsWith('.json'))JSON.parse(fs.readFileSync(file,'utf8'));
    if(file.endsWith('.js'))new Function('require','module','App','Page','wx',fs.readFileSync(file,'utf8'));
    if(/-----BEGIN .*PRIVATE KEY-----/.test(fs.readFileSync(file,'utf8')))throw Error('产物检测到私钥，停止。');
  }
  const app=JSON.parse(fs.readFileSync(path.join(directory,'miniprogram/app.json'),'utf8'));
  for(const page of app.pages)for(const ext of ['js','json','wxml','wxss'])if(!fs.existsSync(path.join(directory,'miniprogram',page+'.'+ext)))throw Error('页面文件缺失。');
  return all.length;
}
function cliPath(c){return [c.WECHAT_DEVTOOLS_CLI,'/Applications/wechatwebdevtools.app/Contents/MacOS/cli','/Applications/微信开发者工具.app/Contents/MacOS/cli'].filter(Boolean).find(p=>fs.existsSync(p));}
async function main(){
  const command=process.argv[2]||'doctor',demo=process.argv.includes('--demo');
  if(command==='init'){
    if(!fs.existsSync(path.join(root,'.env')))fs.writeFileSync(path.join(root,'.env'),template,{mode:0o600,flag:'wx'});
    fs.chmodSync(path.join(root,'.env'),0o600);
    console.log('.env 已就绪（保留已有内容，权限 0600）。');return;
  }
  const config=readConfig(),testAccount=process.argv.includes('--test-account');
  if(testAccount&&!['build','check'].includes(command))throw Error('--test-account 仅可用于 build/check，测试工程不可走正式上传命令。');
  if(command==='doctor'){
    const valid=/^wx[0-9a-f]{16}$/.test(config.WECHAT_APP_ID||'');
    const ignored=spawnSync('git',['check-ignore','--quiet','.env'],{cwd:root}).status===0;
    console.log(JSON.stringify({envExists:fs.existsSync(path.join(root,'.env')),envIgnored:ignored,appIdConfigured:valid,devtoolsAvailable:Boolean(cliPath(config)),ciPrivateKeyConfigured:Boolean(config.WECHAT_UPLOAD_PRIVATE_KEY),next:valid?'构建并使用开发者工具真机预览':'登录微信公众平台，获取小程序 AppID 后填入 .env'},null,2));
    if(!ignored)process.exitCode=1;return;
  }
  if(command==='build'){const directory=build(config,{demo,testAccount});console.log('已构建 '+(testAccount?'dist/wechat-test（测试号，不可正式发布）':'dist/wechat')+'；'+(demo?'离线检查包，不可上传。':'待开发者工具编译与真机验证。'));console.log('产物检查通过：'+checkArtifact(directory)+' 个文件。');return;}
  if(command==='check'){console.log('产物检查通过：'+checkArtifact(testAccount?path.join(root,'dist/wechat-test'):output)+' 个文件。');return;}
  if(command==='open'){
    requireAppId(config);const cli=cliPath(config);if(!cli)throw Error('未发现微信开发者工具，请从官方页面安装并填写 WECHAT_DEVTOOLS_CLI。');
    build(config);checkArtifact();const r=spawnSync(cli,['open','--project',output],{stdio:'inherit'});if(r.status!==0)throw Error('开发者工具打开失败，请检查工具登录与安全设置。');return;
  }
  if(['preview','upload'].includes(command)){
    requireAppId(config);
    const value=name=>{const i=process.argv.indexOf(name);return i>=0?process.argv[i+1]:null;};
    const version=value('--version'),desc=value('--desc');
    if(command==='upload'&&(!version||!/^\d+\.\d+\.\d+$/.test(version)||!desc||desc.startsWith('--')))throw Error('上传必须填写 --version x.y.z 和 --desc "本次变更"。');
    if(command==='upload'&&!process.argv.includes('--confirm-upload'))throw Error('上传开发版需显式传入 --confirm-upload；此命令不提交审核或正式发布。');
    build(config);checkArtifact();
    if(process.argv.includes('--dry-run')){console.log('参数与产物检查通过；未连接微信、未上传。');return;}
    const pem=(config.WECHAT_UPLOAD_PRIVATE_KEY||'').replace(/\\n/g,'\n');
    if(!/^-----BEGIN (RSA )?PRIVATE KEY-----[\s\S]+-----END (RSA )?PRIVATE KEY-----\s*$/.test(pem))throw Error('CI 需要在 .env 填写 WECHAT_UPLOAD_PRIVATE_KEY，并在平台配置上传 IP 白名单。');
    let ci;try{const mod=await import('miniprogram-ci');ci=mod.default||mod;}catch{throw Error('尚未安装可选 miniprogram-ci；按发布文档安装后重试。');}
    const temp=fs.mkdtempSync(path.join(os.tmpdir(),'zhongkui-ci-'));
    try{
      const key=path.join(temp,'upload.key');fs.writeFileSync(key,pem,{mode:0o600});
      const project=new ci.Project({appid:config.WECHAT_APP_ID,type:'miniProgram',projectPath:output,privateKeyPath:key,ignores:['BUILD.json']});
      if(command==='preview')await ci.preview({project,desc:'本地真机验收',setting:{useProjectConfig:true},qrcodeFormat:'image',qrcodeOutputDest:path.join(output,'preview.jpg'),onProgressUpdate:()=>{}});
      else await ci.upload({project,version,desc,setting:{useProjectConfig:true},onProgressUpdate:()=>{}});
      console.log(command==='preview'?'预览二维码已生成：dist/wechat/preview.jpg':'开发版上传完成；仍需在公众平台设置体验版、提交审核并正式发布。');
    }catch{throw Error('微信 CI 操作失败。请在本机检查权限、IP 白名单和平台状态；日志不输出凭据。');}
    finally{fs.rmSync(temp,{recursive:true,force:true});}return;
  }
  throw Error('未知命令。可用：init / doctor / build [--demo] / check / open / preview / upload');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exitCode=1;});
