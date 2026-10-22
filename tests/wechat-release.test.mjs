import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {build,checkArtifact,readConfig,requireAppId,toCommonJS} from '../scripts/wechat.mjs';
const root=path.resolve(import.meta.dirname,'..');
const source=file=>fs.readFileSync(path.join(root,file),'utf8');
test('构建隔离个人配置、生成同源逻辑、检查缺失与非法产物',()=>{
  const dir=build({}, {demo:true});assert.equal(checkArtifact(dir),19);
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
test('CI 上传先显式确认；dry-run 不读取私钥、不连接微信且不泄露配置',()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'zk-release-test-'));try{
    for(const file of ['scripts','miniprogram','domain.js','content.js','click_domain.js','click_content.js','package.json'])fs.cpSync(path.join(root,file),path.join(temp,file),{recursive:true});
    fs.writeFileSync(path.join(temp,'.env'),'WECHAT_APP_ID=wx0000000000000000\nWECHAT_UPLOAD_PRIVATE_KEY=CANARY_NOT_A_REAL_KEY\n',{mode:0o600});
    const args=['scripts/wechat.mjs','upload','--version','0.1.0','--desc','test'];
    const blocked=spawnSync(process.execPath,args,{cwd:temp,encoding:'utf8'});assert.equal(blocked.status,1);assert.match(blocked.stderr,/confirm-upload/);assert.equal(fs.existsSync(path.join(temp,'dist')),false);
    const dry=spawnSync(process.execPath,[...args,'--confirm-upload','--dry-run'],{cwd:temp,encoding:'utf8'});assert.equal(dry.status,0);assert.match(dry.stdout,/未连接微信、未上传/);assert.equal((dry.stdout+dry.stderr).includes('CANARY'),false);
    assert.equal(checkArtifact(path.join(temp,'dist/wechat')),19);
    const preview=spawnSync(process.execPath,['scripts/wechat.mjs','preview','--dry-run'],{cwd:temp,encoding:'utf8'});assert.equal(preview.status,0);assert.equal(fs.existsSync(path.join(temp,'dist/wechat/preview.jpg')),false);
  }finally{fs.rmSync(temp,{recursive:true,force:true});}
});
test('测试号独立构建，不覆盖正式 AppID；工具私有配置不进入代码检查集合',()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'zk-test-build-'));try{
    for(const file of ['scripts','miniprogram','domain.js','content.js','click_domain.js','click_content.js','package.json'])fs.cpSync(path.join(root,file),path.join(temp,file),{recursive:true});
    const env='WECHAT_APP_ID=wx0000000000000000\nWECHAT_TEST_APP_ID=wx1111111111111111\n';fs.writeFileSync(path.join(temp,'.env'),env);
    const run=args=>spawnSync(process.execPath,['scripts/wechat.mjs',...args],{cwd:temp,encoding:'utf8'});
    assert.equal(run(['build','--test-account']).status,0);
    const built=path.join(temp,'dist/wechat-test');assert.equal(JSON.parse(fs.readFileSync(path.join(built,'project.config.json'))).appid,'wx1111111111111111');
    assert.equal(JSON.parse(fs.readFileSync(path.join(built,'BUILD.json'))).mode,'test-account');
    assert.equal(fs.existsSync(path.join(temp,'dist/wechat')),false);assert.equal(fs.readFileSync(path.join(temp,'.env'),'utf8'),env);
    fs.writeFileSync(path.join(built,'project.private.config.json'),'{}');assert.equal(run(['check','--test-account']).status,0);
    assert.equal(run(['upload','--test-account','--confirm-upload','--version','0.1.0','--desc','test','--dry-run']).status,1);
    assert.equal(run(['build','--test-account','--demo']).status,1);
  }finally{fs.rmSync(temp,{recursive:true,force:true});}
});
