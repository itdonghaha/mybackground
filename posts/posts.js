window.DONG_POSTS = [
  {
    "id": "blog-domain-upgrade",
    "title": "把 donghaha.online 与个人主页二合一：博客 + 小游戏站改造记",
    "date": "2026-12-25",
    "category": "折腾日记",
    "tags": [
      "GitHub Pages",
      "自定义域名",
      "个人博客"
    ],
    "readTime": "4 分钟",
    "summary": "记录如何把原先分散在 mybackground 和 webgames 两个仓库的主页与小游戏整合到一起，解决 CNAME 冲突、接入个人知识库并统一水墨风格。",
    "content": "## 为什么要改造？\n\n之前 `mybackground` 放着个人主页，而 `webgames` 绑定着 `donghaha.online` 跑网页小游戏。因为 GitHub Pages 同一时间只能让一个仓库绑定同一个自定义域名，两个站一直是割裂的。\n\n## 这次改了什么\n\n1. **主页升级为个人博客与知识库**：保留时段问候和 Konami 彩蛋，支持文章分类筛选、全文搜索与完整 Markdown 阅读器；同时新增「藏书阁」个人知识库，往仓库 `knowledge/` 目录提交 `.md` 笔记即可通过 GitHub Actions 自动同步上线，且仅限本人仓库权限发布，杜绝访客误写。\n2. **小游戏全面升级并入同仓库**：把 8 款小游戏全部整合到 `/games/` 目录，新增 Web Audio 合成音效、统一顶栏导航、本地最高分统计，并为 2048（撤回）、贪吃蛇（穿墙/金苹果/变速）、俄罗斯方块（虚影落点/暂存）、扫雷（首击安全/手机插旗模式）补齐了核心手感。\n3. **单一域名统一入口**：移除旧 `webgames` 仓库里的 `CNAME`，只保留 `mybackground` 的 `CNAME = donghaha.online`，这样访问 `donghaha.online` 和 `itdonghaha.github.io/mybackground/` 都会进入同一个个人主页。\n\n## 后续计划\n\n- 持续在博客和知识库里沉淀 AI 排坑总结、Linux 折腾笔记与开发复盘。\n- 给棋类游戏（五子棋 / 围棋 / 军旗）继续加强 AI 评估深度。"
  },
  {
    "id": "bilibili-anime-viz",
    "title": "基于 Bilibili 的动漫数据可视化系统：从抓取到 ECharts 呈现",
    "date": "2026-06-18",
    "category": "技术开发",
    "tags": [
      "Python",
      "Flask",
      "ECharts",
      "Playwright"
    ],
    "readTime": "6 分钟",
    "summary": "复盘本科毕设项目 `bishe` 的整体架构设计：如何用 Playwright 采集番剧数据、MySQL 清洗建模，并在前端做出高可读性的多维可视化看板。",
    "content": "## 项目背景\n\n平时很喜欢在 B 站追番，毕设就选了「基于 Bilibili 的动漫数据可视化系统的设计与实现」（仓库 `itdonghaha/bishe`）。\n\n## 核心技术栈\n\n- **数据采集**：使用 Playwright 处理动态渲染页面与接口抓取，做好请求节流和异常重试。\n- **后端与存储**：Python + Flask 提供 REST 接口，MySQL 负责番剧评分、播放量、追番人数与标签关系的持久化。\n- **前端可视化**：基于 ECharts 搭建多维度图表，支持按季度、题材标签、评分分布交互式下钻。\n\n## 几个实用经验\n\n- 清洗阶段把「万/亿」等中文计数单位统一转为整数，能省掉大量前端排序和聚合的麻烦。\n- 图表配色尽量保持克制，暗色底配高对比主色更容易一眼看出趋势。"
  },
  {
    "id": "webgames-polish-notes",
    "title": "零依赖纯前端小游戏的手感打磨：音效、虚影落点与移动端适配",
    "date": "2026-12-20",
    "category": "游戏制作",
    "tags": [
      "Canvas",
      "Web Audio",
      "独立游戏"
    ],
    "readTime": "5 分钟",
    "summary": "不引入任何外部音频文件或游戏引擎，只用 Web Audio API 和原生 Canvas，就能让经典小游戏的反馈感提升一个档次。",
    "content": "## 为什么坚持纯 HTML/JS？\n\n加载快、零构建依赖、丢进 GitHub Pages 就能直接玩，手机和电脑打开都没负担。\n\n## 三个立竿见影的体验升级\n\n1. **Web Audio 合成音效**：用 `OscillatorNode` + `GainNode` 组合出落子、合并、消行、通关的短促电子音，体积不到 2KB，而且自带静音开关。\n2. **俄罗斯方块 Ghost Piece（虚影落点）**：提前算出当前方块直落后的最终 `y` 坐标并半透明绘制，高速下落的失误率直接减半。\n3. **跨端操作补齐**：桌面端保留方向键 / WASD / 快捷键，移动端在屏幕下方自动显示虚拟方向键或插旗切换按钮，并做好 `touch-action: none` 防止误滑页面。"
  },
  {
    "id": "home-server-notes",
    "title": "旧笔记本改造成 Ubuntu 家庭小服务器与日常工具折腾清单",
    "date": "2026-12-10",
    "category": "折腾日记",
    "tags": [
      "Ubuntu",
      "Linux",
      "自托管"
    ],
    "readTime": "3 分钟",
    "summary": "把闲置笔记本刷成 Ubuntu 长期开机，顺手整理一下日常顺手的效率工具、RSS 订阅和本地模型实验方向。",
    "content": "## 硬件再利用\n\n把闲置的轻薄本装上 Ubuntu 后，开启电池保护模式并关闭 Wi-Fi 省电，就能安安静静地当一台低功耗家庭小服务器。\n\n## 正在折腾的方向\n\n- 尝试轻量自托管 RSS 方案，把每天关注的 AI 和技术动态聚合成清爽的阅读流。\n- 在本地跑 Ollama 开源模型做一些代码辅助和创作灵感测试。\n- 把个人博客当成长期沉淀的公开笔记本，写完就 `git push` 自动上线。"
  }
];
