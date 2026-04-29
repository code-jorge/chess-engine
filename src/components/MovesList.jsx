import { useEffect, useRef } from 'react';
import styles from './MovesList.module.css';
import { pieceFromSan, scoreClass } from '../utils/chess.js';
import PieceIcon from './PieceIcon.jsx';

const SCORE_CLS = {
  best:    styles.scoreBest,
  good:    styles.scoreGood,
  ok:      styles.scoreOk,
  inacc:   styles.scoreInacc,
  mistake: styles.scoreMistake,
  blunder: styles.scoreBlunder,
};

export default function MovesList({
  moves, moveLog, humanColor, activeIdx, mode, analysisInProgress, onMoveClick,
}) {
  const ref = useRef(null);
  useEffect(() => {
    if (activeIdx != null) return;
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [moves.length, activeIdx]);

  const cells = [];
  for (let i = 0; i < moves.length; i += 2) {
    cells.push(<div key={'n' + i} className={styles.num}>{i / 2 + 1}.</div>);
    cells.push(
      <MoveCell key={'w' + i} san={moves[i]} idx={i + 1} meta={moveLog[i]}
                humanColor={humanColor} active={activeIdx === i + 1} mode={mode}
                analysisInProgress={analysisInProgress} onClick={onMoveClick} />,
    );
    cells.push(
      <MoveCell key={'b' + i} san={moves[i + 1]} idx={i + 2} meta={moveLog[i + 1]}
                humanColor={humanColor} active={activeIdx === i + 2} mode={mode}
                analysisInProgress={analysisInProgress} onClick={onMoveClick} />,
    );
  }

  return <div className={styles.list} ref={ref}>{cells}</div>;
}

function MoveCell({ san, idx, meta, humanColor, active, mode, analysisInProgress, onClick }) {
  if (!san) return <div className={`${styles.move} ${styles.empty}`} />;

  let badge = null;
  if (meta && meta.color === humanColor) {
    if (meta.score != null) {
      const cls = SCORE_CLS[scoreClass(Number(meta.score))];
      badge = (
        <span className={`${styles.score} ${cls || ''}`} title={'rank ' + meta.rank}>
          {Number(meta.score).toFixed(1)}
        </span>
      );
    } else if (analysisInProgress) {
      badge = <span className={`${styles.score} ${styles.scorePending}`}>…</span>;
    }
  }

  const cls = [
    styles.move, styles.clickable,
    active && (mode === 'exploration' ? styles.exploring : styles.active),
  ].filter(Boolean).join(' ');

  // White moves at odd plies, black at even (1-indexed).
  const color = meta ? meta.color : (idx % 2 === 1 ? 'w' : 'b');

  return (
    <div className={cls} onClick={() => onClick(idx)}>
      <span className={styles.san}>
        <PieceIcon type={pieceFromSan(san)} color={color} />
        {san}
      </span>
      {badge}
    </div>
  );
}
