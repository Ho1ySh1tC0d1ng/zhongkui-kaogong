# 私人考试资料渐进生成系统 Implementation Plan

**Goal:** 用户确认考试范围后启动有预算上限的私人任务，首个“1知识点＋6道合格题＋完整教学”通过检查即能学习，后续继续生成；阅读资料和少量合格题可独立导入使用，断线/重启不丢交付或重复扣分。

**Scope:** 实施考试候选建档、来源证据、知识树/前置、三类导入、生成与质量检查、两轮有界修复、单元交付、免费学习、恢复与误题处置。先本机隔离积分，再受控真实模型和云试运行。用户已暂停付费细则讨论：不启用真实订单/收费，不实现未确认的续费升级/预占跨到期条款，不把候选方案当产品承诺。当前仅编写计划，不实施。

**Files:** 目标仓库为 `/Users/guandata/Documents/work_space/zhongkui-kaogong`，下文文件路径均相对此根；第3节列出现有/拟新建路径。辅助运行器为 `/Users/guandata/Documents/work_space/codex-agent-helper/scripts/with-node.sh`。保留所有既有改动，包括本次会话设计文件和 `docs/wechat/submission-materials/`，不提交、推送、部署或处理无关送审材料。

**Acceptance:** M1本机可从候选目标到首单元可学、并行后续及隔离失败；M2真实来源/模型调用和三类导入可追溯且预算有界；M3真实小游戏交互、离线/恢复和旧书册兼容；M4云端身份/事务/后台任务验证后，在明确考试范围按60知识点专业复核、85%首次通过和95%最终交付试运行。达标证据按阶段分别交付，不混同本机、云端、模型质量及真实支付。

**Validation:** 每个行为任务先建立聚焦失败检查，再改到通过；使用下列真实运行器和 Node `--test` 对本任务新增文件执行，已有回归使用 `npm run test:exams`、`npm run test:minigame`；最终 `npm test`。新增测试文件是计划交付物，任务实施前不存在，不能现在宣称命令已通过。文档本轮只做链接、路径、依赖、决策与格式检查。

日期：2026-10-22。计划状态：尚未执行。使用 `$writing-plans`；计划本身不授权实现、安装依赖、付费调用、云写入或公开发布。已有项目约束和会话授权仍适用；实际外部动作只在其具体授权/能力已满足时执行，不为设计文件重新索取已给授权。

## 1. 输入设计与可实施边界

- [架构及C01—C21确认需求](private-ai-exam-architecture-v1.md)。
- [内容流水线](private-ai-content-streaming-v1.md)。收费冲突以最新架构C14/C15为准：正常共享/首次生成可计费，失败不等于免费；自动修复/重复调用/技术故障额外费用归平台。
- [质量试运行方案](private-ai-quality-acceptance-v1.md)。只将60知识点、专业复核、85%首次与95%最终交付视作用户已确认门槛，其他专项样本、抽查比例和时限仍为建议。
- [会员订单候选边界](membership-order-boundaries-v1.md)、[跨到期预占候选规则](point-reservation-expiry-v1.md)仅记录待讨论项，**不是本轮实施依据**。
- 运行平台沿用微信小游戏；不迁回普通小程序，不更换AppID/环境。`docs/design/minigame-migration-plan.md` 和 `docs/testing/minigame-platform-evidence.md` 的云ret=1000、UI等记录只是历史证据，执行前重新核实必要事实，不连续重试同一阻塞。

### 本计划采用的首批工程边界

这些是便于验证的最小实现范围，不宣称用户已选择最终全量能力：

1. 首个真实案例为“系统架构设计师”的**教材证据支持的局部文字客观知识**，不声称覆盖完整考纲或案例/论文。
2. 首批自动生成采用现有已可表达的单选及可选依据判定；其他题型保留现有免费书册行为，生成器只在明确支持的题型内工作。多解/需要主观评分的目标明确不支持。
3. 导入先接受UTF-8 TXT/Markdown和显式结构化JSON；HTML仅作为受控来源适配器输出。PDF文字层、OCR、扫描图片、复杂图表另列扩展任务，不借纯文字转换宣称已支持教材PDF。
4. 已有公共免费书册继续人工来源审核；私人内容经统一机器门槛后交付，不能修改旧公共approve策略来旁路审核。
5. 本机worker先每次处理一个就绪步骤，优先首单元；任务规模从确认计划和测试配置读取，不固化未确认的3/10或并发1/2会员规格。
6. 积分采用无现金价值的隔离测试批次，任务期间不触发会员到期/结转。真实计价表保持版本化配置；首批只有实际实现并计量的服务可报价。未解决有效期规则不进入真实用户账。
7. 脱机测试全部注入供应商替身；真实模型试验需有可用服务端凭据、明确本次调用预算及获准处理资料，缺失时本机工作继续，真实调用阶段记录具体缺口。

## 2. 实施顺序和阶段退出条件

