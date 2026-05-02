import { getDatabase } from '@netlify/database';

export default async (req) => {
  try {
    const db = getDatabase();
    const body = await req.json();
    const {
      playedAt, humanColor, result, winnerColor,
      totalDurationMs, difficulty, moves,
    } = body;

    if (!humanColor || !result || typeof totalDurationMs !== 'number') {
      return Response.json({ error: 'missing required fields' }, { status: 400 });
    }

    const moveList = Array.isArray(moves) ? moves : [];
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');

      const gameRes = await client.query(
        `INSERT INTO games (played_at, human_color, result, winner_color, total_duration_ms, difficulty)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          playedAt || new Date().toISOString(),
          humanColor, result, winnerColor ?? null,
          totalDurationMs, difficulty ?? null,
        ],
      );
      const gameId = gameRes.rows[0].id;

      if (moveList.length) {
        const COLS = 11;
        const values = [];
        const params = [];
        moveList.forEach((m, i) => {
          const base = i * COLS;
          values.push(
            `($${base+1},$${base+2},$${base+3},$${base+4},$${base+5},$${base+6},$${base+7},$${base+8},$${base+9},$${base+10},$${base+11})`,
          );
          params.push(
            gameId, i + 1, m.san, m.color, m.from, m.to, m.promotion || null,
            m.timeMs ?? 0, m.cpLoss ?? null, m.score ?? null, m.rank ?? null,
          );
        });
        await client.query(
          `INSERT INTO moves
             (game_id, ply, san, color, from_sq, to_sq, promotion, time_ms, cp_loss, score, rank)
           VALUES ${values.join(',')}`,
          params,
        );
      }

      await client.query('COMMIT');
      return Response.json({ id: gameId });
    } catch (e) {
      try { await client.query('ROLLBACK'); } catch (_) {}
      throw e;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('save-game error', err);
    return Response.json({ error: String(err?.message || err) }, { status: 500 });
  }
};

export const config = {
  path: '/api/games',
  method: 'POST',
};
