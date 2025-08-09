const titleEl = document.getElementById('title');
const bracketEl = document.getElementById('bracket');

function render(state) {
  titleEl.textContent = state.title || 'Typing Tournament';
  const names = state.players || [];
  const size = state.size || names.length;
  const roundsCount = Math.log2(size) | 0;

  function roundLabel(roundIndex, totalRounds) {
    const distToFinal = totalRounds - roundIndex;
    if (distToFinal === 1) return '決勝';
    if (distToFinal === 2) return '準決勝';
    if (distToFinal === 3) return '準々決勝';
    return `ラウンド${roundIndex + 1}`;
  }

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
    const label = roundLabel(r, roundsCount);
    columns.push(`<div class="round"><div class=\"round-title\">${label}</div>${rows.join('')}</div>`);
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

