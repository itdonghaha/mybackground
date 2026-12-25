(function () {
  const STATS_KEY = 'donghaha_game_stats_v2';
  const THEME_KEY = 'donghaha_ink_theme';
  const REPO_BLOB_BASE = 'https://github.com/itdonghaha/mybackground/blob/main/';

  const GAMES = [
    { id: 'gomoku', title: '五子棋', icon: '⚫', type: '棋道博弈', desc: '支持入门/进阶/大师三档 AI 难度、黑白选边、双人对战与五连高亮。', file: 'games/gomoku.html', statLabel: '胜局' },
    { id: 'weiqi', title: '围棋', icon: '⚪', type: '棋道博弈', desc: '支持 9/13/19 路切换、入门/进阶/大师三档 AI、打劫禁着与中国数子点目。', file: 'games/weiqi.html', statLabel: '胜局' },
    { id: 'junqi', title: '军旗', icon: '🚩', type: '棋道博弈', desc: '标准 12×5 棋盘，支持三档 AI、明暗棋切换、行营保护与工兵铁路拐弯。', file: 'games/junqi.html', statLabel: '胜局' },
    { id: '2048', title: '2048 · 进阶', icon: '🔢', type: '益智清玩', desc: '支持最多 5 步撤回、精准合并动效、触屏滑动与冲刺 4096。', file: 'games/2048.html', statLabel: '最高分' },
    { id: 'minesweeper', title: '扫雷 · 进阶', icon: '💣', type: '益智清玩', desc: '首击必安全，支持数字双击扫清、三级难度、手机自适应排版与插旗模式。', file: 'games/minesweeper.html', statLabel: '最快' },
    { id: 'memory', title: '翻牌记忆 · 进阶', icon: '🃏', type: '益智清玩', desc: '支持 4×3 / 4×4 / 4×6 三档难度、连击与用时统计、最少步榜单。', file: 'games/memory.html', statLabel: '最少步' },
    { id: 'snake', title: '贪吃蛇 · 进阶', icon: '🐍', type: '街机雅趣', desc: '三档速度、穿墙与障碍模式、方向队列防误触、金苹果倒计时与手机方向盘。', file: 'games/snake.html', statLabel: '最高分' },
    { id: 'tetris', title: '俄罗斯方块 · 进阶', icon: '🧱', type: '街机雅趣', desc: '7-Bag 随机、三档起始速度、虚影落点、暂存方块与手机单屏布局。', file: 'games/tetris.html', statLabel: '最高分' }
  ];

  let activeCat = '全部';
  let activeKbCat = '全部';
  let activeGameType = '全部';
  let searchQuery = '';
  let kbSearchQuery = '';
  let currentShareHash = '';

  function showToast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(showToast._tid);
    showToast._tid = setTimeout(() => t.classList.remove('show'), 2600);
  }

  function escHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function sanitizeUrl(url) {
    const u = String(url || '').trim();
    if (/^(https?:\/\/|\/|\.\/|\.\.\/|#)/i.test(u)) return escHtml(u);
    return '#';
  }

  function copyText(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast(successMsg),
        () => fallbackCopy(text, successMsg)
      );
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(successMsg);
    } catch (e) {
      showToast('复制失败，请手动复制');
    }
    ta.remove();
  }

  function getAllPosts() {
    return Array.isArray(window.DONG_POSTS) ? window.DONG_POSTS : [];
  }

  function getAllKnowledge() {
    return Array.isArray(window.DONG_KNOWLEDGE) ? window.DONG_KNOWLEDGE : [];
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

  function renderInline(raw) {
    const codeTokens = [];
    const withTokens = String(raw || '').replace(/`([^`]+)`/g, (_, code) => {
      const idx = codeTokens.length;
      codeTokens.push(`<code>${escHtml(code)}</code>`);
      return `\u0000CODE${idx}\u0000`;
    });

    let out = escHtml(withTokens)
      .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, src) => `<img src="${sanitizeUrl(src)}" alt="${alt}" loading="lazy">`)
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => `<a href="${sanitizeUrl(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');

    return out.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeTokens[Number(idx)] || '');
  }

  function parseTableCells(row) {
    const trimmed = row.trim().replace(/^\|/, '').replace(/\|$/, '');
    return trimmed.split('|').map((c) => c.trim());
  }

  function isTableDivider(line) {
    return /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(line.trim());
  }

  function renderMarkdown(md) {
    const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
    let html = '';
    let inUl = false;
    let inOl = false;
    let inQuote = false;

    const closeLists = () => {
      if (inUl) { html += '</ul>'; inUl = false; }
      if (inOl) { html += '</ol>'; inOl = false; }
    };
    const closeQuote = () => {
      if (inQuote) { html += '</blockquote>'; inQuote = false; }
    };

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const trimmed = raw.trim();

      if (trimmed.startsWith('```')) {
        closeLists();
        closeQuote();
        const lang = trimmed.slice(3).trim() || 'text';
        const codeLines = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i++;
        }
        html += `<div class="code-block"><div class="code-head"><span>${escHtml(lang)}</span><button class="copy-code-btn" type="button">复制代码</button></div><pre><code>${escHtml(codeLines.join('\n'))}</code></pre></div>`;
        continue;
      }

      if (!trimmed) {
        closeLists();
        closeQuote();
        continue;
      }

      if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
        closeLists();
        closeQuote();
        html += '<hr>';
        continue;
      }

      const heading = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (heading) {
        closeLists();
        closeQuote();
        const level = heading[1].length;
        html += `<h${level}>${renderInline(heading[2])}</h${level}>`;
        continue;
      }

      if (trimmed.includes('|') && i + 1 < lines.length && isTableDivider(lines[i + 1])) {
        closeLists();
        closeQuote();
        const headers = parseTableCells(trimmed);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim()) {
          rows.push(parseTableCells(lines[i]));
          i++;
        }
        i--;
        html += '<div class="table-wrap"><table><thead><tr>';
        headers.forEach((h) => { html += `<th>${renderInline(h)}</th>`; });
        html += '</tr></thead><tbody>';
        rows.forEach((row) => {
          html += '<tr>';
          headers.forEach((_, idx) => { html += `<td>${renderInline(row[idx] || '')}</td>`; });
          html += '</tr>';
        });
        html += '</tbody></table></div>';
        continue;
      }

      if (trimmed.startsWith('>')) {
        closeLists();
        if (!inQuote) { html += '<blockquote>'; inQuote = true; }
        html += `<p>${renderInline(trimmed.replace(/^>\s?/, ''))}</p>`;
        continue;
      }
      closeQuote();

      if (/^[-*]\s+/.test(trimmed)) {
        if (inOl) { html += '</ol>'; inOl = false; }
        if (!inUl) { html += '<ul>'; inUl = true; }
        html += `<li>${renderInline(trimmed.replace(/^[-*]\s+/, ''))}</li>`;
        continue;
      }

      if (/^\d+\.\s+/.test(trimmed)) {
        if (inUl) { html += '</ul>'; inUl = false; }
        if (!inOl) { html += '<ol>'; inOl = true; }
        html += `<li>${renderInline(trimmed.replace(/^\d+\.\s+/, ''))}</li>`;
        continue;
      }

      closeLists();
      html += `<p>${renderInline(trimmed)}</p>`;
    }

    closeLists();
    closeQuote();
    return html;
  }

  function renderPosts() {
    const grid = document.getElementById('blogGrid');
    const all = getAllPosts();
    const countEl = document.getElementById('postCountStat');
    if (countEl) countEl.textContent = all.length;

    const q = searchQuery.trim().toLowerCase();
    const filtered = all.filter((p) => {
      const matchCat = activeCat === '全部' || p.category === activeCat;
      const matchQ = !q ||
        p.title.toLowerCase().includes(q) ||
        (p.summary || '').toLowerCase().includes(q) ||
        (p.tags || []).some((t) => t.toLowerCase().includes(q));
      return matchCat && matchQ;
    });

    if (!filtered.length) {
      grid.innerHTML = '<div class="empty-state">暂未寻得相关篇目，不妨换个关键词再寻。</div>';
      return;
    }

    grid.innerHTML = filtered.map((p) => `
      <article class="post-card" data-post-id="${escHtml(p.id)}">
        <div class="post-meta">
          <span class="cat-stamp">${escHtml(p.category)}</span>
          <span>${escHtml(p.date)} · ${escHtml(p.readTime || '3 分钟')}</span>
        </div>
        <h3 class="post-title">${escHtml(p.title)}</h3>
        <p class="post-summary">${escHtml(p.summary)}</p>
        <div class="tag-row">${(p.tags || []).map((t) => `<span class="tag">#${escHtml(t)}</span>`).join('')}</div>
      </article>
    `).join('');

    grid.querySelectorAll('.post-card').forEach((card) => {
      card.addEventListener('click', () => {
        const post = getAllPosts().find((x) => x.id === card.dataset.postId);
        if (post) openReader(post, 'post');
      });
    });
  }

  function renderKnowledgeTabs() {
    const tabsWrap = document.getElementById('kbCatTabs');
    if (!tabsWrap) return;
    const docs = getAllKnowledge();
    const cats = ['全部', ...Array.from(new Set(docs.map((d) => d.category).filter(Boolean)))];
    if (!cats.includes(activeKbCat)) activeKbCat = '全部';

    tabsWrap.innerHTML = cats.map((cat) =>
      `<button class="tab${cat === activeKbCat ? ' active' : ''}" data-kb-cat="${escHtml(cat)}" type="button">${escHtml(cat)}</button>`
    ).join('');

    tabsWrap.querySelectorAll('.tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeKbCat = btn.dataset.kbCat;
        tabsWrap.querySelectorAll('.tab').forEach((x) => x.classList.remove('active'));
        btn.classList.add('active');
        renderKnowledge();
      });
    });
  }

  function renderKnowledge() {
    const grid = document.getElementById('kbGrid');
    if (!grid) return;
    const docs = getAllKnowledge();
    const countEl = document.getElementById('kbCountStat');
    if (countEl) countEl.textContent = docs.length;

    const q = kbSearchQuery.trim().toLowerCase();
    const filtered = docs.filter((d) => {
      const matchCat = activeKbCat === '全部' || d.category === activeKbCat;
      const matchQ = !q ||
        d.title.toLowerCase().includes(q) ||
        (d.summary || '').toLowerCase().includes(q) ||
        (d.category || '').toLowerCase().includes(q) ||
        (d.content || '').toLowerCase().includes(q) ||
        (d.tags || []).some((t) => t.toLowerCase().includes(q));
      return matchCat && matchQ;
    });

    if (!filtered.length) {
      grid.innerHTML = '<div class="empty-state">藏书阁暂未寻得匹配笔记，往仓库 knowledge/ 提交 .md 文件即可自动收录。</div>';
      return;
    }

    grid.innerHTML = filtered.map((d) => `
      <article class="kb-card" data-kb-id="${escHtml(d.id)}">
        <div class="post-meta">
          <span class="kb-stamp">${escHtml(d.category)}</span>
          <span>${escHtml(d.date)} · ${escHtml(d.readTime || '2 分钟')}</span>
        </div>
        <h3 class="post-title">${escHtml(d.title)}</h3>
        <p class="post-summary">${escHtml(d.summary)}</p>
        ${d.sourcePath ? `<div class="kb-path" title="${escHtml(d.sourcePath)}">${escHtml(d.sourcePath)}</div>` : ''}
        <div class="tag-row">${(d.tags || []).map((t) => `<span class="tag">#${escHtml(t)}</span>`).join('')}</div>
      </article>
    `).join('');

    grid.querySelectorAll('.kb-card').forEach((card) => {
      card.addEventListener('click', () => {
        const doc = getAllKnowledge().find((x) => x.id === card.dataset.kbId);
        if (doc) openReader(doc, 'kb');
      });
    });
  }

  function initKnowledge() {
    renderKnowledgeTabs();
    renderKnowledge();
    const searchEl = document.getElementById('kbSearch');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        kbSearchQuery = e.target.value;
        renderKnowledge();
      });
    }
  }

  function openReader(item, kind, skipHash) {
    const modal = document.getElementById('readerModal');
    const sourceBtn = document.getElementById('sourceLinkBtn');
    const prefix = kind === 'kb' ? '知识库 · ' : '';

    document.getElementById('readerTitle').textContent = item.title;
    document.getElementById('readerMeta').textContent = `${prefix}${item.category} · ${item.date} · 预计品读 ${item.readTime || '3 分钟'}`;
    document.getElementById('readerBody').innerHTML = renderMarkdown(item.content);
    document.getElementById('readerBody').scrollTop = 0;

    if (kind === 'kb' && item.sourcePath) {
      const encodedPath = item.sourcePath.split('/').map(encodeURIComponent).join('/');
      sourceBtn.href = REPO_BLOB_BASE + encodedPath;
      sourceBtn.hidden = false;
    } else {
      sourceBtn.hidden = true;
      sourceBtn.href = '#';
    }

    currentShareHash = `#${kind}=${encodeURIComponent(item.id)}`;
    if (!skipHash && window.location.hash !== currentShareHash) {
      history.replaceState(null, '', currentShareHash);
    }

    modal.classList.add('open');
    document.body.classList.add('modal-open');
  }

  function closeReader() {
    const modal = document.getElementById('readerModal');
    if (!modal.classList.contains('open')) return;
    modal.classList.remove('open');
    document.body.classList.remove('modal-open');
    if (window.location.hash.startsWith('#post=') || window.location.hash.startsWith('#kb=')) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  function handleHashRoute() {
    const hash = window.location.hash || '';
    if (hash.startsWith('#post=')) {
      const id = decodeURIComponent(hash.slice(6));
      const post = getAllPosts().find((p) => p.id === id);
      if (post) openReader(post, 'post', true);
    } else if (hash.startsWith('#kb=')) {
      const id = decodeURIComponent(hash.slice(4));
      const doc = getAllKnowledge().find((d) => d.id === id);
      if (doc) openReader(doc, 'kb', true);
    }
  }

  function renderGames() {
    const grid = document.getElementById('gameGrid');
    const stats = getGameStats();
    let totalPlays = 0;
    Object.values(stats).forEach((s) => { totalPlays += (s.plays || 0); });
    const playEl = document.getElementById('playCountStat');
    if (playEl) playEl.textContent = totalPlays;

    const list = GAMES.filter((g) => activeGameType === '全部' || g.type === activeGameType);
    grid.innerHTML = list.map((g) => {
      const st = stats[g.id] || {};
      let badgeText = '待入局';
      if (st.best !== null && st.best !== undefined) {
        badgeText = g.id === 'minesweeper' ? `${g.statLabel} ${st.best}s` : g.id === 'memory' ? `${g.statLabel} ${st.best}步` : `${g.statLabel} ${st.best}`;
      } else if (st.wins > 0) {
        badgeText = `胜 ${st.wins} 局`;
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

  function initScrollSpy() {
    const sections = ['blog', 'knowledge', 'games', 'projects']
      .map((id) => document.getElementById(id))
      .filter(Boolean);
    const navLinks = document.querySelectorAll('.nav-link, .mobile-nav-link');
    if (!sections.length || !navLinks.length) return;

    const setActive = (id) => {
      navLinks.forEach((link) => {
        link.classList.toggle('active', link.getAttribute('href') === `#${id}`);
      });
    };

    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length) setActive(visible[0].target.id);
      }, { rootMargin: '-25% 0px -55% 0px', threshold: [0.05, 0.25, 0.5] });
      sections.forEach((sec) => observer.observe(sec));
    }
  }

  function initKonami() {
    const seq = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
    let idx = 0;
    document.addEventListener('keydown', (e) => {
      if (e.key === seq[idx]) {
        idx++;
        if (idx === seq.length) {
          idx = 0;
          showToast('🎋 彩蛋触发！清风拂墨，itdonghaha 隐藏雅印已启');
        }
      } else {
        idx = 0;
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    updateGreeting();
    initTheme();
    initKonami();
    renderPosts();
    initKnowledge();
    renderGames();
    initScrollSpy();
    handleHashRoute();

    document.querySelectorAll('#catTabs .tab').forEach((t) => t.addEventListener('click', () => {
      document.querySelectorAll('#catTabs .tab').forEach((x) => x.classList.remove('active'));
      t.classList.add('active');
      activeCat = t.dataset.cat;
      renderPosts();
    }));

    document.querySelectorAll('#gameTabs .tab').forEach((t) => t.addEventListener('click', () => {
      document.querySelectorAll('#gameTabs .tab').forEach((x) => x.classList.remove('active'));
      t.classList.add('active');
      activeGameType = t.dataset.type;
      renderGames();
    }));

    document.getElementById('blogSearch').addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderPosts();
    });

    const rModal = document.getElementById('readerModal');
    document.getElementById('closeReaderBtn').addEventListener('click', closeReader);
    rModal.addEventListener('click', (e) => {
      if (e.target === rModal) closeReader();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeReader();
    });

    document.getElementById('copyLinkBtn').addEventListener('click', () => {
      const shareUrl = `${window.location.origin}${window.location.pathname}${currentShareHash}`;
      copyText(shareUrl, '已复制当前篇目链接');
    });

    document.getElementById('readerBody').addEventListener('click', (e) => {
      const btn = e.target.closest('.copy-code-btn');
      if (!btn) return;
      const codeEl = btn.closest('.code-block')?.querySelector('pre code');
      if (!codeEl) return;
      copyText(codeEl.textContent || '', '代码已复制到剪贴板');
    });

    window.addEventListener('hashchange', handleHashRoute);
  });
})();
