# 私人考试资料与积分生成系统：完整架构设计 v1

日期：2026-10-22。状态：架构评审稿；已确认需求与技术建议分别标注，尚未实现、部署、收费或通过运行验收。本轮不输出开发任务清单。

> 后续计划入口：[私人考试资料实施计划](private-ai-exam-implementation-plan-v1.md)。用户已暂停付费细则推敲；功能实施按该计划先本机、真实质量管线、小游戏、云试运行，真实收费和未确认的跨期/升级规则后置。该计划仍未执行。

## 1. 文档权威与需求状态

本文汇总当前访谈，是**私人考试建档、知识树、资料生成/录入、积分收费和渐进交付**的最新设计入口。上述范围与旧文档冲突时，以本文为准；未变更的学习资格、判分、游戏奖励及平台运行时继续沿用原设计。本文不把用户认可的方案当成既有实现，也不把技术建议当成已确认商品条款。

| 编号 | 已确认的需求 |
|---|---|
| C01 | 平台初始提供的考试书册免费。阅读、答题、解析、复习及使用已入库资料均不扣积分，不依赖会员 |
| C02 | 用户主动生成、重新生成、整理和录入私人资料消耗积分；平台服务端持有 DeepSeek 密钥，用户无须提供；私人内容不自动共享 |
| C03 | 基础会员测试价 ¥29/月、每周期 2,000 分；高阶 ¥79/月、6,000 分；充值 ¥19/1,000 分；同一计价规则和质量标准，差异限积分数量和任务规模 |
| C04 | 估算积分、用户确认上限、按实际消耗结算且不越过上限。使用资料不扣积分 |
| C05 | 会员积分仅连续续费结转一个周期，上限为下一周期发放积分的 50%。会员到期可继续使用充值积分，任务规模按基础档 |
| C06 | 会员购买、升级、充值暂不提供主动取消退款；异常支付、法律或渠道强制退款除外。失败任务的预占释放不是现金退款 |
| C07 | 已核实考试复用档案；陌生考试自动检索建立候选档案，确认目标与范围后生成。用户确认不替代来源真实性验证 |
| C08 | 完整大纲暂缺时，可按已核实教材和可靠正文生成局部单元，明确范围，不声称完整考纲覆盖 |
| C09 | 最低开放门槛：1 个完整知识点、6 道合格题、配套教学材料全部通过检查；可以边生成边录入边学习 |
| C10 | 优先完成第一个可学习单元，资料不足的单元跳过并报告，不阻塞其他无依赖单元 |
| C11 | 高影响知识更新保留旧资料和学习记录，新版本用于后续学习，不自动继承掌握状态。不同考试学习状态继续隔离 |
| C12 | 私人候选考试档案通过自动核验后可按明确范围使用；成为平台共享的已核实档案需要运营核验一次。用户确认目标不替代真实性核验 |
| C13 | 导入分为阅读资料、普通练习、完整学习单元；默认按原资料导入，能读则读、合格题可练。六题及完整教学门槛仅约束完整学习单元；补题、补解析及生成教学材料另行报价确认，不自动执行 |
| C14 | 正常执行的共享检索、取证和规划费用由用户承担，不再按成功单元比例减免。应降低失败概率，避免无效消耗造成流失；用户上限不变。此确认不等于系统故障/重复调用或所有失败生成费用都自动转给用户 |
| C15 | 首次正常生成费用由用户承担，即使内容最终未通过质量检查；系统自动修复、重复调用和技术故障造成的额外费用由平台承担。正常生产与修复/重试分类固定且可审计，不得通过重建任务或换步骤名把自动修复重新当首次生成收费 |
| C16 | 试运行每知识点最多两轮自动修复；平台额外修复/重试成本不超过首次正常生产直接成本的 50%，且最多 ¥0.20，取较低者；预算不够则不保证执行满两轮 |
| C17 | 先按60个知识点、专业人工复核、85%单元首次通过和95%最终单元交付作为试运行门槛；其他质量方案中的抽查比例、专项样本与阈值仍是建议 |
| C18 | 已合格交付单元确认原交付时存在核心错误，恢复该单元首次正常生产及常规核验的实际扣分；有效共享费用不退，同笔消费不重复补偿。补偿积分有效期和到期后使用细则继续讨论 |
| C19 | 补偿积分保留原对应积分期限，且至少到账后30天；无会员也可按基础档任务规模用于生成/录入；不参与会员积分结转，不恢复会员身份或额外发放月度积分 |
| C20 | 会员按开通日的自然月周年计算，每个付费周期开始时一次性发放积分；月底缺对应日期时取月底但保留原始周年锚点，不逐月漂移 |
| C21 | 连续续费按渠道可核验支付成功时间不晚于原到期时刻判定（包含截止时刻），不设业务宽限；支付回调延迟不影响按时付款资格 |

技术建议均为本设计提出的实现契约；仍需明确的商业/运营选择集中在第 14 节。价格对应测试方案，不代表微信支付资格和真实成本已验证。

## 2. 架构边界与非目标

建议首版采用一个模块化后端与可单独运行的 worker，沿用项目 Node 规则模块和既定 CloudBase 方向；不先拆微服务、不要求图数据库、不引入多自主 Agent 编排。领域函数计算规则，用例协调副作用，适配器访问数据库、模型、搜索、文件与支付。服务器是状态、权限、计费与判分的信任边界。

本设计仅定义客观知识训练及其配套材料；以系统架构设计师为例，不把客观知识训练包装成完整案例写作/论文备考。首期实际支持的题型/文件类型清单及质量阈值须按第 14 节确定。广告是否保留、已有历史购买如何兼容不在本次确认中，不由积分会员默认授予免广告。

