# donghaha 个人博客 & 小游戏小站

> 自定义域名：`https://donghaha.online`  
> GitHub Pages：`https://roman666123.github.io/mybackground/`

## 本次改造内容

1. **个人主页升级为个人博客**：支持文章分类、搜索、Markdown 阅读弹窗、暗夜/浅色主题切换，以及「写文章 → 导出 `posts/posts.js`」本地发文工作流。
2. **8 款小游戏整合与升级**：全部迁移至 `games/` 目录，共享 `games/game-core.js`（Web Audio 合成音效、静音开关、统一返回博客/游戏大厅顶栏、本地最高分与游玩次数统计），并重点升级了 2048（撤回）、贪吃蛇（变速/穿墙/金苹果/暂停/手机方向盘）、俄罗斯方块（虚影落点/暂存/最高分）、扫雷（首击安全/手机插旗模式）、翻牌记忆（双难度/连击）。
3. **域名统一方案（重要）**：
   - 本仓库根目录已包含 `CNAME`（内容为 `donghaha.online`）。
   - **关键一步**：请前往旧仓库 `roman666123/webgames`，删除里面的 `CNAME` 文件（或在 `webgames` → Settings → Pages 中清空 Custom domain），然后在 `roman666123/mybackground` → Settings → Pages 中确认 Custom domain 为 `donghaha.online` 并勾选 `Enforce HTTPS`。
   - 完成后，访问 `https://donghaha.online` 与 `https://roman666123.github.io/mybackground/` 都会自动指向这个统一的个人博客与小游戏站！

## 本地覆盖并推送到 GitHub

```bash
git clone https://github.com/roman666123/mybackground.git
cd mybackground
# 将压缩包内所有文件解压覆盖到本目录
git add .
git commit -m "feat: upgrade homepage to personal blog with improved mini-games"
git push origin main
```
