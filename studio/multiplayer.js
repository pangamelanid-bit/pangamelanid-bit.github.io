/**
 * PAN Gamelan Online Studio — WebRTC P2P Multiplayer (PeerJS)
 * Uses a lightweight Host-Relayed Star topology so mobile Android clients
 * only maintain 1 low-latency DataChannel connection.
 */
const ROOM_PREFIX = 'pangamelan-studio-';
const CONNECT_TIMEOUT_MS = 15000;
const HOST_MESSAGE_TYPES = new Set(['clock_pong', 'roster_sync', 'tempo', 'tune']);
const PEER_CONFIG = {
  debug: 1,
  pingInterval: 15000,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' }
    ]
  }
};

export class MultiplayerManager {
  constructor({
    onStatusChange,
    onRosterChange,
    onRemoteHit,
    onRemoteDamp,
    onRemoteTempo,
    onRemoteTune,
    onEmote,
    onGuestConnected,
    onTempoRequest,
    onClockSync
  } = {}) {
    this.onStatusChange = onStatusChange || (() => {});
    this.onRosterChange = onRosterChange || (() => {});
    this.onRemoteHit = onRemoteHit || (() => {});
    this.onRemoteDamp = onRemoteDamp || (() => {});
    this.onRemoteTempo = onRemoteTempo || (() => {});
    this.onRemoteTune = onRemoteTune || (() => {});
    this.onEmote = onEmote || (() => {});
    this.onGuestConnected = onGuestConnected || (() => {});
    this.onTempoRequest = onTempoRequest || (() => {});
    this.onClockSync = onClockSync || (() => {});

    this.peer = null;
    this.eventSource = null;
    this.roomCode = null;
    this.hostPeerId = null;
    this.isHost = false;
    this._manuallyLeaving = false;
    this._session = 0;
    this._cancelPending = null;
    this._reconnectAttempts = 0;
    this.clockOffsetMs = 0;
    this._bestRttMs = Infinity;
    this._clockPingTimer = null;
    this._clockBurstTimers = [];
    this.connections = new Map(); // peerId -> DataConnection | RelayConnection
    this.instruments = [];
    this.roster = new Map(); // peerId -> { id, name, instId, scale, isHost }

    this.localProfile = {
      id: 'local',
      name: 'Pemain',
      instId: 'saron-barung',
      scale: 'slendro',
      isHost: false
    };

    if (typeof window !== 'undefined') {
      const releasePeerOnUnload = () => {
        if (this.peer && !this.peer.destroyed) {
          try {
            this.peer.destroy();
          } catch (_) {}
        }
      };
      window.addEventListener('pagehide', releasePeerOnUnload);
      window.addEventListener('beforeunload', releasePeerOnUnload);
    }
  }

  setLocalProfile(partial) {
    Object.assign(this.localProfile, partial);
    if (this.peer && this.peer.id) {
      this.localProfile.id = this.peer.id;
      this.roster.set(this.peer.id, { ...this.localProfile });
      this.emitRoster();
      this.broadcast({ type: 'profile', profile: this.localProfile });
    }
  }

  generateRoomCode() {
    const num = Math.floor(1000 + Math.random() * 9000);
    return `PAN-${num}`;
  }

  normalizeCode(code) {
    return String(code || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '');
  }

  _formatPeerError(err, code, action = 'create') {
    const type = err?.type || 'network';
    if (type === 'unavailable-id') {
      return `Kode ${code} sudah dipakai. Coba kode lain.`;
    }
    if (type === 'peer-unavailable') {
      return `Room ${code} tidak ditemukan atau Host terputus (${type}). Pastikan Host sudah menekan Buat Room Baru & tab Host tetap aktif.`;
    }
    if (['network', 'socket-error', 'socket-closed', 'server-error', 'ssl-unavailable'].includes(type)) {
      return `Server room tidak terjangkau (${type}). Periksa koneksi internet pada laptop dan ponsel.`;
    }
    if (type === 'webrtc') {
      return `Jalur P2P terblokir jaringan (${type}). Jika memakai hotspot ponsel, pastikan AP Isolation mati atau coba pakai HTTPS.`;
    }
    return action === 'join'
      ? `Gagal masuk room ${code} (${type}).`
      : `Koneksi P2P bermasalah (${type}).`;
  }

