import {lessons,points,pointById,questionById} from './content.js';
import {freshState,restore,dateKey,duePoints,levelFor,startLesson,startReview,currentQuestion,answer,continueSession,submitRecall,gradeRecall,enrollAssessment,startAssessment,submitAssessment,gradeAssessment,cancelAssessment,recordExposure,exportLearning} from './domain.js';
import {recallPanel,gradingPanel,assessmentBattle,memoryLab,recordMetrics,isHeld,historyRecord} from './memory-ui.js';

const key='zhongkui-prototype-v1',root=document.querySelector('#app');
let state=freshState(),storageError=false,view='map',notice='';
try {state=restore(localStorage.getItem(key));} catch {storageError=true;}
if(state.session) view='battle';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>dateKey(state.dayOffset);
const icon=(name)=>({map:'山',review:'习',record:'录',validation:'验'}[name]);
let trackedAt=performance.now(),timingActive=false;
function save(next) {
  const now=performance.now();
  if(timingActive){const clock=state.dayOffset?'demo':'real';next={...next,studyMs:{...next.studyMs,[clock]:(next.studyMs?.[clock]||0)+Math.max(0,now-trackedAt)}};}
  state=next;
  trackedAt=now;timingActive=view==='battle'&&state.session?.stage!=='result'&&!document.hidden;
  try{localStorage.setItem(key,JSON.stringify(state));}catch{storageError=true;}
}
function ghost(symbol='惑',small=false) {
  return '<svg class="ghost '+(small?'small':'')+'" viewBox="0 0 260 250" aria-hidden="true"><ellipse cx="130" cy="225" rx="65" ry="10" fill="currentColor" opacity=".12"/><g class="ghost-body"><path d="M48 192Q24 134 62 84Q72 42 105 57Q139 19 173 61Q222 78 210 132Q236 163 205 201L184 183L165 209L140 190L115 210L91 188L69 205Z" fill="#d3dfbe" stroke="#183f34" stroke-width="5"/><path d="M73 81L53 44L104 67M170 65L207 37L195 91" fill="#b8c9a0" stroke="#183f34" stroke-width="5" stroke-linejoin="round"/><path d="M78 114L110 125M152 126L185 111" stroke="#183f34" stroke-width="8" stroke-linecap="round"/><path d="M102 161Q130 142 160 160" fill="none" stroke="#183f34" stroke-width="6"/><path d="M114 157L122 172L132 154" fill="#fff8e9"/><rect x="111" y="65" width="40" height="47" rx="3" fill="#b45135" transform="rotate(-9 130 80)"/><text x="131" y="96" text-anchor="middle" fill="#fff4dc" font-size="26" font-family="serif">'+symbol+'</text></g></svg>';
}
function shell(content) {
  const due=duePoints(state,today()).length;
  root.innerHTML='<div class="layout"><aside class="sidebar"><a class="brand" href="#" data-action="nav" data-view="map"><span class="seal">钟<br>馗</span><span>钟馗考公<small>易混点远征</small></span></a><div class="chapter-label">修习手札 / 第一卷</div><nav aria-label="主导航">'+[['map','捉妖地图'],['review','今日复习'],['record','修习记录'],['validation','长期验证']].map(([id,label])=>'<button class="nav-item '+(view===id?'active':'')+'" data-action="nav" data-view="'+id+'"><span class="nav-icon">'+icon(id)+'</span>'+label+(id==='review'?'<span class="nav-count">'+due+'</span>':'')+'</button>').join('')+'</nav><div class="mentor"><span class="mentor-mark">馗</span><div>先辨是非，再破迷障。<small>每次真正记住，都是一次进阶。</small></div></div><div class="prototype">体验原型 · v0.2<br>学习记录仅保存在本浏览器</div></aside><div class="workspace"><header><span>法律常识 <b>／</b> 行为与责任</span><div class="profile"><span class="level-badge">LV.'+levelFor(state.xp)+'</span><span>'+state.xp+' XP</span><div class="xp-track" aria-label="距离下次升级 '+(100-state.xp%100)+' XP"><i style="width:'+state.xp%100+'%"></i></div></div></header><main id="main" tabindex="-1">'+(state.dayOffset?'<div class="notice demo-clock">演示日期 '+today()+' · 快进作答不计入真实学习效果。</div>':'')+(notice?'<div class="notice" role="status">'+esc(notice)+'</div>':'')+(storageError?'<div class="notice">浏览器无法保存记录，本次进度可能在刷新后丢失。</div>':'')+content+'</main><footer><span>循序修习 · 温故知新</span><span>原创练习题 · 教研待复核 <button data-action="sources">查看依据</button></span></footer></div></div>';
}
function heading(kicker,title,desc) {return '<div class="page-heading"><span class="eyebrow">'+kicker+'</span><h1>'+title+'</h1><p>'+desc+'</p></div>';}
function mapView() {
  const next=lessons.find(l=>!state.completed.includes(l.id))||lessons[0];
  const due=duePoints(state,today()).length;
  shell(heading('第一卷 · 行为与责任','识破混淆，一关一得。','跟随钟馗走过三道关隘，辨清民事、行政与刑事责任。')+
  '<section class="journey"><div class="journey-copy"><span class="eyebrow light">今日修习</span><h2>'+(state.completed.length===3?'三妖已收，记忆待温。':'从「'+next.name+'」出发')+'</h2><p>'+(due?'有 '+due+' 个知识点等你温习，先收拾旧日迷障。':'不求一日千里，只求每次真正记住。')+'</p><button class="primary light-button" data-action="'+(state.session?'resume':due?'review':'lesson')+'" data-id="'+next.id+'">'+(state.session?'继续未完成的修习':due?'先去温习':'提笔入关')+' <span>↗</span></button><div class="journey-meta">'+state.completed.length+' / 3 关已完成 <span>·</span> 9 个易混知识点</div></div><div class="hero-art">'+ghost('惑')+'<span class="orbit orbit-one"></span><span class="orbit orbit-two"></span><span class="art-caption">混淆有形，知识破障</span></div></section>'+
  '<section class="map-section"><div class="section-title"><h2>捉妖路线</h2><span>三关循序开启 · 首次每关 +20 XP</span></div><div class="route">'+lessons.map((l,i)=>{
    const done=state.completed.includes(l.id),locked=l.id>1&&!state.completed.includes(l.id-1);
    return '<article class="route-stop '+(locked?'locked':done?'complete':'available')+'"><div class="route-line"></div><div class="route-number">'+(done?'✓':'0'+l.id)+'</div><span class="eyebrow">第'+['一','二','三'][i]+'关 · '+l.monster+'</span><h3>'+l.name+'</h3><p>'+l.description+'</p><div class="stop-bottom"><span>'+ (done?'已收妖 · 可重练':locked?'完成前一关解锁':'3 个知识点 · 约 5 分钟')+'</span><button class="round-button" aria-label="'+(locked?'尚未解锁':done?'重练':'进入')+l.name+'" data-action="lesson" data-id="'+l.id+'" '+(locked?'disabled':'')+'>'+(locked?'锁':'↗')+'</button></div></article>';
  }).join('')+'</div></section><section class="bottom-note"><span class="note-symbol">知</span><p><b>过关，是开始；隔日记住，才是进步。</b><br>角色等级记录你的投入，知识状态记录复习证据。</p><button class="text-button" data-action="nav" data-view="review">了解复习 →</button></section>'+timeControls());
}
function timeControls(){return '<details class="time-controls"><summary>体验工具 · 当前学习日期 '+today()+(state.dayOffset?'（已快进 '+state.dayOffset+' 天）':'')+'</summary><p>无需等到明天即可体验复习。快进会持久保存在本浏览器，只用于演示，不是真实学习天数。</p><button class="secondary" data-action="advance">快进到下一次复习</button> <button class="secondary" data-action="advance-assessment">快进到待测日期（演示）</button> <button class="text-button" data-action="reset">清空体验记录</button></details>';}
function reviewView() {
  const ids=duePoints(state,today()),learned=Object.keys(state.progress);
  shell(heading('温故 · 收拢记忆','把昨日所学，留到明天。','答题后约按 1、3、7、14 天间隔复习；需要提示或答错会缩短间隔。')+
    '<p class="daily-plan"><b>10 分钟参考：</b>6 分钟到期复习 → 3 分钟新学 → 1 分钟记录。积压时只复习，不必强行开新关。</p><section class="review-banner"><div><span class="eyebrow">今日待温习</span><div class="big-number">'+ids.length+'<small> 个知识点</small></div><p>'+(ids.length?'先尝试回忆，再看解析。不扣体力，不限重试。':learned.length?'今日暂无到期任务，可以自由温习或快进体验。':'完成第一关，就会生成你的复习安排。')+'</p></div><div class="review-actions"><button class="primary" data-action="review" '+(!ids.length?'disabled':'')+'>开始今日复习 →</button>'+(learned.length?'<button class="text-button" data-action="practice">自由温习 · 记录接触，不推进间隔</button>':'<button class="text-button" data-action="lesson" data-id="1">先去第一关 →</button>')+'</div></section>'+
    '<div class="section-title"><h2>知识手札</h2><span>同题重复正确不代表稳定掌握</span></div><div class="knowledge-list">'+(learned.length?learned.map(id=>{const p=pointById(id),r=state.progress[id];return '<div class="knowledge-row"><span class="point-mark">'+(r.due<=today()?'↺':'✓')+'</span><div><b>'+p.title+'</b><small>'+r.reviewCount+' 次排期推进（含旧版 / 演示） · 下次 '+r.due+'</small></div><span class="status-tag">'+(isHeld(state,id)?'验证留存':r.due<=today()?'待复习':'已练习')+'</span></div>';}).join(''):'<div class="empty">你的第一张知识手札，正等着落笔。</div>')+'</div>'+timeControls());
}
function recordView() {
  shell(heading('修习 · 有迹可循','每一次回忆，都有回响。','练习与提示单独记录；这份手札不预测分数。')+
    '<div class="record-overview"><div><span>角色等级</span><strong>LV.'+levelFor(state.xp)+'</strong></div><div><span>累计经验</span><strong>'+state.xp+' <small>XP</small></strong></div><div><span>已收妖</span><strong>'+state.completed.length+' <small>/ 3</small></strong></div><div><span>跨日复习奖励</span><strong>'+state.rewardDays.length+' <small>次</small></strong></div></div>'+
    recordMetrics(state)+'<div class="section-title"><h2>最近作答</h2><span>最多保留最近 1,000 条</span></div><div class="knowledge-list">'+(state.history.length?[...state.history].reverse().slice(0,30).map(h=>historyRecord(h,esc)).join(''):'<div class="empty">尚无作答记录。先去地图收下第一只妖。</div>')+'</div>'+timeControls());
}
function sourceLink(p){return '<a href="'+p.source.url+'" target="_blank" rel="noopener noreferrer">'+p.source.name+' ↗</a>';}
function battleView() {
  const s=state.session;
  if(!s){view='map';mapView();return;}
  if(s.kind==='assessment'){shell('<button class="text-button back" data-action="leave">← 暂停检验，回答保留</button>'+assessmentBattle(state,today(),esc));return;}
  const lesson=s.kind==='lesson'?lessons[s.lessonId-1]:null;
  const title=lesson?lesson.name:s.kind==='review'?'今日复习':'自由温习';
  if(s.stage==='learn'){
    shell('<button class="text-button back" data-action="leave">← 返回地图，进度保留</button>'+heading('第 '+s.lessonId+' 关 · '+lesson.monster,title,'先读懂三张知识符，再用回忆击破护盾。')+'<div class="learning-cards">'+lesson.points.map((p,i)=>'<article><span class="eyebrow">知识符 · 0'+(i+1)+'</span><h2>'+p.title+'</h2><p>'+p.summary+'</p><small>'+sourceLink(p)+'</small></article>').join('')+'</div><div class="learn-footer"><p>练习依据公开法条编写，尚待专业教研复核。</p><button class="primary" data-action="begin">我已读懂，开始捉妖 →</button></div>');
    return;
  }
  if(s.stage==='result'){
    shell('<section class="result"><span class="seal big">收<br>妖</span><span class="eyebrow">本次修习完成</span><h1>'+(lesson?lesson.monster+'，已收服。':'旧日所学，再温一遍。')+'</h1><p>'+s.solved.length+' 个知识点完成无提示检验 · 共 '+s.attempts+' 次作答</p><div class="reward" data-testid="reward">+'+s.reward+' <small>XP</small></div><p>'+(s.reward===0?'本次为重练或自由温习，不重复发放经验。':'经验已存入手札。当前 LV.'+levelFor(state.xp)+'，累计 '+state.xp+' XP。')+'</p><div class="result-actions"><button class="primary" data-action="finish" data-view="review">查看复习安排 →</button><button class="secondary" data-action="finish" data-view="map">返回地图</button></div><small>刚刚答对不等于长期掌握，跨日复习会继续检验。</small></section>');
    return;
  }
  const p=pointById(s.queue[0]);
  if(!s.recall){shell('<button class="text-button back" data-action="leave">← 暂停修习，进度保留</button>'+heading('主动回忆 · '+p.title,title,'先写出判断与依据，再进入选项辨析。')+recallPanel(s,p,esc)+(s.hinted?'<p class="hint">'+p.hint+'</p>':'<button class="text-button" data-action="hint">求一张提示符</button>'));return;}
  const q=s.feedback?questionById(s.feedback.questionId):currentQuestion(state);
  const total=s.solved.length+s.queue.length;
  shell('<button class="text-button back" data-action="leave">← 暂停修习，进度保留</button><div class="battle-heading"><div><span class="eyebrow">'+(lesson?'第 '+s.lessonId+' 关':'温故检验')+'</span><h1>'+title+'</h1></div><span class="status-tag">已破 '+s.solved.length+' / '+total+' 道护盾</span></div>'+
    '<div class="battle-layout"><section class="arena '+(s.feedback?.qualified?'hit':'')+'"><div class="arena-title"><span>'+(lesson?lesson.monster:'遗忘之影')+'</span><small>'+ (s.feedback?.qualified?'护盾击破':s.feedback?'再辨一次':'识破误区，即可破障')+'</small></div>'+ghost(lesson?.symbol||'忆')+'<div class="shield-row">'+Array.from({length:total},(_,i)=>'<i class="'+(i<s.solved.length?'broken':'')+'">符</i>').join('')+'</div><div class="monster-health"><i style="width:'+s.queue.length/total*100+'%"></i></div><p>不扣体力，错题会回来陪你再练。</p></section>'+
    '<section class="question-panel" aria-label="答题区"><details class="original-recall"><summary>查看揭晓前的原始回忆</summary><p class="saved-answer">'+esc(s.recall.text)+'</p></details><span class="eyebrow">'+p.title+(s.kind!=='lesson'?' · 复习题':'')+'</span><h2 id="question-title">'+q.prompt+'</h2><div class="options">'+q.options.map((o,i)=>'<button class="option '+(s.feedback?(i===q.answer?'correct':i===s.feedback.index?'wrong':''):'')+'" data-action="answer" data-index="'+i+'" '+(s.feedback?'disabled':'')+'><span>'+String.fromCharCode(65+i)+'</span>'+o+'</button>').join('')+'</div>'+
    (s.feedback?gradingPanel(s,p,q,esc):
      '<div class="hint-area">'+(s.hinted?'<p class="hint">'+p.hint+'</p>':'<button class="text-button" data-action="hint">求一张提示符</button>')+'<small>选对后仍需对照原始回忆评分；提示后不计独立正确。</small></div>')+'</section></div>');
}
function render(){if(view==='battle')battleView();else if(view==='review')reviewView();else if(view==='record')recordView();else if(view==='validation')shell(memoryLab(state,today(),esc)+timeControls());else mapView();}
root.addEventListener('input',event=>{const field=event.target.dataset.field;if(['draft','correctionDraft'].includes(field)&&state.session)save({...state,session:{...state.session,[field]:event.target.value.slice(0,3000)}});});
function announce(message){document.querySelector('#announcer').textContent=message;}
root.addEventListener('click',event=>{
  const el=event.target.closest('[data-action]');
  if(!el||el.disabled)return;
  event.preventDefault();
  const action=el.dataset.action; notice='';
  if(action==='nav'){view=el.dataset.view;}
  if(action==='lesson'){
    if(state.session&&state.session.stage!=='result'){view='battle';notice='先继续当前修习；也可暂停后在手札中查看进度。';}
    else {save(startLesson(state,Number(el.dataset.id),today()));view='battle';}
  }
  if(action==='resume')view='battle';
  if(action==='review'||action==='practice'){
    if(state.session&&state.session.stage!=='result'){view='battle';notice='已恢复未完成的修习。';}
    else {const next=startReview(state,today(),action==='practice');save(next);if(next.session?.stage==='battle')view='battle';}
  }
  if(action==='begin')save({...state,session:{...state.session,stage:'battle'}});
  if(action==='hint'&&state.session&&!state.session.feedback)save({...state,session:{...state.session,hinted:true}});
  if(action==='confidence'&&state.session&&!state.session.recall)save({...state,session:{...state.session,confidence:el.dataset.value}});
  if(action==='recall-submit'||action==='assess-submit'){
    const s=state.session;
    const next=action==='recall-submit'?submitRecall(state,s.draft,s.confidence,today()):submitAssessment(state,s.draft,s.confidence,today());
    if(next===state)notice='请先写下回忆（想不起也可如实写明），并选择答前信心。';
    else save(next);
  }
  if(action==='grade'){
    const next=gradeRecall(state,Number(el.dataset.score),state.session.correctionDraft,today());
    if(next===state)notice='请按原始回忆评分；0 / 1 分需要填写纠错说明，提示或选错不能评 2 分。';
    else save(next);
  }
  if(action==='assess-grade')save(gradeAssessment(state,Number(el.dataset.score),today()));
  if(action==='enroll'){
    const ids=[...root.querySelectorAll('[name="assessment-point"]:checked')].map(e=>e.value);
    if(!root.querySelector('#assessment-consent')?.checked)notice='请先确认暂缓样本复习，并如实标记额外接触。';
    else {
      const next=enrollAssessment(state,ids,Number(root.querySelector('#assessment-delay')?.value),today());
      if(next===state)notice='请至少选择一个可用知识点，并先完成当前修习。';
      else{save(next);notice='留存批次已建立，所选项目暂停到期复习。';}
    }
  }
  if(action==='assessment-start'){
    const next=startAssessment(state,el.dataset.id,today());
    if(next===state)notice='请先完成当前修习，并等待批次计划日期。';else{save(next);view='battle';}
  }
  if(action==='assessment-cancel'){save(cancelAssessment(state,el.dataset.id,today()));notice='未测项目已退出，恢复正常到期复习；该变式不再重复冒充未见题。';}
  if(action==='exposure'){save(recordExposure(state,el.dataset.id,today()));notice='已记录额外接触，相关结果不会计入严格合规保持。';}
  if(action==='export'){
    const blob=new Blob([JSON.stringify(exportLearning(state,today()),null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='zhongkui-memory-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notice='记录已导出；其中含你的原始回忆文字，请妥善保存。';
  }
  if(action==='answer'){save(answer(state,Number(el.dataset.index),today()));announce(state.session.feedback?.correct?'辨析正确，请对照原始回忆自评':'请核对要点并完成纠错');}
  if(action==='next')save(continueSession(state,today()));
  if(action==='leave')view='map';
  if(action==='finish'){save({...state,session:null});view=el.dataset.view;}
  if(action==='advance'||action==='advance-assessment'){
    if(state.session&&state.session.stage!=='result'){notice='请先完成当前修习，再快进日期。';}
    else if(state.assessments.some(b=>b.clock==='real'&&b.tasks.some(t=>['pending','responded'].includes(t.status))))notice='已有真实日期留存批次，暂不快进。可正常等待，或先退出这些队列再演示。';
    else {
      const assessmentDates=state.assessments.flatMap(b=>b.tasks.filter(t=>t.status==='pending').map(t=>t.due));
      const dates=(action==='advance-assessment'?assessmentDates:[...Object.entries(state.progress).filter(([id])=>!isHeld(state,id)).map(([,p])=>p.due),...assessmentDates]).sort();
      if(!dates.length)notice='没有可快进的待办日期。';
      else {
        const current=today(),target=dates[0]>current?dates[0]:current;
        let offset=state.dayOffset;
        while(dateKey(offset)<target&&offset<3650)offset++;
        save({...state,dayOffset:offset,session:null});view=action==='advance-assessment'?'validation':'review';
        notice='体验日期已到 '+today()+'。时间快进只用于演示。';
      }
    }
  }
  if(action==='reset'&&confirm('清空本浏览器中的进度、经验和演示日期？此操作不可撤销。')){save(freshState());view='map';notice='体验记录已清空。';}
  if(action==='sources'){notice='内容依据：《民法典》第179条、《行政处罚法》第9条、《刑法》第32—34条。关卡知识卡与作答解析均提供原文链接；示例题尚待专业教研复核。';}
  save(state);render();
  if(['nav','lesson','begin','next','finish','review','practice','advance','advance-assessment','resume','recall-submit','assess-submit','assess-grade','assessment-start'].includes(action)){document.querySelector('#main').focus();window.scrollTo({top:0,behavior:'instant'});}
});
render();
timingActive=view==='battle'&&state.session?.stage!=='result'&&!document.hidden;
document.addEventListener('visibilitychange',()=>save(state));
window.addEventListener('pagehide',()=>save(state));
setInterval(()=>{if(timingActive)save(state);},10000);
