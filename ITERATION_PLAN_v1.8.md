# Obsidian Web Clipper v1.8 迭代规划

基线：仓库 `obsidian-clipper`，当前版本 1.7.0（`package.json` 与 Chrome/Firefox/Safari 三个 manifest 一致）。
本轮只做需求规划，不修改代码。以下范围需确认后再分派开发。

## 一、结论

建议 v1.8.0 先做 **2 个 P0 + 1 个 P1**，控制改动面：

1. **P0：标注高亮（Annotate highlights）端到端补齐**——数据层已具备，缺创建/编辑入口与剪藏输出。
2. **P0：文档与实现对齐**——docs 是需求规格来源，当前已出现多处漏写/过期。
3. **P1：自定义模块收口（Cloud / Chat）**——已有实现但存在统计错误、重复入口、i18n 与文档缺口；是否纳入本轮需确认。

**模板目录**与**跨浏览器同步**属于 Roadmap 未完成项，但范围/安全模型未定，建议确认后再排期，不直接塞进 v1.8.0。

## 二、现状核对（范围依据）

| 主题 | 当前实现状态 | 依据 |
|---|---|---|
| 标注高亮 | 半成品：`HighlightData.notes?: string[]` 已存在；导出、搜索、分组合并已支持 notes；但所有创建入口都未传 notes，高亮管理页只能展示不能编辑，`{{content}}` 三种高亮模式均未输出 notes | `src/utils/highlighter.ts` L201-209、L546-572；`src/core/highlights.ts` L1226-1232；`src/utils/content-extractor.ts` L204-248 |
| 模板目录 | 未实现：只有模板 JSON 导入/导出与 `clipper-templates` 仓库链接，无浏览/搜索/安装入口 | `docs/Templates.md` L5、L15-23；`src/managers/template-manager.ts` |
| 跨浏览器同步设置 | 部分：settings/templates 走 `storage.sync`，但只覆盖同一浏览器账号；highlights、history 存 `storage.local`；没有 Chrome ↔ Firefox ↔ Safari 的跨厂商同步 | `src/utils/storage-utils.ts` L115-275；`src/utils/highlighter.ts` L1015-1040 |
| 文档覆盖 | 9 篇用户文档 + 1 篇内部云存储规格；缺 Settings、Reader；Filters 缺 4 个已实现过滤器；Variables 缺 3 个变量；Templates 缺 Overwrite 行为 | `docs/`、`src/utils/filters.ts` L133-186、`src/utils/shared.ts` L45-66 |
| 自定义模块 | Cloud/Chat 已通过 `plugin-system` 接入；Cloud 保存会把不存在的 `stats.cloud` 自增成 `NaN`；`saveToCloud` 作主行为时 More 菜单还会再注入一个云保存次级项；Cloud/Chat 仅有 en/zh_CN 文案；无单测 | `src/ext/cloud/register-popup.ts` L118；`src/types/types.ts` L91-96、L113；`src/ext/cloud/cloud-i18n.ts` L1-10 |
| 测试基线 | 56 个 `*.test.ts`；`src/ext/cloud`、`src/ext/chat` 无测试文件 | 仓库文件统计 |

## 三、候选需求与优先级