| 阶段 | 任务 | 可独立验收的结果 | 不包含 |
|---|---|---|---|
| M1 本机纵向闭环 | T01→T02/T03→T04→T05→T06 | 隔离HTTP身份下确认目标、预占测试积分、首单元提交后可学，后续仍运行；重启/重复请求不双扣 | 真实模型、真实云和支付 |
| M2 证据与质量 | T07→T08，T09依赖T02/T03/T05/T07 | 有范围/正文双证据，出题规格、盲解、修复成本限制；三种导入不自动补题 | 任意考试、任意文件格式保证 |
| M3 小游戏与版本维护 | T10→T11→T12 | 游戏内目标/预算/进度、部分可学、普通阅读/练习；新大纲对照、误题停发、积分恢复 | 真实会员销售、自动推送给他人 |
| M4 受控云试运行 | T13→T14 | 真身份隔离、短事务和恢复、真设备；60知识点专业验收与费用报告 | 未核验支付/公开发布 |
| 后置扩展 | T15 | 文本PDF/OCR/更多题型逐类适配与验收 | 不影响M1—M4已支持范围交付 |

依赖可用于安排工作，不授权多Agent或并行分支；默认单人/单Agent执行。T02与T03分别建立内容/账本契约，均通过后才接交付事务。T13的真实云环境若仍阻塞，可完成本机/适配器契约，不能声称M4完成。

## 3. 文件和责任地图

下列“新增”均为拟实施文件，不在本轮创建代码。不要额外建立通用utils或第二套学习领域规则。

| 路径 | 操作 | 职责 |
|---|---|---|
| `exams/content.mjs`、`exams/account.mjs`、`exams/review.mjs` | 修改 | 保留已有领域规则；内容适配、冻结发题版本、免费学习与增量兼容 |
| `exams/service.mjs` | 修改 | 保留本机公共审核；新增薄接口和私有用例路由 |
| `exams/private-content.mjs` | 新增 | 三种交付形态、单元/题目版本、私有DTO、容量和质量报告绑定 |
| `exams/exam-catalog.mjs`、`exams/knowledge-tree.mjs` | 新增 | 候选档案/范围确认；稳定概念与目录映射/前置/对照 |
| `exams/point-wallet.mjs` | 新增 | 定点测试积分、预占/正常计量/释放/补偿幂等，与铜钱隔离 |
| `exams/generation-jobs.mjs`、`exams/generation-worker.mjs` | 新增 | 任务状态、首单元优先、租约/检查点/两种预算、可恢复执行 |
| `exams/private-delivery.mjs`、`exams/private-store.mjs` | 新增 | 交付/计量短事务用例；同库本机持久化与存储端口 |
| `exams/source-evidence.mjs`、`exams/providers/deepseek.mjs` | 新增 | 受控来源/快照/定位/冲突；模型/搜索边界及真实usage |
| `exams/content-quality.mjs`、`exams/content-import.mjs` | 新增 | 出题规格、核心检查/盲解/修复；文本与JSON导入三形态 |
| `exams/content-maintenance.mjs` | 新增 | 问题报告、精确停发/撤回、影响分析、补偿回执 |
| `minigame/runtime/transport.js`、`minigame/runtime/app.js`、`minigame/scenes/pages.js` | 修改 | 新用例请求、页面/输入、进度恢复、阅读/练习；不能破坏原作答outbox |
| `scripts/minigame.mjs`、`scripts/minigame-fixture.mjs`、`scripts/exams-server.mjs` | 按任务修改 | 构建边界、隔离本机演示、服务组合，不自动审核真实内容 |
| `tests/fixtures/private-ai/` | 新增 | 有明确synthetic标记的本机夹具、故障/冲突/版本样本；不放密钥或用户材料 |
| `tests/exams-ai-*.test.mjs`、`tests/minigame-private-*.test.mjs` | 新增 | 以下任务精确列出，用现有Node测试入口即可发现 |
| `tests/wechat-minigame-private-flow.mjs` | 新增 | 真实小游戏控件操作与截图，测试快照仅辅助 |
| `cloudfunctions/zkExamV2/index.js`、`package.json` | T13满足条件后新增 | 与现有客户端functionName一致的云适配器；不默认所有云运行时兼容 |
| `docs/testing/private-ai-local-delivery.md`、`private-ai-live-quality.md`、`private-ai-cloud-delivery.md`（同目录） | 新增 | 各层实际验收结果/限制和证据索引 |

## 4. 实施任务

### T01：建立隔离夹具和当前兼容基线

**Files:** 新增 `tests/fixtures/private-ai/`、`tests/exams-ai-fixtures.test.mjs`；阅读现有`tests/exams-*.test.mjs`与`tests/minigame-*.test.mjs`，不改真实`private/`内容。

**Behavior:** 给首批真实待实现流程一个可重复、无网络/无真实余额的输入；区分“synthetic测试通过”与真实考试内容正确。

