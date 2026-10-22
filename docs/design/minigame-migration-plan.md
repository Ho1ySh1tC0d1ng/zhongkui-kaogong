# 钟馗考试微信小游戏迁移实施计划

**Goal:** 沿用现有小游戏AppID及用户指定CloudBase环境，在真实小游戏运行时完成一个行测试学章节的“来源审核→研习→国风闯关→纠错→穿插→间隔复习→知识树→收藏→跨设备接续”闭环。

**Scope:** 个人主体、竖屏Q版国风纸偶与书笺；保留既定学习判据及奖励金样。先迁移运行框架、补齐闭环、核验云与广告；付费权益模型保留但实际收费默认关闭。此次交付为评估和计划，不包括业务代码改造、依赖安装、账号/类目变更、资源开通、部署或发布。

**Files:** 以本文件为当前平台迁移计划；`zhongkui-exams-v2.md`保留产品/学习规则，`review-cycle-acceptance-v2.md`保留C01—C16金样，`trial-chapter-v2-plan.md`保留内容及跨层验收约束。具体新旧代码边界见下表与任务。

**Acceptance:** 正式运行入口是game.js/game.json；不再以普通小程序页面启动。核心流程低输入、不强制默想等待；学习与奖励由服务端判定，广告关闭不阻塞学习；L1本机、L2授权云、L3真实双设备分别验收。广告/支付/公开发布均有独立能力与授权门禁，不能因小游戏可启动而标记全部通过。

**Validation:** 本轮已运行`npm run test:exams`，30/30通过；做过代码依赖、文件及官方资料核对、文档一致性检查。此前114项全量测试和22项变异是历史结果，本轮未重跑；小游戏构建、Canvas点击、真机、云连接、真实广告及支付均尚未通过。本计划新增的脚本/测试仅在对应任务实现后执行。

日期：2026-10-22。任务沿用ZK-EXAMS-V2，按用户要求在main继续；当前已有未提交工作必须保留。本文件取代“另注册普通小程序、换AppID再实施”的旧路线。个人主体及当前AppID不变；云环境和地域从根目录.env读取，不新建、不销毁、不擅自升级套餐。

## 一、复用评估：复用规则，重做小游戏呈现与平台适配

| 现有文件/资产 | 判断 | 复用内容与必须处理的限制 |
|---|---|---|
| `exams/review.mjs` | 高复用，服务端保留 | 冻结slot/预算、首答按概念聚合、逐题基础奖、排期、纠错补领与回放。依赖structuredClone和服务端日期；选择支持该能力的云运行时或提供可验证兼容实现。继续补齐全部金样，不当作已完整交付 |
| `exams/account.mjs` | 中高复用，补齐规则 | 研习状态、账本、书册隔离、抽检、树投影、收藏和权益。它导入content.mjs，间接依赖Node，不能直接打包给小游戏。示例/对比/渐隐目前只是初步状态流；完整夜巡、奖励机会资格、误题补偿、广告与番茄钟还未完成 |
| `exams/content.mjs` | 服务端及运营高复用 | 来源指纹、版本、Schema、审核和publicItem过滤。包含node:fs/crypto/path，只在服务端运行；客户端只接收必要DTO，不能携带答案表、原始审核数据或运营权限 |
| `content/exams-v2/chapter-draft.json` | 内容结构可复用 | 当前3知识点18题及7/28天题池。仍为内部待审草稿，不是已授权商用真题库；需要本人确认才能发布。教学交互与变式质量仍需补齐 |
| `exams/service.mjs` | 契约/幂等思路可复用，基础设施重写 | 当前localhost HTTP、固定local测试账号、磁盘整文件提交及本机运营nonce不能直接上云。改真实微信身份、云事务、运营鉴权与发布快照；保留本机服务作隔离集成测试 |
| `exams/admin.html`、`scripts/exams-draft.mjs` | 继续用于运营 | 后台仍是Web页面，不需要迁入游戏。保留暂存/预览/审核，补CSV、来源获取、版本迁移与问题处理；真实内容不由测试代审 |
| `tests/exams-*.test.mjs`、`scripts/exams-mutations.mjs` | 高复用 | 本轮30项通过；22个已有变异可继续作为规则门禁。迁移后增加平台和云事务用例，不用既有测试覆盖率冒充新运行时通过 |
| `miniprogram/pages/index/*`、`pages/pilot/*` | 布局和绑定重做 | 当前共两套页面，依赖Page、setData、WXML、WXSS及原生页面路由。复用文案、交互语义、色彩与恢复思路；不把文件换名当成小游戏UI |
| `tests/pilot-native.test.mjs`、`tests/wechat-*-flow.mjs` | 场景判据复用，驱动重写 | 旧自动化依赖页面DOM/选择器和小程序页面数据。小游戏要真实Canvas触控与截图；调试快照只辅助断言，不代替真实点击 |
| `scripts/wechat.mjs` | 部分复用 | 复用.env文本读取、AppID格式校验及产物保密思路；新建小游戏构建器。旧build只生成compileType=miniprogram、app.json及页面，不能用于目标小游戏 |
| `domain.js`、`click_domain.js`、`pilot/*` | 历史参考，不另起第三套领域规则 | 保留旧原型及回归；当前v2以exams为主。避免把旧双项全局门槛、旧学习字段混进新规则 |
| `assets/brand/*`、国风设计稿 | 风格与头像复用 | 144像素头像适合账号上传；原稿可作美术参考，不等于完整游戏人物素材。需补纸偶动作、背景、叶片与藏品资产及其使用记录 |

