import { Fragment } from 'react';
import styles from './MoveInsight.module.css';
import { scoreClass } from '../utils/chess.js';

const SCORE_CLS = {
  best: styles.scoreBest, good: styles.scoreGood, ok: styles.scoreOk,
  inacc: styles.scoreInacc, mistake: styles.scoreMistake, blunder: styles.scoreBlunder,
};

export function ScoreBadge({ score, className = '' }) {
  const s = Number(score);
  return (
    <span className={`${styles.score} ${SCORE_CLS[scoreClass(s)] || ''} ${className}`}>
      {s.toFixed(1)}
    </span>
  );
}

export default function MoveInsight({ move, humanColor }) {
  if (!move || move.color !== humanColor || move.score == null) return null;

  const rank = move.rank ?? null;
  const stronger = (move.alternatives || []).filter(
    (a) => rank == null ? false : Number(a.rank) < rank
  );
  const showLine = rank !== 1 && move.bestLine && move.bestLine.length;
  const showReason = move.explanations && move.explanations.length;
  const showTopChoice = rank === 1 && !showReason;

  return (
    <div className={styles.panel}>
      <div className={styles.head}>
        <span className={styles.san}>{move.san}</span>
        <ScoreBadge score={move.score} />
        {rank != null && (
          <span className={styles.meta}>
            rank {rank} · cp loss {Math.round(Number(move.cpLoss) || 0)}
          </span>
        )}
      </div>

      {stronger.length > 0 && (
        <div className={styles.row}>
          <span className={styles.label}>Better:</span>
          {stronger.map((a, i) => (
            <Fragment key={i}>
              {i > 0 && ' · '}
              <span className={styles.sanText}>{a.san || a.uci || '?'}</span>
            </Fragment>
          ))}
        </div>
      )}

      {showLine && (
        <div className={styles.row}>
          <span className={styles.label}>Line:</span>
          <span className={styles.sanText}>{move.bestLine.join(' ')}</span>
        </div>
      )}

      {showReason && (
        <div className={`${styles.row} ${styles.reason}`}>{move.explanations.join(' ')}</div>
      )}

      {showTopChoice && (
        <div className={`${styles.row} ${styles.empty}`}>Engine&rsquo;s top choice.</div>
      )}
    </div>
  );
}
