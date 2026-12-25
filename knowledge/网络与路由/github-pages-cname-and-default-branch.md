---
title: GitHub Pages 上传代码不生效：默认分支漂移、CNAME 冲突与代理报错排查
date: 2026-12-25
category: 网络与路由
tags: [GitHub Pages, CNAME, Git, 代理]
summary: 复盘网页上传代码后域名页面不更新的三大原因：Copilot 抢占默认分支、Pages 未指向 main、旧仓库 CNAME 冲突以及本地残留 Git 代理。
---

## 问题现象

将新版站点文件直接上传到 GitHub 仓库后，访问自定义域名 `donghaha.online` 页面却没有任何变化，且本地 `git clone` / `git push` 提示 `SSL_ERROR_SYSCALL`。

## 排查清单与根因

| 排查项 | 异常表现 | 解决方式 |
| :--- | :--- | :--- |
| 默认分支漂移 | 默认分支被 Copilot PR 分支占用，网页上传直接传到了非部署分支 | 在仓库 Settings → General 将默认分支切回 `main`，删掉多余分支 |
| Pages 部署源 | Pages Build Source 仍停留在 `None` | 在 Settings → Pages 将 Branch 设为 `main` + `/ (root)` 并勾选 `Enforce HTTPS` |
| 多仓库 CNAME 冲突 | 旧仓库 `webgames` 仍保留了 `CNAME = donghaha.online` | 删除旧仓库 `CNAME` 并清空其 Pages Custom domain |
| Git 本地代理残留 | 全局配置了已停用的本地代理 `127.0.0.1:7897` | 临时加 `-c http.proxy= -c https.proxy=`，或清理全局代理配置 |

## 常用检查命令

```bash
# 查看仓库所有远程分支
git ls-remote --heads origin

# 临时绕过失效的本地代理执行推送
git -c http.proxy= -c https.proxy= push origin main

# 如已不再使用本地 7897 代理，可直接清理全局配置
git config --global --unset http.proxy
git config --global --unset https.proxy
```
