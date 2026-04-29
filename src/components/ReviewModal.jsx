import { useEffect, useState } from 'react';
import Modal, { modalStyles } from './Modal.jsx';
import styles from './ReviewModal.module.css';
import MoveInsight from './MoveInsight.jsx';
import { fetchGame } from '../api.js';
import { scoreClass } from '../utils/chess.js';

const SCORE_CLS = {
  best:    styles.scoreBest,
  good:    styles.scoreGood,
  ok:      styles.scoreOk,
  inacc:   styles.scoreInacc,
  mistake: styles.scoreMistake,
  blunder: styles.scoreBlunder,
};

export default function ReviewModal({ open, gameId, onClose }) {
  const [game, setGame] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedIdx, setSelectedIdx] = useState(null);

  useEffect(() => {
    if (!open || !gameId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setGame(null);
    setSelectedIdx(null);
    fetchGame(gameId).then((g) => {
      if (cancelled) return;
      setGame(g);
    }).catch(() => {
      if (cancelled) return;
      setError('Could not load game.');
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [open, gameId]);

  const hasScores = !!(game && game.moves && game.moves.some(m => m.score != null));

  const moves = game ? game.moves || [] : [];
  const humanColor = game ? game.human_color : null;

  return (
    <Modal open={open} onClose={onClose} className={styles.modal} closeOnOverlayClick>
      <h2 className={modalStyles.title}>Game Review</h2>

      {loading && <div className={styles.status}>Loading…</div>}
      {error && <div className={styles.status}>{error}</div>}

      {game && (
        <>
          <div className={styles.status}>
            {hasScores ? 'Stored analysis · click a move for details' : 'No analysis stored for this game.'}
          </div>

          <div className={styles.list}>
            {(() => {
              const cells = [];
              for (let i = 0; i < moves.length; i += 2) {
                cells.push(<div key={'n' + i} className={styles.num}>{i / 2 + 1}.</div>);
                cells.push(<HistCell key={'w' + i} m={moves[i]} idx={i} humanColor={humanColor}
                                     active={selectedIdx === i}
                                     onClick={() => setSelectedIdx(s => s === i ? null : i)} />);
                cells.push(<HistCell key={'b' + i} m={moves[i + 1]} idx={i + 1} humanColor={humanColor}
                                     active={selectedIdx === i + 1}
                                     onClick={() => setSelectedIdx(s => s === i + 1 ? null : i + 1)} />);
              }
              return cells;
            })()}
          </div>

          {selectedIdx != null && moves[selectedIdx] && (
            <MoveInsight move={moves[selectedIdx]} humanColor={humanColor} />
          )}
        </>
      )}

      <button type="button" className={modalStyles.btn} onClick={onClose} style={{ marginTop: 12 }}>
        Close
      </button>
    </Modal>
  );
}

function HistCell({ m, idx, humanColor, active, onClick }) {
  if (!m) return <div className={`${styles.cell} ${styles.cellEmpty}`} />;
  let scoreEl;
  if (m.color !== humanColor) {
    scoreEl = <span className={`${styles.cellScore} ${styles.scoreNa}`}>·</span>;
  } else if (m.score != null) {
    const cls = SCORE_CLS[scoreClass(Number(m.score))];
    scoreEl = (
      <span
        className={`${styles.cellScore} ${cls || ''}`}
        title={'rank ' + m.rank + ' · cp loss ' + Math.round(Number(m.cpLoss))}
      >
        {Number(m.score).toFixed(1)}
      </span>
    );
  } else {
    scoreEl = <span className={`${styles.cellScore} ${styles.scoreNa}`}>—</span>;
  }
  return (
    <div className={`${styles.cell} ${active ? styles.cellActive : ''}`} onClick={onClick}>
      <div className={styles.cellHead}>
        <span className={styles.cellSan}>{m.san}</span>
        {scoreEl}
      </div>
    </div>
  );
}
