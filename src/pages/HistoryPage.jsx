import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import styles from './HistoryPage.module.css';
import { fetchGamesPage } from '../api.js';

const PAGE_SIZE = 20;

function pad2(n) { return String(n).padStart(2, '0'); }

function formatWhen(iso) {
  const d = new Date(iso);
  const date = d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  const time = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  return date + ' · ' + time;
}

function formatDuration(ms) {
  const n = Number(ms);
  if (!n || n < 0 || Number.isNaN(n)) return '—';
  const sec = Math.round(n / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return h + 'h ' + (m % 60) + 'm';
  }
  return m + ':' + pad2(s);
}

function outcome(g) {
  if (g.result === 'human')  return ['You won',  styles.outcomeWon];
  if (g.result === 'engine') return ['You lost', styles.outcomeLost];
  return ['Draw', styles.outcomeDraw];
}

export default function HistoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchGamesPage({ page, pageSize: PAGE_SIZE })
      .then((d) => { if (!cancelled) setData(d); })
      .catch(() => { if (!cancelled) setError('Could not load games.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [page]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  const goPage = (next) => {
    const params = new URLSearchParams(searchParams);
    if (next <= 1) params.delete('page');
    else params.set('page', String(next));
    setSearchParams(params);
  };

  return (
    <div className={styles.wrap}>
      <h1 className={styles.title}>Game History</h1>

      {loading && <div className={styles.loading}>Loading…</div>}
      {error && <div className={styles.error}>{error}</div>}
      {!loading && !error && data && data.items.length === 0 && (
        <div className={styles.empty}>No saved games yet. Finish a game and click Save Game to add one.</div>
      )}

      {!loading && !error && data && data.items.length > 0 && (
        <>
          <div className={styles.list}>
            {data.items.map((g) => {
              const [text, cls] = outcome(g);
              const colorText = g.human_color === 'w' ? 'as White' : 'as Black';
              return (
                <Link key={g.id} to={`/games/${g.id}`} className={styles.row}>
                  <span className={styles.when}>{formatWhen(g.played_at)}</span>
                  <span className={`${styles.outcome} ${cls}`}>{text}</span>
                  <span className={styles.color}>{colorText}</span>
                  <span className={styles.elo}>{g.difficulty ? g.difficulty + ' ELO' : ''}</span>
                  <span className={styles.dur}>{formatDuration(g.total_duration_ms)}</span>
                </Link>
              );
            })}
          </div>

          <div className={styles.pager}>
            <button type="button" disabled={page <= 1} onClick={() => goPage(page - 1)}>← Newer</button>
            <span className={styles.pageLabel}>Page {page} of {totalPages}</span>
            <button type="button" disabled={!data.hasMore} onClick={() => goPage(page + 1)}>Older →</button>
          </div>
        </>
      )}
    </div>
  );
}
