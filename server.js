const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const G = require('./game.js');

const PORT = process.env.PORT || 3000;
const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/game.js': ['game.js', 'text/javascript; charset=utf-8'],
};

const server = http.createServer((req, res) => {
  const u = req.url.split('?')[0];
  if (u === '/healthz') { res.writeHead(200); return res.end('ok'); }
  const f = FILES[u];
  if (!f) { res.writeHead(404); return res.end('Não encontrado'); }
  fs.readFile(path.join(__dirname, f[0]), (e, d) => {
    if (e) { res.writeHead(500); return res.end('Erro'); }
    res.writeHead(200, { 'Content-Type': f[1], 'Cache-Control': 'no-cache' });
    res.end(d);
  });
});

const wss = new WebSocketServer({ server, maxPayload: 2048 });
const rooms = new Map();

const newCode = () => {
  const al = 'abcdefghjkmnpqrstuvwxyz23456789';
  let c;
  do { c = ''; for (let i = 0; i < 5; i++) c += al[Math.floor(Math.random() * al.length)]; }
  while (rooms.has(c));
  return c;
};
const sideOf = (r, t) => (r.red === t ? 'r' : r.black === t ? 'b' : null);
const view = r => ({ board: r.board, turn: r.turn, jump: r.jump, winner: r.winner, hasOpponent: !!r.black });
const send = (ws, o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
const broadcast = code => {
  const r = rooms.get(code);
  if (!r) return;
  for (const ws of r.socks) send(ws, { type: 'state', code, side: sideOf(r, ws.token), state: view(r) });
};
const leave = ws => {
  const r = rooms.get(ws.code);
  if (r) r.socks.delete(ws);
  ws.code = null;
};

wss.on('connection', ws => {
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', raw => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;

    if (m.type === 'create' || m.type === 'join') {
      const token = String(m.token || '').slice(0, 64);
      if (token.length < 8) return send(ws, { type: 'error', msg: 'Identificação inválida' });
      leave(ws);
      ws.token = token;
      let code, r;
      if (m.type === 'create') {
        code = newCode();
        r = { red: token, black: null, board: G.init(), turn: 'r', jump: -1, winner: null, socks: new Set(), last: Date.now() };
        rooms.set(code, r);
      } else {
        code = String(m.code || '').toLowerCase().slice(0, 8);
        r = rooms.get(code);
        if (!r) return send(ws, { type: 'error', msg: 'Party não encontrada' });
        if (!sideOf(r, token) && !r.black) r.black = token;
      }
      ws.code = code;
      r.socks.add(ws);
      r.last = Date.now();
      return broadcast(code);
    }

    const r = rooms.get(ws.code);
    if (!r) return;
    const side = sideOf(r, ws.token);
    if (!side) return;

    if (m.type === 'move') {
      if (r.winner || !r.black || r.turn !== side) return;
      const mv = G.legal(r.board, side, r.jump).find(x => x.from === m.from && x.to === m.to);
      if (!mv) return;
      Object.assign(r, G.apply(r.board, mv, side));
      r.last = Date.now();
      broadcast(ws.code);
    } else if (m.type === 'again' && r.winner) {
      Object.assign(r, { board: G.init(), turn: 'r', jump: -1, winner: null });
      broadcast(ws.code);
    }
  });
  ws.on('close', () => leave(ws));
  ws.on('error', () => {});
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 30000);

setInterval(() => {
  const limit = Date.now() - 12 * 3600 * 1000;
  for (const [c, r] of rooms) if (!r.socks.size && r.last < limit) rooms.delete(c);
}, 3600 * 1000);

server.listen(PORT, () => console.log('Damas online rodando na porta ' + PORT));
