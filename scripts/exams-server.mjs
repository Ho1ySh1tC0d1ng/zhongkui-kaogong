import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {createServer} from '../exams/service.mjs';import {sources} from '../exams/content.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
if(!process.argv.includes('--local'))throw Error('仅允许显式 --local 测试身份模式；云身份尚未绑定。');
const content=JSON.parse(fs.readFileSync(path.join(root,'content/exams-v2/chapter-draft.json'))),registry=sources(path.join(root,'private/exams-v2/sources'));
const app=createServer({directory:path.join(root,'private/exams-v2/runtime'),content,registry,allowLocalIdentity:true});app.listen(8782,'127.0.0.1',()=>console.log('钟馗考试 L1: http://127.0.0.1:8782/admin（真实草稿待审核，云与支付/广告未启用）'));
