// Run through playwright-cli run-code --filename in an isolated named test session.
// Uses only its own local test records; default test server is 127.0.0.1:8771.
async (page) => {
  const checks=[],errors=[];
  const output='/tmp/zhongkui-memory-prototype';
  const ok=(condition,name)=>{if(!condition)throw new Error(name);checks.push(name);};
  const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('zhongkui-prototype-v1')));
  const click=action=>page.locator('[data-action="'+action+'"]').first().click();
  const nav=view=>page.locator('nav [data-view="'+view+'"]').click();
  const nextQuestion=()=>page.evaluate(async()=>{const d=await import('/domain.js'),c=await import('/content.js'),s=JSON.parse(localStorage.getItem('zhongkui-prototype-v1'));return {answer:d.currentQuestion(s)?.answer,criteria:c.recallById(s.session.queue[0])?.criteria.join('；')};});
  async function completeStudy(){
    for(let i=0;i<40;i++){
      const s=await state();if(s.session.stage==='result')return;
      if(!s.session.recall){const q=await nextQuestion();await page.locator('#recall-answer').fill(q.criteria);await page.getByRole('button',{name:'中信心',exact:true}).click();await click('recall-submit');}
      const current=await state();
      if(!current.session.feedback){const q=await nextQuestion();await page.locator('[data-action="answer"][data-index="'+q.answer+'"]').click();}
      if(!(await state()).session.feedback.graded)await page.locator('[data-action="grade"][data-score="2"]').click();
      await click('next');
    }
    throw new Error('study did not terminate');
  }
  async function enroll(ids,delay){await nav('validation');for(const id of ids)await page.locator('[name="assessment-point"][value="'+id+'"]').check();await page.locator('#assessment-delay').selectOption(String(delay));await page.locator('#assessment-consent').check();await click('enroll');}
  async function advance(action='advance'){await page.locator('.time-controls summary').click();await click(action);}
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8771');
  await nav('map');await page.locator('.time-controls summary').click();
  page.once('dialog',dialog=>dialog.accept());await click('reset');
  ok((await state()).xp===0&&(await state()).dayOffset===0,'test-profile reset clears progress and demo date');
  await page.reload();await nav('validation');
  ok((await page.locator('main').innerText()).includes('0 / 0'),'empty real retention denominator is honest');
  await nav('map');await click('lesson');await click('begin');
  ok(await page.locator('[data-action="answer"]').count()===0,'options hidden until recall is locked');
  await click('recall-submit');ok((await page.locator('main').innerText()).includes('请先写下回忆'),'blank recall blocked');
  await page.locator('#recall-answer').fill('我把返还财产误记成了处罚。');await page.getByRole('button',{name:'高信心',exact:true}).click();await page.reload();
  ok(await page.locator('#recall-answer').inputValue()==='我把返还财产误记成了处罚。','draft survives reload');
  ok(await page.getByRole('button',{name:'高信心',exact:true}).getAttribute('aria-pressed')==='true','confidence survives reload');
  await click('recall-submit');const q=await nextQuestion();await page.locator('[data-action="answer"][data-index="'+((q.answer+1)%3)+'"]').click();
  ok(await page.locator('[data-action="grade"][data-score="2"]').isDisabled(),'wrong choice blocks independent score');
  ok(await page.locator('[data-action="next"]').count()===0,'cannot skip feedback self-grade');
  await page.locator('[data-action="grade"][data-score="0"]').click();ok((await page.locator('main').innerText()).includes('需要填写纠错说明'),'correction required');
  await page.locator('#correction-answer').fill('应区分民事权利恢复与惩戒，不能只因涉及财产认定处罚。');await page.locator('[data-action="grade"][data-score="0"]').click();await click('next');
  ok((await state()).session.solved.length===0,'wrong response retains shield and returns to queue');
  await click('hint');await page.locator('#recall-answer').fill('根据责任性质分类，不仅看是否付款。');await page.getByRole('button',{name:'低信心',exact:true}).click();await click('recall-submit');const hinted=await nextQuestion();await page.locator('[data-action="answer"][data-index="'+hinted.answer+'"]').click();
  ok(await page.locator('[data-action="grade"][data-score="2"]').isDisabled(),'hinted answer cannot count as independent');
  await page.locator('#correction-answer').fill('赔偿损失属于民事责任，不能只看付款形式。');await page.locator('[data-action="grade"][data-score="1"]').click();await click('next');
  await completeStudy();ok((await state()).xp===20,'first lesson finishes after corrected unassisted retry');
  ok((await state()).history.some(h=>h.score===0&&h.correction),'correction saved with raw answer');
  await page.locator('[data-action="finish"][data-view="map"]').click();await page.locator('[data-action="lesson"][data-id="2"]').first().click();await click('begin');await completeStudy();await page.locator('[data-action="finish"][data-view="review"]').click();
  await enroll(['c1'],7);await advance('advance-assessment');
  ok((await state()).dayOffset===0,'real pending batch blocks demonstration time travel');
  await click('assessment-cancel');ok((await state()).assessments[0].tasks[0].status==='cancelled','withdrawal remains in evidence');
  await advance();ok((await state()).dayOffset===1,'review demo advances to next day');
  await enroll(['c2','a1'],7);await enroll(['c3'],28);
  ok((await state()).assessments[1].clock==='demo'&&(await state()).assessments[2].delay===28,'separate demo 7/28-day cohorts');
  await page.locator('[data-action="exposure"][data-id="c2"]').click();ok((await state()).assessments[1].tasks[0].contaminated,'external exposure marked');
  await nav('review');await click('review');
  const reviewPoint=(await state()).session.queue[0];
  await page.locator('#recall-answer').fill('暂时想不起，按印象选。');await page.getByRole('button',{name:'低信心',exact:true}).click();await click('recall-submit');const rq=await nextQuestion();await page.locator('[data-action="answer"][data-index="'+((rq.answer+1)%3)+'"]').click();await page.locator('#correction-answer').fill('按标准核对责任性质，不能只凭名称。');await page.locator('[data-action="grade"][data-score="0"]').click();await click('next');await completeStudy();
  const reviewed=await state();ok(reviewed.progress[reviewPoint].step===0&&reviewed.progress[reviewPoint].reviewCount===0,'same-session correction never extends failed interval');
  await page.locator('[data-action="finish"][data-view="review"]').click();await nav('validation');await advance('advance-assessment');
  const seven=await state();ok(seven.dayOffset===7,'holdout advances to target 7 days since last exposure');
  await page.locator('[data-action="assessment-start"][data-id="retention-2"]').click();
  ok(await page.locator('[data-action="hint"]').count()===0&&await page.locator('[data-action="answer"]').count()===0,'assessment has no hint or choice cues');
  await page.locator('#recall-answer').fill('依据款项性质、对象和来源判断。');await page.getByRole('button',{name:'中信心',exact:true}).click();await click('assess-submit');
  ok((await state()).session.stage==='battle'&&await page.locator('[data-action="assess-grade"]').count()===0,'first response cannot reveal whole-batch answers');
  await page.reload();ok((await state()).session.drafts.length===1,'partial assessment survives reload');
  await page.locator('#recall-answer').fill('罚款与罚金性质不同，分别归入行政和刑事体系。');await page.getByRole('button',{name:'高信心',exact:true}).click();await click('assess-submit');
  ok((await state()).session.stage==='assess-grade','criteria appear only after complete response batch');
  await page.locator('[data-action="assess-grade"][data-score="2"]').click();await page.reload();ok((await state()).session.gradeIndex===1,'assessment grading resumes after reload');await page.locator('[data-action="assess-grade"][data-score="2"]').click();
  ok((await state()).assessments[1].tasks[0].clean===false&&(await state()).assessments[1].tasks[1].clean===true,'contaminated and clean records retained separately');
  await page.locator('[data-action="finish"][data-view="validation"]').click();await advance('advance-assessment');ok((await state()).dayOffset===28,'28-day cohort was not tested at 7 days');
  await page.locator('[data-action="assessment-start"][data-id="retention-3"]').click();await page.locator('#recall-answer').fill('违约金属于民事责任方式，罚金属于刑事附加刑。');await page.getByRole('button',{name:'高信心',exact:true}).click();await click('assess-submit');await page.locator('[data-action="assess-grade"][data-score="2"]').click();await page.locator('[data-action="finish"][data-view="validation"]').click();
  ok((await state()).assessments[2].tasks[0].actualDelay===28,'actual delay exported accurately');
  const table=await page.locator('.memory-summary table').innerText();ok(!table.includes('1 / 1')&&table.includes('0 / 0'),'demo results excluded from real summary');
  await page.screenshot({path:output+'/desktop-validation.png',fullPage:true,animations:'disabled'});
  const downloadEvent=page.waitForEvent('download');await click('export');const download=await downloadEvent;await download.saveAs(output+'/browser-learning-record.json');ok(download.suggestedFilename().endsWith('.json'),'JSON export downloads successfully');
  await nav('review');const before=await state();await click('practice');await completeStudy();const after=await state();ok(before.xp===after.xp&&Object.entries(before.progress).every(([id,p])=>after.progress[id].due===p.due&&after.progress[id].step===p.step),'free practice never changes schedule or XP');
  await page.locator('[data-action="finish"][data-view="review"]').click();await nav('map');await page.locator('[data-action="lesson"][data-id="3"]').first().click();await click('begin');
  await page.setViewportSize({width:390,height:844});await page.locator('#recall-answer').fill('先写主刑与附加刑的区别。');await page.getByRole('button',{name:'中信心',exact:true}).click();await page.screenshot({path:output+'/mobile-recall.png',fullPage:true,animations:'disabled'});
  ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'mobile recall has no page overflow');
  await click('leave');await click('resume');ok(await page.locator('#recall-answer').inputValue()==='先写主刑与附加刑的区别。','pause and resume retain draft');await completeStudy();await page.locator('[data-action="finish"][data-view="review"]').click();
  await nav('validation');ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'mobile validation has no page overflow');await page.screenshot({path:output+'/mobile-validation.png',fullPage:true,animations:'disabled'});
  await nav('record');ok((await page.locator('main').innerText()).includes('真实日期的跨日首答'),'record view exposes correct daily metric definition');
  ok(errors.length===0,'no browser page errors');
  ok((await state()).studyMs.real>0&&(await state()).studyMs.demo>0,'foreground duration estimates separate real and demo');
  const result={checks,passed:checks.length,errors,finalXP:(await state()).xp,browser:'isolated Chrome via Playwright CLI',clock:'future-day flows use visible demo clock; not actual memory evidence'};
  await page.evaluate(value=>{window.__zkMemoryTest=value;},result);
  return result;
}
