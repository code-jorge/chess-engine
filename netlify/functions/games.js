import { neon } from '@netlify/neon';

const sql = neon();

let schemaReady = null;
function ensureSchema() {
  if (schemaReady) return schemaReady;
  schemaReady = (async () => {
    await sql`
      CREATE TABLE IF NOT EXISTS games (
        id SERIAL PRIMARY KEY,
        played_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        human_color CHAR(1) NOT NULL,
        result TEXT NOT NULL,
        winner_color CHAR(1),
        total_duration_ms BIGINT NOT NULL,
        difficulty INT,
        moves JSONB NOT NULL DEFAULT '[]'::jsonb
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS games_played_at_idx ON games (played_at)`;
  })().catch((err) => {
    schemaReady = null;
    throw err;
  });
  return schemaReady;
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

export default async (req) => {
  try {
    await ensureSchema();
    const url = new URL(req.url);

    if (req.method === 'POST') {
      const body = await req.json();
      const {
        playedAt, humanColor, result, winnerColor,
        totalDurationMs, difficulty, moves,
      } = body;
      if (!humanColor || !result || typeof totalDurationMs !== 'number') {
        return json({ error: 'missing required fields' }, 400);
      }
      const rows = await sql`
        INSERT INTO games
          (played_at, human_color, result, winner_color, total_duration_ms, difficulty, moves)
        VALUES
          (${playedAt || new Date().toISOString()},
           ${humanColor}, ${result}, ${winnerColor ?? null},
           ${totalDurationMs}, ${difficulty ?? null},
           ${JSON.stringify(moves || [])}::jsonb)
        RETURNING id
      `;
      return json({ id: rows[0].id });
    }

    if (req.method === 'PATCH') {
      const id = Number(url.searchParams.get('id'));
      if (!id) return json({ error: 'id required' }, 400);
      const body = await req.json();
      await sql`
        UPDATE games
        SET moves = ${JSON.stringify(body.moves || [])}::jsonb
        WHERE id = ${id}
      `;
      return json({ ok: true });
    }

    if (req.method === 'GET') {
      const id = url.searchParams.get('id');
      const month = url.searchParams.get('month');
      const date = url.searchParams.get('date');

      if (id) {
        const rows = await sql`SELECT * FROM games WHERE id = ${Number(id)}`;
        return json(rows[0] || null);
      }
      if (month) {
        if (!/^\d{4}-\d{2}$/.test(month)) return json({ error: 'bad month' }, 400);
        const start = month + '-01';
        const rows = await sql`
          SELECT TO_CHAR(DATE(played_at), 'YYYY-MM-DD') AS day,
                 COUNT(*)::int AS count
          FROM games
          WHERE played_at >= ${start}::date
            AND played_at < (${start}::date + INTERVAL '1 month')
          GROUP BY DATE(played_at)
          ORDER BY DATE(played_at)
        `;
        return json(rows);
      }
      if (date) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ error: 'bad date' }, 400);
        const rows = await sql`
          SELECT id, played_at, human_color, result, winner_color,
                 total_duration_ms, difficulty
          FROM games
          WHERE DATE(played_at) = ${date}::date
          ORDER BY played_at ASC
        `;
        return json(rows);
      }
      return json({ error: 'query param required: id, month, or date' }, 400);
    }

    return new Response('Method not allowed', { status: 405 });
  } catch (err) {
    console.error('games fn error', err);
    return json({ error: String(err && err.message || err) }, 500);
  }
};

export const config = { path: '/api/games' };
