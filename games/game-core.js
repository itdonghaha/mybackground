(function () {
  const STATS_KEY = 'donghaha_game_stats_v2';
  const MUTE_KEY = 'donghaha_game_muted';
  let audioCtx = null;

  function isMuted() {
    try { return localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { return false; }
  }
  function setMuted(val) {
    try { localStorage.setItem(MUTE_KEY, val ? '1' : '0'); } catch (e) {}
  }

  function getCtx() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function tone(freq, dur, type, vol, delay) {
    if (isMuted()) return;
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol || 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  function play(kind) {
    try {
      if (kind === 'click') tone(520, 0.05, 'triangle', 0.06);
      else if (kind === 'move') tone(340, 0.04, 'sine', 0.05);
      else if (kind === 'merge') { tone(440, 0.07, 'triangle', 0.07); tone(660, 0.09, 'triangle', 0.07, 0.05); }
      else if (kind === 'clear') { tone(523, 0.08, 'square', 0.05); tone(659, 0.08, 'square', 0.05, 0.06); tone(784, 0.12, 'square', 0.05, 0.12); }
      else if (kind === 'flag') tone(680, 0.06, 'sine', 0.06);
      else if (kind === 'win') { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.14, 'triangle', 0.08, i * 0.08)); }
      else if (kind === 'lose') { [330, 277, 220].forEach((f, i) => tone(f, 0.16, 'sawtooth', 0.05, i * 0.1)); }
    } catch (e) {}
  }

  function getStats() {
    try { return JSON.parse(localStorage.getItem(STATS_KEY) || '{}'); } catch (e) { return {}; }
  }
  function saveStats(s) {
    try { localStorage.setItem(STATS_KEY, JSON.stringify(s)); } catch (e) {}
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'donghaha-stats-updated', stats: s }, '*');
      }
    } catch (e) {}
  }
  function recordPlay(id) {
    const s = getStats();
    if (!s[id]) s[id] = { plays: 0, best: null, wins: 0 };
    s[id].plays = (s[id].plays || 0) + 1;
    saveStats(s);
  }
  function updateBest(id, val, mode) {
    const s = getStats();
    if (!s[id]) s[id] = { plays: 0, best: null, wins: 0 };
    const cur = s[id].best;
    const better = cur === null || cur === undefined || (mode === 'min' ? val < cur : val > cur);
    if (better) {
      s[id].best = val;
      saveStats(s);
    }
  }
  function recordWin(id) {
    const s = getStats();
    if (!s[id]) s[id] = { plays: 0, best: null, wins: 0 };
    s[id].wins = (s[id].wins || 0) + 1;
    saveStats(s);
  }

  function enhanceNav(gameId) {
    const nav = document.querySelector('nav');
    if (!nav) return;
    if (!document.getElementById('dong-game-mobile-style')) {
      const style = document.createElement('style');
      style.id = 'dong-game-mobile-style';
      style.textContent =
        'nav{flex-wrap:wrap;gap:8px;}' +
        'nav .back,nav .sfx-btn{white-space:nowrap;}' +
        '@media(max-width:480px){nav{padding:12px 14px!important;}nav .nav-title{font-size:1rem!important;}nav .back{font-size:12px!important;}nav .sfx-btn{padding:5px 8px!important;font-size:11.5px!important;}}';
      document.head.appendChild(style);
    }
    const inFrame = window.self !== window.top;
    const backLinks = nav.querySelectorAll('a.back');
    backLinks.forEach((a) => {
      if (inFrame) {
        a.style.display = 'none';
      } else {
        a.href = '../index.html#games';
        a.textContent = '← 游戏大厅';
      }
    });
    if (!inFrame && !nav.querySelector('.blog-home-link')) {
      const leftWrap = document.createElement('div');
      leftWrap.style.cssText = 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;';
      const firstBack = nav.querySelector('a.back');
      if (firstBack) {
        firstBack.parentNode.insertBefore(leftWrap, firstBack);
        leftWrap.appendChild(firstBack);
      }
      const blogLink = document.createElement('a');
      blogLink.className = 'back blog-home-link';
      blogLink.href = '../index.html';
      blogLink.textContent = '🏠 博客首页';
      leftWrap.appendChild(blogLink);
    }
    let soundBtn = nav.querySelector('.sfx-btn');
    if (!soundBtn) {
      soundBtn = document.createElement('button');
      soundBtn.className = 'sfx-btn';
      soundBtn.type = 'button';
      soundBtn.style.cssText = 'background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.16);color:#f0ede8;border-radius:8px;padding:6px 10px;font-size:12px;cursor:pointer;font-family:inherit;white-space:nowrap;';
      const renderMute = () => { soundBtn.textContent = isMuted() ? '🔇 静音' : '🔊 音效'; };
      renderMute();
      soundBtn.addEventListener('click', () => {
        setMuted(!isMuted());
        renderMute();
        if (!isMuted()) play('click');
      });
      const lastChild = nav.lastElementChild;
      if (lastChild && lastChild.tagName === 'DIV' && lastChild.textContent.trim() === '') {
        lastChild.replaceWith(soundBtn);
      } else {
        nav.appendChild(soundBtn);
      }
    }
    if (gameId) recordPlay(gameId);
  }

  window.DongGame = { play, isMuted, setMuted, getStats, recordPlay, updateBest, recordWin, enhanceNav };
})();