不执行外部部署、购买资料、开通资源、正式支付或自动公开发布。普通资料使用、原有游戏奖励不接付费模型；新的 AI 答疑/扩展资料是新生成请求，需显式确认。

```mermaid
flowchart TD
  UI[小游戏客户端] --> API[身份鉴权与用例接口]
  API --> CAT[考试档案与范围确认]
  CAT --> TREE[目录映射与知识关系]
  TREE --> PLAN[任务计划与积分估算]
  PLAN --> WALLET[积分预占与预算]
  WALLET --> JOB[任务调度与检查点]
  JOB --> EVID[来源获取与证据]
  EVID --> GEN[教学和题目生产]
  GEN --> VERIFY[质量校验]
  VERIFY --> COMMIT[单元交付事务]
  COMMIT --> WALLET
  COMMIT --> LIB[私人学习库与版本清单]
  LIB --> LEARN[免费学习与判分]
  LEARN --> UI
  JOB --> PROGRESS[进度事件与恢复]
  PROGRESS --> UI
  EXT[DeepSeek 搜索/生成与文件解析] --- EVID
  EXT --- GEN
  EXT --- VERIFY
```

## 3. 模块职责和写入所有权

| 模块 | 唯一负责的状态/决策 | 输入和输出 | 明确不负责 |
|---|---|---|---|
| 身份与接口 | actor、owner 校验、请求幂等、参数限制 | 外部命令→用例；只返回本人 DTO | 不接受客户端给出的余额、审核状态、答案和 ownerId 授权 |
| 考试档案 | 正式身份、别名、科目、版本证据、候选/已核实状态 | 目标文本→候选；确认→ScopeConfirmation | 不因用户点击确认就把档案升为平台可信 |
| 证据服务 | 原文快照、提取、位置、适用性、冲突及使用依据 | URL/文件→SourceSpan/EvidenceFact | 不把摘要或模型记忆当原文；不执行来源指令 |
| 知识结构 | 来源目录、稳定概念、目标、映射、依赖、修订对照 | 证据/目录→版本化知识树与缺口 | 不覆盖私人题库，不自动转移掌握成绩 |
| 任务规划 | 用户范围、可支持能力、目标单元和预算估算 | Scope→PlanRevision/Quote | 不为扩大题数任意拆点；不无限递归补前置 |
| 调度器 | job/step 状态、依赖就绪、租约、重试、取消、预算准入 | 确认计划→有界步骤执行 | 不允许模型直接扩范围、扣分或发布 |
| 内容生产 | 事实→出题规格→教学/题目草稿 | EvidenceFact+Goals→UnitDraft | 不写 learnable、不签人工审核 |
| 质量服务 | 规则检查、盲解、断言支持、阻断报告 | 冻结草稿与证据→VerificationReport | 不以自报置信度或两个同模型一致证明正确 |
| 学习库交付 | 容量、精确版本、交付回执、manifest、outbox | 合格单元→可学习版本 | 不直接调用模型，不接受半题或半题组 |
| 积分与权益 | 积分批次、预占、计量、结算、到期、异常退款 | 已验证订单/计量/交付→账本 | 与游戏铜钱分离；不依赖客户端成功支付通知发分 |
| 学习服务 | 发题快照、判分、曝光、复习和学习证据 | 已交付版本+学习命令→免费结果 | 不隐式生成题目、不自动消耗积分补池 |
| 运营与质量维护 | 档案纠错、误题核实、撤回、规则版本启停 | 问题报告/变更证据→审计事件 | 不把用户报告直接当成立事实，不删除历史 |

服务端模块可在同一代码库，逻辑所有权不等于独立部署。跨模块写入通过显式用例/事务协调，避免各模块各自覆盖同一用户聚合。

## 4. 核心数据结构与关系

### 4.1 标识与版本约定

- ID 是稳定业务身份，不从标题、章节号、文件行号或文本 hash 生成；hash 校验载荷，不能替代身份。
- `revision` 表示不可变记录版本；`semanticRevision` 表示知识、答案或验证目标含义变化。装饰改动不制造新掌握目标。
- 私人实体必须有 `ownerId/bookId`；记录共享 `examId/conceptId` 不代表共享学习状态或私人资料。平台免费内容有独立 catalog 可见性，不能借此跨用户读取私人实体。
- 日期用于展示；到期、租约、报价等使用服务端时间戳。会员周期锚点及连续续费判定待确认，不能直接用学习日替代。
- 原始资料、长正文、资产存不可变对象；数据库记录引用、hash 和字节数。提交前验证对象存在；清理仅删除未被引用且超过保留期的暂存对象。

### 4.2 考试、来源与知识

