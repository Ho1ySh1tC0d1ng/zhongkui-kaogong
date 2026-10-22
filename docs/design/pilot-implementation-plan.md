# 单知识点在线学习竖切 Implementation Plan

**Goal:** 一个官方法条知识点完成来源获取、AI草稿、格式校验、人工确认、本地发布、微信书笺学习、纠错与跨日排期，并有实际单元、源码变异和完整流程证据。

**Scope:** 单点“附加刑适用条件”；保留既有原型。实现可运行本地联网联调服务与小程序页面，不冒充已部署云服务。真实微信身份、跨公网双设备、广告支付为后续技术接入，首期不伪造。人工确认不可由AI代签；测试审核使用独立临时目录，实际草稿保持待本人确认。

**Files:** 在 /Users/guandata/Documents/work_space/zhongkui-kaogong 新建 pilot/content-contract.mjs（校验/版本/审核构建）、pilot/learning.mjs（纯状态机/判分/调度）、pilot/service.mjs（本地服务/身份/幂等记录）、scripts/content-pilot.mjs（来源抓取/格式化/草稿接入/审核CLI）、scripts/pilot-server.mjs、scripts/pilot-mutations.mjs、content/pilot-draft.json、content/pilot-source.json、miniprogram/pages/pilot/pilot.{js,json,wxml,wxss}、miniprogram/assets/zhongkui.svg、tests/pilot-content.test.mjs、tests/pilot-learning.test.mjs、tests/pilot-service.test.mjs、tests/wechat-pilot-flow.mjs。修改 package.json、scripts/wechat.mjs、miniprogram/app.json 与 index入口、相关构建回归测试和说明。生成资料在被忽略private/pilot和dist下，不读取或覆盖原学习存储。

**Acceptance:** 官方原文真实获取并hash；AI本次会话生成草稿记录输入/输出指纹，不伪装独立API调用；校验能阻断坏引用/答案/来源/陈旧审核；用户可预览确认发布；新题未答前不泄露答案；双项提交服务端判分、辅助/首答/修复分开；仅合格跨日首答推进3/7/14；单点没有穿插项时不立即刷题冒充独立修复；断网停止新作答、超时可幂等补查；书笺小程序实际编译和完整点击。未完成平台条件清楚报告。

**Validation:** wrapper运行 node --test tests/pilot-*.test.mjs；node scripts/pilot-mutations.mjs；npm test；node scripts/wechat.mjs build --test-account及check；node tests/wechat-pilot-flow.mjs。命令文件由下面任务创建后执行，均不是当前已有能力。期望核心指定非等价变异全部杀死、旧功能回归通过、微信流程结果记录；测试日期为注入夹具，不称真实长期收益。

## 架构与边界

学习内容和代码分离。服务读取经确认的版本；UI仅消费题面和提交后的反馈。公开引导可缓存，正式答题在线；本地联调身份显式标记，正式模式无密钥拒绝登录，不降级成假微信身份。服务端以注入Clock计算学习日，客户端不能传day/score推进。来源原文和审核hash绑定，变更后必须重新确认。当前工作为同一已授权原型的连续实现，保留其未提交内容，新增pilot路径隔离，不切换分支或复制缺失既有改动的独立checkout。

### Task 1: 官方来源与可审核内容工具
**Files:** content/pilot-source.json, content/pilot-draft.json, pilot/content-contract.mjs, scripts/content-pilot.mjs, tests/pilot-content.test.mjs。
**Behavior:** 从官网原文截取第34条，记录真实提取/hash/定位；本次AI生成内容可导入校验、预览审核，未确认不可用于正式学习。
**Steps:** 先一条失败测试证明未审核不可发布；最小实现并GREEN；再逐步加来源/引用/题型/题池/审核失效测试，生产真实来源草稿。人工确认页给出全部题目和来源，测试独立sandbox走确认。
**Validation:** node --test tests/pilot-content.test.mjs；真实fetch成功；validate与preview可运行，故意改坏答案失败。

### Task 2: 纯学习闭环
**Files:** pilot/learning.mjs, tests/pilot-learning.test.mjs。
**Behavior:** 诊断分流、示例/对比/两步渐隐、双项锁定后统一反馈、次日复习、记录持久化所需纯事件；单点补练延后不假穿插。
**Steps:** 为一次诊断错误→示例的行为写RED；GREEN后补其他分支及日期资格；保留所有已发生事件，首答幂等、辅助不可升级。
**Validation:** 精确日期金样、全部判分组合、同日/跨午夜、辅助、陈旧内容、非法动作和重复提交。

### Task 3: 在线服务与审核入口
**Files:** pilot/service.mjs, scripts/pilot-server.mjs, tests/pilot-service.test.mjs。
**Behavior:** 本地HTTP入口、明确联调身份、内容预览与本人确认、本地发布、服务器持久化学习事件与恢复；正式身份无配置拒绝。审核与学习角色分开，不由小程序获得运营写权限。
**Steps:** RED未审核内容不可开题；GREEN后端到端临时目录审核/发题/提交/重试/重启恢复；错误响应不回传凭据。
**Validation:** 真实HTTP集成，临时端口/目录，答案泄漏、鉴权、审核hash变化、幂等冲突与磁盘失败检查。

### Task 4: 国风小程序页面与构建
**Files:** miniprogram/pages/pilot、assets/zhongkui.svg、app.json、index入口、scripts/wechat.mjs、构建测试。
**Behavior:** 原型保留，新入口连本地服务；默认需要连接身份，清楚标联调；内容未确认显示等待审核；无必填键盘/无等待，具备网络/提交/反馈/记录状态。
**Validation:** 原测试回归、WXML/WXSS编译；微信真实页面按钮完成关键路径，读取服务端结果并比对，非仅模拟核心函数。