不报一个未经验证的“整体复用百分比”：规则/内容/测试复用高，客户端视图需要重建，云适配尚未实现。服务端规则复用也不代表现有缺口已消失。

## 二、个人主体广告、付费与发布能力评估

### 已有证据与不能据此推出的结论

| 能力 | 本轮证据 | 当前实施决定 |
|---|---|---|
| 小游戏运行与云开发 | 微信官方示例有compileType=game、game.js/game.json、wx.cloud.init与云函数示例 | 沿用现有身份和环境做真实接入；不再把“小游戏模式”视为账号选错。旧工程缺game.json属于迁移任务，不代表已编译通过 |
| 个人广告变现路径 | 微信广告官方2024年培训资料含个人用户结算说明；官方小游戏示例提供激励视频和插屏API | 有可评估的广告接入路径；本账号是否能开通流量主、广告位是否有效、当前结算材料仍须核验。历史资料里的UV阈值、分成比例和时效不作为2026年的保证 |
| 激励视频发奖 | 官方示例按onClose的isEnded区分是否完整观看，且展示load/show错误 | 只有明确完整回调进入广告奖励流程；关闭、加载失败、无填充、未知回调不扣学习收益，也不阻塞下一题 |
| 个人小游戏实际内购 | 本轮未取得能确认当前账号可开通内购的现行官方/后台证据；微信开发文档直链抓取不可用 | `payments=disabled`。保留书册与终身免广告的业务模型，不展示可支付入口、不收款、不生成真实订单。标记“资格待核验”，不臆断永久不支持 |
| 普通个人小程序虚拟支付规则 | 腾讯云官方技能资料有“个人＋工具类目”等前置说明 | 该说明不能证明本游戏类目账号适用，不套用普通工具小程序费率/限额/接口结论到小游戏 |
| 正式发布材料 | 已有账号/环境不等于公开发布已获准；当前后台无法由代理读取 | 单列核验游戏类目、备案及账号实际要求的权属/自审/适龄/实名防沉迷/隐私材料。逐项记录是否适用及依据，不擅自宣称“个人IAA一定免全部资质” |

### 商业化运行边界