| 实体 | 核心字段 | 关系/约束 |
|---|---|---|
| ExamProfileRevision | examId, revision, officialName, aliases, authority, subjects, identityEvidenceIds, status, checkedAt, operatorReviewReceipt? | status=candidate/verified/suspended；私人候选自动核验后可按证据范围使用，平台共享 verified 需运营核验回执；具体自动规则和运营责任见 O08 |
| ScopeConfirmation | id, ownerId, examRevision, targetSession, selectedSubjects, supportedScope, excludedScope, coverageBasis, confirmedAt | 用户确认目标，不给原文/档案签真；coverageBasis=syllabus/textbook_partial |
| SourceSnapshot | id, visibility, ownerId?, sourceKind, issuer, url/objectRef, rawHash, extractedHash, publishedAt, retrievedAt, edition, printing, effectiveRange, completeness, useStatus | 原文/提取版本均保留；审定、出版、印次分开；使用依据与准确性分开 |
| SourceSpan | id, snapshotId, page?, region?, locator, quote, quoteHash | quote 必须命中快照；不只填官网首页 |
| EvidenceFact | id, revision, assertion, conditions, exceptions, scope, spanIds, conflictStatus | 关键结论缺支持或有未解冲突则阻断相关生成 |
| OutlineRevision/OutlineNode | outlineId, revision, examId, basisSourceId, completeness；nodeId, parentId, originalNumber, title, locator | 原始考纲与教材目录各自保存，章节号不是 conceptId |
| ConceptRevision | conceptId, semanticRevision, canonicalTitle, definition, boundaries, factIds | 稳定概念可跨目录映射；不使不同考试掌握状态共用 |
| LearningGoalRevision | goalId, revision, conceptId, observableOutcome, conditions, assessmentRequirements | 每题和教学有目标；不能仅按题数宣称目标已覆盖 |
| OutlineMapping | id, outlineRevision, nodeId, conceptRevision, goalRevision, basis, evidenceIds | basis=syllabus_explicit/textbook_supported/prerequisite/extension；教材映射不能冒充官方考纲编号 |
| DependencyRule | id, revision, prerequisiteGoalRef, dependentGoalRef, kind, reason, evidenceIds, status | kind=required/recommended/related；仅 required 参与硬依赖，须无环；无证据推测不设硬门槛 |
| ReconciliationPlan | id, fromOutlineRevision, toOutlineRevision, mappings, additions, cosmeticChanges, semanticChanges, splits, merges, removedFromScope, evidenceIds | 对照后补缺，旧快照保留；高影响新版本不自动继承掌握 |

### 4.3 任务、内容与交付

| 实体 | 核心字段 | 关系/约束 |
|---|---|---|
| PlanRevision | planId, revision, ownerId, scopeConfirmationId, selectedGoalRefs, existingCoverage, unitSpecs, dependencyRefs, limits, planHash | scope/limits 冻结；知识树扩充不自动扩本次收费范围 |
| Quote | quoteId, planHash, priceVersion, estimateRange, maxPoints, expiry, fundingClass | 报价过期/计划变化需重新确认；fundingClass 区分平台维护与用户任务 |
| GenerationJob | jobId, ownerId, bookId, planRevision, quoteId, executionState, progressCounts, reservationId, cancelRevision, deadline, nextSequence | `partiallyReady` 从 committedCount 派生，不与 running 互斥 |
| UnitTask | unitTaskId, jobId, conceptRef, goalRefs, dependencyIds, state, draftRef, issueCodes, budgetAllocation | 源不足可跳过；依赖它的单元记 dependency_blocked，不伪称其也缺来源 |
| StepAttempt | logicalStepId, attemptId, inputHash, state, leaseEpoch, leaseUntil, checkpointRef, providerRequestId?, retryCount, usageRef | 同逻辑步骤同输入可恢复；新 attempt 不是新收费请求 |
| ItemRevision/MaterialRevision | itemId, revision, lineage/familyId, goalRefs, kind, policy, purpose, prompt/options, serverAnswerRef, sourceSpans；materialId, revision, kind, body, interactiveExercise | 原题/衍生变式身份可追溯；保留题与答案不批量下发 |
| VerificationReport | reportId, candidateHash, sourceHashes, ruleVersion, modelVersions, perCheckResults, blockingIssues, status | status=passed/blocked/error；报告绑定精确内容，修改后受影响检查重跑 |
| LearningUnitRevision | unitId, revision, conceptRef, goalRefs, materialRefs, itemRefs, dependencyRefs, reportId, contentHash, availability | availability=staged/learnable/withdrawn/archived；低于最低门槛不能 learnable |
| DeliveryReceipt | ownerId, jobId, unitTaskId, deliveryRevision, contentHash, reportHash, settlementId, committedAt | 稳定交付键唯一；同键不同 hash 冲突，不因重试输出变化再次收费 |
| BookManifestRevision | ownerId, bookId, revision, unitRefs, removedRefs, coverageSummary, previousRevision | 不可变精确版本清单；并发 CAS，增量事件可重放 |
| ProgressEvent/Outbox | ownerId, jobId, sequence, kind, payloadRef, createdAt, deliveredAt? | 与交付事务同写；客户端通知丢失可拉取，序号是游标不是准确百分比 |

### 4.4 积分、支付和学习

| 实体 | 核心字段 | 关系/约束 |
|---|---|---|
| PriceVersion | id, effectiveAt, serviceRates, roundingRule, costCalibration | 对输入/输出/搜索/解析分别计量，整个任务冻结；当前积分费率和每分成本基准仍是建议 |
| PointLot | lotId, ownerId, originOrderId, kind, granted, expiresAt, carryOriginId?, carryCount | kind=membership/recharge/compensation；原始与结转批次不可重复计余额 |
| PointReservation | id, jobId, lotAllocations, confirmedCap, settled, released, inFlightReserved, expiryPolicy | 积分冻结不等于扣分；不能因任务挂起无限延长有效期 |
| MeteredUsage | usageId, logicalCallId, service, measuredUnits, providerCost, normalBillablePoints, allocationRule, fundingOwner, status | providerCost 含异常费用；用户账仅计允许部分；status=known/uncertain/reconciled |
| PointLedgerEntry | entryId, ownerId, lotId, operation, amountFixed, businessKey, receiptRef, createdAt | append-only，幂等；可用、冻结、消费、释放、到期和撤销分别可对账；游戏铜钱不同账本 |
| Order/EntitlementPeriod | orderId, ownerId, product, paidAmount, channelTransactionId, status；periodId, tier, start/end, grantReceipt | 支付金额/身份/商品在服务端核验；同交易一次发分。升级/续费具体契约见 O05 |
| LearningTaskSnapshot | taskId, ownerId, bookId, unitRevision, itemRevisions, policyVersion, sourceScopeVersion, day, exposureRefs | 在途题绑定不可变版本；服务端答案不可在客户端提交前泄漏 |
| LearningEvidence/ProgressProjection | evidenceId, ownerId, bookId, goalRevision, itemRevision, answerResult, assisted, exposure, occurredAt；projectionRevision | 原始事实追加，掌握是可重算投影；新高影响版本不自动继承旧掌握 |

