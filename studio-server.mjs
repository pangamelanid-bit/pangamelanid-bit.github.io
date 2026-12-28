/**
 * PAN Gamelan Studio — Local & Tunnel Dev Server (Zero Dependencies)
 * Serves static studio files and provides a Same-Origin SSE + POST room relay
 * so devices on the same mobile hotspot or Cloudflare tunnel can jam together
 * without WebRTC ICE/CGNAT hairpinning failures.
 *
 * Usage: node studio-server.mjs [port] [--lan]
 */
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const ROOT_DIR = path.dirname(__filename);
const PORT = Number(process.env.PORT || process.argv.slice(2).find(arg => arg !== '--lan') || 8080);
const MAX_BODY_BYTES = 128 * 1024;
const HEARTBEAT_MS = 15000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.pga': 'application/octet-stream',
  '.png': 'image/png'
};

export function publicFiles() {
  const manifestPath = 'audio/studio/manifest.json';
  const files = new Set([
    'studio.html', 'logo-pan-gamelan.png', manifestPath,
    'studio/studio.css', 'studio/studio-app.js', 'studio/instruments-svg.js',
    'studio/audio-engine.js', 'studio/multiplayer.js'
  ]);
  try {
    const catalog = path.join(ROOT_DIR, manifestPath);
    if (fs.realpathSync.native(catalog) === catalog) {
      const { instruments } = JSON.parse(fs.readFileSync(catalog, 'utf8'));
      for (const instrument of instruments) {
        for (const notes of Object.values(instrument.scales)) {
          for (const { url } of notes) {
            if (/^audio\/studio\/[\w-]+\/[\w-]+\/[\w-]+\.pga$/.test(url)) files.add(url);
          }
        }
      }
    }
  } catch (error) {
    console.warn('Cannot load Studio sample catalog:', error.message);
  }
  return files;
}

const MAX_ROOMS = 8;
const MAX_GUESTS = 12;

