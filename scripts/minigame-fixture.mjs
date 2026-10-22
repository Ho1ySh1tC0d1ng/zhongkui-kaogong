import fs from 'node:fs';import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from '../exams/service.mjs';
import {sources} from '../exams/content.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const at=process.argv.indexOf('--directory'),dir=at<0?null:process.argv[at+1];
if(!process.argv.includes('--isolated-test')||!dir||!path.isAbsolute(dir)||fs.existsSync(path.join(dir,'store.json')))throw Error('Provide --isolated-test --directory <new absolute fixture directory>. Never use the real review store.');
fs.mkdirSync(dir,{recursive:true,mode:0o700});
const control=path.join(dir,'day.txt');fs.writeFileSync(control,'2026-10-22',{mode:0o600});
const content=JSON.parse(fs.readFileSync(path.join(root,'content/exams-v2/chapter-draft.json')));
const app=createServer({directory:dir,content,registry:sources(path.join(root,'private/exams-v2/sources')),allowLocalIdentity:true,clock:()=>fs.readFileSync(control,'utf8').trim()});
app.listen(8783,'127.0.0.1',async()=>{
 // Approve only this isolated test copy. The real operator store and draft stay pending.
 const base='http://127.0.0.1:8783';const info=await(await fetch(base+'/admin/data')).json();
 const res=await fetch(base+'/admin/approve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nonce:info.nonce,hash:info.hash,confirmed:true})});
 if(!res.ok){console.error('FIXTURE_SETUP_FAILED');app.close();process.exitCode=1;return;}
 console.log('L1 isolated fixture ready on 127.0.0.1:8783. Date is a controlled fixture, not a retention study.');
});