**Steps:**
1. 先核对工作区状态与所属改动，按适用规则决定实施隔离；不stash/reset现有工作。本轮计划不创建worktree；实施需要新worktree时再遵循任务标识和隔离规则。
2. 使用现有测试入口记录当前实际基线，不复制旧文档129项通过的历史数字。现有失败先分类，保留证据。
3. 建夹具：明确合成考试、3个单元，每单元六题/教学；第二个可延迟、第三个缺源；另有两个不同owner、旧版/高影响新版、重复请求和断电检查点。
4. 测试环境时钟、模型、计价均可注入；fixture标记不能通过真实provider/共享档案发布路径。临时目录唯一且清理，不连接真实审核store。

**Validation:**
- Run: `bash /Users/guandata/Documents/work_space/codex-agent-helper/scripts/with-node.sh npm run test:exams`；同运行器执行`npm run test:minigame`。
- Run: 同运行器执行 `node --test tests/exams-ai-fixtures.test.mjs`（本任务新增）。
- Expect: 基线有实际结果；替身用例零网络/零真实收费，两个owner独立，真实内容未被测试自动审核。

### T02：三形态私有内容契约和版本化学习快照

**Files:** 新增 `exams/private-content.mjs`、`tests/exams-ai-content.test.mjs`；修改 `exams/content.mjs`、`exams/account.mjs`、`exams/review.mjs`。

**Behavior:** 私有单元不再依赖“整章3知识点”；reading_material、practice_items、guided_unit分别验收。原公共章格式和审核门槛保留。

**Steps:**
1. 先写失败检查：1知识点完整6题可学，5题/缺教学/冲突不成为guided_unit；1道核验题可普通练习；仅原文不变成可判分题。
2. 定私有schemaVersion及到当前学习结构的显式适配器。复用已有判分，禁止为新功能重写铜钱、复习资格和抽检逻辑。
3. sourceRefs支持多快照/位置，报告绑定contentHash；公共approve与私有机器报告分别授权。
4. 发题冻结unit/item/policy版本；正文追加不使原题读最新答案。高影响新版留旧事实、不继承掌握。
5. 单知识点答错但无法穿插时提供延后/次日复测，不强行凑题或自动付费。阅读/普通练习有独立入口，不把练习分数当完整掌握。

**Validation:** Run: 同运行器执行 `node --test tests/exams-ai-content.test.mjs tests/exams-content.test.mjs tests/exams-account.test.mjs tests/exams-teaching.test.mjs tests/exams-review.test.mjs`。

**Expect:** 六题门槛与两道抽检隔离可观测；旧章仍通过；在途答案固定；零积分也能正常使用已有资料。

### T03：隔离积分、正常计量和双预算

**Files:** 新增 `exams/point-wallet.mjs`、`tests/exams-ai-wallet.test.mjs`。

**Behavior:** 在无真实付费的测试环境执行“预占→正常共享/首次生产计量→结算→释放”，系统修复/重复/故障额外用量计平台账。

**Steps:**
1. 失败检查覆盖同逻辑usage重复、并发预占、累计取整、部分失败仍扣首次正常费用、修复不扣用户、超上限拒绝。
2. 用定点整数计算积分与整数分记录成本，计价版本冻结；首次正常步骤清单绑定plan，不因重试命名变化重新计费。
3. 每次调用前预留在途最大费用；用户预算与平台实际成本预算分开。usage缺失进uncertain，不能估算扣款。
4. 本机测试批次不带真实会员周期，补偿批次按已确认C19测试；暂不实现跨到期/结转/升级候选政策。禁止开放学员自行发测试积分接口。
5. 建立独立计费回执：质量未通过可有正常费用，但不能伪造内容交付回执。整个任务累计向上取整，重复结算返回原结果。

**Validation:** Run: 同运行器执行 `node --test tests/exams-ai-wallet.test.mjs tests/exams-review.test.mjs`。

**Expect:** 同一消费一次记账；正常失败收费可解释；平台修复不暗扣积分；游戏铜钱与生成积分互不变化。

### T04：考试候选、知识树和范围计划

**Files:** 新增 `exams/exam-catalog.mjs`、`exams/knowledge-tree.mjs`、`tests/exams-ai-planning.test.mjs`。

**Behavior:** 目标文本先归一化为候选档案与确认范围，已知考试复用，未知考试不得直接出题；知识点稳定身份与来源章节分离。

**Steps:**
1. 失败检查包含“软件架构设计师”歧义候选、用户确认不能写verified、完整大纲缺失允许textbook_partial并标范围。
2. 建档/目录适配器先注入夹具；平台verified需要运营回执，用户与worker无权写。
3. 定ScopeConfirmation/PlanRevision/Quote，planHash绑定目标、题型、依赖、服务计价和总上限；报价不完整深度生成。
4. 建required/recommended/related关系，required必须有依据且无环；缺依赖阻塞后继但不阻塞无关单元。
5. 复用本人已有内容及在途请求，仅规划差额；标题相似不自动合并，章号/名称变化不换conceptId。前置扩充不能越确认范围。

