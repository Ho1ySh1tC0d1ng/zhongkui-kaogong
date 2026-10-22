const C=require('../../shared/content.js');
const D=require('../../shared/click_domain.js');
const T=require('../../shared/domain.js');
const V=require('../../shared/click_content.js');
const storageKey='zhongkui-miniprogram-v3';
const legacyKey='zhongkui-miniprogram-v2';
Page({
 openPilot(){wx.navigateTo({url:"/pages/pilot/pilot"});},
  data:{tab:'map',notice:'',experimentsExpanded:false},
  onLoad(){try{this.state=D.restoreClick(wx.getStorageSync(storageKey),wx.getStorageSync(legacyKey));}catch{this.state=D.freshClickState();this.setData({notice:'无法读取本机记录，请检查设备存储。'});}this.refresh();},
  onShow(){if(this.state){this.startedAt=Date.now();this.refresh();}},
  onHide(){this.flushTime();},onUnload(){this.flushTime();},
  flushTime(){if(!this.state)return;const now=Date.now();if(this.startedAt&&this.data.tab==='study'&&this.state.session&&this.state.session.stage!=='result')this.persist({...this.state,studyMs:{...this.state.studyMs,real:this.state.studyMs.real+Math.max(0,now-this.startedAt)}});this.startedAt=now;},
  persist(next){try{wx.setStorageSync(storageKey,JSON.stringify(next));this.state=next;return true;}catch{this.setData({notice:'保存失败：请释放设备空间后重试，本次操作尚未保存。'});return false;}},
  apply(next,tab){if(next===this.state){this.setData({notice:'当前没有可执行任务，或本轮尚未完成。'});return;}if(this.persist(next)){this.setData({notice:'',...(tab?{tab}:{})});this.refresh();}},
  refresh(){
    const st=this.state,s=st.session,today=T.dateKey(),point=s&&s.queue.length?C.pointById(s.queue[0]):null;
    const q=point?D.clickQuestion(st):null,r=point?D.clickReason(st):null,held=D.heldClickPoints(st),shown=s&&['conclusion','reason','feedback'].includes(s.stage);
    const statusNames={pending:'待测',complete:'已完成',cancelled:'已取消'};
    this.setData({today,xp:st.xp,level:T.levelFor(st.xp),completed:st.completed.length,due:D.clickDue(st,today).length,metrics:D.clickMetrics(st,today),migrationNotice:st.migrationNotice,
      lessons:C.lessons.map(l=>({...l,locked:l.id>1&&!st.completed.includes(l.id-1),done:st.completed.includes(l.id)})),
      session:s||null,point:point?{...point,title:V.pointLabel(point.id)}:null,prompt:q?q.prompt:'',question:shown?{...q,options:q.options.map((label,index)=>({label,index}))}:null,
      reason:shown?{...r,options:r.options.map((label,index)=>({label,index}))}:null,
      learning:s&&s.lessonId?C.lessons.find(l=>l.id===s.lessonId).points:[],hasSession:!!(s&&s.stage!=='result'),
      progress:Object.entries(st.progress).map(([id,p])=>({...p,id,title:V.pointLabel(id),held:held.has(id)})),
      candidates:D.holdoutCandidates(st).map(id=>({id,title:V.pointLabel(id)})),
      holdouts:st.holdouts.map(h=>({...h,title:V.pointLabel(h.pointId),statusLabel:statusNames[h.status],canStart:h.status==='pending'&&h.due<=today})),
      checks:st.checks.slice(-20).reverse().map(h=>({...h,title:V.pointLabel(h.pointId)})),
      history:st.history.slice(-30).reverse().map(h=>({...h,title:V.pointLabel(h.pointId),chosenReason:h.reasonIndex===null?'选择先学习':h.reasonOptions[h.reasonIndex]})),legacyCount:st.legacyHistory.length,studyMinutes:Math.round(st.studyMs.real/6000)/10});
  },
  navigate(e){this.flushTime();this.setData({tab:e.currentTarget.dataset.tab,notice:''});this.startedAt=Date.now();this.refresh();},
  resumeOr(next){if(this.data.hasSession){this.setData({tab:'study',notice:'请先继续当前修习；进度已经保留。'});return;}this.apply(next,'study');this.startedAt=Date.now();},
  lesson(e){this.flushTime();this.resumeOr(D.startClickLesson(this.state,Number(e.currentTarget.dataset.id),T.dateKey()));},
  begin(){this.apply(D.beginClick(this.state));this.startedAt=Date.now();},
  review(e){this.flushTime();this.resumeOr(D.startClickReview(this.state,T.dateKey(),e.currentTarget.dataset.practice==='yes'));},
  reveal(){this.apply(D.revealClick(this.state,T.dateKey()));},
  skip(){this.apply(D.skipClick(this.state,T.dateKey()));},
  conclusion(e){this.apply(D.chooseConclusion(this.state,Number(e.currentTarget.dataset.index),T.dateKey()));},
  reason(e){this.apply(D.chooseReason(this.state,Number(e.currentTarget.dataset.index),T.dateKey()));},
  next(){this.flushTime();this.apply(D.continueClick(this.state,T.dateKey()));this.startedAt=Date.now();},
  routine(){this.flushTime();this.resumeOr(D.startRoutineCheck(this.state,T.dateKey()));},
  toggleExperiment(){this.setData({experimentsExpanded:!this.data.experimentsExpanded});},
  enroll(e){const id=e.currentTarget.dataset.id,delay=Number(e.currentTarget.dataset.delay);wx.showModal({title:'自愿开启 '+delay+' 天留出实验',content:'此项将暂停日常复习和默认抽检，按最后接触日期安排测验。你可以随时取消；若另有接触，请如实标记。本实验不是备考必做任务。',confirmText:'开启实验',cancelText:'继续复习',success:r=>{if(r.confirm)this.apply(D.enrollClickHoldout(this.state,id,delay,T.dateKey()));}});},
  assess(e){this.resumeOr(D.startClickHoldout(this.state,e.currentTarget.dataset.id,T.dateKey()));},
  cancel(e){this.apply(D.cancelClickHoldout(this.state,e.currentTarget.dataset.id,T.dateKey()));},
  exposure(e){this.apply(D.markClickExposure(this.state,e.currentTarget.dataset.id,T.dateKey()));},
  exportRecord(){this.flushTime();wx.showModal({title:'复制完整学习记录',content:'将复制结论、依据、复习和验证记录；若迁移过旧版，还包含旧文字记录。请只粘贴到可信位置。',success:r=>{if(r.confirm)wx.setClipboardData({data:JSON.stringify(D.exportClick(this.state,T.dateKey()),null,2),fail:()=>this.setData({notice:'复制失败，请检查系统权限。'})});}});},
  privacy(){wx.showModal({title:'数据与隐私',content:'本版本无需登录，不要求输入文字，不收集姓名、手机号或位置。点击作答与学习日期仅存本设备，不上传服务器；旧版文字记录保留在导出中。复制须由你确认。清除微信缓存、卸载或换机可能丢失进度。当前无付费功能。',showCancel:false});},
  reset(){wx.showModal({title:'清空学习记录',content:'将清空本设备当前小程序学习进度，无法撤销。旧版备份键保持原样，新版空记录会防止自动重复导入。',success:r=>{if(r.confirm){this.startedAt=Date.now();this.apply(D.freshClickState(),'map');}}});}
});