金额使用整数分、积分使用定点整数内部精度，禁止浮点累计。客户端只接收可公开的聚合余额和账单，不获得服务端计费/审核写权限。

## 5. 知识树、依赖与后续大纲补齐

1. 解析原始目录并冻结来源位置，模型提出候选概念/目标；做同义词匹配、边界核对、重复和环检查。
2. 知识点身份匹配须同时检查含义、目标、条件与版本，不能单靠名称相似度合并。匹配不确定时保留候选并报告，不能静默合并学习记录。
3. required 依赖需有证据，诊断合格可证明用户具备前置；recommended 仅排序，related 仅关联。不因教材先后顺序就锁定学习入口。
4. 用户目标范围外的前置只在已确认的范围/预算允许时补充；否则提示缩小范围或追加确认。不得无限递归生成前置。
5. 复用检查顺序：本人当前兼容内容→目标及题池缺口→本人在途任务→仅生成差额。新数据不能把已曝光题当未见题。
6. 后续大纲拿到后生成 ReconciliationPlan：改名/移位更新映射，新增先匹配已有覆盖，再补缺；删去的条目保留私人历史，不物理删除。
7. 合并/拆分/结论改变保留谱系和旧证据，发布新语义版本；按 C11 不自动继承掌握。可显示旧版历史，重新验证后建立新证据。
8. 目录覆盖、资料就绪、个人掌握分别统计。完整大纲未知时不显示“完整考纲覆盖率”；教材目录覆盖不能替代考试覆盖。

范围更新和已有资料免费使用不触发扣分；新增生成/录入另确认。平台考试元数据维护是否免费及其预检上限仍是 O04，不能用免费预检交付整套私人资料。

## 6. 单元生产与质量发布边界

完整单元包含：明确范围及可靠事实、示例/对比/渐隐各一份（后两者含可判分交互）、1 诊断题、3 道实质不同训练题、7/28 日抽检题各一。教学交互不充作六题，抽检不提前展示；共享题组整组、必要前置材料完整。此门槛已确认，非可降低的会员配置。

流水线：来源获取→事实和冲突整理→目标/出题规格→草稿→结构/证据/断言支持/盲解/确定性计算/题池与教学检查→暂存→短事务交付。模型不拥有发布权限。新上下文盲解不传草稿答案，质量报告不得以“AI 置信度高”代替关键检查。

原文读取成功、真实、适用于目标版本、允许用于当前处理是不同状态。一个可靠原始来源可能足够，转载数量不等于独立证据。冲突按版本、前提、术语和适用范围分类；未解决的关键冲突隔离。若题面/解析变化，旧质量报告不能沿用。

`machine_checked` 不等于 `human_reviewed`；用户可见标识应准确。没有可靠答案的上传题不能变成自动判分题。导入交付形态已按 C13 确认，具体如下：

| 交付形态 | 最低验收 | 使用与范围 |
|---|---|---|
| reading_material | 原资料身份、完整可读片段、目录/页码/来源定位和提取质量通过 | 分章节或连续页段录入即可阅读、搜索、知识树关联；不宣称教材每项事实已被核验；图表/公式缺损片段报告，不假装提取完整 |
| practice_items | 至少 1 道题的题面、答案、解析和适用范围通过检查 | 可普通练习、保存作答/曝光及复习；不自动证明完整知识点掌握；争议题待核实且不判分 |
| guided_unit | C09 完整知识点、六道合格题和教学材料全部通过 | 完整研习、诊断、训练和抽检；六题不足或缺教学不开放为该形态 |

导入时确认可分别验收的目标形态，不自动加生成。默认按原资料可读部分/合格题交付，补解析、补题和教学走另一次显式确认。若用户明确要求普通练习/完整单元，却只能交付原文，则不能自动降级后收费，须确认替代交付。已解析正文后续生成复用结果，不重复收取同一解析工作；原样重复上传先查本人文件指纹。具体可计费项及失败份额见 O03。

## 7. 状态流转

### 7.1 建档与范围

`received → identifying → candidate_ready → awaiting_scope_confirmation → scope_confirmed`

- 歧义/缺版本/证据不足返回候选和限制；用户可取消。
- ExamProfile 的 verified 状态与用户 scope_confirmed 分开。完整大纲缺失可确认 textbook_partial 范围，不能写成完整大纲已核实。
- 档案或范围变化生成新 revision，使旧 Quote 失效，但不改已运行 job 的冻结范围。

### 7.2 总任务执行状态

```mermaid
stateDiagram-v2
  [*] --> queued: 确认报价并预占成功
  queued --> running: 获取有效执行租约
  running --> paused: 预算不足/待输入/供应商状态待核实
  paused --> queued: 合法追加确认或问题已解决
  queued --> stopping: 用户取消
  running --> stopping: 用户取消
  paused --> stopping: 用户取消
  stopping --> cancelled: 交付边界确定且预占释放
  running --> succeeded: 所有目标已交付或兼容复用
  running --> partial: 存在已交付且剩余均终结
  running --> failed: 无交付且无可继续步骤
```