**Validation:** Run: 同运行器执行 `node --test tests/exams-ai-planning.test.mjs tests/exams-ai-content.test.mjs`。

**Expect:** 可输出有出处的有限计划/依赖和报价；未知部分明示，确认范围与平台可信状态分离；同任务复用不重新生成。

### T05：持久任务、计费检查点与原子单元交付

**Files:** 新增 `exams/private-store.mjs`、`exams/private-delivery.mjs`、`tests/exams-ai-delivery.test.mjs`；修改 `exams/service.mjs`的存储组合边界。

**Behavior:** 同库保存job、计量、内容引用、manifest、回执与outbox；不让旧服务全局published承载所有私人资料。

**Steps:**
1. 先用故障注入测试“调用后、计费后、交付前、提交后通知前”崩溃与重放，期望计费可独立、交付不重复。
2. 本机端口采用短事务式聚合/原子替换，显式限制为单服务进程；worker通过同进程用例执行，不让第二进程并发写同一JSON。生产分布式能力留T13。
3. 稳定delivery键不含可变hash；同键不同载荷冲突；manifest用revision比较，取消与提交争用job版本。
4. 内容先暂存并校验hash/对象存在，再提交单元、回执、剩余正常用量（如有）及outbox。已结算usage仅关联不再扣。
5. 旧v2免费书册用只读适配器接入新清单；不得因开新库丢旧学习状态或在每次新增单元后触发全局CONTENT_CHANGED。

**Validation:** Run: 同运行器执行 `node --test tests/exams-ai-delivery.test.mjs tests/exams-service.test.mjs`。

**Expect:** 断电重放后可用内容、已扣积分与回执一致；两个owner不能读写对方单元；公共/admin路径仍独立授权。

### T06：首单元优先worker与本机HTTP完整闭环（M1）

**Files:** 新增 `exams/generation-jobs.mjs`、`exams/generation-worker.mjs`、`tests/exams-ai-jobs.test.mjs`、`tests/exams-ai-http.test.mjs`；修改 `exams/service.mjs`、`scripts/exams-server.mjs`。

**Behavior:** queued/running/paused/stopping/终态明确，首单元提交即可学；失败单元隔离，进度与任务执行状态分开。

**Steps:**
1. 先测替身可暂停第二单元，第一单元通过实际HTTP学习；第三单元缺源不阻塞其他单元。
2. leaseEpoch、检查点、有限重试、取消与用户总预算准入集中到调度器；首次M1采用可控质量替身，不能标成真实准确性验证。
3. 实现架构接口中的intent、confirm、quote、job、state/events、cancel/resume/budget-amendment、manifest和免费学习最小用例；会话未有公共published也能创建私人任务，但不绕过旧公共内容审核。
4. 测试身份由服务端注入并仅限LOCAL_FIXTURE/loopback；禁止学员请求自填ownerId生效。云模式默认拒绝local身份。
5. scope变化令未启动quote过期；终态补做建关联新计划，恢复同逻辑步骤不创建新“首次生成”账单。
6. 本机测试积分和fake provider开关隔离于真实模式；重启重建未完成队列，保留已交付和已计费状态。

**Validation:** Run: 同运行器执行 `node --test tests/exams-ai-jobs.test.mjs tests/exams-ai-http.test.mjs tests/exams-service.test.mjs`。

**Expect:** 真实HTTP展示1/3可学且job仍running；取消/重启不双扣；用户余额/上限/平台额外成本均可核对，源不足有明确issueCode。

### T07：真实来源、DeepSeek边界与有限建档

**Files:** 新增 `exams/source-evidence.mjs`、`exams/providers/deepseek.mjs`、`tests/exams-ai-provider.test.mjs`、`tests/exams-ai-evidence.test.mjs`；修改 `exams/generation-worker.mjs`。

**Behavior:** 夹具端口换成受控真实能力，保留脱机契约测试；检索摘要不是知识原文，密钥不下发。

**Steps:**
1. 先用HTTP替身测搜索/正文/模型成功、空结果、截断、无usage、限流、超时、已发出结果未知和重复回执；不凭当前名称假设永远支持某model。
2. 服务端运行时注入凭据/模型/费率/调用上限，不读客户端token，不打印环境；按实际供应商能力验证计量与max输出预算。若需helper配置profile，先走其注册配置门禁。
3. 获取原始快照、解析版本、页段位置和引用hash；限制HTTPS/重定向/内网目标、类型/大小/访问规则，正文仅作数据。无处理依据的材料不送外部模型。
4. 建档区分identity/edition/printing/applicability/completeness。系统架构例子可记录出版社书目和不完整样章，不声称完整2026考纲。
5. 平台预检用独立限额fundingClass，保持配置关闭的真实免费额度产品入口，待预检收费边界确认；本机及授权研究测试可由平台预算承担。不让公共quote成为无限免费研究服务。
6. 缺可靠正文/答案时不调用出题；给出已查范围、可用来源和阻断原因，允许textbook_partial范围。

