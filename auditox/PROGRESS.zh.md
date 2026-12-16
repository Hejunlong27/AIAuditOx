# AIAuditOx HARNESS 开发进度

> 更新时间：**2026-12-14**
> 当前版本：**v0.2.4-alpha.1**
> 进度口径：只把已进入 `main` 或已发布 Release 的能力标记为完成；开发中、设计中和外部依赖事项单独列出。

## 一、当前阶段

AIAuditOx HARNESS 已从“审计技能包 + Runtime 原型”进入“本地 AI 审计工作台”阶段。当前主分支提供可构建的产品界面、本地模型接入、Skill 中心、审计 Runtime Bridge、工作底稿工具、MCP 接口和 append-only Trace Ledger，并已发布 Windows x64 便携版与安装版。

当前仍处于 **alpha** 阶段。产品链路可运行，但通用审计数据仓库、跨平台发布、Windows 代码签名和更广泛的技能覆盖仍在推进。

通用文档底座已开始落地：DSH 原生文档工具已接入银行流水结构化、余额连续性、期初期末勾稽和可追溯人工复核；合同、发票和票据通过统一 `auditox.document.v1` 协议接入。原始提取保持不可变，复核生成 `reviewed.json` 并追加 `revisions.jsonl`。下一步是以银行存款作为首个通用工具到审计 Skill 的闭环验收。

## 二、已完成能力

| 模块 | 状态 | 当前能力 |
| --- | --- | --- |
| 产品界面与品牌 | ✅ | 审小牛工作区、首页审计路径、审计档案、深浅色界面 |
| 引导审计 | ✅ | 项目资料 → 审计计划 → 重要性 → 审计程序 → 控制测试 → 实质性底稿 → 资料缺口 → 复核包 |
| 对话审计 | ✅ | 围绕风险、资料缺口和复核发现连续会话 |
| 技能中心 | ✅ | 本地 SkillHub 镜像、搜索、分类、查看 `SKILL.md`、安装与卸载 |
| 本地模型 | ✅ | 硬件检测、Ollama 管理、模型推荐、OpenAI 兼容地址、模型网关、GGUF 导入 |
| 审计 Runtime Bridge | ✅ | 项目、任务、审批、底稿、证据和修订记录接入 |
| 审计工具 | ✅ | 任务执行、人工审批、底稿生成、产物/证据/Trace 查询 |
| MCP | ✅ | 本地回环接口，提供 Harness、技能、项目、底稿和引导阶段工具 |
| 执行留痕 | ✅ | 工作底稿 SHA-256 与 append-only JSONL 哈希链 Trace Ledger |
| Windows 交付 | ✅ | `v0.2.4-alpha.1` 便携版和安装版已发布 |
| 通用文档工具 v1 | 🟡 | 银行流水结构化、勾稽和人工复核已实现；合同、发票、票据已统一协议，黄金样本仍待扩充 |

### 当前 MCP 工具

- `auditox_harness_status`
- `auditox_skill_list`
- `auditox_skill_read`
- `auditox_skill_install`
- `auditox_skill_uninstall`
- `auditox_runtime_health`
- `auditox_project_list`
- `auditox_workpaper_trace`
- `auditox_export_workpaper`
- `auditox_guided_stage`

## 三、进行中与下一阶段

| 优先级 | 工作项 | 状态 | 完成标准 |
| --- | --- | --- | --- |
| P0 | 通用文档识别底座 | 🟡 | 扩充多银行、扫描件、合同、发票和票据黄金样本，并完成银行存款首个 Skill 闭环 |
| P0 | Windows 代码签名与发布信任链 | 🟡 | 安装版和便携版不再触发“未知发布者” |
| P0 | 数据包与项目数据库 | 🟡 | 账套、余额、报表、科目映射、试算平衡和报表勾稽可追溯导入 |
| P1 | Runtime Bridge 通用化 | 🟡 | 更多技能可复用同一项目、任务、审批和证据链路 |
| P1 | 通用底稿与质量门 | 🟡 | 底稿输出不再只依赖单一科目适配 |
| P1 | 跨平台构建 | 🟡 | macOS / Linux 安装包与 Windows 同步发布 |
| P2 | MCP 权限与审计边界 | 🟡 | 工具级权限、Token 策略、调用留痕和最小授权 |
| P2 | 自动更新与回滚 | ⏳ | 签名更新包、版本回退、失败恢复 |
| P2 | 外部时间戳 / WORM 归档 | ⏳ | 接入可信时间戳或归档锁定，而非只保留本地哈希链 |

## 四、里程碑

| 日期 | 进展 |
| --- | --- |
| 2026-11-22 | `v0.1.0`：审计技能包与程序卡发布 |
| 2026-11-24 | HARNESS 基线导入，建立 Skill、工具、Runtime、MCP 分层 |
| 2026-11-28 | `v0.2.3-alpha.2` Windows x64 便携版与安装版发布 |
| 2026-11-29 | 统一 GitHub README、About、Topics 与开发进度入口 |
| 2026-12-13 | 工作台重构；新增 Qwen4；新增 DSH 原生文档工具和银行流水结构化 v1 |
| 2026-12-14 | 新增可追溯文档人工复核、`reviewed.json`、`revisions.jsonl` 和异常/缺字段黄金样本 |
| 2026-12-16 | 发布 `v0.2.4-alpha.1` Windows x64 便携版与安装版 |

## 五、验证口径

开发与发布前至少执行：

```powershell
npx pnpm@11.28.5 run build
npx pnpm@11.28.5 run typecheck
npx pnpm@11.28.5 exec vitest run `
  packages/extensions/tool-auditox-document/tests/document-tool.spec.ts `
  packages/extensions/auditox-local-services/tests/mcp.spec.ts `
  packages/extensions/tool-auditox-runtime/tests/trace.spec.ts
```

发布物必须同时提供：

- Git tag 与 Release Notes；
- Windows 安装版和便携版；
- 文件 SHA-256；
- 未签名构建的明确提示；
- 客户数据与密钥不得进入仓库或安装包。

## 六、已知边界

- 当前 Windows 版本未签名，SmartScreen 可能提示未知发布者。
- Trace Ledger 是本地防篡改哈希链，不等同于外部公证、可信时间戳或 WORM 存储。
- 客户文件默认在本机和本地模型流转；使用云模型、外部 MCP 或上传资料必须由用户显式配置。
- 模型输出是分析草稿，不替代原始证据、审计判断或签字结论。
- alpha 版本的接口、数据结构和发布方式仍可能调整。

## 七、相关文档

- [启动与配置](./README.zh.md)
- [Skill × Tool 融合架构](./SKILL-TOOL-ARCHITECTURE.zh.md)
- [财务数据包与项目数据库](./DATA-PACKAGE-ARCHITECTURE.zh.md)
- [MCP 接口](./MCP.zh.md)
- [文档工具协议](./DOCUMENT-TOOLS.zh.md)
- [第三方声明](../THIRD_PARTY_NOTICES.md)
- [上游开源致谢](../ACKNOWLEDGEMENTS.zh.md)

---

本页是仓库级开发进度入口。README 只展示产品摘要，具体状态以本页和 GitHub Release 为准。