1. 首个可玩章节仍为免费试学。商业化暂按“广告能力可接则接，收费关闭”实施，不承诺所有未来内容永久免费。
2. “买书册永久解锁该册及更新，并获得账号终身免广告；单独买断免广告”的既定业务语义保留。实际商品、渠道、平台端支持和退款回调，只有相应账号能力确认后才进入落地任务。
3. 铜钱仍只能通过学习/已认可奖励获得，不开放人民币充值，不兑现、不转赠交易；盲盒仅兑换永久纪念品，不做现金购买随机物品。能力未核验时不加入外部收款码、网页支付或其他收费替代路径。
4. `CapabilityManifest`由服务端配置并带版本：runtime、cloud、adEligibility、rewardedAd、interstitialAd、payment、releaseReadiness各自有NOT_VERIFIED/READY/BLOCKED；不能以单一isPaid或“个人”字段推导全部平台能力。广告位ID通过必要配置下发，上传私钥、AppKey、运营凭据及云账号ID不进客户端。
5. 如果个人小游戏最终无法开通内购，保留IAA路线；是否变更主体或产品收费方式再由用户决定。本计划不授权变更主体，也不假设任意付费功能已可实现。

### 番茄钟与广告策略

- 默认计时保留，仅前台学习计时；切后台/看广告暂停。到时先等待当前题或整个材料题组提交确认，再出现“休息书笺”。不在结论/依据作答中间覆盖广告。
- 区分两种广告：**平台允许且账号已开通的插屏**才是到点自动展示的候选；**激励视频**单独通过“观看广告领取装扮”入口触发。此为迁移建议，插屏是否自动启用必须核实当前展示规则，不能把激励视频强制播放当作旧需求的实现。
- 广告无资格/加载失败/关闭/无填充时，仍能“继续研习”；SDK规定的关闭方式和时间由组件决定，不伪装关闭按钮或承诺自行设置几秒可关。
- 免广告权益若有真实有效来源，不调用广告SDK，在相同学习条件、奖励池和次数上限下直领；未开通支付时没有凭空生成的付费用户。
- 每次奖励用服务端BreakTicket绑定账号、学习段、日期和配置版本；一次学习条件最多领一次，同一票据不得兼领广告奖励和免广告奖励。回调重放、重复监听和重连不重复发奖。
- 平台若提供服务端验证，按官方方式接入；只有客户端SDK回调时，明确标记`SDK_CALLBACK_ONLY`，不能声称服务端独立验证了观看。其限额/票据/审计和是否接受该信任级别发低价值装扮须进入广告上线复审。没有可靠完成证据不发广告奖励，但学习不中断、不消耗已完成的领取资格。

## 三、架构与状态归属

```mermaid
flowchart LR
  Source[官方原文与来源快照] --> Draft[草稿与格式校验]
  Draft --> Admin[运营Web审核与版本发布]
  Admin --> Published[不可变内容版本]
  Game[小游戏Canvas场景与触控] --> Adapter[微信平台适配器与请求恢复]
  Adapter --> Fn[小游戏云函数入口]
  Fn --> Rules[exams学习及奖励规则]
  Rules --> Tx[账号及书册事务存储]
  Published --> Fn
  Ad[微信广告组件] --> Adapter
  Fn --> View[不含待答答案的视图DTO]
  View --> Game
```

