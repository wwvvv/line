# line

Storyline 公开界面的独立本地重建项目。参考站点：`https://line.cece.com/`。

**当前版本：0.2.1，公开门户、样例播放器与登录后创建弹窗观察阶段。不是原站源码，不是完整业务系统，也尚未通过整站像素级验收。** 本地版本不会发送短信、调用原站生成接口或创建真实账号。页面标题已标记为本地预览。

## 本地环境

Windows + Docker Desktop（Linux containers），工作目录 `D:\work\line`。项目使用独立的 `line` Compose 项目、网络和依赖卷，不与现有业务容器共用数据库、端口或 `node_modules`。

```powershell
cd D:\work\line
docker compose up -d --wait web
```

开发预览：`http://127.0.0.1:5173/`。源码绑定挂载，修改后热更新；依赖安装在 Docker 命名卷中，不在 Windows 主机安装前端依赖。

```powershell
# 查看状态 / 日志
docker compose ps
docker compose logs --tail=100 web

# 构建、类型检查、单元测试、桌面与手机浏览器测试
docker compose --profile test run --rm verify

# 重新采集公开首页并做截图、尺寸、像素差异对比（需要联网访问参考站）
docker compose --profile test run --rm verify sh -lc "npm ci --no-audit --no-fund && npm run test:visual"

# 验证 Dockerfile 构建出的版本，预览端口为 4173
docker compose --profile preview up -d --build --wait preview

# 停止本项目，保留依赖卷
docker compose down
```

端口仅绑定 `127.0.0.1`。`4173` 是本地构建产物预览，不是公网生产部署。不要在已有业务环境执行全局 Docker 清理命令。

## 已实现的范围

| 页面/模块 | 当前行为 |
| --- | --- |
| 首页 | 3D 轮播、视频封面、提示词输入、模式菜单、全屏编辑、灵感标签、公开作品卡片与搜索 |
| 顶部导航 | 首页 / 项目 / 素材库，深浅主题，语言菜单，联系我们，登录弹窗 |
| 手机端 | 390 × 844 基准，侧边导航及原站公开布局；包括原站本身较紧凑的卡片排版 |
| 项目页 | 游客空状态、名称输入、四个已观察排序选项、新建项目登录门槛 |
| 登录后创建表单（演示） | 根据用户已登录 Chrome 的真实截图还原「个人空间新建项目」弹窗：项目名、两种玩法、横竖画幅、取消/创建状态；不联网或创建真实项目 |
| 素材库 | 素材类型、搜索、根目录、空状态和写操作登录门槛 |
| 登录与附件 | 本地表单校验；不发短信、不存手机号；附件仅在当前页面内存，不上传、不执行 HTML 或脚本 |
| 样例播放器 | 机械姬开始页、动态背景、读档页、32 个空槽位与 8 页分页、本地 HLS 开场片段、更多菜单与放大预览；其他两部作品仅保留封面和明确的待实现提示 |

功能测试通过只表示上述本地行为可运行，**不等于原站全部交互语义和服务端能力已还原**。灵感换批遵循观察到的两批标签，提示词正文为独立编写的本地示例而非原站模板全文；语言选项尚未做完整翻译，素材与项目没有接入持久化服务。

## 尚未实现

登录后的创作画布、节点属性与连线、章节/角色编辑、真实素材上传、AI 生成、任务状态、账号与额度、完整剧情分支/存档写入/其他作品播放器、发布流程和服务端数据模型。已登录原站的用户界面观察到新建项目配置，但尚未进入并采集真实画布；不根据页面名称猜造编辑器。

样例入口：`http://127.0.0.1:5173/?work=prd_01M1WTBSGYKTTYXS1JB9WAJBMV`，也支持 `/work/prd_01M1WTBSGYKTTYXS1JB9WAJBMV`。播放器由自己编写的状态组件与 `hls.js` 组成，只读取本地清单和分片，不热链原站、不加载原站播放器代码。未采集的后续剧情会明确提示边界，不伪造游戏进度或存档。

**登录后 UI 的独立预览入口**：`http://127.0.0.1:5173/projects?demo=auth`。这是明示的本地视觉夹具，不使用原站 Cookie/令牌，不提供真实登录，也不发送创建请求。默认 `/projects` 的游客登录门槛保持不变。详细观察范围见 `docs/AUTHENTICATED_UI.md`。

```powershell
# 桌面、手机播放器的静态开始/读档页对比
# 原站动态视频被隐藏，比较原站静态海报，不比较不同视频帧。
docker compose --profile test run --rm verify node tools/compare-player.mjs
# 验证真实构建容器的路由、分页和 HLS 播放，随后对齐原站开场帧
# 需要先启动上面的 preview 服务。
docker compose --profile test run --rm verify node tools/verify-built-preview.mjs
```

## 结构与证据

```text
src/                     React + TypeScript 实现
src/components/          导航、首页、项目/素材页、弹窗
src/validation.mjs       本地输入与附件校验
public/reference/        本地参考图片、视频、图标、固定字标及来源清单
tools/                   来源采集、素材整理和可重复截图对比
tests/                   单元测试与 Playwright 浏览器测试
docs/                    重建范围、技术边界和实施路径
evidence/                本地采集证据、原站/本地/差异截图（不提交 Git）
design-qa.md             当前验收结论与未解决项
```

`?still=1` 用于稳定轮播和播放器开始页截图，关闭自动切换与装饰性视频层，不阻止点击后播放开场；普通访问仍保留轮播动画。截图对比统一浏览器、视口、主题、轮播项，并暂时隐藏原站视频，避免把不同播放帧误算成布局差异。差异率只描述对应截图，不代表项目完成度。

固定 Logo 和标语采用从公开页面渲染得到的透明参考图片，保留可访问名称；**没有分发原站字体文件**。其余文本仍为可编辑 HTML，使用声明的字体回退栈。素材和品牌权利不随本仓库自动授予，发布前必须替换或获得相应授权，详见 `THIRD_PARTY_NOTICES.md`。

## 后续验收

先补齐登录后证据，再实现创作编辑器和数据层。每个新模块需要有实际来源截图/布局证据、本地渲染、交互回归和差异记录；不能用构建成功替代像素验收。完整项目的交付状态以 `design-qa.md` 为准。
