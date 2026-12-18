// Breachline relay server: serves the game and relays lobby/match messages per room.
// Usage:  cd server && npm install && node server.js   (PORT env var, default 8080)
// Then open http://localhost:8080/?ws=ws://localhost:8080  (or wss://your-domain behind TLS)
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = +process.env.PORT || 8080;
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const file = path.normalize(path.join(ROOT, url === '/' ? 'index.html' : url));
  if (!file.startsWith(ROOT) || file.includes(`${path.sep}server${path.sep}`)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, maxPayload: 64 * 1024 });
const rooms = new Map(); // code -> Set<ws>

wss.on('connection', ws => {
  ws.room = null;
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', raw => {
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return; }
    if (msg.type === 'join' && typeof msg.room === 'string' && /^[A-Z0-9]{4,8}$/.test(msg.room)) {
      leave(ws);
      ws.room = msg.room;
      if (!rooms.has(ws.room)) rooms.set(ws.room, new Set());
      rooms.get(ws.room).add(ws);
      return;
    }
    if (!ws.room || msg.room !== ws.room) return;
    const peers = rooms.get(ws.room);
    if (!peers) return;
    const out = JSON.stringify(msg);
    for (const p of peers) if (p !== ws && p.readyState === 1) p.send(out);
  });
  ws.on('close', () => leave(ws));
});

function leave(ws) {
  if (!ws.room) return;
  const set = rooms.get(ws.room);
  if (set) { set.delete(ws); if (!set.size) rooms.delete(ws.room); }
  ws.room = null;
}

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false; ws.ping();
  }
}, 15000);

server.listen(PORT, () => console.log(`Breachline on http://localhost:${PORT}/?ws=ws://localhost:${PORT}`));
