const {createTransport}=require('./transport.js');
const {createPomodoro}=require('./pomodoro.js');
const {colors,lines,rounded,leafColor}=require('../ui/scroll-sheet.js');
const {hit}=require('../ui/hit-regions.js');
const {pages,titles}=require('../scenes/pages.js');
const errors={NETWORK_UNKNOWN:'网络结果未知，原请求已保留，请重试核实。',PENDING_COMMAND:'上一份书笺尚待确认，请先重试。',INTERLEAVE_REQUIRED:'请先穿插完成另外两个知识点，再回来用新题检验。',NO_UNSEEN_TASK:'本知识点的新题已用完，请按到期日温故。',ACTIVE_TASK:'还有一张未完成书笺，请先续学。',NOT_DUE:'今天尚无到期复习。',INCOMPLETE:'请完成每题结论与要求的依据，再提交。',DEVICE_TAKEN_OVER:'另一设备已接续，本端暂停写入；可明确接管。',REVISION_CONFLICT:'进度已变化，已重新读取，请检查后再答。',TASK_EXPIRED:'已跨日，请先归档旧书笺。',CLOUD_CONNECTION_FAILED:'云连接尚未通过，稍后重试。',CLOUD_UNAVAILABLE:'当前运行时云能力不可用。',INSUFFICIENT:'铜钱不足，先去研习积累吧。'};
function start(wx,config){
 const sys=wx.getSystemInfoSync(),w=sys.windowWidth,h=sys.windowHeight,dpr=sys.pixelRatio||1;
 const canvas=wx.createCanvas();canvas.width=w*dpr;canvas.height=h*dpr;const ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);
 const top=Math.max(28,sys.safeArea?.top||0),header=top+112,bottom=Math.max(16,h-(sys.safeArea?.bottom||h))+64;
 const draftKey=id=>'zk-exams-v2:'+config.mode+':'+config.environment+':draft:'+id;
 const ui={scene:'room',scroll:0,questionIndex:0,answers:{},notice:'',timerPaused:false},timer=createPomodoro();
 let scheduled=false,drawing=false;
 let regions=[],maxScroll=0,gesture=null,view=null,taskId=null,connected=false;
 const avatar=wx.createImage();avatar.onload=()=>render();avatar.src='assets/zhongkui.png';
 const transport=createTransport(wx,config,{onChange:v=>{if(taskId!==v.task?.id){ui.repair=false;taskId=v.task?.id;const draft=taskId?wx.getStorageSync(draftKey(taskId)):null;ui.answers=draft?.answers||{};ui.questionIndex=draft?.index||0;}view=v;}});
 function pill(x,y,width,height,fill){rounded(ctx,x,y,width,height);ctx.fillStyle=fill;ctx.fill();}
 function label(text,x,y,size=18,color=colors.ink){ctx.font=size+'px sans-serif';ctx.fillStyle=color;ctx.textBaseline='top';ctx.fillText(text,x,y);}
 function region(x,y,width,height,action){regions.push({x,y,w:width,h:height,action});}
 function render(){
  if(!drawing){scheduled=true;return;}
  regions=[];ctx.fillStyle=colors.ink;ctx.fillRect(0,0,w,h);ctx.fillStyle=colors.paper;ctx.fillRect(10,top+86,w-20,h-top-86-bottom+8);
  for(let y=header;y<h-bottom;y+=29){ctx.fillStyle='rgba(92,73,43,0.035)';ctx.fillRect(18,y,w-36,1);}
  label('钟 馗 考 试',23,top,24,colors.white);label(titles[ui.scene],23,top+35,16,'#D7C59E');
  label('铜钱 '+(view?.balance||0),23,top+63,16,'#E6C880');label('待收赏 '+(view?.pending||0),146,top+63,16,'#D7C59E');
  const mode=config.mode==='LOCAL_FIXTURE'?'本机隔离测试 · 云未连通':'微信小游戏 · 云端连接';
  label(mode,25,top+91,12,colors.muted);
  const clipTop=header,clipBottom=h-bottom;ctx.save();ctx.beginPath();ctx.rect(18,clipTop,w-36,clipBottom-clipTop);ctx.clip();
  let y=clipTop+12-ui.scroll;
  const addText=(str,size=18,tone='ink')=>{ctx.font=size+'px sans-serif';const rows=lines(ctx,str,w-68);ctx.fillStyle=colors[tone]||colors.ink;ctx.textBaseline='top';for(const row of rows){ctx.fillText(row,34,y);y+=size+10;}y+=12;};
  const blocks=pages(ui.scene,view,ui);
  for(const b of blocks){
   if(b.kind==='text')addText(b.text,b.size||18,b.tone);
   if(b.kind==='hero'){
    pill(30,y,w-60,114,colors.light);if(avatar.width)ctx.drawImage(avatar,35,y+6,104,104);label('钟馗伴读',150,y+25,23);label('执卷提灯 · 学有所获',150,y+63,14,colors.muted);y+=132;
   }
   if(b.kind==='tree'){
    const rootX=w/2;ctx.strokeStyle='#856A4C';ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(rootX,y+150);ctx.lineTo(rootX,y+22);ctx.stroke();
    const branches=view.branches.slice(0,6);for(const [i,branch] of branches.entries()){
     const bx=i%2?rootX+75:rootX-75,by=y+26+i*19;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(rootX,by+20);ctx.lineTo(bx,by);ctx.stroke();
     for(const [j,leaf] of branch.leaves.slice(0,6).entries()){const x=bx+(j%3-1)*17,ly=by-Math.floor(j/3)*15;ctx.fillStyle=leafColor(leaf.green);ctx.beginPath();ctx.ellipse(x,ly,9,5,-0.6,0,Math.PI*2);ctx.fill();if(leaf.scar){ctx.strokeStyle=colors.red;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x-3,ly-3);ctx.lineTo(x+3,ly+3);ctx.stroke();}}
    }y+=178;
   }
   if(b.kind==='button'){
    ctx.font='18px sans-serif';const rows=lines(ctx,b.text,w-96),height=Math.max(52,rows.length*26+22+(b.sub?27:0));
    pill(29,y,w-58,height,b.disabled?'#D5CEBB':b.selected?colors.red:b.secondary?colors.light:colors.ink);
    const col=b.secondary||b.disabled?colors.ink:colors.white;for(const [i,row] of rows.entries())label(row,44,y+12+i*26,18,col);
    if(b.sub)label(b.sub,44,y+rows.length*26+16,13,b.selected?'#F7DCC3':b.secondary?colors.muted:'#D6D6BE');
    if(!b.disabled&&y>=clipTop&&y+height<=clipBottom)region(29,y,w-58,height,b.action);y+=height+13;
   }
  }
  maxScroll=Math.max(0,y+ui.scroll-clipBottom+20);ctx.restore();
  if(maxScroll>0){ctx.fillStyle='#B8A783';const ch=clipBottom-clipTop,thumb=Math.max(28,ch*ch/(ch+maxScroll));ctx.fillRect(w-19,clipTop+(ch-thumb)*(Math.min(ui.scroll,maxScroll)/maxScroll),3,thumb);}
  ctx.fillStyle=colors.ink;ctx.fillRect(0,h-bottom,w,bottom);
  const nav=[['书斋','room'],['修习','learn'],['知行树','tree'],['藏阁','collection'],['我的','profile']];
  for(const [i,[title,scene]] of nav.entries()){const nw=w/5;label(title,nw*i+(nw-title.length*16)/2,h-bottom+20,16,ui.scene===scene?'#F5D798':'#D2D3BA');region(nw*i,h-bottom,nw,56,{type:'scene',scene});}
  const t=timer.tick();timer.learning(connected&&ui.scene==='learn'&&['diagnostic','question','example','compare','fade'].includes(view?.task?.phase)&&!ui.timerPaused);
  if(ui.notice){const rows=lines(ctx,ui.notice,w-80);const hh=rows.length*23+26;pill(24,h-bottom-hh-10,w-48,hh,'#734C3B');for(const [i,row] of rows.entries())label(row,39,h-bottom-hh+3+i*23,16,colors.white);}
  if(transport.pending&&!transport.busy){pill(22,header,w-44,54,colors.red);label('请求待核实 · 点击重试原请求',36,header+18,16,colors.white);region(22,header,w-44,54,{type:'retry'});}
  if(!connected){pill(29,h-bottom-70,w-58,52,colors.red);label('重试连接学习服务',46,h-bottom-54,18,colors.white);region(29,h-bottom-70,w-58,52,{type:'connect'});}
  if(t.ready&&['feedback','done'].includes(view?.task?.phase)){
   pill(22,header+5,w-44,110,colors.light);label('已学一刻 · 休息一下',36,header+20,21);label('广告未开通，继续学习不受影响',36,header+53,15,colors.muted);label('点击收起休息书笺',36,header+80,15,colors.red);region(22,header+5,w-44,110,{type:'rest'});
  }
  if(config.mode==='LOCAL_FIXTURE')wx.setStorageSync('zk-exams-v2:ui-snapshot',JSON.stringify({scene:ui.scene,scroll:ui.scroll,regions,view,pending:Boolean(transport.pending),notice:ui.notice,busy:transport.busy,width:w,height:h})); // DEVELOPMENT_SNAPSHOT
 }
 function navigate(scene){ui.scene=scene;ui.scroll=0;ui.notice='';render();}
 async function connect(){ui.notice='正在核验学习服务……';render();try{await transport.connect();connected=true;ui.notice='';}catch(e){connected=false;ui.notice=errors[e.message]||'云环境尚未连通，请稍后重试。';console.error('ZK_GAME_CONNECT',e.message);}render();}
 async function execute(action){
  ui.notice='';
  try{
   if(action.type==='scene'){navigate(action.scene);return;}
   if(action.type==='connect'){await connect();return;}
   if(action.type==='retry'){await transport.retry();render();return;}
   if(action.type==='select'){
    const a=ui.answers[action.id]||={id:action.id};const q=view.task.items.find(q=>q.id===action.id);
    if(q.kind==='multi'||q.kind==='order'){const list=Array.isArray(a[action.field])?a[action.field]:[];a[action.field]=list.includes(action.value)?list.filter(x=>x!==action.value):[...list,action.value];}
    else a[action.field]=action.value;wx.setStorageSync(draftKey(taskId),{answers:ui.answers,index:ui.questionIndex});render();return;
   }
   if(action.type==='input'||action.type==='steps'){
    wx.showKeyboard({defaultValue:'',maxLength:120,multiple:action.type==='steps',confirmType:'done'});const handler=res=>{const a=ui.answers[action.id]||={id:action.id};if(action.type==='steps')a.steps=res.value.split(/[;；]/).map(x=>x.trim());else a.answer=res.value;wx.offKeyboardConfirm(handler);wx.hideKeyboard({});render();};wx.onKeyboardConfirm(handler);return;
   }
   if(action.type==='question'){ui.questionIndex=action.index;wx.setStorageSync(draftKey(taskId),{answers:ui.answers,index:ui.questionIndex});ui.scroll=0;render();return;}
   if(action.type==='rest'){timer.restart();render();return;}
   if(action.type==='timer'){ui.timerPaused=!ui.timerPaused;render();return;}
   let cmd=action;
   if(action.type==='patrol'){if(view.task&&!['done','feedback'].includes(view.task.phase)){navigate('learn');return;}cmd=view.due?{type:'review',mode:'patrol'}:{type:'start'};}
   if(action.type==='submit')cmd={type:'answer',answers:view.task.items.map(q=>ui.answers[q.id]||{id:q.id})};
   if(action.type==='teach')cmd={type:'next',choice:action.choice};
   if(action.type==='finish')cmd={type:'next'};
   if(action.type==='leaf'){ui.notice='此叶对应 '+action.itemId+'，可回书斋选择“'+view.concepts.find(x=>x.id===action.conceptId).title+'”补学。';render();return;}
   if(action.type==='repair'){ui.repair=true;ui.answers={};ui.questionIndex=0;ui.scroll=0;render();return;}
   if(action.type==='submit'&&ui.repair)cmd={type:'repair',answers:view.task.items.filter((q,i)=>!view.task.feedback[i].passed).map(q=>ui.answers[q.id]||{id:q.id})};
   if(action.type==='draw')cmd={type:'draw',key:'box-'+Date.now().toString(36)};
   await transport.send(cmd);
   if(cmd.type==='repair'){ui.repair=false;ui.notice='纠错已记录；原首答仍保留，间隔不会因本次补练推进。';}
   if(['start','review','patrol','learn','teach','submit','hint','resume','repair'].includes(action.type))ui.scene='learn';
   if(action.type==='finish'){ui.scene='room';ui.answers={};}
   if(action.type==='bank'){ui.scene='room';ui.notice='赏金已入账，可安心离场。';}
   if(action.type==='draw')ui.notice='新藏品已入阁，永久保留。';
   ui.scroll=0;
  }catch(e){ui.notice=errors[e.message]||'暂未完成：'+e.message;console.warn('ZK_GAME_COMMAND',e.message);}
  render();
 }
 wx.onTouchStart(e=>{const p=e.touches[0];gesture={x:p.clientX,y:p.clientY,lastY:p.clientY,moved:false};});
 wx.onTouchMove(e=>{if(!gesture)return;const p=e.touches[0];if(Math.abs(p.clientY-gesture.y)>7)gesture.moved=true;if(gesture.moved){ui.scroll=Math.max(0,Math.min(maxScroll,ui.scroll+gesture.lastY-p.clientY));gesture.lastY=p.clientY;render();}});
 wx.onTouchEnd(e=>{if(!gesture)return;const g=gesture;gesture=null;if(!g.moved){const p=e.changedTouches?.[0]||{clientX:g.x,clientY:g.y};const target=hit(regions,p.clientX,p.clientY);if(target)execute(target.action);}});
 wx.onHide(()=>timer.visibility(false));wx.onShow(()=>{timer.visibility(true);if(connected)transport.refresh().then(render).catch(()=>{ui.notice='网络暂不可用，已确认记录保留。';render();});});
 function frame(){if(scheduled){scheduled=false;drawing=true;render();drawing=false;}requestAnimationFrame(frame);}
 if(wx.setPreferredFramesPerSecond)wx.setPreferredFramesPerSecond(30);
 requestAnimationFrame(frame);render();connect();
 return {render};
}
module.exports={start};