  _attachReconnect(peer) {
    peer.on('disconnected', () => {
      if (this.peer !== peer || peer.destroyed || this._manuallyLeaving) return;
      if (this._reconnectAttempts >= 12) {
        if (this.connections.size === 0 && (typeof document === 'undefined' || !document.hidden)) {
          this.onStatusChange('error', 'Koneksi signaling terputus. Coba buat/gabung ulang room.');
        }
        return;
      }
      this._reconnectAttempts += 1;
      const delay = Math.min(4000, 800 * this._reconnectAttempts);
      setTimeout(() => {
        if (this.peer === peer && !peer.destroyed && peer.disconnected && !this._manuallyLeaving) {
          try {
            peer.reconnect();
          } catch (_) {}
        }
      }, delay);
    });
  }

  reconnectIfNeeded() {
    if (this.peer && !this.peer.destroyed && this.peer.disconnected && !this._manuallyLeaving) {
      this._reconnectAttempts = 0;
      try {
        this.peer.reconnect();
      } catch (_) {}
    }
  }

  async _probeRelay() {
    if (typeof fetch !== 'function' || typeof EventSource === 'undefined') return false;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => ctrl?.abort(), 1200);
    try {
      const res = await fetch('/api/studio-health', {
        cache: 'no-store',
        signal: ctrl?.signal
      });
      if (!res.ok) return false;
      const data = await res.json();
      return Boolean(data && data.ok);
    } catch (_) {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  _relayLost(es) {
    if (!es || this.eventSource !== es || this._manuallyLeaving) return;
    this.leaveRoom();
    this._manuallyLeaving = false;
    this.onStatusChange('error', 'Sesi room lokal terputus. Silakan hubungkan kembali.');
  }

  async _postRelay(room, from, to, payload, token) {
    const es = this.eventSource;
    if (!es || this._manuallyLeaving) return;
    const recipient = this.connections.get(to);
    try {
      const res = await fetch('/api/studio-room/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ room, from, to, payload })
      });
      if (res.status === 410 && this.isHost) {
        if (this.eventSource === es && recipient && this.connections.get(to) === recipient) recipient.close();
      } else if (!res.ok) this._relayLost(es);
    } catch {
      this._relayLost(es);
    }
  }

