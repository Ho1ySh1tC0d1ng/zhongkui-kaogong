# 钟馗考试纸偶书斋 UI 与场景动效 Implementation Plan

**Goal:** 用户在纸偶国风界面中直接开始每日修习，完成清晰、不被动画阻塞的答题与纠错，并能理解知识成长、收藏及私人资料交付状态。

**Scope:** 四项导航、今日修习、书阁、专注答题、反馈结算、知识树、藏阁、每日签、我的、私人资料完整 UI 流程及逐场景动效；分阶段实施。排除重写判分和调度规则、生成后端实现、真实收费、云部署、公开发布。本次仅交付计划。

**Files:** 仓库 `/Users/guandata/Documents/work_space/zhongkui-kaogong`；下文路径均相对此根。文件责任见第 3 节；新增文件均为未来交付物，不表示已存在。

**Acceptance:** 首次选册后默认今日修习；复习优先且未完成题组可接续；四项导航与专注答题切换正确；庭树和明细表达真实证据；全部场景具备可取消、低动效及失败状态；私人资料在真实契约可用后完成范围/预算确认、部分可学及恢复；小游戏构建、交互和真机证据分别验收。

**Validation:** 本轮仅核对路径、现有命令、规则一致性及需求覆盖；执行阶段使用第 7 节命令与各任务检查。未执行实现测试，不能引用历史通过数作为本轮结果。

日期：2026-10-23。状态：可执行计划，尚未实施。默认单 Agent；不自动创建任务、worktree、提交、MR 或部署。

## 1. 已确认决策与依据

1. 学习与场景平衡：书阁/藏阁有完整场景感，修习以清晰书笺为主。
2. 首次使用选择书册，后续默认今日修习；当前书册可一步切换。
3. 主操作推荐今日任务，优先到期复习，再接新学；保留自主选择，已有题组先接续。
4. 知识树为庭树总览＋章节明细，不要求在手机上拖拽完整知识图谱。
5. 答题时隐藏主导航；退出/进度在顶部，提交在底部，钟馗仅在点拨和反馈出现。
6. 每题轻反馈，每组完整结算；共享材料整组提交前不反馈。
7. 温润纸偶，奖励适度活泼；所有场景交付动画分镜、时长、取消和低动效规则。
8. 私人资料流程完整设计、分期联调；不借 UI 改造重开已暂停的付费细则讨论。

依据：[v2 设计](zhongkui-exams-v2.md)、[私人资料架构](private-ai-exam-architecture-v1.md)、[私人资料实施计划](private-ai-exam-implementation-plan-v1.md)、[小游戏迁移计划](minigame-migration-plan.md)。本计划覆盖 UI 决策；学习资格、奖励、预算和订单的领域事实仍归上述契约所有。

