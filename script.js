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

  const BOOKMARK_KEY = 'donghaha_bookmarks_v1';
  const READ_KEY = 'donghaha_read_v1';
  const FONT_KEY = 'donghaha_reader_font';
  const BAMBOO_KEY = 'donghaha_bamboo_fx';
  const INTRO_SEEN_KEY = 'donghaha_intro_seen';

  const DAILY_SLIPS = [
    { text: '「写几行清净代码，存几卷排坑笔记，闲来落子两三盘。」', label: '卷首' },
    { text: '「山高月小，水落石出；排坑千行，终见澄明。」', label: '清悟' },
    { text: '「竹影扫阶尘不动，月穿潭底水无痕。」', label: '禅意' },
    { text: '「好代码如工笔留白，多一笔嫌累，少一笔失神。」', label: '匠心' },
    { text: '「纸上得来终觉浅，绝知此事要躬行。」', label: '笃行' },
    { text: '「闲敲棋子落灯花，半盏清茶对晚霞。」', label: '雅趣' },
    { text: '「架构贵在克制，如宣纸落墨，浓淡相宜。」', label: '墨道' },
    { text: '「每一次报错，都是系统递来的一纸批注。」', label: '排坑' },
    { text: '「千磨万击还坚劲，任尔东西南北风。」', label: '竹骨' },
    { text: '「且将新火试新茶，诗酒趁年华。」', label: '清欢' },
    { text: '「流水不争先，争的是滔滔不绝。」', label: '长流' },
    { text: '「纵使夜深灯暖，亦有一行代码替你守岁。」', label: '夜读' }
  ];

  let activeCat = '全部';
  let activeBlogTag = '';
  let activeKbCat = '全部';
  let activeKbTag = '';
  let activeGameType = '全部';
  let searchQuery = '';
  let kbSearchQuery = '';
  let currentShareHash = '';
  let currentReaderItem = null;
  let currentReaderKind = '';
  let currentSlipIndex = 0;
  let activeArchiveTab = 'timeline';
  let lastFocusedEl = null;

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

  function copyText(text, successMsg, onSuccess) {
    const done = () => {
      if (successMsg) showToast(successMsg);
      if (typeof onSuccess === 'function') onSuccess();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, successMsg, onSuccess));
    } else {
      fallbackCopy(text, successMsg, onSuccess);
    }
  }

  function fallbackCopy(text, successMsg, onSuccess) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      if (successMsg) showToast(successMsg);
      if (typeof onSuccess === 'function') onSuccess();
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

  function getBookmarks() {
    try {
      const parsed = JSON.parse(localStorage.getItem(BOOKMARK_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveBookmarks(list) {
    try { localStorage.setItem(BOOKMARK_KEY, JSON.stringify(list)); } catch (e) {}
    syncBookmarkBadge();
  }

  function isBookmarked(kind, id) {
    return getBookmarks().some((b) => b.kind === kind && b.id === id);
  }

  function toggleBookmark(kind, id) {
    const list = getBookmarks();
    const idx = list.findIndex((b) => b.kind === kind && b.id === id);
    if (idx >= 0) {
      list.splice(idx, 1);
      saveBookmarks(list);
      return false;
    }
    list.unshift({ kind, id, savedAt: Date.now() });
    saveBookmarks(list);
    return true;
  }

  function syncBookmarkBadge() {
    const badge = document.getElementById('dockBookmarkBadge');
    if (!badge) return;
    const count = getBookmarks().length;
    if (count > 0) {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }
  }

  function getReadSet() {
    try {
      const parsed = JSON.parse(localStorage.getItem(READ_KEY) || '[]');
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch (e) {
      return new Set();
    }
  }

  function markAsRead(kind, id) {
    const set = getReadSet();
    const key = `${kind}:${id}`;
    if (set.has(key)) return false;
    set.add(key);
    try { localStorage.setItem(READ_KEY, JSON.stringify(Array.from(set))); } catch (e) {}
    return true;
  }

  function getShichen(hour) {
    const names = ['子时', '丑时', '寅时', '卯时', '辰时', '巳时', '午时', '未时', '申时', '酉时', '戌时', '亥时'];
    return names[Math.floor(((hour + 1) % 24) / 2)];
  }

  function formatLunarDay(rawDay) {
    const n = parseInt(rawDay, 10);
    if (Number.isNaN(n) || n < 1 || n > 30) return rawDay;
    const digits = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
    if (n === 10) return '初十';
    if (n === 20) return '二十';
    if (n === 30) return '三十';
    if (n < 10) return `初${digits[n]}`;
    if (n < 20) return `十${digits[n - 10]}`;
    return `廿${digits[n - 20]}`;
  }

  function getLunarDateText(date) {
    try {
      const fmt = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { month: 'long', day: 'numeric' });
      const parts = fmt.formatToParts(date);
      let month = (parts.find((p) => p.type === 'month') || {}).value || '';
      const day = (parts.find((p) => p.type === 'day') || {}).value || '';
      if (!month || !day) return '';
      month = month
        .replace(/^十一月$/, '冬月')
        .replace(/^十二月$/, '腊月')
        .replace(/^一月$/, '正月');
      return `${month}${formatLunarDay(day)}`;
    } catch (e) {
      return '';
    }
  }

  function getTimeMood(hour) {
    if (hour >= 5 && hour < 11) return { short: '晨露微熹', greeting: '早安' };
    if (hour >= 11 && hour < 14) return { short: '午日清茗', greeting: '午安' };
    if (hour >= 14 && hour < 18) return { short: '竹影斜阳', greeting: '下午好' };
    if (hour >= 18 && hour < 22) return { short: '暮色四合', greeting: '晚上好' };
    return { short: '夜深灯暖', greeting: '静谧时分' };
  }

  function updateGreeting() {
    const now = new Date();
    const h = now.getHours();
    const mood = getTimeMood(h);
    const shichen = getShichen(h);
    const lunar = getLunarDateText(now);

    const el = document.getElementById('greetingPill');
    if (el) {
      const prefix = lunar ? `${lunar} · ${shichen} · ` : `${shichen} · `;
      el.textContent = `${prefix}${mood.short} · ${mood.greeting}，欢迎来访 donghaha.online`;
    }

    const introPoetic = document.getElementById('introPoetic');
    if (introPoetic) {
      introPoetic.textContent = `${mood.short} · 展卷候君`;
    }
  }

  function initDailySlip() {
    const textEl = document.getElementById('dailySlipText');
    const labelEl = document.getElementById('dailySlipLabel');
    const nextBtn = document.getElementById('nextSlipBtn');
    const copyBtn = document.getElementById('copySlipBtn');
    if (!textEl || !labelEl) return;

    const applySlip = (idx, animate) => {
      const slip = DAILY_SLIPS[idx % DAILY_SLIPS.length];
      if (animate) {
        textEl.classList.add('is-switching');
        setTimeout(() => {
          textEl.textContent = slip.text;
          labelEl.textContent = `今日雅签 · ${slip.label}`;
          textEl.classList.remove('is-switching');
        }, 170);
      } else {
        textEl.textContent = slip.text;
        labelEl.textContent = `今日雅签 · ${slip.label}`;
      }
    };

    applySlip(currentSlipIndex, false);

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        currentSlipIndex = (currentSlipIndex + 1) % DAILY_SLIPS.length;
        applySlip(currentSlipIndex, true);
      });
    }
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        const slip = DAILY_SLIPS[currentSlipIndex % DAILY_SLIPS.length];
        copyText(`${slip.text} —— 墨韵小筑 donghaha.online`, '雅句已拓印至剪贴板');
      });
    }
  }

  function highlightCode(raw, lang) {
    const text = String(raw || '');
    const l = String(lang || '').toLowerCase();

    if (l === 'markdown' || l === 'md') {
      return text.split('\n').map((line) => {
        if (/^---+$/.test(line.trim())) return `<span class="tok-com">${escHtml(line)}</span>`;
        if (/^#{1,6}\s/.test(line)) return `<span class="tok-kw">${escHtml(line)}</span>`;
        const kv = line.match(/^([A-Za-z0-9_-]+)(:)(.*)$/);
        if (kv) return `<span class="tok-key">${escHtml(kv[1])}</span>${escHtml(kv[2])}<span class="tok-str">${escHtml(kv[3])}</span>`;
        return escHtml(line);
      }).join('\n');
    }

    const tokenRe = /(\/\*[\s\S]*?\*\/|\/\/[^\n]*|#[^\n]*)|('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`)|(\s|^)(--?[A-Za-z][A-Za-z0-9_-]*)|\b(const|let|var|function|return|if|else|elif|for|while|switch|case|break|continue|import|from|export|default|async|await|try|catch|finally|class|new|true|false|null|undefined|def|in|not|and|or|with|as|git|node|npm|npx|curl|echo|cd|ls|cat|sudo|ipconfig|route|netstat|Select-String)\b|\b(\d+(?:\.\d+)?)\b/g;

    let out = '';
    let lastIdx = 0;
    let match;
    while ((match = tokenRe.exec(text)) !== null) {
      if (match.index > lastIdx) {
        out += escHtml(text.slice(lastIdx, match.index));
      }
      if (match[1]) {
        const tok = match[1];
        if (tok.startsWith('//') && match.index > 0 && text[match.index - 1] === ':') {
          out += escHtml('//');
          tokenRe.lastIndex = match.index + 2;
          lastIdx = tokenRe.lastIndex;
          continue;
        }
        if (tok.startsWith('#') && ((match.index > 0 && !/\s/.test(text[match.index - 1])) || /^#[0-9a-fA-F]{3,8}\b/.test(tok))) {
          out += '#';
          tokenRe.lastIndex = match.index + 1;
          lastIdx = tokenRe.lastIndex;
          continue;
        }
        out += `<span class="tok-com">${escHtml(tok)}</span>`;
      } else if (match[2]) {
        out += `<span class="tok-str">${escHtml(match[2])}</span>`;
      } else if (match[4]) {
        out += `${escHtml(match[3] || '')}<span class="tok-flag">${escHtml(match[4])}</span>`;
      } else if (match[5]) {
        out += `<span class="tok-kw">${escHtml(match[5])}</span>`;
      } else if (match[6]) {
        out += `<span class="tok-num">${escHtml(match[6])}</span>`;
      }
      lastIdx = tokenRe.lastIndex;
    }
    if (lastIdx < text.length) {
      out += escHtml(text.slice(lastIdx));
    }
    return out;
  }

  function renderInline(raw) {
    const codeTokens = [];
    const withTokens = String(raw || '').replace(/`([^`]+)`/g, (_, code) => {
      const idx = codeTokens.length;
      codeTokens.push(`<code>${escHtml(code)}</code>`);
      return `\u0000CODE${idx}\u0000`;
    });

    const out = escHtml(withTokens)
      .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, src) => `<img src="${sanitizeUrl(src)}" alt="${alt}" loading="lazy">`)
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => `<a href="${sanitizeUrl(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`)
      .replace(/~~([^~]+)~~/g, '<del>$1</del>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');

    return out.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeTokens[Number(idx)] || '');
  }

  function stripInlineMd(raw) {
    return String(raw || '')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*_~]/g, '')
      .trim();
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
    const headings = [];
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
        const rawCode = codeLines.join('\n');
        html += `<div class="code-block"><div class="code-head"><span>${escHtml(lang)}</span><button class="copy-code-btn" type="button">复制代码</button></div><pre><code>${highlightCode(rawCode, lang)}</code></pre></div>`;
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
        const id = `reader-sec-${headings.length}`;
        headings.push({ id, level, text: stripInlineMd(heading[2]) });
        html += `<h${level} id="${id}">${renderInline(heading[2])}</h${level}>`;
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

      const task = trimmed.match(/^[-*]\s+\[([ xX])\]\s+(.+)$/);
      if (task) {
        if (inOl) { html += '</ol>'; inOl = false; }
        if (!inUl) { html += '<ul>'; inUl = true; }
        const checked = task[1].toLowerCase() === 'x';
        html += `<li class="task-item"><span class="task-box${checked ? ' checked' : ''}" aria-hidden="true">${checked ? '✓' : ''}</span><span>${renderInline(task[2])}</span></li>`;
        continue;
      }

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
    return { html, headings };
  }

  function renderBlogTabs() {
    const tabsWrap = document.getElementById('catTabs');
    if (!tabsWrap) return;
    const all = getAllPosts();
    const counts = { '全部': all.length };
    all.forEach((p) => {
      if (p.category) counts[p.category] = (counts[p.category] || 0) + 1;
    });
    const baseOrder = ['全部', '技术开发', '游戏制作', '折腾日记'];
    const extras = Array.from(new Set(all.map((p) => p.category).filter((c) => c && !baseOrder.includes(c))));
    const cats = [...baseOrder.filter((c) => c === '全部' || counts[c] > 0), ...extras];
    if (!cats.includes(activeCat)) activeCat = '全部';

    tabsWrap.innerHTML = cats.map((cat) =>
      `<button class="tab${cat === activeCat ? ' active' : ''}" data-cat="${escHtml(cat)}" type="button">${escHtml(cat)}<span class="tab-count">${counts[cat] || 0}</span></button>`
    ).join('');

    tabsWrap.querySelectorAll('.tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCat = btn.dataset.cat;
        tabsWrap.querySelectorAll('.tab').forEach((x) => x.classList.remove('active'));
        btn.classList.add('active');
        renderPosts();
      });
    });
  }

  function renderFilterBar(elId, config) {
    const bar = document.getElementById(elId);
    if (!bar) return;
    const chips = [];
    if (config.cat && config.cat !== '全部') {
      chips.push(`<span class="filter-chip${config.celadon ? ' filter-chip-celadon' : ''}">分类：${escHtml(config.cat)}</span>`);
    }
    if (config.tag) {
      chips.push(`<span class="filter-chip${config.celadon ? ' filter-chip-celadon' : ''}">标签：#${escHtml(config.tag)}</span>`);
    }
    if (config.query) {
      chips.push(`<span class="filter-chip${config.celadon ? ' filter-chip-celadon' : ''}">关键词：「${escHtml(config.query)}」</span>`);
    }
    if (!chips.length) {
      bar.hidden = true;
      bar.innerHTML = '';
      return;
    }
    bar.hidden = false;
    bar.innerHTML = `
      <span>共寻得 <strong>${config.count}</strong> 篇</span>
      ${chips.join('')}
      <button class="filter-clear" type="button">清除筛选</button>
    `;
    bar.querySelector('.filter-clear').addEventListener('click', config.onClear);
  }

  function bindCardInteractions(container, selector, idAttr, kind, finder, onTagClick) {
    container.querySelectorAll(selector).forEach((card) => {
      const open = () => {
        const item = finder(card.dataset[idAttr]);
        if (item) openReader(item, kind);
      };
      card.addEventListener('click', open);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
      card.querySelectorAll('.tag-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          onTagClick(btn.dataset.tag);
        });
      });
    });
  }

  function renderPosts() {
    const grid = document.getElementById('blogGrid');
    if (!grid) return;
    const all = getAllPosts();
    const readSet = getReadSet();
    const countEl = document.getElementById('postCountStat');
    if (countEl) countEl.textContent = all.length;

    const q = searchQuery.trim().toLowerCase();
    const filtered = all.filter((p) => {
      const matchCat = activeCat === '全部' || p.category === activeCat;
      const matchTag = !activeBlogTag || (p.tags || []).includes(activeBlogTag);
      const matchQ = !q ||
        p.title.toLowerCase().includes(q) ||
        (p.summary || '').toLowerCase().includes(q) ||
        (p.content || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.tags || []).some((t) => t.toLowerCase().includes(q));
      return matchCat && matchTag && matchQ;
    });

    renderFilterBar('blogFilterBar', {
      cat: activeCat,
      tag: activeBlogTag,
      query: searchQuery.trim(),
      count: filtered.length,
      celadon: false,
      onClear: () => {
        activeCat = '全部';
        activeBlogTag = '';
        searchQuery = '';
        const input = document.getElementById('blogSearch');
        if (input) input.value = '';
        renderBlogTabs();
        renderPosts();
      }
    });

    if (!filtered.length) {
      grid.innerHTML = '<div class="empty-state">暂未寻得相关篇目，不妨换个关键词或清除筛选再寻。</div>';
      return;
    }

    grid.innerHTML = filtered.map((p) => {
      const isRead = readSet.has(`post:${p.id}`);
      return `
        <article class="post-card" data-post-id="${escHtml(p.id)}" tabindex="0" role="button" aria-label="阅读随笔：${escHtml(p.title)}">
          <div class="post-meta">
            <span class="cat-stamp">${escHtml(p.category)}</span>
            <span class="post-meta-right">
              ${isRead ? '<span class="read-badge">已阅</span>' : ''}
              <span>${escHtml(p.date)} · ${escHtml(p.readTime || '3 分钟')}</span>
            </span>
          </div>
          <h3 class="post-title">${escHtml(p.title)}</h3>
          <p class="post-summary">${escHtml(p.summary)}</p>
          <div class="tag-row">${(p.tags || []).map((t) => `<button class="tag tag-btn" type="button" data-tag="${escHtml(t)}">#${escHtml(t)}</button>`).join('')}</div>
        </article>
      `;
    }).join('');

    bindCardInteractions(
      grid,
      '.post-card',
      'postId',
      'post',
      (id) => getAllPosts().find((x) => x.id === id),
      (tag) => {
        activeBlogTag = activeBlogTag === tag ? '' : tag;
        renderPosts();
      }
    );
  }

  function renderKnowledgeTabs() {
    const tabsWrap = document.getElementById('kbCatTabs');
    if (!tabsWrap) return;
    const docs = getAllKnowledge();
    const counts = { '全部': docs.length };
    docs.forEach((d) => {
      if (d.category) counts[d.category] = (counts[d.category] || 0) + 1;
    });
    const cats = ['全部', ...Array.from(new Set(docs.map((d) => d.category).filter(Boolean)))];
    if (!cats.includes(activeKbCat)) activeKbCat = '全部';

    tabsWrap.innerHTML = cats.map((cat) =>
      `<button class="tab${cat === activeKbCat ? ' active' : ''}" data-kb-cat="${escHtml(cat)}" type="button">${escHtml(cat)}<span class="tab-count">${counts[cat] || 0}</span></button>`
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
    const readSet = getReadSet();
    const countEl = document.getElementById('kbCountStat');
    if (countEl) countEl.textContent = docs.length;

    const q = kbSearchQuery.trim().toLowerCase();
    const filtered = docs.filter((d) => {
      const matchCat = activeKbCat === '全部' || d.category === activeKbCat;
      const matchTag = !activeKbTag || (d.tags || []).includes(activeKbTag);
      const matchQ = !q ||
        d.title.toLowerCase().includes(q) ||
        (d.summary || '').toLowerCase().includes(q) ||
        (d.category || '').toLowerCase().includes(q) ||
        (d.content || '').toLowerCase().includes(q) ||
        (d.tags || []).some((t) => t.toLowerCase().includes(q));
      return matchCat && matchTag && matchQ;
    });

    renderFilterBar('kbFilterBar', {
      cat: activeKbCat,
      tag: activeKbTag,
      query: kbSearchQuery.trim(),
      count: filtered.length,
      celadon: true,
      onClear: () => {
        activeKbCat = '全部';
        activeKbTag = '';
        kbSearchQuery = '';
        const input = document.getElementById('kbSearch');
        if (input) input.value = '';
        renderKnowledgeTabs();
        renderKnowledge();
      }
    });

    if (!filtered.length) {
      grid.innerHTML = '<div class="empty-state">藏书阁暂未寻得匹配笔记，往仓库 knowledge/ 提交 .md 文件即可自动收录。</div>';
      return;
    }

    grid.innerHTML = filtered.map((d) => {
      const isRead = readSet.has(`kb:${d.id}`);
      return `
        <article class="kb-card" data-kb-id="${escHtml(d.id)}" tabindex="0" role="button" aria-label="阅读知识库笔记：${escHtml(d.title)}">
          <div class="post-meta">
            <span class="kb-stamp">${escHtml(d.category)}</span>
            <span class="post-meta-right">
              ${isRead ? '<span class="read-badge">已阅</span>' : ''}
              <span>${escHtml(d.date)} · ${escHtml(d.readTime || '2 分钟')}</span>
            </span>
          </div>
          <h3 class="post-title">${escHtml(d.title)}</h3>
          <p class="post-summary">${escHtml(d.summary)}</p>
          ${d.sourcePath ? `<div class="kb-path" title="${escHtml(d.sourcePath)}">${escHtml(d.sourcePath)}</div>` : ''}
          <div class="tag-row">${(d.tags || []).map((t) => `<button class="tag tag-btn" type="button" data-tag="${escHtml(t)}">#${escHtml(t)}</button>`).join('')}</div>
        </article>
      `;
    }).join('');

    bindCardInteractions(
      grid,
      '.kb-card',
      'kbId',
      'kb',
      (id) => getAllKnowledge().find((x) => x.id === id),
      (tag) => {
        activeKbTag = activeKbTag === tag ? '' : tag;
        renderKnowledge();
      }
    );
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

  function getReaderScrollContainer() {
    const layout = document.getElementById('readerLayout');
    const dialog = document.getElementById('readerDialog');
    if (window.matchMedia('(max-width: 640px)').matches && layout) return layout;
    return dialog;
  }

  function updateReaderScrollProgress() {
    const bar = document.getElementById('readerProgressBar');
    const scroller = getReaderScrollContainer();
    if (!bar || !scroller) return;
    const max = scroller.scrollHeight - scroller.clientHeight;
    const pct = max > 0 ? Math.min(100, Math.max(0, (scroller.scrollTop / max) * 100)) : 100;
    bar.style.width = `${pct.toFixed(1)}%`;

    const tocLinks = document.querySelectorAll('#readerTocList .reader-toc-link');
    if (!tocLinks.length) return;
    const headings = Array.from(document.querySelectorAll('#readerBody h1, #readerBody h2, #readerBody h3, #readerBody h4'));
    if (!headings.length) return;
    const containerTop = scroller.getBoundingClientRect().top;
    let activeId = headings[0].id;
    for (let i = 0; i < headings.length; i++) {
      if (headings[i].getBoundingClientRect().top - containerTop <= 130) {
        activeId = headings[i].id;
      }
    }
    tocLinks.forEach((link) => {
      link.classList.toggle('active', link.getAttribute('href') === `#${activeId}`);
    });
  }

  function syncReaderBookmarkBtn() {
    const btn = document.getElementById('bookmarkBtn');
    if (!btn || !currentReaderItem) return;
    const saved = isBookmarked(currentReaderKind, currentReaderItem.id);
    btn.classList.toggle('is-saved', saved);
    btn.setAttribute('aria-pressed', saved ? 'true' : 'false');
    btn.textContent = saved ? '★ 已藏' : '☆ 墨签';
  }

  function applyReaderFont(size) {
    const body = document.getElementById('readerBody');
    const valid = ['sm', 'md', 'lg'].includes(size) ? size : 'md';
    if (body) body.setAttribute('data-font', valid);
    document.querySelectorAll('.font-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.font === valid);
    });
    try { localStorage.setItem(FONT_KEY, valid); } catch (e) {}
  }

  function renderReaderToc(headings) {
    const dialog = document.getElementById('readerDialog');
    const tocAside = document.getElementById('readerToc');
    const tocList = document.getElementById('readerTocList');
    const mobileToc = document.getElementById('readerMobileToc');
    const tocToggle = document.getElementById('tocToggleBtn');
    const hasToc = headings.length >= 2;

    if (dialog) dialog.classList.toggle('has-toc', hasToc);
    if (tocAside) tocAside.hidden = !hasToc;
    if (tocToggle) tocToggle.hidden = !hasToc;
    if (mobileToc) {
      mobileToc.hidden = true;
      mobileToc.innerHTML = '';
    }

    if (!hasToc) {
      if (tocList) tocList.innerHTML = '';
      return;
    }

    const itemsHtml = headings.map((h, idx) =>
      `<li><a class="reader-toc-link lvl-${h.level}${idx === 0 ? ' active' : ''}" href="#${h.id}" data-target="${h.id}">${escHtml(h.text)}</a></li>`
    ).join('');

    if (tocList) tocList.innerHTML = itemsHtml;
    if (mobileToc) {
      mobileToc.innerHTML = `<div class="reader-toc-title">卷目导览</div><ol class="reader-toc-list">${itemsHtml}</ol>`;
    }

    const bindTocJump = (root) => {
      if (!root) return;
      root.querySelectorAll('.reader-toc-link').forEach((link) => {
        link.addEventListener('click', (e) => {
          e.preventDefault();
          const target = document.getElementById(link.dataset.target);
          if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
          if (root === mobileToc) mobileToc.hidden = true;
        });
      });
    };
    bindTocJump(tocList);
    bindTocJump(mobileToc);
  }

  function renderReaderFooter(item, kind) {
    const tagsWrap = document.getElementById('readerTags');
    const navWrap = document.getElementById('readerNav');
    if (tagsWrap) {
      tagsWrap.innerHTML = (item.tags || []).map((t) =>
        `<button class="tag tag-btn" type="button" data-tag="${escHtml(t)}">#${escHtml(t)}</button>`
      ).join('');
      tagsWrap.querySelectorAll('.tag-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tag = btn.dataset.tag;
          closeReader();
          if (kind === 'kb') {
            activeKbTag = tag;
            activeKbCat = '全部';
            renderKnowledgeTabs();
            renderKnowledge();
            document.getElementById('knowledge')?.scrollIntoView({ behavior: 'smooth' });
          } else {
            activeBlogTag = tag;
            activeCat = '全部';
            renderBlogTabs();
            renderPosts();
            document.getElementById('blog')?.scrollIntoView({ behavior: 'smooth' });
          }
        });
      });
    }

    if (navWrap) {
      const list = kind === 'kb' ? getAllKnowledge() : getAllPosts();
      const idx = list.findIndex((x) => x.id === item.id);
      const prev = idx > 0 ? list[idx - 1] : null;
      const next = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
      let html = '';
      if (prev) {
        html += `<button class="reader-nav-btn prev" type="button" data-nav-id="${escHtml(prev.id)}"><span class="reader-nav-dir">← 上一篇</span><span class="reader-nav-title">${escHtml(prev.title)}</span></button>`;
      } else {
        html += '<div></div>';
      }
      if (next) {
        html += `<button class="reader-nav-btn next" type="button" data-nav-id="${escHtml(next.id)}"><span class="reader-nav-dir">下一篇 →</span><span class="reader-nav-title">${escHtml(next.title)}</span></button>`;
      }
      navWrap.innerHTML = (prev || next) ? html : '';
      navWrap.querySelectorAll('.reader-nav-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = list.find((x) => x.id === btn.dataset.navId);
          if (target) openReader(target, kind);
        });
      });
    }
  }

  function syncModalBodyLock() {
    const anyOpen = Boolean(document.querySelector('.modal-backdrop.open'));
    document.body.classList.toggle('modal-open', anyOpen);
  }

  function openReader(item, kind, skipHash) {
    const modal = document.getElementById('readerModal');
    const sourceBtn = document.getElementById('sourceLinkBtn');
    const prefix = kind === 'kb' ? '知识库 · ' : '';

    if (!modal.classList.contains('open')) {
      const active = document.activeElement;
      lastFocusedEl = (active && !active.closest?.('.modal-backdrop')) ? active : null;
    }

    currentReaderItem = item;
    currentReaderKind = kind;

    const parsed = renderMarkdown(item.content);
    const charCount = String(item.content || '').replace(/\s+/g, '').length;

    document.getElementById('readerTitle').textContent = item.title;
    document.getElementById('readerMeta').textContent = `${prefix}${item.category} · ${item.date} · 约 ${charCount} 字 · 预计品读 ${item.readTime || '3 分钟'}`;
    document.getElementById('readerBody').innerHTML = parsed.html;

    renderReaderToc(parsed.headings);
    renderReaderFooter(item, kind);
    syncReaderBookmarkBtn();

    const dialog = document.getElementById('readerDialog');
    const layout = document.getElementById('readerLayout');
    if (dialog) dialog.scrollTop = 0;
    if (layout) layout.scrollTop = 0;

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
    syncModalBodyLock();
    requestAnimationFrame(updateReaderScrollProgress);

    if (markAsRead(kind, item.id)) {
      if (kind === 'kb') renderKnowledge();
      else renderPosts();
    }
  }

  function closeReader() {
    const modal = document.getElementById('readerModal');
    if (!modal || !modal.classList.contains('open')) return;
    modal.classList.remove('open');
    syncModalBodyLock();
    if (window.location.hash.startsWith('#post=') || window.location.hash.startsWith('#kb=')) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      try { lastFocusedEl.focus({ preventScroll: true }); } catch (e) {}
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

  function syncThemeMeta(theme) {
    const meta = document.getElementById('themeColorMeta');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#141618' : '#f4efe6');
  }

  function applyTheme(next) {
    const theme = next === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
    syncThemeMeta(theme);
    const btn = document.getElementById('themeBtn');
    if (btn) btn.textContent = theme === 'dark' ? '☀️ 宣纸日读' : '🌙 松烟夜读';
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme');
    const next = cur === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    showToast(next === 'dark' ? '🌙 已切换至「松烟夜读」' : '☀️ 已切换至「宣纸日读」');
  }

  function initTheme() {
    let saved = document.documentElement.getAttribute('data-theme');
    if (!saved) {
      try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
      if (!saved && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        saved = 'dark';
      }
    }
    applyTheme(saved || 'light');
    const btn = document.getElementById('themeBtn');
    if (btn) btn.addEventListener('click', toggleTheme);
  }

  /* ========================================================================
     Xuan-Paper Split-Curtain Opening Intro (展卷入筑)
     ======================================================================== */
  let introAutoTimer = null;
  let introCleanupTimer = null;
  let introActive = false;

  function dismissIntro() {
    const el = document.getElementById('inkIntro');
    if (!el || !introActive) return;
    introActive = false;
    clearTimeout(introAutoTimer);
    clearTimeout(introCleanupTimer);

    try { sessionStorage.setItem(INTRO_SEEN_KEY, '1'); } catch (e) {}

    el.classList.add('is-leaving');
    document.documentElement.classList.remove('intro-active');
    document.documentElement.classList.add('intro-reveal');

    introCleanupTimer = setTimeout(() => {
      el.classList.remove('is-playing', 'is-animating', 'is-leaving', 'is-preparing');
    }, 980);
  }

  function startIntroSequence(durationMs) {
    const el = document.getElementById('inkIntro');
    if (!el) return;
    clearTimeout(introAutoTimer);
    clearTimeout(introCleanupTimer);
    introActive = true;
    document.documentElement.classList.remove('intro-reveal');
    el.classList.remove('is-leaving', 'is-animating');
    el.classList.add('is-playing');
    void el.offsetWidth;
    el.classList.add('is-animating');

    introAutoTimer = setTimeout(() => {
      dismissIntro();
    }, durationMs);
  }

  function replayIntro() {
    if (introActive) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      showToast('当前系统已开启「减少动态效果」，已跳过开场动画');
      return;
    }
    const el = document.getElementById('inkIntro');
    if (!el) return;
    closeReader();
    closeCmd();
    closeArchive();
    updateGreeting();
    clearTimeout(introAutoTimer);
    clearTimeout(introCleanupTimer);
    introActive = true;

    el.classList.remove('is-leaving', 'is-animating', 'is-playing');
    el.classList.add('is-preparing');
    void el.offsetWidth;

    document.documentElement.classList.add('intro-active');
    el.classList.remove('is-preparing');
    el.classList.add('is-playing');

    introAutoTimer = setTimeout(() => {
      if (introActive) startIntroSequence(1740);
    }, 180);
  }

  function initIntro() {
    const el = document.getElementById('inkIntro');
    if (!el) return;
    const skipBtn = document.getElementById('introSkipBtn');

    if (skipBtn) {
      skipBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        dismissIntro();
      });
    }
    el.addEventListener('click', () => dismissIntro());

    if (document.documentElement.classList.contains('intro-active')) {
      requestAnimationFrame(() => startIntroSequence(1720));
    }
  }

  /* ========================================================================
     Global Command Palette (寻墨 · ⌘K)
     ======================================================================== */
  let cmdFlatItems = [];
  let cmdActiveIndex = 0;

  function highlightMatch(text, q) {
    const safe = escHtml(text);
    if (!q) return safe;
    const escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return safe.replace(new RegExp(`(${escapedQ})`, 'gi'), '<mark class="hl">$1</mark>');
  }

  function buildSnippet(content, summary, q) {
    const raw = String(content || '').replace(/```[\s\S]*?```/g, ' ').replace(/[#*`>_~|]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!q) return summary || raw.slice(0, 72);
    const idx = raw.toLowerCase().indexOf(q.toLowerCase());
    if (idx < 0) return summary || raw.slice(0, 72);
    const start = Math.max(0, idx - 20);
    const end = Math.min(raw.length, idx + q.length + 44);
    return `${start > 0 ? '…' : ''}${raw.slice(start, end)}${end < raw.length ? '…' : ''}`;
  }

  function getProjectsList() {
    return Array.from(document.querySelectorAll('#projects .proj-card')).map((el) => ({
      title: el.querySelector('h3')?.textContent?.trim() || '',
      desc: el.querySelector('p')?.textContent?.trim() || '',
      href: el.getAttribute('href') || '#'
    }));
  }

  function renderCmdResults(query) {
    const wrap = document.getElementById('cmdResults');
    const countEl = document.getElementById('cmdCount');
    if (!wrap) return;

    const q = String(query || '').trim();
    const ql = q.toLowerCase();
    const groups = [];
    cmdFlatItems = [];

    if (!q) {
      const bmItems = getBookmarks()
        .map((b) => {
          const item = b.kind === 'kb'
            ? getAllKnowledge().find((x) => x.id === b.id)
            : getAllPosts().find((x) => x.id === b.id);
          if (!item) return null;
          return {
            title: item.title,
            sub: `${b.kind === 'kb' ? '藏书阁' : '文墨随笔'} · ${item.category} · ${item.date}`,
            tag: '墨签',
            tagClass: b.kind === 'kb' ? 'kb' : 'post',
            run: () => openReader(item, b.kind)
          };
        })
        .filter(Boolean)
        .slice(0, 4);
      if (bmItems.length) groups.push({ title: '已藏墨签', items: bmItems });
    }

    const postItems = getAllPosts()
      .filter((p) => !ql ||
        p.title.toLowerCase().includes(ql) ||
        (p.summary || '').toLowerCase().includes(ql) ||
        (p.content || '').toLowerCase().includes(ql) ||
        (p.category || '').toLowerCase().includes(ql) ||
        (p.tags || []).some((t) => t.toLowerCase().includes(ql))
      )
      .map((p) => ({
        title: p.title,
        sub: buildSnippet(p.content, p.summary, q),
        tag: p.category || '随笔',
        tagClass: 'post',
        run: () => openReader(p, 'post')
      }));
    if (postItems.length) groups.push({ title: '文墨随笔', items: postItems });

    const kbItems = getAllKnowledge()
      .filter((d) => !ql ||
        d.title.toLowerCase().includes(ql) ||
        (d.summary || '').toLowerCase().includes(ql) ||
        (d.content || '').toLowerCase().includes(ql) ||
        (d.category || '').toLowerCase().includes(ql) ||
        (d.sourcePath || '').toLowerCase().includes(ql) ||
        (d.tags || []).some((t) => t.toLowerCase().includes(ql))
      )
      .map((d) => ({
        title: d.title,
        sub: buildSnippet(d.content, d.summary, q),
        tag: d.category || '知识库',
        tagClass: 'kb',
        run: () => openReader(d, 'kb')
      }));
    if (kbItems.length) groups.push({ title: '藏书阁 · 知识库', items: kbItems });

    const projItems = getProjectsList()
      .filter((p) => !ql || p.title.toLowerCase().includes(ql) || p.desc.toLowerCase().includes(ql))
      .map((p) => ({
        title: p.title,
        sub: p.desc,
        tag: '造物录 ↗',
        tagClass: '',
        run: () => window.open(p.href, '_blank', 'noopener,noreferrer')
      }));
    if (projItems.length) groups.push({ title: '造物录 · 开源仓库', items: projItems });

    const actions = [
      { title: '切换宣纸日读 / 松烟夜读', sub: '即时切换浅色宣纸与暗夜松烟主题', kw: 'theme dark light 主题 夜间 暗色', tag: '指令', run: () => toggleTheme() },
      { title: '重览开场展卷动画', sub: '再次欣赏宣纸双扉水墨开场过场', kw: 'intro 动画 开场 展卷', tag: '雅趣', run: () => replayIntro() },
      { title: '打开时光卷轴与书签夹', sub: '按时间线一览全部随笔、知识库与词云索引', kw: 'archive timeline 归档 书签 墨签 标签', tag: '卷轴', run: () => openArchive('timeline') },
      { title: '开关「清风竹影」飘叶氛围', sub: '切换页面两侧轻柔墨竹飘叶动态效果', kw: 'bamboo 竹叶 飘叶 特效', tag: '氛围', run: () => toggleBambooFx() },
      { title: '开局「墨韵富甲」在线联机大富翁', sub: '支持 2~4 人 P2P 房号联机、单机人机与同屏轮流', kw: 'monopoly 大富翁 富甲 联机 多人 商道', tag: '联机', run: () => { window.location.href = 'multiplayer/monopoly/'; } },
      { title: '前往游艺清欢 · 在线小游戏', sub: '跳转至八款纯前端小游戏雅集入口', kw: 'games 小游戏 围棋 五子棋 2048 扫雷', tag: '跳转', run: () => document.getElementById('games')?.scrollIntoView({ behavior: 'smooth' }) },
      { title: '返回卷首顶部', sub: '平滑滚动回到主页顶端', kw: 'top 顶部 回到顶部', tag: '跳转', run: () => window.scrollTo({ top: 0, behavior: 'smooth' }) }
    ].filter((a) => !ql || a.title.toLowerCase().includes(ql) || a.sub.toLowerCase().includes(ql) || a.kw.toLowerCase().includes(ql));
    if (actions.length) groups.push({ title: '快捷指令', items: actions });

    if (!groups.length) {
      wrap.innerHTML = '<div class="cmd-empty">墨海茫茫，未寻得与「' + escHtml(q) + '」相契之篇目或指令。</div>';
      if (countEl) countEl.textContent = '0 项结果';
      return;
    }

    let html = '';
    groups.forEach((g) => {
      html += `<div class="cmd-group-title">${escHtml(g.title)}</div>`;
      g.items.forEach((item) => {
        const idx = cmdFlatItems.length;
        cmdFlatItems.push(item);
        html += `
          <button class="cmd-item${idx === 0 ? ' active' : ''}" type="button" role="option" data-cmd-idx="${idx}">
            <div class="cmd-item-main">
              <div class="cmd-item-title">${highlightMatch(item.title, q)}</div>
              <div class="cmd-item-sub">${highlightMatch(item.sub, q)}</div>
            </div>
            <span class="cmd-item-tag ${item.tagClass || ''}">${escHtml(item.tag)}</span>
          </button>
        `;
      });
    });

    cmdActiveIndex = 0;
    wrap.innerHTML = html;
    if (countEl) countEl.textContent = `共 ${cmdFlatItems.length} 项`;

    wrap.querySelectorAll('.cmd-item').forEach((btn) => {
      btn.addEventListener('mouseenter', () => setCmdActive(Number(btn.dataset.cmdIdx), false));
      btn.addEventListener('click', () => executeCmdItem(Number(btn.dataset.cmdIdx)));
    });
  }

  function setCmdActive(index, scrollIntoView) {
    if (!cmdFlatItems.length) return;
    cmdActiveIndex = (index + cmdFlatItems.length) % cmdFlatItems.length;
    const items = document.querySelectorAll('#cmdResults .cmd-item');
    items.forEach((el, idx) => {
      el.classList.toggle('active', idx === cmdActiveIndex);
    });
    if (scrollIntoView && items[cmdActiveIndex]) {
      items[cmdActiveIndex].scrollIntoView({ block: 'nearest' });
    }
  }

  function executeCmdItem(index) {
    const item = cmdFlatItems[index];
    if (!item) return;
    closeCmd();
    item.run();
  }

  function openCmd() {
    const modal = document.getElementById('cmdModal');
    const input = document.getElementById('cmdInput');
    if (!modal) return;
    closeArchive();
    modal.classList.add('open');
    syncModalBodyLock();
    if (input) {
      input.value = '';
      renderCmdResults('');
      setTimeout(() => input.focus(), 40);
    }
  }

  function closeCmd() {
    const modal = document.getElementById('cmdModal');
    if (!modal || !modal.classList.contains('open')) return;
    modal.classList.remove('open');
    syncModalBodyLock();
  }

  function initCommandPalette() {
    const modal = document.getElementById('cmdModal');
    const input = document.getElementById('cmdInput');
    if (!modal || !input) return;

    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeCmd();
    });

    input.addEventListener('input', (e) => renderCmdResults(e.target.value));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setCmdActive(cmdActiveIndex + 1, true);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setCmdActive(cmdActiveIndex - 1, true);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        executeCmdItem(cmdActiveIndex);
      }
    });
  }

  /* ========================================================================
     Chronological Archive, Bookmarks & Tags Drawer (时光卷轴)
     ======================================================================== */
  function renderArchiveContent() {
    const body = document.getElementById('archiveBody');
    const summaryEl = document.getElementById('archiveSummary');
    if (!body) return;

    const posts = getAllPosts().map((p) => ({ ...p, kind: 'post' }));
    const kbs = getAllKnowledge().map((d) => ({ ...d, kind: 'kb' }));
    const all = [...posts, ...kbs].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const readSet = getReadSet();
    const bookmarks = getBookmarks();

    const totalChars = all.reduce((sum, item) => sum + String(item.content || '').replace(/\s+/g, '').length, 0);
    const totalK = totalChars >= 1000 ? `${(totalChars / 1000).toFixed(1)} 千字` : `${totalChars} 字`;
    const tagMap = new Map();
    all.forEach((item) => {
      (item.tags || []).forEach((t) => {
        const entry = tagMap.get(t) || { tag: t, count: 0, postCount: 0, kbCount: 0 };
        entry.count += 1;
        if (item.kind === 'kb') entry.kbCount += 1;
        else entry.postCount += 1;
        tagMap.set(t, entry);
      });
    });

    if (summaryEl) {
      summaryEl.textContent = `收录 ${posts.length} 篇随笔 · ${kbs.length} 卷知识库 · 累计约 ${totalK} · 已藏 ${bookmarks.length} 枚墨签`;
    }

    if (activeArchiveTab === 'timeline') {
      const byYear = new Map();
      all.forEach((item) => {
        const year = (item.date || '未署年').slice(0, 4);
        if (!byYear.has(year)) byYear.set(year, []);
        byYear.get(year).push(item);
      });

      let html = `
        <div class="archive-stats">
          <div class="archive-stat"><strong>${all.length}</strong><span>全站卷宗</span></div>
          <div class="archive-stat"><strong>${totalK}</strong><span>总字数</span></div>
          <div class="archive-stat"><strong>${tagMap.size}</strong><span>词条标签</span></div>
          <div class="archive-stat"><strong>${readSet.size}</strong><span>已阅篇数</span></div>
        </div>
      `;

      byYear.forEach((items, year) => {
        html += `<h3 class="timeline-year">${escHtml(year)} 年 · 共 ${items.length} 卷</h3><div class="timeline-list">`;
        items.forEach((item) => {
          const isKb = item.kind === 'kb';
          const isRead = readSet.has(`${item.kind}:${item.id}`);
          html += `
            <button class="timeline-item${isKb ? ' is-kb' : ''}" type="button" data-open-kind="${item.kind}" data-open-id="${escHtml(item.id)}">
              <div class="timeline-left">
                <span class="timeline-date">${escHtml((item.date || '').slice(5) || item.date)}</span>
                <span class="${isKb ? 'kb-stamp' : 'cat-stamp'}">${escHtml(item.category)}</span>
                <span class="timeline-title">${escHtml(item.title)}</span>
              </div>
              <div class="timeline-right">
                ${isRead ? '<span class="read-badge">已阅</span>' : ''}
              </div>
            </button>
          `;
        });
        html += '</div>';
      });

      body.innerHTML = html;
      body.querySelectorAll('.timeline-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          const kind = btn.dataset.openKind;
          const id = btn.dataset.openId;
          const target = kind === 'kb'
            ? getAllKnowledge().find((x) => x.id === id)
            : getAllPosts().find((x) => x.id === id);
          if (target) {
            closeArchive();
            openReader(target, kind);
          }
        });
      });
      return;
    }

    if (activeArchiveTab === 'bookmarks') {
      const resolved = bookmarks
        .map((b) => {
          const item = b.kind === 'kb'
            ? getAllKnowledge().find((x) => x.id === b.id)
            : getAllPosts().find((x) => x.id === b.id);
          return item ? { ...item, kind: b.kind } : null;
        })
        .filter(Boolean);

      if (!resolved.length) {
        body.innerHTML = '<div class="empty-state">书签夹尚空。阅读任意随笔或知识库笔记时，点击右上角「☆ 墨签」即可收入此处。</div>';
        return;
      }

      body.innerHTML = `<div class="timeline-list">${resolved.map((item) => {
        const isKb = item.kind === 'kb';
        return `
          <div class="timeline-item${isKb ? ' is-kb' : ''}" role="button" tabindex="0" data-open-kind="${item.kind}" data-open-id="${escHtml(item.id)}">
            <div class="timeline-left">
              <span class="${isKb ? 'kb-stamp' : 'cat-stamp'}">${escHtml(item.category)}</span>
              <span class="timeline-title">${escHtml(item.title)}</span>
            </div>
            <div class="timeline-right">
              <span class="timeline-date">${escHtml(item.date)}</span>
              <button class="bookmark-remove" type="button" data-rm-kind="${item.kind}" data-rm-id="${escHtml(item.id)}">移出</button>
            </div>
          </div>
        `;
      }).join('')}</div>`;

      body.querySelectorAll('.timeline-item').forEach((row) => {
        const open = () => {
          const kind = row.dataset.openKind;
          const id = row.dataset.openId;
          const target = kind === 'kb'
            ? getAllKnowledge().find((x) => x.id === id)
            : getAllPosts().find((x) => x.id === id);
          if (target) {
            closeArchive();
            openReader(target, kind);
          }
        };
        row.addEventListener('click', open);
        row.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
        });
      });

      body.querySelectorAll('.bookmark-remove').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleBookmark(btn.dataset.rmKind, btn.dataset.rmId);
          renderArchiveContent();
          syncReaderBookmarkBtn();
          showToast('已从墨签夹移出');
        });
      });
      return;
    }

    const sortedTags = Array.from(tagMap.values()).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'zh-CN'));
    body.innerHTML = `<div class="tag-cloud">${sortedTags.map((entry) =>
      `<button class="tag-cloud-item" type="button" data-cloud-tag="${escHtml(entry.tag)}" data-prefer-kb="${entry.kbCount > entry.postCount ? '1' : '0'}">#${escHtml(entry.tag)} <span class="tag-cloud-count">${entry.count}</span></button>`
    ).join('')}</div>`;

    body.querySelectorAll('.tag-cloud-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tag = btn.dataset.cloudTag;
        const preferKb = btn.dataset.preferKb === '1';
        closeArchive();
        if (preferKb) {
          activeKbCat = '全部';
          activeKbTag = tag;
          renderKnowledgeTabs();
          renderKnowledge();
          document.getElementById('knowledge')?.scrollIntoView({ behavior: 'smooth' });
        } else {
          activeCat = '全部';
          activeBlogTag = tag;
          renderBlogTabs();
          renderPosts();
          document.getElementById('blog')?.scrollIntoView({ behavior: 'smooth' });
        }
      });
    });
  }

  function openArchive(tab) {
    const modal = document.getElementById('archiveModal');
    if (!modal) return;
    closeCmd();
    if (tab) activeArchiveTab = tab;
    document.querySelectorAll('#archiveTabs .tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.archiveTab === activeArchiveTab);
    });
    renderArchiveContent();
    modal.classList.add('open');
    syncModalBodyLock();
  }

  function closeArchive() {
    const modal = document.getElementById('archiveModal');
    if (!modal || !modal.classList.contains('open')) return;
    modal.classList.remove('open');
    syncModalBodyLock();
  }

  function initArchiveModal() {
    const modal = document.getElementById('archiveModal');
    if (!modal) return;
    document.getElementById('closeArchiveBtn')?.addEventListener('click', closeArchive);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeArchive();
    });
    document.querySelectorAll('#archiveTabs .tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeArchiveTab = btn.dataset.archiveTab;
        document.querySelectorAll('#archiveTabs .tab').forEach((x) => x.classList.remove('active'));
        btn.classList.add('active');
        renderArchiveContent();
      });
    });
  }

  /* ========================================================================
     Ambient Ink Bamboo Leaves Canvas (清风竹影)
     ======================================================================== */
  const bambooState = {
    enabled: true,
    rafId: null,
    leaves: [],
    canvas: null,
    ctx: null,
    width: 0,
    height: 0
  };

  function createBambooLeaf(burst) {
    const w = bambooState.width || window.innerWidth;
    const h = bambooState.height || window.innerHeight;
    const edgeSpawn = !burst && Math.random() < 0.72;
    const x = edgeSpawn
      ? (Math.random() < 0.5 ? Math.random() * w * 0.24 : w - Math.random() * w * 0.24)
      : Math.random() * w;
    return {
      x,
      y: burst ? -20 - Math.random() * h * 0.35 : Math.random() * h,
      len: 13 + Math.random() * 14,
      wid: 2.6 + Math.random() * 2.2,
      vx: (burst ? 0.55 : 0.22) + Math.random() * 0.38,
      vy: (burst ? 0.95 : 0.38) + Math.random() * 0.5,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.018,
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: 0.012 + Math.random() * 0.016,
      alpha: (burst ? 0.2 : 0.1) + Math.random() * 0.12,
      tone: Math.random() < 0.7 ? 'celadon' : 'ink',
      ephemeral: Boolean(burst)
    };
  }

  function resizeBambooCanvas() {
    const c = bambooState.canvas;
    if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    bambooState.width = window.innerWidth;
    bambooState.height = window.innerHeight;
    c.width = Math.floor(bambooState.width * dpr);
    c.height = Math.floor(bambooState.height * dpr);
    c.style.width = `${bambooState.width}px`;
    c.style.height = `${bambooState.height}px`;
    bambooState.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function tickBambooCanvas() {
    if (!bambooState.enabled || document.hidden) {
      bambooState.rafId = null;
      return;
    }
    const ctx = bambooState.ctx;
    const w = bambooState.width;
    const h = bambooState.height;
    ctx.clearRect(0, 0, w, h);

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const celadonRgb = isDark ? '104, 158, 140' : '60, 100, 88';
    const inkRgb = isDark ? '189, 182, 168' : '30, 31, 33';

    for (let i = bambooState.leaves.length - 1; i >= 0; i--) {
      const lf = bambooState.leaves[i];
      lf.swayPhase += lf.swaySpeed;
      lf.x += lf.vx + Math.sin(lf.swayPhase) * 0.35;
      lf.y += lf.vy;
      lf.angle += lf.spin + Math.cos(lf.swayPhase) * 0.006;

      if (lf.y > h + 30 || lf.x > w + 40) {
        if (lf.ephemeral) {
          bambooState.leaves.splice(i, 1);
          continue;
        }
        lf.x = Math.random() < 0.65
          ? (Math.random() < 0.5 ? Math.random() * w * 0.25 : w * 0.72 + Math.random() * w * 0.28)
          : Math.random() * w;
        lf.y = -24;
      }

      ctx.save();
      ctx.translate(lf.x, lf.y);
      ctx.rotate(lf.angle);
      ctx.fillStyle = `rgba(${lf.tone === 'celadon' ? celadonRgb : inkRgb}, ${lf.alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(-lf.len * 0.5, 0);
      ctx.quadraticCurveTo(0, -lf.wid, lf.len * 0.5, 0);
      ctx.quadraticCurveTo(0, lf.wid, -lf.len * 0.5, 0);
      ctx.fill();
      ctx.restore();
    }

    bambooState.rafId = requestAnimationFrame(tickBambooCanvas);
  }

  function syncBambooButton() {
    const btn = document.getElementById('dockBambooBtn');
    const canvas = bambooState.canvas;
    if (btn) btn.setAttribute('aria-pressed', bambooState.enabled ? 'true' : 'false');
    if (canvas) canvas.classList.toggle('is-hidden', !bambooState.enabled);
  }

  function toggleBambooFx(forceState) {
    const next = typeof forceState === 'boolean' ? forceState : !bambooState.enabled;
    bambooState.enabled = next;
    try { localStorage.setItem(BAMBOO_KEY, next ? '1' : '0'); } catch (e) {}
    syncBambooButton();
    if (next) {
      if (!bambooState.rafId) tickBambooCanvas();
      if (typeof forceState !== 'boolean') showToast('🎋 已开启「清风竹影」飘叶氛围');
    } else {
      if (bambooState.rafId) {
        cancelAnimationFrame(bambooState.rafId);
        bambooState.rafId = null;
      }
      if (bambooState.ctx) bambooState.ctx.clearRect(0, 0, bambooState.width, bambooState.height);
      if (typeof forceState !== 'boolean') showToast('已暂歇「清风竹影」飘叶');
    }
  }

  function burstBambooLeaves(count) {
    if (!bambooState.canvas) return;
    if (!bambooState.enabled) toggleBambooFx(true);
    for (let i = 0; i < count; i++) {
      bambooState.leaves.push(createBambooLeaf(true));
    }
    if (!bambooState.rafId) tickBambooCanvas();
  }

  function initBambooCanvas() {
    const canvas = document.getElementById('inkCanvas');
    if (!canvas || !canvas.getContext) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      bambooState.enabled = false;
      syncBambooButton();
      return;
    }
    bambooState.canvas = canvas;
    bambooState.ctx = canvas.getContext('2d');
    resizeBambooCanvas();

    let saved = '1';
    try {
      const stored = localStorage.getItem(BAMBOO_KEY);
      if (stored !== null) saved = stored;
    } catch (e) {}
    bambooState.enabled = saved === '1';

    const baseCount = window.innerWidth <= 640 ? 4 : 8;
    bambooState.leaves = Array.from({ length: baseCount }, () => createBambooLeaf(false));
    syncBambooButton();
    if (bambooState.enabled) tickBambooCanvas();

    window.addEventListener('resize', resizeBambooCanvas, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && bambooState.enabled && !bambooState.rafId) {
        tickBambooCanvas();
      }
    });
  }

  /* ========================================================================
     Page Scroll Progress, Back-to-Top Ring & Scroll Reveal
     ======================================================================== */
  function initScrollEffects() {
    const bar = document.getElementById('scrollProgress');
    const topBtn = document.getElementById('backToTopBtn');
    const ringFg = document.getElementById('topRingFg');
    const CIRCUMFERENCE = 2 * Math.PI * 18;

    const onScroll = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      if (bar) bar.style.width = `${(ratio * 100).toFixed(1)}%`;
      if (ringFg) ringFg.style.strokeDashoffset = (CIRCUMFERENCE * (1 - ratio)).toFixed(2);
      if (topBtn) topBtn.classList.toggle('is-visible', window.scrollY > 240);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    if (topBtn) {
      topBtn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    if ('IntersectionObserver' in window && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      const targets = document.querySelectorAll('.sec-head, .proj-card');
      targets.forEach((el) => el.classList.add('reveal-item'));
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      }, { rootMargin: '0px 0px -40px 0px', threshold: 0.08 });
      targets.forEach((el) => io.observe(el));
    }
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
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (key === seq[idx]) {
        idx++;
        if (idx === seq.length) {
          idx = 0;
          burstBambooLeaves(24);
          showToast('🎋 彩蛋触发！清风拂墨，墨竹纷飞，itdonghaha 隐藏雅印已启');
        }
      } else {
        idx = 0;
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    updateGreeting();
    initTheme();
    initIntro();
    initDailySlip();
    initKonami();
    renderBlogTabs();
    renderPosts();
    initKnowledge();
    renderGames();
    initCommandPalette();
    initArchiveModal();
    initBambooCanvas();
    initScrollEffects();
    initScrollSpy();
    syncBookmarkBadge();

    let savedFont = 'md';
    try { savedFont = localStorage.getItem(FONT_KEY) || 'md'; } catch (e) {}
    applyReaderFont(savedFont);

    handleHashRoute();

    document.querySelectorAll('#gameTabs .tab').forEach((t) => t.addEventListener('click', () => {
      document.querySelectorAll('#gameTabs .tab').forEach((x) => x.classList.remove('active'));
      t.classList.add('active');
      activeGameType = t.dataset.type;
      renderGames();
    }));

    document.getElementById('blogSearch')?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderPosts();
    });

    const rModal = document.getElementById('readerModal');
    document.getElementById('closeReaderBtn')?.addEventListener('click', closeReader);
    rModal?.addEventListener('click', (e) => {
      if (e.target === rModal) closeReader();
    });

    document.getElementById('readerDialog')?.addEventListener('scroll', updateReaderScrollProgress, { passive: true });
    document.getElementById('readerLayout')?.addEventListener('scroll', updateReaderScrollProgress, { passive: true });

    document.querySelectorAll('.font-btn').forEach((btn) => {
      btn.addEventListener('click', () => applyReaderFont(btn.dataset.font));
    });

    document.getElementById('tocToggleBtn')?.addEventListener('click', () => {
      const mobileToc = document.getElementById('readerMobileToc');
      if (mobileToc) mobileToc.hidden = !mobileToc.hidden;
    });

    document.getElementById('bookmarkBtn')?.addEventListener('click', () => {
      if (!currentReaderItem) return;
      const saved = toggleBookmark(currentReaderKind, currentReaderItem.id);
      syncReaderBookmarkBtn();
      showToast(saved ? '★ 已收入「我的墨签」书签夹' : '已移出墨签夹');
    });

    document.getElementById('copyLinkBtn')?.addEventListener('click', () => {
      const shareUrl = `${window.location.origin}${window.location.pathname}${currentShareHash}`;
      copyText(shareUrl, '已复制当前篇目链接');
    });

    document.getElementById('readerBody')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.copy-code-btn');
      if (!btn) return;
      const codeEl = btn.closest('.code-block')?.querySelector('pre code');
      if (!codeEl) return;
      copyText(codeEl.textContent || '', '代码已复制到剪贴板', () => {
        btn.textContent = '已复制 ✓';
        btn.classList.add('copied');
        clearTimeout(btn._tid);
        btn._tid = setTimeout(() => {
          btn.textContent = '复制代码';
          btn.classList.remove('copied');
        }, 1800);
      });
    });

    // Global Triggers: Topbar, Footer & Floating Ink Dock
    const inkDock = document.getElementById('inkDock');
    const dockToggleBtn = document.getElementById('dockToggleBtn');
    const collapseMobileDock = () => {
      if (!inkDock) return;
      inkDock.classList.remove('is-expanded');
      if (dockToggleBtn) {
        dockToggleBtn.setAttribute('aria-expanded', 'false');
        const glyph = dockToggleBtn.querySelector('.dock-glyph');
        if (glyph) glyph.textContent = '雅';
      }
    };
    if (dockToggleBtn && inkDock) {
      dockToggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const expanded = inkDock.classList.toggle('is-expanded');
        dockToggleBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
        const glyph = dockToggleBtn.querySelector('.dock-glyph');
        if (glyph) glyph.textContent = expanded ? '×' : '雅';
      });
      document.addEventListener('click', (e) => {
        if (inkDock.classList.contains('is-expanded') && !inkDock.contains(e.target)) {
          collapseMobileDock();
        }
      });
    }

    document.getElementById('cmdOpenBtn')?.addEventListener('click', openCmd);
    document.getElementById('dockCmdBtn')?.addEventListener('click', () => { collapseMobileDock(); openCmd(); });
    document.getElementById('footerCmdBtn')?.addEventListener('click', openCmd);

    document.getElementById('archiveOpenBtn')?.addEventListener('click', () => openArchive('timeline'));
    document.getElementById('dockArchiveBtn')?.addEventListener('click', () => { collapseMobileDock(); openArchive('timeline'); });
    document.getElementById('footerArchiveBtn')?.addEventListener('click', () => openArchive('timeline'));

    document.getElementById('dockBambooBtn')?.addEventListener('click', () => { collapseMobileDock(); toggleBambooFx(); });
    document.getElementById('dockIntroBtn')?.addEventListener('click', () => { collapseMobileDock(); replayIntro(); });
    document.getElementById('footerReplayIntroBtn')?.addEventListener('click', replayIntro);

    // Unified Keyboard Shortcuts
    document.addEventListener('keydown', (e) => {
      if (introActive) {
        if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          dismissIntro();
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const cmdOpen = document.getElementById('cmdModal')?.classList.contains('open');
        if (cmdOpen) closeCmd();
        else openCmd();
        return;
      }

      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag !== 'input' && tag !== 'textarea' && !document.querySelector('.modal-backdrop.open')) {
          e.preventDefault();
          openCmd();
          return;
        }
      }

      if (e.key === 'Escape') {
        if (document.getElementById('cmdModal')?.classList.contains('open')) {
          closeCmd();
        } else if (document.getElementById('archiveModal')?.classList.contains('open')) {
          closeArchive();
        } else {
          closeReader();
        }
      }
    });

    window.addEventListener('hashchange', handleHashRoute);
  });
})();
