import { db } from './_db.js';

export default async (req) => {
  try {
    const body = await req.json();
    const {
      playedAt, humanColor, result, winnerColor,
      totalDurationMs, difficulty, moves,
    } = body;

    if (!humanColor || !result || typeof totalDurationMs !== 'number') {
      return Response.json({ error: 'missing required fields' }, { status: 400 });
    }

    const rows = await db.sql`
      INSERT INTO games
        (played_at, human_color, result, winner_color, total_duration_ms, difficulty, moves)
      VALUES
        (${playedAt || new Date().toISOString()},
         ${humanColor}, ${result}, ${winnerColor ?? null},
         ${totalDurationMs}, ${difficulty ?? null},
         ${JSON.stringify(moves || [])}::jsonb)
      RETURNING id
    `;

    return Response.json({ id: rows[0].id });
  } catch (err) {
    console.error('save-game error', err);
    return Response.json({ error: String(err?.message || err) }, { status: 500 });
  }
};

export const config = {
  path: '/api/games',
  method: 'POST',
};