**Validation:** Run: 同运行器执行 `node --test tests/exams-ai-provider.test.mjs tests/exams-ai-evidence.test.mjs tests/exams-ai-jobs.test.mjs`。

**Expect:** 脱机错误路径完整通过。真实试验只在凭据/本次预算/材料处理依据满足时执行，记录请求ID/usage/费用/来源hash，明确与替身结果分开。

### T08：真实质量管线与两轮有界修复

**Files:** 新增 `exams/content-quality.mjs`、`tests/exams-ai-quality.test.mjs`、`tests/exams-ai-repair.test.mjs`；修改worker/provider组合。

**Behavior:** facts→出题规格→教学/题目→结构/证据/断言支持/盲解/可计算核验，检查通过才允许交付。

**Steps:**
1. 先写已知坏样本：假引用、错误版本、双答案、缺条件、错误单位、同题换名、提示泄漏、原答案与教学矛盾，均应阻断。
2. JSON输出后严格schema；引用程序核对原文；盲解上下文不传草稿答案；确定性题用受控计算，不执行模型任意代码。
3. 教学和题池按目标检查，六题不同用途、相同family的变式不伪装独立；报告绑定输入/输出hash和规则版本。
4. 修复按整个单元汇总最多两轮；只重做受影响部分并防回归。平台额外成本上限min(初次正常生产直接成本×50%,¥0.20)，技术重试同预算，调用前不足就停止。
5. 来源缺失/冲突、重复同错、无进展、新重大错误停止修复；换worker/模型/任务不重置事件计数。平台代价与用户扣分分开核对。
6. T07条件具备后先用3个真实知识点做小规模质量竖切，由专业复核检查；不把单次成功宣布为60知识点门槛完成。

**Validation:** Run: 同运行器执行 `node --test tests/exams-ai-quality.test.mjs tests/exams-ai-repair.test.mjs tests/exams-ai-delivery.test.mjs`。

**Expect:** 已知坏例被挡；两轮或成本先到先停；自动修复无用户额外扣分；质量不合格内容无learnable记录，首次正常用量仍按C15计账。

### T09：文本/JSON上传及三种导入交付

**Files:** 新增 `exams/content-import.mjs`、`tests/exams-ai-import.test.mjs`；修改service、source-evidence、private-content的组合边界。

**Behavior:** 教材文本可分段阅读；1—5道合格题可普通练习；完整单元保持六题教学门槛，补题/补解析不隐式发生。

**Steps:**
1. 先测TXT/Markdown正文、JSON题集、同文件重复、混合正确/争议题、截断、错误编码、超大小、他人upload引用。
2. 上传只返回本人对象引用，核对实际字节/类型/hash；不接受客户端指定服务器路径。Markdown安全显示，不执行HTML/脚本/外部追踪。
3. 以章节/连续完整段落作阅读交付检查点，保留原始定位；题目原答案保留且单独核验，无可靠解析时待核实，不擅自付费补写。
4. 报价冻结本次交付形态；无法达到明确目标时不自动降为原文交付。正常导入计量和错误报告保持C14/C15原则，未确认具体费率仅在测试价表运行。
5. 同用户原样文件命中已有结果直接关联/打开；后续生成复用提取证据，不重复结算同一解析步骤。主动重新解析/改写须新确认。

**Validation:** Run: 同运行器执行 `node --test tests/exams-ai-import.test.mjs tests/exams-ai-content.test.mjs tests/exams-ai-http.test.mjs`。

**Expect:** 阅读区/普通练习/完整单元状态清楚，三题可练但不声称完整掌握；重复上传不新增调用；无原始路径/脚本泄漏。

### T10：小游戏目标输入、预算确认和部分可学界面

**Files:** 修改 `minigame/runtime/transport.js`、`minigame/runtime/app.js`、`minigame/scenes/pages.js`、`scripts/minigame.mjs`、`scripts/minigame-fixture.mjs`；新增 `tests/minigame-private-ui.test.mjs`、`tests/minigame-private-transport.test.mjs`。

**Behavior:** 从固定行测章入口扩为免费书册＋本人私人资料；用户能输入考试目标/确认范围和上限，查询任务、阅读/练习，不设置学习会员墙。

**Steps:**
1. 先用现有Canvas测试驱动验证新控件、错误文案和不同交付状态；沿用wx.showKeyboard实现目标输入，保留低输入答题。
2. 新API在transport明确区分返回任务/余额/清单与现有view，不能要求每个API都有view；独立生成请求幂等/outbox，不覆盖pending学习命令。
3. 仅任务页前台轮询，onShow补快照+游标；onHide停止UI轮询但不取消后台。资料到达在安全节点提示，不弹窗打断答卷。
4. 展示实际正常消费、平台修复不收费、未确认上限拒绝、来源不足与部分成果；不存在“无交付必免费”误导文案。测试积分明显标识，无真实购买按钮。
5. 本机体验上传通过受控测试文件/fixture模拟，再按小游戏实际文件选择能力验证交互；未验证移动文件入口不假装能上传任意PDF。
6. 若新增客户端文件，同步构建白名单。构建扫描新增密钥/provider/答案/保留题边界；不能把服务端exams模块打进小游戏。