- 建议先以原生Canvas2D实现竖屏场景和滚动书笺，通过任务1验证排版/性能再固定方案。参考官方示例，不复制其中旧基础库版本、演示AppID、广告ID、额外权限或插件。官方minigame-canvas-engine可作轻量排版参考，其开放数据域场景不能直接当作完整游戏引擎。若验证不满足文本/触控要求，再比较Cocos等方案，单独记录依赖和工期变化，不并行维护两套新UI。
- 场景：书阁/书斋→研习→夜巡关卡→知识树→藏阁/我的；四导航与书斋道具调用同一SceneRouter，只有一个业务状态源。国风纸偶与动画不改变作答资格，不按速度打分；动效可跳过，拖动有点击替代。
- 云端Node规则继续使用exams模块。客户端仅接收SceneView/QuestionView/FeedbackView，不运行带Node依赖的account/content，不携带未作答题答案。所有余额、随机结果、时钟、排期和权益由云端决定。
- 身份从云函数真实微信上下文取得；deviceId只作接续标识，不作登录凭据。缺真实身份即拒绝写入，不能回退local固定身份。
- 存储以账号钱包/库存、每书册状态、机会领取、不可变事件、命令回执、发布版本分责；名称拟为zk_exam_accounts_v2、zk_exam_books_v2、zk_exam_claims_v2、zk_exam_events_v2、zk_exam_commands_v2、zk_exam_publications_v2。创建前先读现有资源，避免覆盖同名数据。
- 一次正式提交在同一受支持云事务中完成：校验账号/设备租约/内容版本/expectedRevision→判分→首答聚合/排期→逐题领取与段余额→事实事件→回执。UI只在确认事务成功后庆祝/加铜钱。按题组上限8题验证事务操作和文档大小约束；若存储不支持必要原子性，先调整存储方案，不能拆成半成功多次写。
- 幂等键对请求重试去重，奖励机会按既定NEW谱系、REVIEW周期＋slot、ASSESSMENT阶段去重；旧回执返回当前投影，不能回滚后来修复后的钱包。
- 云端日边界使用上海日期。缓存保留已见内容与待提交命令，但沿用必须联网才正式学习/领奖的决定；断网只读，未知结果保留原命令键。切后台不当答错、不清空已确认收益。
- CloudBase目标是用户已经指定的同一环境；最后一次核验显示UNAVAILABLE且微信侧查询ret=1000。本轮未重新查询，不当作现在仍不可用的实时事实，也不标记已恢复。任务0重新核验关联、地域和服务状态。

## 四、实施任务与验收

以下新增路径和命令是待实施交付物，不是当前已经存在或已经运行的能力。按任务0→1→2→3→4→5→6→7→8推进；任务2商业化/公开发布门禁未通过不阻止隔离本机核心开发，但阻止相应真实能力上线。

### 任务0：目标身份与云环境核验，不换号不重建

**Files:** 更新`docs/testing/minigame-platform-evidence.md`；配置仅合并根.env的现有键，必要时给.env.example补空键。

**Behavior/Steps:** 复用现有AppID与环境，记录小游戏运行方向一致；查询微信工具登录、目标项目与环境元数据、关联/权限、数据库类型、可用运行时及资源配额。先读环境/云函数/集合列表，不改账号、不擅自初始化或购买。云端写验证需要明确目标与授权后再进行。

**Validation:** 使用已存在wechatide的`check_wechatide_status`、`cloud_env_list`及指定env的只读云函数/库查询，按实际help确认参数。G1小游戏身份、G2环境/预算、G3真实身份下的最小往返分别记录；G3如需部署探针，先说明函数与写入范围。环境ID存在但UNAVAILABLE、无权限、关联不一致、需扫码分别给出明确停点。既有错误不靠无限重试解决。

### 任务1：可读、可点、可恢复的真实小游戏骨架

**Files:** 新建`minigame/game.js`、`minigame/game.json`、`minigame/runtime/platform.js`、`minigame/runtime/scene-router.js`、`minigame/ui/scroll-sheet.js`、`minigame/ui/hit-regions.js`、`minigame/scenes/study-room.js`、`scripts/minigame.mjs`、`tests/minigame-build.test.mjs`、`tests/minigame-ui.test.mjs`；按需修改package.json。

**Behavior/Steps:** 新构建器输出dist/minigame，`compileType=game`、入口game/game.js及game/game.json、`miniprogramRoot=game/`；Node服务端产物与客户端分区，保留旧miniprogram与旧构建命令。新脚本定义build/check后再使用。先写缺入口、错误类型、客户端混入Node/秘密材料的失败测试，再做最小绿色实现。

**Validation:** 新增脚本落地后通过Node包装器执行`node scripts/minigame.mjs build`与`check`、相关node:test。真实开发工具打开后显示小游戏且无缺game.json错误。Canvas显示2000字解析、长选项、三题共享材料及滚动区域；点击命中与不同DPR/安全区一致，不截断必需文字。375逻辑宽度下基础正文不少于18逻辑像素，核心触控区域至少44×44逻辑像素；实测iOS/Android及至少一台普通性能设备，动效期间稳定30fps目标、静止时按需绘制。未达到则先修排版/渲染方案，不直接堆更多场景。