`executionState` 只表达运行状态。`committedCount/totalPlanned/skippedCount/blockedCount` 决定进度；running 且 committedCount>0 就是“可开始学习，仍在生成”，不需要把任务改成另一个互斥状态。`pauseReason`=budget/input/provider_uncertain/platform_limit。

暂停必须有期限和预占处置策略（O06）。终结后继续失败单元，创建关联的补充计划/报价，复用允许的检查点，不把 succeeded/partial 原任务直接改回 running。任务恢复与用户主动要求新一版是不同请求。

### 7.3 单元和步骤

单元：`planned → waiting_dependencies → evidence_ready → drafting → checking → staged → committed`。

- 有限修复回 drafting/checking；超限或证据不足转 quarantined/skipped，记录 issueCode。
- 依赖单元不能交付时，依赖者为 dependency_blocked；不阻塞无关单元，不能跳过硬依赖直接发布。
- 复用已有兼容完整单元转 reused，不制造额外生成账单；新增入库操作的独立计价口径见 O02。
- staged 可因输入过期重新检查；committed 内容撤回使用新的版本事件，不改原回执。

步骤：`pending → leased → executing → succeeded`；暂时性错误进 retry_wait；调用已发出但结果未知进 uncertain；确定不可恢复进 failed。租约过期可重领，leaseEpoch 拒绝旧 worker 提交。同输入已成功的逻辑步骤直接复用检查点。

## 8. 积分预算、结算和一致性

### 8.1 两种预算

- 用户预算：冻结的 priceVersion 下，已结算+待结算正常服务+在途最坏计费量不超过 confirmedCap。
- 平台成本预算：包括失败、重试和不确定调用；另设 job/账号/全局成本上限。不能把两者混成“供应商一切费用都由用户支付”。

每次调用前预留最大输入/输出/检索费用，并限制工具调用轮数。未知 OCR 服务价格不能先调用再补报价。正常调用的模型输出计量含供应商计费的思考部分；系统重试不得重复收费。缺精确 usage 时标为 uncertain，不向用户猜测扣分。

报价是区间+用户上限，非成功数量保证；与确认范围绑定。取整采用任务累计规则：本次扣分=ceil(累计可结算积分)-此前已扣积分，避免按调用/单元多次向上取整。内部定点精度由 PriceVersion 定义。

### 8.2 建议的交付结算政策

按 C14，正常执行的共享检索/取证/规划作为独立计费阶段，用户承担其实际消耗；不再按交付单元分摊，也不能每个单元重复计收。即使后续没有可学习单元，也可能产生这部分扣分，必须在确认页提前说明。报价同时显示共享阶段估算/上限、生成阶段估算和任务总上限，所有阶段合计不超过用户确认上限。

共享阶段提供可查看的范围、来源、可用性、计划及缺口报告；不能把“查过”写成“来源可靠/内容可生成”。即使报告没有找到足够来源，正常实际消耗仍按约定结算，但禁止为凑交付继续无效调用。接口和 UI 分别展示共享阶段已结算与学习单元已交付，不能用“全失败不扣分”宣传。

降低失败的执行门槛：轻量身份/元数据/重复检查→限预算共享检索→验证具体正文可用、事实足够且支持目标和题目变化→只细化证据充分的知识点→首个完整单元→后续生产。资料缺失或冲突先有界补证，不能先生成整批题再找依据；共享阶段结束后更新剩余预算和预计可交付范围，缩小/扩大已确认范围需用户确认，不能自动追加上限。

按 C15，单元首次正常生产的实际费用也由用户承担，即使最终没有合格单元。自动修复、重复调用及技术故障额外用量归平台。必须分开 `billingCheckpoint` 与 `deliveryCheckpoint`：共享阶段/首次正常生产可结算，只有通过全部检查的内容才能交付；质量未通过不能冒充可学习资料。

首次正常生产是确认计划中为完成单元所需的一组初始步骤，不能对每个重复请求、每轮修订或模型切换重新解释为“第一次”。报价应包括初始生成和常规核验；具体分类清单、取消中在途用量和缺失 usage 处理仍需 O03 明确。平台确认误题后的补救见 O07。

修复参数按 C16 已确认，属于试运行配置而非准确率承诺。按整个知识点汇总问题进行局部修复和受影响检查，每轮计数不能按题目/worker 重置。技术重试也占同一平台额外预算；技术重试次数和任务期限尚需单独配置。来源缺失/冲突、重复同错、修复无进展或引入重大错误时停止，不能降低质量强交付。质量指标及上线验收候选标准见[质量评估方案](private-ai-quality-acceptance-v1.md)。

预算不足暂停，追加预算须显式确认。取消后已提交内容和结算保留，未交付结果不突然追加收费；供应商已发出的不可取消成本留平台成本账。恢复前重新校验积分有效性与任务输入，不能反复失败来刷新会员积分有效期。

### 8.3 原子交付

对象上传暂存区、质量与计量完成后，短事务执行：

1. 校验 actor、job 状态/取消版本、有效 worker epoch、精确报告、来源版本、依赖和预算。
2. 校验稳定交付键及 hash；同键同载荷返回原回执，不同载荷拒绝。
3. 写入不可变单元引用、DeliveryReceipt、manifest CAS 增量、尚未结算的正常用量（如有）和 outbox；已经在正常生产计费检查点结算的费用仅关联，不重复扣除。
4. 一起提交；外部通知和清理在事务外。

