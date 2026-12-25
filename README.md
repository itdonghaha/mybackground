# itdonghaha 个人博客、知识库 & 小游戏小站

> 自定义域名：`https://donghaha.online`  
> GitHub Pages：`https://itdonghaha.github.io/mybackground/`

## 站点模块

1. **文墨随笔（个人博客）**：支持文章分类、全文搜索、暗夜/浅色宣纸水墨主题切换与移动端适配，文章数据维护在 `posts/posts.js`（仅仓库作者本人可发布更新）。
2. **藏书阁（个人知识库）**：所有知识笔记以标准 Markdown 文件存放在 `knowledge/<分类>/` 目录，推送至 `main` 分支后由 `.github/workflows/sync-knowledge.yml` 自动运行 `node scripts/build-knowledge.mjs` 重建 `knowledge/knowledge.js` 并更新 GitHub Pages。
3. **游艺小戏（8 款小游戏）**：全部位于 `games/` 目录，共享 `games/game-core.js`（Web Audio 合成音效、静音开关、统一顶栏导航、本地最高分与游玩次数统计），移动端已做自适应。

## 知识库笔记格式

在 `knowledge/<分类>/<文件名>.md` 新建笔记，推荐顶部附带 Frontmatter（也可省略，构建脚本会自动从文件夹名、首行标题和文件内容提取）：

```markdown
---
title: 笔记标题
date: 2026-12-25
category: 网络与路由
tags: [标签1, 标签2]
summary: 一句话摘要
---
```

本地测试构建索引：

```bash
node scripts/build-knowledge.mjs
```

## 推送更新

```bash
git clone https://github.com/itdonghaha/mybackground.git
cd mybackground
git add .
git commit -m "docs: add knowledge note"
git push origin main
```
