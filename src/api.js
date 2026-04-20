async function handle(res) {
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error('API error ' + res.status + ': ' + text);
  }
  return res.json();
}

export async function saveGame(game) {
  const res = await fetch('/api/games', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(game),
  });
  return handle(res);
}

export async function updateGameAnalysis(id, moves) {
  const res = await fetch('/api/games?id=' + encodeURIComponent(id), {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ moves }),
  });
  return handle(res);
}

export async function fetchMonth(yyyyMm) {
  const res = await fetch('/api/games?month=' + encodeURIComponent(yyyyMm));
  return handle(res);
}

export async function fetchDay(yyyyMmDd) {
  const res = await fetch('/api/games?date=' + encodeURIComponent(yyyyMmDd));
  return handle(res);
}

export async function fetchGame(id) {
  const res = await fetch('/api/games?id=' + encodeURIComponent(id));
  return handle(res);
}
