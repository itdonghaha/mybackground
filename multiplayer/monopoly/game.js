/* ==========================================================================
   墨韵富甲 · 九州商道 — 游戏引擎、智能 AI、合成音效与 P2P 同步
   ========================================================================== */
(function () {
  const DATA = window.MONOPOLY_DATA;
  const NET = window.MonopolyNet;
  const THEME_KEY = 'donghaha_ink_theme';
  const SOUND_KEY = 'donghaha_monopoly_sound';
  const TUTORIAL_KEY = 'donghaha_monopoly_tutorial_v1';

  /* ------------------------------------------------------------------------
     Web Audio Synthesizer (Zero External Audio Dependencies)
     ------------------------------------------------------------------------ */
  const SFX = (function () {
    let ctx = null;
    let enabled = true;
    try {
      const saved = localStorage.getItem(SOUND_KEY);
      if (saved === '0') enabled = false;
    } catch (e) {}

    function getCtx() {
      if (!enabled) return null;
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') {
        try {
          const p = ctx.resume();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (e) {}
      }
      return ctx;
    }

    function tone(freq, dur, type, vol, delay) {
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime + (delay || 0);
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol || 0.08, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    return {
      isEnabled: () => enabled,
      setEnabled: (v) => {
        enabled = Boolean(v);
        try { localStorage.setItem(SOUND_KEY, enabled ? '1' : '0'); } catch (e) {}
      },
      dice: () => {
        for (let i = 0; i < 4; i++) {
          tone(280 + Math.random() * 240, 0.045, 'triangle', 0.06, i * 0.075);
        }
      },
      step: () => tone(520, 0.04, 'triangle', 0.05),
      coin: () => {
        tone(880, 0.09, 'sine', 0.07, 0);
        tone(1174, 0.14, 'sine', 0.08, 0.065);
      },
      pay: () => {
        tone(392, 0.1, 'triangle', 0.07, 0);
        tone(311, 0.16, 'triangle', 0.07, 0.08);
      },
      build: () => {
        tone(523, 0.08, 'sine', 0.07, 0);
        tone(659, 0.09, 'sine', 0.07, 0.07);
        tone(784, 0.15, 'sine', 0.08, 0.14);
      },
      card: () => {
        tone(440, 0.12, 'triangle', 0.07, 0);
        tone(660, 0.2, 'sine', 0.08, 0.09);
      },
      win: () => {
        [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'sine', 0.09, i * 0.1));
      }
    };
  })();

  /* ------------------------------------------------------------------------
     Global UI & Session State
     ------------------------------------------------------------------------ */
  let session = null; // MonopolyNet session
  let myRole = 'local'; // 'local' | 'host' | 'guest'
  let myPeerId = null;
  let mySeatIndex = 0;
  let selectedOnlineSeal = 0;
  let hostDisconnected = false;
  let guestJoinedToastShown = false;
  let connectAttemptId = 0;
  let matchCounter = 0;
  let activeMatchId = null;
  let victoryModalShownForMatch = null;

  let lobbyRoom = {
    code: '',
    startCash: 3000,
    maxRounds: 25,
    seats: [], // { name, sealIdx, isAI, peerId, ready, isHost }
    chats: []
  };

  let state = null; // authoritative game state (or synced snapshot for guests)
  let lastShownCardSeq = -1;
  let activeInspectTileId = null;
  let highlightedOwnerId = null;
  let tourOpen = false;
  let tourStep = 0;
  let timers = { ai: null, roll: null, step: null, cardAutoClose: null };

  const localSeatDraft = [
    { name: '董掌柜', kind: 'human' },
    { name: '江南儒商', kind: 'human' },
    { name: '苏墨卿', kind: 'ai' },
    { name: '空席', kind: 'off' }
  ];

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */
  function escHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function nowClock() {
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function showToast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(showToast._tid);
    showToast._tid = setTimeout(() => t.classList.remove('show'), 2600);
  }

  function copyText(text, msg) {
    const done = () => showToast(msg);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, msg));
    } else {
      fallbackCopy(text, msg);
    }
  }

  function fallbackCopy(text, msg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); showToast(msg); } catch (e) { showToast('复制失败，请手动复制'); }
    ta.remove();
  }

  function clearGameTimers() {
    clearTimeout(timers.ai);
    clearTimeout(timers.roll);
    clearTimeout(timers.step);
    clearTimeout(timers.cardAutoClose);
    timers.ai = null;
    timers.roll = null;
    timers.step = null;
    timers.cardAutoClose = null;
  }

  function isAuthoritative() {
    if (!state) return false;
    return state.mode !== 'online' || myRole === 'host';
  }

  function canLocalControlCurrentTurn() {
    if (!state || state.phase === 'GAME_OVER' || state.phase === 'MOVING') return false;
    if (state.mode === 'online' && myRole === 'guest' && hostDisconnected) return false;
    const cur = state.players[state.currentTurn];
    if (!cur || cur.bankrupt || cur.isAI) return false;
    if (state.mode === 'local') return true;
    if (state.mode === 'ai') return state.currentTurn === 0;
    if (state.mode === 'online') return state.currentTurn === mySeatIndex;
    return false;
  }

  function canLocalManageSeat(seatIndex) {
    if (!state || state.phase === 'GAME_OVER' || state.phase === 'MOVING') return false;
    if (seatIndex !== state.currentTurn) return false;
    return canLocalControlCurrentTurn();
  }

  function getTile(id) {
    return DATA.TILES[id];
  }

  function hasDistrictMonopoly(ownerIdx, districtKey) {
    if (ownerIdx === null || ownerIdx === undefined) return false;
    const dist = DATA.DISTRICTS[districtKey];
    if (!dist || dist.tiles.length < 2) return false;
    return dist.tiles.every((tid) => {
      const p = state.props[tid];
      return p && p.owner === ownerIdx && !p.mortgaged;
    });
  }

  function getMaxPossibleCash(playerIdx) {
    const pl = state.players[playerIdx];
    if (!pl) return 0;
    let total = pl.cash;
    Object.keys(state.props).forEach((tidStr) => {
      const prop = state.props[tidStr];
      if (!prop || prop.owner !== playerIdx || prop.mortgaged) return;
      const tile = getTile(Number(tidStr));
      if (tile) total += getMortgageValue(tile, prop);
    });
    return total;
  }

  function countOwnerByType(ownerIdx, type) {
    return DATA.TILES.filter((t) => {
      if (t.type !== type) return false;
      const p = state.props[t.id];
      return p && p.owner === ownerIdx && !p.mortgaged;
    }).length;
  }

  function computeRent(tile, diceSum) {
    const prop = state.props[tile.id];
    if (!prop || prop.mortgaged) return 0;
    if (tile.type === 'city') {
      const base = tile.rents[prop.level] || tile.rents[0];
      if (prop.level === 0 && hasDistrictMonopoly(prop.owner, tile.district)) {
        return Math.round(base * 1.5);
      }
      return base;
    }
    if (tile.type === 'station') {
      const cnt = countOwnerByType(prop.owner, 'station');
      return [0, 50, 100, 200, 400][Math.min(4, cnt)] || 50;
    }
    if (tile.type === 'guild') {
      const cnt = countOwnerByType(prop.owner, 'guild');
      const mult = cnt >= 2 ? 30 : 15;
      return Math.max(2, diceSum || 7) * mult;
    }
    return 0;
  }

  function getMortgageValue(tile, prop) {
    const landHalf = Math.floor(tile.price * 0.5);
    const buildHalf = (tile.buildCost && prop && prop.level > 0)
      ? Math.floor(prop.level * tile.buildCost * 0.5)
      : 0;
    return landHalf + buildHalf;
  }

  function getRedeemCost(tile) {
    return Math.ceil(tile.price * 0.55);
  }

  function computeNetWorth(playerIdx) {
    const pl = state.players[playerIdx];
    if (!pl) return 0;
    let total = pl.cash;
    Object.keys(state.props).forEach((tidStr) => {
      const prop = state.props[tidStr];
      if (!prop || prop.owner !== playerIdx) return;
      const tile = getTile(Number(tidStr));
      if (!tile) return;
      if (prop.mortgaged) {
        total += Math.floor(tile.price * 0.45);
      } else {
        total += tile.price + (prop.level || 0) * (tile.buildCost || 0);
      }
    });
    return total;
  }

  function countOwnedProps(playerIdx) {
    return Object.values(state.props).filter((p) => p && p.owner === playerIdx).length;
  }

  function addLog(text, kind) {
    if (!state) return;
    state.logs.unshift({ time: nowClock(), text, kind: kind || 'normal' });
    if (state.logs.length > 60) state.logs.length = 60;
  }

  function spawnFloat(text, variant) {
    const layer = document.getElementById('floatLayer');
    if (!layer) return;
    const el = document.createElement('div');
    el.className = `float-pop ${variant || 'emote'}`;
    el.textContent = text;
    layer.appendChild(el);
    setTimeout(() => el.remove(), 1800);
  }

  function broadcastEvent(evt) {
    if (state && state.mode === 'online' && myRole === 'host' && session) {
      session.broadcast({ type: 'fx', evt });
    }
    handleFxEvent(evt);
  }

  function handleFxEvent(evt) {
    if (!evt) return;
    if (evt.sound && SFX[evt.sound]) SFX[evt.sound]();
    if (evt.floatText) spawnFloat(evt.floatText, evt.floatKind || 'emote');
  }

  function syncStateToGuests() {
    if (!state) return;
    state.seq += 1;
    if (state.mode === 'online' && myRole === 'host' && session) {
      session.broadcast({ type: 'state', state });
    }
    renderAll();
    scheduleAiIfNeeded();
  }

  /* ------------------------------------------------------------------------
     Theme & Sound Controls
     ------------------------------------------------------------------------ */
  function initThemeAndSound() {
    const themeBtn = document.getElementById('themeBtn');
    const syncTheme = () => {
      const cur = document.documentElement.getAttribute('data-theme') || 'light';
      themeBtn.textContent = cur === 'dark' ? '☀️ 宣纸日读' : '🌙 松烟夜读';
      const meta = document.getElementById('themeColorMeta');
      if (meta) meta.setAttribute('content', cur === 'dark' ? '#141618' : '#f4efe6');
    };
    syncTheme();
    themeBtn.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
      syncTheme();
    });

    const soundBtn = document.getElementById('soundBtn');
    const syncSound = () => {
      const on = SFX.isEnabled();
      soundBtn.textContent = on ? '🔊 音效开' : '🔇 音效关';
      soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    };
    syncSound();
    soundBtn.addEventListener('click', () => {
      SFX.setEnabled(!SFX.isEnabled());
      syncSound();
      if (SFX.isEnabled()) SFX.coin();
    });
  }

  /* ------------------------------------------------------------------------
     Lobby UI & Online Room Management
     ------------------------------------------------------------------------ */
  function setOnlineStatus(msg, isError) {
    const box = document.getElementById('onlineStatus');
    if (!box) return;
    if (!msg) {
      box.hidden = true;
      box.textContent = '';
      return;
    }
    box.hidden = false;
    box.classList.toggle('is-error', Boolean(isError));
    box.textContent = msg;
  }

  function renderSealPicker() {
    const wrap = document.getElementById('onlineSealPicker');
    if (!wrap) return;
    wrap.innerHTML = DATA.PLAYER_PALETTES.map((p, idx) =>
      `<button class="seal-opt${idx === selectedOnlineSeal ? ' active' : ''}" type="button" data-seal="${idx}" style="background:${p.color}" title="${p.label}">${p.seal}</button>`
    ).join('');
    wrap.querySelectorAll('.seal-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedOnlineSeal = Number(btn.dataset.seal);
        renderSealPicker();
      });
    });
  }

  function renderLocalSeatsConfig() {
    const wrap = document.getElementById('localSeatsConfig');
    if (!wrap) return;
    wrap.innerHTML = localSeatDraft.map((seat, idx) => {
      const pal = DATA.PLAYER_PALETTES[idx];
      return `
        <div class="local-seat-row">
          <span class="seat-token" style="background:${pal.color}">${pal.seal}</span>
          <input class="input" data-local-name="${idx}" type="text" maxlength="10" value="${escHtml(seat.name)}" ${seat.kind === 'off' ? 'disabled' : ''}>
          <select class="select" data-local-kind="${idx}">
            <option value="human"${seat.kind === 'human' ? ' selected' : ''}>玩家</option>
            <option value="ai"${seat.kind === 'ai' ? ' selected' : ''}>AI 商贾</option>
            ${idx >= 2 ? `<option value="off"${seat.kind === 'off' ? ' selected' : ''}>关闭</option>` : ''}
          </select>
        </div>
      `;
    }).join('');

    wrap.querySelectorAll('[data-local-name]').forEach((input) => {
      input.addEventListener('input', () => {
        localSeatDraft[Number(input.dataset.localName)].name = input.value;
      });
    });
    wrap.querySelectorAll('[data-local-kind]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const i = Number(sel.dataset.localKind);
        localSeatDraft[i].kind = sel.value;
        if (sel.value === 'ai' && (!localSeatDraft[i].name || localSeatDraft[i].name === '空席')) {
          localSeatDraft[i].name = DATA.AI_NAMES[i] || `AI商贾${i + 1}`;
        } else if (sel.value === 'human' && localSeatDraft[i].name === '空席') {
          localSeatDraft[i].name = `商贾 ${i + 1}`;
        }
        renderLocalSeatsConfig();
      });
    });
  }

  function renderOnlineRoomStage() {
    document.getElementById('onlineEntry').hidden = true;
    document.getElementById('roomStage').hidden = false;
    document.getElementById('roomCodeDisplay').textContent = lobbyRoom.code;

    const topBtn = document.getElementById('topbarRoomBtn');
    const topCode = document.getElementById('topbarRoomCode');
    if (topBtn && topCode) {
      topBtn.hidden = false;
      topCode.textContent = lobbyRoom.code;
    }

    const seatsWrap = document.getElementById('roomSeats');
    let html = '';
    for (let i = 0; i < 4; i++) {
      const seat = lobbyRoom.seats[i];
      if (!seat) {
        html += `
          <div class="seat-card is-empty">
            <div class="seat-left">
              <span class="seat-token" style="background:var(--ink-muted)">空</span>
              <div>
                <div class="seat-name">虚席以待</div>
                <div class="seat-role">发邀请链接或添加 AI 补位</div>
              </div>
            </div>
            <span class="seat-status">空席</span>
          </div>
        `;
      } else {
        const pal = DATA.PLAYER_PALETTES[seat.sealIdx % 4];
        const isMe = (myRole === 'host' && seat.isHost) || (myRole === 'guest' && seat.peerId === myPeerId);
        const roleTxt = seat.isHost ? '房主' : seat.isAI ? '智能 AI 商贾' : '联机好友';
        const statusCls = seat.isHost ? 'host' : seat.ready ? 'ready' : '';
        const statusTxt = seat.isHost ? '房主' : seat.isAI ? '已就绪' : seat.ready ? '已备妥' : '候客中';
        html += `
          <div class="seat-card">
            <div class="seat-left">
              <span class="seat-token" style="background:${pal.color}">${pal.seal}</span>
              <div>
                <div class="seat-name">${escHtml(seat.name)}${isMe ? '（我）' : ''}</div>
                <div class="seat-role">${roleTxt}</div>
              </div>
            </div>
            <span class="seat-status ${statusCls}">${statusTxt}</span>
          </div>
        `;
      }
    }
    seatsWrap.innerHTML = html;

    const hostCtrl = document.getElementById('roomHostControls');
    const guestCtrl = document.getElementById('roomGuestControls');
    hostCtrl.hidden = myRole !== 'host';
    guestCtrl.hidden = myRole !== 'guest';

    if (myRole === 'host') {
      const hasAi = lobbyRoom.seats.some((s) => s.isAI);
      document.getElementById('addAiSeatBtn').disabled = lobbyRoom.seats.length >= 4;
      document.getElementById('removeAiSeatBtn').disabled = !hasAi;
      const canStart = lobbyRoom.seats.length >= 2;
      document.getElementById('startOnlineGameBtn').disabled = !canStart;
      document.getElementById('roomRoleHint').textContent = canStart
        ? `当前已有 ${lobbyRoom.seats.length} 位商贾，可随时点击「启程开局」。`
        : '至少需要 2 位商贾（可邀请好友或点下方添加 AI 补位）。';
    } else {
      const mySeat = lobbyRoom.seats.find((s) => s.peerId === myPeerId);
      const readyBtn = document.getElementById('toggleReadyBtn');
      readyBtn.textContent = mySeat?.ready ? '取消准备' : '准备就绪';
      document.getElementById('roomRoleHint').textContent = '已连入好友房间，点击准备后静候房主开局。';
    }

    const chatList = document.getElementById('lobbyChatList');
    chatList.innerHTML = lobbyRoom.chats.map((c) =>
      `<div><span class="log-time">${escHtml(c.time)}</span><strong>${escHtml(c.sender)}：</strong>${escHtml(c.text)}</div>`
    ).join('') || '<div class="hint">房间候客传书区，说声招呼吧～</div>';
    chatList.scrollTop = chatList.scrollHeight;
  }

  function broadcastLobbyState() {
    if (myRole === 'host' && session) {
      session.broadcast({ type: 'lobby', lobby: lobbyRoom });
    }
    renderOnlineRoomStage();
  }

  function pickUnusedSealIdx(preferred) {
    const used = new Set(lobbyRoom.seats.map((s) => s.sealIdx));
    if (!used.has(preferred)) return preferred;
    for (let i = 0; i < 4; i++) {
      if (!used.has(i)) return i;
    }
    return lobbyRoom.seats.length % 4;
  }

  function getInviteUrl(code) {
    return `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(code)}`;
  }

  function setOnlineBusy(busy) {
    const cBtn = document.getElementById('createRoomBtn');
    const jBtn = document.getElementById('joinRoomBtn');
    if (cBtn) cBtn.disabled = Boolean(busy);
    if (jBtn) jBtn.disabled = Boolean(busy);
  }

  function leaveOnlineRoom(silent) {
    clearGameTimers();
    connectAttemptId += 1;
    setOnlineBusy(false);
    hostDisconnected = false;
    guestJoinedToastShown = false;
    if (session) {
      session.destroy();
      session = null;
    }
    myRole = 'local';
    myPeerId = null;
    lobbyRoom.code = '';
    lobbyRoom.seats = [];
    lobbyRoom.chats = [];
    document.getElementById('onlineEntry').hidden = false;
    document.getElementById('roomStage').hidden = true;
    document.getElementById('topbarRoomBtn').hidden = true;
    setOnlineStatus('');
    if (!silent) showToast('已退出联机房间');
  }

  function createNetHandlers() {
    return {
      onGuestConnect: () => {},
      onGuestDisconnect: (peerId) => {
        if (myRole !== 'host') return;
        // Always prune disconnected guest from lobbyRoom.seats so returning to lobby never leaves ghosts
        const lobbyIdx = lobbyRoom.seats.findIndex((s) => s.peerId === peerId);
        let leftSeat = null;
        if (lobbyIdx >= 0) {
          leftSeat = lobbyRoom.seats.splice(lobbyIdx, 1)[0];
        }
        if (state && state.mode === 'online') {
          const p = state.players.find((x) => x.peerId === peerId);
          if (p && p.online) {
            p.online = false;
            addLog(`「${p.name}」已断线，房主可在账簿中点击「AI 托管」继续对局。`, 'event');
            syncStateToGuests();
          }
        } else if (leftSeat) {
          lobbyRoom.chats.push({ time: nowClock(), sender: '系统', text: `${leftSeat.name} 离开了房间` });
          broadcastLobbyState();
        }
      },
      onHostDisconnect: () => {
        hostDisconnected = true;
        showToast('与房主的连接已断开');
        if (state) {
          state.turnPrompt = '与房主连接已断开，请返回大厅重新加入';
          addLog('与房主断开连接，对局已暂停。', 'event');
          renderAll();
        } else {
          leaveOnlineRoom(true);
          setOnlineStatus('与房主断开连接，请确认房主是否仍在房间中。', true);
        }
      },
      onError: (err) => {
        const msg = err?.message || err?.type || '网络连接波动';
        showToast(`联机提示：${msg}`);
      },
      onMessage: (msg, fromPeerId) => {
        if (!msg || typeof msg !== 'object') return;
        if (myRole === 'host') {
          handleHostReceive(msg, fromPeerId);
        } else if (myRole === 'guest') {
          handleGuestReceive(msg);
        }
      }
    };
  }

  function handleHostReceive(msg, fromPeerId) {
    if (msg.type === 'hello') {
      if (state) {
        session.sendTo(fromPeerId, { type: 'reject', reason: '该房间已开局，暂不支持中途加入。' });
        return;
      }
      if (lobbyRoom.seats.length >= 4) {
        session.sendTo(fromPeerId, { type: 'reject', reason: '房间已满（最多 4 人）。' });
        return;
      }
      const existing = lobbyRoom.seats.find((s) => s.peerId === fromPeerId);
      if (!existing) {
        const cleanName = String(msg.name || '江湖客').trim().slice(0, 10) || '江湖客';
        const parsedSeal = Number(msg.sealIdx);
        const prefSeal = Number.isInteger(parsedSeal) && parsedSeal >= 0 && parsedSeal < 4 ? parsedSeal : 1;
        const sealIdx = pickUnusedSealIdx(prefSeal);
        lobbyRoom.seats.push({
          name: cleanName,
          sealIdx,
          isAI: false,
          peerId: fromPeerId,
          ready: false,
          isHost: false
        });
        lobbyRoom.chats.push({ time: nowClock(), sender: '系统', text: `${cleanName} 踏入雅局` });
        SFX.coin();
      }
      broadcastLobbyState();
      return;
    }

    if (msg.type === 'lobbyReady') {
      const seat = lobbyRoom.seats.find((s) => s.peerId === fromPeerId);
      if (seat) {
        seat.ready = Boolean(msg.ready);
        broadcastLobbyState();
      }
      return;
    }

    if (msg.type === 'lobbyChat') {
      const seat = lobbyRoom.seats.find((s) => s.peerId === fromPeerId);
      const text = String(msg.text || '').trim().slice(0, 80);
      if (seat && text) {
        lobbyRoom.chats.push({ time: nowClock(), sender: seat.name, text });
        if (lobbyRoom.chats.length > 30) lobbyRoom.chats.shift();
        broadcastLobbyState();
      }
      return;
    }

    if (msg.type === 'action' && state) {
      const senderIdx = state.players.findIndex((p) => p.peerId === fromPeerId);
      if (senderIdx < 0) return;
      handlePlayerAction(senderIdx, msg.action, msg.payload);
    }
  }

  function handleGuestReceive(msg) {
    if (msg.type === 'reject') {
      leaveOnlineRoom(true);
      setOnlineStatus(msg.reason || '无法加入该房间', true);
      return;
    }
    if (msg.type === 'lobby' && msg.lobby) {
      lobbyRoom = msg.lobby;
      setOnlineStatus('');
      if (!guestJoinedToastShown) {
        guestJoinedToastShown = true;
        SFX.coin();
        showToast(`已连入房间 ${lobbyRoom.code}`);
      }
      renderOnlineRoomStage();
      return;
    }
    if (msg.type === 'state' && msg.state) {
      const incomingMatchId = msg.state.matchId || null;
      const isNewMatch = incomingMatchId !== activeMatchId || document.getElementById('gameView').hidden;
      state = msg.state;
      mySeatIndex = state.players.findIndex((p) => p.peerId === myPeerId);
      if (isNewMatch) {
        activeMatchId = incomingMatchId;
        lastShownCardSeq = -1;
        activeInspectTileId = null;
        victoryModalShownForMatch = null;
        enterGameView();
      }
      renderAll();
      return;
    }
    if (msg.type === 'fx' && msg.evt) {
      handleFxEvent(msg.evt);
      return;
    }
    if (msg.type === 'backToLobby') {
      state = null;
      exitGameViewToLobby();
      if (msg.lobby) {
        lobbyRoom = msg.lobby;
        renderOnlineRoomStage();
      }
    }
  }

  function handleCreateRoom() {
    const name = (document.getElementById('onlineNameInput').value || '').trim().slice(0, 10) || '董掌柜';
    const startCash = Number(document.getElementById('onlineStartCash').value) || 3000;
    const maxRounds = Number(document.getElementById('onlineRuleMode').value) || 0;

    if (session) {
      session.destroy();
      session = null;
    }
    hostDisconnected = false;
    const attempt = ++connectAttemptId;
    setOnlineBusy(true);
    setOnlineStatus('正在连接 P2P 信令节点并开辟房间…');
    const s = NET.createSession(createNetHandlers());
    session = s;
    s.hostRoom().then(({ roomCode, peerId }) => {
      if (attempt !== connectAttemptId) {
        s.destroy();
        return;
      }
      setOnlineBusy(false);
      myRole = 'host';
      myPeerId = peerId;
      mySeatIndex = 0;
      lobbyRoom = {
        code: roomCode,
        startCash,
        maxRounds,
        seats: [{
          name,
          sealIdx: selectedOnlineSeal,
          isAI: false,
          peerId: 'host',
          ready: true,
          isHost: true
        }],
        chats: [{ time: nowClock(), sender: '系统', text: `雅局 ${roomCode} 已开，复制链接发给好友即可入局` }]
      };
      setOnlineStatus('');
      renderOnlineRoomStage();
      SFX.coin();
      showToast(`房间 ${roomCode} 创建成功！`);
    }).catch((err) => {
      if (attempt !== connectAttemptId) return;
      setOnlineBusy(false);
      session = null;
      setOnlineStatus(err.message || '建房失败，请重试', true);
    });
  }

  function handleJoinRoom() {
    const code = (document.getElementById('joinCodeInput').value || '').trim().toUpperCase();
    const name = (document.getElementById('onlineNameInput').value || '').trim().slice(0, 10) || '江湖客';
    if (!code) {
      setOnlineStatus('请先输入好友发来的 6 位房号', true);
      return;
    }

    if (session) {
      session.destroy();
      session = null;
    }
    hostDisconnected = false;
    guestJoinedToastShown = false;
    const attempt = ++connectAttemptId;
    setOnlineBusy(true);
    setOnlineStatus(`正在连入房间 ${code}…`);
    const s = NET.createSession(createNetHandlers());
    session = s;
    s.joinRoom(code).then(({ roomCode, peerId }) => {
      if (attempt !== connectAttemptId) {
        s.destroy();
        return;
      }
      setOnlineBusy(false);
      myRole = 'guest';
      myPeerId = peerId;
      lobbyRoom.code = roomCode;
      setOnlineStatus(`已连入房主，正在确认席位（${roomCode}）…`);
      s.sendToHost({ type: 'hello', name, sealIdx: selectedOnlineSeal });
    }).catch((err) => {
      if (attempt !== connectAttemptId) return;
      setOnlineBusy(false);
      session = null;
      setOnlineStatus(err.message || '入局失败', true);
    });
  }

  /* ------------------------------------------------------------------------
     Match Initialization
     ------------------------------------------------------------------------ */
  function startNewMatch(config) {
    clearGameTimers();
    lastShownCardSeq = -1;
    activeInspectTileId = null;
    hostDisconnected = false;
    const matchId = `${Date.now()}-${++matchCounter}`;
    activeMatchId = matchId;
    victoryModalShownForMatch = null;
    const players = config.seats.map((seat, idx) => {
      const sealIdx = ((Number(seat.sealIdx) || 0) % 4 + 4) % 4;
      const pal = DATA.PLAYER_PALETTES[sealIdx];
      return {
        id: idx,
        name: seat.name,
        sealIdx,
        seal: pal.seal,
        color: pal.color,
        isAI: Boolean(seat.isAI),
        peerId: seat.peerId || null,
        online: seat.online !== false,
        cash: config.startCash,
        pos: 0,
        jailTurns: 0,
        bankrupt: false
      };
    });

    state = {
      matchId,
      seq: 1,
      mode: config.mode,
      startCash: config.startCash,
      round: 1,
      maxRounds: config.maxRounds || 0,
      pool: 200,
      currentTurn: 0,
      phase: 'ROLL',
      dice: [1, 6],
      rolling: false,
      doublesStreak: 0,
      hasExtraRoll: false,
      turnPrompt: `轮到 ${players[0].name} 行商，请掷双骰启程`,
      pendingDecision: null,
      pendingDebt: null,
      pendingCard: null,
      players,
      props: {},
      logs: [{
        time: nowClock(),
        text: `九州商道启幕！初始银两 ${config.startCash} 两，${config.maxRounds > 0 ? `共 ${config.maxRounds} 回合封榜。` : '破产淘汰决出首富。'}`,
        kind: 'event'
      }],
      winnerRankings: null
    };

    enterGameView();
    syncStateToGuests();
    SFX.build();
  }

  function enterGameView() {
    highlightedOwnerId = null;
    document.getElementById('lobbyView').hidden = true;
    document.getElementById('gameView').hidden = false;
    document.getElementById('victoryModal').classList.remove('open');
    document.getElementById('tileModal').classList.remove('open');
    document.getElementById('cardModal').classList.remove('open');
    try { window.scrollTo(0, 0); } catch (e) {}

    const modeMap = {
      online: `P2P 在线联机 · 房号 ${lobbyRoom.code}`,
      ai: '单机人机 · 弈商独酌',
      local: '同屏轮流 · 案头共戏'
    };
    document.getElementById('topbarModeLabel').textContent = modeMap[state.mode] || '水墨大富翁';
    document.getElementById('onlineBadgeMeta').textContent = state.mode === 'online' ? `联机房 ${lobbyRoom.code}` : modeMap[state.mode];
    document.getElementById('gameChatForm').hidden = state.mode !== 'online';

    buildBoardDomOnce();

    // Auto-show interactive beginner tour once on first game visit
    try {
      if (localStorage.getItem(TUTORIAL_KEY) !== '1') {
        requestAnimationFrame(() => startTutorial(0));
      }
    } catch (e) {}
  }

  function exitGameViewToLobby() {
    clearGameTimers();
    closeTutorial(false);
    highlightedOwnerId = null;
    lastShownCardSeq = -1;
    activeInspectTileId = null;
    activeMatchId = null;
    victoryModalShownForMatch = null;
    document.getElementById('victoryModal').classList.remove('open');
    document.getElementById('tileModal').classList.remove('open');
    document.getElementById('cardModal').classList.remove('open');
    document.getElementById('gameView').hidden = true;
    document.getElementById('lobbyView').hidden = false;
    document.getElementById('topbarModeLabel').textContent = '水墨大富翁 · P2P 联机版';
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  /* ------------------------------------------------------------------------
     Authoritative Game Engine (Actions & Turn State Machine)
     ------------------------------------------------------------------------ */
  function dispatchAction(action, payload) {
    if (!state) return;
    if (state.mode === 'online' && myRole === 'guest') {
      if (hostDisconnected) return;
      if (session) session.sendToHost({ type: 'action', action, payload });
      return;
    }
    const actorIdx = state.mode === 'online'
      ? mySeatIndex
      : state.mode === 'ai'
        ? 0
        : state.currentTurn;
    if (state.mode === 'local' && action !== 'chat' && action !== 'emote') {
      const actor = state.players[actorIdx];
      if (!actor || actor.isAI) return;
    }
    handlePlayerAction(actorIdx, action, payload);
  }

  function handlePlayerAction(actorIdx, action, payload) {
    if (!state || !isAuthoritative()) return;

    if (action === 'chat') {
      const text = String(payload?.text || '').trim().slice(0, 80);
      const p = state.players[actorIdx];
      if (p && text) {
        addLog(`${p.name}：${text}`, 'chat');
        syncStateToGuests();
      }
      return;
    }

    if (action === 'emote') {
      const p = state.players[actorIdx];
      const text = String(payload?.emote || '').slice(0, 24);
      if (p && text) {
        broadcastEvent({ floatText: `${p.name}：${text}`, floatKind: 'emote', sound: 'step' });
      }
      return;
    }

    if (action === 'takeoverAI' && state.mode === 'online' && myRole === 'host') {
      if (actorIdx !== 0 || state.players[0]?.peerId !== 'host') return;
      const target = state.players[Number(payload?.seatIdx)];
      if (target && target.id !== 0 && !target.isAI && !target.bankrupt) {
        target.isAI = true;
        target.online = true;
        addLog(`房主已将「${target.name}」交由 AI 商贾托管。`, 'event');
        syncStateToGuests();
      }
      return;
    }

    // Turn-bound actions below
    if (actorIdx !== state.currentTurn) return;
    const player = state.players[actorIdx];
    if (!player || player.bankrupt) return;

    if (action === 'roll' && state.phase === 'ROLL') {
      performRoll(player);
      return;
    }

    if (action === 'payBail' && state.phase === 'ROLL' && player.jailTurns > 0) {
      if (player.cash < 100) return;
      player.cash -= 100;
      state.pool += 100;
      player.jailTurns = 0;
      addLog(`${player.name} 缴纳 100 两保释出大理寺，可正常掷骰！`, 'event');
      broadcastEvent({ sound: 'pay', floatText: `${player.name} 保释 -100 两`, floatKind: 'loss' });
      state.turnPrompt = `${player.name} 已出大理寺，请掷双骰前行`;
      syncStateToGuests();
      return;
    }

    if (action === 'buy' && state.phase === 'DECISION' && state.pendingDecision?.type === 'buy') {
      const tile = getTile(state.pendingDecision.tileId);
      if (tile && !state.props[tile.id] && player.cash >= tile.price) {
        player.cash -= tile.price;
        state.props[tile.id] = { owner: player.id, level: 0, mortgaged: false };
        addLog(`${player.name} 斥资 ${tile.price} 两买下「${tile.name}」地契！`, 'event');
        broadcastEvent({ sound: 'build', floatText: `购得 ${tile.name} -${tile.price} 两`, floatKind: 'loss' });
      }
      state.pendingDecision = null;
      finishAfterLanding(player);
      return;
    }

    if (action === 'upgrade' && state.phase === 'DECISION' && state.pendingDecision?.type === 'upgrade') {
      const tile = getTile(state.pendingDecision.tileId);
      const prop = state.props[tile.id];
      if (tile && prop && prop.owner === player.id && !prop.mortgaged && prop.level < 4 && player.cash >= tile.buildCost) {
        player.cash -= tile.buildCost;
        prop.level += 1;
        const bName = DATA.BUILD_NAMES[prop.level];
        addLog(`${player.name} 在「${tile.name}」斥资 ${tile.buildCost} 两扩建为【${bName}】！`, 'event');
        broadcastEvent({ sound: 'build', floatText: `${tile.name} 升级${bName}`, floatKind: 'gain' });
      }
      state.pendingDecision = null;
      finishAfterLanding(player);
      return;
    }

    if (action === 'skip' && state.phase === 'DECISION') {
      const tile = getTile(state.pendingDecision?.tileId);
      if (tile) addLog(`${player.name} 暂不操作「${tile.name}」。`);
      state.pendingDecision = null;
      finishAfterLanding(player);
      return;
    }

    if (action === 'mortgage' && (state.phase === 'ROLL' || state.phase === 'DEBT' || state.phase === 'END_TURN')) {
      const tileId = Number(payload?.tileId);
      const tile = getTile(tileId);
      const prop = state.props[tileId];
      if (!tile || !prop || prop.owner !== player.id || prop.mortgaged) return;
      const gain = getMortgageValue(tile, prop);
      prop.level = 0;
      prop.mortgaged = true;
      player.cash += gain;
      addLog(`${player.name} 抵押「${tile.name}」筹得现银 +${gain} 两。`);
      broadcastEvent({ sound: 'coin', floatText: `抵押筹银 +${gain} 两`, floatKind: 'gain' });
      if (state.phase === 'DEBT' && state.pendingDebt) {
        if (player.cash >= state.pendingDebt.amount) {
          state.turnPrompt = `${player.name} 已筹足现银，请点击「支付 ${state.pendingDebt.amount} 两」清偿`;
        } else if (getMaxPossibleCash(player.id) < state.pendingDebt.amount) {
          state.turnPrompt = `${player.name} 现银与可抵押产业均不足以清偿 ${state.pendingDebt.amount} 两，请宣告破产`;
        }
      }
      syncStateToGuests();
      return;
    }

    if (action === 'redeem' && (state.phase === 'ROLL' || state.phase === 'END_TURN')) {
      const tileId = Number(payload?.tileId);
      const tile = getTile(tileId);
      const prop = state.props[tileId];
      if (!tile || !prop || prop.owner !== player.id || !prop.mortgaged) return;
      const cost = getRedeemCost(tile);
      if (player.cash < cost) return;
      player.cash -= cost;
      prop.mortgaged = false;
      addLog(`${player.name} 斥资 ${cost} 两赎回「${tile.name}」地契。`);
      broadcastEvent({ sound: 'build', floatText: `赎回 ${tile.name} -${cost} 两`, floatKind: 'loss' });
      syncStateToGuests();
      return;
    }

    if (action === 'payDebt' && state.phase === 'DEBT' && state.pendingDebt) {
      if (player.cash < state.pendingDebt.amount) return;
      settleDebt(player, state.pendingDebt);
      return;
    }

    if (action === 'autoMortgage' && state.phase === 'DEBT' && state.pendingDebt) {
      mortgageUntilCovered(player, state.pendingDebt.amount);
      if (player.cash >= state.pendingDebt.amount) {
        settleDebt(player, state.pendingDebt);
      } else {
        state.turnPrompt = `${player.name} 已无更多可抵押产业，仍不足 ${state.pendingDebt.amount} 两，仅可宣告破产`;
        broadcastEvent({ sound: 'pay', floatText: '资产仍不足，须宣告破产', floatKind: 'loss' });
        syncStateToGuests();
      }
      return;
    }

    if (action === 'bankrupt' && state.phase === 'DEBT' && state.pendingDebt) {
      if (player.cash >= state.pendingDebt.amount) return;
      declareBankruptcy(player, state.pendingDebt);
      return;
    }

    if (action === 'endTurn' && state.phase === 'END_TURN') {
      advanceToNextPlayer();
    }
  }

  function performRoll(player) {
    state.rolling = true;
    state.phase = 'MOVING';
    state.hasExtraRoll = false;
    state.pendingCard = null;
    state.turnPrompt = `${player.name} 正在掷骰…`;
    broadcastEvent({ sound: 'dice' });
    syncStateToGuests();

    timers.roll = setTimeout(() => {
      if (!state) return;
      const d1 = 1 + Math.floor(Math.random() * 6);
      const d2 = 1 + Math.floor(Math.random() * 6);
      const sum = d1 + d2;
      const isDouble = d1 === d2;
      state.dice = [d1, d2];
      state.rolling = false;

      // Case 1: Player is in Jail (大理寺禁足)
      if (player.jailTurns > 0) {
        if (isDouble) {
          player.jailTurns = 0;
          addLog(`${player.name} 掷出双骰 [${d1}+${d2}]，顺利离开大理寺前行 ${sum} 步！`, 'event');
          animateSteps(player, sum, sum, false);
        } else {
          player.jailTurns -= 1;
          if (player.jailTurns === 0) {
            const bail = Math.min(Math.max(0, player.cash), 100);
            player.cash -= bail;
            state.pool += bail;
            addLog(`${player.name} 掷出 [${d1}+${d2}]，禁足期满缴 ${bail} 两后出狱前行 ${sum} 步。`, 'event');
            animateSteps(player, sum, sum, false);
          } else {
            addLog(`${player.name} 掷出 [${d1}+${d2}] 未成双骰，仍须在大理寺静候 ${player.jailTurns} 回合。`);
            state.phase = 'END_TURN';
            state.turnPrompt = `${player.name} 未能掷出双骰，结束本回合`;
            syncStateToGuests();
          }
        }
        return;
      }

      // Case 2: Normal turn
      if (isDouble) {
        state.doublesStreak += 1;
        if (state.doublesStreak >= 3) {
          state.doublesStreak = 0;
          addLog(`${player.name} 连续三次掷出双骰，被官府请入「大理寺禁足」！`, 'event');
          sendPlayerToJail(player);
          return;
        }
        state.hasExtraRoll = true;
        addLog(`${player.name} 掷出双骰 [${d1}+${d2}=${sum}]，前行后可再掷一次！`, 'event');
      } else {
        state.doublesStreak = 0;
        addLog(`${player.name} 掷出 [${d1}+${d2}=${sum}] 点。`);
      }

      animateSteps(player, sum, sum, true);
    }, 460);
  }

  function animateSteps(player, steps, diceSum, allowStartBonus) {
    let remaining = Math.abs(steps);
    const dir = steps >= 0 ? 1 : -1;

    const tick = () => {
      if (!state) return;
      if (remaining <= 0) {
        resolveLanding(player, getTile(player.pos), diceSum);
        return;
      }
      const nextPos = (player.pos + dir + DATA.TILES.length) % DATA.TILES.length;
      if (dir > 0 && nextPos === 0 && allowStartBonus) {
        player.cash += 300;
        addLog(`${player.name} 经过「京城启程」，领取俸禄 +300 两！`, 'event');
        broadcastEvent({ sound: 'coin', floatText: `${player.name} 俸禄 +300 两`, floatKind: 'gain' });
      }
      player.pos = nextPos;
      remaining -= 1;
      broadcastEvent({ sound: 'step' });
      syncStateToGuests();
      timers.step = setTimeout(tick, 130);
    };
    tick();
  }

  function sendPlayerToJail(player) {
    player.pos = 7;
    player.jailTurns = 2;
    state.hasExtraRoll = false;
    state.doublesStreak = 0;
    state.phase = 'END_TURN';
    state.turnPrompt = `${player.name} 已入大理寺禁足`;
    broadcastEvent({ sound: 'pay', floatText: `${player.name} 入大理寺禁足`, floatKind: 'loss' });
    syncStateToGuests();
  }

  function resolveLanding(player, tile, diceSum) {
    if (!tile) {
      finishAfterLanding(player);
      return;
    }

    if (tile.type === 'start') {
      player.cash += 100;
      addLog(`${player.name} 恰好停驻「京城启程」，额外获赏 +100 两！`, 'event');
      broadcastEvent({ sound: 'coin', floatText: '停驻犒赏 +100 两', floatKind: 'gain' });
      finishAfterLanding(player);
      return;
    }

    if (tile.type === 'jail') {
      addLog(`${player.name} 途经大理寺探访，安然无恙。`);
      finishAfterLanding(player);
      return;
    }

    if (tile.type === 'gotojail') {
      addLog(`${player.name} 遇「官府稽查」，直接移送大理寺禁足！`, 'event');
      sendPlayerToJail(player);
      return;
    }

    if (tile.type === 'park') {
      const bonus = state.pool;
      player.cash += bonus;
      state.pool = 100;
      addLog(`${player.name} 踏入「兰亭雅集」，欢喜领走全部赏银池 +${bonus} 两！`, 'event');
      broadcastEvent({ sound: 'coin', floatText: `兰亭赏银 +${bonus} 两`, floatKind: 'gain' });
      finishAfterLanding(player);
      return;
    }

    if (tile.type === 'tax') {
      const tax = Math.min(tile.amount, Math.max(80, Math.floor(computeNetWorth(player.id) * 0.08)));
      chargePlayer(player, tax, null, `缴纳「${tile.name}」商税`);
      return;
    }

    if (tile.type === 'fate') {
      drawFateCard(player, diceSum);
      return;
    }

    // Buyable tiles: city | station | guild
    const prop = state.props[tile.id];
    if (!prop) {
      if (player.cash >= tile.price) {
        state.phase = 'DECISION';
        state.pendingDecision = { type: 'buy', tileId: tile.id, cost: tile.price };
        state.turnPrompt = `${player.name} 抵达无主「${tile.name}」，可斥资 ${tile.price} 两买下地契`;
        syncStateToGuests();
      } else {
        addLog(`${player.name} 抵达「${tile.name}」，但银两不足 ${tile.price} 两。`);
        finishAfterLanding(player);
      }
      return;
    }

    if (prop.owner === player.id) {
      if (tile.type === 'city' && !prop.mortgaged && prop.level < 4 && player.cash >= tile.buildCost) {
        const nextName = DATA.BUILD_NAMES[prop.level + 1];
        state.phase = 'DECISION';
        state.pendingDecision = { type: 'upgrade', tileId: tile.id, cost: tile.buildCost, nextName };
        state.turnPrompt = `${player.name} 回到自家「${tile.name}」，可斥资 ${tile.buildCost} 两扩建【${nextName}】`;
        syncStateToGuests();
      } else {
        addLog(`${player.name} 巡视自家产业「${tile.name}」。`);
        finishAfterLanding(player);
      }
      return;
    }

    // Landed on another player's property
    if (prop.mortgaged) {
      addLog(`「${tile.name}」目前处于抵押状态，${player.name} 免缴过路银。`);
      finishAfterLanding(player);
      return;
    }

    const owner = state.players[prop.owner];
    if (!owner || owner.bankrupt) {
      finishAfterLanding(player);
      return;
    }

    const rent = computeRent(tile, diceSum);
    chargePlayer(player, rent, owner.id, `向 ${owner.name} 支付「${tile.name}」过路银`);
  }

  function drawFateCard(player, diceSum) {
    const cards = DATA.FATE_CARDS || [];
    if (!cards.length) {
      finishAfterLanding(player);
      return;
    }
    const card = cards[Math.floor(Math.random() * cards.length)];
    const isNeg = ['tax', 'payAll', 'repair', 'jail'].includes(card.kind) || (card.kind === 'moveRel' && card.delta < 0);
    const isMoveCard = card.kind === 'moveTo' || card.kind === 'moveRel';
    state.pendingCard = {
      id: card.id,
      title: card.title,
      text: card.text,
      effect: card.effect,
      isNeg,
      isMoveCard,
      actorId: player.id,
      actorIsAI: Boolean(player.isAI),
      playerName: player.name,
      seq: state.seq + 1
    };
    addLog(`${player.name} 抽得奇遇签【${card.title}】：${card.effect}`, 'event');
    broadcastEvent({ sound: 'card' });

    if (card.kind === 'cash') {
      player.cash += card.value;
      if (card.extraRoll) {
        state.hasExtraRoll = true;
      }
      const msg = card.extraRoll
        ? `${card.title} +${card.value} 两 · 再掷一次`
        : `${card.title} +${card.value} 两`;
      broadcastEvent({ sound: 'coin', floatText: msg, floatKind: 'gain' });
      finishAfterLanding(player);
      return;
    }

    if (card.kind === 'collectAll') {
      let total = 0;
      state.players.forEach((other) => {
        if (other.id === player.id || other.bankrupt) return;
        const paid = Math.min(Math.max(0, other.cash), card.value);
        other.cash -= paid;
        total += paid;
      });
      player.cash += total;
      broadcastEvent({ sound: 'coin', floatText: `收同行贺礼 +${total} 两`, floatKind: 'gain' });
      finishAfterLanding(player);
      return;
    }

    if (card.kind === 'payAll') {
      const others = state.players.filter((o) => o.id !== player.id && !o.bankrupt);
      const total = others.length * card.value;
      if (player.cash >= total) {
        player.cash -= total;
        others.forEach((o) => { o.cash += card.value; });
        broadcastEvent({ sound: 'pay', floatText: `雅宴赠银 -${total} 两`, floatKind: 'loss' });
        finishAfterLanding(player);
      } else {
        chargePlayer(player, total, null, `支付【${card.title}】雅宴茶资`, {
          creditorMode: 'allOthers',
          perOther: card.value
        });
      }
      return;
    }

    if (card.kind === 'tax') {
      chargePlayer(player, card.value, null, `支付【${card.title}】`);
      return;
    }

    if (card.kind === 'repair') {
      let levels = 0;
      Object.values(state.props).forEach((p) => {
        if (p && p.owner === player.id && !p.mortgaged) levels += (p.level || 0);
      });
      const cost = levels * card.value;
      if (cost <= 0) {
        addLog(`${player.name} 尚无扩建商铺，免缴修缮费。`);
        finishAfterLanding(player);
      } else {
        chargePlayer(player, cost, null, `支付 ${levels} 级商铺修缮费`);
      }
      return;
    }

    if (card.kind === 'jail') {
      sendPlayerToJail(player);
      return;
    }

    if (card.kind === 'moveTo') {
      const steps = (card.target - player.pos + DATA.TILES.length) % DATA.TILES.length;
      if (steps === 0) {
        if (card.target === 0 && card.collectStart) {
          player.cash += 300;
          broadcastEvent({ sound: 'coin', floatText: '俸禄 +300 两', floatKind: 'gain' });
          resolveLanding(player, getTile(0), diceSum);
        } else {
          finishAfterLanding(player);
        }
      } else {
        state.phase = 'MOVING';
        syncStateToGuests();
        const delay = player.isAI ? 420 : 1050;
        timers.step = setTimeout(() => animateSteps(player, steps, diceSum, Boolean(card.collectStart)), delay);
      }
      return;
    }

    if (card.kind === 'moveRel') {
      state.phase = 'MOVING';
      syncStateToGuests();
      const delay = player.isAI ? 420 : 1050;
      timers.step = setTimeout(() => animateSteps(player, card.delta, diceSum, card.delta > 0), delay);
    }
  }

  function chargePlayer(player, amount, creditorIdx, reason, extraOpts) {
    if (amount <= 0) {
      finishAfterLanding(player);
      return;
    }
    if (player.cash >= amount) {
      player.cash -= amount;
      if (creditorIdx !== null && creditorIdx !== undefined) {
        state.players[creditorIdx].cash += amount;
      } else {
        state.pool += amount;
      }
      addLog(`${player.name} ${reason} ${amount} 两。`, 'event');
      broadcastEvent({ sound: 'pay', floatText: `${player.name} -${amount} 两`, floatKind: 'loss' });
      finishAfterLanding(player);
    } else {
      state.phase = 'DEBT';
      state.pendingDebt = {
        amount,
        creditorIndex: creditorIdx,
        creditorMode: extraOpts?.creditorMode || null,
        perOther: extraOpts?.perOther || 0,
        reason
      };
      const canCover = getMaxPossibleCash(player.id) >= amount;
      state.turnPrompt = canCover
        ? `${player.name} 需${reason} ${amount} 两，当前现银不足，请抵押筹银`
        : `${player.name} 需${reason} ${amount} 两，现银与可抵押产业均不足，仅可宣告破产`;
      addLog(`${player.name} 现银不足，须筹银 ${amount} 两以${reason}！`, 'event');
      broadcastEvent({ sound: 'pay', floatText: `需筹银 ${amount} 两`, floatKind: 'loss' });
      syncStateToGuests();
    }
  }

  function settleDebt(player, debt) {
    player.cash -= debt.amount;
    if (debt.creditorMode === 'allOthers') {
      const others = state.players.filter((o) => o.id !== player.id && !o.bankrupt);
      let paidOut = 0;
      others.forEach((o) => {
        const share = debt.perOther || Math.floor(debt.amount / Math.max(1, others.length));
        o.cash += share;
        paidOut += share;
      });
      if (debt.amount > paidOut) {
        state.pool += (debt.amount - paidOut);
      }
    } else if (debt.creditorIndex !== null && debt.creditorIndex !== undefined && state.players[debt.creditorIndex]) {
      state.players[debt.creditorIndex].cash += debt.amount;
    } else {
      state.pool += debt.amount;
    }
    addLog(`${player.name} 筹足银两，已${debt.reason} ${debt.amount} 两。`, 'event');
    broadcastEvent({ sound: 'pay', floatText: `已清偿 -${debt.amount} 两`, floatKind: 'loss' });
    state.pendingDebt = null;
    finishAfterLanding(player);
  }

  function mortgageUntilCovered(player, targetAmount) {
    const owned = Object.keys(state.props)
      .map((id) => ({ id: Number(id), tile: getTile(Number(id)), prop: state.props[id] }))
      .filter((x) => x.prop && x.prop.owner === player.id && !x.prop.mortgaged)
      .sort((a, b) => (a.prop.level - b.prop.level) || (a.tile.price - b.tile.price));

    for (let i = 0; i < owned.length && player.cash < targetAmount; i++) {
      const { tile, prop } = owned[i];
      const gain = getMortgageValue(tile, prop);
      prop.level = 0;
      prop.mortgaged = true;
      player.cash += gain;
      addLog(`${player.name} 抵押「${tile.name}」筹银 +${gain} 两。`);
    }
  }

  function declareBankruptcy(player, debt) {
    // Liquidate any remaining unmortgaged assets into creditor payout consistently for both human & AI
    mortgageUntilCovered(player, debt ? debt.amount : Infinity);
    const leftover = Math.max(0, player.cash);
    player.cash = 0;
    player.bankrupt = true;
    if (debt && debt.creditorMode === 'allOthers') {
      const others = state.players.filter((o) => o.id !== player.id && !o.bankrupt);
      if (others.length > 0) {
        const share = Math.floor(leftover / others.length);
        others.forEach((o) => { o.cash += share; });
        state.pool += (leftover - share * others.length);
      } else {
        state.pool += leftover;
      }
    } else if (debt && debt.creditorIndex !== null && debt.creditorIndex !== undefined && state.players[debt.creditorIndex]) {
      state.players[debt.creditorIndex].cash += leftover;
    } else {
      state.pool += leftover;
    }
    Object.keys(state.props).forEach((tid) => {
      if (state.props[tid]?.owner === player.id) {
        delete state.props[tid];
      }
    });
    state.pendingDebt = null;
    state.hasExtraRoll = false;
    addLog(`「${player.name}」资不抵债宣告破产，名下地契重归九州商市！`, 'event');
    broadcastEvent({ sound: 'pay', floatText: `${player.name} 宣告破产`, floatKind: 'loss' });

    const alive = state.players.filter((p) => !p.bankrupt);
    if (alive.length <= 1) {
      finishGame('商战独尊 · 其余商贾均已破产');
      return;
    }
    advanceToNextPlayer();
  }

  function finishAfterLanding(player) {
    if (player.bankrupt) {
      advanceToNextPlayer();
      return;
    }
    if (state.hasExtraRoll && player.jailTurns === 0) {
      state.hasExtraRoll = false;
      state.phase = 'ROLL';
      state.turnPrompt = `${player.name} 喜得额外气运，请再掷一次！`;
      syncStateToGuests();
      return;
    }
    state.phase = 'END_TURN';
    state.turnPrompt = `${player.name} 行商毕，可查账抵押或点击「结束回合」`;
    syncStateToGuests();
  }

  function advanceToNextPlayer() {
    const total = state.players.length;
    const prevIdx = state.currentTurn;
    let nextIdx = (prevIdx + 1) % total;
    let wrapped = nextIdx <= prevIdx;
    let tries = 0;
    while (state.players[nextIdx].bankrupt && tries < total) {
      const prevStep = nextIdx;
      nextIdx = (nextIdx + 1) % total;
      if (nextIdx <= prevStep) wrapped = true;
      tries++;
    }

    if (state.players[nextIdx].bankrupt) {
      finishGame('商战结业');
      return;
    }

    if (wrapped) {
      state.round += 1;
      if (state.maxRounds > 0 && state.round > state.maxRounds) {
        finishGame(`满 ${state.maxRounds} 回合封榜结业，按总资产定九州首富`);
        return;
      }
    }

    state.currentTurn = nextIdx;
    state.phase = 'ROLL';
    state.doublesStreak = 0;
    state.hasExtraRoll = false;
    state.pendingDecision = null;
    state.pendingDebt = null;
    state.pendingCard = null;
    const nextP = state.players[nextIdx];
    state.turnPrompt = nextP.jailTurns > 0
      ? `${nextP.name} 正在大理寺禁足（余 ${nextP.jailTurns} 回合），可保释或掷双骰`
      : `轮到 ${nextP.name} 行商，请掷双骰`;
    syncStateToGuests();
  }

  function finishGame(reason) {
    clearGameTimers();
    state.phase = 'GAME_OVER';
    const rankings = state.players.map((p) => ({
      id: p.id,
      name: p.name,
      seal: p.seal,
      color: p.color,
      bankrupt: p.bankrupt,
      cash: p.cash,
      propsCount: countOwnedProps(p.id),
      netWorth: p.bankrupt ? 0 : computeNetWorth(p.id)
    })).sort((a, b) => (Number(a.bankrupt) - Number(b.bankrupt)) || (b.netWorth - a.netWorth));

    state.winnerRankings = { reason, rankings };
    addLog(`封榜结业！恭喜「${rankings[0].name}」荣登九州首富（总资产 ${rankings[0].netWorth} 两）！`, 'event');
    broadcastEvent({ sound: 'win', floatText: `首富：${rankings[0].name}`, floatKind: 'gain' });
    syncStateToGuests();
  }

  /* ------------------------------------------------------------------------
     Smart AI Merchant Decision Maker
     ------------------------------------------------------------------------ */
  function scheduleAiIfNeeded() {
    clearTimeout(timers.ai);
    if (!state || !isAuthoritative()) return;
    if (state.phase === 'MOVING' || state.phase === 'GAME_OVER') return;
    const cur = state.players[state.currentTurn];
    if (!cur || cur.bankrupt || !cur.isAI) return;

    timers.ai = setTimeout(() => {
      if (!state || state.players[state.currentTurn] !== cur) return;

      if (state.phase === 'ROLL') {
        if (cur.jailTurns > 0 && cur.cash >= 600) {
          handlePlayerAction(cur.id, 'payBail');
        } else {
          handlePlayerAction(cur.id, 'roll');
        }
        return;
      }

      if (state.phase === 'DECISION' && state.pendingDecision) {
        const dec = state.pendingDecision;
        const tile = getTile(dec.tileId);
        const reserve = dec.type === 'buy' ? 180 : 320;
        const dist = DATA.DISTRICTS[tile?.district];
        const almostMonopoly = dec.type === 'buy'
          ? Boolean(dist && dist.tiles.length >= 2 && dist.tiles.some((tid) => tid !== tile.id && state.props[tid]?.owner === cur.id))
          : Boolean(dist && hasDistrictMonopoly(cur.id, tile.district));
        const minReserve = dec.type === 'buy' ? 80 : 200;
        const shouldAct = cur.cash - dec.cost >= reserve || (almostMonopoly && cur.cash - dec.cost >= minReserve);
        handlePlayerAction(cur.id, shouldAct ? dec.type : 'skip');
        return;
      }

      if (state.phase === 'DEBT' && state.pendingDebt) {
        mortgageUntilCovered(cur, state.pendingDebt.amount);
        if (cur.cash >= state.pendingDebt.amount) {
          handlePlayerAction(cur.id, 'payDebt');
        } else {
          handlePlayerAction(cur.id, 'bankrupt');
        }
        return;
      }

      if (state.phase === 'END_TURN') {
        // Redeem a mortgaged property if AI has comfortable cash
        if (cur.cash >= 900) {
          const mortTid = Object.keys(state.props).find((tid) => {
            const p = state.props[tid];
            return p && p.owner === cur.id && p.mortgaged && cur.cash >= getRedeemCost(getTile(Number(tid))) + 450;
          });
          if (mortTid) {
            handlePlayerAction(cur.id, 'redeem', { tileId: Number(mortTid) });
            return;
          }
        }
        handlePlayerAction(cur.id, 'endTurn');
      }
    }, 680);
  }

  /* ------------------------------------------------------------------------
     Board & UI Rendering
     ------------------------------------------------------------------------ */
  let boardBuilt = false;

  function getLocalViewerSeat() {
    if (!state) return 0;
    if (state.mode === 'online') return mySeatIndex;
    if (state.mode === 'ai') return 0;
    return state.currentTurn;
  }

  function buildBoardDomOnce() {
    if (boardBuilt) return;
    const grid = document.getElementById('boardGrid');
    const center = document.getElementById('boardCenter');
    if (!grid || !center) return;

    DATA.TILES.forEach((tile) => {
      const el = document.createElement('div');
      el.className = 'tile';
      el.id = `tile-${tile.id}`;
      el.style.gridRow = String(tile.row);
      el.style.gridColumn = String(tile.col);
      const isCorner = ['start', 'jail', 'park', 'gotojail'].includes(tile.type);
      if (isCorner) el.classList.add('is-corner');

      const dist = tile.district ? DATA.DISTRICTS[tile.district] : null;
      const hasBand = tile.type === 'city' && dist;
      if (!hasBand) el.classList.add('no-band');

      const distTip = hasBand
        ? (dist.tiles.length >= 2
          ? `${dist.name}（共 ${dist.tiles.length} 城，集齐同色横杠城池空地租 ×1.5）`
          : `${dist.name}（皇城御坊）`)
        : '';
      const bandHtml = hasBand
        ? `<div class="tile-band" id="band-${tile.id}" style="background:${dist.color}" title="${escHtml(distTip)}">${escHtml(dist.short || '')}</div>`
        : '';
      const buyable = ['city', 'station', 'guild'].includes(tile.type);
      const ownerTagHtml = buyable
        ? `<span class="tile-owner-tag" id="ownertag-${tile.id}"></span>`
        : '';
      const iconHtml = tile.icon ? `<div class="tile-icon">${tile.icon}</div>` : '';
      const priceHtml = tile.price ? `<div class="tile-price" id="price-${tile.id}">售${tile.price}两</div>` : '';

      el.innerHTML = `
        ${bandHtml}
        ${ownerTagHtml}
        ${iconHtml}
        <div class="tile-name">${escHtml(tile.name)}</div>
        <div class="tile-builds" id="builds-${tile.id}"></div>
        ${priceHtml}
        <div class="tile-owner-bar" id="owner-${tile.id}"></div>
        <div class="tile-tokens" id="tokens-${tile.id}"></div>
      `;

      el.addEventListener('click', () => openTileInspector(tile.id));
      grid.insertBefore(el, center);
    });
    boardBuilt = true;
  }

  function renderAll() {
    if (!state) return;
    renderBoardState();
    renderCenterControls();
    renderPlayersList();
    renderLogs();
    renderDeedsList();
    renderModalsIfNeeded();
  }

  function renderBoardState() {
    const curPlayer = state.players[state.currentTurn];
    const viewerSeat = getLocalViewerSeat();
    const grid = document.getElementById('boardGrid');
    if (grid) {
      grid.classList.toggle('has-owner-hl', highlightedOwnerId !== null);
    }

    DATA.TILES.forEach((tile) => {
      const el = document.getElementById(`tile-${tile.id}`);
      if (!el) return;
      const prop = state.props[tile.id];
      const owner = prop ? state.players[prop.owner] : null;
      const isOwned = Boolean(prop && owner);

      el.classList.toggle('is-current', Boolean(curPlayer && !curPlayer.bankrupt && curPlayer.pos === tile.id));
      el.classList.toggle('is-owned', isOwned);
      el.classList.toggle('is-mine', Boolean(isOwned && prop.owner === viewerSeat));
      el.classList.toggle('is-hl-owner', Boolean(isOwned && highlightedOwnerId === prop.owner));
      el.classList.toggle('is-mortgaged', Boolean(prop && prop.mortgaged));
      if (isOwned) {
        el.style.setProperty('--owner-color', owner.color);
      } else {
        el.style.removeProperty('--owner-color');
      }

      const band = document.getElementById(`band-${tile.id}`);
      if (band && tile.district) {
        const dist = DATA.DISTRICTS[tile.district];
        const mono = Boolean(prop && hasDistrictMonopoly(prop.owner, tile.district));
        band.classList.toggle('has-monopoly', mono);
        if (dist && dist.short) {
          band.textContent = mono ? `★${dist.short}` : dist.short;
        }
      }

      const ownerTag = document.getElementById(`ownertag-${tile.id}`);
      if (ownerTag) {
        if (isOwned) {
          ownerTag.textContent = owner.seal;
          ownerTag.style.background = owner.color;
          ownerTag.title = `东家：${owner.name}${prop.mortgaged ? '（已抵押）' : ''}`;
        } else {
          ownerTag.textContent = '';
          ownerTag.style.background = 'transparent';
        }
      }

      const ownerBar = document.getElementById(`owner-${tile.id}`);
      if (ownerBar) {
        ownerBar.style.background = isOwned ? owner.color : 'transparent';
      }

      const priceEl = document.getElementById(`price-${tile.id}`);
      if (priceEl && tile.price) {
        if (!isOwned) {
          priceEl.textContent = `售${tile.price}两`;
          priceEl.classList.remove('is-rent');
        } else if (prop.mortgaged) {
          priceEl.textContent = '已抵押';
          priceEl.classList.remove('is-rent');
        } else if (tile.type === 'guild') {
          const mult = countOwnerByType(prop.owner, 'guild') >= 2 ? 30 : 15;
          priceEl.textContent = `租${mult}×骰`;
          priceEl.classList.add('is-rent');
        } else {
          priceEl.textContent = `租${computeRent(tile, 7)}两`;
          priceEl.classList.add('is-rent');
        }
      }

      const buildsWrap = document.getElementById(`builds-${tile.id}`);
      if (buildsWrap) {
        if (prop && prop.level > 0) {
          const shortLabel = (DATA.BUILD_SHORT && DATA.BUILD_SHORT[prop.level]) || `Lv${prop.level}`;
          const fullLabel = DATA.BUILD_NAMES[prop.level] || '';
          buildsWrap.innerHTML = `<span class="build-badge${prop.level >= 4 ? ' is-max' : ''}" title="${escHtml(fullLabel)}">${escHtml(shortLabel)}</span>`;
        } else {
          buildsWrap.innerHTML = '';
        }
      }

      const tokensWrap = document.getElementById(`tokens-${tile.id}`);
      if (tokensWrap) {
        const here = state.players.filter((p) => !p.bankrupt && p.pos === tile.id);
        tokensWrap.innerHTML = here.map((p) => {
          const isAct = p.id === state.currentTurn;
          const jailed = p.jailTurns > 0 && tile.id === 7;
          return `<span class="piece-token${isAct ? ' is-active' : ''}${jailed ? ' is-jailed' : ''}" style="background:${p.color}" title="${escHtml(p.name)}">${p.seal}</span>`;
        }).join('');
      }
    });
  }

  function renderDecisionPreview(cur) {
    const preview = document.getElementById('decisionPreview');
    if (!preview) return;
    if (state.phase !== 'DECISION' || !state.pendingDecision || !canLocalControlCurrentTurn()) {
      preview.hidden = true;
      preview.innerHTML = '';
      return;
    }

    const dec = state.pendingDecision;
    const tile = getTile(dec.tileId);
    const dist = tile.district ? DATA.DISTRICTS[tile.district] : null;
    const afterCash = cur.cash - dec.cost;

    if (dec.type === 'buy') {
      let extraInfo = '';
      if (tile.type === 'city' && dist) {
        const ownedInDist = dist.tiles.filter((tid) => state.props[tid]?.owner === cur.id).length;
        extraInfo = dist.tiles.length >= 2
          ? `同色商区 ${ownedInDist + 1}/${dist.tiles.length} 城${ownedInDist + 1 === dist.tiles.length ? '（购入即垄断 ×1.5！）' : ''}`
          : '皇城绝版单城';
      } else if (tile.type === 'station') {
        const cnt = countOwnerByType(cur.id, 'station') + 1;
        extraInfo = `购后持 ${cnt} 座驿站（过路租 ${[0, 50, 100, 200, 400][Math.min(4, cnt)]}两）`;
      } else if (tile.type === 'guild') {
        const cnt = countOwnerByType(cur.id, 'guild') + 1;
        extraInfo = `过路租 = 骰子点数 × ${cnt >= 2 ? 30 : 15}`;
      }
      const initRent = tile.type === 'city' ? `${tile.rents[0]}两` : tile.type === 'station' ? '50~400两' : '骰×15~30';
      preview.innerHTML = `
        <div class="dp-head">
          <span class="dp-title">
            ${dist ? `<span class="dp-dist-pill" style="background:${dist.color}">${escHtml(dist.name)}</span>` : ''}
            <span>${escHtml(tile.name)}</span>
          </span>
          <span class="side-meta">${escHtml(extraInfo)}</span>
        </div>
        <div class="dp-meta">
          <span>售价 <strong>${dec.cost}两</strong></span>
          <span>初始租金 <strong>${initRent}</strong></span>
          <span>购后余银 <strong>${afterCash}两</strong></span>
        </div>
      `;
    } else {
      const prop = state.props[tile.id];
      const curLv = prop ? prop.level : 0;
      const curRent = tile.rents[curLv];
      const nextRent = tile.rents[curLv + 1];
      preview.innerHTML = `
        <div class="dp-head">
          <span class="dp-title">
            ${dist ? `<span class="dp-dist-pill" style="background:${dist.color}">${escHtml(dist.name)}</span>` : ''}
            <span>${escHtml(tile.name)} · 扩建【${escHtml(dec.nextName)}】</span>
          </span>
        </div>
        <div class="dp-meta">
          <span>租金 <strong>${curRent}两 → ${nextRent}两</strong></span>
          <span>费用 <strong>${dec.cost}两</strong></span>
          <span>余银 <strong>${afterCash}两</strong></span>
        </div>
      `;
    }
    preview.hidden = false;
  }

  function renderCenterControls() {
    const roundEl = document.getElementById('roundPill');
    roundEl.textContent = state.maxRounds > 0
      ? `第 ${Math.min(state.round, state.maxRounds)} / ${state.maxRounds} 回合`
      : `第 ${state.round} 回合`;
    document.getElementById('poolAmount').textContent = state.pool;

    const cur = state.players[state.currentTurn];
    const banner = document.getElementById('turnBanner');
    banner.textContent = state.phase === 'GAME_OVER'
      ? '九州商道 · 封榜结业'
      : `轮到 ${cur ? cur.name : ''} 行商`;
    document.getElementById('turnSub').textContent = state.turnPrompt || '';

    const die1 = document.getElementById('die1');
    const die2 = document.getElementById('die2');
    die1.setAttribute('data-val', String(state.dice[0] || 1));
    die2.setAttribute('data-val', String(state.dice[1] || 6));
    die1.classList.toggle('rolling', Boolean(state.rolling));
    die2.classList.toggle('rolling', Boolean(state.rolling));

    renderDecisionPreview(cur);

    const bar = document.getElementById('actionBar');
    if (state.phase === 'GAME_OVER') {
      bar.innerHTML = '<button class="btn btn-vermilion" id="openVictoryAgainBtn" type="button">查看封榜排名</button>';
      document.getElementById('openVictoryAgainBtn')?.addEventListener('click', () => {
        document.getElementById('victoryModal').classList.add('open');
      });
      return;
    }

    if (state.mode === 'online' && myRole === 'guest' && hostDisconnected) {
      bar.innerHTML = '<button class="btn btn-vermilion" id="disconnectBackLobbyBtn" type="button">连接已断开 · 返回大厅</button>';
      document.getElementById('disconnectBackLobbyBtn')?.addEventListener('click', () => {
        document.getElementById('backLobbyBtn')?.click();
      });
      return;
    }

    if (!canLocalControlCurrentTurn()) {
      const msg = cur?.isAI
        ? `${cur.name}（AI 商贾）正在思量行商…`
        : state.phase === 'MOVING'
          ? `${cur?.name || ''} 正在前行…`
          : `静候 ${cur?.name || '对手'} 操作…`;
      bar.innerHTML = `<span class="wait-chip">${escHtml(msg)}</span>`;
      return;
    }

    if (state.phase === 'ROLL') {
      if (cur.jailTurns > 0) {
        bar.innerHTML = `
          <button class="btn btn-vermilion" data-act="roll" type="button">🎲 掷双骰脱困</button>
          <button class="btn btn-gold" data-act="payBail" type="button" ${cur.cash < 100 ? 'disabled' : ''}>缴 100 两保释</button>
        `;
      } else {
        bar.innerHTML = '<button class="btn btn-vermilion" data-act="roll" type="button">🎲 掷骰行商</button>';
      }
    } else if (state.phase === 'DECISION' && state.pendingDecision) {
      const dec = state.pendingDecision;
      const tile = getTile(dec.tileId);
      if (dec.type === 'buy') {
        bar.innerHTML = `
          <button class="btn btn-vermilion" data-act="buy" type="button">购置「${escHtml(tile.name)}」(${dec.cost}两)</button>
          <button class="btn" data-act="skip" type="button">暂不购置</button>
        `;
      } else {
        bar.innerHTML = `
          <button class="btn btn-celadon" data-act="upgrade" type="button">扩建【${escHtml(dec.nextName)}】(${dec.cost}两)</button>
          <button class="btn" data-act="skip" type="button">暂不扩建</button>
        `;
      }
    } else if (state.phase === 'DEBT' && state.pendingDebt) {
      const d = state.pendingDebt;
      const canPay = cur.cash >= d.amount;
      const hasMortgageable = Object.values(state.props).some((p) => p && p.owner === cur.id && !p.mortgaged);
      const mustBankrupt = !canPay && getMaxPossibleCash(cur.id) < d.amount;
      bar.innerHTML = `
        ${canPay ? `<button class="btn btn-vermilion" data-act="payDebt" type="button">支付 ${d.amount} 两</button>` : ''}
        ${!canPay && hasMortgageable ? '<button class="btn btn-gold" data-act="autoMortgage" type="button">一键抵押筹银</button>' : ''}
        ${mustBankrupt ? '<button class="btn" data-act="bankrupt" type="button">宣告破产</button>' : ''}
      `;
    } else if (state.phase === 'END_TURN') {
      bar.innerHTML = '<button class="btn btn-ink" data-act="endTurn" type="button">结束本回合 →</button>';
    } else {
      bar.innerHTML = '';
    }

    bar.querySelectorAll('[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => dispatchAction(btn.dataset.act));
    });
  }

  function renderPlayersList() {
    const wrap = document.getElementById('playersList');
    if (!wrap) return;
    const hintEl = document.getElementById('highlightHint');
    if (hintEl) {
      const hlPlayer = highlightedOwnerId !== null ? state.players[highlightedOwnerId] : null;
      hintEl.textContent = hlPlayer
        ? `正高亮：${hlPlayer.name} 的全部产业（再点取消）`
        : '点击商贾可高亮其全部产业';
    }

    wrap.innerHTML = state.players.map((p) => {
      const isTurn = p.id === state.currentTurn && state.phase !== 'GAME_OVER';
      const isHl = highlightedOwnerId === p.id;
      const netWorth = p.bankrupt ? 0 : computeNetWorth(p.id);
      const ownedList = Object.keys(state.props)
        .map((id) => ({ id: Number(id), tile: getTile(Number(id)), prop: state.props[id] }))
        .filter((x) => x.prop && x.prop.owner === p.id);
      const count = ownedList.length;
      const isMe = (state.mode === 'online' && p.id === mySeatIndex) || (state.mode === 'ai' && p.id === 0);
      const tags = [];
      if (isTurn) tags.push('<span class="p-tag turn">行商中</span>');
      if (p.isAI) tags.push('<span class="p-tag">AI</span>');
      if (p.jailTurns > 0 && !p.bankrupt) tags.push(`<span class="p-tag jail">禁足 ${p.jailTurns}</span>`);
      if (p.bankrupt) tags.push('<span class="p-tag off">已破产</span>');
      if (!p.online && !p.isAI && !p.bankrupt) tags.push('<span class="p-tag off">已断线</span>');

      const showTakeover = state.mode === 'online' && myRole === 'host' && !p.online && !p.isAI && !p.bankrupt;

      const propsHtml = ownedList.map(({ tile, prop }) => {
        const dist = DATA.DISTRICTS[tile.district];
        const lvTxt = prop.level > 0 && DATA.BUILD_SHORT ? `<span class="prop-lv">${escHtml(DATA.BUILD_SHORT[prop.level])}</span>` : '';
        return `<button class="prop-chip${prop.mortgaged ? ' is-mortgaged' : ''}" type="button" data-prop-tile="${tile.id}" title="点击查看「${escHtml(tile.name)}」地契"><span class="prop-dot" style="background:${dist ? dist.color : p.color}"></span>${escHtml(tile.name)}${lvTxt}</button>`;
      }).join('');

      return `
        <div class="player-card${isTurn ? ' is-turn' : ''}${isHl ? ' is-hl-selected' : ''}${p.bankrupt ? ' is-bankrupt' : ''}" data-hl-player="${p.id}" style="border-left-color:${p.color}" title="点击高亮 ${escHtml(p.name)} 名下所有产业">
          <div class="player-top">
            <div class="player-id">
              <span class="player-seal-mini" style="background:${p.color}">${p.seal}</span>
              <span class="player-name">${escHtml(p.name)}${isMe ? '（我）' : ''}</span>
            </div>
            <div class="player-tags">
              ${tags.join('')}
              ${showTakeover ? `<button class="btn btn-xs" data-takeover="${p.id}" type="button">AI 托管</button>` : ''}
            </div>
          </div>
          <div class="player-stats">
            <div><strong class="cash-val">${p.cash}</strong><span>现银 (两)</span></div>
            <div><strong>${netWorth}</strong><span>总资产</span></div>
            <div><strong>${count}</strong><span>名下地契</span></div>
          </div>
          <div class="player-props">${propsHtml}</div>
        </div>
      `;
    }).join('');

    wrap.querySelectorAll('[data-takeover]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        dispatchAction('takeoverAI', { seatIdx: Number(btn.dataset.takeover) });
      });
    });

    wrap.querySelectorAll('[data-prop-tile]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openTileInspector(Number(btn.dataset.propTile));
      });
    });

    wrap.querySelectorAll('[data-hl-player]').forEach((card) => {
      card.addEventListener('click', () => {
        const pid = Number(card.dataset.hlPlayer);
        highlightedOwnerId = highlightedOwnerId === pid ? null : pid;
        renderBoardState();
        renderPlayersList();
      });
    });
  }

  function renderLogs() {
    const wrap = document.getElementById('logList');
    if (!wrap) return;
    wrap.innerHTML = state.logs.map((entry) =>
      `<div class="log-item${entry.kind === 'event' ? ' is-event' : entry.kind === 'chat' ? ' is-chat' : ''}"><span class="log-time">${escHtml(entry.time)}</span>${escHtml(entry.text)}</div>`
    ).join('');
  }

  function renderDeedsList() {
    const wrap = document.getElementById('deedsList');
    if (!wrap) return;
    const targetSeat = state.mode === 'online' ? mySeatIndex : (state.mode === 'ai' ? 0 : state.currentTurn);
    const owner = state.players[targetSeat];
    const titleEl = document.getElementById('deedsTitle');
    if (titleEl) {
      titleEl.textContent = owner ? `${owner.name} 的地契` : '地契与抵押';
    }
    const list = Object.keys(state.props)
      .map((id) => ({ id: Number(id), tile: getTile(Number(id)), prop: state.props[id] }))
      .filter((x) => x.prop && x.prop.owner === targetSeat);

    if (!list.length) {
      wrap.innerHTML = '<div class="deed-empty">名下暂未置业，掷骰买下心仪城池或驿站吧。</div>';
      return;
    }

    wrap.innerHTML = list.map(({ tile, prop }) => {
      const dist = DATA.DISTRICTS[tile.district];
      const lvLabel = tile.type === 'city' ? DATA.BUILD_NAMES[prop.level] : tile.type === 'station' ? '驿站' : '特许';
      const status = prop.mortgaged ? '已抵押' : lvLabel;
      return `
        <div class="deed-row" data-inspect-tile="${tile.id}">
          <div class="deed-row-left">
            <span class="deed-swatch" style="background:${dist ? dist.color : '#666'}"></span>
            <strong>${escHtml(tile.name)}</strong>
            <span class="side-meta">${escHtml(status)}</span>
          </div>
          <span class="side-meta">${prop.mortgaged ? `赎回 ${getRedeemCost(tile)}两` : `抵押 +${getMortgageValue(tile, prop)}两`}</span>
        </div>
      `;
    }).join('');

    wrap.querySelectorAll('[data-inspect-tile]').forEach((row) => {
      row.addEventListener('click', () => openTileInspector(Number(row.dataset.inspectTile)));
    });
  }

  function renderModalsIfNeeded() {
    if (state.pendingCard && state.pendingCard.seq !== lastShownCardSeq) {
      lastShownCardSeq = state.pendingCard.seq;
      const c = state.pendingCard;
      const isLocalActor = !c.actorIsAI && (
        state.mode === 'local' ||
        (state.mode === 'ai' && c.actorId === 0) ||
        (state.mode === 'online' && c.actorId === mySeatIndex)
      );
      if (isLocalActor) {
        document.getElementById('cardModalTitle').textContent = `${c.title}`;
        document.getElementById('cardModalText').textContent = `${c.playerName}：${c.text}`;
        const eff = document.getElementById('cardModalEffect');
        eff.textContent = c.effect;
        eff.classList.toggle('is-neg', Boolean(c.isNeg));
        document.getElementById('cardModal').classList.add('open');
        clearTimeout(timers.cardAutoClose);
        if (c.isMoveCard) {
          timers.cardAutoClose = setTimeout(() => {
            document.getElementById('cardModal')?.classList.remove('open');
          }, 1000);
        }
      } else {
        showToast(`🎋 ${c.playerName} 抽中【${c.title}】：${c.effect}`);
      }
    }

    if (state.pendingCard?.isMoveCard && (state.phase === 'DECISION' || state.phase === 'DEBT')) {
      document.getElementById('cardModal')?.classList.remove('open');
    }

    if (state.phase === 'GAME_OVER' && state.winnerRankings) {
      const { reason, rankings } = state.winnerRankings;
      document.getElementById('victoryTitle').textContent = `恭喜 ${rankings[0].name} 荣登九州首富！`;
      document.getElementById('victorySub').textContent = reason;
      const titles = ['🥇 九州首富', '🥈 陶朱大商', '🥉 儒雅掌柜', '🎖️ 江湖商客'];
      document.getElementById('rankingList').innerHTML = rankings.map((r, idx) => `
        <div class="rank-row${idx === 0 ? ' first' : ''}">
          <div class="player-id">
            <span class="player-seal-mini" style="background:${r.color}">${r.seal}</span>
            <div>
              <strong>${titles[idx] || `#${idx + 1}`} · ${escHtml(r.name)}</strong>
              <div class="side-meta">${r.bankrupt ? '已破产' : `现银 ${r.cash} 两 · 地契 ${r.propsCount} 处`}</div>
            </div>
          </div>
          <strong>${r.netWorth} 两</strong>
        </div>
      `).join('');
      document.getElementById('playAgainBtn').hidden = state.mode === 'online' && myRole === 'guest';
      if (victoryModalShownForMatch !== state.matchId) {
        victoryModalShownForMatch = state.matchId;
        document.getElementById('victoryModal').classList.add('open');
      }
    }

    if (activeInspectTileId !== null && state.phase !== 'MOVING' && document.getElementById('tileModal').classList.contains('open')) {
      openTileInspector(activeInspectTileId);
    }
  }

  function openTileInspector(tileId) {
    if (!state) return;
    activeInspectTileId = tileId;
    const tile = getTile(tileId);
    if (!tile) return;
    const dist = tile.district ? DATA.DISTRICTS[tile.district] : null;
    const prop = state.props[tile.id];
    const owner = prop ? state.players[prop.owner] : null;

    const banner = document.getElementById('tileModalBanner');
    banner.style.background = dist ? dist.color : '#3c6458';
    document.getElementById('tileModalDistrict').textContent = dist ? dist.name : '九州特殊节点';
    document.getElementById('tileModalTitle').textContent = `${tile.icon || ''} ${tile.name}`.trim();

    let bodyHtml = '';
    if (tile.type === 'city') {
      const mono = prop && hasDistrictMonopoly(prop.owner, tile.district);
      const rows = tile.rents.map((r, lv) => {
        const display = (lv === 0 && mono) ? `${Math.round(r * 1.5)} 两（垄断 ×1.5）` : `${r} 两`;
        const isCur = prop && !prop.mortgaged && prop.level === lv;
        return `<tr class="${isCur ? 'is-cur-lv' : ''}"><td>${DATA.BUILD_NAMES[lv]}（Lv.${lv}）</td><td>${display}</td></tr>`;
      }).join('');
      const siblingsHtml = dist ? dist.tiles.map((sid) => {
        const st = getTile(sid);
        const sp = state.props[sid];
        const so = sp ? state.players[sp.owner] : null;
        return `<span class="deed-sib-chip${sid === tile.id ? ' is-cur' : ''}">${escHtml(st.name)}（${so ? escHtml(so.name) : '未售'}）</span>`;
      }).join('') : '';
      const distExplain = dist && dist.tiles.length >= 2
        ? `顶部同色横杠表示<strong>「${escHtml(dist.name)}」</strong>（共 ${dist.tiles.length} 城）。集齐同色全部城池后，空地过路租金自动 <strong>×1.5</strong>！`
        : '「皇城御坊」为全图唯一绝版御赐商坊，高价高租。';
      bodyHtml = `
        <div><strong>当前东家：</strong>${owner ? `<span style="color:${owner.color};font-weight:700">[${owner.seal}] ${escHtml(owner.name)}</span>${prop.mortgaged ? '（已抵押）' : ''}` : '无主空地（踏入即可购买）'}</div>
        <div class="deed-district-note" style="border-left-color:${dist ? dist.color : 'var(--celadon)'}">
          <div>${distExplain}</div>
          ${siblingsHtml ? `<div class="deed-siblings">${siblingsHtml}</div>` : ''}
        </div>
        <table class="deed-table">
          <tr><td>地契售价</td><td>${tile.price} 两</td></tr>
          <tr><td>每级扩建费</td><td>${tile.buildCost} 两</td></tr>
          ${rows}
        </table>
      `;
    } else if (tile.type === 'station') {
      const siblingsHtml = DATA.DISTRICTS.station.tiles.map((sid) => {
        const st = getTile(sid);
        const sp = state.props[sid];
        const so = sp ? state.players[sp.owner] : null;
        return `<span class="deed-sib-chip${sid === tile.id ? ' is-cur' : ''}">${escHtml(st.name)}（${so ? escHtml(so.name) : '未售'}）</span>`;
      }).join('');
      bodyHtml = `
        <div><strong>当前东家：</strong>${owner ? `<span style="color:${owner.color};font-weight:700">[${owner.seal}] ${escHtml(owner.name)}</span>${prop.mortgaged ? '（已抵押）' : ''}` : '无主驿站'}</div>
        <div class="deed-district-note">
          <div>全图共 4 座驿站，持有越多过路租金越高（50 / 100 / 200 / 400 两）：</div>
          <div class="deed-siblings">${siblingsHtml}</div>
        </div>
        <table class="deed-table">
          <tr><td>驿站售价</td><td>${tile.price} 两</td></tr>
          <tr><td>拥有 1 座驿站</td><td>50 两</td></tr>
          <tr><td>拥有 2 座驿站</td><td>100 两</td></tr>
          <tr><td>拥有 3 座驿站</td><td>200 两</td></tr>
          <tr><td>拥有 4 座驿站</td><td>400 两</td></tr>
        </table>
      `;
    } else if (tile.type === 'guild') {
      const siblingsHtml = DATA.DISTRICTS.guild.tiles.map((sid) => {
        const st = getTile(sid);
        const sp = state.props[sid];
        const so = sp ? state.players[sp.owner] : null;
        return `<span class="deed-sib-chip${sid === tile.id ? ' is-cur' : ''}">${escHtml(st.name)}（${so ? escHtml(so.name) : '未售'}）</span>`;
      }).join('');
      bodyHtml = `
        <div><strong>当前东家：</strong>${owner ? `<span style="color:${owner.color};font-weight:700">[${owner.seal}] ${escHtml(owner.name)}</span>${prop.mortgaged ? '（已抵押）' : ''}` : '官营待售'}</div>
        <div class="deed-district-note">
          <div>盐政司与漕运司为官营特许，租金随对手掷出的骰子点数浮动：</div>
          <div class="deed-siblings">${siblingsHtml}</div>
        </div>
        <table class="deed-table">
          <tr><td>特许权售价</td><td>${tile.price} 两</td></tr>
          <tr><td>拥有 1 司过路银</td><td>骰子点数 × 15 两</td></tr>
          <tr><td>同拥盐政+漕运</td><td>骰子点数 × 30 两</td></tr>
        </table>
      `;
    } else {
      bodyHtml = `<p>${escHtml(tile.desc || '')}</p>`;
    }

    // Mortgage / Redeem controls if owned by current active local player
    if (prop && canLocalManageSeat(prop.owner)) {
      const p = state.players[prop.owner];
      const actions = [];
      if (!prop.mortgaged && ['ROLL', 'DEBT', 'END_TURN'].includes(state.phase)) {
        const demolishNote = prop.level > 0 ? '（拆铺）' : '';
        actions.push(`<button class="btn btn-gold btn-sm" id="modalMortgageBtn" type="button">抵押筹银 +${getMortgageValue(tile, prop)} 两${demolishNote}</button>`);
      }
      if (prop.mortgaged && ['ROLL', 'END_TURN'].includes(state.phase)) {
        const rc = getRedeemCost(tile);
        actions.push(`<button class="btn btn-celadon btn-sm" id="modalRedeemBtn" type="button" ${p.cash < rc ? 'disabled' : ''}>赎回地契 -${rc} 两</button>`);
      }
      if (actions.length) {
        bodyHtml += `<div class="deed-actions">${actions.join('')}</div>`;
      }
    }

    document.getElementById('tileModalBody').innerHTML = bodyHtml;
    document.getElementById('tileModal').classList.add('open');

    document.getElementById('modalMortgageBtn')?.addEventListener('click', () => {
      dispatchAction('mortgage', { tileId: tile.id });
    });
    document.getElementById('modalRedeemBtn')?.addEventListener('click', () => {
      dispatchAction('redeem', { tileId: tile.id });
    });
  }

  /* ------------------------------------------------------------------------
     Interactive 5-Step Beginner Tutorial Tour (新手入门引导)
     ------------------------------------------------------------------------ */
  const TOUR_STEPS = [
    {
      title: '城池顶部的彩色横杠是什么？',
      desc: '每座城池顶部的彩色横杠（如「淮扬」「吴越」「关中」）代表【同一商区】。只要买齐同一种颜色的全部城池，该商区所有空地的过路租金就会自动 ×1.5，横杠还会出现「★」垄断标记！',
      targets: ['#tile-1', '#tile-3'],
      pos: 'top',
      visualHtml: `
        <span class="legend-bar-demo" style="background:#4f8574">淮扬</span>
        <span>扬州 + 苏州（2城同色）</span>
        <span class="legend-bar-demo" style="background:#456b88">吴越</span>
        <span>杭州 + 绍兴 + 金陵（3城同色）</span>
      `
    },
    {
      title: '一眼看清自己和对手买了哪些地',
      desc: '还没人买的格子下方写着「售 200两」。买下以后，格子会立刻染上东家的浅色底纹、右上角盖上专属印章（如「董」），下方也会变成「租 XX两」直接告诉你过路租金！',
      targets: ['#boardLegend'],
      pos: 'top',
      visualHtml: `
        <div class="tour-mini-tile">
          <div class="tour-mini-band">吴越</div>
          <span class="tour-mini-stamp">董</span>
          <div class="tour-mini-name">绍兴</div>
          <div class="tour-mini-rent">租30两</div>
        </div>
        <div>
          <div><strong>已购示例：</strong>带浅红底纹 + 右上角「董」字印章</div>
          <div>再次踩中自家城池可扩建为 <span class="legend-shop-demo">茶</span> → <span class="legend-shop-demo">客</span> → <span class="legend-shop-demo">楼</span> → <span class="legend-shop-demo" style="background:var(--gold)">★庄</span>，租金成倍暴涨！</div>
        </div>
      `
    },
    {
      title: '掷双骰行商与置业扩建',
      desc: '轮到你时点击中庭的「🎲 掷骰行商」。掷出两枚相同点数（双骰）还能再掷一次！踏入无主城池时，中庭会弹出清晰的地契预览卡，显示售价、过路租、同色商区进度与购后余银。',
      targets: ['#boardCenter'],
      pos: 'bottom',
      visualHtml: '<span>🎲 掷双骰前进 → 踏入空地选「购置」或「暂不购置」→ 踏入自家城池可扩建商铺 → 点「结束本回合」</span>'
    },
    {
      title: '四大名角、兰亭赏银池与奇遇签',
      desc: '每次经过右下角「京城启程」领 +300两（停留再赏 +100两）；所有商税与罚金都会存入左上角「兰亭雅集」赏银池，谁踩中谁全额领走！踩中「奇遇签」会抽随机事件。',
      targets: ['#tile-14', '#poolPill'],
      pos: 'bottom',
      visualHtml: '<span>🏯 京城起点 +300两 · 🍵 兰亭领全部赏银池 · 🎋 奇遇签随机事件 · 🏮 大理寺禁足可保释或掷双骰</span>'
    },
    {
      title: '一键高亮我的全部产业与抵押救急',
      desc: '右侧「商贾账簿」每位玩家卡片里会直接列出已购地契小标签；点击任意玩家卡片，就能在棋盘上一键高亮他的全部产业！如果现银不够付租，点任意自家地契或「名下地契」即可抵押筹银。',
      targets: ['#sidePlayers'],
      pos: 'top',
      visualHtml: '<span>💡 提示：对局中随时点棋盘任意格子都能查看完整租金表；想重温引导随时点顶栏「新手引导」！</span>'
    }
  ];

  function clearTourHighlights() {
    document.querySelectorAll('.tour-focus').forEach((el) => el.classList.remove('tour-focus'));
  }

  function renderTourStep() {
    const overlay = document.getElementById('tourOverlay');
    if (!overlay || !tourOpen) return;
    const step = TOUR_STEPS[tourStep];
    if (!step) return;

    clearTourHighlights();

    // Only highlight real game elements when gameView is visible
    const inGame = !document.getElementById('gameView')?.hidden;
    overlay.classList.toggle('pos-top', inGame && step.pos === 'top');
    overlay.classList.toggle('pos-center', !inGame || step.pos === 'center');

    if (inGame && Array.isArray(step.targets)) {
      if (step.targets.includes('#sidePlayers')) {
        // Ensure Players tab is active on mobile
        document.querySelector('#sideTabs [data-side="players"]')?.click();
      }
      step.targets.forEach((sel) => {
        const target = document.querySelector(sel);
        if (target) target.classList.add('tour-focus');
      });
    }

    document.getElementById('tourStepPill').textContent = `新手引导 · ${tourStep + 1} / ${TOUR_STEPS.length}`;
    document.getElementById('tourTitle').textContent = step.title;
    document.getElementById('tourDesc').textContent = step.desc;
    document.getElementById('tourVisual').innerHTML = step.visualHtml || '';

    const dotsWrap = document.getElementById('tourDots');
    dotsWrap.innerHTML = TOUR_STEPS.map((_, idx) =>
      `<span class="tour-dot${idx === tourStep ? ' active' : ''}"></span>`
    ).join('');

    const prevBtn = document.getElementById('tourPrevBtn');
    const nextBtn = document.getElementById('tourNextBtn');
    prevBtn.hidden = tourStep === 0;
    nextBtn.textContent = tourStep === TOUR_STEPS.length - 1 ? '开始行商！' : '下一步 →';
  }

  function startTutorial(stepIdx) {
    const overlay = document.getElementById('tourOverlay');
    if (!overlay) return;
    tourStep = Math.max(0, Math.min(TOUR_STEPS.length - 1, stepIdx || 0));
    tourOpen = true;
    overlay.hidden = false;
    renderTourStep();
  }

  function closeTutorial(markSeen) {
    const overlay = document.getElementById('tourOverlay');
    tourOpen = false;
    clearTourHighlights();
    if (overlay) overlay.hidden = true;
    if (markSeen !== false) {
      try { localStorage.setItem(TUTORIAL_KEY, '1'); } catch (e) {}
    }
  }

  /* ------------------------------------------------------------------------
     Event Bindings & Startup
     ------------------------------------------------------------------------ */
  document.addEventListener('DOMContentLoaded', () => {
    initThemeAndSound();
    renderSealPicker();
    renderLocalSeatsConfig();

    // Lobby Mode Switcher
    const modePanels = {
      online: document.getElementById('panelOnline'),
      ai: document.getElementById('panelAi'),
      local: document.getElementById('panelLocal')
    };
    document.querySelectorAll('#modeTabs .mode-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.mode;
        document.querySelectorAll('#modeTabs .mode-tab').forEach((t) => {
          const active = t === tab;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        Object.keys(modePanels).forEach((k) => {
          modePanels[k].hidden = k !== target;
        });
      });
    });

    // Online Lobby Actions
    document.getElementById('createRoomBtn').addEventListener('click', handleCreateRoom);
    document.getElementById('joinRoomBtn').addEventListener('click', handleJoinRoom);
    document.getElementById('joinCodeInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleJoinRoom();
    });

    const copyInvite = () => {
      if (!lobbyRoom.code) return;
      copyText(getInviteUrl(lobbyRoom.code), `已复制邀请链接（房号 ${lobbyRoom.code}），快发给好友吧！`);
    };
    document.getElementById('copyInviteBtn').addEventListener('click', copyInvite);
    document.getElementById('topbarRoomBtn').addEventListener('click', copyInvite);
    document.getElementById('copyCodeBtn').addEventListener('click', () => {
      if (lobbyRoom.code) copyText(lobbyRoom.code, `已复制房号：${lobbyRoom.code}`);
    });
    document.getElementById('leaveRoomBtn').addEventListener('click', () => leaveOnlineRoom(false));

    document.getElementById('addAiSeatBtn').addEventListener('click', () => {
      if (myRole !== 'host' || lobbyRoom.seats.length >= 4) return;
      const aiIdx = lobbyRoom.seats.filter((s) => s.isAI).length;
      const sealIdx = pickUnusedSealIdx(lobbyRoom.seats.length);
      lobbyRoom.seats.push({
        name: DATA.AI_NAMES[aiIdx % DATA.AI_NAMES.length],
        sealIdx,
        isAI: true,
        peerId: null,
        ready: true,
        isHost: false
      });
      broadcastLobbyState();
    });

    document.getElementById('removeAiSeatBtn').addEventListener('click', () => {
      if (myRole !== 'host') return;
      for (let i = lobbyRoom.seats.length - 1; i >= 0; i--) {
        if (lobbyRoom.seats[i].isAI) {
          lobbyRoom.seats.splice(i, 1);
          broadcastLobbyState();
          return;
        }
      }
    });

    document.getElementById('toggleReadyBtn').addEventListener('click', () => {
      if (myRole !== 'guest' || !session) return;
      const me = lobbyRoom.seats.find((s) => s.peerId === myPeerId);
      session.sendToHost({ type: 'lobbyReady', ready: !(me && me.ready) });
    });

    document.getElementById('startOnlineGameBtn').addEventListener('click', () => {
      if (myRole !== 'host' || lobbyRoom.seats.length < 2) return;
      startNewMatch({
        mode: 'online',
        startCash: lobbyRoom.startCash,
        maxRounds: lobbyRoom.maxRounds,
        seats: lobbyRoom.seats
      });
    });

    document.getElementById('lobbyChatForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('lobbyChatInput');
      const text = (input.value || '').trim();
      if (!text) return;
      input.value = '';
      if (myRole === 'host') {
        const hostName = lobbyRoom.seats[0]?.name || '房主';
        lobbyRoom.chats.push({ time: nowClock(), sender: hostName, text });
        if (lobbyRoom.chats.length > 30) lobbyRoom.chats.shift();
        broadcastLobbyState();
      } else if (myRole === 'guest' && session) {
        session.sendToHost({ type: 'lobbyChat', text });
      }
    });

    // Solo AI Start
    document.getElementById('startAiBtn').addEventListener('click', () => {
      if (session) leaveOnlineRoom(true);
      myRole = 'local';
      mySeatIndex = 0;
      const playerName = (document.getElementById('aiPlayerName').value || '').trim().slice(0, 10) || '董掌柜';
      const oppCount = Number(document.getElementById('aiOpponentCount').value) || 3;
      const startCash = Number(document.getElementById('aiStartCash').value) || 3000;
      const maxRounds = Number(document.getElementById('aiRuleMode').value) || 0;
      const seats = [{ name: playerName, sealIdx: 0, isAI: false, peerId: null }];
      for (let i = 0; i < oppCount; i++) {
        seats.push({ name: DATA.AI_NAMES[i], sealIdx: i + 1, isAI: true, peerId: null });
      }
      startNewMatch({ mode: 'ai', startCash, maxRounds, seats });
    });

    // Local Hot-Seat Start
    document.getElementById('startLocalBtn').addEventListener('click', () => {
      if (session) leaveOnlineRoom(true);
      myRole = 'local';
      const startCash = Number(document.getElementById('localStartCash').value) || 3000;
      const maxRounds = Number(document.getElementById('localRuleMode').value) || 0;
      const seats = [];
      localSeatDraft.forEach((s, idx) => {
        if (s.kind === 'off') return;
        seats.push({
          name: (s.name || '').trim().slice(0, 10) || `商贾 ${idx + 1}`,
          sealIdx: idx,
          isAI: s.kind === 'ai',
          peerId: null
        });
      });
      if (seats.length < 2) {
        showToast('请至少启用 2 位商贾');
        return;
      }
      startNewMatch({ mode: 'local', startCash, maxRounds, seats });
    });

    // In-Game Chat & Emotes
    document.getElementById('gameChatForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('gameChatInput');
      const text = (input.value || '').trim();
      if (!text) return;
      input.value = '';
      dispatchAction('chat', { text });
    });

    document.querySelectorAll('#emoteBar .emote-btn').forEach((btn) => {
      btn.addEventListener('click', () => dispatchAction('emote', { emote: btn.dataset.emote }));
    });

    // Mobile Side Tabs
    const sideMap = {
      players: document.getElementById('sidePlayers'),
      log: document.getElementById('sideLog'),
      deeds: document.getElementById('sideDeeds')
    };
    document.querySelectorAll('#sideTabs .side-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.side;
        document.querySelectorAll('#sideTabs .side-tab').forEach((b) => b.classList.toggle('active', b === btn));
        Object.keys(sideMap).forEach((k) => sideMap[k].classList.toggle('active', k === key));
      });
    });

    // Back to Lobby & Play Again
    document.getElementById('backLobbyBtn').addEventListener('click', () => {
      if (state && state.mode === 'online' && myRole === 'host' && session) {
        const livePeers = new Set(session.getConnectedPeers ? session.getConnectedPeers() : []);
        lobbyRoom.seats = lobbyRoom.seats.filter((s) => s.isHost || s.isAI || livePeers.has(s.peerId));
        state = null;
        session.broadcast({ type: 'backToLobby', lobby: lobbyRoom });
        exitGameViewToLobby();
        renderOnlineRoomStage();
      } else if (state && state.mode === 'online' && myRole === 'guest') {
        leaveOnlineRoom(false);
        state = null;
        exitGameViewToLobby();
      } else {
        state = null;
        exitGameViewToLobby();
      }
    });

    document.getElementById('victoryLobbyBtn').addEventListener('click', () => {
      document.getElementById('backLobbyBtn').click();
    });

    document.getElementById('playAgainBtn').addEventListener('click', () => {
      if (!state) return;
      const livePeers = new Set(state.mode === 'online' && session && session.getConnectedPeers ? session.getConnectedPeers() : []);
      const seats = state.players.map((p, i) => {
        const sealIdx = Number.isInteger(p.sealIdx) ? p.sealIdx : i;
        if (state.mode === 'online' && !p.isAI && p.peerId !== 'host') {
          const alive = p.online && p.peerId && livePeers.has(p.peerId);
          if (!alive) {
            return { name: p.name, sealIdx, isAI: true, peerId: null, online: true };
          }
        }
        return {
          name: p.name,
          sealIdx,
          isAI: p.isAI,
          peerId: p.peerId,
          online: true
        };
      });
      const cfg = {
        mode: state.mode,
        startCash: state.startCash || (state.mode === 'online' ? lobbyRoom.startCash : 3000),
        maxRounds: state.maxRounds,
        seats
      };
      startNewMatch(cfg);
    });

    // Modals Close Handlers
    const bindModalClose = (backdropId, closeBtnId, onClose) => {
      const el = document.getElementById(backdropId);
      const close = () => {
        el.classList.remove('open');
        if (onClose) onClose();
      };
      document.getElementById(closeBtnId)?.addEventListener('click', close);
      el?.addEventListener('click', (e) => { if (e.target === el) close(); });
    };
    bindModalClose('tileModal', 'closeTileModal', () => { activeInspectTileId = null; });
    bindModalClose('cardModal', 'closeCardModal');
    bindModalClose('rulesModal', 'closeRulesModal');
    bindModalClose('victoryModal', 'closeVictoryModal');
    document.getElementById('rulesBtn').addEventListener('click', () => {
      document.getElementById('rulesModal').classList.add('open');
    });

    document.getElementById('tutorialBtn')?.addEventListener('click', () => startTutorial(0));
    document.getElementById('tourSkipBtn')?.addEventListener('click', () => closeTutorial(true));
    document.getElementById('tourPrevBtn')?.addEventListener('click', () => {
      if (tourStep > 0) {
        tourStep -= 1;
        renderTourStep();
      }
    });
    document.getElementById('tourNextBtn')?.addEventListener('click', () => {
      if (tourStep < TOUR_STEPS.length - 1) {
        tourStep += 1;
        renderTourStep();
      } else {
        closeTutorial(true);
      }
    });
    document.getElementById('tourOverlay')?.addEventListener('click', (e) => {
      if (e.target.id === 'tourOverlay') closeTutorial(true);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (tourOpen) {
          closeTutorial(true);
          return;
        }
        document.getElementById('tileModal').classList.remove('open');
        document.getElementById('cardModal').classList.remove('open');
        document.getElementById('rulesModal').classList.remove('open');
        document.getElementById('victoryModal').classList.remove('open');
        activeInspectTileId = null;
      }
    });

    // Auto-fill invite room code from URL (?room=XXXXXX)
    try {
      const params = new URLSearchParams(window.location.search);
      const inviteCode = (params.get('room') || '').trim().toUpperCase();
      if (inviteCode) {
        const input = document.getElementById('joinCodeInput');
        if (input) input.value = inviteCode;
        setOnlineStatus(`已自动识别邀请房号「${inviteCode}」，填写你的昵称后点击「输入房号入局」即可！`);
      }
    } catch (e) {}
  });
})();
