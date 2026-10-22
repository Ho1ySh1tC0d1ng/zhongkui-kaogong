// Reproducible local session-authored AI draft; publishing always requires operator review.
import fs from 'node:fs';
import {sources,hash,validate} from '../exams/content.mjs';
const registry=sources(new URL('../private/exams-v2/sources',import.meta.url).pathname),source=registry[0];
const defs=[
 ['classification','刑罚的两分','第三十二条','管制与罚金都属于刑罚，但分属主刑与附加刑。','主刑和附加刑不是“刑罚”和“行政处罚”的区别。','先判断是否刑罚，再区分主刑或附加刑。',[
 ['刑法第三十二条将刑罚分为哪两类？',['主刑和附加刑','行政处罚和刑罚']],['把主刑与附加刑并列称作刑罚的两类，是否正确？',['正确','错误']],['刑罚分类树的第一层应写什么？',['主刑／附加刑','轻罪／重罪']],['“主刑”和“附加刑”之间是什么关系？',['刑罚的两种分类','刑罚与行政处罚']],['某学习卡将刑罚只列为主刑，应如何补全？',['补入附加刑','无需补全']],['为刑罚分类图选一个完整标题。',['主刑及附加刑','只有主刑']]
 ]],
 ['principal','主刑的种类','第三十三条','管制、拘役、有期徒刑、无期徒刑、死刑属于主刑。','拘役属于主刑；罚金属于附加刑。名称短长不是判断条件。','用第三十三条逐项核对，勿把罚金放入主刑。',[
 ['以下哪一项属于主刑？',['拘役','罚金']],['判处有期徒刑，其刑罚类别是？',['主刑','附加刑']],['把“管制”归入哪一栏？',['主刑','附加刑']],['下列哪张卡应放入主刑书页？',['无期徒刑','没收财产']],['第三十三条列举的主刑包括哪项？',['死刑','剥夺政治权利']],['拘役与剥夺政治权利中，主刑是哪项？',['拘役','剥夺政治权利']]
 ]],
 ['additional','附加刑及独立适用','第三十四条','罚金、剥夺政治权利、没收财产是附加刑；附加刑也可以独立适用。','“附加”不等于“必须附随主刑”。罚金与罚款不同。','先识别第三十四条清单，再核对“也可以独立适用”。',[
 ['附加刑是否可以独立适用？',['可以','不可以']],['以下哪项是刑法列明的附加刑？',['罚金','拘役']],['“附加刑只能附随主刑”这一说法如何判断？',['错误','正确']],['某人把没收财产归为主刑，应移到哪栏？',['附加刑','主刑']],['不附随主刑时，附加刑能否适用？',['可以独立适用','一律不得适用']],['剥夺政治权利属于哪一类刑罚？',['附加刑','主刑']]
 ]]
];
const concepts=[],items=[];
for(const [id,title,locator,example,comparison,fade,qs] of defs){concepts.push({id,title,semanticRevision:1,example,comparison,fade});for(const [i,[prompt,labels]] of qs.entries()){items.push({id:id+'.'+i,lineage:id+'.'+i,revision:1,conceptId:id,kind:'single',policy:i===2?'answer_and_reason':'answer_only',purpose:['diagnostic','training','training','training','probe7','probe28'][i],prompt,options:labels.map((text,j)=>({id:j?'b':'a',text})).sort((a,b)=>i%2?b.id.localeCompare(a.id):a.id.localeCompare(b.id)),answer:'a',...(i===2?{reasons:[{id:'rule',text:'依据该条文的分类和适用条件'},{id:'name',text:'仅凭名称字面猜测'}],reasonAnswer:'rule'}:{}),explanation:example,hint:fade,sourceId:source.id,sourceLocator:locator,categories:['central','local','enforcement']});}}
const c={schemaVersion:2,id:'criminal-penalties',bookId:'national-civil-aptitude',title:'刑罚分类与适用边界',revision:1,source,generation:{kind:'session-ai-draft',inputHash:hash(source.quote),status:'draft'},concepts,items,groups:[{id:'classification-group',material:'请依照刑法第三十二至三十四条，对三张刑罚学习卡分别作出判断。',itemIds:['classification.1','principal.1','additional.1']}],trial:true,categories:['central','local','enforcement']};
const errors=validate(c,registry);if(errors.length)throw Error(JSON.stringify(errors));fs.writeFileSync(new URL('../content/exams-v2/chapter-draft.json',import.meta.url),JSON.stringify(c,null,2)+'\n');console.log('18题、3知识点草稿已生成，未审核、未发布。');