### 任务2：个人主体商业化和发布能力证据表

**Files:** 扩展`docs/testing/minigame-platform-evidence.md`；新建服务端`exams/capabilities.mjs`及`tests/exams-capabilities.test.mjs`，按需要记录必要空配置键。

**Behavior/Steps:** 由当前账号实际页面/官方支持确认流量主、可用广告形态及广告位审核；支付资格独立核对，不能套普通小程序“工具”条件。记录广告、内购、公开发布材料逐项状态与证据日期。遇到登录、协议、实名认证资料、银行卡/税务信息、扫码、费用时交用户操作，不读取或绕过已拦截站点。

**Validation:** NOT_VERIFIED/BLOCKED时客户端没有实际购买/收费入口，不调用支付；不能通过前端改isPaid解锁权益。广告未开通时正常完成学习；模拟广告和模拟订单明确为测试夹具，发布包不能携带测试授予入口。若材料缺失，仅阻塞广告/收费/发布相关阶段，不要求先重建AppID或环境。

### 任务3：来源、审核发布与真实云事务闭环

**Files:** 保留并补齐`exams/content.mjs`、`exams/admin.html`、`exams/service.mjs`；新建`exams/cloud-service.mjs`、`exams/cloud-store.mjs`、`cloudfunctions/zkExamV2/index.js`及`cloudfunctions/zkExamV2/package.json`、`scripts/exams-source.mjs`、`scripts/exams-import.mjs`、`tests/exams-cloud.test.mjs`、`tests/exams-import.test.mjs`；既有内容及服务测试扩展。

**Behavior/Steps:** 服务器入口调用现有领域模块，增加真实OPENID/设备租约/事务/回执；本机HTTP身份保留在显式开发模式。固定官方来源采集的HTML原始快照、提取定位和指纹；JSON/CSV进入暂存，逐项错误定位。审批不可变版本，发布指针与实质更新迁移分开；运营权限与学习者隔离，不能把本机nonce当正式后台鉴权。

**Validation:** 先建立鉴权、事务半失败、同账号并发、回放旧回执、过期内容和越权撤回的失败用例，再实现。源码变异覆盖绕过来源/语义版本/审核、固定local身份回退、漏事务成员、旧回执覆盖当前状态。真实云最小回路在明确授权后运行，独立测试内容与账号数据，不代审真实草稿、不覆盖用户原记录；单元数据库替身不冒充L2。

### 任务4：把完整学习闭环接到可玩的研习与夜巡

**Files:** 扩展`exams/account.mjs`、`exams/review.mjs`及对应测试；新建`minigame/scenes/learning.js`、`minigame/scenes/patrol.js`、`minigame/runtime/transport.js`、`minigame/runtime/outbox.js`及对应测试。

**Behavior/Steps:** 诊断→完整示例→可点击的案例对比→提示渐隐→独立结论＋所需依据/步骤→反馈；补学后穿插其他知识点，再以未见变式检验。题目和游戏关卡是不同对象，学习判据不因过关动画改变。单选、多选、填空、排序/匹配只按题目需求呈现，填空优先点击词块并标辅助；需要独立文本时用小游戏键盘能力，不能用词块冒充无提示测量。

**Validation:** 必须覆盖C01—C16与原四个金样：43/22、42/0、43/10、保底65/0；三slot奖励各一次但同概念只推进一次、混合概念独立、部分已领只补未领、NEW/REVIEW不双发、换关/设备/类别不刷新机会。完整示例/对比/渐隐必须各有完成证据，不是连点三个“下一步”就当作掌握。错后新题不把同日补练刷成独立叶片/间隔进阶；不足穿插题则明确延后。真实触控完成新学、答错、纠错、穿插、次日复习和7/28天抽检，日期夹具与真实长期观测分开。

### 任务5：知识树与收藏、日签的游戏场景

