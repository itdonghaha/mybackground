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
    let connectTimer = null;

    function destroy() {
      clearTimeout(connectTimer);
      guestConns.forEach((conn) => {
        try { conn.close(); } catch (e) {}
      });
      guestConns.clear();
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
          if (!settled) {
            settled = true;
            resolve({ roomCode: code, peerId: id });
          }
        });

        p.on('connection', (conn) => {
          conn.on('open', () => {
            guestConns.set(conn.peer, conn);
            if (cb.onGuestConnect) cb.onGuestConnect(conn.peer);
          });
          conn.on('data', (data) => {
            if (cb.onMessage) cb.onMessage(data, conn.peer);
          });
          conn.on('close', () => {
            guestConns.delete(conn.peer);
            if (cb.onGuestDisconnect) cb.onGuestDisconnect(conn.peer);
          });
          conn.on('error', () => {
            guestConns.delete(conn.peer);
            if (cb.onGuestDisconnect) cb.onGuestDisconnect(conn.peer);
          });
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
      }));
    }

    function joinRoom(rawCode) {
      destroy();
      const code = String(rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (code.length < 4) {
        return Promise.reject(new Error('请输入完整的 6 位房间号'));
      }
      role = 'guest';
      roomCode = code;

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
            if (!settled) {
              settled = true;
              resolve({ roomCode: code, peerId: myId });
            }
          });

          conn.on('data', (data) => {
            if (cb.onMessage) cb.onMessage(data, conn.peer);
          });

          conn.on('close', () => {
            if (settled && cb.onHostDisconnect) cb.onHostDisconnect();
          });

          conn.on('error', (err) => {
            clearTimeout(connectTimer);
            if (!settled) {
              settled = true;
              destroy();
              reject(new Error(`连接房主失败：${err?.message || '请检查房号'}`));
            } else if (cb.onHostDisconnect) {
              cb.onHostDisconnect();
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
      }));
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
      isConnected: () => Boolean(peer && !peer.destroyed)
    };
  }

  return { createSession, generateRoomCode };
})();
