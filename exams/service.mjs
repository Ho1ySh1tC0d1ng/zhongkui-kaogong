import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {randomBytes,randomInt} from 'node:crypto';
import {createAccount,command,view} from './account.mjs';
import {hash,validate,approve} from './content.mjs';
export const shanghaiDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function createServer({directory,content,registry,clock=shanghaiDay,allowLocalIdentity=false,beforeCommit=()=>{}}){
 fs.mkdirSync(directory,{recursive:true,mode:0o700});const file=path.join(directory,'store.json');
 let store=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)): {accounts:{},sessions:{},published:null,staging:content,receipts:[]};
 const nonce=randomBytes(24).toString('hex');
 function commit(next){beforeCommit();const temp=file+'.tmp';fs.writeFileSync(temp,JSON.stringify(next),{mode:0o600});fs.renameSync(temp,file);store=next;}
 function current(){if(!store.published||store.published.receipt.hash!==hash(store.published.content))throw Error('REVIEW_REQUIRED');return store.published.content;}
 function context(device){return {day:clock(),device,random:()=>randomInt(0,1000000)/1000000};}
 function learner(req){const token=(req.headers.authorization||'').replace(/^Bearer /,'');const session=store.sessions[token];if(!session)throw Error('UNAUTHENTICATED');return session;}
 async function body(req){let text='';for await(const part of req){text+=part;if(Buffer.byteLength(text)>1024*1024)throw Error('BODY_LIMIT');}try{return JSON.parse(text);}catch{throw Error('BAD_JSON');}}
 return http.createServer(async(req,res)=>{
  const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json;charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
  try{
   // Local-only operator surface. Never treat a learner token as operator authorization.
   const host=req.headers.host||'';if(!/^(127\.0\.0\.1|localhost):\d+$/.test(host))throw Error('FORBIDDEN');
   if(req.headers.origin&&req.headers.origin!=='http://'+host)throw Error('FORBIDDEN');
   const url=new URL(req.url,'http://'+host);
   if(req.method==='GET'&&url.pathname==='/admin'){res.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'});res.end(fs.readFileSync(new URL('./admin.html',import.meta.url)));return;}
   if(req.method==='GET'&&url.pathname==='/admin/data')return send(200,{nonce,hash:hash(store.staging),content:store.staging,errors:validate(store.staging,registry),published:store.published?.receipt||null,diff:store.published?{previousRevision:store.published.content.revision,nextRevision:store.staging.revision,changed:hash(store.staging)!==hash(store.published.content)}:null,issues:Object.values(store.accounts).flatMap(a=>a.state.issues)});
   if(req.method==='POST'&&url.pathname.startsWith('/admin/')){
    const data=await body(req);if(req.headers.authorization||data.nonce!==nonce)throw Error('FORBIDDEN');
    const next=structuredClone(store);
    if(url.pathname==='/admin/import'){
     if(!data.content)throw Error('BAD_JSON');const errors=validate(data.content,registry);if(errors.length)return send(409,{error:'CONTENT_INVALID',errors});next.staging=data.content;commit(next);return send(200,{errors:validate(data.content,registry),hash:hash(data.content)});
    }
    if(url.pathname==='/admin/approve'){
     if(data.confirmed!==true)throw Error('REVIEW_REQUIRED');const receipt=approve(store.staging,{registry,previous:store.published?.content,expectedHash:data.hash,reviewer:'local-operator'});
     next.published={content:structuredClone(store.staging),receipt};next.receipts.push(receipt);
     const pubdir=path.join(directory,'publications');fs.mkdirSync(pubdir,{recursive:true});const dest=path.join(pubdir,receipt.hash+'.json');if(!fs.existsSync(dest))fs.writeFileSync(dest,JSON.stringify(next.published),{flag:'wx',mode:0o600});commit(next);return send(200,{approved:true,receipt});
    }
    if(url.pathname==='/admin/withdraw'){next.published=null;commit(next);return send(200,{withdrawn:true});}
    throw Error('NOT_FOUND');
   }
   if(req.method==='POST'&&url.pathname==='/api/session'){
    if(!allowLocalIdentity)throw Error('CLOUD_IDENTITY_REQUIRED');const c=current(),data=await body(req);if(!/^[\w.-]{1,96}$/.test(data.device||''))throw Error('DEVICE');
    const next=structuredClone(store),token=randomBytes(32).toString('hex');next.accounts.local||={state:createAccount(),commands:{},contentHash:hash(c)};next.sessions[token]={account:'local',device:data.device};commit(next);return send(200,{token,view:view(next.accounts.local.state,c,context(data.device)),identity:'LOCAL_TEST_ONLY'});
   }
   if(url.pathname.startsWith('/api/')){
    const session=learner(req),c=current(),a=store.accounts[session.account],ctx=context(session.device);
    if(req.method==='GET'&&url.pathname==='/api/state')return send(200,{view:view(a.state,c,ctx)});
    if(req.method==='POST'&&url.pathname==='/api/command'){
     const data=await body(req);if(!/^[\w.:-]{1,120}$/.test(data.key||''))throw Error('KEY');
     const old=a.commands[data.key],payload=hash(data.command);
     if(old){if(old.payload!==payload)throw Error('KEY_CONFLICT');return send(200,{replayed:true,receipt:old,view:view(a.state,c,ctx)});}
     if(a.contentHash!==hash(c))throw Error('CONTENT_CHANGED');if(data.revision!==a.state.revision)throw Error('REVISION_CONFLICT');
     const updated=command(a.state,c,data.command,ctx),next=structuredClone(store);next.accounts[session.account].state=updated;const receipt={payload,revision:updated.revision};next.accounts[session.account].commands[data.key]=receipt;
     // One atomic aggregate: results, claims, wallet, inventory and command receipt.
     commit(next);return send(200,{receipt,view:view(updated,c,ctx)});
    }
   }
   if(req.method==='GET'&&url.pathname==='/health')return send(200,{scope:'L1_LOCAL_TEST',cloud:'BLOCKED_ENV_ID_REQUIRED',published:Boolean(store.published)});
   throw Error('NOT_FOUND');
  }catch(e){const error=e.message;const status=error==='UNAUTHENTICATED'?401:error==='FORBIDDEN'?403:error==='NOT_FOUND'?404:error==='STORAGE_FAILED'?503:409;send(status,{error});}
 });
}
