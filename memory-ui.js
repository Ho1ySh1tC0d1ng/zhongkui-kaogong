import {pointById,recallById} from './content.js';
import {assessmentCandidates,assessmentSummary,heldPoints} from './domain.js';
const labelConfidence={low:'低',medium:'中',high:'高'};
export function confidencePicker(s) {
  return '<fieldset class="confidence"><legend>揭晓前，我有多确定？</legend>'+Object.entries(labelConfidence).map(([value,label])=>'<button type="button" class="secondary" data-action="confidence" data-value="'+value+'" aria-pressed="'+(s.confidence===value)+'">'+label+'信心</button>').join('')+'</fieldset>';
}
export function recallPanel(s,p,esc,assessment=false) {
  const prompt=assessment?recallById(p.id).assessment.prompt:recallById(p.id).prompt;
  return '<section class="recall-panel" aria-label="主动回忆"><span class="eyebrow">'+(assessment?'独立变式 · 先整批作答，后揭晓要点':'第一步 · 不看选项，先回忆')+'</span><h2>'+prompt+'</h2><label for="recall-answer">写下结论和判断依据；确实想不起可写“想不起”</label><textarea id="recall-answer" data-field="draft" rows="4" maxlength="3000" placeholder="用自己的话回答……">'+esc(s.draft||'')+'</textarea>'+confidencePicker(s)+'<p class="field-note">'+(assessment?'本轮无提示，全部回答后才展示答案。答复和信心会自动保存。':'本机保存你的原始回忆；文字不由程序自动判对，随后需对照要点自评。')+'</p><button class="primary" data-action="'+(assessment?'assess-submit':'recall-submit')+'">'+(assessment?'保存回答，继续检验':'锁定回忆，进入辨析')+' →</button></section>';
}
export function gradingPanel(s,p,q,esc) {
  const f=s.feedback;
  const criteria=recallById(p.id).criteria.map(c=>'<li>'+c+'</li>').join('');
  const highWrong=s.recall.confidence==='high'&&(!f.correct||f.score!==null&&f.score<2);
  return '<div class="feedback '+(f.correct?'positive':'negative')+'" role="status"><b>'+(f.correct?'辨析选项正确，还需核对原始回忆。':'先修正误区，再安排补练。')+'</b><p>'+q.explanation+'</p>'+(highWrong?'<p class="error-flag">高信心作答：请特别检查是否混淆了判断依据。</p>':'')+'<h3>回忆判分要点</h3><ul>'+criteria+'</ul><small><a href="'+p.source.url+'" target="_blank" rel="noopener noreferrer">'+p.source.name+' ↗</a></small></div>'+
    (f.graded?'<div class="grade-result" role="status">'+(f.qualified?'已记录 2 分独立正确（本人自评）。':'已记录 '+f.score+' 分；纠错已保存，本项会回流补练。')+(s.kind==='review'?(f.scheduleAdvanced?' 合格跨日首答已推进间隔。':' 本轮不延长复习间隔。'):'')+'</div><button class="primary next-button" data-action="next">'+(s.queue.length===1&&f.qualified?'完成修习':'继续捉妖')+' →</button>':
    '<div class="self-grade"><label for="correction-answer">纠错说明：我把什么混成了什么，区别依据是什么？</label><textarea id="correction-answer" data-field="correctionDraft" maxlength="3000" rows="3" placeholder="0 / 1 分时必须填写；请依据上面的要点修正。">'+esc(s.correctionDraft||'')+'</textarea><p class="field-note">按揭晓前的原始回忆评分，不按刚看完答案后的表现评分。选错或用过提示，不能评 2 分。</p><div class="grade-actions"><button class="secondary" data-action="grade" data-score="0">0 分 · 错误 / 未想起</button><button class="secondary" data-action="grade" data-score="1">1 分 · 部分 / 需帮助</button><button class="primary" data-action="grade" data-score="2" '+(!f.correct||s.hinted?'disabled':'')+'>2 分 · 独立且依据完整</button></div></div>');
}
export function assessmentBattle(state,today,esc) {
  const s=state.session,b=state.assessments.find(x=>x.id===s.batchId);
  const header='<div class="page-heading"><span class="eyebrow">'+(b.clock==='demo'?'演示批次 · 不计真实效果':'真实日期 · 本人自评')+'</span><h1>'+b.delay+' 天保持检验</h1><p>目标间隔从最近接触计算；检验不发 XP。全部回答后，再统一查看评分要点。</p></div>';
  if(s.stage==='result')return header+'<section class="result"><h2>本批作答与自评已保存</h2><p>完成 '+s.solved.length+' 项，记录包含实际间隔、额外接触和评分来源。不能据此声称已经证明学习效果改善。</p><button class="primary" data-action="finish" data-view="validation">查看保持记录 →</button></section>';
  if(s.stage==='assess-grade'){
    const d=s.drafts[s.gradeIndex],p=pointById(d.pointId);
    return header+'<section class="recall-panel"><span class="eyebrow">统一自评 '+(s.gradeIndex+1)+' / '+s.drafts.length+'</span><h2>'+p.title+'</h2><h3>揭晓前的回答</h3><p class="saved-answer">'+esc(d.text)+'</p><p class="field-note">信心：'+labelConfidence[d.confidence]+' · 实际间隔 '+d.delay+' 天'+(d.contaminated?' · 期间额外接触':'')+'</p><h3>核对要点</h3><ul>'+recallById(p.id).assessment.criteria.map(c=>'<li>'+c+'</li>').join('')+'</ul><p>'+p.summary+'</p><p class="field-note">0：错误或未想起；1：部分正确；2：结论与必要依据完整。自评不等于系统客观判分。</p><div class="grade-actions">'+[0,1,2].map(score=>'<button class="'+(score===2?'primary':'secondary')+'" data-action="assess-grade" data-score="'+score+'">'+score+' 分</button>').join('')+'</div></section>';
  }
  return header+recallPanel(s,pointById(s.queue[0]),esc,true);
}
export function memoryLab(state,today,esc) {
  const candidates=assessmentCandidates(state),summary=assessmentSummary(state);
  const busy=state.session&&state.session.stage!=='result';
  const totalByDelay=delay=>{
    const tasks=state.assessments.filter(b=>b.clock==='real'&&b.delay===delay).flatMap(b=>b.tasks),clean=tasks.filter(t=>t.status==='complete'&&t.clean);
    return '<tr><td>'+delay+' 天</td><td>'+tasks.length+'</td><td>'+tasks.filter(t=>t.status==='complete').length+'</td><td>'+tasks.filter(t=>t.status==='pending'||t.status==='responded').length+'</td><td>'+clean.filter(t=>t.score===2).length+' / '+clean.length+'</td></tr>';
  };
  return '<div class="page-heading"><span class="eyebrow">长期验证 · 独立留存队列</span><h1>隔一段时间，还能独立回答吗？</h1><p>保留未在日常练习中展示的变式题；分别选择 7 或 28 天队列。先做完一批，再揭晓要点。</p></div>'+
    '<div class="notice">这是个人保持记录，不是新旧方法对照试验。文字按本人自评；真实日期与演示分开。严格合规指版本一致、期间无已知额外接触、在目标日期首答。</div>'+
    '<section class="memory-summary"><h2>真实日期记录</h2><p>计划 '+summary.planned+' 项 · 已测 '+summary.tested+' 项 · 额外接触 '+summary.contaminated+' 项 · 退出 '+summary.cancelled+' 项</p><div class="table-scroll"><table><thead><tr><th>目标间隔</th><th>计划</th><th>已测</th><th>待完成</th><th>合规独立正确 / 合规已测</th></tr></thead><tbody>'+totalByDelay(7)+totalByDelay(28)+'</tbody></table></div><p class="field-note">无记录时显示 0 / 0，不显示虚构正确率。逾期、缺测、退出和额外接触均保留；演示批次不进入本表。</p></section>'+
    '<section class="enroll-panel"><h2>预留一批知识</h2><p>加入后暂停这些项目的到期复习；自由温习或重读仍可进行，但会标记额外接触。一次预留只选择一个延迟；另一队列须使用不同项目。</p>'+(candidates.length?'<fieldset class="sample-points"><legend>选择已练习、尚未用过独立变式的知识</legend>'+candidates.map(id=>'<label><input type="checkbox" name="assessment-point" value="'+id+'"> '+pointById(id).title+'</label>').join('')+'</fieldset><label class="delay-label">目标保持间隔 <select id="assessment-delay"><option value="7">7 天</option><option value="28">28 天</option></select></label><label class="consent"><input type="checkbox" id="assessment-consent"> 我会暂缓这些项目的复习；如在别处接触内容，会主动标记。</label><button class="primary" data-action="enroll" '+(busy?'disabled':'')+'>建立'+(state.dayOffset?'演示':'真实日期')+'留存批次</button>':'<p class="empty">先学习新知识，或等待新增独立评估题。已用过或退出批次的题不重复冒充未见题。</p>')+'</section>'+
    '<section class="batch-list"><h2>留存批次</h2>'+(state.assessments.length?state.assessments.map(b=>{
      const pending=b.tasks.filter(t=>t.status==='pending'),ready=pending.some(t=>t.due<=today),sameClock=(b.clock==='demo')===Boolean(state.dayOffset);
      return '<article class="assessment-batch"><div class="section-title"><h3>'+b.delay+' 天 · '+(b.clock==='demo'?'演示，不计真实效果':'真实日期')+'</h3><span>'+esc(b.id)+'</span></div>'+b.tasks.map(t=>'<div class="sample-row"><div><b>'+pointById(t.pointId).title+'</b><small>最近接触 '+t.lastExposureDay+' · 计划 '+t.due+' · '+({pending:'待检验',responded:'已回答待自评',complete:'已自评',cancelled:'已退出'}[t.status])+(t.status==='complete'?' · 实际 '+t.actualDelay+' 天 · '+t.score+' 分 · '+(t.clean?'合规':'非严格合规'):'')+(t.contaminated?' · 已标记额外接触':'')+'</small></div>'+(['pending','responded'].includes(t.status)?'<button class="text-button" data-action="exposure" data-id="'+t.pointId+'">标记额外接触</button>':'')+'</div>').join('')+'<div class="batch-actions">'+(pending.length?'<button class="primary" data-action="assessment-start" data-id="'+b.id+'" '+(!ready||!sameClock||busy?'disabled':'')+'>'+(ready?'开始到期检验':'等待计划日期')+'</button>':'')+(b.tasks.some(t=>['pending','responded'].includes(t.status))?'<button class="text-button" data-action="assessment-cancel" data-id="'+b.id+'" '+(busy?'disabled':'')+'>退出队列，恢复复习</button>':'')+'</div></article>';
    }).join(''):'<p class="empty">尚未建立批次，不会把闯关成绩当作长期保持证据。</p>')+'</section><button class="secondary" data-action="export">导出完整学习记录 JSON</button><p class="field-note">原始回忆文字仅保存在本浏览器；导出文件包含这些文字，请妥善保存。不同设备不自动同步。</p>';
}
export function recordMetrics(state) {
  const graded=state.history.filter(h=>!h.legacy&&h.score!==null&&h.score!==undefined&&h.clock==='real');
  const first=new Map();
  for(const h of graded)if(h.kind==='review'&&h.crossDayEligible&&!first.has(h.day+'|'+h.pointId))first.set(h.day+'|'+h.pointId,h);
  const records=[...first.values()],correct=records.filter(h=>h.score===2).length;
  return '<section class="memory-summary"><h2>真实日期的跨日首答</h2><p>独立正确 '+correct+' / '+records.length+' · 高信心失误 '+graded.filter(h=>h.confidence==='high'&&h.score<2).length+' 次</p><p>前台学习用时约 '+(state.studyMs.real/60000).toFixed(1)+' 分钟（真实日期）；演示约 '+(state.studyMs.demo/60000).toFixed(1)+' 分钟。</p><p class="field-note">用时估计覆盖学习与检验页面停留，暂停和后台不计；不等于专注时间，制卡或离线学习需另记。这是日常复习的本人自评，期间持续练习；不等于停止复习后的保持。旧版记录和演示作答不进入此统计。</p><button class="text-button" data-action="nav" data-view="validation">查看独立保持检验 →</button> <button class="text-button" data-action="export">导出完整记录</button></section>';
}
export const isHeld=(state,id)=>heldPoints(state).has(id);
export function historyRecord(h,esc) {
  return '<div class="knowledge-row"><span class="point-mark">'+(h.score===2?'✓':'↺')+'</span><div class="history-copy"><b>'+pointById(h.pointId).title+'</b><small>'+h.day+' · '+({lesson:'闯关',review:'到期复习',practice:'自由温习'}[h.kind])+' · '+(h.clock==='demo'?'演示':h.legacy?'旧版记录':'真实日期')+' · '+(h.score===null||h.score===undefined?'未自评':h.score+' 分本人自评')+'</small>'+(h.recall?'<details><summary>原始回忆与纠错</summary><p class="saved-answer">'+esc(h.recall)+'</p><p>答前信心：'+(labelConfidence[h.confidence]||'未记录')+'</p>'+(h.correction?'<p class="correction-note">纠错：'+esc(h.correction)+'</p>':'')+'</details>':'')+'</div><span class="status-tag">'+(h.hinted?'使用提示':h.legacy?'旧版选择题':h.score===2?'独立自评正确':h.score===null?'待核对':'需要补练')+'</span></div>';
}
