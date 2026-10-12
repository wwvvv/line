# line

Storyline 公开界面的独立本地重建项目。参考站点：`https://line.cece.com/`。

**当前版本：0.5.0，已加入变量 key 的跨节点引用安全迁移、引用删除保护和纯本地 JSON 草稿导出／导入。不是原站源码，不是完整业务系统，也尚未通过整站像素级验收。** 本地版本不会发送短信、调用原站生成接口或创建真实账号。页面标题已标记为本地预览。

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

# 验证 Dockerfile 构建出的版本，宿主机默认预览端口为 5183
docker compose --profile preview up -d --build --wait preview

# 在真实构建预览中回归编辑器（容器间使用内部端口 4173）
docker compose --profile test run --rm -e BASE_URL=http://preview:4173 verify sh -lc "npm ci --no-audit --no-fund && npx playwright test tests/e2e/editor.spec.ts tests/e2e/v040.spec.ts tests/e2e/v050.spec.ts tests/e2e/create-project.spec.ts"

# 停止本项目，保留依赖卷
docker compose down
```

端口仅绑定 `127.0.0.1`。构建预览默认打开 `http://127.0.0.1:5183/`（容器内仍为 4173，可通过 `LINE_PREVIEW_HOST_PORT` 环境变量覆盖宿主端口）；Windows 当前保留端口范围包含 4173，故采用 5183 避免冲突。不是公网生产部署，不要清理已有业务 Docker 环境。

## 已实现的范围

| 页面/模块 | 当前行为 |
| --- | --- |
| 首页 | 3D 轮播、视频封面、提示词输入、模式菜单、全屏编辑、灵感标签、公开作品卡片与搜索 |
| 顶部导航 | 首页 / 项目 / 素材库，深浅主题，语言菜单，联系我们，登录弹窗 |
| 手机端 | 390 × 844 基准，侧边导航及原站公开布局；包括原站本身较紧凑的卡片排版 |
| 项目页 | 游客空状态、名称输入、四个已观察排序选项、新建项目登录门槛 |
| 登录后创建表单（演示） | 根据用户已登录 Chrome 的真实截图还原「个人空间新建项目」弹窗：项目名、两种玩法、横竖画幅、取消/创建状态；不联网或创建真实项目 |
| 创作编辑器（演示） | 剧情树章节与节点、手动连线、变量作用域/类型/初值、边解锁条件/通过时效果、节点动作、本地互动预览、撤销重做、写作/素材画布/界面设置；剧情与变量保存于本浏览器，不云同步 |
| 本地数据安全与备份 | 合法变量 key 重命名时全章节条件/动作引用同步迁移，被引用变量删除前确认，原锁定分支不会意外放行；导出/校验/导入 JSON 草稿并支持撤销 |
| 素材库 | 素材类型、搜索、根目录、空状态和写操作登录门槛 |
| 登录与附件 | 本地表单校验；不发短信、不存手机号；附件仅在当前页面内存，不上传、不执行 HTML 或脚本 |
| 样例播放器 | 机械姬开始页、动态背景、读档页、32 个空槽位与 8 页分页、本地 HLS 开场片段、更多菜单与放大预览；其他两部作品仅保留封面和明确的待实现提示 |

功能测试通过只表示上述本地行为可运行，**不等于原站全部交互语义和服务端能力已还原**。灵感换批遵循观察到的两批标签，提示词正文为独立编写的本地示例而非原站模板全文；语言选项尚未做完整翻译；编辑器已增加独立的浏览器 localStorage 草稿，但没有服务端数据库、账号鉴权或多设备同步。

## 尚未实现

编辑器已按登录后的真实 UI 观察复刻基础节点编辑、变量设置和独立试玩，但**原站完整节点运行语义仍未知**；尚不支持多层复合条件、跨章节完整剧情、多人数据与云端持久化、完整媒体管理、云素材上传、正式登录、AI 生成、真实额度、作品审核/发布及完整在线游戏存档。撤销重做是本地独立实现，不等于原站行为。

样例入口：`http://127.0.0.1:5173/?work=prd_01M1WTBSGYKTTYXS1JB9WAJBMV`，也支持 `/work/prd_01M1WTBSGYKTTYXS1JB9WAJBMV`。播放器由自己编写的状态组件与 `hls.js` 组成，只读取本地清单和分片，不热链原站、不加载原站播放器代码。未采集的后续剧情会明确提示边界，不伪造游戏进度或存档。

**登录后 UI 的独立预览入口**：`http://127.0.0.1:5173/projects?demo=auth`。这是明示的本地视觉夹具，不使用原站 Cookie/令牌，不提供真实登录，也不发送创建请求。默认 `/projects` 的游客登录门槛保持不变。详细观察范围见 `docs/AUTHENTICATED_UI.md`。

**直接体验独立编辑器**：`http://127.0.0.1:5173/?session=local-demo&tab=canvas`。该 URL 中的 `local-demo` 是虚拟标记，不是原站会话。顶部可切换剧情树、写作工作台、无限画布和界面设置；「新章节」→「新建节点」进入可拖动/可连线的本地节点画布。也可在上述登录后 UI 演示中点击「创建」进入。**剧情节点、连线、变量、角色/场景和写作大纲**自动存入当前浏览器的独立 localStorage 草稿，刷新会恢复；暂存的视频文件及部分界面/素材状态不会自动保存，刷新后需要重新选择。可以用顶部「撤销/重做」和「保存本地草稿」，并点击「全局预览」检查独立的剧情模拟器，均不会提交到原站或调用 AI/发布 API。详见 `docs/EDITOR_OBSERVATIONS.md` 与 `docs/V040_OBSERVATIONS.md`。

**编辑提示（v0.5）**：更改合法变量 key 会同时更新本地已有的节点和分支引用；删除被引用变量需要确认。右上角的导出/导入按钮可用于手动备份和恢复草稿，但 JSON 不包含临时视频/图片媒体文件，也不是正式云备份。详细限制见 `docs/V050_DATA_INTEGRITY.md`。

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
src/editor/              独立演示编辑器：剧情树/节点属性、写作、素材画布、界面设置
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

下一步补齐原站功能节点完整表单、多条件分支、跨章节运行与素材持久化的真实证据，在统一 CSS 视口/DPR 后逐状态进行像素与交互验收，再规划独立账号、数据库、对象存储与发布后端。构建或局部 E2E 通过不等于整个产品验收；当前结论以 `design-qa.md` 为准。
