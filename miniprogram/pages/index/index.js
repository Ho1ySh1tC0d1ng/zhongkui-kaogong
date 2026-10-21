const C=require('../../shared/content.js');
const D=require('../../shared/domain.js');
const storageKey='zhongkui-miniprogram-v2';
Page({
  data:{tab:'map',notice:'',confidences:[{value:'low',label:'低'},{value:'medium',label:'中'},{value:'high',label:'高'}]},
  onLoad(){try{this.state=D.restore(wx.getStorageSync(storageKey)||'null');}catch{this.state=D.freshState();this.setData({notice:'无法读取本机记录，请检查设备存储。'});}this.refresh();},
  onShow(){if(this.state){this.startedAt=Date.now();this.refresh();}},
  onHide(){this.flushTime();},
  onUnload(){this.flushTime();},
  flushTime(){if(!this.state)return;const now=Date.now();if(this.startedAt&&this.data.tab==='study'&&this.state.session&&this.state.session.stage!=='result'){const next={...this.state,studyMs:{...this.state.studyMs,real:this.state.studyMs.real+Math.max(0,now-this.startedAt)}};this.persist(next);}this.startedAt=now;},
  persist(next){try{wx.setStorageSync(storageKey,JSON.stringify(next));this.state=next;return true;}catch{this.setData({notice:'保存失败：请释放设备空间后重试，本次操作尚未保存。'});return false;}},
  apply(next,tab){if(next===this.state){this.setData({notice:'操作未完成：请检查输入、信心选择或当前任务状态。'});return;}if(this.persist(next)){if(tab)this.setData({tab});this.setData({notice:''});this.refresh();}},
  refresh(){
    const state=this.state,s=state.session,today=D.dateKey(),point=s&&s.queue.length?C.pointById(s.queue[0]):null;
    const draft=s&&s.kind==='assessment'&&s.stage==='assess-grade'?s.drafts[s.gradeIndex]:null;
    const criteria=draft?C.recallById(draft.pointId).assessment.criteria:point&&s.feedback?C.recallById(point.id).criteria:[];
    const q=s&&s.recall?(s.feedback?C.questionById(s.feedback.questionId):C.questionById(s.questionId)):null;
    const held=D.heldPoints(state);
    this.setData({today,xp:state.xp,level:D.levelFor(state.xp),completed:state.completed.length,due:D.duePoints(state,today).length,
      lessons:C.lessons.map(l=>({...l,locked:l.id>1&&!state.completed.includes(l.id-1),done:state.completed.includes(l.id)})),
      session:s||null,point:point||null,prompt:point?(s.kind==='assessment'?C.recallById(point.id).assessment.prompt:C.recallById(point.id).prompt):'',
      learning:s&&s.lessonId?C.lessons.find(l=>l.id===s.lessonId).points:[],question:q?{...q,options:q.options.map((label,index)=>({label,index,correct:index===q.answer}))}:null,
      criteria:criteria||[],gradingDraft:draft||null,canFull:!!(s&&s.feedback&&s.feedback.correct&&!s.hinted),
      progress:Object.entries(state.progress).map(([id,p])=>({...p,id,title:C.pointById(id).title,held:held.has(id)})),
      candidates:D.assessmentCandidates(state).map(id=>({id,title:C.pointById(id).title})),
      batches:state.assessments.map(b=>({...b,canStart:b.tasks.some(t=>t.status==='pending'&&t.due<=today),tasks:b.tasks.map(t=>({...t,title:C.pointById(t.pointId).title}))})),
      summary:D.assessmentSummary(state),history:state.history.map((h,index)=>({...h,recordId:String(index)})).slice(-30).reverse(),hasSession:!!(s&&s.stage!=='result')});
  },
  navigate(e){this.flushTime();this.setData({tab:e.currentTarget.dataset.tab,notice:''});this.startedAt=Date.now();this.refresh();},
  lesson(e){this.flushTime();if(this.data.hasSession){this.setData({tab:'study',notice:'请先完成当前修习。'});return;}this.apply(D.startLesson(this.state,Number(e.currentTarget.dataset.id),D.dateKey()),'study');},
  begin(){this.apply({...this.state,session:{...this.state.session,stage:'battle'}},'study');this.startedAt=Date.now();},
  review(e){this.flushTime();if(this.data.hasSession){this.setData({tab:'study',notice:'已恢复未完成修习。'});return;}this.apply(D.startReview(this.state,D.dateKey(),e.currentTarget.dataset.practice==='yes'),'study');this.startedAt=Date.now();},
  input(e){const field=e.currentTarget.dataset.field;if(this.state.session&&['draft','correctionDraft'].includes(field))this.apply({...this.state,session:{...this.state.session,[field]:e.detail.value.slice(0,3000)}});},
  confidence(e){const s=this.state.session;if(s&&!s.recall&&!s.feedback)this.apply({...this.state,session:{...s,confidence:e.currentTarget.dataset.value}});},
  recall(){const s=this.state.session;this.apply(s.kind==='assessment'?D.submitAssessment(this.state,s.draft,s.confidence,D.dateKey()):D.submitRecall(this.state,s.draft,s.confidence,D.dateKey()));},
  hint(){const s=this.state.session;if(s&&s.kind!=='assessment'&&!s.feedback)this.apply({...this.state,session:{...s,hinted:true}});},
  answer(e){this.apply(D.answer(this.state,Number(e.currentTarget.dataset.index),D.dateKey()));},
  grade(e){const score=Number(e.currentTarget.dataset.score);this.apply(this.state.session.kind==='assessment'?D.gradeAssessment(this.state,score,D.dateKey()):D.gradeRecall(this.state,score,this.state.session.correctionDraft,D.dateKey()));},
  next(){this.flushTime();this.apply(D.continueSession(this.state,D.dateKey()));this.startedAt=Date.now();},
  enroll(e){this.flushTime();this.apply(D.enrollAssessment(this.state,[e.currentTarget.dataset.id],Number(e.currentTarget.dataset.delay),D.dateKey()));},
  assess(e){this.apply(D.startAssessment(this.state,e.currentTarget.dataset.id,D.dateKey()),'study');this.startedAt=Date.now();},
  cancel(e){this.apply(D.cancelAssessment(this.state,e.currentTarget.dataset.id,D.dateKey()));},
  exposure(e){this.apply(D.recordExposure(this.state,e.currentTarget.dataset.id,D.dateKey()));},
  exportRecord(){this.flushTime();wx.showModal({title:'复制完整学习记录',content:'记录含原始回忆与自评，将复制到系统剪贴板。请只粘贴到你信任的位置。',success:r=>{if(r.confirm)wx.setClipboardData({data:JSON.stringify(D.exportLearning(this.state,D.dateKey()),null,2),fail:()=>this.setData({notice:'复制失败，请检查系统权限。'})});}});},
  privacy(){wx.showModal({title:'数据与隐私',content:'本版本无需登录，不收集姓名、手机号或位置。回忆、信心、纠错和复习日期仅存本设备的小程序存储；不会上传服务器。复制记录由你主动确认。清除微信缓存、卸载或更换设备可能丢失进度。当前不提供付费功能。',showCancel:false});},
  reset(){wx.showModal({title:'清空学习记录',content:'将删除本设备的小程序学习记录，无法撤销。',success:r=>{if(r.confirm){this.startedAt=Date.now();this.apply(D.freshState(),'map');}}});}
});
