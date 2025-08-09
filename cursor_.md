# タイピングコンテストアプリの開発
_Exported on 2025/8/9 at 13:54:56 JST from Cursor (1.4.2)_

---

**User**

タイピングコンテストのトーナメント表をWebで見れるアプリをつくっていきましょう。
Websocketで同期してすべての閲覧者にリアルタイムで提供されます。

あとわからないことがあったら聞いて

---

**Cursor**

今から最小構成でリアルタイム同期（WebSocket）対応のトーナメント表示アプリをプロジェクト内に用意します。まず Node プロジェクト初期化と依存追加を実行します。

いくつか前提を確認させてください。OKならすぐにプロジェクト初期化と最小構成の実装まで進めます。

- 技術スタックの希望: Node.js＋Express＋`ws`（素のWebSocket）でOK？フロントはビルドなしの素のHTML/CSS/JSで最小構成にします。
- トーナメント形式: シングルエリミネーションで良いですか？初期人数（例: 8/16/32）は？
- 更新方法: 運営のみが試合結果を更新する想定で、簡易な「管理用シークレットキー付きAPI」でOK？（閲覧者は閲覧のみ）
- 永続化: まずはメモリ＋JSONファイル保存（サーバ再起動時に復元）で良いですか？
- 表示: まずはPC向けのブラケット表示（SVG/HTML）を用意、スマホ最適化は後追いでOK？
- 将来: 認証/ユーザー管理や履歴・ログは初版では不要で問題ない？

進めてよければ、以下を実行します（Windows PowerShell 前提）:
- Node初期化、依存追加（`express`, `ws`, `nodemon`）
- サーバ `server.js`（静的配信＋WebSocketブロードキャスト）
- フロント `public/index.html`, `public/app.js`, `public/styles.css`
- `package.json` スクリプト（`start`, `dev`）

実行して良いか、上記の各項目の希望（特にトーナメント人数）だけ教えてください。

---

**User**

はい、進めて

---

**Cursor**

プロジェクト初期化と依存追加を行います。その後、必要なファイルを作成して最小構成のリアルタイム同期アプリを実装します。

最小構成のサーバ・フロント一式を作成し、依存関係を追加して起動確認まで行います。次でファイルをまとめて作成します。

```json
{
  "name": "typing-tournament",
  "version": "0.1.0",
  "description": "リアルタイム同期のタイピングコンテスト・トーナメント表示アプリ",
  "main": "server.js",
  "license": "MIT",
  "scripts": {
    "start": "node server.js",
    "dev": "nodemon --watch server.js --watch public --ext js,html,css server.js"
  },
  "dependencies": {},
  "devDependencies": {}
}
{
  "name": "cursor_test",
  "version": "1.0.0",
  "description": "",
  "main": "index.js",
  "scripts": {
    "test": "echo \"Error: no test specified\" && exit 1"
  },
  "keywords": [],
  "author": "",
  "license": "ISC",
  "packageManager": "pnpm@10.13.1"
}

```

```javascript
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
  state = { ...state, ...next };
  saveData(state);
  broadcast({ type: 'state', payload: state });
  res.json({ ok: true });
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

```

```html
<!doctype html>
<html lang="ja">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Typing Tournament</title>
    <link rel="stylesheet" href="/styles.css" />
  </head>
  <body>
    <header>
      <h1 id="title">Typing Tournament</h1>
    </header>
    <main>
      <div id="bracket"></div>
    </main>
    <footer>
      <span>リアルタイム更新中</span>
    </footer>
    <script src="/app.js"></script>
  </body>
  </html>

```

```javascript
const titleEl = document.getElementById('title');
const bracketEl = document.getElementById('bracket');

function render(state) {
  titleEl.textContent = state.title || 'Typing Tournament';
  const names = state.players || [];
  const size = state.size || names.length;
  // シンプルなブラケット描画（テーブル風）
  const rounds = Math.log2(size) | 0;
  const columns = [];
  for (let r = 0; r < rounds; r++) {
    const matches = size >> (r + 1);
    const rows = [];
    for (let m = 0; m < matches; m++) {
      const idxA = m * (1 << (r + 1)) + 0;
      const idxB = idxA + (1 << r);
      const a = r === 0 ? names[idxA] : '';
      const b = r === 0 ? names[idxB] : '';
      rows.push(`<div class="match"><div class="seed">${a ?? ''}</div><div class="seed">${b ?? ''}</div></div>`);
      rows.push('<div class="spacer"></div>');
    }
    columns.push(`<div class="round">${rows.join('')}</div>`);
  }
  bracketEl.innerHTML = `<div class="bracket">${columns.join('')}</div>`;
}

async function fetchInitial() {
  const res = await fetch('/api/state');
  const data = await res.json();
  render(data);
}

function connectWS() {
  const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${protocol}://${location.host}`);
  ws.onmessage = (ev) => {
    try {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'state') render(msg.payload);
    } catch (_) {}
  };
  ws.onclose = () => setTimeout(connectWS, 1000);
}

fetchInitial();
connectWS();

