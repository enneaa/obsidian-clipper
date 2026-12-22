[English](README.md) | **简体中文**

Obsidian Web Clipper 帮助你在常用的浏览器中标注并收集网页内容。你保存的所有内容都会以可长期保存的 Markdown 文件形式存储，可以离线阅读并长期留存。

- **[下载 Web Clipper](https://obsidian.md/clipper)**
- **[文档](https://help.obsidian.md/web-clipper)**
- **[故障排查](https://help.obsidian.md/web-clipper/troubleshoot)**

## 开始使用

从你的浏览器对应的官方商店下载并安装扩展：

- **[Chrome Web Store](https://chromewebstore.google.com/detail/obsidian-web-clipper/cnjifjpddelmedmihgijeibhnjfabmlf)** 适用于 Chrome、Brave、Arc、Orion 以及其他基于 Chromium 的浏览器。
- **[Firefox Add-Ons](https://addons.mozilla.org/en-US/firefox/addon/web-clipper-obsidian/)** 适用于 Firefox 和 Firefox 移动版。
- **[Safari Extensions](https://apps.apple.com/us/app/obsidian-web-clipper/id6720708363)** 适用于 macOS、iOS 和 iPadOS。
- **[Edge Add-Ons](https://microsoftedge.microsoft.com/addons/detail/obsidian-web-clipper/eigdjhmgnaaeaonimdklocfekkaanfme)** 适用于 Microsoft Edge。

## 使用扩展

文档位于 [Obsidian 帮助站点](https://help.obsidian.md/web-clipper)，其中介绍了如何使用[高亮](https://help.obsidian.md/web-clipper/highlight)、[模板](https://help.obsidian.md/web-clipper/templates)、[变量](https://help.obsidian.md/web-clipper/variables)、[过滤器](https://help.obsidian.md/web-clipper/filters)等功能。

## 本 fork 的改动

本 fork 跟随上游 [Obsidian Web Clipper](https://github.com/obsidianmd/obsidian-clipper)，并沿用上游的版本号（当前为 `1.8.6`，同步自提交 `048e5ba`）。本项目**不隶属于 Obsidian，也未获得其认可**；所有商标、图标与宣传素材仍归 Obsidian 所有。本 fork 中唯一的功能模块是 Cloud —— 不包含 Chat 扩展。

### Cloud 保存目标

设置 → **Cloud** 可以保存任意数量的目标：

- **WebDAV** —— URL、用户名、密码、可选的默认路径
- **S3 兼容存储** —— Endpoint、Bucket、区域、path-style 选项、Access Key / Secret Key
- **Git 仓库** —— 通过 GitHub 或 Gitee 的 API（`owner`/`repo`/`branch`、Token）
- **SiYuan** —— Endpoint、Token、笔记本、可选的默认路径
- **Fast Note** —— Endpoint、用户名、密码、可选的笔记 ID
- **TickTick / Dida365** —— API Token、区域（全球或中国）、清单、标签、优先级

Git、WebDAV、S3、Fast Note 与 SiYuan 会上传 Markdown 文件；TickTick 则每次剪藏创建一条任务。每个目标在其编辑器中都有「测试连接」操作。目标配置随浏览器配置文件同步，而 Token、密码与密钥只保存在扩展的本地存储中。

### 保存交互

- 弹窗的保存菜单会为每个已配置的目标列出一条菜单项，顺序与设置中的列表一致，并在每次打开菜单时重新构建。未配置任何目标时菜单为空。
- 通用设置中的 **Save behavior** 会把每个目标作为独立选项（`cloud:<targetId>`），主剪藏按钮因此可以直接保存到该目标，并显示为 `Save to <name>`。
- 旧的统一「Save to cloud」入口与按类型选择「active target」的概念已被移除：每次保存都会明确指定目标。已存储的 `saveToCloud` 值会在加载设置时迁移为「Add to Obsidian」，若已存储的目标不再存在，同样回退为「Add to Obsidian」。

### 本 fork 的修复

- WebDAV 会自动创建缺失的目录（`MKCOL`）并重试上传，因此首次保存到默认的 `Clippings` 路径时无需手动建目录。
- Cloud 请求使用 `credentials: 'omit'`；401 现在会正常返回并给出错误提示，而不再让弹窗一直卡住。
- S3 请求对规范路径进行百分号编码后再签名，因此标题中含有空格时也能通过 SigV4 签名校验。
- 认证、路径、网络以及 TickTick 的失败会以可读的提示呈现，而不是原始状态文本或 `Failed to fetch`。
- TickTick 的清单选择改为带刷新按钮的下拉框；加载失败或按需时可以手动填写 ID，已保存但不在列表中的清单会被保留并标记。
- 同一目标的上一次保存尚未完成时，重复点击会被忽略，因此双击不会导致笔记重复上传。
- Token 或密码输入框留空时会保留已存储的密钥，而不是将其清空。

### 安装本 fork

以下均为未签名的开发构建。

**Chromium 内核浏览器**（Chrome、Brave、Edge、Arc）

1. 运行 `npm run build`。
2. 打开 `chrome://extensions` 并启用 **开发者模式**。
3. 点击 **加载已解压的扩展程序**，选择 `dist` 目录。

**Firefox**

1. 运行 `npm run build`。
2. 打开 `about:debugging#/runtime/this-firefox`。
3. 点击 **临时载入附加组件**，选择 `dist_firefox/manifest.json`。临时附加组件在 Firefox 重启后会消失；如需长期安装，需要使用 Nightly 或 Developer Edition 并把 `xpinstall.signatures.required` 设为 `false`。

**Safari**（需要 Xcode）

1. 运行 `npm run build:safari`。
2. 打开 `xcode/Obsidian Web Clipper/Obsidian Web Clipper.xcodeproj`。
3. 运行 macOS 或 iOS 的 app target —— 由 Xcode 完成扩展的包装与签名。单独的 `dist_safari` 产物无法直接作为 Safari 扩展加载。

`npm run build` 还会为三个平台生成 `builds/obsidian-web-clipper-<version>-<browser>.zip`。

### 跟进上游

```sh
git remote add upstream https://github.com/obsidianmd/obsidian-clipper.git
git fetch upstream
git merge upstream/main
```

## 参与贡献

### 文档

用户文档维护在 obsidian-help 仓库的 [`en/Obsidian Web Clipper` 目录](https://github.com/obsidianmd/obsidian-help/tree/master/en/Obsidian%20Web%20Clipper)中。

### 翻译

你可以帮助把 Web Clipper 翻译成你的语言。请按照 [/_locales](/src/_locales) 目录中的格式通过 pull request 提交翻译。

### 功能与缺陷修复

欢迎在 [help wanted](https://github.com/obsidianmd/obsidian-clipper/issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22) 标签下查找可以参与的 issue。

## 路线图

排名不分先后：

- [ ] 为高亮添加注释
- [ ] 模板目录
- [ ] 跨浏览器同步设置
- [x] Web Clipper 的独立图标（1.6.3）
- [x] 模板校验（1.1.0）
- [x] 模板逻辑（if/for）（1.1.0）
- [x] 将图片保存到本地（[Obsidian 1.8.0](https://obsidian.md/changelog/2024-12-18-desktop-v1.8.0/)）
- [x] 将 UI 翻译为更多语言 —— 欢迎参与

## 开发者

构建扩展：

```
npm run build
```

这会生成三个目录：
- `dist/` 为 Chromium 版本
- `dist_firefox/` 为 Firefox 版本
- `dist_safari/` 为 Safari 版本

### 在本地安装扩展

对于 Chromium 内核浏览器，例如 Chrome、Brave、Edge 和 Arc：

1. 打开浏览器并访问 `chrome://extensions`
2. 启用 **开发者模式**
3. 点击 **加载已解压的扩展程序**，选择 `dist` 目录

对于 Firefox：

1. 打开 Firefox 并访问 `about:debugging#/runtime/this-firefox`
2. 点击 **临时载入附加组件**
3. 进入 `dist_firefox` 目录并选择 `manifest.json` 文件

如果你希望长期使用该扩展，可以使用 Firefox 的 Nightly 或 Developer 版本。

1. 在地址栏输入 `about:config`
2. 在搜索框中输入 `xpinstall.signatures.required`
3. 双击该首选项，或右键选择「切换」，将其设为 `false`。
4. 打开 `about:addons` > 齿轮图标 > **从文件安装附加组件…**

在 macOS 上使用 iOS 模拟器测试：

1. 运行 `npm run build` 构建扩展
2. 用 Xcode 打开 `xcode/Obsidian Web Clipper/Obsidian Web Clipper.xcodeproj`
3. 在 scheme 选择器中选择 **Obsidian Web Clipper (iOS)** scheme
4. 选择一个 iOS 模拟器设备并点击 **Run** 以构建并启动 app
5. app 在模拟器中运行后，打开 **Safari**
6. 访问一个网页，点击 Safari 中的 **扩展** 按钮即可使用 Web Clipper 扩展

### 运行测试

```
npm test
```

或在开发时以监听模式运行：

```
npm run test:watch
```

## 第三方库

- [webextension-polyfill](https://github.com/mozilla/webextension-polyfill) 用于浏览器兼容
- [defuddle](https://github.com/kepano/defuddle) 用于正文提取与 Markdown 转换
- [dayjs](https://github.com/iamkun/dayjs) 用于日期解析与格式化
- [lz-string](https://github.com/pieroxy/lz-string) 用于压缩模板以减少存储占用
- [lucide](https://github.com/lucide-icons/lucide) 用于图标
- [dompurify](https://github.com/cure53/DOMPurify) 用于清理 HTML

## 许可证

Obsidian Web Clipper 的源代码以 MIT 许可证开源。所有商标、图标、宣传文案及其他宣传素材不在该许可证范围内。
