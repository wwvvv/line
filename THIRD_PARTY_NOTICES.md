# 第三方代码与参考资源

本仓库是私有、本地重建工程，不代表 Storyline 官方项目。独立编写的界面实现、外部依赖和原站参考资源具有不同的权利来源，不能将整个仓库统称为自由商用源码。

## 依赖

React、React DOM、Radix Dialog、Vite、TypeScript、Playwright、pixelmatch 和 pngjs 通过 npm 安装。版本固定在 package.json / package-lock.json。各包保留自身许可证及著作权声明，详见相应包的 LICENSE / package.json。应用没有复制第三方仓库的大段实现代码。

`hls.js@1.7.3` 来自 `video-dev/hls.js`，使用 Apache License 2.0。上游声明包含 Dailymotion 2017 和部分 Brightcove 2013–2015 代码归属。通过 npm 保留上游许可证；仅调用公开 API，播放器状态机、界面布局与交互由本项目独立实现。官方参考：`https://github.com/video-dev/hls.js`。

`@xyflow/react@12.11.3`（React Flow，`xyflow/xyflow`）为 MIT 许可证。本地剧情树与视觉画布通过该库的公开节点/边/Handle/Background API 完成拖拽和连线；自定义节点与属性编辑由本项目独立实现。许可证及相关著作权声明应在依赖分发中保留；未复制原站前端 Bundle。参考：`https://github.com/xyflow/xyflow`。

## 参考站点资源

`public/reference/` 中的封面、视频、联系二维码、SVG 图标以及固定 Logo / 标语图片来自用户指定参考站点的公开可见界面。记录来源、哈希和用途不等于获得重新发布、商业使用或转授权许可。

这些资源只用于当前私有、本地复刻和视觉验收。 玩家开始页与开场样例的 HLS 分片同样属于参考资源，不因重封装或本地化而取得作品发行权。公开部署前，应使用自有资源替换或向相应权利人获得许可。原站品牌、角色、作品图片、视频和联系信息不属于本项目自主创作内容。固定字标图片保留原站视觉供对比使用，没有复制或分发原站字体文件。

## 候选代码参考

- xyflow/xyflow：已集成 `@xyflow/react@12.11.3`，MIT 许可证，作为独立编辑器画布底座。
- nolimits4web/swiper：已查阅 MIT 许可信息，作为轮播候选，尚未集成。
- mapbox/pixelmatch：以 npm 开发依赖使用其公开像素比较 API。差异率是测试指标，不构成版权授权或完整产品验收。
- video-dev/hls.js：已集成，用于本地 HLS 样例播放；README 与 LICENSE 均已核对。

灵感标签文案对应已观察界面，点击后填写的提示词正文为本地独立示例，没有复制原站完整模板库。