```

```css
:root { color-scheme: light dark; }
* { box-sizing: border-box; }
body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif; }
header, footer { padding: 12px 16px; border-bottom: 1px solid #ccc; }
footer { border-top: 1px solid #ccc; border-bottom: none; }
main { padding: 16px; }

.bracket { display: grid; grid-auto-flow: column; gap: 24px; align-items: start; }
.round { display: grid; grid-auto-rows: min-content; gap: 16px; }
.match { border: 1px solid #888; border-radius: 8px; overflow: hidden; }
.seed { padding: 8px 10px; border-top: 1px solid #888; }
.seed:first-child { border-top: 0; }
.spacer { height: 16px; }

```

依存関係を追加し、開発サーバーを起動します。

いま依存インストールで `package.json` のJSONエラーが出たので内容を確認し、必要なら修正してから再インストールを実行します。

`package.json` の重複JSONを修正してから依存をインストールします。

```json
{
  "name": "typing-tournament",
  "version": "0.1.0",
  "description": "リアルタイム同期のタイピングコンテスト・トーナメント表示アプリ",
  "main": "server.js",
  "license": "MIT",
  "scripts": {
    "start": "node server.js",
    "dev": "nodemon --watch server.js --watch public --ext js,html,css server.js"
  },
  "dependencies": {},
  "devDependencies": {},
  "packageManager": "pnpm@10.13.1"
}

```

サーバーを起動しました。`http://localhost:3000` を開いてトーナメント表示をご確認ください。

- 管理更新は `POST /api/update` に `x-admin-secret: secret` ヘッダを付け、例えば以下のJSONを送ると即時反映されます:
```json
{ "title": "社内タイピング杯 2025 春", "players": ["A","B","C","D","E","F","G","H"], "size": 8 }
```

不足や要望があれば教えてください。次の拡張候補:
- 試合結果入力UI（管理画面）
- シングル/ダブルエリミネーション切替
- スマホ向けレイアウト微調整
- 常時接続の安定化（心拍・再接続戦略強化）

```json
{ "title": "社内タイピング杯 2025 春", "players": ["A","B","C","D","E","F","G","H"], "size": 8 }
```

---

**User**

管理画面つくって

---

**Cursor**

管理用のシンプルなUIを `/admin` で開けるように、フロントのフォームとAPI連携、サーバのルートを追加します。実装して起動中のサーバに即時反映します。

```javascript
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
  state = { ...state, ...next };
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


```

```html
<!doctype html>
<html lang="ja">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>管理 | Typing Tournament</title>
    <link rel="stylesheet" href="/styles.css" />
    <style>
      main { display: grid; gap: 16px; max-width: 800px; margin: 16px auto; }
      textarea { width: 100%; min-height: 120px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
      input[type="text"], input[type="number"] { width: 100%; }
      form { display: grid; gap: 12px; }
      .row { display: grid; gap: 8px; }
      .players { display: grid; gap: 6px; }
      .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
      .hint { color: #888; font-size: 12px; }
      button { padding: 8px 12px; }
    </style>
  </head>
  <body>
    <header>
      <h1>管理画面</h1>
    </header>
    <main>
      <section>
        <div class="row">
          <label>管理シークレット</label>
          <input id="secret" type="text" placeholder="secret" />
        </div>
        <div class="grid-2">
          <div class="row">
            <label>タイトル</label>
            <input id="title" type="text" placeholder="Typing Tournament" />
          </div>
          <div class="row">
            <label>人数（2の冪）</label>
            <input id="size" type="number" min="2" step="2" value="8" />
          </div>
        </div>
        <div class="row">
          <label>参加者（1行に1名）</label>
          <textarea id="players"></textarea>
          <div class="hint">例: 8人なら8行。余りは空欄でもOK（空文字は無視）。</div>
        </div>
        <div class="row">
          <button id="btnApply">反映</button>
          <span id="status" class="hint"></span>
        </div>
      </section>
      <section>
        <h2>現在の状態</h2>
        <pre id="current" style="white-space: pre-wrap"></pre>
      </section>
    </main>
    <script>
      async function fetchState() {
        const res = await fetch('/api/state');
        return res.json();
      }
      function toLines(text) {
        return text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      }
      async function init() {
        const state = await fetchState();
        document.getElementById('current').textContent = JSON.stringify(state, null, 2);
        document.getElementById('title').value = state.title || '';
        document.getElementById('size').value = state.size || (state.players?.length || 8);
        document.getElementById('players').value = (state.players || []).join('\n');
      }
      async function apply() {
        const secret = document.getElementById('secret').value || 'secret';
        const title = document.getElementById('title').value.trim();
        const size = Number(document.getElementById('size').value);
        const players = toLines(document.getElementById('players').value);
        const payload = { title, size, players };
        const res = await fetch('/api/update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
          body: JSON.stringify(payload)
        });
        const statusEl = document.getElementById('status');
        if (res.ok) {
          statusEl.textContent = '更新しました';
          const cur = await fetchState();
          document.getElementById('current').textContent = JSON.stringify(cur, null, 2);
        } else {
          const err = await res.json().catch(() => ({ error: 'unknown' }));
          statusEl.textContent = 'エラー: ' + (err.error || res.status);
        }
      }
      document.getElementById('btnApply').addEventListener('click', (e) => { e.preventDefault(); apply(); });
      init();
    </script>
  </body>
  </html>

```

- 変更: `server.js`
```diff
+// 管理画面
+app.get('/admin', (_req, res) => {
+  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
+});
```

- 追加: `public/admin.html`（管理UI: シークレット、タイトル、人数、参加者入力 → `POST /api/update`）



- /admin で管理画面を開けます（nodemonで既に反映済み）。

```diff
+// 管理画面
+app.get('/admin', (_req, res) => {
+  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
+});
```

---

**User**

誰が勝ち進んだとかも入力できるようにして

---

**Cursor**

管理画面で試合結果（勝者・スコア）を入力し、閲覧側に勝ち上がりが反映されるようにフロント表示ロジックと管理UIを拡張します。これから必要なファイルを並行で編集します。

管理画面で試合結果を入力し、勝者が自動で次ラウンドに進むようにするため、バックエンドに結果登録APIを追加し、閲覧側の表示ロジックと管理UIを拡張します。これから各ファイルを編集します。

```javascript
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
  state = { ...state, ...next };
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


```

```javascript
const titleEl = document.getElementById('title');
const bracketEl = document.getElementById('bracket');

function render(state) {
  titleEl.textContent = state.title || 'Typing Tournament';
  const names = state.players || [];
  const size = state.size || names.length;
  const roundsCount = Math.log2(size) | 0;

  function getSeedName(round, matchIndex, side) {
    if (round === 0) {
      const idxA = matchIndex * 2;
      const idxB = idxA + 1;
      return side === 'A' ? (names[idxA] ?? '') : (names[idxB] ?? '');
    }
    const prevRound = round - 1;
    const prevMatch = matchIndex * 2 + (side === 'A' ? 0 : 1);
    const prev = state.matches?.find(m => m.round === prevRound && m.index === prevMatch);
    if (!prev) return '';
    // 勝者名を推定
    const nameA = getSeedName(prevRound, prevMatch, 'A');
    const nameB = getSeedName(prevRound, prevMatch, 'B');
    return prev.winner === 'A' ? nameA : prev.winner === 'B' ? nameB : '';
  }

  const columns = [];
  for (let r = 0; r < roundsCount; r++) {
    const matchesInRound = size >> (r + 1);
    const rows = [];
    for (let m = 0; m < matchesInRound; m++) {
      const a = getSeedName(r, m, 'A');
      const b = getSeedName(r, m, 'B');
      const rec = state.matches?.find(x => x.round === r && x.index === m);
      const scoreA = rec?.scoreA ?? '';
      const scoreB = rec?.scoreB ?? '';
      const winnerA = rec?.winner === 'A' ? ' winner' : '';
      const winnerB = rec?.winner === 'B' ? ' winner' : '';
      rows.push(`<div class="match"><div class="seed${winnerA}">${a}</div><div class="seed${winnerB}">${b}</div><div class="score">${scoreA}${scoreA!==''||scoreB!==''?'-':''}${scoreB}</div></div>`);
      rows.push('<div class="spacer"></div>');
    }
    columns.push(`<div class="round">${rows.join('')}</div>`);
  }
  bracketEl.innerHTML = `<div class="bracket">${columns.join('')}</div>`;
}

async function fetchInitial() {
  const res = await fetch('/api/state');
  const data = await res.json();
  render(data);
}

function connectWS() {
  const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${protocol}://${location.host}`);
  ws.onmessage = (ev) => {
    try {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'state') render(msg.payload);
    } catch (_) {}
  };
  ws.onclose = () => setTimeout(connectWS, 1000);
}

fetchInitial();
connectWS();


```

```css
:root { color-scheme: light dark; }
* { box-sizing: border-box; }
body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif; }
header, footer { padding: 12px 16px; border-bottom: 1px solid #ccc; }
footer { border-top: 1px solid #ccc; border-bottom: none; }
main { padding: 16px; }

.bracket { display: grid; grid-auto-flow: column; gap: 24px; align-items: start; }
.round { display: grid; grid-auto-rows: min-content; gap: 16px; }
.match { border: 1px solid #888; border-radius: 8px; overflow: hidden; position: relative; }
.seed { padding: 8px 10px; border-top: 1px solid #888; }
.seed:first-child { border-top: 0; }
.score { position: absolute; right: 8px; top: 50%; transform: translateY(-50%); font-weight: 600; opacity: 0.8; }
.seed.winner { background: rgba(60, 179, 113, 0.2); font-weight: 700; }
.spacer { height: 16px; }


```

```html
<!doctype html>
<html lang="ja">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>管理 | Typing Tournament</title>
    <link rel="stylesheet" href="/styles.css" />
    <style>
      main { display: grid; gap: 16px; max-width: 800px; margin: 16px auto; }
      textarea { width: 100%; min-height: 120px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
      input[type="text"], input[type="number"] { width: 100%; }
      form { display: grid; gap: 12px; }
      .row { display: grid; gap: 8px; }
      .players { display: grid; gap: 6px; }
      .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
      .hint { color: #888; font-size: 12px; }
      button { padding: 8px 12px; }
    </style>
  </head>
  <body>
    <header>
      <h1>管理画面</h1>
    </header>
    <main>
      <section>
        <div class="row">
          <label>管理シークレット</label>
          <input id="secret" type="text" placeholder="secret" />
        </div>
        <div class="grid-2">
          <div class="row">
            <label>タイトル</label>
            <input id="title" type="text" placeholder="Typing Tournament" />
          </div>
          <div class="row">
            <label>人数（2の冪）</label>
            <input id="size" type="number" min="2" step="2" value="8" />
          </div>
        </div>
        <div class="row">
          <label>参加者（1行に1名）</label>
          <textarea id="players"></textarea>
          <div class="hint">例: 8人なら8行。余りは空欄でもOK（空文字は無視）。</div>
        </div>
        <div class="row">
          <button id="btnApply">反映</button>
          <span id="status" class="hint"></span>
        </div>
      </section>
      <section>
        <h2>試合結果</h2>
        <div class="grid-2">
          <div class="row">
            <label>ラウンド (0=初戦)</label>
            <input id="round" type="number" min="0" value="0" />
          </div>
          <div class="row">
            <label>試合番号 (そのラウンド内で0始まり)</label>
            <input id="index" type="number" min="0" value="0" />
          </div>
        </div>
        <div class="grid-2">
          <div class="row">
            <label>スコアA</label>
            <input id="scoreA" type="number" min="0" value="0" />
          </div>
          <div class="row">
            <label>スコアB</label>
            <input id="scoreB" type="number" min="0" value="0" />
          </div>
        </div>
        <div class="row">
          <label>勝者</label>
          <select id="winner">
            <option value="A">A</option>
            <option value="B">B</option>
          </select>
        </div>
        <div class="row">
          <button id="btnResult">結果を登録</button>
          <span id="statusResult" class="hint"></span>
        </div>
      </section>
      <section>
        <h2>現在の状態</h2>
        <pre id="current" style="white-space: pre-wrap"></pre>
      </section>
    </main>
    <script>
      async function fetchState() {
        const res = await fetch('/api/state');
        return res.json();
      }
      function toLines(text) {
        return text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      }
      async function init() {
        const state = await fetchState();
        document.getElementById('current').textContent = JSON.stringify(state, null, 2);
        document.getElementById('title').value = state.title || '';
        document.getElementById('size').value = state.size || (state.players?.length || 8);
        document.getElementById('players').value = (state.players || []).join('\n');
      }
      async function apply() {
        const secret = document.getElementById('secret').value || 'secret';
        const title = document.getElementById('title').value.trim();
        const size = Number(document.getElementById('size').value);
        const players = toLines(document.getElementById('players').value);
        const payload = { title, size, players };
        const res = await fetch('/api/update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
          body: JSON.stringify(payload)
        });
        const statusEl = document.getElementById('status');
        if (res.ok) {
          statusEl.textContent = '更新しました';
          const cur = await fetchState();
          document.getElementById('current').textContent = JSON.stringify(cur, null, 2);
        } else {
          const err = await res.json().catch(() => ({ error: 'unknown' }));
          statusEl.textContent = 'エラー: ' + (err.error || res.status);
        }
      }
      async function submitResult() {
        const secret = document.getElementById('secret').value || 'secret';
        const round = Number(document.getElementById('round').value);
        const index = Number(document.getElementById('index').value);
        const scoreA = Number(document.getElementById('scoreA').value);
        const scoreB = Number(document.getElementById('scoreB').value);
        const winner = document.getElementById('winner').value;
        const res = await fetch('/api/result', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
          body: JSON.stringify({ round, index, scoreA, scoreB, winner })
        });
        const statusEl = document.getElementById('statusResult');
        if (res.ok) {
          statusEl.textContent = '登録しました';
          const cur = await fetchState();
          document.getElementById('current').textContent = JSON.stringify(cur, null, 2);
        } else {
          const err = await res.json().catch(() => ({ error: 'unknown' }));
          statusEl.textContent = 'エラー: ' + (err.error || res.status);
        }
      }
      document.getElementById('btnApply').addEventListener('click', (e) => { e.preventDefault(); apply(); });
      document.getElementById('btnResult').addEventListener('click', (e) => { e.preventDefault(); submitResult(); });
      init();
    </script>
  </body>
  </html>


```

- 変更: `server.js` に結果登録APIを追加
```diff
+// 試合結果の登録（勝者・スコア）
+app.post('/api/result', (req, res) => {
+  const auth = req.headers['x-admin-secret'];
+  if (auth !== ADMIN_SECRET) return res.status(401).json({ error: 'unauthorized' });
+  const { round, index, scoreA, scoreB, winner } = req.body || {};
+  if (!Number.isInteger(round) || !Number.isInteger(index)) {
+    return res.status(400).json({ error: 'invalid round/index' });
+  }
+  if (winner !== 'A' && winner !== 'B') {
+    return res.status(400).json({ error: 'winner must be \"A\" or \"B\"' });
+  }
+  const matches = Array.isArray(state.matches) ? state.matches : [];
+  const i = matches.findIndex((m) => m.round === round && m.index === index);
+  const updated = { round, index, scoreA: Number(scoreA ?? 0), scoreB: Number(scoreB ?? 0), winner };
+  if (i >= 0) { matches[i] = { ...matches[i], ...updated }; } else { matches.push(updated); }
+  state.matches = matches;
+  saveData(state);
+  broadcast({ type: 'state', payload: state });
+  res.json({ ok: true });
+});
```

- 変更: `public/app.js` トーナメント描画を結果反映・勝者ハイライト・スコア表示対応
- 変更: `public/styles.css` 勝者ハイライトとスコア位置のスタイル追加
- 変更: `public/admin.html` 結果入力UI（ラウンド・試合番号・スコアA/B・勝者）と送信処理を追加

使い方:
- `/admin` で管理画面を開き、シークレット（初期値 `secret`）を入力
- 「試合結果」で「ラウンド=0、試合番号=0」は初戦の1試合目、勝者やスコアを入力して「結果を登録」
- 閲覧側 `/` はWebSocketで即時反映され、勝者がハイライト、スコア表示されます

必要なら、結果入力時に候補名（A/Bの選手名）を自動表示や、クリックで勝者選択できるUIにも拡張できます。

```diff
+// 試合結果の登録（勝者・スコア）
+app.post('/api/result', (req, res) => {
+  const auth = req.headers['x-admin-secret'];
+  if (auth !== ADMIN_SECRET) return res.status(401).json({ error: 'unauthorized' });
+  const { round, index, scoreA, scoreB, winner } = req.body || {};
+  if (!Number.isInteger(round) || !Number.isInteger(index)) {
+    return res.status(400).json({ error: 'invalid round/index' });
+  }
+  if (winner !== 'A' && winner !== 'B') {
+    return res.status(400).json({ error: 'winner must be \"A\" or \"B\"' });
+  }
+  const matches = Array.isArray(state.matches) ? state.matches : [];
+  const i = matches.findIndex((m) => m.round === round && m.index === index);
+  const updated = { round, index, scoreA: Number(scoreA ?? 0), scoreB: Number(scoreB ?? 0), winner };
+  if (i >= 0) { matches[i] = { ...matches[i], ...updated }; } else { matches.push(updated); }
+  state.matches = matches;
+  saveData(state);
+  broadcast({ type: 'state', payload: state });
+  res.json({ ok: true });
+});
```

---

**User**

管理画面をバカわかりやすく使いやすくしてほしいです！！

---

**Cursor**

作業内容: バックエンドでトーナメント設定変更時に試合結果を自動リセットする安全策を追加し、管理画面の結果入力UIを「ラウンド/試合選択」「勝者ワンクリック」「未決定へジャンプ」「ローカル保存」などを備えた使いやすい構成に改善します。これから該当ファイルに編集を行います。

```javascript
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


```

```html
<!doctype html>
<html lang="ja">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>管理 | Typing Tournament</title>
    <link rel="stylesheet" href="/styles.css" />
    <style>
      main { display: grid; gap: 16px; max-width: 800px; margin: 16px auto; }
      textarea { width: 100%; min-height: 120px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
      input[type="text"], input[type="number"] { width: 100%; }
      form { display: grid; gap: 12px; }
      .row { display: grid; gap: 8px; }
      .players { display: grid; gap: 6px; }
      .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
      .hint { color: #888; font-size: 12px; }
      button { padding: 8px 12px; }
    </style>
  </head>
  <body>
    <header>
      <h1>管理画面</h1>
    </header>
    <main>
      <section>
        <div class="row">
          <label>管理シークレット</label>
          <input id="secret" type="text" placeholder="secret" />
        </div>
        <div class="grid-2">
          <div class="row">
            <label>タイトル</label>
            <input id="title" type="text" placeholder="Typing Tournament" />
          </div>
          <div class="row">
            <label>人数（2の冪）</label>
            <input id="size" type="number" min="2" step="2" value="8" />
          </div>
        </div>
        <div class="row">
          <div style="display:flex; gap:8px; align-items:center; justify-content:space-between;">
            <label>参加者（1行に1名）</label>
            <div style="display:flex; gap:8px;">
              <button id="btnShuffle" type="button">ランダム並び替え</button>
              <button id="btnAutoSeed" type="button">番号付与</button>
            </div>
          </div>
          <textarea id="players" placeholder="Player 1\nPlayer 2\n..."></textarea>
          <div class="hint">例: 8人なら8行。余りは空欄でもOK（空文字は無視）。</div>
        </div>
        <div class="row">
          <button id="btnApply">反映</button>
          <span id="status" class="hint"></span>
        </div>
      </section>
      <section>
        <h2>試合結果</h2>
        <div class="grid-2">
          <div class="row">
            <label>ラウンド</label>
            <select id="round"></select>
          </div>
          <div class="row">
            <label>試合</label>
            <select id="index"></select>
          </div>
        </div>
        <div class="grid-2">
          <div class="row">
            <label>スコアA</label>
            <input id="scoreA" type="number" min="0" value="0" />
          </div>
          <div class="row">
            <label>スコアB</label>
            <input id="scoreB" type="number" min="0" value="0" />
          </div>
        </div>
        <div class="row" id="pairNames" class="hint"></div>
        <div class="row" style="display:flex; gap:8px;">
          <button id="pickA" type="button">A 勝者にする</button>
          <button id="pickB" type="button">B 勝者にする</button>
          <button id="jumpNext" type="button">未決定の次へ →</button>
        </div>
        <div class="row">
          <button id="btnResult">登録</button>
          <span id="statusResult" class="hint"></span>
        </div>
      </section>
      <section>
        <h2>現在の状態</h2>
        <pre id="current" style="white-space: pre-wrap"></pre>
      </section>
    </main>
    <script>
      async function fetchState() {
        const res = await fetch('/api/state');
        return res.json();
      }
      function toLines(text) {
        return text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      }
      let cached = null;
      function roundsCount(size) { return Math.log2(size|0) | 0; }
      function fillRoundsAndMatches() {
        const size = cached?.size || (cached?.players?.length ?? 8);
        const rc = roundsCount(size);
        const roundSel = document.getElementById('round');
        const indexSel = document.getElementById('index');
        const label = (r) => (rc - r === 1 ? '決勝' : rc - r === 2 ? '準決勝' : rc - r === 3 ? '準々決勝' : `R${r+1}`);
        roundSel.innerHTML = Array.from({length: rc}, (_, r) => `<option value="${r}">${label(r)}</option>`).join('');
        const currentRound = Number(roundSel.value || 0);
        const matchesInRound = size >> (currentRound + 1);
        indexSel.innerHTML = Array.from({length: matchesInRound}, (_, i) => `<option value="${i}">#${i+1}</option>`).join('');
      }
      function getSeedName(round, matchIndex, side) {
        const names = cached?.players || [];
        const size = cached?.size || names.length;
        if (round === 0) {
          const idxA = matchIndex * 2;
          const idxB = idxA + 1;
          return side === 'A' ? (names[idxA] ?? '') : (names[idxB] ?? '');
        }
        const prevRound = round - 1;
        const prevMatch = matchIndex * 2 + (side === 'A' ? 0 : 1);
        const prev = cached?.matches?.find(m => m.round === prevRound && m.index === prevMatch);
        if (!prev) return '';
        const nameA = getSeedName(prevRound, prevMatch, 'A');
        const nameB = getSeedName(prevRound, prevMatch, 'B');
        return prev.winner === 'A' ? nameA : prev.winner === 'B' ? nameB : '';
      }
      function updatePairNamesPreview() {
        const round = Number(document.getElementById('round').value || 0);
        const index = Number(document.getElementById('index').value || 0);
        const a = getSeedName(round, index, 'A') || '未定';
        const b = getSeedName(round, index, 'B') || '未定';
        document.getElementById('pairNames').textContent = `A: ${a}  vs  B: ${b}`;
      }
      async function init() {
        cached = await fetchState();
        document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
        document.getElementById('title').value = cached.title || '';
        document.getElementById('size').value = cached.size || (cached.players?.length || 8);
        document.getElementById('players').value = (cached.players || []).join('\n');
        fillRoundsAndMatches();
        updatePairNamesPreview();
      }
      async function apply() {
        const secret = document.getElementById('secret').value || 'secret';
        const title = document.getElementById('title').value.trim();
        const size = Number(document.getElementById('size').value);
        const players = toLines(document.getElementById('players').value);
        const payload = { title, size, players };
        const res = await fetch('/api/update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
          body: JSON.stringify(payload)
        });
        const statusEl = document.getElementById('status');
        if (res.ok) {
          statusEl.textContent = '更新しました（結果はリセットされます）';
          cached = await fetchState();
          document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
          fillRoundsAndMatches();
          updatePairNamesPreview();
        } else {
          const err = await res.json().catch(() => ({ error: 'unknown' }));
          statusEl.textContent = 'エラー: ' + (err.error || res.status);
        }
      }
      async function submitResult() {
        const secret = document.getElementById('secret').value || 'secret';
        const round = Number(document.getElementById('round').value);
        const index = Number(document.getElementById('index').value);
        const scoreA = Number(document.getElementById('scoreA').value);
        const scoreB = Number(document.getElementById('scoreB').value);
        const winner = localStorage.getItem('admin_last_winner') || 'A';
        const res = await fetch('/api/result', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
          body: JSON.stringify({ round, index, scoreA, scoreB, winner })
        });
        const statusEl = document.getElementById('statusResult');
        if (res.ok) {
          statusEl.textContent = '登録しました';
          cached = await fetchState();
          document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
          // 次の未決定へ自動ジャンプ
          jumpToNextPending();
        } else {
          const err = await res.json().catch(() => ({ error: 'unknown' }));
          statusEl.textContent = 'エラー: ' + (err.error || res.status);
        }
      }
      function jumpToNextPending() {
        if (!cached) return;
        const size = cached.size || cached.players?.length || 8;
        const rc = roundsCount(size);
        for (let r = 0; r < rc; r++) {
          const matches = size >> (r + 1);
          for (let i = 0; i < matches; i++) {
            const found = cached.matches?.find(m => m.round === r && m.index === i);
            if (!found || !found.winner) {
              document.getElementById('round').value = String(r);
              fillRoundsAndMatches();
              document.getElementById('index').value = String(i);
              updatePairNamesPreview();
              return;
            }
          }
        }
      }
      function setWinnerAndPreview(side) {
        localStorage.setItem('admin_last_winner', side);
        const a = document.getElementById('pairNames').textContent;
        document.getElementById('statusResult').textContent = `勝者: ${side}`;
      }
      document.getElementById('round').addEventListener('change', () => { fillRoundsAndMatches(); updatePairNamesPreview(); });
      document.getElementById('index').addEventListener('change', updatePairNamesPreview);
      document.getElementById('pickA').addEventListener('click', () => setWinnerAndPreview('A'));
      document.getElementById('pickB').addEventListener('click', () => setWinnerAndPreview('B'));
      document.getElementById('jumpNext').addEventListener('click', jumpToNextPending);
      document.getElementById('btnShuffle').addEventListener('click', () => {
        const lines = toLines(document.getElementById('players').value);
        for (let i = lines.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [lines[i], lines[j]] = [lines[j], lines[i]]; }
        document.getElementById('players').value = lines.join('\n');
      });
      document.getElementById('btnAutoSeed').addEventListener('click', () => {
        const lines = toLines(document.getElementById('players').value);
        document.getElementById('players').value = lines.map((n, i) => `${String(i+1).padStart(2,'0')}. ${n}`).join('\n');
      });
      document.getElementById('btnApply').addEventListener('click', (e) => { e.preventDefault(); apply(); });
      document.getElementById('btnResult').addEventListener('click', (e) => { e.preventDefault(); submitResult(); });
      init();
    </script>
  </body>
  </html>


```

```javascript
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


```

```html
<!doctype html>
<html lang="ja">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>管理 | Typing Tournament</title>
    <link rel="stylesheet" href="/styles.css" />
    <style>
      main { display: grid; gap: 16px; max-width: 800px; margin: 16px auto; }
      textarea { width: 100%; min-height: 120px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
      input[type="text"], input[type="number"] { width: 100%; }
      form { display: grid; gap: 12px; }
      .row { display: grid; gap: 8px; }
      .players { display: grid; gap: 6px; }
      .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
      .hint { color: #888; font-size: 12px; }
      button { padding: 8px 12px; }
    </style>
  </head>
  <body>
    <header>
      <h1>管理画面</h1>
    </header>
    <main>
      <section>
        <div class="row">
          <label>管理シークレット</label>
          <input id="secret" type="text" placeholder="secret" />
        </div>
        <div class="grid-2">
          <div class="row">
            <label>タイトル</label>
            <input id="title" type="text" placeholder="Typing Tournament" />
          </div>
          <div class="row">
            <label>人数（2の冪）</label>
            <input id="size" type="number" min="2" step="2" value="8" />
          </div>
        </div>
        <div class="row">
          <div style="display:flex; gap:8px; align-items:center; justify-content:space-between;">
            <label>参加者（1行に1名）</label>
            <div style="display:flex; gap:8px;">
              <button id="btnShuffle" type="button">ランダム並び替え</button>
              <button id="btnAutoSeed" type="button">番号付与</button>
            </div>
          </div>
          <textarea id="players" placeholder="Player 1\nPlayer 2\n..."></textarea>
          <div class="hint">例: 8人なら8行。余りは空欄でもOK（空文字は無視）。</div>
        </div>
        <div class="row">
          <button id="btnApply">反映</button>
          <span id="status" class="hint"></span>
        </div>
      </section>
      <section>
        <h2>試合結果</h2>
        <div class="grid-2">
          <div class="row">
            <label>ラウンド</label>
            <select id="round"></select>
          </div>
          <div class="row">
            <label>試合</label>
            <select id="index"></select>
          </div>
        </div>
        <div class="grid-2">
          <div class="row">
            <label>スコアA</label>
            <input id="scoreA" type="number" min="0" value="0" />
          </div>
          <div class="row">
            <label>スコアB</label>
            <input id="scoreB" type="number" min="0" value="0" />
          </div>
        </div>
        <div class="row" id="pairNames" class="hint"></div>
        <div class="row" style="display:flex; gap:8px; flex-wrap: wrap;">
          <button id="pickA" type="button">A 勝者にする</button>
          <button id="pickB" type="button">B 勝者にする</button>
          <button id="jumpNext" type="button">未決定の次へ →</button>
          <button id="clearMatch" type="button">この試合をクリア</button>
        </div>
        <div class="row">
          <button id="btnResult">登録</button>
          <span id="statusResult" class="hint"></span>
        </div>
      </section>
      <section>
        <h2>現在の状態</h2>
        <pre id="current" style="white-space: pre-wrap"></pre>
      </section>
    </main>
    <script>
      async function fetchState() {
        const res = await fetch('/api/state');
        return res.json();
      }
      function toLines(text) {
        return text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      }
      let cached = null;
      function roundsCount(size) { return Math.log2(size|0) | 0; }
      function fillRoundsAndMatches() {
        const size = cached?.size || (cached?.players?.length ?? 8);
        const rc = roundsCount(size);
        const roundSel = document.getElementById('round');
        const indexSel = document.getElementById('index');
        const label = (r) => (rc - r === 1 ? '決勝' : rc - r === 2 ? '準決勝' : rc - r === 3 ? '準々決勝' : `R${r+1}`);
        roundSel.innerHTML = Array.from({length: rc}, (_, r) => `<option value="${r}">${label(r)}</option>`).join('');
        const currentRound = Number(roundSel.value || 0);
        const matchesInRound = size >> (currentRound + 1);
        indexSel.innerHTML = Array.from({length: matchesInRound}, (_, i) => `<option value="${i}">#${i+1}</option>`).join('');
      }
      function getSeedName(round, matchIndex, side) {
        const names = cached?.players || [];
        const size = cached?.size || names.length;
        if (round === 0) {
          const idxA = matchIndex * 2;
          const idxB = idxA + 1;
          return side === 'A' ? (names[idxA] ?? '') : (names[idxB] ?? '');
        }
        const prevRound = round - 1;
        const prevMatch = matchIndex * 2 + (side === 'A' ? 0 : 1);
        const prev = cached?.matches?.find(m => m.round === prevRound && m.index === prevMatch);
        if (!prev) return '';
        const nameA = getSeedName(prevRound, prevMatch, 'A');
        const nameB = getSeedName(prevRound, prevMatch, 'B');
        return prev.winner === 'A' ? nameA : prev.winner === 'B' ? nameB : '';
      }
      function updatePairNamesPreview() {
        const round = Number(document.getElementById('round').value || 0);
        const index = Number(document.getElementById('index').value || 0);
        const a = getSeedName(round, index, 'A') || '未定';
        const b = getSeedName(round, index, 'B') || '未定';
        document.getElementById('pairNames').textContent = `A: ${a}  vs  B: ${b}`;
      }
      async function init() {
        cached = await fetchState();
        document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
        document.getElementById('title').value = cached.title || '';
        document.getElementById('size').value = cached.size || (cached.players?.length || 8);
        document.getElementById('players').value = (cached.players || []).join('\n');
        fillRoundsAndMatches();
        updatePairNamesPreview();
      }
      async function apply() {
        const secret = document.getElementById('secret').value || 'secret';
        const title = document.getElementById('title').value.trim();
        const size = Number(document.getElementById('size').value);
        const players = toLines(document.getElementById('players').value);
        const payload = { title, size, players };
        const res = await fetch('/api/update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
          body: JSON.stringify(payload)
        });
        const statusEl = document.getElementById('status');
        if (res.ok) {
          statusEl.textContent = '更新しました（結果はリセットされます）';
          cached = await fetchState();
          document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
          fillRoundsAndMatches();
          updatePairNamesPreview();
        } else {
          const err = await res.json().catch(() => ({ error: 'unknown' }));
          statusEl.textContent = 'エラー: ' + (err.error || res.status);
        }
      }
      async function submitResult() {
        const secret = document.getElementById('secret').value || 'secret';
        const round = Number(document.getElementById('round').value);
        const index = Number(document.getElementById('index').value);
        const scoreA = Number(document.getElementById('scoreA').value);
        const scoreB = Number(document.getElementById('scoreB').value);
        const winner = localStorage.getItem('admin_last_winner') || 'A';
        const res = await fetch('/api/result', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
          body: JSON.stringify({ round, index, scoreA, scoreB, winner })
        });
        const statusEl = document.getElementById('statusResult');
        if (res.ok) {
          statusEl.textContent = '登録しました';
          cached = await fetchState();
          document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
          // 次の未決定へ自動ジャンプ
          jumpToNextPending();
        } else {
          const err = await res.json().catch(() => ({ error: 'unknown' }));
          statusEl.textContent = 'エラー: ' + (err.error || res.status);
        }
      }
      async function clearCurrentMatch() {
        const secret = document.getElementById('secret').value || 'secret';
        const round = Number(document.getElementById('round').value);
        const index = Number(document.getElementById('index').value);
        const res = await fetch('/api/result/clear', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
          body: JSON.stringify({ round, index })
        });
        const statusEl = document.getElementById('statusResult');
        if (res.ok) {
          statusEl.textContent = 'クリアしました';
          cached = await fetchState();
          document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
          updatePairNamesPreview();
        } else {
          const err = await res.json().catch(() => ({ error: 'unknown' }));
          statusEl.textContent = 'エラー: ' + (err.error || res.status);
        }
      }
      function jumpToNextPending() {
        if (!cached) return;
        const size = cached.size || cached.players?.length || 8;
        const rc = roundsCount(size);
        for (let r = 0; r < rc; r++) {
          const matches = size >> (r + 1);
          for (let i = 0; i < matches; i++) {
            const found = cached.matches?.find(m => m.round === r && m.index === i);
            if (!found || !found.winner) {
              document.getElementById('round').value = String(r);
              fillRoundsAndMatches();
              document.getElementById('index').value = String(i);
              updatePairNamesPreview();
              return;
            }
          }
        }
      }
      function setWinnerAndPreview(side) {
        localStorage.setItem('admin_last_winner', side);
        const a = document.getElementById('pairNames').textContent;
        document.getElementById('statusResult').textContent = `勝者: ${side}`;
      }
      document.getElementById('round').addEventListener('change', () => { fillRoundsAndMatches(); updatePairNamesPreview(); });
      document.getElementById('index').addEventListener('change', updatePairNamesPreview);
      document.getElementById('pickA').addEventListener('click', () => setWinnerAndPreview('A'));
      document.getElementById('pickB').addEventListener('click', () => setWinnerAndPreview('B'));
      document.getElementById('jumpNext').addEventListener('click', jumpToNextPending);
      document.getElementById('btnShuffle').addEventListener('click', () => {
        const lines = toLines(document.getElementById('players').value);
        for (let i = lines.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [lines[i], lines[j]] = [lines[j], lines[i]]; }
        document.getElementById('players').value = lines.join('\n');
      });
      document.getElementById('btnAutoSeed').addEventListener('click', () => {
        const lines = toLines(document.getElementById('players').value);
        document.getElementById('players').value = lines.map((n, i) => `${String(i+1).padStart(2,'0')}. ${n}`).join('\n');
      });
      document.getElementById('btnApply').addEventListener('click', (e) => { e.preventDefault(); apply(); });
      document.getElementById('btnResult').addEventListener('click', (e) => { e.preventDefault(); submitResult(); });
      document.getElementById('clearMatch').addEventListener('click', (e) => { e.preventDefault(); clearCurrentMatch(); });
      init();
    </script>
  </body>
  </html>


```

- 変更: `server.js`
```diff
@@
 app.post('/api/update', (req, res) => {
   const auth = req.headers['x-admin-secret'];
   if (auth !== ADMIN_SECRET) return res.status(401).json({error: 'unauthorized'});
   const next = req.body;
   if (!next || typeof next !== 'object') return res.status(400).json({error: 'invalid body'});
-  state = { ...state, ...next };
+  const playersChanged = Array.isArray(next.players) && JSON.stringify(next.players) !== JSON.stringify(state.players);
+  const sizeChanged = typeof next.size !== 'undefined' && Number(next.size) !== Number(state.size);
+  state = { ...state, ...next };
+  if (playersChanged || sizeChanged) {
+    state.matches = [];
+  }
   saveData(state);
   broadcast({ type: 'state', payload: state });
   res.json({ ok: true });
 });
@@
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
+
+// 試合結果のクリア
+app.post('/api/result/clear', (req, res) => {
+  const auth = req.headers['x-admin-secret'];
+  if (auth !== ADMIN_SECRET) return res.status(401).json({ error: 'unauthorized' });
+  const { round, index } = req.body || {};
+  if (!Number.isInteger(round) || !Number.isInteger(index)) {
+    return res.status(400).json({ error: 'invalid round/index' });
+  }
+  const matches = Array.isArray(state.matches) ? state.matches : [];
+  const next = matches.filter((m) => !(m.round === round && m.index === index));
+  state.matches = next;
+  saveData(state);
+  broadcast({ type: 'state', payload: state });
+  res.json({ ok: true });
+});
```

- 変更: `public/admin.html`
```diff
@@
-        <div class="row">
-          <label>参加者（1行に1名）</label>
-          <textarea id="players"></textarea>
-          <div class="hint">例: 8人なら8行。余りは空欄でもOK（空文字は無視）。</div>
-        </div>
+        <div class="row">
+          <div style="display:flex; gap:8px; align-items:center; justify-content:space-between;">
+            <label>参加者（1行に1名）</label>
+            <div style="display:flex; gap:8px;">
+              <button id="btnShuffle" type="button">ランダム並び替え</button>
+              <button id="btnAutoSeed" type="button">番号付与</button>
+            </div>
+          </div>
+          <textarea id="players" placeholder="Player 1&#10;Player 2&#10;..."></textarea>
+          <div class="hint">例: 8人なら8行。余りは空欄でもOK（空文字は無視）。</div>
+        </div>
@@
-        <div class="grid-2">
-          <div class="row">
-            <label>ラウンド (0=初戦)</label>
-            <input id="round" type="number" min="0" value="0" />
-          </div>
-          <div class="row">
-            <label>試合番号 (そのラウンド内で0始まり)</label>
-            <input id="index" type="number" min="0" value="0" />
-          </div>
-        </div>
+        <div class="grid-2">
+          <div class="row">
+            <label>ラウンド</label>
+            <select id="round"></select>
+          </div>
+          <div class="row">
+            <label>試合</label>
+            <select id="index"></select>
+          </div>
+        </div>
@@
-        <div class="row">
-          <label>勝者</label>
-          <select id="winner">
-            <option value="A">A</option>
-            <option value="B">B</option>
-          </select>
-        </div>
+        <div class="row" id="pairNames" class="hint"></div>
+        <div class="row" style="display:flex; gap:8px; flex-wrap: wrap;">
+          <button id="pickA" type="button">A 勝者にする</button>
+          <button id="pickB" type="button">B 勝者にする</button>
+          <button id="jumpNext" type="button">未決定の次へ →</button>
+          <button id="clearMatch" type="button">この試合をクリア</button>
+        </div>
@@
-          statusEl.textContent = '更新しました';
-          const cur = await fetchState();
-          document.getElementById('current').textContent = JSON.stringify(cur, null, 2);
+          statusEl.textContent = '更新しました（結果はリセットされます）';
+          cached = await fetchState();
+          document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
+          fillRoundsAndMatches();
+          updatePairNamesPreview();
@@
-      async function init() {
-        const state = await fetchState();
-        document.getElementById('current').textContent = JSON.stringify(state, null, 2);
-        document.getElementById('title').value = state.title || '';
-        document.getElementById('size').value = state.size || (state.players?.length || 8);
-        document.getElementById('players').value = (state.players || []).join('\n');
-      }
+      let cached = null;
+      function roundsCount(size) { return Math.log2(size|0) | 0; }
+      function fillRoundsAndMatches() {
+        const size = cached?.size || (cached?.players?.length ?? 8);
+        const rc = roundsCount(size);
+        const roundSel = document.getElementById('round');
+        const indexSel = document.getElementById('index');
+        const label = (r) => (rc - r === 1 ? '決勝' : rc - r === 2 ? '準決勝' : rc - r === 3 ? '準々決勝' : `R${r+1}`);
+        roundSel.innerHTML = Array.from({length: rc}, (_, r) => `<option value="${r}">${label(r)}</option>`).join('');
+        const currentRound = Number(roundSel.value || 0);
+        const matchesInRound = size >> (currentRound + 1);
+        indexSel.innerHTML = Array.from({length: matchesInRound}, (_, i) => `<option value="${i}">#${i+1}</option>`).join('');
+      }
+      function getSeedName(round, matchIndex, side) {
+        const names = cached?.players || [];
+        const size = cached?.size || names.length;
+        if (round === 0) {
+          const idxA = matchIndex * 2;
+          const idxB = idxA + 1;
+          return side === 'A' ? (names[idxA] ?? '') : (names[idxB] ?? '');
+        }
+        const prevRound = round - 1;
+        const prevMatch = matchIndex * 2 + (side === 'A' ? 0 : 1);
+        const prev = cached?.matches?.find(m => m.round === prevRound && m.index === prevMatch);
+        if (!prev) return '';
+        const nameA = getSeedName(prevRound, prevMatch, 'A');
+        const nameB = getSeedName(prevRound, prevMatch, 'B');
+        return prev.winner === 'A' ? nameA : prev.winner === 'B' ? nameB : '';
+      }
+      function updatePairNamesPreview() {
+        const round = Number(document.getElementById('round').value || 0);
+        const index = Number(document.getElementById('index').value || 0);
+        const a = getSeedName(round, index, 'A') || '未定';
+        const b = getSeedName(round, index, 'B') || '未定';
+        document.getElementById('pairNames').textContent = `A: ${a}  vs  B: ${b}`;
+      }
+      async function init() {
+        cached = await fetchState();
+        document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
+        document.getElementById('title').value = cached.title || '';
+        document.getElementById('size').value = cached.size || (cached.players?.length || 8);
+        document.getElementById('players').value = (cached.players || []).join('\n');
+        fillRoundsAndMatches();
+        updatePairNamesPreview();
+      }
@@
-        const winner = document.getElementById('winner').value;
+        const winner = localStorage.getItem('admin_last_winner') || 'A';
@@
-          const cur = await fetchState();
-          document.getElementById('current').textContent = JSON.stringify(cur, null, 2);
-          // 次の未決定へ自動ジャンプ
-          jumpToNextPending();
+          cached = await fetchState();
+          document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
+          jumpToNextPending();
@@
+      async function clearCurrentMatch() {
+        const secret = document.getElementById('secret').value || 'secret';
+        const round = Number(document.getElementById('round').value);
+        const index = Number(document.getElementById('index').value);
+        const res = await fetch('/api/result/clear', {
+          method: 'POST',
+          headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
+          body: JSON.stringify({ round, index })
+        });
+        const statusEl = document.getElementById('statusResult');
+        if (res.ok) {
+          statusEl.textContent = 'クリアしました';
+          cached = await fetchState();
+          document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
+          updatePairNamesPreview();
+        } else {
+          const err = await res.json().catch(() => ({ error: 'unknown' }));
+          statusEl.textContent = 'エラー: ' + (err.error || res.status);
+        }
+      }
+      function jumpToNextPending() {
+        if (!cached) return;
+        const size = cached.size || cached.players?.length || 8;
+        const rc = roundsCount(size);
+        for (let r = 0; r < rc; r++) {
+          const matches = size >> (r + 1);
+          for (let i = 0; i < matches; i++) {
+            const found = cached.matches?.find(m => m.round === r && m.index === i);
+            if (!found || !found.winner) {
+              document.getElementById('round').value = String(r);
+              fillRoundsAndMatches();
+              document.getElementById('index').value = String(i);
+              updatePairNamesPreview();
+              return;
+            }
+          }
+        }
+      }
+      function setWinnerAndPreview(side) {
+        localStorage.setItem('admin_last_winner', side);
+        document.getElementById('statusResult').textContent = `勝者: ${side}`;
+      }
+      document.getElementById('round').addEventListener('change', () => { fillRoundsAndMatches(); updatePairNamesPreview(); });
+      document.getElementById('index').addEventListener('change', updatePairNamesPreview);
+      document.getElementById('pickA').addEventListener('click', () => setWinnerAndPreview('A'));
+      document.getElementById('pickB').addEventListener('click', () => setWinnerAndPreview('B'));
+      document.getElementById('jumpNext').addEventListener('click', jumpToNextPending);
+      document.getElementById('clearMatch').addEventListener('click', (e) => { e.preventDefault(); clearCurrentMatch(); });
+      document.getElementById('btnShuffle').addEventListener('click', () => {
+        const lines = toLines(document.getElementById('players').value);
+        for (let i = lines.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [lines[i], lines[j]] = [lines[j], lines[i]]; }
+        document.getElementById('players').value = lines.join('\n');
+      });
+      document.getElementById('btnAutoSeed').addEventListener('click', () => {
+        const lines = toLines(document.getElementById('players').value);
+        document.getElementById('players').value = lines.map((n, i) => `${String(i+1).padStart(2,'0')}. ${n}`).join('\n');
+      });
```

```diff
@@
 app.post('/api/update', (req, res) => {
   const auth = req.headers['x-admin-secret'];
   if (auth !== ADMIN_SECRET) return res.status(401).json({error: 'unauthorized'});
   const next = req.body;
   if (!next || typeof next !== 'object') return res.status(400).json({error: 'invalid body'});
-  state = { ...state, ...next };
+  const playersChanged = Array.isArray(next.players) && JSON.stringify(next.players) !== JSON.stringify(state.players);
+  const sizeChanged = typeof next.size !== 'undefined' && Number(next.size) !== Number(state.size);
+  state = { ...state, ...next };
+  if (playersChanged || sizeChanged) {
+    state.matches = [];
+  }
   saveData(state);
   broadcast({ type: 'state', payload: state });
   res.json({ ok: true });
 });
@@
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
+
+// 試合結果のクリア
+app.post('/api/result/clear', (req, res) => {
+  const auth = req.headers['x-admin-secret'];
+  if (auth !== ADMIN_SECRET) return res.status(401).json({ error: 'unauthorized' });
+  const { round, index } = req.body || {};
+  if (!Number.isInteger(round) || !Number.isInteger(index)) {
+    return res.status(400).json({ error: 'invalid round/index' });
+  }
+  const matches = Array.isArray(state.matches) ? state.matches : [];
+  const next = matches.filter((m) => !(m.round === round && m.index === index));
+  state.matches = next;
+  saveData(state);
+  broadcast({ type: 'state', payload: state });
+  res.json({ ok: true });
+});
```

```diff
@@
-        <div class="row">
-          <label>参加者（1行に1名）</label>
-          <textarea id="players"></textarea>
-          <div class="hint">例: 8人なら8行。余りは空欄でもOK（空文字は無視）。</div>
-        </div>
+        <div class="row">
+          <div style="display:flex; gap:8px; align-items:center; justify-content:space-between;">
+            <label>参加者（1行に1名）</label>
+            <div style="display:flex; gap:8px;">
+              <button id="btnShuffle" type="button">ランダム並び替え</button>
+              <button id="btnAutoSeed" type="button">番号付与</button>
+            </div>
+          </div>
+          <textarea id="players" placeholder="Player 1&#10;Player 2&#10;..."></textarea>
+          <div class="hint">例: 8人なら8行。余りは空欄でもOK（空文字は無視）。</div>
+        </div>
@@
-        <div class="grid-2">
-          <div class="row">
-            <label>ラウンド (0=初戦)</label>
-            <input id="round" type="number" min="0" value="0" />
-          </div>
-          <div class="row">
-            <label>試合番号 (そのラウンド内で0始まり)</label>
-            <input id="index" type="number" min="0" value="0" />
-          </div>
-        </div>
+        <div class="grid-2">
+          <div class="row">
+            <label>ラウンド</label>
+            <select id="round"></select>
+          </div>
+          <div class="row">
+            <label>試合</label>
+            <select id="index"></select>
+          </div>
+        </div>
@@
-        <div class="row">
-          <label>勝者</label>
-          <select id="winner">
-            <option value="A">A</option>
-            <option value="B">B</option>
-          </select>
-        </div>
+        <div class="row" id="pairNames" class="hint"></div>
+        <div class="row" style="display:flex; gap:8px; flex-wrap: wrap;">
+          <button id="pickA" type="button">A 勝者にする</button>
+          <button id="pickB" type="button">B 勝者にする</button>
+          <button id="jumpNext" type="button">未決定の次へ →</button>
+          <button id="clearMatch" type="button">この試合をクリア</button>
+        </div>
@@
-          statusEl.textContent = '更新しました';
-          const cur = await fetchState();
-          document.getElementById('current').textContent = JSON.stringify(cur, null, 2);
+          statusEl.textContent = '更新しました（結果はリセットされます）';
+          cached = await fetchState();
+          document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
+          fillRoundsAndMatches();
+          updatePairNamesPreview();
@@
-      async function init() {
-        const state = await fetchState();
-        document.getElementById('current').textContent = JSON.stringify(state, null, 2);
-        document.getElementById('title').value = state.title || '';
-        document.getElementById('size').value = state.size || (state.players?.length || 8);
-        document.getElementById('players').value = (state.players || []).join('\n');
-      }
+      let cached = null;
+      function roundsCount(size) { return Math.log2(size|0) | 0; }
+      function fillRoundsAndMatches() {
+        const size = cached?.size || (cached?.players?.length ?? 8);
+        const rc = roundsCount(size);
+        const roundSel = document.getElementById('round');
+        const indexSel = document.getElementById('index');
+        const label = (r) => (rc - r === 1 ? '決勝' : rc - r === 2 ? '準決勝' : rc - r === 3 ? '準々決勝' : `R${r+1}`);
+        roundSel.innerHTML = Array.from({length: rc}, (_, r) => `<option value="${r}">${label(r)}</option>`).join('');
+        const currentRound = Number(roundSel.value || 0);
+        const matchesInRound = size >> (currentRound + 1);
+        indexSel.innerHTML = Array.from({length: matchesInRound}, (_, i) => `<option value="${i}">#${i+1}</option>`).join('');
+      }
+      function getSeedName(round, matchIndex, side) {
+        const names = cached?.players || [];
+        const size = cached?.size || names.length;
+        if (round === 0) {
+          const idxA = matchIndex * 2;
+          const idxB = idxA + 1;
+          return side === 'A' ? (names[idxA] ?? '') : (names[idxB] ?? '');
+        }
+        const prevRound = round - 1;
+        const prevMatch = matchIndex * 2 + (side === 'A' ? 0 : 1);
+        const prev = cached?.matches?.find(m => m.round === prevRound && m.index === prevMatch);
+        if (!prev) return '';
+        const nameA = getSeedName(prevRound, prevMatch, 'A');
+        const nameB = getSeedName(prevRound, prevMatch, 'B');
+        return prev.winner === 'A' ? nameA : prev.winner === 'B' ? nameB : '';
+      }
+      function updatePairNamesPreview() {
+        const round = Number(document.getElementById('round').value || 0);
+        const index = Number(document.getElementById('index').value || 0);
+        const a = getSeedName(round, index, 'A') || '未定';
+        const b = getSeedName(round, index, 'B') || '未定';
+        document.getElementById('pairNames').textContent = `A: ${a}  vs  B: ${b}`;
+      }
+      async function init() {
+        cached = await fetchState();
+        document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
+        document.getElementById('title').value = cached.title || '';
+        document.getElementById('size').value = cached.size || (cached.players?.length || 8);
+        document.getElementById('players').value = (cached.players || []).join('\n');
+        fillRoundsAndMatches();
+        updatePairNamesPreview();
+      }
@@
-        const winner = document.getElementById('winner').value;
+        const winner = localStorage.getItem('admin_last_winner') || 'A';
@@
-          const cur = await fetchState();
-          document.getElementById('current').textContent = JSON.stringify(cur, null, 2);
-          // 次の未決定へ自動ジャンプ
-          jumpToNextPending();
+          cached = await fetchState();
+          document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
+          jumpToNextPending();
@@
+      async function clearCurrentMatch() {
+        const secret = document.getElementById('secret').value || 'secret';
+        const round = Number(document.getElementById('round').value);
+        const index = Number(document.getElementById('index').value);
+        const res = await fetch('/api/result/clear', {
+          method: 'POST',
+          headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
+          body: JSON.stringify({ round, index })
+        });
+        const statusEl = document.getElementById('statusResult');
+        if (res.ok) {
+          statusEl.textContent = 'クリアしました';
+          cached = await fetchState();
+          document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
+          updatePairNamesPreview();
+        } else {
+          const err = await res.json().catch(() => ({ error: 'unknown' }));
+          statusEl.textContent = 'エラー: ' + (err.error || res.status);
+        }
+      }
+      function jumpToNextPending() {
+        if (!cached) return;
+        const size = cached.size || cached.players?.length || 8;
+        const rc = roundsCount(size);
+        for (let r = 0; r < rc; r++) {
+          const matches = size >> (r + 1);
+          for (let i = 0; i < matches; i++) {
+            const found = cached.matches?.find(m => m.round === r && m.index === i);
+            if (!found || !found.winner) {
+              document.getElementById('round').value = String(r);
+              fillRoundsAndMatches();
+              document.getElementById('index').value = String(i);
+              updatePairNamesPreview();
+              return;
+            }
+          }
+        }
+      }
+      function setWinnerAndPreview(side) {
+        localStorage.setItem('admin_last_winner', side);
+        document.getElementById('statusResult').textContent = `勝者: ${side}`;
+      }
+      document.getElementById('round').addEventListener('change', () => { fillRoundsAndMatches(); updatePairNamesPreview(); });
+      document.getElementById('index').addEventListener('change', updatePairNamesPreview);
+      document.getElementById('pickA').addEventListener('click', () => setWinnerAndPreview('A'));
+      document.getElementById('pickB').addEventListener('click', () => setWinnerAndPreview('B'));
+      document.getElementById('jumpNext').addEventListener('click', jumpToNextPending);
+      document.getElementById('clearMatch').addEventListener('click', (e) => { e.preventDefault(); clearCurrentMatch(); });
+      document.getElementById('btnShuffle').addEventListener('click', () => {
+        const lines = toLines(document.getElementById('players').value);
+        for (let i = lines.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [lines[i], lines[j]] = [lines[j], lines[i]]; }
+        document.getElementById('players').value = lines.join('\n');
+      });
+      document.getElementById('btnAutoSeed').addEventListener('click', () => {
+        const lines = toLines(document.getElementById('players').value);
+        document.getElementById('players').value = lines.map((n, i) => `${String(i+1).padStart(2,'0')}. ${n}`).join('\n');
+      });
```

---

**User**

Aを勝者にするをクリックすると自動で登録されるようにして

---

**Cursor**

```html
<!doctype html>
<html lang="ja">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>管理 | Typing Tournament</title>
    <link rel="stylesheet" href="/styles.css" />
    <style>
      main { display: grid; gap: 16px; max-width: 800px; margin: 16px auto; }
      textarea { width: 100%; min-height: 120px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
      input[type="text"], input[type="number"] { width: 100%; }
      form { display: grid; gap: 12px; }
      .row { display: grid; gap: 8px; }
      .players { display: grid; gap: 6px; }
      .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
      .hint { color: #888; font-size: 12px; }
      button { padding: 8px 12px; }
    </style>
  </head>
  <body>
    <header>
      <h1>管理画面</h1>
    </header>
    <main>
      <section>
        <div class="row">
          <label>管理シークレット</label>
          <input id="secret" type="text" placeholder="secret" />
        </div>
        <div class="grid-2">
          <div class="row">
            <label>タイトル</label>
            <input id="title" type="text" placeholder="Typing Tournament" />
          </div>
          <div class="row">
            <label>人数（2の冪）</label>
            <input id="size" type="number" min="2" step="2" value="8" />
          </div>
        </div>
        <div class="row">
          <div style="display:flex; gap:8px; align-items:center; justify-content:space-between;">
            <label>参加者（1行に1名）</label>
            <div style="display:flex; gap:8px;">
              <button id="btnShuffle" type="button">ランダム並び替え</button>
              <button id="btnAutoSeed" type="button">番号付与</button>
            </div>
          </div>
          <textarea id="players" placeholder="Player 1\nPlayer 2\n..."></textarea>
          <div class="hint">例: 8人なら8行。余りは空欄でもOK（空文字は無視）。</div>
        </div>
        <div class="row">
          <button id="btnApply">反映</button>
          <span id="status" class="hint"></span>
        </div>
      </section>
      <section>
        <h2>試合結果</h2>
        <div class="grid-2">
          <div class="row">
            <label>ラウンド</label>
            <select id="round"></select>
          </div>
          <div class="row">
            <label>試合</label>
            <select id="index"></select>
          </div>
        </div>
        <div class="grid-2">
          <div class="row">
            <label>スコアA</label>
            <input id="scoreA" type="number" min="0" value="0" />
          </div>
          <div class="row">
            <label>スコアB</label>
            <input id="scoreB" type="number" min="0" value="0" />
          </div>
        </div>
        <div class="row" id="pairNames" class="hint"></div>
        <div class="row" style="display:flex; gap:8px; flex-wrap: wrap;">
          <button id="pickA" type="button">A 勝者にする</button>
          <button id="pickB" type="button">B 勝者にする</button>
          <button id="jumpNext" type="button">未決定の次へ →</button>
          <button id="clearMatch" type="button">この試合をクリア</button>
        </div>
        <div class="row">
          <button id="btnResult">登録</button>
          <span id="statusResult" class="hint"></span>
        </div>
      </section>
      <section>
        <h2>現在の状態</h2>
        <pre id="current" style="white-space: pre-wrap"></pre>
      </section>
    </main>
    <script>
      async function fetchState() {
        const res = await fetch('/api/state');
        return res.json();
      }
      function toLines(text) {
        return text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      }
      let cached = null;
      function roundsCount(size) { return Math.log2(size|0) | 0; }
      function fillRoundsAndMatches() {
        const size = cached?.size || (cached?.players?.length ?? 8);
        const rc = roundsCount(size);
        const roundSel = document.getElementById('round');
        const indexSel = document.getElementById('index');
        const label = (r) => (rc - r === 1 ? '決勝' : rc - r === 2 ? '準決勝' : rc - r === 3 ? '準々決勝' : `R${r+1}`);
        roundSel.innerHTML = Array.from({length: rc}, (_, r) => `<option value="${r}">${label(r)}</option>`).join('');
        const currentRound = Number(roundSel.value || 0);
        const matchesInRound = size >> (currentRound + 1);
        indexSel.innerHTML = Array.from({length: matchesInRound}, (_, i) => `<option value="${i}">#${i+1}</option>`).join('');
      }
      function getSeedName(round, matchIndex, side) {
        const names = cached?.players || [];
        const size = cached?.size || names.length;
        if (round === 0) {
          const idxA = matchIndex * 2;
          const idxB = idxA + 1;
          return side === 'A' ? (names[idxA] ?? '') : (names[idxB] ?? '');
        }
        const prevRound = round - 1;
        const prevMatch = matchIndex * 2 + (side === 'A' ? 0 : 1);
        const prev = cached?.matches?.find(m => m.round === prevRound && m.index === prevMatch);
        if (!prev) return '';
        const nameA = getSeedName(prevRound, prevMatch, 'A');
        const nameB = getSeedName(prevRound, prevMatch, 'B');
        return prev.winner === 'A' ? nameA : prev.winner === 'B' ? nameB : '';
      }
      function updatePairNamesPreview() {
        const round = Number(document.getElementById('round').value || 0);
        const index = Number(document.getElementById('index').value || 0);
        const a = getSeedName(round, index, 'A') || '未定';
        const b = getSeedName(round, index, 'B') || '未定';
        document.getElementById('pairNames').textContent = `A: ${a}  vs  B: ${b}`;
      }
      async function init() {
        cached = await fetchState();
        document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
        document.getElementById('title').value = cached.title || '';
        document.getElementById('size').value = cached.size || (cached.players?.length || 8);
        document.getElementById('players').value = (cached.players || []).join('\n');
        fillRoundsAndMatches();
        updatePairNamesPreview();
      }
      async function apply() {
        const secret = document.getElementById('secret').value || 'secret';
        const title = document.getElementById('title').value.trim();
        const size = Number(document.getElementById('size').value);
        const players = toLines(document.getElementById('players').value);
        const payload = { title, size, players };
        const res = await fetch('/api/update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
          body: JSON.stringify(payload)
        });
        const statusEl = document.getElementById('status');
        if (res.ok) {
          statusEl.textContent = '更新しました（結果はリセットされます）';
          cached = await fetchState();
          document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
          fillRoundsAndMatches();
          updatePairNamesPreview();
        } else {
          const err = await res.json().catch(() => ({ error: 'unknown' }));
          statusEl.textContent = 'エラー: ' + (err.error || res.status);
        }
      }
      async function submitResult(winnerOverride) {
        const secret = document.getElementById('secret').value || 'secret';
        const round = Number(document.getElementById('round').value);
        const index = Number(document.getElementById('index').value);
        const scoreA = Number(document.getElementById('scoreA').value);
        const scoreB = Number(document.getElementById('scoreB').value);
        const winner = winnerOverride || localStorage.getItem('admin_last_winner') || 'A';
        const res = await fetch('/api/result', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
          body: JSON.stringify({ round, index, scoreA, scoreB, winner })
        });
        const statusEl = document.getElementById('statusResult');
        if (res.ok) {
          statusEl.textContent = '登録しました';
          cached = await fetchState();
          document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
          // 次の未決定へ自動ジャンプ
          jumpToNextPending();
        } else {
          const err = await res.json().catch(() => ({ error: 'unknown' }));
          statusEl.textContent = 'エラー: ' + (err.error || res.status);
        }
      }
      async function clearCurrentMatch() {
        const secret = document.getElementById('secret').value || 'secret';
        const round = Number(document.getElementById('round').value);
        const index = Number(document.getElementById('index').value);
        const res = await fetch('/api/result/clear', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
          body: JSON.stringify({ round, index })
        });
        const statusEl = document.getElementById('statusResult');
        if (res.ok) {
          statusEl.textContent = 'クリアしました';
          cached = await fetchState();
          document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
          updatePairNamesPreview();
        } else {
          const err = await res.json().catch(() => ({ error: 'unknown' }));
          statusEl.textContent = 'エラー: ' + (err.error || res.status);
        }
      }
      function jumpToNextPending() {
        if (!cached) return;
        const size = cached.size || cached.players?.length || 8;
        const rc = roundsCount(size);
        for (let r = 0; r < rc; r++) {
          const matches = size >> (r + 1);
          for (let i = 0; i < matches; i++) {
            const found = cached.matches?.find(m => m.round === r && m.index === i);
            if (!found || !found.winner) {
              document.getElementById('round').value = String(r);
              fillRoundsAndMatches();
              document.getElementById('index').value = String(i);
              updatePairNamesPreview();
              return;
            }
          }
        }
      }
      function setWinnerAndPreview(side) {
        localStorage.setItem('admin_last_winner', side);
        submitResult(side);
      }
      document.getElementById('round').addEventListener('change', () => { fillRoundsAndMatches(); updatePairNamesPreview(); });
      document.getElementById('index').addEventListener('change', updatePairNamesPreview);
      document.getElementById('pickA').addEventListener('click', () => setWinnerAndPreview('A'));
      document.getElementById('pickB').addEventListener('click', () => setWinnerAndPreview('B'));
      document.getElementById('jumpNext').addEventListener('click', jumpToNextPending);
      document.getElementById('btnShuffle').addEventListener('click', () => {
        const lines = toLines(document.getElementById('players').value);
        for (let i = lines.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [lines[i], lines[j]] = [lines[j], lines[i]]; }
        document.getElementById('players').value = lines.join('\n');
      });
      document.getElementById('btnAutoSeed').addEventListener('click', () => {
        const lines = toLines(document.getElementById('players').value);
        document.getElementById('players').value = lines.map((n, i) => `${String(i+1).padStart(2,'0')}. ${n}`).join('\n');
      });
      document.getElementById('btnApply').addEventListener('click', (e) => { e.preventDefault(); apply(); });
      document.getElementById('btnResult').addEventListener('click', (e) => { e.preventDefault(); submitResult(); });
      document.getElementById('clearMatch').addEventListener('click', (e) => { e.preventDefault(); clearCurrentMatch(); });
      init();
    </script>
  </body>
  </html>


```

- 変更: `public/admin.html`
```diff
-      async function submitResult() {
+      async function submitResult(winnerOverride) {
         const secret = document.getElementById('secret').value || 'secret';
         const round = Number(document.getElementById('round').value);
         const index = Number(document.getElementById('index').value);
         const scoreA = Number(document.getElementById('scoreA').value);
         const scoreB = Number(document.getElementById('scoreB').value);
-        const winner = localStorage.getItem('admin_last_winner') || 'A';
+        const winner = winnerOverride || localStorage.getItem('admin_last_winner') || 'A';
         const res = await fetch('/api/result', {
           method: 'POST',
           headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
           body: JSON.stringify({ round, index, scoreA, scoreB, winner })
         });
@@
-      function setWinnerAndPreview(side) {
-        localStorage.setItem('admin_last_winner', side);
-        const a = document.getElementById('pairNames').textContent;
-        document.getElementById('statusResult').textContent = `勝者: ${side}`;
-      }
+      function setWinnerAndPreview(side) {
+        localStorage.setItem('admin_last_winner', side);
+        submitResult(side);
+      }
```

- 挙動: 「A 勝者にする」「B 勝者にする」クリック時に即座に登録APIを叩き、成功後は自動で次の未決定試合へ移動します。スコア欄の数値も一緒に送信されます（必要なら先に入力してからクリックしてください）。

```diff
-      async function submitResult() {
+      async function submitResult(winnerOverride) {
         const secret = document.getElementById('secret').value || 'secret';
         const round = Number(document.getElementById('round').value);
         const index = Number(document.getElementById('index').value);
         const scoreA = Number(document.getElementById('scoreA').value);
         const scoreB = Number(document.getElementById('scoreB').value);
-        const winner = localStorage.getItem('admin_last_winner') || 'A';
+        const winner = winnerOverride || localStorage.getItem('admin_last_winner') || 'A';
         const res = await fetch('/api/result', {
           method: 'POST',
           headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
           body: JSON.stringify({ round, index, scoreA, scoreB, winner })
         });
@@
-      function setWinnerAndPreview(side) {
-        localStorage.setItem('admin_last_winner', side);
-        const a = document.getElementById('pairNames').textContent;
-        document.getElementById('statusResult').textContent = `勝者: ${side}`;
-      }
+      function setWinnerAndPreview(side) {
+        localStorage.setItem('admin_last_winner', side);
+        submitResult(side);
+      }
```

---

**User**

管理画面で準決勝、決勝を選択できない

---

**Cursor**

```html
<!doctype html>
<html lang="ja">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>管理 | Typing Tournament</title>
    <link rel="stylesheet" href="/styles.css" />
    <style>
      main { display: grid; gap: 16px; max-width: 800px; margin: 16px auto; }
      textarea { width: 100%; min-height: 120px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
      input[type="text"], input[type="number"] { width: 100%; }
      form { display: grid; gap: 12px; }
      .row { display: grid; gap: 8px; }
      .players { display: grid; gap: 6px; }
      .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
      .hint { color: #888; font-size: 12px; }
      button { padding: 8px 12px; }
    </style>
  </head>
  <body>
    <header>
      <h1>管理画面</h1>
    </header>
    <main>
      <section>
        <div class="row">
          <label>管理シークレット</label>
          <input id="secret" type="text" placeholder="secret" />
        </div>
        <div class="grid-2">
          <div class="row">
            <label>タイトル</label>
            <input id="title" type="text" placeholder="Typing Tournament" />
          </div>
          <div class="row">
            <label>人数（2の冪）</label>
            <input id="size" type="number" min="2" step="2" value="8" />
          </div>
        </div>
        <div class="row">
          <div style="display:flex; gap:8px; align-items:center; justify-content:space-between;">
            <label>参加者（1行に1名）</label>
            <div style="display:flex; gap:8px;">
              <button id="btnShuffle" type="button">ランダム並び替え</button>
              <button id="btnAutoSeed" type="button">番号付与</button>
            </div>
          </div>
          <textarea id="players" placeholder="Player 1\nPlayer 2\n..."></textarea>
          <div class="hint">例: 8人なら8行。余りは空欄でもOK（空文字は無視）。</div>
        </div>
        <div class="row">
          <button id="btnApply">反映</button>
          <span id="status" class="hint"></span>
        </div>
      </section>
      <section>
        <h2>試合結果</h2>
        <div class="grid-2">
          <div class="row">
            <label>ラウンド</label>
            <select id="round"></select>
          </div>
          <div class="row">
            <label>試合</label>
            <select id="index"></select>
          </div>
        </div>
        <div class="grid-2">
          <div class="row">
            <label>スコアA</label>
            <input id="scoreA" type="number" min="0" value="0" />
          </div>
          <div class="row">
            <label>スコアB</label>
            <input id="scoreB" type="number" min="0" value="0" />
          </div>
        </div>
        <div class="row" id="pairNames" class="hint"></div>
        <div class="row" style="display:flex; gap:8px; flex-wrap: wrap;">
          <button id="pickA" type="button">A 勝者にする</button>
          <button id="pickB" type="button">B 勝者にする</button>
          <button id="jumpNext" type="button">未決定の次へ →</button>
          <button id="clearMatch" type="button">この試合をクリア</button>
        </div>
        <div class="row">
          <button id="btnResult">登録</button>
          <span id="statusResult" class="hint"></span>
        </div>
      </section>
      <section>
        <h2>現在の状態</h2>
        <pre id="current" style="white-space: pre-wrap"></pre>
      </section>
    </main>
    <script>
      async function fetchState() {
        const res = await fetch('/api/state');
        return res.json();
      }
      function toLines(text) {
        return text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      }
      let cached = null;
      function roundsCount(size) { return Math.log2(size|0) | 0; }
      function fillRoundsAndMatches(preserveSelected = false) {
        const size = cached?.size || (cached?.players?.length ?? 8);
        const rc = roundsCount(size);
        const roundSel = document.getElementById('round');
        const indexSel = document.getElementById('index');
        const prevRound = preserveSelected ? Number(roundSel.value || 0) : 0;
        const prevIndex = preserveSelected ? Number(indexSel.value || 0) : 0;
        const label = (r) => (rc - r === 1 ? '決勝' : rc - r === 2 ? '準決勝' : rc - r === 3 ? '準々決勝' : `R${r+1}`);
        roundSel.innerHTML = Array.from({length: rc}, (_, r) => `<option value="${r}">${label(r)}</option>`).join('');
        const selRound = Math.min(prevRound, Math.max(0, rc - 1));
        roundSel.value = String(selRound);
        const matchesInRound = size >> (selRound + 1);
        indexSel.innerHTML = Array.from({length: matchesInRound}, (_, i) => `<option value="${i}">#${i+1}</option>`).join('');
        const selIndex = Math.min(prevIndex, Math.max(0, matchesInRound - 1));
        indexSel.value = String(selIndex);
      }
      function getSeedName(round, matchIndex, side) {
        const names = cached?.players || [];
        const size = cached?.size || names.length;
        if (round === 0) {
          const idxA = matchIndex * 2;
          const idxB = idxA + 1;
          return side === 'A' ? (names[idxA] ?? '') : (names[idxB] ?? '');
        }
        const prevRound = round - 1;
        const prevMatch = matchIndex * 2 + (side === 'A' ? 0 : 1);
        const prev = cached?.matches?.find(m => m.round === prevRound && m.index === prevMatch);
        if (!prev) return '';
        const nameA = getSeedName(prevRound, prevMatch, 'A');
        const nameB = getSeedName(prevRound, prevMatch, 'B');
        return prev.winner === 'A' ? nameA : prev.winner === 'B' ? nameB : '';
      }
      function updatePairNamesPreview() {
        const round = Number(document.getElementById('round').value || 0);
        const index = Number(document.getElementById('index').value || 0);
        const a = getSeedName(round, index, 'A') || '未定';
        const b = getSeedName(round, index, 'B') || '未定';
        document.getElementById('pairNames').textContent = `A: ${a}  vs  B: ${b}`;
      }
      async function init() {
        cached = await fetchState();
        document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
        document.getElementById('title').value = cached.title || '';
        document.getElementById('size').value = cached.size || (cached.players?.length || 8);
        document.getElementById('players').value = (cached.players || []).join('\n');
        fillRoundsAndMatches(false);
        updatePairNamesPreview();
      }
      async function apply() {
        const secret = document.getElementById('secret').value || 'secret';
        const title = document.getElementById('title').value.trim();
        const size = Number(document.getElementById('size').value);
        const players = toLines(document.getElementById('players').value);
        const payload = { title, size, players };
        const res = await fetch('/api/update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
          body: JSON.stringify(payload)
        });
        const statusEl = document.getElementById('status');
        if (res.ok) {
          statusEl.textContent = '更新しました（結果はリセットされます）';
          cached = await fetchState();
          document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
          fillRoundsAndMatches(false);
          updatePairNamesPreview();
        } else {
          const err = await res.json().catch(() => ({ error: 'unknown' }));
          statusEl.textContent = 'エラー: ' + (err.error || res.status);
        }
      }
      async function submitResult(winnerOverride) {
        const secret = document.getElementById('secret').value || 'secret';
        const round = Number(document.getElementById('round').value);
        const index = Number(document.getElementById('index').value);
        const scoreA = Number(document.getElementById('scoreA').value);
        const scoreB = Number(document.getElementById('scoreB').value);
        const winner = winnerOverride || localStorage.getItem('admin_last_winner') || 'A';
        const res = await fetch('/api/result', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
          body: JSON.stringify({ round, index, scoreA, scoreB, winner })
        });
        const statusEl = document.getElementById('statusResult');
        if (res.ok) {
          statusEl.textContent = '登録しました';
          cached = await fetchState();
          document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
          // 次の未決定へ自動ジャンプ
          jumpToNextPending();
        } else {
          const err = await res.json().catch(() => ({ error: 'unknown' }));
          statusEl.textContent = 'エラー: ' + (err.error || res.status);
        }
      }
      async function clearCurrentMatch() {
        const secret = document.getElementById('secret').value || 'secret';
        const round = Number(document.getElementById('round').value);
        const index = Number(document.getElementById('index').value);
        const res = await fetch('/api/result/clear', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
          body: JSON.stringify({ round, index })
        });
        const statusEl = document.getElementById('statusResult');
        if (res.ok) {
          statusEl.textContent = 'クリアしました';
          cached = await fetchState();
          document.getElementById('current').textContent = JSON.stringify(cached, null, 2);
          updatePairNamesPreview();
        } else {
          const err = await res.json().catch(() => ({ error: 'unknown' }));
          statusEl.textContent = 'エラー: ' + (err.error || res.status);
        }
      }
      function jumpToNextPending() {
        if (!cached) return;
        const size = cached.size || cached.players?.length || 8;
        const rc = roundsCount(size);
        for (let r = 0; r < rc; r++) {
          const matches = size >> (r + 1);
          for (let i = 0; i < matches; i++) {
            const found = cached.matches?.find(m => m.round === r && m.index === i);
            if (!found || !found.winner) {
              document.getElementById('round').value = String(r);
              fillRoundsAndMatches(true);
              document.getElementById('index').value = String(i);
              updatePairNamesPreview();
              return;
            }
          }
        }
      }
      function setWinnerAndPreview(side) {
        localStorage.setItem('admin_last_winner', side);
        submitResult(side);
      }
      document.getElementById('round').addEventListener('change', () => { fillRoundsAndMatches(true); updatePairNamesPreview(); });
      document.getElementById('index').addEventListener('change', updatePairNamesPreview);
      document.getElementById('pickA').addEventListener('click', () => setWinnerAndPreview('A'));
      document.getElementById('pickB').addEventListener('click', () => setWinnerAndPreview('B'));
      document.getElementById('jumpNext').addEventListener('click', jumpToNextPending);
      document.getElementById('btnShuffle').addEventListener('click', () => {
        const lines = toLines(document.getElementById('players').value);
        for (let i = lines.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [lines[i], lines[j]] = [lines[j], lines[i]]; }
        document.getElementById('players').value = lines.join('\n');
      });
      document.getElementById('btnAutoSeed').addEventListener('click', () => {
        const lines = toLines(document.getElementById('players').value);
        document.getElementById('players').value = lines.map((n, i) => `${String(i+1).padStart(2,'0')}. ${n}`).join('\n');
      });
      document.getElementById('btnApply').addEventListener('click', (e) => { e.preventDefault(); apply(); });
      document.getElementById('btnResult').addEventListener('click', (e) => { e.preventDefault(); submitResult(); });
      document.getElementById('clearMatch').addEventListener('click', (e) => { e.preventDefault(); clearCurrentMatch(); });
      init();
    </script>
  </body>
  </html>


```

- 変更: `public/admin.html`
```diff
-      function fillRoundsAndMatches() {
+      function fillRoundsAndMatches(preserveSelected = false) {
         const size = cached?.size || (cached?.players?.length ?? 8);
         const rc = roundsCount(size);
         const roundSel = document.getElementById('round');
         const indexSel = document.getElementById('index');
-        const label = (r) => (rc - r === 1 ? '決勝' : rc - r === 2 ? '準決勝' : rc - r === 3 ? '準々決勝' : `R${r+1}`);
-        roundSel.innerHTML = Array.from({length: rc}, (_, r) => `<option value="${r}">${label(r)}</option>`).join('');
-        const currentRound = Number(roundSel.value || 0);
-        const matchesInRound = size >> (currentRound + 1);
-        indexSel.innerHTML = Array.from({length: matchesInRound}, (_, i) => `<option value="${i}">#${i+1}</option>`).join('');
+        const prevRound = preserveSelected ? Number(roundSel.value || 0) : 0;
+        const prevIndex = preserveSelected ? Number(indexSel.value || 0) : 0;
+        const label = (r) => (rc - r === 1 ? '決勝' : rc - r === 2 ? '準決勝' : rc - r === 3 ? '準々決勝' : `R${r+1}`);
+        roundSel.innerHTML = Array.from({length: rc}, (_, r) => `<option value="${r}">${label(r)}</option>`).join('');
+        const selRound = Math.min(prevRound, Math.max(0, rc - 1));
+        roundSel.value = String(selRound);
+        const matchesInRound = size >> (selRound + 1);
+        indexSel.innerHTML = Array.from({length: matchesInRound}, (_, i) => `<option value="${i}">#${i+1}</option>`).join('');
+        const selIndex = Math.min(prevIndex, Math.max(0, matchesInRound - 1));
+        indexSel.value = String(selIndex);
       }
@@
-        fillRoundsAndMatches();
+        fillRoundsAndMatches(false);
         updatePairNamesPreview();
@@
-              document.getElementById('round').value = String(r);
-              fillRoundsAndMatches();
+              document.getElementById('round').value = String(r);
+              fillRoundsAndMatches(true);
               document.getElementById('index').value = String(i);
               updatePairNamesPreview();
@@
-      document.getElementById('round').addEventListener('change', () => { fillRoundsAndMatches(); updatePairNamesPreview(); });
+      document.getElementById('round').addEventListener('change', () => { fillRoundsAndMatches(true); updatePairNamesPreview(); });
```

- 挙動: ラウンド選択時に現在の選択を保持しつつ選択肢を再構築します。決勝・準決勝など上位ラウンドも選べるようになりました。

```diff
-      function fillRoundsAndMatches() {
+      function fillRoundsAndMatches(preserveSelected = false) {
         const size = cached?.size || (cached?.players?.length ?? 8);
         const rc = roundsCount(size);
         const roundSel = document.getElementById('round');
         const indexSel = document.getElementById('index');
-        const label = (r) => (rc - r === 1 ? '決勝' : rc - r === 2 ? '準決勝' : rc - r === 3 ? '準々決勝' : `R${r+1}`);
-        roundSel.innerHTML = Array.from({length: rc}, (_, r) => `<option value="${r}">${label(r)}</option>`).join('');
-        const currentRound = Number(roundSel.value || 0);
-        const matchesInRound = size >> (currentRound + 1);
-        indexSel.innerHTML = Array.from({length: matchesInRound}, (_, i) => `<option value="${i}">#${i+1}</option>`).join('');
+        const prevRound = preserveSelected ? Number(roundSel.value || 0) : 0;
+        const prevIndex = preserveSelected ? Number(indexSel.value || 0) : 0;
+        const label = (r) => (rc - r === 1 ? '決勝' : rc - r === 2 ? '準決勝' : rc - r === 3 ? '準々決勝' : `R${r+1}`);
+        roundSel.innerHTML = Array.from({length: rc}, (_, r) => `<option value="${r}">${label(r)}</option>`).join('');
+        const selRound = Math.min(prevRound, Math.max(0, rc - 1));
+        roundSel.value = String(selRound);
+        const matchesInRound = size >> (selRound + 1);
+        indexSel.innerHTML = Array.from({length: matchesInRound}, (_, i) => `<option value="${i}">#${i+1}</option>`).join('');
+        const selIndex = Math.min(prevIndex, Math.max(0, matchesInRound - 1));
+        indexSel.value = String(selIndex);
       }
@@
-        fillRoundsAndMatches();
+        fillRoundsAndMatches(false);
         updatePairNamesPreview();
@@
-              document.getElementById('round').value = String(r);
-              fillRoundsAndMatches();
+              document.getElementById('round').value = String(r);
+              fillRoundsAndMatches(true);
               document.getElementById('index').value = String(i);
               updatePairNamesPreview();
@@
-      document.getElementById('round').addEventListener('change', () => { fillRoundsAndMatches(); updatePairNamesPreview(); });
+      document.getElementById('round').addEventListener('change', () => { fillRoundsAndMatches(true); updatePairNamesPreview(); });
```