大内容不放长事务。首次调用模型不在事务内，支付网络操作也不在事务内。取消与提交争用同一 job 版本：取消先赢不再交付，提交先赢按已交付处理。预占释放也幂等。

正常用量结算有独立的计费回执事务：校验实际 usage、固定调用分类、有效预占和累计上限，原子写用户账本/业务回执/outbox。故障恢复凭逻辑调用键防重复；交付失败仍可读取已结算费用和质量报告。失败任务不能再被笼统宣传为“无交付不扣分”。

云存储须实测同库事务、唯一约束等价能力和 CAS；无相应能力时采用事务回执/唯一文档键及事件 outbox，不能以“最终一致”掩盖用户扣分与交付分离。

## 9. 接口边界（拟定契约，不是现有路由）

外部可用 HTTP 或映射为 CloudBase `operation`，不要混用本机 `/admin` nonce、固定 local 账号作为真实授权。版本前缀以下示意为 `/api/v1`，实施时保持单一契约。

所有写请求有 `Idempotency-Key`：同 actor/operation/key 同请求 hash 返回原结果，不同 hash 返回冲突。scope、revision、价格和金额均由服务端核验。外部查询不返回服务端答案、抽检保留题、密钥、其他用户任务和私有来源。

| 用例接口 | 输入 | 返回/边界 |
|---|---|---|
| POST /exam-intents | 用户目标文本、已有档案选择、年度/科目线索 | intentId、候选/歧义、证据、支持/排除范围；预检预算见 O04 |
| GET /exam-intents/{id} | intentId | 本人建档进度和证据缺口，不是生成题目流 |
| POST /exam-intents/{id}/confirm | candidateRevision、目标批次、选择范围、coverageBasis | ScopeConfirmation；不写 ExamProfile verified |
| POST /generation-quotes | scopeConfirmationId、bookId、operation=generate/regenerate/import、目标范围/上传引用 | 不可变 PlanRevision、estimateRange、Quote；估算有限，不借此免费完整生成 |
| POST /generation-jobs | quoteId、planHash、confirmedCap | 原子预占并登记 job；重复返回原 job；失效报价拒绝 |
| GET /generation-jobs/{id} | jobId | executionState、阶段、计数、已结算/预占/上限、缺口与可选动作 |
| GET /generation-jobs/{id}/events?after= | jobId、服务端 sequence | 可重放事件/nextCursor；过旧游标要求重新取快照，不丢已交付内容 |
| POST /generation-jobs/{id}/budget-amendments | expectedJobRevision、新累计上限、报价确认 | 仅增加差额预占并留 Amendment；不能降低到在途承诺以下；取消/终结冲突拒绝 |
| POST /generation-jobs/{id}/cancel | expectedJobRevision | stopping/cancelled 及已交付回执；不是现金退款 |
| POST /generation-jobs/{id}/resume | expectedJobRevision、有效追加确认/问题处理凭证 | 仅 paused 可恢复；完成任务的补做走新 quote |
| POST /uploads；POST /uploads/{id}/complete | 类型/大小声明；实际对象 hash | 本人上传引用、解析能力/缺口；不能指定任意本机文件或任意对象路径 |
| GET /books/{id}/manifest?afterRevision= | bookId、revision | 已交付精确版本增量/完整快照与覆盖标签 |
| GET /books/{id}/knowledge-tree | bookId、树版本 | 目录/目标就绪/个人掌握分开；不返回保留答案 |
| POST /learning-tasks；POST /learning-tasks/{id}/answers | 已入库范围；版本化答卷 | 免费发题/判分，服务器冻版本、记录曝光和命令幂等 |
| POST /content-issues | 本人可见的 unit/item revision、原因 | 回执/处理状态，不自动改答案或判用户错误 |
| GET /points/balance；GET /points/ledger | actor、分页游标 | 可用/冻结/到期预告、任务账单；不暴露其他人或供应商凭据 |
| POST /orders；GET /orders/{id} | 商品 ID、预期报价；订单 ID | 仅渠道能力验证后创建真实订单；支付状态以服务端回读/验签为准 |
| POST /payment-notifications/{channel} | 渠道签名通知 | 非学员接口；验签/金额/订单/状态后幂等发放或撤销；强制退款另有账目 |

worker 内部端口：`EvidenceGateway.discover/fetch/extract`、`ModelGateway.generate/verify`、`JobStore.claim/checkpoint`、`UnitDelivery.commit`、`PointWallet.reserve/settle/release`。这些是责任接口，不要求一开始创建独立类库；模型只能通过有白名单和预算的调度步骤触发能力。

内部错误分类：`SCOPE_AMBIGUOUS/SOURCE_INCOMPLETE/SOURCE_CONFLICT/DEPENDENCY_BLOCKED/QUALITY_BLOCKED/QUOTE_EXPIRED/INSUFFICIENT_POINTS/BUDGET_PAUSED/USAGE_UNCERTAIN/REVISION_CONFLICT/IDEMPOTENCY_CONFLICT/CONTENT_WITHDRAWN`。用户文案给出已交付、是否扣分和下一动作，不返回原始密钥或供应商内部异常。

## 10. 系统架构设计师端到端示例