| ID | 优先级 | 需求 | 影响模块 | 多浏览器 | 文档 | 验收标准（摘要） | 分派 |
|---|---|---|---|---|---|---|---|
| R1 | P0 | 标注高亮端到端：高亮时添加/编辑备注，管理页可改，剪藏可输出 | `highlighter.ts`、`highlighter-overlays.ts`、`core/highlights.ts`、`content-extractor.ts`、styles、locales | 是 | 是 | 创建/编辑/删除备注可持久化；刷新、跨 tab、分组合并不丢；三种 `highlightBehavior` 行为明确；JSON 导出含 notes；`{{highlights}}` 可用 `map` 取 notes；单测覆盖 | 剪藏引擎主责，扩展平台协作管理页/i18n |
| R2 | P0 | 文档与实现对齐：补齐 Settings/Reader 文档，修正 Filters/Variables/Templates 与 Roadmap | `docs/*.md`、`README.md` | 否 | 是 | 每个已实现用户能力有文档；每个文档能力有代码/测试对应；无死链；Roadmap 状态与实现一致 | 产品需求经理主笔，两工程师审校 |
| R3 | P1 | 自定义 Cloud/Chat 收口：修统计、去重入口、补 i18n/文档/单测 | `storage-utils.ts`、`types.ts`、history/charts、`ext/cloud/*`、`ext/chat/*`、locales、docs | 是 | 是 | 云保存后 stats/history 正确且无 `NaN`；主按钮与 More 菜单不重复；无裸 i18n key；三浏览器手测通过 | 扩展平台主责，剪藏引擎修统计类型 |
| R4 | P1 | 模板目录：浏览/搜索/预览/一键安装官方模板 | `template-manager.ts`、`template-ui.ts`、`settings.html`、`background.ts`、`manifest.*.json`、i18n | 是 | 是 | 安装后出现在模板列表且可剪藏；重名自动去重；源不可达有错误态；不覆盖已有模板；三浏览器可打开 | 扩展平台主责，剪藏引擎审模板 schema/trigger |
| R5 | P2 | 跨浏览器同步设置：明确“跨浏览器”定义后，做加密导入/导出或复用云存储 | `storage-utils.ts`、`import-export.ts`、`ext/cloud`、settings UI | 是 | 是 | Chrome 导出后可在 Firefox/Safari 恢复 settings/templates；冲突策略明确；secret 不同步；配额失败有提示 | 扩展平台主责，剪藏引擎审序列化 |
| R6 | P2 | 质量门禁：新功能 i18n 补齐、三浏览器回归矩阵 | `_locales/*`、各 UI、测试 | 是 | 是 | en/zh_CN 无缺失；其他 locale 走 fallback 不显示 key；Chrome/Firefox/Safari smoke 通过 | 测试工程师主责，扩展平台修复 |

## 四、P0 / P1 细化

### R1 标注高亮（P0）

范围：
- 高亮创建后可在悬浮菜单或高亮管理页添加/编辑一条备注。
- notes 继续复用现有 `notes?: string[]`，不新建存储结构。
- 明确三种 `highlightBehavior` 下的输出：
  - `highlight-inline`：备注以固定格式跟随高亮文本输出；
  - `replace-content`：备注不能丢；
  - `no-highlights`：不输出。
- `{{highlights}}` 已包含 notes，保留并补文档示例；是否新增 `{{annotations}}` 变量由产品确认。

验收标准：
1. 创建、编辑、删除备注后刷新页面仍存在；同一高亮跨 tab 同步。
2. 多块选区合并（groupId）后备注不丢失、不重复。
3. 三种高亮行为分别有快照/单测，输出格式固定。
4. JSON 导出、设置页高亮管理页、复制高亮均带备注。
5. Chrome/Firefox/Safari 手测通过；Safari 无 side panel 时仍可用。

待确认：备注入口位置（悬浮菜单 vs 管理页 vs 两者）；输出格式（引用块 / callout / footnote）；是否区分文本高亮与元素高亮。

### R2 文档与实现对齐（P0）

已发现的明确缺口：
- `docs/Variables.md` 缺 `{{language}}`、`{{transcript}}`、`{{noteName}}`；`{{date}}` 与 `{{time}}` 的实际值需核对说明。
- `docs/Filters.md` 缺已实现的 `html_to_json`、`number_format`、`reverse`、`unescape`，以及 `stripmd` 别名。
- `docs/Templates.md` 缺 **Overwrite note** 行为；模板校验 UI 已实现但文档未说明。
- `[[Settings]]` 是死链，缺 `docs/Settings.md`；Reader 已有设置页、阅读视图和快捷键，但没有任何文档。
- `docs/cloud-storage-requirements.md` 写 4 种后端，代码已支持 5 种（含 SiYuan）。
- README Roadmap 中 “Sync settings across browsers” 与现有 `storage.sync` 的关系需要说明，避免误判为已完成。

验收标准：
1. 对照 `filters.ts`、`shared.ts`、`parser.ts` 建立“实现 ↔ 文档”核对表，逐项关闭。
2. 新增 Settings、Reader 文档；修正 Templates/Variables/Filters 的缺失项。
3. 文档中的示例至少抽 5 条在模板校验/单测中可复现。
4. README Roadmap 勾选状态与实现一致。

