import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import next from 'next';
import { WebSocketServer } from 'ws';

const dev = process.argv.includes('--dev');
const hostname = '0.0.0.0';
const port = Number(process.env.PORT || 3000);
const mediaDir = path.join(process.cwd(), 'data', 'encrypted-media');

function getLanIps() {
  const ips = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push({ name, address: net.address });
      }
    }
  }
  return ips;
}

function ensureMediaDir() {
  fs.mkdirSync(mediaDir, { recursive: true });
}

function sweepExpiredMediaFiles() {
  try {
    ensureMediaDir();
    const now = Date.now();
    const files = fs.readdirSync(mediaDir);
    let removed = 0;
    for (const file of files) {
      if (!file.endsWith('.meta.json')) continue;
      const metaPath = path.join(mediaDir, file);
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        if (meta.expiresAt && Date.parse(meta.expiresAt) < now) {
          const encPath = path.join(mediaDir, file.replace('.meta.json', '.enc'));
          if (fs.existsSync(encPath)) fs.unlinkSync(encPath);
          fs.unlinkSync(metaPath);
          removed++;
        }
      } catch {
        // Skip corrupt meta file
      }
    }
    if (removed > 0) {
      console.log(`[media-sweep] Removed ${removed} expired encrypted media file(s).`);
    }
  } catch {
    // Non-fatal
  }
}

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

// Lightweight in-memory WebSocket hub for instant chat pings, typing & WebRTC signaling
const clientsByUser = new Map(); // userId -> Set<WebSocket>
const roomMembers = new Map(); // threadId -> Set<WebSocket>

function sendJson(ws, payload) {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify(payload));
  }
}

function joinRoom(ws, threadId) {
  if (!threadId || typeof threadId !== 'string') return;
  let set = roomMembers.get(threadId);
  if (!set) {
    set = new Set();
    roomMembers.set(threadId, set);
  }
  set.add(ws);
  ws._rooms.add(threadId);
}

function leaveAllRooms(ws) {
  for (const tid of ws._rooms) {
    const set = roomMembers.get(tid);
    if (set) {
      set.delete(ws);
      if (set.size === 0) roomMembers.delete(tid);
    }
  }
  ws._rooms.clear();
}

app.prepare().then(() => {
  ensureMediaDir();
  sweepExpiredMediaFiles();
  setInterval(sweepExpiredMediaFiles, 30 * 60 * 1000).unref();

  const server = http.createServer((req, res) => {
    handle(req, res);
  });

  const wss = new WebSocketServer({ server, path: '/ws/realtime' });

  wss.on('connection', (ws, req) => {
    ws._userId = null;
    ws._rooms = new Set();

    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const uid = url.searchParams.get('userId');
      if (uid && uid.length <= 80) {
        ws._userId = uid;
        let set = clientsByUser.get(uid);
        if (!set) {
          set = new Set();
          clientsByUser.set(uid, set);
        }
        set.add(ws);
      }
    } catch {
      // Allow connect without query param
    }

    sendJson(ws, { type: 'welcome', ts: Date.now() });

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString('utf8'));
      } catch {
        return;
      }

      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'ping') {
        sendJson(ws, { type: 'pong', ts: Date.now(), clientTs: msg.clientTs });
        return;
      }

      if (msg.type === 'join' && typeof msg.threadId === 'string') {
        joinRoom(ws, msg.threadId);
        return;
      }

      if (msg.type === 'leave' && typeof msg.threadId === 'string') {
        const set = roomMembers.get(msg.threadId);
        if (set) {
          set.delete(ws);
          if (set.size === 0) roomMembers.delete(msg.threadId);
        }
        ws._rooms.delete(msg.threadId);
        return;
      }

      // Broadcast chat message arrival or typing event immediately to room peers (0ms push)
      if ((msg.type === 'chat:new' || msg.type === 'typing') && typeof msg.threadId === 'string') {
        const set = roomMembers.get(msg.threadId);
        if (!set) return;
        for (const peer of set) {
          if (peer !== ws) {
            sendJson(peer, msg);
          }
        }
        return;
      }

      // Direct WebRTC signaling relay (offer, answer, ice, activity, ring, hangup)
      if (msg.type === 'rtc:signal' && typeof msg.toUserId === 'string') {
        const peers = clientsByUser.get(msg.toUserId);
        if (!peers) return;
        for (const peer of peers) {
          sendJson(peer, {
            type: 'rtc:signal',
            fromUserId: ws._userId,
            threadId: msg.threadId,
            signalType: msg.signalType,
            payload: msg.payload,
            ts: Date.now(),
          });
        }
      }
    });

    ws.on('close', () => {
      leaveAllRooms(ws);
      if (ws._userId) {
        const set = clientsByUser.get(ws._userId);
        if (set) {
          set.delete(ws);
          if (set.size === 0) clientsByUser.delete(ws._userId);
        }
      }
    });
  });

  server.listen(port, hostname, () => {
    const lanIps = getLanIps();
    console.log('');
    console.log('====================================================');
    console.log('  MEETIOUR SELF-HOSTED LAPTOP SERVER (0$ VERCEL)');
    console.log('====================================================');
    console.log(`  Mode:        ${dev ? 'Development' : 'Production'}`);
    console.log(`  Local URL:   http://localhost:${port}`);
    for (const ip of lanIps) {
      console.log(`  LAN (${ip.name}): http://${ip.address}:${port}`);
    }
    console.log(`  WebSocket:   ws://localhost:${port}/ws/realtime`);
    console.log(`  Media Store: ${mediaDir} (AES-256-GCM .enc blobs)`);
    console.log('');
    console.log('  Share publicly from your laptop for $0 (no port forward):');
    console.log(`    cloudflared tunnel --url http://localhost:${port}`);
    console.log('====================================================');
    console.log('');
  });
});
