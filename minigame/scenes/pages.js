const text=(value,extra={})=>({kind:'text',text:value,...extra});
const button=(label,action,extra={})=>({kind:'button',text:label,action,...extra});
const titles={room:'书斋',learn:'修习',tree:'知行树',collection:'藏阁',profile:'我的书笺'};
function pages(scene,v,ui){
 if(!v)return [text('灯火已候，静待开卷。',{size:25}),text('正在连接学习服务……'),text('云端不可用时不会伪造学习记录。')];
 const t=ui.repair&&v.task?{...v.task,phase:'question',kind:'learning',items:v.task.items.filter((q,i)=>!v.task.feedback[i].passed)}:v.task,blocks=[];
 if(scene==='room'){
  blocks.push({kind:'hero'},text('一卷一得，积学成林',{size:25}),text('行测 · 固定完整试学章节',{tone:'red'}),text(v.chapter),text('从回忆开始，在纠错中理解。没有强制等待，答题之后才揭晓。'));
  if(t&&!['done'].includes(t.phase))blocks.push(button('续上书笺 · 继续当前学习',{type:'scene',scene:'learn'}));
  blocks.push(button('提灯夜巡 · 以学过关',{type:'patrol'}));
  for(const c of v.concepts)blocks.push(button((c.learned?'再研':'启卷')+' · '+c.title,{type:'start',conceptId:c.id},{sub:c.due?'复习日 '+c.due:'先诊断，再示例、对比与渐隐'}));
  blocks.push(button('温故 · '+v.due+' 个知识点到期',{type:'review'},{disabled:!v.due}),button('展开知行树 · 查看薄弱项',{type:'scene',scene:'tree'}));
 }
 if(scene==='learn'){
  if(!t)blocks.push(text('请先从书斋选择一个知识点。'),button('回书斋选册',{type:'scene',scene:'room'}));
  else if(t.day!==v.day)blocks.push(text('旧书笺已跨日，保存事实后重新启卷。'),button('归档旧书笺',{type:'resume'}));
  else if(['example','compare','fade'].includes(t.phase)){
   const labels={example:'一 · 完整示例',compare:'二 · 案例对比',fade:'三 · 提示渐隐'};
   blocks.push(text(labels[t.phase],{size:25}),text(t.material));
   if(t.phase==='example')blocks.push(text('理解分类与依据后，进入对比判断。'),button('我来对比两张案例',{type:'next'}));
   else{
    blocks.push(text(t.teaching?.prompt||'教学材料待补齐',{size:21}));
    for(const o of t.teaching?.options||[])blocks.push(button(o.text,{type:'teach',choice:o.id}));
    if(t.teachingFeedback?.passed===false)blocks.push(text('再看一眼上面的依据，比较条件后重选。',{tone:'red'}));
   }
  }else if(['diagnostic','question'].includes(t.phase)){
   const index=Math.min(ui.questionIndex||0,t.items.length-1),q=t.items[index],a=ui.answers[q.id]||{};
   blocks.push(text(t.kind==='assessment'?'启卷验学 · 未见变式':t.phase==='diagnostic'?'先忆一问':'提灯答卷',{size:25}),text('第 '+(index+1)+' / '+t.items.length+' 题 · '+(t.kind==='learning'?'教学辅助练习':'独立作答')));
   if(t.sharedMaterial)blocks.push(text(t.sharedMaterial,{tone:'muted'}));
   blocks.push(text(q.prompt,{size:22}));
   for(const [i,o] of q.options.entries())blocks.push(button(String.fromCharCode(65+i)+'  '+o.text,{type:'select',field:'answer',id:q.id,value:o.id},{selected:Array.isArray(a.answer)?a.answer.includes(o.id):a.answer===o.id}));
   if(q.policy==='answer_and_reason'){
    blocks.push(text('再选依据，结论和依据一起判定。',{tone:'muted'}));
    for(const o of q.reasons||[])blocks.push(button(o.text,{type:'select',field:'reason',id:q.id,value:o.id},{selected:a.reason===o.id}));
   }
   if(q.kind==='fill')blocks.push(button('填写短词或数字',{type:'input',id:q.id}));
   if(q.policy==='answer_and_steps')blocks.push(button('填写关键步骤（分号分隔）',{type:'steps',id:q.id}));
   if(q.shownHint)blocks.push(text('点拨：'+q.shownHint,{tone:'red'}));
   else blocks.push(button('请钟馗点拨 · 免费，记为辅助',{type:'hint'},{secondary:true}));
   if(index>0)blocks.push(button('上一张',{type:'question',index:index-1},{secondary:true}));
   if(index<t.items.length-1)blocks.push(button('记下选择，继续下一张',{type:'question',index:index+1}));
   else blocks.push(button(t.items.length>1?'整组提交 · 统一揭晓':'封笺作答 · 揭晓',{type:'submit'}));
   blocks.push(text('可随时修改选择；整组提交前不显示解析。',{tone:'muted'}));
  }else{
   blocks.push(text('开笺 · 校正所学',{size:25}));
   for(const [i,q] of t.items.entries()){
    const r=t.feedback?.[i];
    blocks.push(text(q.prompt,{size:21}),text(r?.passed?(r.qualified?'答对 · 独立通过':'答对 · 辅助或同日补练'):'尚有偏差 · 看依据再修习',{tone:r?.passed?'green':'red'}));
    if(r&&!r.reasonCorrect)blocks.push(text('结论与依据需同时正确；本次依据尚未通过。',{tone:'red'}));
    blocks.push(text(q.explanation||''),text('原文定位：'+q.sourceLocator,{tone:'muted'}));
   }
   blocks.push(button('深度讲解 · 示例→对比→渐隐',{type:'learn'}));
   if(t.kind==='review'&&!t.repairResult?.every(r=>r.passed)&&t.feedback?.some(r=>!r.passed))blocks.push(button('依原文纠错 · 只补原槽基础奖',{type:'repair'}));
   blocks.push(button('穿插其他知识 · 回书斋',t.phase==='done'?{type:'scene',scene:'room'}:{type:'finish'}),button('收赏离场 · 保存已得',{type:'bank'}));
  }
 }
 if(scene==='tree'){
  blocks.push(text('知行树 · 薄弱枝优先',{size:25}),{kind:'tree'},text('绿意按独立作答对错比例呈现；曾错留痕。辅助练习为中性，不冒充掌握。',{tone:'muted'}));
  for(const branch of v.branches){blocks.push(text(branch.title,{size:22}));for(const leaf of branch.leaves)blocks.push(button((leaf.green===null?'待独立验证':leaf.green+'% 绿意')+(leaf.scar?' · 曾错':'')+' · '+leaf.itemId,{type:'leaf',conceptId:branch.id,itemId:leaf.itemId},{secondary:true}));}
  if(!v.branches.length)blocks.push(text('答过的题才会长成叶片。先去启卷吧。'));
 }
 if(scene==='collection'){
  blocks.push(text('藏阁 · 永久纪念',{size:25}),text('铜钱来自学习，不能充值或兑现。主题奖池常驻，重复藏品返还 2 枚铜钱。'),text('心愿累计 5 次开启保底；提前命中即完成本次心愿。当前进度 '+v.collection.pity+'/5'));
  for(const item of v.pool)blocks.push(button(item.name+' · '+Math.round(item.probability*100)+'%',{type:'wish',itemId:item.id},{sub:v.collection.wish===item.id?'已设为心愿':'点此设为心愿',selected:v.collection.wish===item.id}));
  blocks.push(button('启一匣 · 10 铜钱',{type:'draw'},{disabled:v.balance<10}));
  for(const id of Object.keys(v.collection.owned)){const item=v.pool.find(p=>p.id===id);blocks.push(button((v.collection.equipped===id?'已陈列 · ':'陈列 · ')+item.name,{type:'equip',itemId:id}));}
 }
 if(scene==='profile'){
  blocks.push(text('我的书笺',{size:25}),text(v.adfree?'已拥有有效免广告权益':'免费试学 · 当前无真实付费入口'),text('番茄钟默认开启，仅计算前台学习时间；休息和广告失败都不会影响答题。'),button(ui.timerPaused?'恢复番茄钟':'暂停番茄钟',{type:'timer'}),button('抽一支吉签',{type:'fortune'}));
  if(v.fortune)blocks.push(text(v.fortune.rank,{size:28,tone:'red'}),text(v.fortune.message));
  blocks.push(text('长期验证 · 未见变式记录',{size:22}),text('7／28天抽检与普通复习分开记录。辅助结果不计独立正确率；模拟日期只用于流程测试。'));
  for(const [probe,title] of [['probe7','7天'],['probe28','28天']]){const all=(v.assessments||[]).filter(a=>a.probe===probe),independent=all.filter(a=>!a.assisted);blocks.push(text(title+'：独立样本 '+independent.length+'，'+(independent.length?'正确率 '+Math.round(independent.filter(a=>a.qualified).length/independent.length*100)+'%':'尚无独立结果'),{tone:'muted'}));}
  for(const a of v.assessments||[])blocks.push(text(a.day+' · '+a.conceptId+' · '+(a.qualified?'独立通过':a.assisted?'辅助完成':'尚未通过')));
  if(!v.assessments?.length)blocks.push(text('尚无长期抽检结果。学习后将按服务端日期安排。',{tone:'muted'}));
  blocks.push(text('当前连接：'+v.scope+' · '+v.cloud,{tone:'muted'}));
 }
 return blocks;
}
module.exports={pages,titles};