参考：[Duolingo 路径](https://blog.duolingo.com/new-duolingo-home-screen-design/)、[角色形状语言](https://blog.duolingo.com/shape-language-duolingos-art-style/)、[每日故宫](https://www.dpm.org.cn/classify_detail/179566.html)、[纪念碑谷视觉识别案例](https://nelewellens.com/design-work/monument-valley-2)。分别借鉴任务引导、角色一致性、文化仪式、构图；不复制素材。这些资料不是本产品学习效果的证据。

## 2. 现状、架构与边界

- `minigame/runtime/app.js` 集中 Canvas 绘制、点击区域、动作分发和动画帧调度；`scenes/pages.js` 输出文本/按钮块。不是 DOM 页面，不能靠修改网页 CSS 完成此次改造。
- 当前五项导航为书斋/修习/知行树/藏阁/我的。改为修习/书阁/藏阁/我的；知识树属于当前书册，修习与书册详情提供入口。
- `runtime/transport.js` 持有请求 outbox、请求幂等键、revision 和重试；保留其唯一写入路径。动画不得发币、扣分、判分或推进复习。
- `scripts/minigame.mjs` 显式枚举构建文件和允许资产。每新增运行时文件或资产须同步此清单，不能直接修改 dist。
- 私人生成服务在已读仓库中仍为计划。先做显式 synthetic 夹具预览；真实接入依赖私人资料计划 M1—M3 的契约和能力。未接入时不显示成功、可用余额或真实生成按钮。
- 页面拥有选择/展开/滚动等临时状态；服务端拥有学习与奖励事实；动效控制器只拥有视觉时间轴。草稿按环境、账号/书册及任务身份隔离，兼容已有草稿读取。
- 不强行把原型单章数据伪装成多考试目录。多书册选择需要可信目录和切换契约；该依赖未完成时仅展示唯一真实书册，首次引导选择该册。

## 3. 文件与责任地图

| 文件 | 操作与职责 |
|---|---|
| `docs/design/ui-paper-theater-spec.md` | 新增：信息架构、各页状态、组件、动效逐项规格及设计决策 |
| `docs/design/ui-paper-theater-prototype.html` | 新增：可本地查看的关键页面高保真交互稿，明确标注演示数据；不是运行时实现 |
| `assets/brand/README.md`、`assets/ui-paper/` | 修改/新增：素材来源、授权、尺寸、纸偶分层和资源清单 |
| `minigame/runtime/app.js` | 修改：四导航、布局、生命周期、输入、场景与动效接线 |
| `minigame/scenes/pages.js` | 修改：各页语义块、入口和领域状态映射 |
| `minigame/ui/scroll-sheet.js`、`minigame/ui/hit-regions.js` | 修改：排版、组件、颜色、裁剪区域命中和滚动 |
| `minigame/ui/motion.js` | 新增：可注入时钟的动效时间轴、取消、跳过、低动效、完成去重；避免把复杂生命周期继续堆入 app.js |
| `minigame/runtime/transport.js` | 仅在真实目录/私人契约就绪后修改；保留 outbox 和同键重试语义 |
| `scripts/minigame.mjs`、`scripts/minigame-fixture.mjs` | 修改：显式资源打包与隔离界面场景夹具 |
| `tests/minigame-ui.test.mjs`、`tests/minigame-integration.test.mjs`、`tests/minigame-transport.test.mjs`、`tests/minigame-build.test.mjs` | 修改：现有行为边界与打包回归 |
| `tests/minigame-motion.test.mjs`、`tests/minigame-private-ui.test.mjs` | 新增：时间轴和私人 UI 状态/故障检查 |
| `tests/wechat-minigame-flow.mjs` | 修改：四导航和真实控件路径、证据采集；保留领域断言 |
| `docs/testing/ui-paper-theater-delivery.md` | 新增：实际验证结果、截图/录像索引、设备和未通过项 |

不新增第二套后端或通用框架。若 pages.js 随实施失去可维护性，再按已出现的独立场景职责拆分，并同步构建清单；不预建空目录架构。

## 4. 设计系统与场景规格

首轮值：宣纸 `#F6F1E6`，墨色 `#263C35`，竹青 `#355E50`，朱砂 `#B64D3E`，暖金 `#B28B45`。正文 17–18、辅助文字 13–14、标题 24–28 逻辑像素；4/8 间距体系，页面边距 20–24；触控区至少 44×44。实际组合需测正文对比度≥4.5:1。正文使用清晰系统字体，装饰字体必须有授权及回退。

主按钮唯一强强调，次按钮浅底/描边；选中与错误不可复用同一朱砂样式。状态同时有文字/图形，纸纹不压在题干上。铜钱与生成积分分离，答题页隐藏资产余额。开发连接信息只在测试态出现。

| 页面 | 内容顺序与关键状态 |
|---|---|
| 今日修习 | 当前书册、小幅书斋、今日任务卡、主按钮、继续/自主入口、薄弱项。无任务、过期题组、不可用服务各有明确下一步；无可靠时间数据不编造预计时长 |
| 书阁 | 平台/私人书册、文字标签、可学状态、添加资料；支持清晰列表等价入口 |
| 书册详情 | 考试类别/年度、覆盖范围、目录、继续/复习、知识树、生成状态；未交付与已交付分开 |
| 题目 | 退出/题序、材料/题干/选项、底部提交；长材料展开可回看；退出保存草稿而不误称已服务端提交 |
| 反馈 | 结果、关键原因、我的选择/正确依据、解析/来源、下一步；辅助通过与独立通过明确区分 |
| 知识树 | 当前书册、庭树总览、章节状态列表、知识点明细；空态与辅助中性，曾错记录保留 |
| 藏阁 | 我的陈列/主题礼匣、规则与概率、心愿进度、消耗确认、结果/重复返还；不能把开匣演出当发奖事实 |
| 我的/每日签 | 记录、考试日期、账号、铜钱/积分账目、声音和低动效；当日签结果复用，鼓励不预测考试结果 |
| 私人资料 | 选考试→导入→范围→预算→制作→部分可学；缺源、报价失效、预算不足、失败/恢复、撤回内容分别表达 |

### 动效登记表

以下每行都必须在设计规格中补充分镜（起始/中间/结束帧）、元素层级、缓动、打断后静态终态和声音。统一 ease-out；奖励允许小幅回弹。低动效使用即时状态＋短淡入，无持续摆动。声音默认关闭，不自动播放。

| 触发 | 动作 | 目标时长 | 中断/失败约束 |
|---|---|---|---|
| 首次书斋入场 | 背景→案桌/纸偶→任务卡 | 450–650ms | 主按钮就绪即能点；再次进入简化 |
| 书斋闲置 | 灯火微变、纸偶偶发轻摆 | 间歇 | 切后台/离页即停；静态时不持续重绘 |
| 开始修习 | 任务卡接续展开书笺 | 240–320ms | 不阻挡内容加载，不允许旧场景点击穿透 |
| 切书/开卷 | 封面轻翻、目录接续 | 180–320ms | 标题与数据同版本；失败保留原册并提示 |
| 选项选中 | 描边、标记、轻压纸 | 100–160ms | 最后选择生效，命中区与视觉一致 |
| 提交 | 等待态→确认落印 | 180–260ms | 等待时间取决于网络；未知结果不落成功印 |
| 答对 | 小印章、小妖退场 | 250–400ms | 解析/继续立即可用 |
| 答错 | 差异高亮、误区标签 | 180–280ms | 无抖屏、闪红、羞辱或扣血 |
| 点拨 | 钟馗轻入、提示书条展开 | 220–320ms | 关闭保留题位，使用提示记录为辅助 |
| 解析 | 内容展开、依据标记淡入 | 160–220ms | 不抢滚动位置，不遮长文本 |
| 题组结算 | 结果先出→纸符收妖→成长奖励 | 700–1000ms | 可跳过；奖励只消费已确认回执 |
| 树总览/新叶 | 枝叶淡入/相关叶片展开 | 300–500ms | 增量合并，不重播整个历史 |
| 制作资料 | 小纸页等待/完成单元入册 | 入册约180ms | 无虚假百分比；新可学入口不抢焦点 |
| 开匣 | 揭封→开盖→藏品→说明 | 900–1200ms | 可跳过；同一结果不重复扣币/播放 |
| 重复藏品 | 藏品→重复说明/已确认返还 | 300–450ms | 返还金额来自结果，网络未知不猜测 |
| 陈列 | 移入位置、柔和落定 | 250–350ms | 保存失败保留重试状态 |
| 每日签 | 轻摆→签条升起→签文 | 700–1000ms | 可跳过，重复进入不重抽 |
| 保存/恢复 | 图标与文字更新 | 120–180ms | 本地草稿与服务端保存用不同文案 |
| 断网/失败 | 静态错误与恢复按钮 | 即时 | 保留答案/阅读位置，无全屏强制动画 |

## 5. 实施任务

### Task 1: 可评审的视觉规格与交互稿

**Files:** 新增第 3 节两份设计文件；更新 `assets/brand/README.md`；新增 `assets/ui-paper/` 中实际使用的素材。

**Behavior:** 从文字方案转为能查看各页与异常状态的高保真稿。

**Steps:**
1. 复核当前代码与已有修改，记录适用项目约束；复用现有钟馗品牌，不覆盖原始母版。
2. 绘制首页→题目→错误反馈→结算完整主流程；同时完成所有页面状态和动效登记表。原型用本地 synthetic 数据，不调用真实服务。
3. 实现可点击的原型和动画示例；覆盖窄屏、长题、共享材料、空态、离线和生成部分完成。
4. 为背景、角色、前景内容、反馈分别标明层级、尺寸和资产授权；题目内容层保持稳定。首版可用原创矢量纸偶，不依赖另行购买素材。

**Validation:** 用内置浏览器查看本地交互稿；检查 320、390、430 逻辑像素宽与至少一个矮屏，记录截图；逐行核对第 4 节页面/动效覆盖和颜色对比。期待内容完整、入口可达、无重叠。此任务不运行领域测试。

### Task 2: Canvas 组件与可取消动效基础

**Files:** 修改 `runtime/app.js`、`ui/scroll-sheet.js`、`ui/hit-regions.js`（均位于 `minigame/`）；新增 `minigame/ui/motion.js`、`tests/minigame-motion.test.mjs`；修改 `tests/minigame-ui.test.mjs`、`scripts/minigame.mjs`、`tests/minigame-build.test.mjs`。

**Behavior:** 当前统一大按钮和手动 y 累加布局升级为明确组件层级；动效与业务命令解耦。

**Steps:**
1. 先写失败检查：长文不丢字、底部按钮不遮内容、裁剪后的可见按钮区域能命中、遮罩不穿透；动效取消/跳过/后台恢复只产生一个终态。
2. 实现 token、主次按钮、状态标签、固定操作区与可滚动内容区；使用画布真实字体度量而非硬编码文字宽度。
3. 时间轴注入时钟；场景切换取消旧时间轴，跳过直接显示已确认终态，静态时合并/停止不必要重绘。持久化声音和低动效偏好。
4. 同步明确构建文件和资产清单，保持生产包不含测试快照、答案及服务端秘密。

**Validation:** 运行 V1 的 UI、motion、build 定向测试。期待假时钟精确验证中断/终态，不靠等待真实时间；构建新增资产齐全且秘密边界仍成立。

### Task 3: 四项导航与今日推荐入口

**Files:** 修改 `minigame/runtime/app.js`、`minigame/scenes/pages.js`、`tests/minigame-ui.test.mjs`、`tests/minigame-integration.test.mjs`；目录契约就绪时才修改 `minigame/runtime/transport.js`。

**Behavior:** 默认进入今日修习；知识树下沉书册；首次选册及后续接续一致。

**Steps:**
1. 先写失败检查：有未完题组优先恢复；无未完题组但有到期内容推荐复习；无复习推荐可用新学；均无内容时解释原因。
2. 复用现有服务 start/review/resume 能力，不在前端自行生成新排期。跨日题组先执行既有归档/恢复规则，不当成当天新题。
3. 目录服务仅提供单册时只显示真实单册；完成多册契约后再做切换，验证书册名称、任务、草稿和知识树同步切换。
4. 接入书斋入场、闲置和书册过渡；主操作就绪即可点击。

**Validation:** V1 的 UI/integration 测试；原型和小游戏检查首次/再次进入、跨日、空态和服务失败。期待不产生两个活动题组、不串书册数据。

### Task 4: 专注答题、纠错及组结算

**Files:** 修改 `minigame/runtime/app.js`、`minigame/scenes/pages.js`、`tests/minigame-ui.test.mjs`、`tests/minigame-integration.test.mjs`、`tests/minigame-transport.test.mjs`。

**Behavior:** 答题内容稳定、反馈可读，纸偶动画不影响成绩和奖励。

**Steps:**
1. 先写失败检查：整组提交前不泄露解析；退出再进恢复选项；提示标辅助；快速双击只发送一次业务提交；未知网络结果使用原键重试。
2. 实现固定提交区、材料展开回看、键盘输入适配、退出草稿状态；反馈按结果→原因→依据→解析→下一步排列。
3. 接入选中、提交、点拨、正确/错误、解析、收妖动画。动画事件仅由新确认的任务/奖励结果驱动，刷新状态不重播或再领取。
4. 长文案替换内部术语，但保持纠错不覆盖首次独立作答事实、补练不冒充跨日通过。

**Validation:** V1 的 UI/integration/transport 测试及 V2。期待跳过动画与播放完成后的任务、奖励、排期完全一致；共享材料和长期抽检旧边界保持。

### Task 5: 书阁、庭树、藏阁与个人场景

**Files:** 修改 `minigame/scenes/pages.js`、`minigame/runtime/app.js`、`minigame/ui/scroll-sheet.js`、`tests/minigame-ui.test.mjs`、`tests/minigame-integration.test.mjs`；补充实际场景资产并更新 `scripts/minigame.mjs`。

**Behavior:** 场景支持学习定位和永久收藏，状态与服务事实相符。

**Steps:**
1. 先写失败检查：空树有入口；辅助为中性；曾错留痕；长章节列表可定位；已有日签复用；开匣失败不显示新藏品；陈列失败可恢复。
2. 实现庭树摘要与章节/知识点明细；选择薄弱点直接进入合法补学入口，不只提示用户回首页再找。
3. 完成藏品规则、心愿、结果/重复返还、陈列，铜钱与生成积分独立展示；我的提供记录、考试日期及动效/声音设置。
4. 接入开卷、长叶、开匣、返还、陈列和每日签动画；无新增结果不重复演出。

**Validation:** V1 UI/integration + V2。检查动画中途退出/重进与服务余额一致；藏品多、章节长及无独立成绩时仍可用。

### Task 6: 私人资料全流程界面与分阶段接线

**Files:** 修改 `minigame/scenes/pages.js`、`minigame/runtime/app.js`、`minigame/runtime/transport.js`、`scripts/minigame-fixture.mjs`；新增 `tests/minigame-private-ui.test.mjs`。

**Behavior:** 用户理解资料范围、预算及可学状态；后端未就绪时只交付标记明确的隔离演示。

**Steps:**
1. 有界检查 `exams/`、`scripts/exams-server.mjs` 和私人资料实施计划中的 M1—M3，列出已实现的目录、范围、报价、任务及交付字段与端点；不猜测接口。缺失契约标为后端依赖，UI 本地状态验证继续。
2. 先用 synthetic 夹具建立失败检查：候选考试需确认；不支持文件不能提交；报价过期重新确认；最高积分不隐式提高；任务部分完成可学；失败不丢已交付单元。
3. 完成六步界面，导入形式只开放已有平台和后端共同支持的形式；PDF/OCR 未实现时不承诺可用。
4. 数据接口就绪后接入真实任务状态；恢复按服务游标/状态刷新，不以重启页面新建任务；任何新增消费重做都重新确认。
5. 接入制作等待和单元入册动效；步骤错误分别说明影响范围、已交付结果、积分状态及恢复操作。真实收费继续关闭。

**Validation:** V3；后端就绪后连同私人资料计划 M3 的真实流程验证，未就绪则记录为 synthetic 已验收/真实联调未完成。期待无隐式扣分、无伪造进度、无跨账号/书册内容混入。

### Task 7: 构建、微信交互与真机验收

**Files:** 修改 `tests/wechat-minigame-flow.mjs`；新增 `docs/testing/ui-paper-theater-delivery.md`；按发现问题修复责任文件。

**Behavior:** 设计在真实小游戏运行时可操作，并有可重现的证据。

**Steps:**
1. 更新既有真实控件路径以适应四导航，保留服务 revision、奖励、复习与持久账本断言；用隔离夹具，不改真实用户进度或系统日期。
2. 执行 V4；构建/环境不满足时精确记录缺口。模拟器截图验证布局，录像验证动态；不能只用内部状态快照证明实际画面可用。
3. 在可用的 iOS/Android 微信真机上记录型号、系统、微信版本、屏幕与安全区；检查长题、输入键盘、后台恢复、快速连点、低动效及弱网。无法获得某类设备则保留该项未验收。
4. 目标设备上主要过渡以 60fps 为目标；若帧时间持续超过约 16.7ms，先降低装饰复杂度/更新频率，再复测。记录实测而非宣称所有设备满帧。
5. 汇总按阶段通过与阻塞项；只在对应能力真实通过时标完成。

**Validation:** V1—V4 按关联变化执行一次最终回归；实际真机截图、录像、交互路径、服务结果可互相核对。任何动画卡住均不应卡住已确认结果和下一步操作。

## 6. 阶段检查点、风险与回退

- P1：Task 1—4，今日修习到题组结算可用，组件与动画基础稳定。
- P2：Task 5，书册、成长、收藏与个人场景完整。
- P3：Task 6，私人资料设计和本机状态完成；真实接线是否完成单独报告。
- P4：Task 7，各层验收有证据；不把 P3 后端阻塞藏在“UI 完成”中。

主要风险：Canvas 长文/键盘/命中区、资产体积、重播与后台计时、服务契约尚缺、多书册草稿兼容。用真实字体度量、显式打包、注入时钟和同请求键恢复分别控制。

回退：优先关闭新增装饰动效、恢复静态呈现；保留学习服务、outbox 与草稿格式。需要回退布局时只回退本轮 UI/构建改动，不清除账户数据、不重置他人修改、不重置奖励。计划本身不授权执行破坏性 Git 操作。

## 7. 可执行验证命令

所有命令从目标仓库运行，Node 统一经现有包装器。新增测试在对应任务创建后才运行。

```sh
cd /Users/guandata/Documents/work_space/zhongkui-kaogong
```

V1：按当前任务选择相关文件；最终核心 UI 回归：

```sh
bash /Users/guandata/Documents/work_space/codex-agent-helper/scripts/with-node.sh node --test tests/minigame-ui.test.mjs tests/minigame-motion.test.mjs tests/minigame-build.test.mjs tests/minigame-integration.test.mjs tests/minigame-transport.test.mjs
```

V2：涉及学习/奖励边界时运行现有领域回归：

```sh
bash /Users/guandata/Documents/work_space/codex-agent-helper/scripts/with-node.sh npm run test:exams
```

V3：私人 UI 状态契约：

```sh
bash /Users/guandata/Documents/work_space/codex-agent-helper/scripts/with-node.sh node --test tests/minigame-private-ui.test.mjs tests/minigame-transport.test.mjs
```

V4：环境就绪后构建与真实微信流程：

```sh
bash /Users/guandata/Documents/work_space/codex-agent-helper/scripts/with-node.sh npm run test:minigame
bash /Users/guandata/Documents/work_space/codex-agent-helper/scripts/with-node.sh npm run minigame:build:local
bash /Users/guandata/Documents/work_space/codex-agent-helper/scripts/with-node.sh npm run minigame:check
```

真实流程脚本要求绝对路径 `--project`、`--evidence`、`--fixture`。实施时检查 `scripts/minigame-fixture.mjs` 的当前启动参数，启动全新隔离实例，把真实返回目录记入 `UI_FIXTURE_DIR`；将本轮 session 中新建的证据目录赋给 `UI_EVIDENCE_DIR`。确认构建 `BUILD.json` 为 LOCAL_FIXTURE 后执行：

```sh
bash /Users/guandata/Documents/work_space/codex-agent-helper/scripts/with-node.sh node tests/wechat-minigame-flow.mjs --project /Users/guandata/Documents/work_space/zhongkui-kaogong/dist/minigame --evidence "$UI_EVIDENCE_DIR" --fixture "$UI_FIXTURE_DIR"
```

不复用已有含进度夹具。CLI、AppID 或真机缺失不以替身测试代替；本轮没有运行以上命令。

## 8. 需求覆盖与交付自检

| 已确认需求 | 任务 | 验收证据 |
|---|---|---|
| 国风场景与学习平衡、优秀参考 | 1、2 | 高保真稿、组件、引用、对比度 |
| 首次选册、默认修习、复习优先、自主选择 | 3 | 状态矩阵、UI/integration、真实路径 |
| 庭树＋章节明细、证据准确 | 5 | 空态/辅助/曾错/薄弱项检查 |
| 专注答题、共享材料、纠错 | 4 | 草稿恢复、整组不泄题、旧规则回归 |
| 每题轻反馈、组结算、逐场景动效 | 1、2、4、5、6 | 动效登记表、假时钟测试、实际录像 |
| 温润纸偶、可跳过、声音/低动效 | 2、7 | 偏好持久化、跳过同结果、后台停止 |
| 私人资料完整覆盖分期实施 | 6 | 预算/异常/部分可学状态；真实依赖单列 |
| 微信小游戏可交付 | 7 | 构建、模拟器、真机分别记录 |

计划交付时已核对现有运行时、构建白名单、测试文件、package 脚本、私人资料依赖；新增文件均明确标记。未绘制高保真稿、未运行代码测试、未接入服务或修改产品代码。
