function createTransport(wx,config,{onChange=()=>{},key=()=>Date.now().toString(36)+Math.random().toString(36).slice(2)}={}){
 const prefix='zk-exams-v2:'+config.mode+':'+config.environment;
 let device=wx.getStorageSync(prefix+':device');if(!device){device='device-'+key();wx.setStorageSync(prefix+':device',device);}
 let token=null,current=null,pending=wx.getStorageSync(prefix+':outbox')||null,busy=false;
 async function request(operation,data){
  if(config.mode==='LOCAL_FIXTURE')return new Promise((resolve,reject)=>wx.request({url:config.baseURL+(operation==='session'?'/api/session':operation==='state'?'/api/state':'/api/command'),method:operation==='state'?'GET':'POST',header:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},data,timeout:15000,success:r=>r.statusCode===200?resolve(r.data):reject(Object.assign(Error(r.data?.error||'REQUEST_FAILED'),{definitive:r.statusCode>=400&&r.statusCode<500})),fail:()=>reject(Error('NETWORK_UNKNOWN'))}));
  if(!wx.cloud)throw Error('CLOUD_UNAVAILABLE');
  const r=await wx.cloud.callFunction({name:config.functionName,data:{operation,device,...data}});if(r.result?.error)throw Error(r.result.error);if(!r.result?.view)throw Error('CLOUD_CONNECTION_FAILED');return r.result;
 }
 const accept=r=>{current=r.view;onChange(current);return current;};
 return {
  get view(){return current;},get pending(){return pending;},get busy(){return busy;},
  async connect(){if(config.mode!=='LOCAL_FIXTURE'&&wx.cloud)wx.cloud.init({env:config.environment});const r=await request('session',{device});token=r.token;accept(r);return current;},
  async refresh(){return accept(await request('state',{}));},
  async send(command){
   if(busy)throw Error('BUSY');if(pending)throw Error('PENDING_COMMAND');if(!current)throw Error('NOT_CONNECTED');
   const next={key:key(),revision:current.revision,command};
   // Persist before sending. Storage failure must not create an untracked command.
   wx.setStorageSync(prefix+':outbox',next);pending=next;return this.retry();
  },
  async retry(){
   if(busy)throw Error('BUSY');if(!pending)return current;busy=true;
   try{const r=await request('command',pending);accept(r);wx.removeStorageSync(prefix+':outbox');pending=null;return current;}
   catch(e){if(e.definitive||['REVISION_CONFLICT','CONTENT_CHANGED','DEVICE_TAKEN_OVER','TASK_EXPIRED','BAD_PHASE','INCOMPLETE','INTERLEAVE_REQUIRED','NO_UNSEEN_TASK','NOT_DUE','TEACHING_REQUIRED','INVALID_OPTION','INSUFFICIENT','NO_BATCH'].includes(e.message)){wx.removeStorageSync(prefix+':outbox');pending=null;await this.refresh();}throw e;}
   finally{busy=false;}
  }
 };
}
module.exports={createTransport};