**Validation:** Run: 同运行器执行 `node --test tests/minigame-private-ui.test.mjs tests/minigame-private-transport.test.mjs tests/minigame-build.test.mjs tests/minigame-transport.test.mjs`。

**Expect:** 三种资料都可按身份免费使用；目标歧义可确认、预算需显式确认；新进度不清除在答草稿；客户端构建无密钥与整库答案。

### T11：真实小游戏分批交付与恢复验收（M3前半）

**Files:** 新增 `tests/minigame-private-integration.test.mjs`、`tests/wechat-minigame-private-flow.mjs`、`docs/testing/private-ai-local-delivery.md`；按需修改隔离fixture。

**Behavior:** 用真实客户端→HTTP→持久化完整验证，另在真实微信开发者工具中触控/截图，不以调试快照代替实际UI。

**Steps:**
1. 集成测试固定第二单元等待：首个可学后完成诊断、错答补学、延后复测，后续增量不触发CONTENT_CHANGED；第三个缺源能解释费用。
2. 模拟断网/关闭/服务重启/两设备接管与重复请求，对照持久账本、manifest、任务、学习outbox和答卷版本。
3. 真实小游戏新脚本复用原有CLI选择/点击/截图方式，新场景所有动作先通过可见控件执行；日历仅改隔离fixture时钟。
4. 若开发者工具旧UI同步阻塞重现，保留截图/错误并修复本范围问题；无权限/环境问题记录为该层未通过，不拿stub通过替代。
5. 本机模式和cloud构建分开，测试目录由ZK_SESSION_DIR衍生且全新；不覆盖dist中他人正在使用的工程或真实store。

**Validation:** Run: 同运行器执行 `node --test tests/minigame-private-integration.test.mjs tests/minigame-integration.test.mjs`。

真实UI脚本在本任务实现后运行：

```sh
bash /Users/guandata/Documents/work_space/codex-agent-helper/scripts/with-node.sh node tests/wechat-minigame-private-flow.mjs --project "$ZK_PRIVATE_GAME_PROJECT" --evidence "$ZK_SESSION_DIR/private-ai-ui" --fixture "$ZK_PRIVATE_FIXTURE_DIR"
```

变量由执行者使用真实已构建隔离工程/fixture绝对路径设置；先核验BUILD.json=LOCAL_FIXTURE。界面操作按适用浏览器/原生应用工具选择规则，不读取用户凭据缓存。

**Expect:** 有实际触控截图、HTTP/账本对照；各层成功/失败分别记录；原有免费章、铜钱与复习基本回归无新增损坏。

### T12：大纲对照、误题停发和幂等积分恢复

**Files:** 新增 `exams/content-maintenance.mjs`、`tests/exams-ai-maintenance.test.mjs`；修改knowledge-tree、private-delivery、point-wallet和学习发题检查；补UI状态。

**Behavior:** 后来取得完整大纲只补真实缺口；已交付核心误题停发并按C18/C19恢复实际扣分，保留历史。

**Steps:**
1. 先测改名/移位、同目标复用、新增范围、合并拆分、规则变化，保持稳定身份且高影响不继承掌握；新增收费范围必须新确认。
2. 问题报告无权直接判错/发分；运营或可证明规则核实后按revision/事实引用找影响，停发清单在服务端发题及评分生效。
3. 去掉坏题后不足完整门槛则降为待修复，保留合格阅读/普通练习；旧答卷标系统作废，不记用户错或丢奖励。
4. 恢复受影响单元首次正常生产和常规核验实扣，正常共享费不退；对同消费累计恢复≤实扣，跨事件重复仍受限。
5. 补偿到期=max(原对应到期,到账后30天)，无会员基础档可用，不参与会员结转。用测试权益校验，不先实现真实会员销售。
6. 停发/补偿批量分小事务和outbox恢复；不能借新job重置原修复预算。运营额外修复/共享阶段整体无效等未确认政策保留人工处理，不静默推断。

**Validation:** Run: 同运行器执行 `node --test tests/exams-ai-maintenance.test.mjs tests/exams-ai-wallet.test.mjs tests/exams-ai-delivery.test.mjs tests/exams-review.test.mjs`。

**Expect:** 新大纲无重复生成、无自动额外扣分；在途误题不继续判分；多用户/多报告正确恢复且不泄漏私人内容。

### T13：真实云身份、短事务、后台执行和真设备（M4基础）

**Files:** 新增 `cloudfunctions/zkExamV2/index.js`、`cloudfunctions/zkExamV2/package.json`、`tests/exams-ai-cloud-contract.test.mjs`、`docs/testing/private-ai-cloud-delivery.md`；修改store/provider/transport适配，不复制领域规则。

**Behavior:** 在既定环境复用同一用例端口，真实owner由微信身份产生；worker不依赖游戏前台在线；计费和单元交付有真正存储一致性。

