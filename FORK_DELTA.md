# Fork Delta

本文件记录 fork (`summereasy/pi-mono`) 相对于上游 (`earendil-works/pi`) 的独有改动，方便追踪同步与冲突评估。

最后更新: 2026-12-18

---

## main 分支保留改动

### Footer 显示 decode tok/s

- **日期**: 2026-12-16
- **变更**:
  - `AssistantMessage` 新增可选字段 `firstTokenMs`，由 `AssistantMessageEventStream` 在首个非空 delta（`text_delta` / `thinking_delta` / `toolcall_delta`）到达时与 `durationMs` 同源计时，随消息持久化
  - 交互模式 footer 在 `↓output` 后显示整个 session 的累积加权 decode 速度 `Σoutput ÷ Σ(durationMs − firstTokenMs)`；无 `firstTokenMs` 的历史消息退化为整段 `durationMs`；provider 未流式输出的 reasoning tokens 不计入；error / aborted / 无计时的回复直接跳过不计入（无任何可测回复时不显示）
- **文件**:
  - `packages/ai/src/types.ts`
  - `packages/ai/src/utils/event-stream.ts`
  - `packages/ai/test/event-stream.test.ts`
  - `packages/coding-agent/src/modes/interactive/components/footer.ts`
  - `packages/coding-agent/test/footer-width.test.ts`
- **同步风险**: 低（`AssistantMessage` 与 `event-stream.ts` 计时逻辑上游偶有改动，冲突时保留 `firstTokenMs` 相关代码；不改上游 CHANGELOG 与 docs）

### HTML 导出分享优化

#### `5881b440a` — fix(coding-agent): make html export share-friendly

- **日期**: 2026-05-12
- **变更**:
  - 导出路径支持展开 `~` 与 `$VAR` 环境变量，未指定后缀时自动补 `.html`
  - 导出的 HTML 默认折叠 Session details、System prompt 与 Available tools，并隐藏 `Switched to model:` 条目，更适合直接分享
- **文件**:
  - `packages/coding-agent/src/core/export-html/index.ts`
  - `packages/coding-agent/src/core/export-html/template.css`
  - `packages/coding-agent/src/core/export-html/template.js`
  - `packages/coding-agent/test/export-html-paths.test.ts`
  - `packages/coding-agent/test/export-html-share-metadata.test.ts`
- **同步风险**: 低（改动隔离在 `export-html/` 目录内）

### Fork 同步基建

- `scripts/sync-upstream.sh` — 拉取 `upstream/main`、合并、同步依赖并构建的辅助脚本
- `.agents/skills/solve-merge-conflict/SKILL.md` — 辅助 agent 处理同步合并冲突的流程 skill
- `.pi/APPEND_SYSTEM.md` — 声明已授权同步/合并流程优先于 upstream `AGENTS.md` 的对应限制（不再改动 upstream 的 `AGENTS.md`）
- `FORK_DELTA.md` — 本改动清单

---

## 已移除 / 归档改动

- **终端失焦光标隐藏**（原 `ec44959e`）：涉及 `packages/tui` 与 `apps/p2` 等 16 个高频变动文件，追上游维护成本过高，已于 2026-12-08 主动移除并还原为上游实现。
- **CJK 词导航**（原 `15c1e4d9`）：upstream #5068 已提供 `word-navigation.ts`，fork 侧于 2026-05-28 移除。
- **废弃分支**：`feat/omlx-support`（早期为 Sitegeist 给 `web-ui` 做的 omlx 自动发现）与 `pr-1724` 已于 2026-12-08 清理。

---

## 同步记录

| 日期 | 操作 |
|---|---|
| 2026-04-23 | upstream 与 main 同步，无落后提交 |
| 2026-05-28 | 合并 upstream v0.76.0；移除 fork 侧 CJK 词导航，改用 upstream `word-navigation.ts` |
| 2026-06-09 | 合并 upstream v0.79.0；解决 `terminal.ts` 合并冲突 |
| 2026-12-08 | 主动移除终端失焦光标隐藏改动（16 个文件还原回 `upstream/main`）；清理废弃分支 `feat/omlx-support` 与 `pr-1724`；fork 仅保留 HTML 导出分享优化 |
| 2026-12-18 | 合并 upstream；将 fork 同步约定从 `AGENTS.md` 移到 `.pi/APPEND_SYSTEM.md`，`AGENTS.md` 恢复为 upstream 原样 |