待确认：本仓库 `docs/` 与 help.obsidian.md 谁为准；若上游会覆盖，需要确定同步方式后再改。

### R3 自定义 Cloud/Chat 收口（P1，需确认是否纳入）

范围：
- 修 `incrementStat('cloud')`：`Settings.stats` 增加 `cloud` 默认值，`HistoryEntry.action` 增加云保存，避免 `undefined++` 产生 `NaN`。
- `saveBehavior = saveToCloud` 时，避免主按钮与 More 菜单重复出现云保存。
- Cloud/Chat 文案 en/zh_CN 完整，其他 locale 明确 fallback；补关键单测。
- 补 Cloud/Chat 用户文档（当前只有内部规格，且规格已落后于实现）。
- 决定 SiYuan 是否正式对外；若是，补 `index.ts` 导出与规格。

验收标准：
1. 云保存后 settings 中 stats 为数字，history 有记录；旧数据中的 `NaN` 有迁移/兜底。
2. 主行为为云保存时，界面只有一个云保存入口。
3. 无裸 i18n key；三浏览器手测 cloud 上传与 chat 基本问答。
4. `npm test` 通过，新增 cloud stats / 菜单去重测试。

待确认：Cloud/Chat 是本团队产品范围，还是仅作为 fork 自定义能力维护；若不在范围，R3 降为维护项，不占 v1.8 主范围。

### R4 模板目录（P1，需确认后纳入）

范围：
- 在设置页模板区增加“模板目录”入口，支持浏览、搜索、预览、安装。
- 安装走现有模板导入管线，生成新 id、重名去重，不覆盖用户模板。
- 明确模板源：远端 `clipper-templates` 仓库 vs 随包内置索引。
- 处理网络失败、空结果、离线、权限拒绝。

验收标准：
1. 目录可打开，列表可搜索，预览显示模板名称/来源/触发条件。
2. 安装后模板出现在列表并可正常剪藏；重复安装不产生同名模板。
3. 源不可达时显示可理解错误，不阻塞设置页其他功能。
4. Chrome/Firefox/Safari 均可用；新增 host permission 需在三个 manifest 同步并说明用途。
5. 不自动更新/覆盖用户已安装模板。

待确认：模板源与更新策略；是否接受新增网络权限；模板审核与内容安全责任方。

## 五、需要用户确认

1. **v1.8 是否包含 fork 自定义 Cloud/Chat**（决定 R3 是否必做）。
2. **标注高亮的交互与输出格式**：入口、引用/callout/footnote、是否新增独立变量。
3. **模板目录的来源与权限**：远端仓库还是内置；是否接受新增 host permission；更新与审核策略。
4. **跨浏览器同步的定义**：是同一浏览器多设备，还是 Chrome/Firefox/Safari 之间；本轮是否只做导出/导入。
5. **docs 归属**：本仓库 docs 与 help.obsidian.md 谁为准；本轮是否直接修改 docs。
6. **发布门槛**：Safari/Firefox 是否必须与 Chrome 同版本发布；非 en/zh_CN 的 fallback 是否可接受。
7. **版本范围**：v1.8.0 是否按“R1 + R2（+ 条件 R3）”执行，R4/R5 延后。

## 六、建议执行顺序

1. 确认上述 1-7 项，锁定 v1.8.0 范围。
2. R2 文档对齐先行（无代码风险，可并行）。
3. R1 标注高亮：先定输出格式，再改引擎与管理页，最后补测试与文档。
4. R3（如纳入）：先修统计/重复入口，再补 i18n/文档。
5. R4（如确认）：先定模板源与权限，再做 UI 与安装管线。
6. 测试工程师执行 Chrome/Firefox/Safari 回归；R5/R6 作为后续迭代或持续项。

## 七、本轮不建议纳入

- 跨浏览器同步的完整云服务实现（范围大、安全模型未定）。
- 新增 AI Provider、Reader 大改版、模板市场后端。
- 与 Roadmap 无关的重构；保持最小改动，避免破坏原生行为。
