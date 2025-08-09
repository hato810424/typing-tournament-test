const http = require('http');
const path = require('path');
const fs = require('fs');
const express = require('express');
const WebSocket = require('ws');

const PORT = process.env.PORT || 3000;
const ADMIN_SECRET = process.env.ADMIN_SECRET || 'secret';
const DATA_FILE = path.join(__dirname, 'data.json');

// 初期データ（8人シングルエリミネーション）
const defaultData = () => ({
  title: 'Typing Tournament',
  size: 8,
  players: [
    'Player 1','Player 2','Player 3','Player 4',
    'Player 5','Player 6','Player 7','Player 8'
  ],
  matches: [] // {round, slotA, slotB, scoreA, scoreB, winner}
});

function loadData() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
    }
  } catch (_) {}
  return defaultData();
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

let state = loadData();

// 現在の状態取得
app.get('/api/state', (_req, res) => {
  res.json(state);
});

// 管理用更新API（シンプル）
app.post('/api/update', (req, res) => {
  const auth = req.headers['x-admin-secret'];
  if (auth !== ADMIN_SECRET) return res.status(401).json({error: 'unauthorized'});
  const next = req.body;
  if (!next || typeof next !== 'object') return res.status(400).json({error: 'invalid body'});
  const playersChanged = Array.isArray(next.players) && JSON.stringify(next.players) !== JSON.stringify(state.players);
  const sizeChanged = typeof next.size !== 'undefined' && Number(next.size) !== Number(state.size);
  state = { ...state, ...next };
  if (playersChanged || sizeChanged) {
    state.matches = [];
  }
  saveData(state);
  broadcast({ type: 'state', payload: state });
  res.json({ ok: true });
});

// 試合結果の登録（勝者・スコア）
app.post('/api/result', (req, res) => {
  const auth = req.headers['x-admin-secret'];
  if (auth !== ADMIN_SECRET) return res.status(401).json({ error: 'unauthorized' });
  const { round, index, scoreA, scoreB, winner } = req.body || {};
  if (!Number.isInteger(round) || !Number.isInteger(index)) {
    return res.status(400).json({ error: 'invalid round/index' });
  }
  if (winner !== 'A' && winner !== 'B') {
    return res.status(400).json({ error: 'winner must be "A" or "B"' });
  }
  const matches = Array.isArray(state.matches) ? state.matches : [];
  const i = matches.findIndex((m) => m.round === round && m.index === index);
  const updated = { round, index, scoreA: Number(scoreA ?? 0), scoreB: Number(scoreB ?? 0), winner };
  if (i >= 0) {
    matches[i] = { ...matches[i], ...updated };
  } else {
    matches.push(updated);
  }
  state.matches = matches;
  saveData(state);
  broadcast({ type: 'state', payload: state });
  res.json({ ok: true });
});

// 試合結果のクリア
app.post('/api/result/clear', (req, res) => {
  const auth = req.headers['x-admin-secret'];
  if (auth !== ADMIN_SECRET) return res.status(401).json({ error: 'unauthorized' });
  const { round, index } = req.body || {};
  if (!Number.isInteger(round) || !Number.isInteger(index)) {
    return res.status(400).json({ error: 'invalid round/index' });
  }
  const matches = Array.isArray(state.matches) ? state.matches : [];
  const next = matches.filter((m) => !(m.round === round && m.index === index));
  state.matches = next;
  saveData(state);
  broadcast({ type: 'state', payload: state });
  res.json({ ok: true });
});

// 管理画面
app.get('/admin', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

function broadcast(message) {
  const raw = JSON.stringify(message);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) client.send(raw);
  }
}

wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ type: 'state', payload: state }));
});

server.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});