**Files:** 新建`minigame/scenes/knowledge-tree.js`、`minigame/scenes/collection.js`、`minigame/scenes/profile.js`；扩展account相关投影、事件及测试；复用`assets/brand`，新增游戏美术清单和经过许可的纸偶动作资源。

**Behavior/Steps:** 书斋纸偶、树枝、书笺构成统一视觉；四导航和道具入口同义。默认薄弱项优先，一题一叶，独立对错比例控制荣枯、曾错留痕，辅助-only中性；按书册隔离，不凭总历史正确率抹掉近期错误。永久纪念品、装扮、常驻主题池、心愿保底和重复返币保留。日签为鼓励寄语，不宣称预测结果。

**Validation:** 100叶片场景有可用聚类/滚动与命中，不只画静态图；叶片详情可回到对应补学。不同书册切换不串学习证据、全局收藏不丢。开盒扣币/结果/库存/返币/保底原子且重试同结果，金币不充值；日签日唯一、考试日升级幂等。没有现金购买随机物品入口。

### 任务6：番茄钟、广告与同条件奖励

**Files:** 新建`minigame/runtime/pomodoro.js`、`minigame/runtime/ads.js`、`exams/ad-rewards.mjs`、`tests/minigame-ads.test.mjs`、`tests/exams-ad-rewards.test.mjs`；按能力表接入服务端票据及客户端休息书笺。

**Behavior/Steps:** 先实现假SDK可注入的状态机，后接真实已批准广告位。生命周期只注册一次监听并清理；onHide暂停计时，回前台恢复原学习段。区分插屏与激励流程；未经核验不自动展示真实广告。奖励条件只在服务端结算。

**Validation:** 加载失败/无填充/提前关闭/unknown回调/重复onClose/切后台/网络丢回执/恶意重复领奖/免广告与广告并发领取全部覆盖。三个广告失败路径都能继续下一学习任务；不扣已得铜钱、不重置首答、不因广告自动判错。完整播放只领取一次，同条件免广告直领同池同上限；测试夹具不得开启真实付费权益。真实广告验证需要账号资格及广告位READY，测试不人为刷广告流量。

### 任务7：同账号双设备接续与内容版本恢复

**Files:** 扩展cloud-store、transport/outbox，新增`tests/exams-recovery.test.mjs`及实际设备证据记录。

**Behavior/Steps:** 每书册一个有效会话，显式接管使旧设备停写；网络未知结果保留请求键，确认冲突后查最新状态。内容改义后归档旧证据并重新学习，排版/标题润色不清空资格。经确认误题才失效学习影响并追加一次补偿，不覆盖原事实。

**Validation:** 同微信账号两台真实设备接管，旧端写被拒，按服务端记录核对机会只领一次。另覆盖半题组断线、整组提交后丢响应、领取后切端、开盒后重连、云存储失败与重启。L3不是两个本机窗口；无法取得两台设备时明确BLOCKED。迁移旧本机测试身份数据不自动当微信账号真实成绩，待用户确认可导入的记录与归属后再迁移。

### 任务8：变异、实际游戏流程、复审与发布准备

**Files:** 扩展`scripts/exams-mutations.mjs`或同目录新增明确小游戏变异入口；新建`tests/wechat-minigame-flow.mjs`、`docs/testing/minigame-delivery.md`；更新当前计划状态。

**Behavior/Steps:** 重新运行领域与迁移相关测试，再定向源码变异；真实微信工具编译与原生模拟器触控，最后真实设备和授权云联调。Canvas自动化不再使用WXML选择器；采用微信工具当前支持的触控能力或原生Computer Use。开发构建可提供只读语义/命中快照辅助定位，不能直接调用业务函数代替点击，也不能进入发布产物。

**Validation:** 在保留既有周期、奖励、来源变异的基础上，增加错误运行类型、客户端混入答案/秘密、触控坐标偏移、unknown广告回调发奖、重复监听/票据双领、onHide计时、无支付能力仍调支付、断网生成新请求键等变异。关键变异需被杀死，生存项明确复审；不以改坏语法导致测试无法启动冒充业务断言杀死。L1/L2/L3和广告/支付/发布分别记passed/failed/blocked。P0/P1问题闭环后才进入公开发布准备，实际上传、提审、备案资料与收费仍分别核对授权。

