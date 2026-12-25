(function () {
  const CUSTOM_POSTS_KEY = 'donghaha_custom_posts_v1';
  const STATS_KEY = 'donghaha_game_stats_v2';
  const THEME_KEY = 'donghaha_ink_theme';

  const GAMES = [
    { id: 'gomoku', title: '五子棋', icon: '⚫', type: '棋道博弈', desc: '黑白对弈，人机/双人皆宜，已接入统一顶栏与清脆落子音效。', file: 'games/gomoku.html', statLabel: '对弈' },
    { id: 'weiqi', title: '围棋', icon: '⚪', type: '棋道博弈', desc: '十九路纹枰，支持提子、悔棋与 AI 应对，静心手谈。', file: 'games/weiqi.html', statLabel: '对弈' },
    { id: 'junqi', title: '军旗', icon: '🚩', type: '棋道博弈', desc: '楚河汉界随机布阵，司令、地雷、炸弹全员列阵，夺旗制胜。', file: 'games/junqi.html', statLabel: '对弈' },
    { id: '2048', title: '2048 · 进阶', icon: '🔢', type: '益智清玩', desc: '新增撤回一步、合并动效与音效，支持触屏滑动与冲刺 4096。', file: 'games/2048.html', statLabel: '最高分' },
    { id: 'minesweeper', title: '扫雷 · 进阶', icon: '💣', type: '益智清玩', desc: '首击必安全，支持三级难度、手机插旗切换与最快通关纪录。', file: 'games/minesweeper.html', statLabel: '最快' },
    { id: 'memory', title: '翻牌记忆 · 进阶', icon: '🃏', type: '益智清玩', desc: '新增 4×4 / 4×6 难度、连击计数与最少步数本地榜单。', file: 'games/memory.html', statLabel: '最少步' },
    { id: 'snake', title: '贪吃蛇 · 进阶', icon: '🐍', type: '街机雅趣', desc: '三档速度、穿墙开关、金苹果加分、空格暂停与手机方向盘。', file: 'games/snake.html', statLabel: '最高分' },
    { id: 'tetris', title: '俄罗斯方块 · 进阶', icon: '🧱', type: '街机雅趣', desc: '新增虚影落点预览、暂存方块(C)、最高分持久化与触控按键。', file: 'games/tetris.html', statLabel: '最高分' }
  ];

  let activeCat = '全部';
  let activeGameType = '全部';
  let searchQuery = '';

  function showToast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(showToast._tid);
    showToast._tid = setTimeout(() => t.classList.remove('show'), 2600);
  }

  function loadCustomPosts() {
    try { return JSON.parse(localStorage.getItem(CUSTOM_POSTS_KEY) || '[]'); } catch (e) { return []; }
  }
  function saveCustomPosts(list) {
    try { localStorage.setItem(CUSTOM_POSTS_KEY, JSON.stringify(list)); } catch (e) {}
  }
  function getAllPosts() {
    return [...loadCustomPosts(), ...(window.DONG_POSTS || [])];
  }
  function getGameStats() {
    try { return JSON.parse(localStorage.getItem(STATS_KEY) || '{}'); } catch (e) { return {}; }
  }

  function updateGreeting() {
    const el = document.getElementById('greetingPill');
    if (!el) return;
    const h = new Date().getHours();
    let text = '墨韵清欢 · 欢迎来访 donghaha.online';
    if (h >= 5 && h < 11) text = '晨露微熹 · 早安，欢迎来访 donghaha.online';
    else if (h >= 11 && h < 14) text = '午日清茗 · 午安，欢迎来访 donghaha.online';
    else if (h >= 14 && h < 18) text = '竹影斜阳 · 下午好，欢迎来访 donghaha.online';
    else if (h >= 18 && h < 22) text = '暮色四合 · 晚上好，欢迎来访 donghaha.online';
    else text = '夜深灯暖 · 静谧时分，欢迎来访 donghaha.online';
    el.textContent = text;
  }

  function renderMarkdown(md) {
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const lines = md.split('\n');
    let html = '', inUl = false, inOl = false;
    const closeLists = () => {
      if (inUl) { html += '</ul>'; inUl = false; }
      if (inOl) { html += '</ol>'; inOl = false; }
    };
    const inline = (s) => esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

    lines.forEach((raw) => {
      const line = raw.trim();
      if (!line) { closeLists(); return; }
      if (line.startsWith('## ')) { closeLists(); html += `<h2>${inline(line.slice(3))}</h2>`; }
      else if (line.startsWith('- ')) {
        if (inOl) closeLists();
        if (!inUl) { html += '<ul>'; inUl = true; }
        html += `<li>${inline(line.slice(2))}</li>`;
      } else if (/^\d+\.\s/.test(line)) {
        if (inUl) closeLists();
        if (!inOl) { html += '<ol>'; inOl = true; }
        html += `<li>${inline(line.replace(/^\d+\.\s/, ''))}</li>`;
      } else {
        closeLists();
        html += `<p>${inline(line)}</p>`;
      }
    });
    closeLists();
    return html;
  }

  function renderPosts() {
    const grid = document.getElementById('blogGrid');
    const all = getAllPosts();
    const countEl = document.getElementById('postCountStat');
    if (countEl) countEl.textContent = all.length;

    const filtered = all.filter((p) => {
      const matchCat = activeCat === '全部' || p.category === activeCat;
      const q = searchQuery.trim().toLowerCase();
      const matchQ = !q || p.title.toLowerCase().includes(q) || p.summary.toLowerCase().includes(q) || (p.tags || []).some(t => t.toLowerCase().includes(q));
      return matchCat && matchQ;
    });

    if (!filtered.length) {
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:var(--ink-muted);padding:32px">暂未寻得相关篇目，不妨换个词再寻，或执笔新写一篇。</div>';
      return;
    }

    grid.innerHTML = filtered.map((p) => `
      <article class="post-card" data-post-id="${p.id}">
        <div class="post-meta">
          <span class="cat-stamp">${p.category}</span>
          <span>${p.date} · ${p.readTime || '3 分钟'}</span>
        </div>
        <h3 class="post-title">${p.title}</h3>
        <p class="post-summary">${p.summary}</p>
        <div class="tag-row">${(p.tags || []).map(t => `<span class="tag">#${t}</span>`).join('')}</div>
      </article>
    `).join('');

    grid.querySelectorAll('.post-card').forEach((card) => {
      card.addEventListener('click', () => {
        const post = getAllPosts().find(x => x.id === card.dataset.postId);
        if (post) openArticle(post);
      });
    });
  }

  function openArticle(post) {
    document.getElementById('readerTitle').textContent = post.title;
    document.getElementById('readerMeta').textContent = `${post.category} · ${post.date} · 预计品读 ${post.readTime || '3 分钟'}`;
    document.getElementById('readerBody').innerHTML = renderMarkdown(post.content);
    document.getElementById('readerModal').classList.add('open');
  }

  function renderGames() {
    const grid = document.getElementById('gameGrid');
    const stats = getGameStats();
    let totalPlays = 0;
    Object.values(stats).forEach(s => { totalPlays += (s.plays || 0); });
    const playEl = document.getElementById('playCountStat');
    if (playEl) playEl.textContent = totalPlays;

    const list = GAMES.filter(g => activeGameType === '全部' || g.type === activeGameType);
    grid.innerHTML = list.map((g) => {
      const st = stats[g.id] || {};
      let badgeText = '待入局';
      if (st.best !== null && st.best !== undefined) {
        badgeText = g.id === 'minesweeper' ? `${g.statLabel} ${st.best}s` : g.id === 'memory' ? `${g.statLabel} ${st.best}` : `${g.statLabel} ${st.best}`;
      } else if (st.plays > 0) {
        badgeText = `已游 ${st.plays} 局`;
      }
      return `
        <a class="game-card" href="${g.file}">
          <div class="game-top">
            <span class="game-emblem">${g.icon}</span>
            <span class="game-stat">${badgeText}</span>
          </div>
          <div class="game-title">${g.title}</div>
          <p class="game-desc">${g.desc}</p>
          <div class="game-foot">
            <span class="game-kind">${g.type}</span>
            <span class="play-chip">入局试玩 →</span>
          </div>
        </a>
      `;
    }).join('');
  }

  function initTheme() {
    let saved = 'light';
    try { saved = localStorage.getItem(THEME_KEY) || 'light'; } catch (e) {}
    document.documentElement.setAttribute('data-theme', saved);
    const btn = document.getElementById('themeBtn');
    const sync = () => {
      const cur = document.documentElement.getAttribute('data-theme');
      btn.textContent = cur === 'dark' ? '☀️ 宣纸日读' : '🌙 松烟夜读';
    };
    sync();
    btn.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
      sync();
    });
  }

  function initEditor() {
    const modal = document.getElementById('editorModal');
    document.getElementById('openEditorBtn').addEventListener('click', () => modal.classList.add('open'));
    document.getElementById('closeEditorBtn').addEventListener('click', () => modal.classList.remove('open'));
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });

    document.getElementById('publishPostBtn').addEventListener('click', () => {
      const title = document.getElementById('postTitleInput').value.trim();
      const cat = document.getElementById('postCatInput').value;
      const tags = document.getElementById('postTagsInput').value.split(/[,，]/).map(s => s.trim()).filter(Boolean);
      const summary = document.getElementById('postSummaryInput').value.trim();
      const content = document.getElementById('postContentInput').value.trim();
      if (!title || !content) { showToast('请先写上篇名与正文内容'); return; }
      const newPost = {
        id: 'post-' + Date.now(),
        title,
        date: new Date().toISOString().slice(0, 10),
        category: cat,
        tags: tags.length ? tags : ['随笔'],
        readTime: Math.max(1, Math.ceil(content.length / 280)) + ' 分钟',
        summary: summary || content.replace(/[#*`]/g, '').slice(0, 80) + '...',
        content
      };
      const list = loadCustomPosts();
      list.unshift(newPost);
      saveCustomPosts(list);
      renderPosts();
      modal.classList.remove('open');
      document.getElementById('postTitleInput').value = '';
      document.getElementById('postSummaryInput').value = '';
      document.getElementById('postContentInput').value = '';
      showToast('已落笔成文！可点击「导出 posts.js」同步至 GitHub');
    });

    document.getElementById('exportPostsBtn').addEventListener('click', () => {
      const code = 'window.DONG_POSTS = ' + JSON.stringify(getAllPosts(), null, 2) + ';\n';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(() => showToast('已复制 posts/posts.js 代码，可直接覆盖提交到 GitHub'));
      } else {
        const ta = document.createElement('textarea');
        ta.value = code; document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); ta.remove();
        showToast('已复制 posts/posts.js 代码');
      }
    });
  }

  function initKonami() {
    const seq = ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];
    let idx = 0;
    document.addEventListener('keydown', (e) => {
      if (e.key === seq[idx]) {
        idx++;
        if (idx === seq.length) { idx = 0; showToast('🎋 彩蛋触发！清风拂墨，donghaha 隐藏雅印已启'); }
      } else { idx = 0; }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    updateGreeting();
    initTheme();
    initEditor();
    initKonami();
    renderPosts();
    renderGames();

    document.querySelectorAll('#catTabs .tab').forEach((t) => t.addEventListener('click', () => {
      document.querySelectorAll('#catTabs .tab').forEach(x => x.classList.remove('active'));
      t.classList.add('active'); activeCat = t.dataset.cat; renderPosts();
    }));
    document.querySelectorAll('#gameTabs .tab').forEach((t) => t.addEventListener('click', () => {
      document.querySelectorAll('#gameTabs .tab').forEach(x => x.classList.remove('active'));
      t.classList.add('active'); activeGameType = t.dataset.type; renderGames();
    }));
    document.getElementById('blogSearch').addEventListener('input', (e) => {
      searchQuery = e.target.value; renderPosts();
    });
    const rModal = document.getElementById('readerModal');
    document.getElementById('closeReaderBtn').addEventListener('click', () => rModal.classList.remove('open'));
    rModal.addEventListener('click', (e) => { if (e.target === rModal) rModal.classList.remove('open'); });
  });
})();
