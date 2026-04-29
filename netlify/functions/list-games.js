import { db } from './_db.js';

export default async (req) => {
  try {
    const url = new URL(req.url);
    const id = url.searchParams.get('id');
    const month = url.searchParams.get('month');
    const date = url.searchParams.get('date');

    if (id) {
      const games = await db.sql`SELECT * FROM games WHERE id = ${Number(id)}`;
      if (!games[0]) return Response.json(null);
      const moves = await db.sql`
        SELECT ply, san, color, from_sq, to_sq, promotion, time_ms, cp_loss, score, rank
        FROM moves
        WHERE game_id = ${Number(id)}
        ORDER BY ply ASC
      `;
      return Response.json({
        ...games[0],
        moves: moves.map((m) => ({
          ply: m.ply,
          san: m.san,
          color: m.color,
          from: m.from_sq,
          to: m.to_sq,
          promotion: m.promotion,
          timeMs: m.time_ms,
          cpLoss: m.cp_loss,
          score: m.score,
          rank: m.rank,
        })),
      });
    }

    if (month) {
      if (!/^\d{4}-\d{2}$/.test(month)) {
        return Response.json({ error: 'bad month' }, { status: 400 });
      }
      const start = month + '-01';
      const rows = await db.sql`
        SELECT TO_CHAR(DATE(played_at), 'YYYY-MM-DD') AS day,
               COUNT(*)::int AS count
        FROM games
        WHERE played_at >= ${start}::date
          AND played_at < (${start}::date + INTERVAL '1 month')
        GROUP BY DATE(played_at)
        ORDER BY DATE(played_at)
      `;
      return Response.json(rows);
    }

    if (date) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return Response.json({ error: 'bad date' }, { status: 400 });
      }
      const rows = await db.sql`
        SELECT id, played_at, human_color, result, winner_color,
               total_duration_ms, difficulty
        FROM games
        WHERE DATE(played_at) = ${date}::date
        ORDER BY played_at ASC
      `;
      return Response.json(rows);
    }

    return Response.json({ error: 'query param required: id, month, or date' }, { status: 400 });
  } catch (err) {
    console.error('list-games error', err);
    return Response.json({ error: String(err?.message || err) }, { status: 500 });
  }
};

export const config = {
  path: '/api/games',
  method: 'GET',
};
