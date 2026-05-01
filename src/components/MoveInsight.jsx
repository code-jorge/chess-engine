import { Fragment } from 'react';
import styles from './MoveInsight.module.css';
import { pieceFromSan, scoreClass } from '../utils/chess.js';
import PieceIcon from './PieceIcon.jsx';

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

function otherColor(c) { return c === 'w' ? 'b' : 'w'; }

export default function MoveInsight({
  move, humanColor, exploration,
  onSelectAlt, onSelectLineMove, onSelectAnchor,
  onContinueAnalysis, continueDisabled, continueBusy,
}) {
  if (!move || move.color !== humanColor || move.score == null) return null;

  const rank = move.rank ?? null;
  const moveColor = move.color;

  const stronger = (move.alternatives || []).filter(
    (a) => rank == null ? false : Number(a.rank) < rank,
  );

  const ex = exploration || null;
  const exploringBetterRank = ex && ex.source === 'better' ? ex.altRank : null;
  const linePlies = ex ? ex.lineSans : (move.bestLine || []);
  const exploringLineIdx = ex ? ex.pos - 1 : null;

  const showStronger = stronger.length > 0;
  const showLine = !!(linePlies.length > 0 && (
    (ex && ex.source === 'line') ||
    (ex && ex.source === 'better' && linePlies.length > 1) ||
    (!ex && rank !== 1 && move.bestLine && move.bestLine.length > 0)
  ));
  const showReason = !!(move.explanations && move.explanations.length > 0);
  const showTopChoice = rank === 1 && !showReason;
  const showContinue = !!ex && !!onContinueAnalysis;

  const headClickable = !!ex && !!onSelectAnchor;

  return (
    <div className={styles.panel}>
      <div className={styles.head}>
        <span
          className={`${styles.headBundle} ${headClickable ? styles.headBundleClickable : ''}`}
          onClick={headClickable ? onSelectAnchor : undefined}
          title={headClickable ? 'Back to this move' : undefined}
        >
          <PieceIcon type={pieceFromSan(move.san)} color={moveColor} />
          <span className={styles.san}>{move.san}</span>
        </span>
        <div className={styles.headRight}>
          {rank != null && <span className={styles.rank}>#{rank}</span>}
          <ScoreBadge score={move.score} />
        </div>
      </div>

      {showStronger && (
        <div className={styles.row}>
          <span className={styles.label}>Better:</span>
          {stronger.map((a, i) => {
            const active = exploringBetterRank === a.rank;
            return (
              <Fragment key={i}>
                {i > 0 && <span className={styles.sep}>·</span>}
                <span
                  className={`${styles.bundle} ${active ? styles.bundleActive : ''}`}
                  onClick={() => onSelectAlt && onSelectAlt(a)}
                >
                  <span className={styles.altRank}>#{a.rank}</span>
                  <PieceIcon type={pieceFromSan(a.san)} color={moveColor} />
                  <span className={styles.sanText}>{a.san || a.uci || '?'}</span>
                </span>
              </Fragment>
            );
          })}
        </div>
      )}

      {showLine && (
        <div className={styles.row}>
          <span className={styles.label}>Line:</span>
          {linePlies.map((san, i) => {
            const c = i % 2 === 0 ? moveColor : otherColor(moveColor);
            const active = exploringLineIdx === i;
            return (
              <span
                key={i}
                className={`${styles.bundle} ${active ? styles.bundleActive : ''}`}
                onClick={() => onSelectLineMove && onSelectLineMove(i)}
              >
                <PieceIcon type={pieceFromSan(san)} color={c} />
                <span className={styles.sanText}>{san}</span>
              </span>
            );
          })}
          {showContinue && (
            <button
              type="button"
              className={styles.continueBtn}
              onClick={onContinueAnalysis}
              disabled={continueDisabled}
              title="Extend the explored line with engine analysis"
            >
              {continueBusy ? 'Analyzing…' : 'Continue analysis'}
            </button>
          )}
        </div>
      )}

      {!showLine && showContinue && (
        <div className={styles.row}>
          <button
            type="button"
            className={styles.continueBtn}
            onClick={onContinueAnalysis}
            disabled={continueDisabled}
            title="Extend the explored line with engine analysis"
          >
            {continueBusy ? 'Analyzing…' : 'Continue analysis'}
          </button>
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