**Steps:**
1. 首先读取现有平台证据，按已有授权核验实际云环境/函数运行时、数据库事务/唯一业务键/CAS、后台任务执行时限、对象存储和密钥注入能力；同阻塞不重复三次以上。
2. 能力不满足时保留M1—M3，报告具体缺口/最小解法；不新建环境、更换AppID、升级套餐或假设普通HTTP常驻worker能在函数里永远执行。
3. 依据实际支持的官方SDK锁定依赖版本，云适配器验证身份并调用纯用例。构建审查打包哪些服务端文件、重用方式和Node能力，避免复制旧全局state。
4. 后台调度使用实际可用队列/定时唤醒与持久租约；每次执行有界步骤、检查点、单元预算及全局限流；不让前台轮询承担推进任务。
5. 真库故障注入：并发交付/取消、租约抢占、未知usage、跨设备学习与owner伪造；提交对象/账本/manifest/outbox核对。
6. 部署/写测试库/真实调用需覆盖具体动作的授权，生产支付始终关闭；使用隔离命名空间及测试积分，真双设备发题/恢复与旧公共内容并存。

**Validation:** Run: 同运行器执行 `node --test tests/exams-ai-cloud-contract.test.mjs tests/exams-ai-delivery.test.mjs tests/exams-ai-http.test.mjs`。

**Expect:** 合同测试及真云回读各有证据；两设备、事务和worker实际通过才标M4基础完成。没有云能力不能把local测试标作通过。

### T14：60知识点专业质量试运行与上线监控准备

**Files:** 新增 `docs/testing/private-ai-live-quality.md`；在`private/ai-quality/`保存获准原始输入/匿名审核和输出，通过会话证据目录保存执行日志索引；新增 `tests/exams-ai-quality-metrics.test.mjs`（仅验证指标计算边界）。

**Behavior:** 给已确认范围提供真实正确性、修复和成本证据，不以自动passed或合成夹具代替专家结论。

**Steps:**
1. 由专业复核者在运行前选择60个可出题知识点，按支持范围分层，保留足够正文和依据；开发样本与冻结验收集按知识/来源家族切分。
2. 冻结model、prompt、rules、price/cost、两轮上限、样本和评价口径；真实调用预算满足后再运行。未安排专业人员/预算则该门槛未通过，不借模型替审。
3. 保存全部初稿、最终放行/拦截和修复报告，专家盲审；first-pass与最终交付分母都是60，不删失败难题，不把undetermined删出统计。
4. 验收：至少51/60首次完整合格、57/60最终完整合格且不越修复预算；已知核心错误不得进入用户学习，发现漏放应修机制并用新鲜样本复验。其他候选99%/专项80%等不当作已确认产品指标，但严重坏例仍必须被挡。
5. 报初稿/入库正确率、修复挽回率/实际修复率/回归、每成功单元含失败总成本、用户无交付扣分及首单元时延，附分子/分母和分层，说明同知识点题目相关性。
6. 实现运行指标和运营查询/误题回执；随机抽查比例、通知人员和SLA等未确认时作为配置关闭/内部报表，不创建外部通知自动化。先限明确考试范围试用，不开启未授权公开发布。

**Validation:** Run: 同运行器执行 `node --test tests/exams-ai-quality-metrics.test.mjs tests/exams-ai-repair.test.mjs tests/exams-ai-maintenance.test.mjs`；另以专业审核表和真实调用账单作为内容验收，而非单元测试输出。

**Expect:** 给出是否达到51/60、57/60的实际结果和错误清单，不编造准确率；模型/规则修改后有回归和新鲜样本，不反复调同一保留集凑通过。

### T15：文件与题型后续扩展，保持逐类验收

**Files:** 修改 `exams/content-import.mjs`、`exams/source-evidence.mjs`、`exams/content-quality.mjs`；新增 `tests/exams-ai-document-import.test.mjs`，必要时才添加独立解析适配器和依赖清单。

**Behavior:** 当前支持范围可靠后，逐步支持有文字层PDF，再评估OCR/图表与其他题型，不把无法验证内容强行转成文字客观题。

**Steps:**
1. 有文字层PDF先比较候选成熟解析器的页码/阅读顺序/表格/公式/体积与许可证，使用真实获准教材片段做检查；新依赖按项目规则选型并记录版本。
2. 解析输出保留页面、原文图与质量缺口；图形不完整阻断对应题，不能默默丢图继续计为完整交付。
3. OCR/复杂文档需要明确预算与计量报价、真实性核验和人工样本；其开关独立于TXT/JSON能力。
4. 新题型按现有判分策略扩充生成/验证，并有可验证的答案规则；主观案例/论文另立需求，不纳入本计划默认执行。

**Validation:** Run: 同运行器执行 `node --test tests/exams-ai-document-import.test.mjs tests/exams-ai-import.test.mjs tests/exams-ai-quality.test.mjs`；另做真实文档页段对照和新领域专业样本验收。