1. 输入“备考系统架构设计师”，识别考试身份和目标批次；用户确认当前仅客观知识训练，不宣称覆盖案例/论文。
2. 检索大纲版本/适用证据；出版社可核实大纲作者、ISBN、2022 年审定说明，但公开样章不完整。状态分别记录，不能凭印次称 2026 新版。
3. 若完整考纲未核实，采用用户已接受的教材局部模式；教程第 2 版公开目录含“系统质量属性与架构评估/质量属性场景描述”，保留教材定位而非伪造大纲编号。
4. 找可靠正文支撑，例如 SEI 对质量属性场景构成的原始资料；建立事实、翻译映射、目标和有依据的前置。此例不能据此证明完整考试范围。
5. 检查本人旧单元和在途任务，展示目标范围、估算及上限。确认后登记首批计划，优先完成前置少且来源清楚的单元。
6. 第一个知识点教学与六题合格提交，立即可学；总任务仍 running。后续来源不足跳过，无关单元继续。
7. 假设上限 400 分，共享阶段正常实际消耗 30 分，两个合格单元的首次正常生产消耗分别 75/90 分，第三个质量未通过单元首次正常生产消耗 50 分，则用户结算 245 分，释放 155 分。第三个单元的自动修复、重复调用和技术故障额外用量归平台。若只有共享阶段完成，也会结算该阶段正常用量。数值仅解释状态，不是实际报价或调用结果。
8. 重开小游戏从 job 快照和 manifest 游标恢复，正在答题版本不变化。后续完整大纲到达，先对照复用/补缺，新范围先确认再收费；高影响新目标不继承旧掌握。

## 11. 失败与恢复矩阵

| 故障 | 系统处理 | 用户内容/积分 |
|---|---|---|
| 身份歧义/大纲缺失 | 停在确认或教材局部范围 | 不悄悄生成其他考试 |
| 来源超时/限流 | 有限退避与可用替代；记录检查点 | 不触发无限积分消耗 |
| 冲突/缺图/不足六题 | 隔离单元、标明依赖阻塞、继续无关单元 | 不把待核实内容计为可学或合格交付 |
| JSON 截断/空输出 | 限次修复，重跑受影响检查 | 不显示半题，系统重试不重复扣分 |
| 供应商请求可能已执行但响应丢失 | uncertain；若无查询/幂等能力则限制重试并记平台费用 | 不承诺供应商恰好一次，只保证用户交付/扣分幂等 |
| worker 重启/租约抢占 | 由检查点恢复，旧 epoch 拒绝提交 | 不重跑全部、不重复计费 |
| 提交后通知丢失 | 重放事件或拉 manifest | 已交付可用，原回执返回 |
| 并发提交/取消竞态 | revision CAS 与同库短事务 | 不丢单元，不既退回同一积分又交付 |
| 积分/平台预算不足 | 安全边界 paused，追加需确认 | 原内容可学，不降质量强交付 |
| 已有内容被证实错误 | 撤回/新版本/重算影响，保留旧事实 | 系统作废不记用户答错，修复费用政策见 O07 |

## 12. 与现有项目的衔接及兼容性

| 现有位置 | 保留内容 | 必须调整的边界 |
|---|---|---|
| exams/content.mjs | ID/引用/来源/版本检查及 publicItem 思路 | 固定法条提取、单章单来源、至少 3 知识点；增加单元级检查和多来源证据，不能简单放宽旧公共审核 |
| exams/service.mjs | 本机测试服务、幂等回执、故障注入基础 | `published` 全局内容、local 单账号、整文件写入仅本机适用；新增私人身份/存储/单元交付，公共人工审核不能被私有自动发布旁路 |
| exams/account.mjs | 研习、判分调用、曝光/记录与游戏奖励 | 当前 contentHash 变化可阻塞命令；任务按 ID 读最新题；需精确发题快照、兼容增量和单知识点延后复测出口 |
| exams/review.mjs | 复习周期、首次资格、奖励槽位及历史 | 绑定新版本目标/题池，不把新资料追加当作重领游戏奖励机会 |
| minigame/runtime/transport.js | outbox、同键重试、未知网络结果处理 | 现有仅 session/state/command；扩展任务/manifest 查询和游标，内容新增不得粗暴清 pending 作答 |
| minigame/runtime/app.js / scenes/pages.js | 现有书册、学习、树与状态呈现 | 增加范围确认、预算预览、生成进度/部分可学/缺口；学习入口不设会员付费门槛 |
| content/exams-v2/chapter-draft.json | 原有测试/试学样例 | 不当作已核实系统架构设计师资料，不把旧草稿伪造为真人审核过的公共题库 |

新数据结构采用独立 schemaVersion/显式适配器。旧免费书册及学习记录需用真实迁移样本验证；不把新积分账户接入铜钱。当前云、真机和支付验收结果须重新查看，不能用本架构文档表示其已通过。

## 13. 架构验收标准（不是已运行结果）

| 编号 | 可观察验收 |
|---|---|
| A01 | 只有书目/样章时档案能建候选，但不会显示完整考纲已核实；用户确认不提升证据等级 |
| A02 | 目录改名/移位不新建知识身份、不丢记录；高影响拆分/合并/结论变化新版本不自动继承掌握 |
| A03 | required 依赖无环且有依据；缺依赖不发布，建议关系不锁学习；前置扩张不越确认范围 |
| A04 | 首个完整单元提交后可学，其他单元仍 running；不足六题/教学缺项/关键冲突不会开放；未见抽检不曝光 |
| A05 | 题目语义重复、假引用、OCR 否定词/单位错、双答案、来源版本错均有明确阻断夹具；盲解不见答案 |
| A06 | 零积分/会员到期仍可使用全部已交付和免费书册；阅读解析不发模型请求、不扣积分 |
| A07 | 并发/重试/崩溃/取消注入后交付与积分可对账；同交付键不同 bytes 拒绝；总扣分不超过用户上限 |
| A08 | budget 准入考虑在途最大输出；供应商 uncertain 不猜测扣分；暂停/取消不无限冻结过期积分 |
| A09 | 后续添加知识点不会使在答题目变化、pending 作答丢失或重复领游戏奖；来源撤回有精确影响追踪 |
| A10 | 读写他人 job/book/upload/evidence/manifest 均被拒绝；客户端无平台密钥和保留答案；支付回放不重复发分 |
| A11 | 新大纲先算兼容覆盖与在途缺口，未确认新范围不自动生成扣分；多个书册不串掌握状态 |
| A12 | 整体保留本机/云端/真实设备三层证据；质量抽样、首单元时延和每成功单元成本有实测，不能报未经验证准确率 |

