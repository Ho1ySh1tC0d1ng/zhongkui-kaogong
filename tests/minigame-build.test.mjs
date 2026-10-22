import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {buildGame,checkGame} from '../scripts/minigame.mjs';
test('小游戏产物是真实game入口，云构建不携带本机身份、答案与凭据',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zk-game-'));
 try{
  buildGame({WECHAT_APP_ID:'wx1234567890abcdef',CLOUDBASE_ENV_ID:'test-env'}, {output:dir});
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'project.config.json'))).compileType,'game');
  assert.ok(fs.existsSync(path.join(dir,'game/game.js')));assert.ok(fs.existsSync(path.join(dir,'game/game.json')));
  assert.equal(checkGame(dir),true);
  fs.writeFileSync(path.join(dir,'game/leaked.json'),'{"answer":"secret"}');
  assert.throws(()=>checkGame(dir),/UNEXPECTED_FILE/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
