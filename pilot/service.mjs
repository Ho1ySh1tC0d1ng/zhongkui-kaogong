import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {validateContent,contentHash,approveContent,assertApproved,digest,semanticHash} from './content-contract.mjs';
import {initialState,transition,view,dayAt} from './learning.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const clone=x=>JSON.parse(JSON.stringify(x));
const escape=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
async function atomic(file,data){const temp=file+'.'+randomBytes(6).toString('hex')+'.tmp';try{await fs.writeFile(temp,JSON.stringify(data,null,2),{mode:0o600,flag:'wx'});await fs.rename(temp,file);}finally{await fs.rm(temp,{force:true});}}

export async function createPilotServer({directory,content,clock=()=>new Date(),allowLocalIdentity=false,write=atomic}={}){
 await fs.mkdir(directory,{recursive:true});const dbFile=path.join(directory,'accounts.json'),publication=path.join(directory,'published.json');
 let db={sessions:{},accounts:{}};try{db=JSON.parse(await fs.readFile(dbFile,'utf8'));}catch(e){if(e.code!=='ENOENT')throw Error('STORE_UNREADABLE');}
 let published=null;try{published=JSON.parse(await fs.readFile(publication,'utf8'));assertApproved(published.content,published.receipt);}catch(e){if(e.code!=='ENOENT')throw Error('PUBLICATION_UNREADABLE');}
 const nonce=randomBytes(24).toString('hex');let serial=Promise.resolve();
 function send(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
 async function body(req){let b='';for await(const chunk of req){b+=chunk;if(Buffer.byteLength(b)>1000000)throw Error('BODY_TOO_LARGE');}try{return JSON.parse(b||'{}');}catch{throw Error('SCHEMA_INVALID');}}
 function account(req){const token=(req.headers.authorization||'').replace(/^Bearer /,'');const id=db.sessions[token];if(!id)throw Error('AUTH_REQUIRED');return id;}
 const server=http.createServer((req,res)=>{
  // Serializes durable mutations: memory is assigned only after atomic storage succeeds.
  const run=async()=>{
   const url=new URL(req.url,'http://localhost');const route=url.pathname;
   if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)throw Error('ORIGIN_REJECTED');
   if(route==='/health')return send(res,200,{mode:allowLocalIdentity?'local-integration-only':'production-unconfigured',day:dayAt(clock()),approved:Boolean(published)});
   if(route==='/admin'&&req.method==='GET'){
    const template=await fs.readFile(path.join(root,'pilot/review.html'),'utf8');res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"});res.end(template);return;
   }
   if(route==='/admin/data'&&req.method==='GET')return send(res,200,{content,hash:contentHash(content),errors:validateContent(content),nonce,approved:published?.receipt.hash===contentHash(content)});
   if(route==='/admin/approve'&&req.method==='POST'){
    const b=await body(req);if(b.nonce!==nonce||b.confirmed!==true)throw Error('REVIEW_REQUIRED');
    const receipt=approveContent(content,b.hash,'本人确认（本地联调）',published?.content);const next={content,receipt};await write(publication,next);published=clone(next);return send(res,200,{approved:true,hash:receipt.hash,scope:'local-only'});
   }
   if(route==='/api/login'&&req.method==='POST'){
    const b=await body(req);if(!allowLocalIdentity||b.mode!=='local')throw Error('WECHAT_AUTH_NOT_CONFIGURED');
    const next=clone(db),token=randomBytes(24).toString('hex');const id='local-pilot';next.sessions[token]=id;
    next.accounts[id]||={state:initialState(),commands:{}};await write(dbFile,next);db=next;return send(res,200,{token,identity:'本机联调账号，非微信正式身份',mode:'local-integration-only'});
   }
   if(route==='/api/state'||route==='/api/command'){
    const id=account(req);if(!published)throw Error('REVIEW_REQUIRED');assertApproved(published.content,published.receipt);
    const c=published.content,a=db.accounts[id];
    if(route==='/api/state'&&req.method==='GET'){
     if(a.state.semanticRevision&&(a.state.semanticRevision!==c.semanticRevision||a.state.semanticHash!==semanticHash(c))){
      const next=clone(db),old=a.state;next.accounts[id].state={...initialState(),revision:old.revision+1,events:old.events,invalidatedEventIds:old.events.map(e=>e.id),semanticRevision:c.semanticRevision,semanticHash:semanticHash(c)};
      await write(dbFile,next);db=next;
     }
     return send(res,200,{...view(c,db.accounts[id].state),serverDay:dayAt(clock()),mode:'local-integration-only'});
    }
    if(route==='/api/command'&&req.method==='POST'){
     const b=await body(req);if(typeof b.key!=='string'||!b.key||b.key.length>96||!Number.isInteger(b.revision)||Object.keys(b).some(k=>!['key','revision','type','optionId'].includes(k)))throw Error('SCHEMA_INVALID');
     const fingerprint=digest(JSON.stringify(b));const prior=a.commands[b.key];
     if(prior){if(prior.semanticRevision!==c.semanticRevision||prior.semanticHash!==semanticHash(c))throw Error('CONTENT_REVISED');if(prior.fingerprint!==fingerprint)throw Error('IDEMPOTENCY_CONFLICT');return send(res,200,prior.response);}
     if(b.revision!==a.state.revision)throw Error('REVISION_CONFLICT');
     const state=transition(c,a.state,{type:b.type,optionId:b.optionId},dayAt(clock()));
     const response={...view(c,state),serverDay:dayAt(clock()),mode:'local-integration-only'};
     const next=clone(db);next.accounts[id]={state,commands:{...a.commands,[b.key]:{fingerprint,response,semanticHash:semanticHash(c),semanticRevision:c.semanticRevision}}};
     await write(dbFile,next);db=next;return send(res,200,response);
    }
   }
   send(res,404,{error:'NOT_FOUND'});
  };
  const operation=serial.then(run);serial=operation.catch(()=>{});
  operation.catch(e=>{
   const known=['AUTH_REQUIRED','REVIEW_REQUIRED','REVIEW_STALE','CONTENT_INVALID','CONTENT_REVISED','CONTENT_VERSION_REQUIRED','SEMANTIC_VERSION_REQUIRED','ITEM_VERSION_REQUIRED','SCHEMA_INVALID','WECHAT_AUTH_NOT_CONFIGURED','ORIGIN_REJECTED','IDEMPOTENCY_CONFLICT','REVISION_CONFLICT','ACTIVE_TASK','NOT_DUE','NO_TASK','INVALID_ACTION','INVALID_OPTION','BODY_TOO_LARGE'];
   const message=known.includes(e.message)?e.message:'SERVICE_OR_STORAGE_FAILURE';send(res,message==='AUTH_REQUIRED'?401:message==='WECHAT_AUTH_NOT_CONFIGURED'?503:message==='SERVICE_OR_STORAGE_FAILURE'?500:409,{error:message});
  });
 });return server;
}
