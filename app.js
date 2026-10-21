import {lessons,points,pointById,questionById} from './content.js';
import {freshState,restore,dateKey,duePoints,levelFor,startLesson,startReview,currentQuestion,answer,continueSession} from './domain.js';

const key='zhongkui-prototype-v1',root=document.querySelector('#app');
let state=freshState(),storageError=false,view='map',notice='';
try {state=restore(localStorage.getItem(key));} catch {storageError=true;}
if(state.session) view='battle';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>dateKey(state.dayOffset);
const icon=(name)=>({map:'山',review:'习',record:'录'}[name]);
function save(next) {
  state=next;
  try{localStorage.setItem(key,JSON.stringify(state));}catch{storageError=true;}
}
function ghost(symbol='惑',small=false) {
  return '<svg class="ghost '+(small?'small':'')+'" viewBox="0 0 260 250" aria-hidden="true"><ellipse cx="130" cy="225" rx="65" ry="10" fill="currentColor" opacity=".12"/><g class="ghost-body"><path d="M48 192Q24 134 62 84Q72 42 105 57Q139 19 173 61Q222 78 210 132Q236 163 205 201L184 183L165 209L140 190L115 210L91 188L69 205Z" fill="#d3dfbe" stroke="#183f34" stroke-width="5"/><path d="M73 81L53 44L104 67M170 65L207 37L195 91" fill="#b8c9a0" stroke="#183f34" stroke-width="5" stroke-linejoin="round"/><path d="M78 114L110 125M152 126L185 111" stroke="#183f34" stroke-width="8" stroke-linecap="round"/><path d="M102 161Q130 142 160 160" fill="none" stroke="#183f34" stroke-width="6"/><path d="M114 157L122 172L132 154" fill="#fff8e9"/><rect x="111" y="65" width="40" height="47" rx="3" fill="#b45135" transform="rotate(-9 130 80)"/><text x="131" y="96" text-anchor="middle" fill="#fff4dc" font-size="26" font-family="serif">'+symbol+'</text></g></svg>';
}
function shell(content) {
  const due=duePoints(state,today()).length;
  root.innerHTML='<div class="layout"><aside class="sidebar"><a class="brand" href="#" data-action="nav" data-view="map"><span class="seal">钟<br>馗</span><span>钟馗考公<small>易混点远征</small></span></a><div class="chapter-label">修习手札 / 第一卷</div><nav aria-label="主导航">'+[['map','捉妖地图'],['review','今日复习'],['record','修习记录']].map(([id,label])=>'<button class="nav-item '+(view===id?'active':'')+'" data-action="nav" data-view="'+id+'"><span class="nav-icon">'+icon(id)+'</span>'+label+(id==='review'?'<span class="nav-count">'+due+'</span>':'')+'</button>').join('')+'</nav><div class="mentor"><span class="mentor-mark">馗</span><div>先辨是非，再破迷障。<small>每次真正记住，都是一次进阶。</small></div></div><div class="prototype">体验原型 · v0.1<br>学习记录仅保存在本浏览器</div></aside><div class="workspace"><header><span>法律常识 <b>／</b> 行为与责任</span><div class="profile"><span class="level-badge">LV.'+levelFor(state.xp)+'</span><span>'+state.xp+' XP</span><div class="xp-track" aria-label="距离下次升级 '+(100-state.xp%100)+' XP"><i style="width:'+state.xp%100+'%"></i></div></div></header><main id="main" tabindex="-1">'+(notice?'<div class="notice" role="status">'+esc(notice)+'</div>':'')+(storageError?'<div class="notice">浏览器无法保存记录，本次进度可能在刷新后丢失。</div>':'')+content+'</main><footer><span>循序修习 · 温故知新</span><span>原创练习题 · 教研待复核 <button data-action="sources">查看依据</button></span></footer></div></div>';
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
function timeControls(){return '<details class="time-controls"><summary>体验工具 · 当前学习日期 '+today()+(state.dayOffset?'（已快进 '+state.dayOffset+' 天）':'')+'</summary><p>无需等到明天即可体验复习。快进会持久保存在本浏览器，只用于演示，不是真实学习天数。</p><button class="secondary" data-action="advance">快进到下一次复习</button> <button class="text-button" data-action="reset">清空体验记录</button></details>';}
function reviewView() {
  const ids=duePoints(state,today()),learned=Object.keys(state.progress);
  shell(heading('温故 · 收拢记忆','把昨日所学，留到明天。','答题后约按 1、3、7、14 天间隔复习；需要提示或答错会缩短间隔。')+
    '<section class="review-banner"><div><span class="eyebrow">今日待温习</span><div class="big-number">'+ids.length+'<small> 个知识点</small></div><p>'+(ids.length?'先尝试回忆，再看解析。不扣体力，不限重试。':learned.length?'今日暂无到期任务，可以自由温习或快进体验。':'完成第一关，就会生成你的复习安排。')+'</p></div><div class="review-actions"><button class="primary" data-action="review" '+(!ids.length?'disabled':'')+'>开始今日复习 →</button>'+(learned.length?'<button class="text-button" data-action="practice">自由温习 · 不改排期、不加 XP</button>':'<button class="text-button" data-action="lesson" data-id="1">先去第一关 →</button>')+'</div></section>'+
    '<div class="section-title"><h2>知识手札</h2><span>同题重复正确不代表稳定掌握</span></div><div class="knowledge-list">'+(learned.length?learned.map(id=>{const p=pointById(id),r=state.progress[id];return '<div class="knowledge-row"><span class="point-mark">'+(r.due<=today()?'↺':'✓')+'</span><div><b>'+p.title+'</b><small>'+r.reviewCount+' 次跨日无提示复测 · 下次 '+r.due+'</small></div><span class="status-tag">'+(r.due<=today()?'待复习':'已练习')+'</span></div>';}).join(''):'<div class="empty">你的第一张知识手札，正等着落笔。</div>')+'</div>'+timeControls());
}
function recordView() {
  shell(heading('修习 · 有迹可循','每一次回忆，都有回响。','练习与提示单独记录；这份手札不预测分数。')+
    '<div class="record-overview"><div><span>角色等级</span><strong>LV.'+levelFor(state.xp)+'</strong></div><div><span>累计经验</span><strong>'+state.xp+' <small>XP</small></strong></div><div><span>已收妖</span><strong>'+state.completed.length+' <small>/ 3</small></strong></div><div><span>跨日复习奖励</span><strong>'+state.rewardDays.length+' <small>次</small></strong></div></div>'+
    '<div class="section-title"><h2>最近作答</h2><span>最多保留最近 1,000 条</span></div><div class="knowledge-list">'+(state.history.length?[...state.history].reverse().slice(0,30).map(h=>'<div class="knowledge-row"><span class="point-mark">'+(h.correct?'✓':'↺')+'</span><div><b>'+pointById(h.pointId).title+'</b><small>'+h.day+' · '+({lesson:'闯关',review:'到期复习',practice:'自由温习'}[h.kind])+' · '+(h.repeat?'已见知识点':'首次练习')+'</small></div><span class="status-tag">'+(h.hinted?'使用提示':h.correct?'无提示正确':'需要补练')+'</span></div>').join(''):'<div class="empty">尚无作答记录。先去地图收下第一只妖。</div>')+'</div>'+timeControls());
}
function sourceLink(p){return '<a href="'+p.source.url+'" target="_blank" rel="noopener noreferrer">'+p.source.name+' ↗</a>';}
function battleView() {
  const s=state.session;
  if(!s){view='map';mapView();return;}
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
  const p=pointById(s.queue[0]),q=s.feedback?questionById(s.feedback.questionId):currentQuestion(state);
  const total=s.solved.length+s.queue.length;
  shell('<button class="text-button back" data-action="leave">← 暂停修习，进度保留</button><div class="battle-heading"><div><span class="eyebrow">'+(lesson?'第 '+s.lessonId+' 关':'温故检验')+'</span><h1>'+title+'</h1></div><span class="status-tag">已破 '+s.solved.length+' / '+total+' 道护盾</span></div>'+
    '<div class="battle-layout"><section class="arena '+(s.feedback?.qualified?'hit':'')+'"><div class="arena-title"><span>'+(lesson?lesson.monster:'遗忘之影')+'</span><small>'+ (s.feedback?.qualified?'护盾击破':s.feedback?'再辨一次':'识破误区，即可破障')+'</small></div>'+ghost(lesson?.symbol||'忆')+'<div class="shield-row">'+Array.from({length:total},(_,i)=>'<i class="'+(i<s.solved.length?'broken':'')+'">符</i>').join('')+'</div><div class="monster-health"><i style="width:'+s.queue.length/total*100+'%"></i></div><p>不扣体力，错题会回来陪你再练。</p></section>'+
    '<section class="question-panel" aria-label="答题区"><span class="eyebrow">'+p.title+(s.kind!=='lesson'?' · 复习题':'')+'</span><h2 id="question-title">'+q.prompt+'</h2><div class="options">'+q.options.map((o,i)=>'<button class="option '+(s.feedback?(i===q.answer?'correct':i===s.feedback.index?'wrong':''):'')+'" data-action="answer" data-index="'+i+'" '+(s.feedback?'disabled':'')+'><span>'+String.fromCharCode(65+i)+'</span>'+o+'</button>').join('')+'</div>'+
    (s.feedback?'<div class="feedback '+(s.feedback.correct?'positive':'negative')+'" role="status"><b>'+(s.feedback.qualified?'识破了，护盾正在消散。':s.feedback.correct?'提示帮助了你，再来一次无提示检验。':'误区现形，再辨一次。')+'</b><p>'+q.explanation+'</p><small>'+sourceLink(p)+'</small></div><button class="primary next-button" data-action="next">'+(s.queue.length===1&&s.feedback.qualified?'完成修习':'继续捉妖')+' →</button>':
      '<div class="hint-area">'+(s.hinted?'<p class="hint">'+p.hint+'</p>':'<button class="text-button" data-action="hint">求一张提示符</button>')+'<small>使用提示后，需要再做无提示检验。</small></div>')+'</section></div>');
}
function render(){if(view==='battle')battleView();else if(view==='review')reviewView();else if(view==='record')recordView();else mapView();}
function announce(message){document.querySelector('#announcer').textContent=message;}
root.addEventListener('click',event=>{
  const el=event.target.closest('[data-action]');
  if(!el||el.disabled)return;
  event.preventDefault();
  const action=el.dataset.action; notice='';
  if(action==='nav'){view=el.dataset.view;}
  if(action==='lesson'){
    if(state.session&&state.session.stage!=='result'){view='battle';notice='先继续当前修习；也可暂停后在手札中查看进度。';}
    else {save(startLesson(state,Number(el.dataset.id)));view='battle';}
  }
  if(action==='resume')view='battle';
  if(action==='review'||action==='practice'){
    if(state.session&&state.session.stage!=='result'){view='battle';notice='已恢复未完成的修习。';}
    else {const next=startReview(state,today(),action==='practice');save(next);if(next.session?.stage==='battle')view='battle';}
  }
  if(action==='begin')save({...state,session:{...state.session,stage:'battle'}});
  if(action==='hint'&&state.session&&!state.session.feedback)save({...state,session:{...state.session,hinted:true}});
  if(action==='answer'){save(answer(state,Number(el.dataset.index),today()));announce(state.session.feedback?.correct?'回答正确':'需要补练');}
  if(action==='next')save(continueSession(state,today()));
  if(action==='leave')view='map';
  if(action==='finish'){save({...state,session:null});view=el.dataset.view;}
  if(action==='advance'){
    if(state.session&&state.session.stage!=='result'){notice='请先完成当前修习，再快进日期。';}
    else {
      const dates=Object.values(state.progress).map(p=>p.due).sort();
      if(!dates.length)notice='先完成第一关，才会生成复习日期。';
      else {
        const current=today(),target=dates[0]>current?dates[0]:current;
        let offset=state.dayOffset;
        while(dateKey(offset)<target&&offset<3650)offset++;
        save({...state,dayOffset:offset,session:null});view='review';
        notice='体验日期已到 '+today()+'。时间快进只用于演示。';
      }
    }
  }
  if(action==='reset'&&confirm('清空本浏览器中的进度、经验和演示日期？此操作不可撤销。')){save(freshState());view='map';notice='体验记录已清空。';}
  if(action==='sources'){notice='内容依据：《民法典》第179条、《行政处罚法》第9条、《刑法》第32—34条。关卡知识卡与作答解析均提供原文链接；示例题尚待专业教研复核。';}
  render();
  if(['nav','lesson','begin','next','finish','review','practice','advance','resume'].includes(action)){document.querySelector('#main').focus();window.scrollTo({top:0,behavior:'instant'});}
});
render();
