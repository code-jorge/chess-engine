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

export async function fetchGame(id) {
  const res = await fetch('/api/games?id=' + encodeURIComponent(id));
  return handle(res);
}

export async function fetchGamesPage({ page = 1, pageSize = 20 } = {}) {
  const qs = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  const res = await fetch('/api/games?' + qs);
  return handle(res);
}