### Task 5: 源码变异、完整流程及交付
**Files:** scripts/pilot-mutations.mjs、tests/wechat-pilot-flow.mjs、docs/pilot-delivery.md。
**Behavior:** 临时复制源码后进行独立源码变异、跑测试判断，绝不修改工作区源码；完整E2E使用临时数据和测试号，恢复原页面/不触碰原存储。留存RED/GREEN、变异与流程报告。
**Validation:** 基线通过才能算mutant killed；报告killed/survived和错误；实际微信编译点击及持久化记录证据；自审修正本轮P0/P1后再回归。

## 风险与停止边界

实际草稿需本人确认，不能代审；先准备可预览的完整结果再请用户确认。官方来源不可得则保留准确失败，不改造非官方材料冒充。微信工具/服务授权失效应交付实际证据并说明，不把fake跑通说成微信通过。禁止正式上传/送审/支付/发布到公网。所有临时文件采用独立目录且只删除本轮创建的内容。

## 执行收尾（2026-10-21）

Task 1–5的本机联调实现已交付。实际77项单元/回归、20个定向非等价源码变异及10项微信真实HTTP流程检查通过；见目标项目docs/pilot-delivery.md与dist/pilot-evidence。已运行review-change-loop自审，修复来源查看漏记辅助、语义版本在途题、非法ID/版本校验及CSV导入未被服务读取等问题，无已知未处理的范围内P0/P1。

人工确认保持待执行，已准备localhost审核页和8题完整草稿。正式微信身份/公网云同步/广告支付与无人值守外部模型API不在这条本机竖切中冒充完成。测试临时目录审核与实际本人确认严格分开；未提交、推送或正式上线。

## P1 复审修订与验收（2026-10-21）

原“无已知P0/P1”结论由本次复审结果替代，以下三项须修复后复审。

1. **可信来源（Task 1/3）**：导入、校验、审核、服务启动与学习发题必须使用同一来源门禁。核对独立保存的官网响应快照、原始字节哈希、固定法条提取与来源元数据；候选数据自报哈希不能作为可信依据。缺失/损坏快照或原文变化均拒绝，不因官网暂不可达伪造成功；已有完好快照允许复核。用例覆盖引文及全部声明哈希同时替换、快照缺失/损坏、JSON/CSV导入及HTTP审核拒绝。
2. **版本契约（Task 1/2/3）**：每次发布变动必须递增内容版本；题干、选项、答案、依据、解析、示例/对比/渐隐和来源依据变化均保守视为语义变化，必须递增语义版本；同题ID内容变化必须递增题版本。仅展示标题等明确装饰字段允许非语义更新。审核比较已发布版本；学习任务绑定语义内容指纹，在途内容变化拒绝判分。恢复保留原始事实并标记失效，旧幂等响应不能复活旧版本。验收包含答案/条件变更但版本不变、同ID同题版本换内容、合规语义更新、装饰更新继续学习及重启后恢复。
3. **恢复收口（Task 3/4）**：网络中断、5xx和本机持久化失败保留未知结果请求及原幂等键；确定性冲突（内容/状态/幂等键等）撤销待重试请求并查询服务器最新状态，重查失败保留可再次恢复的入口，不冒充提交成功。覆盖两次重连、查询期间再次断网、离线期间版本更新/进度冲突、旧响应回放和再次正常作答。

**验证顺序**：先补失败的单元与HTTP边界测试，再最小修复；新增对应的有效源码变异，并跑原有全量回归；在微信测试工程实际编译/点击完整学习闭环，增加来源拒绝、断网遗留请求+进度冲突、语义更新失效与恢复后再次答题的流程验证。所有审核仅在临时测试目录，实际候选保持待本人确认。通过后逐项记录证据并复审P0/P1。


## P1 修复后复审（2026-10-21）

三项 P1 已落实并验证，当前本机竖切范围内未发现未解决的 P0/P1：

- 可信来源：共享门禁校验独立原始快照、提取结果与候选引用；伪造引文/自报哈希、缺失与损坏快照、JSON/CSV导入及HTTP审核拒绝均有断言。M21/M22破坏来源约束会被杀死。
- 版本：发布变动/语义变动/同题变动分层约束；学习状态和幂等结果同时绑定语义版本/内容指纹，旧事实保留但失效。M23/M24/M25/M28/M29覆盖约束退化；标题润色继续、答案更新不可重判旧题、显式升语义版本不可重放旧结果均通过。
- 恢复：确定性冲突清理旧请求并查最新状态；重查断网后可恢复，网络/5xx/持久化失败继续保留未知请求。M26/M27覆盖恢复退化，微信实际恢复后重新完成诊断和独立作答。

实际运行：全量84/84测试通过，29/29定向源码变异被杀死（基线通过、语法错误不计杀死），微信测试号15项真实HTTP/编译/点击流程检查通过，6张截图。测试日期、遗留请求和内容修订为受控夹具；不是实际长期记忆收益证据。构建19文件检查通过。测试退出恢复原pilot缓存、原页面及工程私有配置，无清理错误；本地服务已恢复，保留既有审核记录，本轮未替本人审核真实内容。

证据：目标项目dist/pilot-evidence/{mutations.json,wechat-flow.json}；本会话p1-unit.log、p1-mutations.log、p1-wechat-final.log。计划的项目内长期副本位于docs/design/pilot-implementation-plan.md。未提交、推送或对外发布；正式微信身份、云同步和广告支付仍按原范围后续接入。