  _createRelayConn(remotePeerId, roomCode, selfId, token) {
    const listeners = new Map();
    const conn = {
      peer: remotePeerId,
      open: false,
      on(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      emit(ev, ...args) {
        for (const fn of listeners.get(ev) || []) fn(...args);
      },
      send: (payload) => {
        if (!conn.open) return;
        this._postRelay(roomCode, selfId, remotePeerId, payload, token);
      },
      close() {
        if (!conn.open && conn._closed) return;
        conn.open = false;
        conn._closed = true;
        conn.emit('close');
      }
    };
    return conn;
  }

  async _createRelayRoom(code) {
    const id = 'host-' + Math.random().toString(36).slice(2, 8);
    return new Promise((resolve) => {
      let settled = false;
      let token;
      const url = `/api/studio-room/events?room=${encodeURIComponent(code)}&peerId=${encodeURIComponent(id)}&role=host`;
      const es = new EventSource(url);
      this.eventSource = es;
      const peerShim = {
        id,
        destroyed: false,
        disconnected: false,
        reconnect() {},
        destroy() {
          this.destroyed = true;
        }
      };
      this.peer = peerShim;

      const failHost = (message) => {
        if (settled || this.eventSource !== es) return;
        settled = true;
        this.leaveRoom();
        this.onStatusChange('error', message);
      };
      const timer = setTimeout(() => failHost('Timeout membuat room di server lokal.'), CONNECT_TIMEOUT_MS);
      this._cancelPending = () => { clearTimeout(timer); resolve(null); };

      es.addEventListener('ready', (e) => {
        if (this.eventSource !== es) return;
        clearTimeout(timer);
        this._cancelPending = null;
        const info = JSON.parse(e.data || '{}');
        token = e.lastEventId;
        this.roomCode = info.room || code;
        this.localProfile.id = id;
        this.roster.clear();
        this.roster.set(id, { ...this.localProfile });
        this.emitRoster();
        this.onStatusChange('connected', `Room ${this.roomCode} Aktif (Host)`);
        if (!settled) {
          settled = true;
          resolve(this.roomCode);
        }
      });

      es.addEventListener('peer-open', (e) => {
        if (this.eventSource !== es) return;
        const { peerId } = JSON.parse(e.data || '{}');
        if (!peerId) return;
        const conn = this._createRelayConn(peerId, this.roomCode, id, token);
        this.setupConnection(conn);
        conn.open = true;
        conn.emit('open');
      });

      es.addEventListener('msg', (e) => {
        if (this.eventSource !== es) return;
        const { from, payload } = JSON.parse(e.data || '{}');
        const conn = this.connections.get(from);
        conn?.emit('data', payload);
      });

      es.addEventListener('peer-close', (e) => {
        if (this.eventSource !== es) return;
        const { peerId } = JSON.parse(e.data || '{}');
        const conn = this.connections.get(peerId);
        conn?.close();
      });

      es.addEventListener('room-error', (e) => {
        if (this.eventSource !== es) return;
        if (settled) return this._relayLost(es);
        const err = JSON.parse(e.data || '{}');
        failHost(err.message || `Gagal membuat room ${code}.`);
      });

      es.onerror = () => {
        if (this.eventSource !== es || this._manuallyLeaving) return;
        if (settled) {
          if (es.readyState === EventSource.CLOSED) return this._relayLost(es);
          return this.onStatusChange('connecting', 'Menghubungkan kembali ke room lokal...');
        }
        if (es.readyState === EventSource.CLOSED) {
          failHost('Server room lokal tidak terjangkau.');
        }
      };
    });
  }

  async _joinRelayRoom(primaryCode, fallbackCode) {
    const id = 'guest-' + Math.random().toString(36).slice(2, 8);
    return new Promise((resolve) => {
      let settled = false;
      let triedFallback = false;
      let activeEs = null;
      let hostConn = null;

      const peerShim = {
        id,
        destroyed: false,
        disconnected: false,
        reconnect() {},
        destroy() {
          this.destroyed = true;
        }
      };
      this.peer = peerShim;

      const failJoin = (message) => {
        if (settled || this.peer !== peerShim) return;
        settled = true;
        this.leaveRoom();
        this._manuallyLeaving = false;
        this.onStatusChange('error', message);
      };

      const timer = setTimeout(() => {
        failJoin(`Timeout masuk ke ${this.roomCode}. Pastikan Host masih aktif.`);
      }, CONNECT_TIMEOUT_MS);
      this._cancelPending = () => { clearTimeout(timer); resolve(false); };

      const connectCode = (targetCode) => {
        if (activeEs) {
          try { activeEs.close(); } catch (_) {}
        }
        this.roomCode = targetCode;
        this.onStatusChange('connecting', `2/2 Membuka jalur studio ke ${targetCode}…`);
        const url = `/api/studio-room/events?room=${encodeURIComponent(targetCode)}&peerId=${encodeURIComponent(id)}&role=guest`;
        const es = new EventSource(url);
        activeEs = es;
        this.eventSource = es;

        es.addEventListener('ready', (e) => {
          if (this.eventSource !== es || this.peer !== peerShim) return;
          clearTimeout(timer);
          this._cancelPending = null;
          const info = JSON.parse(e.data || '{}');
          const resolvedRoom = info.room || targetCode;
          const hostId = info.hostId;
          this.roomCode = resolvedRoom;
          this.hostPeerId = hostId;
          this.localProfile.id = id;
          hostConn = this._createRelayConn(hostId, resolvedRoom, id, e.lastEventId);
          this.setupConnection(hostConn, () => {
            if (this.peer !== peerShim) return;
            this.onStatusChange('connected', `Terhubung ke ${resolvedRoom}`);
            if (!settled) {
              settled = true;
              resolve(true);
            }
          });
          hostConn.open = true;
          hostConn.emit('open');
        });

        es.addEventListener('msg', (e) => {
          if (this.eventSource !== es) return;
          const { from, payload } = JSON.parse(e.data || '{}');
          if (hostConn && from === hostConn.peer) hostConn.emit('data', payload);
        });

        es.addEventListener('room-closed', () => {
          if (this.eventSource !== es) return;
          this._relayLost(es);
        });

        es.addEventListener('room-error', (e) => {
          if (this.eventSource !== es) return;
          if (settled) return this._relayLost(es);
          const err = JSON.parse(e.data || '{}');
          if (err.type === 'peer-unavailable' && fallbackCode && !triedFallback) {
            triedFallback = true;
            connectCode(fallbackCode);
            return;
          }
          failJoin(err.message || `Gagal masuk room ${targetCode}.`);
        });

        es.onerror = () => {
          if (this.eventSource !== es || this._manuallyLeaving) return;
          if (settled) {
            if (es.readyState === EventSource.CLOSED) return this._relayLost(es);
            return this.onStatusChange('connecting', 'Menghubungkan kembali ke room lokal...');
          }
          if (es.readyState === EventSource.CLOSED) {
            failJoin(`Server room lokal untuk ${targetCode} terputus.`);
          }
        };
      };

      connectCode(primaryCode);
    });
  }

  async createRoom(playerName, customCode, opts = {}) {
    const retryOnUnavailableId = Boolean(opts.retryOnUnavailableId);
    const maxUnavailableRetries = typeof opts.maxRetries === 'number' ? opts.maxRetries : 4;
    const attempt = typeof opts._attempt === 'number' ? opts._attempt : 0;

    this.leaveRoom();
    const session = this._session;
    const useRelay = await this._probeRelay();
    if (session !== this._session) return null;
    if (!useRelay && typeof window.Peer === 'undefined') {
      this.onStatusChange('error', 'PeerJS belum termuat. Periksa koneksi internet.');
      return null;
    }

    this._manuallyLeaving = false;
    this._reconnectAttempts = 0;
    const code = this.normalizeCode(customCode) || this.generateRoomCode();
    this.roomCode = code;
    this.isHost = true;
    this.localProfile.name = playerName || 'Host Studio';
    this.localProfile.isHost = true;
    this.onStatusChange(
      'connecting',
      attempt > 0 ? `Menyambung ulang room ${code}...` : `Membuat room ${code}...`
    );

    if (useRelay) {
      return this._createRelayRoom(code);
    }

    return new Promise((resolve) => {
      let settled = false;
      const peer = new window.Peer(ROOM_PREFIX + code, PEER_CONFIG);
      this.peer = peer;
      this._cancelPending = () => { clearTimeout(timer); resolve(null); };

      const timer = setTimeout(() => {
        if (settled || this.peer !== peer) return;
        settled = true;
        this.leaveRoom();
        this.onStatusChange('error', 'Timeout membuat room. Periksa koneksi internet ke server PeerJS.');
      }, CONNECT_TIMEOUT_MS);

      this._attachReconnect(peer);

      peer.on('open', (id) => {
        if (this.peer !== peer) return;
        clearTimeout(timer);
        this._cancelPending = null;
        this._reconnectAttempts = 0;
        this.localProfile.id = id;
        this.roster.clear();
        this.roster.set(id, { ...this.localProfile });
        this.emitRoster();
        this.onStatusChange('connected', `Room ${code} Aktif (Host)`);
        if (!settled) {
          settled = true;
          resolve(code);
        }
      });

      peer.on('connection', (conn) => {
        if (this.peer !== peer) return conn.close();
        this.setupConnection(conn);
      });

      peer.on('error', (err) => {
        if (this.peer !== peer) return;
        clearTimeout(timer);
        if (retryOnUnavailableId && err?.type === 'unavailable-id' && attempt < maxUnavailableRetries) {
          if (!settled) {
            settled = true;
            this._cancelPending = null;
            this.leaveRoom();
            const retrySession = this._session;
            setTimeout(() => {
              if (this._session !== retrySession) {
                resolve(null);
                return;
              }
              this.createRoom(playerName, code, {
                ...opts,
                _attempt: attempt + 1
              }).then(resolve);
            }, 1200);
          }
          return;
        }
        console.warn('[Multiplayer] Peer error:', err);
        if (!settled) {
          settled = true;
          this.leaveRoom();
        }
        this.onStatusChange('error', this._formatPeerError(err, code, 'create'));
      });
    });
  }

  async joinRoom(codeInput, playerName) {
    this.leaveRoom();
    const session = this._session;
    const useRelay = await this._probeRelay();
    if (session !== this._session) return false;
    if (!useRelay && typeof window.Peer === 'undefined') {
      this.onStatusChange('error', 'PeerJS belum termuat. Periksa koneksi internet.');
      return false;
    }

    const rawCode = this.normalizeCode(codeInput);
    if (!rawCode) {
      this.onStatusChange('error', 'Masukkan Kode Room yang valid.');
      return false;
    }

    const isShortNumeric = /^\d{4}$/.test(rawCode);
    const primaryCode = isShortNumeric ? `PAN-${rawCode}` : rawCode;
    const fallbackCode = isShortNumeric ? rawCode : null;

    this._manuallyLeaving = false;
    this._reconnectAttempts = 0;
    this.roomCode = primaryCode;
    this.isHost = false;
    this.localProfile.name = playerName || 'Pemain';
    this.localProfile.isHost = false;
    this.onStatusChange('connecting', `1/2 Menghubungkan ke server untuk ${primaryCode}…`);

    if (useRelay) {
      return this._joinRelayRoom(primaryCode, fallbackCode);
    }

    return new Promise((resolve) => {
      let settled = false;
      let triedFallback = false;
      const peer = new window.Peer(PEER_CONFIG);
      this.peer = peer;
      this._cancelPending = () => { clearTimeout(timer); resolve(false); };

      const failJoin = (message) => {
        if (settled || this.peer !== peer) return;
        settled = true;
        this.leaveRoom();
        this._manuallyLeaving = false;
        this.onStatusChange('error', message);
      };

      const timer = setTimeout(() => {
        failJoin(
          `Timeout masuk ke ${this.roomCode}. Pastikan Host masih aktif & jika laptop memakai hotspot dari ponsel ini, pisahkan jaringan internetnya.`
        );
      }, CONNECT_TIMEOUT_MS);

      const connectToCode = (targetCode) => {
        this.roomCode = targetCode;
        this.hostPeerId = ROOM_PREFIX + targetCode;
        this.onStatusChange('connecting', `2/2 Membuka jalur P2P ke ${targetCode}…`);
        const conn = peer.connect(this.hostPeerId, { reliable: true });
        this.setupConnection(
          conn,
          () => {
            if (this.peer !== peer) return;
            clearTimeout(timer);
            this._cancelPending = null;
            this._reconnectAttempts = 0;
            this.onStatusChange('connected', `Terhubung ke ${targetCode}`);
            if (!settled) {
              settled = true;
              resolve(true);
            }
          },
          (iceReason) => {
            if (this.peer !== peer || settled) return;
            failJoin(iceReason);
          }
        );
      };

      this._attachReconnect(peer);

      peer.on('open', (id) => {
        if (this.peer !== peer || settled) return;
        this.localProfile.id = id;
        connectToCode(primaryCode);
      });

      peer.on('error', (err) => {
        if (this.peer !== peer) return;
        if (!settled && err?.type === 'peer-unavailable' && fallbackCode && !triedFallback) {
          triedFallback = true;
          connectToCode(fallbackCode);
          return;
        }
        console.warn('[Multiplayer] Join error:', err);
        failJoin(this._formatPeerError(err, this.roomCode, 'join'));
      });
    });
  }

  getHostNowMs() {
    if (this.isHost || this.connections.size === 0) return Date.now();
    return Date.now() + this.clockOffsetMs;
  }

  _clearClockSync() {
    if (this._clockPingTimer) {
      clearInterval(this._clockPingTimer);
      this._clockPingTimer = null;
    }
    while (this._clockBurstTimers.length > 0) {
      clearTimeout(this._clockBurstTimers.pop());
    }
    this.clockOffsetMs = 0;
    this._bestRttMs = Infinity;
  }

  _startClockSync(conn) {
    this._clearClockSync();
    const sendPing = () => {
      if (!conn || !conn.open || this.isHost) return;
      try {
        conn.send({ type: 'clock_ping', clientTimeMs: Date.now() });
      } catch (_) {}
    };
    sendPing();
    for (const delay of [120, 280, 520]) {
      this._clockBurstTimers.push(setTimeout(sendPing, delay));
    }
    this._clockPingTimer = setInterval(sendPing, 10000);
  }

  setupConnection(conn, onOpenCb, onIceFailCb) {
    const peer = this.peer;
    conn.on('open', () => {
      if (this.peer !== peer || (!this.isHost && conn.peer !== this.hostPeerId)) return conn.close();
      this.connections.set(conn.peer, conn);
      conn.send({ type: 'hello', profile: this.localProfile });
      if (this.isHost) {
        conn.send({
          type: 'roster_sync',
          roster: Array.from(this.roster.values())
        });
      } else {
        this._startClockSync(conn);
      }
      if (onOpenCb) onOpenCb();
    });

    conn.on('iceStateChanged', (state) => {
      if (state === 'failed' && onIceFailCb && this.peer === peer && this.hostPeerId === conn.peer) {
        onIceFailCb(
          'Jalur P2P gagal menembus hotspot/NAT (ICE failed). Coba pisahkan jaringan internet laptop & ponsel.'
        );
      }
    });

    conn.on('data', (data) => {
      if (this.connections.get(conn.peer) === conn) this.handleMessage(conn.peer, data);
    });

    conn.on('error', (err) => {
      console.warn('[Multiplayer] Connection error:', err);
    });

    conn.on('close', () => {
      if (this.connections.get(conn.peer) !== conn) return;
      this.connections.delete(conn.peer);
      if (this.roster.has(conn.peer)) {
        this.roster.delete(conn.peer);
        this.emitRoster();
        if (this.isHost) {
          this.broadcast({ type: 'roster_sync', roster: Array.from(this.roster.values()) });
        }
      }
      if (!this.isHost && this.connections.size === 0 && !this._manuallyLeaving) {
        this._clearClockSync();
        this.onStatusChange('error', 'Koneksi ke Host terputus atau room ditutup.');
      }
    });
  }

  _notes({ instId, scale }) {
    if (typeof scale !== 'string') return null;
    const notes = this.instruments.find(i => i.id === instId)?.scales?.[scale];
    return Array.isArray(notes) ? notes : null;
  }

  _profile(id, p) {
    if (typeof id !== 'string' || !id || id.length > 128 || typeof p?.name !== 'string' ||
        !p.name.trim() || p.name.length > 20 || !this._notes(p)) return null;
    return { id, name: p.name.trim(), instId: p.instId, scale: p.scale, isHost: id === this.hostPeerId };
  }

  handleMessage(fromPeerId, data) {
    if (!data || !data.type) return;
    const fromHost = !this.isHost && this.hostPeerId !== null && fromPeerId === this.hostPeerId;
    if (HOST_MESSAGE_TYPES.has(data.type) && !fromHost) return;

    if (!this.isHost && !fromHost) return;
    const { type, instId, scale, noteId, velocity, text, bpm, running, anchorHostMs } = data;
    if (type === 'tempo' || type === 'tempo_request') {
      if (!Number.isFinite(bpm) || bpm < 40 || bpm > 180 || typeof running !== 'boolean') return;
      if (anchorHostMs !== undefined && (!Number.isFinite(anchorHostMs) || anchorHostMs < 0 ||
          anchorHostMs > Number.MAX_SAFE_INTEGER)) return;
    }
    if (type === 'tune' && (!Number.isFinite(data.cents) || Math.abs(data.cents) > 600)) return;
    if (type === 'hit' || type === 'damp' || type === 'emote') {
      const senderId = this.isHost ? fromPeerId : data.senderId ?? fromPeerId;
      if (typeof senderId !== 'string' || !senderId || senderId.length > 128) return;
      const senderName = this.roster.get(senderId)?.name || 'Pemain';
      if (type === 'emote') {
        if (typeof text !== 'string' || !text.trim() || text.length > 64) return;
        data = { type, senderId, senderName, text };
      } else {
        const notes = this._notes(data);
        if (!notes || (!(type === 'damp' && noteId === null) && !notes.some(n => n.id === noteId))) return;
        data = { type, senderId, senderName, instId, scale, noteId };
        if (type === 'hit') {
          if (!Number.isFinite(velocity) || velocity < 0 || velocity > 1.2) return;
          data.velocity = velocity;
        }
      }
      if (this.isHost) this.broadcast(data, fromPeerId);
    }

    switch (data.type) {
      case 'clock_ping': {
        if (this.isHost && Number.isSafeInteger(data.clientTimeMs)) {
          const replyConn = this.connections.get(fromPeerId);
          if (replyConn?.open) {
            try {
              replyConn.send({
                type: 'clock_pong',
                clientTimeMs: data.clientTimeMs,
                hostTimeMs: Date.now()
              });
            } catch (_) {}
          }
        }
        break;
      }
      case 'clock_pong': {
        if (Number.isSafeInteger(data.clientTimeMs) && Number.isSafeInteger(data.hostTimeMs)) {
          const now = Date.now();
          const rtt = now - data.clientTimeMs;
          if (rtt >= 0 && rtt < 2000) {
            const estOffset = Math.round(data.hostTimeMs + rtt / 2 - now);
            if (rtt <= this._bestRttMs + 6) {
              this._bestRttMs = Math.min(this._bestRttMs, rtt);
              this.clockOffsetMs = estOffset;
              this.onClockSync(estOffset, rtt);
            }
          }
        }
        break;
      }
      case 'hello':
      case 'profile': {
        const profile = this._profile(fromPeerId, data.profile);
        if (profile) {
          this.roster.set(fromPeerId, profile);
          this.emitRoster();
          if (this.isHost) {
            this.broadcast({
              type: 'roster_sync',
              roster: Array.from(this.roster.values())
            });
            if (data.type === 'hello') {
              this.onGuestConnected(fromPeerId);
            }
          }
        }
        break;
      }
      case 'roster_sync': {
        if (Array.isArray(data.roster) && data.roster.length <= 128) {
          const profiles = Array.from(data.roster, p => this._profile(p?.id, p));
          if (profiles.some(p => !p) || new Set(profiles.map(p => p.id)).size !== profiles.length) return;
          this.roster.clear();
          profiles.forEach(p => this.roster.set(p.id, p));
          this.roster.set(this.localProfile.id, { ...this.localProfile });
          this.emitRoster();
        }
        break;
      }
      case 'hit': {
        this.onRemoteHit(data);
        break;
      }
      case 'damp': {
        this.onRemoteDamp(data);
        break;
      }
      case 'tempo': {
        this.onRemoteTempo(data);
        break;
      }
      case 'tempo_request': {
        if (this.isHost) {
          this.onTempoRequest(data);
        }
        break;
      }
      case 'tune': {
        this.onRemoteTune(data);
        break;
      }
      case 'emote': {
        this.onEmote(data);
        break;
      }
    }
  }

  broadcast(payload, excludePeerId = null) {
    for (const [peerId, conn] of this.connections.entries()) {
      if (peerId === excludePeerId) continue;
      if (conn.open) {
        try {
          conn.send(payload);
        } catch (_) {}
      }
    }
  }

  sendHit(instId, scale, noteId, url, velocity = 1.0) {
    if (!this.peer || this.connections.size === 0) return;
    this.broadcast({
      type: 'hit',
      senderId: this.localProfile.id,
      senderName: this.localProfile.name,
      instId,
      scale,
      noteId,
      url,
      velocity
    });
  }

  sendDamp(instId, scale, noteId) {
    if (!this.peer || this.connections.size === 0) return;
    this.broadcast({
      type: 'damp',
      senderId: this.localProfile.id,
      instId,
      scale,
      noteId
    });
  }

  sendTempo(bpm, running, anchorHostMs = Date.now(), targetPeerId = null) {
    if (!this.isHost || this.connections.size === 0) return;
    const payload = {
      type: 'tempo',
      bpm,
      running,
      anchorHostMs
    };
    if (targetPeerId) {
      const conn = this.connections.get(targetPeerId);
      if (conn?.open) {
        try {
          conn.send(payload);
        } catch (_) {}
      }
      return;
    }
    this.broadcast(payload);
  }

  sendTempoRequest(bpm, running) {
    if (this.isHost || !this.peer || this.connections.size === 0) return;
    this.broadcast({
      type: 'tempo_request',
      bpm,
      running
    });
  }

  sendTune(cents) {
    if (!this.isHost || this.connections.size === 0) return;
    this.broadcast({
      type: 'tune',
      cents
    });
  }

  sendEmote(text) {
    if (!this.peer || this.connections.size === 0) return;
    const msg = {
      type: 'emote',
      senderId: this.localProfile.id,
      senderName: this.localProfile.name,
      text
    };
    this.broadcast(msg);
  }

  emitRoster() {
    this.onRosterChange(Array.from(this.roster.values()));
  }

  leaveRoom() {
    this._session += 1;
    this._cancelPending?.();
    this._cancelPending = null;
    this._manuallyLeaving = true;
    this._clearClockSync();
    for (const conn of this.connections.values()) {
      try {
        conn.close();
      } catch (_) {}
    }
    this.connections.clear();
    if (this.eventSource) {
      try {
        this.eventSource.close();
      } catch (_) {}
      this.eventSource = null;
    }
    if (this.peer) {
      const peer = this.peer;
      this.peer = null;
      try {
        peer.destroy();
      } catch (_) {}
    }
    this.roomCode = null;
    this.hostPeerId = null;
    this.isHost = false;
    this.roster.clear();
    this.emitRoster();
    this.onStatusChange('solo', 'Mode Solo (Offline)');
  }
}
