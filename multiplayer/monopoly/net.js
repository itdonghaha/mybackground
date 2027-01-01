/* ==========================================================================
   墨韵富甲 · P2P WebRTC 联机模块 (基于 PeerJS 零后端点对点通信)
   ========================================================================== */
window.MonopolyNet = (function () {
  const ROOM_PREFIX = 'donghaha-rich-';
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const PEERJS_CDNS = [
    'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
    'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js'
  ];
  const ICE_CONFIG = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' }
    ]
  };

  let peerScriptPromise = null;

  function loadPeerJS() {
    if (window.Peer) return Promise.resolve(window.Peer);
    if (peerScriptPromise) return peerScriptPromise;

    peerScriptPromise = new Promise((resolve, reject) => {
      let idx = 0;
      const tryNext = () => {
        if (idx >= PEERJS_CDNS.length) {
          peerScriptPromise = null;
          reject(new Error('无法加载 P2P 联机组件（PeerJS CDN 不可达），请检查网络或先游玩单机/同屏模式。'));
          return;
        }
        const script = document.createElement('script');
        script.src = PEERJS_CDNS[idx++];
        script.async = true;
        script.onload = () => {
          if (window.Peer) resolve(window.Peer);
          else tryNext();
        };
        script.onerror = () => {
          script.remove();
          tryNext();
        };
        document.head.appendChild(script);
      };
      tryNext();
    });

    return peerScriptPromise;
  }

  function generateRoomCode() {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    return code;
  }

  function createSession(handlers) {
    const cb = handlers || {};
    let peer = null;
    let role = null; // 'host' | 'guest'
    let roomCode = '';
    let hostConn = null;
    const guestConns = new Map(); // peerId -> DataConnection
    const guestOpened = new Set();
    const guestLastSeen = new Map(); // peerId -> timestamp
    let hostLastSeen = 0;
    let hostDisconnectNotified = false;
    let connectTimer = null;
    let heartbeatTimer = null;
    let unloadBound = false;

    function notifyHostDisconnect() {
      if (hostDisconnectNotified) return;
      hostDisconnectNotified = true;
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
      if (cb.onHostDisconnect) cb.onHostDisconnect();
    }

    function handleGuestGone(peerId) {
      guestOpened.delete(peerId);
      guestLastSeen.delete(peerId);
      if (guestConns.delete(peerId)) {
        if (cb.onGuestDisconnect) cb.onGuestDisconnect(peerId);
      }
    }

    function sendGracefulLeave() {
      if (role === 'guest' && hostConn && hostConn.open) {
        try { hostConn.send({ type: '__leave' }); } catch (e) {}
        try { hostConn.close(); } catch (e) {}
      } else if (role === 'host') {
        guestConns.forEach((conn) => {
          if (conn.open) {
            try { conn.send({ type: '__leave' }); } catch (e) {}
          }
          try { conn.close(); } catch (e) {}
        });
      }
    }

    function onPageUnload() {
      sendGracefulLeave();
    }

    function bindUnload() {
      if (unloadBound || typeof window === 'undefined') return;
      unloadBound = true;
      window.addEventListener('pagehide', onPageUnload);
      window.addEventListener('beforeunload', onPageUnload);
    }

    function unbindUnload() {
      if (!unloadBound || typeof window === 'undefined') return;
      unloadBound = false;
      window.removeEventListener('pagehide', onPageUnload);
      window.removeEventListener('beforeunload', onPageUnload);
    }

    function startHeartbeat() {
      clearInterval(heartbeatTimer);
      heartbeatTimer = setInterval(() => {
        const now = Date.now();
        if (role === 'host') {
          guestConns.forEach((conn, peerId) => {
            const pcState = conn.peerConnection && conn.peerConnection.iceConnectionState;
            if (pcState === 'failed' || pcState === 'closed') {
              handleGuestGone(peerId);
              return;
            }
            const last = guestLastSeen.get(peerId) || now;
            if (now - last > 8500) {
              try { conn.close(); } catch (e) {}
              handleGuestGone(peerId);
              return;
            }
            if (conn.open) {
              try { conn.send({ type: '__ping', t: now }); } catch (e) {}
            }
          });
        } else if (role === 'guest' && hostConn) {
          const pcState = hostConn.peerConnection && hostConn.peerConnection.iceConnectionState;
          if (pcState === 'failed' || pcState === 'closed') {
            notifyHostDisconnect();
            return;
          }
          if (hostLastSeen && now - hostLastSeen > 8500) {
            try { hostConn.close(); } catch (e) {}
            notifyHostDisconnect();
            return;
          }
          if (hostConn.open) {
            try { hostConn.send({ type: '__ping', t: now }); } catch (e) {}
          }
        }
      }, 2500);
    }

    function attachIceWatcher(conn, onDrop) {
      let checkTimer = null;
      const hook = () => {
        const pc = conn.peerConnection;
        if (!pc || pc._monopolyWatched) return;
        pc._monopolyWatched = true;
        pc.addEventListener('iceconnectionstatechange', () => {
          const st = pc.iceConnectionState;
          if (st === 'failed' || st === 'closed') {
            clearTimeout(checkTimer);
            onDrop();
          } else if (st === 'disconnected') {
            clearTimeout(checkTimer);
            checkTimer = setTimeout(() => {
              if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed') {
                onDrop();
              }
            }, 1800);
          } else if (st === 'connected' || st === 'completed') {
            clearTimeout(checkTimer);
          }
        });
      };
      hook();
      conn.on('open', hook);
    }

    function destroy() {
      clearTimeout(connectTimer);
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
      unbindUnload();
      guestConns.forEach((conn) => {
        try { conn.close(); } catch (e) {}
      });
      guestConns.clear();
      guestOpened.clear();
      guestLastSeen.clear();
      if (hostConn) {
        try { hostConn.close(); } catch (e) {}
        hostConn = null;
      }
      if (peer) {
        try { peer.destroy(); } catch (e) {}
        peer = null;
      }
      role = null;
      roomCode = '';
      hostLastSeen = 0;
      hostDisconnectNotified = false;
    }

    function hostRoom(customCode) {
      destroy();
      const code = String(customCode || generateRoomCode()).toUpperCase().replace(/[^A-Z0-9]/g, '');
      role = 'host';
      roomCode = code;

      return loadPeerJS().then((PeerCtor) => new Promise((resolve, reject) => {
        let settled = false;
        const p = new PeerCtor(ROOM_PREFIX + code, {
          debug: 0,
          config: ICE_CONFIG
        });
        peer = p;

        connectTimer = setTimeout(() => {
          if (!settled) {
            settled = true;
            destroy();
            reject(new Error('连接公共信令服务器超时，请稍后再试或检查网络环境。'));
          }
        }, 15000);

        p.on('open', (id) => {
          clearTimeout(connectTimer);
          bindUnload();
          startHeartbeat();
          if (!settled) {
            settled = true;
            resolve({ roomCode: code, peerId: id });
          }
        });

        p.on('disconnected', () => {
          if (peer && !peer.destroyed) {
            try { peer.reconnect(); } catch (e) {}
          }
        });

        p.on('connection', (conn) => {
          const peerId = conn.peer;
          guestConns.set(peerId, conn);
          guestLastSeen.set(peerId, Date.now());

          const markOpen = () => {
            guestConns.set(peerId, conn);
            guestLastSeen.set(peerId, Date.now());
            if (!guestOpened.has(peerId)) {
              guestOpened.add(peerId);
              if (cb.onGuestConnect) cb.onGuestConnect(peerId);
            }
          };

          if (conn.open) markOpen();
          conn.on('open', markOpen);

          attachIceWatcher(conn, () => handleGuestGone(peerId));

          conn.on('data', (data) => {
            guestConns.set(peerId, conn);
            guestLastSeen.set(peerId, Date.now());
            if (data && typeof data === 'object') {
              if (data.type === '__ping') {
                if (conn.open) {
                  try { conn.send({ type: '__pong', t: data.t }); } catch (e) {}
                }
                return;
              }
              if (data.type === '__pong') return;
              if (data.type === '__leave') {
                handleGuestGone(peerId);
                return;
              }
            }
            if (cb.onMessage) cb.onMessage(data, peerId);
          });

          conn.on('close', () => handleGuestGone(peerId));
          conn.on('error', () => handleGuestGone(peerId));
        });

        p.on('error', (err) => {
          clearTimeout(connectTimer);
          if (!settled) {
            settled = true;
            destroy();
            const msg = err?.type === 'unavailable-id'
              ? '该房号正在使用中，请重新点击创建以生成新房号。'
              : `建房失败：${err?.message || err?.type || '未知网络错误'}`;
            reject(new Error(msg));
          } else if (cb.onError) {
            cb.onError(err);
          }
        });
      })).catch((err) => {
        destroy();
        throw err;
      });
    }

    function joinRoom(rawCode) {
      destroy();
      const code = String(rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (code.length < 4) {
        return Promise.reject(new Error('请输入完整的 6 位房间号'));
      }
      role = 'guest';
      roomCode = code;
      hostDisconnectNotified = false;

      return loadPeerJS().then((PeerCtor) => new Promise((resolve, reject) => {
        let settled = false;
        const p = new PeerCtor({
          debug: 0,
          config: ICE_CONFIG
        });
        peer = p;

        connectTimer = setTimeout(() => {
          if (!settled) {
            settled = true;
            destroy();
            reject(new Error('连接房间超时：请确认房号正确、房主仍在页面中，或网络允许 WebRTC 通信。'));
          }
        }, 15000);

        p.on('open', (myId) => {
          const conn = p.connect(ROOM_PREFIX + code, { reliable: true });
          hostConn = conn;

          conn.on('open', () => {
            clearTimeout(connectTimer);
            hostLastSeen = Date.now();
            bindUnload();
            startHeartbeat();
            if (!settled) {
              settled = true;
              resolve({ roomCode: code, peerId: myId });
            }
          });

          attachIceWatcher(conn, () => {
            if (settled) notifyHostDisconnect();
          });

          conn.on('data', (data) => {
            hostLastSeen = Date.now();
            if (data && typeof data === 'object') {
              if (data.type === '__ping') {
                if (conn.open) {
                  try { conn.send({ type: '__pong', t: data.t }); } catch (e) {}
                }
                return;
              }
              if (data.type === '__pong') return;
              if (data.type === '__leave') {
                if (settled) notifyHostDisconnect();
                return;
              }
            }
            if (cb.onMessage) cb.onMessage(data, conn.peer);
          });

          conn.on('close', () => {
            if (settled) notifyHostDisconnect();
          });

          conn.on('error', (err) => {
            clearTimeout(connectTimer);
            if (!settled) {
              settled = true;
              destroy();
              reject(new Error(`连接房主失败：${err?.message || '请检查房号'}`));
            } else {
              notifyHostDisconnect();
            }
          });
        });

        p.on('error', (err) => {
          clearTimeout(connectTimer);
          if (!settled) {
            settled = true;
            destroy();
            const msg = err?.type === 'peer-unavailable'
              ? `未找到房号「${code}」，请确认房主已建房且房号无误。`
              : `联机出错：${err?.message || err?.type || '网络连接失败'}`;
            reject(new Error(msg));
          } else if (cb.onError) {
            cb.onError(err);
          }
        });
      })).catch((err) => {
        destroy();
        throw err;
      });
    }

    function broadcast(msg) {
      if (role !== 'host') return;
      guestConns.forEach((conn) => {
        if (conn.open) {
          try { conn.send(msg); } catch (e) {}
        }
      });
    }

    function sendTo(peerId, msg) {
      const conn = guestConns.get(peerId);
      if (conn && conn.open) {
        try { conn.send(msg); } catch (e) {}
      }
    }

    function sendToHost(msg) {
      if (role === 'guest' && hostConn && hostConn.open) {
        try { hostConn.send(msg); } catch (e) {}
      }
    }

    return {
      hostRoom,
      joinRoom,
      broadcast,
      sendTo,
      sendToHost,
      destroy,
      getRole: () => role,
      getRoomCode: () => roomCode,
      getConnectedPeers: () => Array.from(guestConns.keys()),
      isConnected: () => Boolean(peer && !peer.destroyed)
    };
  }

  return { createSession, generateRoomCode };
})();
