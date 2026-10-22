import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateContent,contentHash,digest,approveContent,extractQuote} from '../pilot/content-contract.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)),sourceFile=path.join(root,'content/pilot-source.json'),draftFile=path.join(root,'content/pilot-draft.json');
const columns=['id','revision','purpose','prompt','options','answer','reasonPrompt','reasons','reasonAnswer','explanation','sourceId'];
export function candidateFile(base=root){const imported=path.join(base,'private/pilot/imported-draft.json');return fs.existsSync(imported)?imported:path.join(base,'content/pilot-draft.json');}
export function writeItemsCSV(items){return [columns,...items.map(q=>columns.map(k=>typeof q[k]==='object'?JSON.stringify(q[k]):String(q[k])))].map(row=>row.map(x=>'"'+x.replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n';}
export function readItemsCSV(text){
 const rows=[];let row=[],value='',quoted=false;
 for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}else if(ch===','&&!quoted){row.push(value);value='';}else if(ch==='\n'&&!quoted){row.push(value.replace(/\r$/,''));rows.push(row);row=[];value='';}else value+=ch;}
 if(quoted)throw Error('CSV_UNCLOSED_QUOTE');if(value||row.length){row.push(value.replace(/\r$/,''));rows.push(row);}
 if(JSON.stringify(rows.shift())!==JSON.stringify(columns))throw Error('CSV_HEADER');
 return rows.filter(r=>r.some(Boolean)).map((r,i)=>{
  if(r.length!==columns.length)throw Error('CSV_COLUMN_COUNT row '+(i+2));
  const q=Object.fromEntries(columns.map((k,j)=>[k,r[j]]));
  if(Object.values(q).some(x=>/^[\t\r\n ]*[=+@-]/.test(x)))throw Error('CSV_FORMULA row '+(i+2));
  try{q.revision=Number(q.revision);q.options=JSON.parse(q.options);q.reasons=JSON.parse(q.reasons);}catch{throw Error('CSV_JSON row '+(i+2));}return q;
 });
}
export async function fetchOfficial(){
 const source=JSON.parse(fs.readFileSync(sourceFile));const u=new URL(source.url);if(u.protocol!=='https:'||u.hostname!=='www.samr.gov.cn')throw Error('SOURCE_NOT_ENABLED');
 const response=await fetch(source.url,{redirect:'error',signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error('SOURCE_HTTP_'+response.status);
 const raw=Buffer.from(await response.arrayBuffer());if(raw.length>2000000)throw Error('SOURCE_LIMIT');
 const quote=extractQuote(raw);const dir=path.join(root,'private/pilot');fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'source.html'),raw);
 const extraction={...source,retrievedAt:new Date().toISOString(),rawSha256:digest(raw),quote,quoteSha256:digest(quote)};
 fs.writeFileSync(path.join(dir,'source-'+extraction.rawSha256+'.html'),raw);
 fs.writeFileSync(path.join(dir,'extraction.json'),JSON.stringify(extraction,null,2));return extraction;
}
async function main(){
 const cmd=process.argv[2]||'validate',arg=process.argv[3],out=path.join(root,'private/pilot');fs.mkdirSync(out,{recursive:true});
 if(cmd==='fetch'){const s=await fetchOfficial();console.log(JSON.stringify({source:s.url,quote:s.quote,quoteSha256:s.quoteSha256,rawSha256:s.rawSha256}));return;}
 let c=JSON.parse(fs.readFileSync(cmd==='validate'&&arg?path.resolve(arg):candidateFile()));
 if(cmd==='prompt'){console.log('依据以下官方原文生成结构化教学草稿。不得虚构官方答案，不得超出第34条一般规则；输出参照content/pilot-draft.json格式，必须保留来源引用，标ai_draft，禁止自行审核。\n'+JSON.stringify(c.source,null,2));return;}
 if(cmd==='export-csv'){const dir=arg?path.resolve(arg):path.join(out,'workbook');fs.mkdirSync(dir,{recursive:true});const {items,...meta}=c;fs.writeFileSync(path.join(dir,'content.json'),JSON.stringify(meta,null,2));fs.writeFileSync(path.join(dir,'items.csv'),writeItemsCSV(items));console.log('已导出结构化CSV与内容元数据：'+dir);return;}
 if(cmd==='import'){
  if(!arg)throw Error('需要导入JSON文件或CSV目录');const target=path.resolve(arg);
  c=fs.statSync(target).isDirectory()?{...JSON.parse(fs.readFileSync(path.join(target,'content.json'))),items:readItemsCSV(fs.readFileSync(path.join(target,'items.csv'),'utf8'))}:JSON.parse(fs.readFileSync(target));
  const errors=validateContent(c);if(errors.length){console.log(JSON.stringify(errors,null,2));process.exitCode=1;return;}
  fs.writeFileSync(path.join(out,'imported-draft.json'),JSON.stringify(c,null,2));console.log('已校验并导入待审核区；未覆盖已发布版本。');return;
 }
 if(cmd==='validate'){
  const errors=validateContent(c);
  const result={hash:contentHash(c),items:c.items.length,errors};fs.writeFileSync(path.join(out,'validation.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));if(errors.length)process.exitCode=1;return;
 }
 if(cmd==='receipt'){
  fs.writeFileSync(path.join(out,'generation-receipt.json'),JSON.stringify({producer:c.generation,inputHash:c.source.quoteSha256,outputHash:contentHash(c),generatedContent:'content/pilot-draft.json',note:'由本次会话实际AI生成；没有伪造独立API请求或token用量'},null,2));console.log('已保存AI来源与输出指纹。');return;
 }
 if(cmd==='review'){
  const get=k=>{const i=process.argv.indexOf(k);return i<0?null:process.argv[i+1];};
  if(!process.argv.includes('--confirm-internal-review'))throw Error('须本人检查原文和全部草稿，再传 --hash 与 --reviewer 及 --confirm-internal-review；也可打开本地/admin页面。');
  const publication=path.join(out,'runtime/published.json');const previous=fs.existsSync(publication)?JSON.parse(fs.readFileSync(publication)).content:null;
  const receipt=approveContent(c,get('--hash'),get('--reviewer'),previous);fs.mkdirSync(path.join(out,'runtime'),{recursive:true});fs.writeFileSync(path.join(out,'runtime/published.json'),JSON.stringify({content:c,receipt},null,2),{mode:0o600});console.log('本人确认后已发布本机内部试用版本，未对外发布。');return;
 }
 throw Error('支持fetch/prompt/validate/export-csv/import/receipt/review');
}
if(process.argv[1]&&fs.realpathSync(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exitCode=1;});
