# 小游戏平台前置核验

2026-10-22；目标沿用根目录`.env`，不在文档复制账号标识。当前分支main。

| 项目 | 结果 | 实际证据与限制 |
|---|---|---|
| 开发者工具 | PASS | wechatide 0.3.14门禁成功，versionRelation=equal、Avalon登录未过期、CLI不要求额外令牌。未读取凭据缓存 |
| AppID管理权限与类型 | PASS | `get_user_appids --type minigame`返回“钟馗考试”，与WECHAT_APP_ID一致，isGameType=true。不是普通小程序测试号 |
| 本地工程 | PASS | `compileType=game`、game/game.js与game/game.json，project_import及open_project_window成功；可见窗口显示小游戏模式与书笺界面 |
| 指定环境关联/G2 | BLOCKED | 当前AppID的cloud_env_list返回微信平台ret=1000 system error；不能据此认定环境不存在、需换AppID或需重新实名 |
| 云连接/G3 | BLOCKED | 指定环境cloud_fn_list同样ret=1000；未部署、未写库、未验证真实微信身份往返 |
| 个人广告/支付 | NOT_VERIFIED | 真实广告位、内购资格及发布材料没有新开通证据；没有真实收费入口，不播放真实广告 |
| 私有配置 | PASS | 根.env权限0600且忽略；产物只带小游戏必需的AppID/环境配置，没有上传私钥、云账号ID或AppSecret |

本次云端两种只读查询均失败；结合此前同类错误，不重复请求或盲目开新环境。下一步需要在用户指定环境的官方控制台核对初始化状态、小游戏关联与开发权限，或获取官方支持的错误解释。此前UNAVAILABLE为历史观察，本次没有获取新的环境状态，不把它写为当前结论。遇到登录、扫码、身份资料或费用再由用户操作。

公开发布仍未授权、未执行。公众平台此前的站点安全拦截未绕过。
