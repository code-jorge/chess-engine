import { getDatabase } from '@netlify/database';

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

export default async (req) => {
  try {
    const db = getDatabase();
    const url = new URL(req.url);
    const id = url.searchParams.get('id');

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

    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
    const pageSize = Math.min(
      MAX_PAGE_SIZE,
      Math.max(1, parseInt(url.searchParams.get('pageSize') || String(DEFAULT_PAGE_SIZE), 10)),
    );
    const offset = (page - 1) * pageSize;

    const [{ total }] = await db.sql`SELECT COUNT(*)::int AS total FROM games`;
    const items = await db.sql`
      SELECT id, played_at, human_color, result, winner_color,
             total_duration_ms, difficulty
      FROM games
      ORDER BY played_at DESC
      LIMIT ${pageSize}
      OFFSET ${offset}
    `;

    return Response.json({
      items,
      total,
      page,
      pageSize,
      hasMore: offset + items.length < total,
    });
  } catch (err) {
    console.error('list-games error', err);
    return Response.json({ error: String(err?.message || err) }, { status: 500 });
  }
};

export const config = {
  path: '/api/games',
  method: 'GET',
};
