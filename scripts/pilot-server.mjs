import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createPilotServer} from '../pilot/service.mjs';
import {candidateFile} from './content-pilot.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
if(!process.argv.includes('--local'))throw Error('本竖切仅支持显式 --local 联调；尚未接入正式微信身份与云服务。');
const server=await createPilotServer({directory:path.join(root,'private/pilot/runtime'),content:JSON.parse(fs.readFileSync(candidateFile(root))),allowLocalIdentity:true});
server.listen(8781,'127.0.0.1',()=>console.log('本机联调服务 http://127.0.0.1:8781/admin（非微信正式身份，非公网发布）'));
