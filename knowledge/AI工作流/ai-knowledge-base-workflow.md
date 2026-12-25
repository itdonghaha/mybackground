---
title: AI 排坑总结自动同步个人知识库与主页工作流
date: 2026-12-25
category: AI工作流
tags: [知识库, Markdown, GitHub Actions, Obsidian]
summary: 记录如何在解决技术问题后，用 AI 将过程沉淀为 Markdown 文档放入 knowledge/ 目录，并借助 GitHub Actions 自动同步到 donghaha.online。
---

## 为什么要这样设计？

平时用 AI 排查完环境配置、网络路由或代码 Bug 后，如果只留在聊天记录里，过几天再遇到又得重新问一遍。通过把所有笔记统一成纯文本 Markdown 存在仓库 `knowledge/` 目录下，可以同时做到：

1. **本人独占发布权限**：网页端已关闭公开草稿发布入口，只有拥有 GitHub 仓库权限的 `itdonghaha` 本人能更新站点内容。
2. **零维护自动同步**：只要往 `knowledge/<分类>/` 里新增或修改 `.md` 文件并推送，GitHub Actions 会自动重建 `knowledge/knowledge.js` 索引并触发 Pages 重新部署。
3. **随时兼容 Obsidian**：未来如果想用 Obsidian 管理笔记，直接把仓库里的 `knowledge/` 目录作为 Vault 打开即可无缝联动。

## 文档模板

新建 `knowledge/<分类>/<英文或拼音文件名>.md`，顶部可选加上 Frontmatter 元信息（不写也会自动从文件名、目录名和正文首行提取）：

```markdown
---
title: 你的笔记标题
date: 2026-12-25
category: 网络与路由
tags: [标签1, 标签2]
summary: 一句话概括解决了什么问题
---

## 问题现象

描述报错或异常现象。

## 根因分析与解决步骤

记录关键命令、配置变更和注意事项。
```

## 日常更新方式

- **方式一（让 AI 助手整理并推送）**：问题解决后直接让 AI 总结成 `.md` 写入 `knowledge/<分类>/`，执行 `node scripts/build-knowledge.mjs` 后 `git push` 即可即时上线。
- **方式二（GitHub 网页端直接新建）**：在仓库进入 `knowledge/<分类>/` 点击 **Add file → Create new file** 粘贴内容并 Commit，GitHub Actions 会在约 1 分钟内自动重建索引并部署到 `donghaha.online`。