function normalizeCode(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
}

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function sendSse(res, event, data, id) {
  if (!res || res.destroyed || res.writableEnded) return false;
  try {
    const idLine = id ? `id: ${id}\n` : '';
    if (res.writableLength > MAX_BODY_BYTES) {
      res.destroy();
      return false;
    }
    res.write(`${idLine}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    return true;
  } catch (_) {
    return false;
  }
}

function startHeartbeat(res) {
  return setInterval(() => {
    if (!res.writableEnded) {
      try {
        if (res.writableLength > MAX_BODY_BYTES) return res.destroy();
        res.write(': ping\n\n');
      } catch (_) {}
    }
  }, HEARTBEAT_MS);
}

function resolveRoomForGuest(rooms, requestedCode) {
  const clean = normalizeCode(requestedCode);
  if (!clean) return null;
  if (rooms.has(clean)) return rooms.get(clean);
  if (/^\d{4}$/.test(clean)) {
    const prefixed = `PAN-${clean}`;
    if (rooms.has(prefixed)) return rooms.get(prefixed);
  }
  return null;
}

function handleRoomEvents(req, res, url, rooms) {
  const roomParam = normalizeCode(url.searchParams.get('room'));
  const peerId = String(url.searchParams.get('peerId') || '').trim();
  const role = url.searchParams.get('role') === 'host' ? 'host' : 'guest';
  // EventSource sends the private ID of its ready event again on reconnect.
  const reconnectToken = req.headers['last-event-id'];

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  req.socket?.setNoDelay?.(true);

  if (!roomParam || roomParam.length > 32 || !peerId || peerId.length > 128) {
    sendSse(res, 'room-error', {
      type: 'invalid-request',
      message: 'Parameter room dan peerId wajib diisi.'
    });
    res.end();
    return;
  }

  if (role === 'host') {
    const existing = rooms.get(roomParam);
    if (existing && (existing.hostId !== peerId || existing.hostToken !== reconnectToken)) {
      sendSse(res, 'room-error', {
        type: 'unavailable-id',
        message: `Kode ${roomParam} sudah dipakai. Coba kode lain.`
      });
      res.end();
      return;
    }

    if (!existing && rooms.size >= MAX_ROOMS) {
      sendSse(res, 'room-error', { type: 'full', message: 'Kapasitas server penuh.' });
      return res.end();
    }
    const roomObj = existing || { code: roomParam, hostId: peerId, hostToken: randomUUID(), guests: new Map() };
    const previousRes = roomObj.hostRes;
    clearInterval(roomObj.hostHeartbeat);
    const hostHeartbeat = startHeartbeat(res);
    roomObj.hostRes = res;
    roomObj.hostHeartbeat = hostHeartbeat;
    rooms.set(roomParam, roomObj);
    previousRes?.end();

    sendSse(res, 'ready', { room: roomParam, peerId, role: 'host' }, roomObj.hostToken);

    // Re-announce any active guests if Host SSE reconnected quickly
    for (const guestId of roomObj.guests.keys()) {
      sendSse(res, 'peer-open', { peerId: guestId });
    }

    res.once('close', () => {
      clearInterval(hostHeartbeat);
      const current = rooms.get(roomParam);
      if (!current || current.hostRes !== res) return;
      rooms.delete(roomParam);
      for (const guestEntry of current.guests.values()) {
        clearInterval(guestEntry.heartbeat);
        sendSse(guestEntry.res, 'room-closed', {
          message: 'Host menutup room atau keluar.'
        });
        try {
          guestEntry.res.end();
        } catch (_) {}
      }
      current.guests.clear();
    });
    return;
  }

  // Guest flow
  const roomObj = resolveRoomForGuest(rooms, roomParam);
  if (!roomObj || roomObj.hostRes.writableEnded) {
    sendSse(res, 'room-error', {
      type: 'peer-unavailable',
      message: `Room ${roomParam} tidak ditemukan atau Host belum aktif.`
    });
    res.end();
    return;
  }

  const prevGuest = roomObj.guests.get(peerId);
  if (peerId === roomObj.hostId || (prevGuest && prevGuest.token !== reconnectToken)) {
    sendSse(res, 'room-error', { type: 'unavailable-id', message: 'ID pemain sudah dipakai.' });
    res.end();
    return;
  }

  if (!prevGuest && roomObj.guests.size >= MAX_GUESTS) {
    sendSse(res, 'room-error', { type: 'full', message: 'Room penuh.' });
    return res.end();
  }
  clearInterval(prevGuest?.heartbeat);
  const token = prevGuest?.token || randomUUID();
  const heartbeat = startHeartbeat(res);
  roomObj.guests.set(peerId, { token, res, heartbeat });
  prevGuest?.res.end();

  sendSse(res, 'ready', {
    room: roomObj.code,
    hostId: roomObj.hostId,
    peerId,
    role: 'guest'
  }, token);
  sendSse(roomObj.hostRes, 'peer-open', { peerId });

  res.once('close', () => {
    clearInterval(heartbeat);
    const entry = roomObj.guests.get(peerId);
    if (!entry || entry.res !== res) return;
    roomObj.guests.delete(peerId);
    sendSse(roomObj.hostRes, 'peer-close', { peerId });
  });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

async function handleRoomSend(req, res, rooms) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (_) {
    sendJson(res, 400, { ok: false, error: 'Invalid JSON body' });
    return;
  }

  const code = normalizeCode(body?.room);
  const from = String(body?.from || '').trim();
  const to = String(body?.to || '').trim();
  const payload = body?.payload;

  const roomObj = rooms.get(code);
  if (!roomObj) {
    sendJson(res, 404, { ok: false, error: 'Room not found' });
    return;
  }

  const senderIsHost = from === roomObj.hostId;
  const token = senderIsHost ? roomObj.hostToken : roomObj.guests.get(from)?.token;
  if (!token || req.headers.authorization !== `Bearer ${token}`) {
    sendJson(res, 403, { ok: false, error: 'Invalid sender session' });
    return;
  }

  if (!senderIsHost && to !== roomObj.hostId) {
    sendJson(res, 403, { ok: false, error: 'Guests can only send to the host' });
    return;
  }
  const target = senderIsHost ? roomObj.guests.get(to)?.res : roomObj.hostRes;
  if (!sendSse(target, 'msg', { from, payload })) {
    sendJson(res, 410, { ok: false, error: 'Recipient disconnected' });
    return;
  }
  res.writeHead(204);
  res.end();
}

async function serveStaticFile(req, res, url, files) {
  let urlPath;
  try {
    urlPath = decodeURIComponent(url.pathname);
  } catch (_) {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }

  if (urlPath === '/index.html') {
    res.writeHead(302, { Location: 'https://pangamelanid-bit.github.io/' });
    res.end();
    return;
  }
  const rel = urlPath === '/' ? 'studio.html' : urlPath.slice(1);
  if (!files.has(rel)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const filePath = path.join(ROOT_DIR, rel);
  let stat;
  try {
    if (await fs.promises.realpath(filePath) === filePath) {
      stat = await fs.promises.stat(filePath);
    }
  } catch {
    // Missing or unreadable assets have the same response as unlisted paths.
  }
  if (!stat?.isFile()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const ext = path.extname(filePath);
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext],
    'Content-Length': stat.size,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600'
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => res.destroy());
  res.on('close', () => stream.destroy());
  stream.pipe(res);
}

export function createStudioServer() {
  const files = publicFiles();
  const rooms = new Map();
  const server = http.createServer((req, res) => {
    let url;
    try {
      url = new URL(req.url || '/', 'http://localhost');
    } catch {
      return sendJson(res, 400, { ok: false });
    }

    if (req.method === 'GET' && url.pathname === '/api/studio-health') {
      sendJson(res, 200, { ok: true, relay: 'sse' });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/studio-room/events') {
      handleRoomEvents(req, res, url, rooms);
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/studio-room/send') {
      handleRoomSend(req, res, rooms);
      return;
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      serveStaticFile(req, res, url, files);
      return;
    }

    res.writeHead(405);
    res.end('Method Not Allowed');
  });
  server.maxConnections = 160;
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const server = createStudioServer();
  const host = process.argv.includes('--lan') ? '0.0.0.0' : '127.0.0.1';
  server.listen(PORT, host, () => {
    console.log(`PAN Gamelan Studio server listening on http://${host}:${PORT}`);
  });
}