## 14. 尚未讨论清楚的关键问题

以下不影响继续架构讨论或构造隔离本机原型，但应在对应模块正式行为/收费落地前确认。

| 编号/优先级 | 未定事项 | 建议与影响 |
|---|---|---|
| O01 / 已解决 | 档案启用权与平台复用 | 见 C12：私人候选自动核验后按证据范围用，共享已核实档案运营核验一次；具体质量规则归 O08 |
| O02 / 已解决（交付形态） | 教材、少量题和完整单元的使用 | 见 C13 与第 6 节；阅读资料、普通练习、完整单元分别验收，默认原资料导入，补充生成另确认。具体计费规则移入 O03 |
| O03 / 部分解决，扣费实现前 | 共享阶段和首次正常生成用量由用户承担；常规核验计费分类、部分取消/供应商未知用量及直接导入计量仍待细化 | C14/C15：共享与首次正常生成正常用量可扣，质量失败不免除首次正常生成费用；自动修复、重复调用和技术故障额外费用由平台承担。C16 已确认两轮、50%且最高¥0.20的平台额外预算 |
| O04 / 预检上线前 | 考试识别/建档预检、目录维护是否平台付费？免费搜索和重复预检上限是多少？ | 建议有限平台预检，深度私人整理确认预算后计费；无此边界会出现先收费才能知道买什么或无限免费研究 |
| O05 / 部分解决，会员销售前 | 充值 180 天是否采用；连续续费截止/宽限、升级按时间补价/补分、跨周期订单边界 | C20已确认周年自然月周期、周期开始一次发分与月底锚点。支付截止、回调延迟和升级订单候选规则见[会员订单边界](membership-order-boundaries-v1.md)；任务规模和并发值仍未确定 |
| O06 / 任务恢复上线前 | 预占有效期、预算暂停多久自动结束、跨积分到期如何释放、供应商 uncertain 最多等待多久 | 候选规则见[跨到期预占与结转](point-reservation-expiry-v1.md)：预占不同时结转，未用释放后按原到期与下期结转上限处理，运行/核对期限有界；尚待确认 |
| O07 / 部分解决，误题处理上线前 | 共享阶段无效的裁决、自动批量补偿和平台阻断期间的顺延细节 | C18确认已交付误题单元积分恢复口径；C19确认保留原期限且至少到账后30天、无会员基础档使用、不参与结转。其他运营规则仍见质量方案候选规则 |
| O08 / 部分解决，自动交付前 | 首期题型/文件/考试领域、重大错误定义、线上人工抽样与关停责任 | C17确认60知识点专业复核、85%首次及95%最终交付；其余建议先文字客观题，复杂OCR/图表单独验收；上线监控和处理时限见质量方案第9节待确认 |
| O09 / 支付与生产前 | 现有账号的真实云事务/身份/worker/支付能力、渠道收费和强制退款、历史权益兼容 | 本机已有代码不能证明云与收费可用；异常退款涉及已花积分和在途任务要独立处理，不设计负数欠款来默认追回 |
| O10 / 长期运营前 | 原始上传、来源快照、草稿和旧版本保留多久；账户删除怎样处理引用与学习历史 | 建议按数据类别保留，旧记录可追溯与用户删除请求兼容；具体期限与服务承诺需明确，不默许无限保存 |

O01 与 O02 的产品取舍已确认；下一步先讨论 O03 的共享检索/规划费用与失败分摊，再确认 O04–O08 的商业和运行边界。

## 15. 调研依据和文档验证范围

以下页面在本次对话已读取，适用性按正文边界理解，不宣称获取完整大纲或商用授权：

- [考试机构关于用书入口的通告](https://gxj.nanjing.gov.cn/njsjjhxxhwyh/202603/t20260310_5802650.html)。
- [大纲出版物与版本信息](https://www.tup.tsinghua.edu.cn/booksCenter/book_09190401.html)、[公开样章（非全文）](https://www.tup.tsinghua.edu.cn/upload/books/yz/091904-01.pdf)。
- [教程出版信息](https://www.tup.tsinghua.edu.cn/bookscenter/book_09190101.html)、[教程目录（不是大纲条目编号）](https://www.tup.tsinghua.edu.cn/bookscenter/bookcatalog?id=09190101)。
- [SEI 质量属性场景原始报告](https://www.sei.cmu.edu/documents/2031/2003_004_001_14180.pdf)。
- [DeepSeek Search/Fetch](https://api-docs.deepseek.com/guides/search/)、[JSON 输出](https://api-docs.deepseek.com/guides/json_mode/)、[价格](https://api-docs.deepseek.com/quick_start/pricing/)。
- [Ragas 断言支持检查方法](https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/faithfulness/)。

本轮验证仅包括源码事实、文档链接/路径、需求映射与状态/记账一致性审查；未运行新系统、真实模型调用、云事务、支付或准确率实验。开发计划待关键问题收敛后另行编写。
