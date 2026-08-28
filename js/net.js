/* 在线PK网络层：WebSocket（跨设备）+ BroadcastChannel（同浏览器双页回退） */
const Net = (() => {
  const CH = 'sh-duel-channel';
  const sid = Math.random().toString(36).slice(2, 10); // 本端标识，避免收到自己的消息

  let ws = null;
  let bc = null;
  let server = '';
  let room = null;      // 当前对局邀请码
  let myCode = null;    // 自己生成的邀请码（等待加入）
  let waiting = false;  // 是否在等待对手
  let myName = '';
  let oppName = '';
  const listeners = [];

  function on(fn) { listeners.push(fn); }
  function emit(t, d) { for (const l of listeners) { try { l(t, d); } catch (e) {} } }

  function initBC() {
    try {
      if (!bc) {
        bc = new BroadcastChannel(CH);
        bc.onmessage = (e) => { try { handleBC(e.data); } catch (err) {} };
      }
    } catch (e) { bc = null; }
  }

  /* ---------- 广播通道（同浏览器多页） ---------- */
  function handleBC(msg) {
    if (!msg || msg.sid === sid || typeof msg !== 'object') return;
    switch (msg.t) {
      case 'join-request':
        if (myCode && waiting && msg.code === myCode) {
          room = myCode; waiting = false;
          oppName = msg.name || '对手';
          bc.postMessage({ t: 'join-accept', code: msg.code, sid, name: myName, opp: oppName });
          emit('matched', { opp: oppName, code: room });
        }
        break;
      case 'join-accept':
        if (waiting && msg.code === room) {
          waiting = false;
          oppName = msg.opp || '对手';
          emit('matched', { opp: oppName, code: room });
        }
        break;
      case 'sync':
        if (msg.code === room) emit('sync', msg.data);
        break;
      case 'result':
        if (msg.code === room) emit('result', msg.data);
        break;
      case 'leave':
        if (msg.code === room) { emit('ended', { reason: 'leave' }); reset(); }
        break;
    }
  }

  /* ---------- WebSocket（跨设备） ---------- */
  function connectWS(cbStatus) {
    try {
      ws = new WebSocket(server);
      ws.onopen = () => {
        emit('status', { type: 'connected' });
        if (waiting) {
          if (!room) sendWS({ t: 'create', name: myName, sid });
          else sendWS({ t: 'join', code: room, name: myName, sid });
        }
      };
      ws.onmessage = (e) => {
        let msg; try { msg = JSON.parse(e.data); } catch (err) { return; }
        handleWS(msg);
      };
      ws.onclose = () => { ws = null; };
      ws.onerror = () => { try { ws.close(); } catch (e) {} };
    } catch (e) {
      cbStatus && cbStatus('error', '无法连接服务器，将使用本机双页模式');
      ws = null;
    }
  }

  function sendWS(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }
  function sendAll(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); if (bc) { try { bc.postMessage(obj); } catch (e) {} } }

  function handleWS(msg) {
    if (msg.sid === sid) return;
    switch (msg.t) {
      case 'created':
        if (waiting) { room = msg.code; myCode = msg.code; emit('status', { type: 'waiting', code: msg.code }); }
        break;
      case 'matched':
      case 'joined':
        oppName = msg.opp || '对手'; waiting = false; room = msg.code;
        emit('matched', { opp: oppName, code: room });
        break;
      case 'error':
        emit('status', { type: 'error', msg: msg.msg || '操作失败' });
        break;
      case 'sync':
        if (msg.code === room) emit('sync', msg.data);
        break;
      case 'result':
        if (msg.code === room) emit('result', msg.data);
        break;
      case 'ended':
        if (msg.code === room) { emit('ended', msg.data || { reason: 'leave' }); reset(); }
        break;
    }
  }

  /* ---------- 公开 API ---------- */
  function setServer(url) { server = (url || '').trim().replace(/^http/, 'ws'); }
  function getServer() { return server; }

  function createMatch(name, cbStatus) {
    myName = name || '玩家';
    initBC();
    waiting = true;
    room = null;
    if (server) { connectWS(cbStatus); return; } // 等 WS 打开后发 create
    // 本机双页模式：直接生成邀请码
    myCode = String(Math.floor(100000 + Math.random() * 900000));
    emit('status', { type: 'waiting', code: myCode });
    cbStatus && cbStatus('waiting', myCode);
  }

  function joinMatch(code, name, cbStatus) {
    code = (code || '').trim();
    if (!/^\d{6}$/.test(code)) { cbStatus && cbStatus('error', '请输入 6 位数字邀请码'); return; }
    myName = name || '玩家';
    initBC();
    room = code;
    waiting = true;
    myCode = null;
    if (bc) bc.postMessage({ t: 'join-request', code, name: myName, sid });
    if (server) connectWS(cbStatus);
    cbStatus && cbStatus('joining');
    setTimeout(() => { if (waiting) emit('status', { type: 'error', msg: '未找到对应房间，请确认邀请码' }); }, 15000);
  }

  function sendSync(data) {
    if (!room || !data) return;
    sendAll({ t: 'sync', code: room, data, sid });
  }

  function sendResult(data) {
    if (!room || !data) return;
    sendAll({ t: 'result', code: room, data, sid });
  }

  function leave() {
    if (room) sendAll({ t: 'leave', code: room, sid });
    reset();
  }

  function reset() { room = null; myCode = null; waiting = false; oppName = ''; }
  function getOppName() { return oppName; }

  return { on, setServer, getServer, createMatch, joinMatch, sendSync, sendResult, leave, reset, getOppName };
})();