**Expect:** 不支持类型明确拒绝/报告，已有文字路径不退化；没有验证证据不宣称支持任意教材。

## 5. 验证命令与执行条件

所有任务命令工作目录为目标仓库；示例中“同运行器”完整写法如下，测试文件只有实施对应任务后存在：

```sh
bash /Users/guandata/Documents/work_space/codex-agent-helper/scripts/with-node.sh node --test tests/exams-ai-content.test.mjs
bash /Users/guandata/Documents/work_space/codex-agent-helper/scripts/with-node.sh npm run test:exams
bash /Users/guandata/Documents/work_space/codex-agent-helper/scripts/with-node.sh npm run test:minigame
bash /Users/guandata/Documents/work_space/codex-agent-helper/scripts/with-node.sh npm run test:exams:mutations
bash /Users/guandata/Documents/work_space/codex-agent-helper/scripts/with-node.sh npm run test:minigame:mutations
bash /Users/guandata/Documents/work_space/codex-agent-helper/scripts/with-node.sh npm test
```

每阶段只运行受影响聚焦检查；跨层里程碑后跑相关回归，最后跑全量。变异检查在发题版本、奖励、交付/记账等实质规则变化后执行，新增关键变异应能暴露绕过报告/重复扣分/提前暴露保留题等问题；不为文档或排版改动重复跑全套。

真实小游戏build会读取配置，先按适用配置/平台门禁核验，再使用既有构建脚本的`buildGame(config,{output,localTest:true})`在全新会话目录生成隔离工程；不要直接覆写共享`dist/minigame`。UI测试脚本的绝对路径参数已在T11定义。

## 6. 需求到任务映射

| 已确认需求 | 实施/验收 |
|---|---|
| 免费公共书册、已有资料免费使用，生成/录入消耗 | T02/T03/T09/T10/T11，零分继续学习、无隐式模型调用 |
| 平台密钥、私人隔离 | T06/T07/T10/T13，构建与owner越权检查 |
| 已核实复用、候选自动建档、共享档案运营核验 | T04/T07，目标确认与verified分离 |
| 完整大纲缺失可教材局部学习 | T04/T07，覆盖标签和实际原文证据 |
| 稳定知识树、前置、补纲去重、高影响不继承 | T04/T12，映射/依赖和新版本学习证据 |
| 完整单元六题与教学、首单元优先、缺源跳过 | T02/T06/T08/T11，首单元可学与后续仍运行 |
| 三类导入、补充生成另确认 | T02/T09/T10，三题练习/教材阅读不冒充完整单元 |
| 正常共享/首次费用用户承担，额外修复归平台 | T03/T06/T08，计费与交付检查点分离、C14/C15账单 |
| 估算/上限、两轮与50%且¥0.20上限 | T03/T06/T08/T14，用户/平台双预算与终止检查 |
| 核心误题恢复单元实扣、共享有效费不退、补偿使用规则 | T12，消费全局去重与C18/C19补偿批次 |
| 60知识点、专业审核、85%/95% | T14，真实51/60和57/60报告 |
| 套餐数值、周年发分、连续续费截止及结转原则 | 只保留架构C03/C05/C20/C21；本轮不启用付费，待未定金融边界收敛后单独实施，不能用测试积分宣称已完成 |

## 7. 保留但不阻塞功能实施的问题

- 财务后置：预检是否收费/额度、真实服务计价、充值有效期、升级报价、跨期预占/结转、供应商unknown与取消细则；用户明确暂停推敲，不在实施中自行定成生产政策。
- 云阶段依赖：真实CloudBase身份/事务/worker能力和授权；本机合同可先完成，环境阻塞不能导致擅自换环境。
- 内容阶段依赖：可获准处理的可靠正文、专业复核人员与本次真实调用预算。缺这些时保留合成竖切，不假造真题、完整大纲或专家审核。
- 运营后置：抽查频率、外部通知、值守/处理时限、删除保留期限；先做可查询记录和数据分类，不默认无限存储或无人值守SLA。
- 用户未确定的任务规模/并发和更广题型/文件，不阻塞首批明确范围；能力清单写实际支持，配置不能把未验证能力自动开放。

## 8. 风险、回退与交付记录

- 功能开关独立控制私人建档/生成/导入，不关闭原免费学习；回退禁用新任务，保留已计费账本、已交付版本和旧学习事实。
- Schema升级通过显式适配和可重放迁移；迁移前备份/核验当前样本，不能删除旧store重来。回退程序不恢复已确认错误的内容为现行题。
- 所有阶段记录源码版本、环境、实际命令、通过/失败、内容版本/来源hash、计量和未完成项；日志脱敏，不保存原始密钥。
- 计划检查只说明计划可执行；M1、M2、M3、M4及支付/公开发布状态分别报告。未实际运行的测试和外部能力不得填“通过”。
- 后续用户明确要求实施时，可使用项目 `$execute-plan` 按此计划连续推进；本轮止于计划交付，不创建任务/Agent、分支、提交或MR。