## 五、兼容、风险与回退

- 旧小程序代码作为历史原型保留，不删除用户工作；新小游戏输出到独立dist/minigame，不复用dist/wechat/wechat-test路径，不把旧原型传为新成品。
- 云函数/集合部署前先检查同名资源、备份可回退版本，发布以内容快照和函数版本切换；不销毁原环境。任何结构迁移先在独立夹具验证，再明确真实记录的归属/备份/操作范围。
- 最大交付风险是长文本Canvas交互、个人商业化资格、现有环境关联与云事务。任务1先验证文本，任务0/2提前核验平台，避免全部UI做完才发现不可上线。
- 首版完成范围仍只有一个行测试学章节，申论/作文/口试不纳入。付费、广告或材料门槛不通过时，允许交付明确标注的开发体验闭环，不把它宣传为正式商业上线。
- 基础学习、纠错、复习与收藏不得被商业化资格绑定；任何无法兑现的永久付费权益不提前售卖。

## 六、证据与未核验项

截至2026-10-22，本轮仅使用官方发布者/官方仓库作为平台判断依据：

1. [微信官方小游戏示例](https://github.com/wechat-miniprogram/minigame-demo)，以及其[项目配置](https://raw.githubusercontent.com/wechat-miniprogram/minigame-demo/master/project.config.json)、[game入口](https://raw.githubusercontent.com/wechat-miniprogram/minigame-demo/master/miniprogram/game.js)、[云开发说明](https://raw.githubusercontent.com/wechat-miniprogram/minigame-demo/master/CLOUD_README.md)。支持技术架构路径，不保证当前账号权限；示例中的固定资源与旧版本不得照抄。
2. [微信官方激励视频示例](https://raw.githubusercontent.com/wechat-miniprogram/minigame-demo/master/miniprogram/js/api/AD/createRewardedVideoAd/index.js)、[插屏示例](https://raw.githubusercontent.com/wechat-miniprogram/minigame-demo/master/miniprogram/js/api/AD/createInterstitialAd/index.js)。支持SDK流程和完成/失败判据，不是本账号开通凭证。
3. [微信广告官方流量主培训PDF](https://training.tencentads.com/uploads/202406/p3QdnttL_FhMfKa.pdf)，第4页历史门槛、第6—10页开通流程、第21页个人结算。资料属于2024年，门槛/分成/时间要求不当作2026现行承诺。
4. [腾讯云官方虚拟支付技能资料](https://github.com/TencentCloudBase/skills/blob/main/skills/cloudbase-wechat-integration/references/virtual-payment.md)，其中个人“工具”类目条件不证明本小游戏账户适用。
5. [微信官方Canvas布局参考](https://github.com/wechat-miniprogram/minigame-canvas-engine)，只作排版方案参考，未安装/选定依赖。
6. 微信开发文档的接入指南、IAA及广告/支付直链本轮抓取不可用；公众平台又有既有浏览器站点拦截，未尝试绕过。当前个人账号支付资格、最新流量主门槛、具体发布材料、广告回调服务端核验能力仍待真实官方/后台证据，不能用社区文章代替。

## 七、本轮自审与交接

- 用户新方向已覆盖：同AppID/环境→任务0/1；代码复用→第一节；个人广告/付费→第二节及任务2/6；学习闭环→任务3/4/7；国风闯关与收藏→任务1/4/5；实际验证→任务8。
- 特别保留旧周期金样，解决“换成游戏就改了首答与奖励判据”的回归风险；明确Node依赖不能打进游戏，Canvas自动化不能沿用旧DOM脚本，本机原子文件不是云事务。
- 本轮计划评估完成，实施尚未开始。下一步从任务0与1执行；不再要求用户申请普通小程序AppID。部署、真实广告/付费和公开发布仍需具体授权和相应门禁。
