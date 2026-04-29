import { useEffect, useState } from 'react';
import Modal, { modalStyles } from './Modal.jsx';
import styles from './NewGameModal.module.css';
import { OPPONENTS, opponentIndexForElo } from '../utils/constants.js';

const SIDES = [
  { id: 'w',      label: 'White',  king: '♚', kingCls: 'kingWhite' },
  { id: 'b',      label: 'Black',  king: '♚', kingCls: 'kingBlack' },
  { id: 'random', label: 'Random', king: '♚', kingCls: 'kingRandom' },
];

export default function NewGameModal({ open, midGame, currentDifficulty, currentSide, onCancel, onStart }) {
  const [oppIdx, setOppIdx] = useState(() => opponentIndexForElo(currentDifficulty));
  const [side, setSide] = useState(currentSide);

  // Sync defaults when opening.
  useEffect(() => {
    if (!open) return;
    setOppIdx(opponentIndexForElo(currentDifficulty));
    setSide(currentSide);
  }, [open, currentDifficulty, currentSide]);

  return (
    <Modal open={open} onClose={onCancel} className={styles.modal} closeOnOverlayClick>
      <h2 className={modalStyles.title}>New Game</h2>

      {midGame && (
        <div className={styles.warning}>⚠ Starting a new game will forfeit the current one.</div>
      )}

      <div className={styles.field}>
        <span>Opponent</span>
        <div className={styles.opponentGrid}>
          {OPPONENTS.map((opp, idx) => (
            <button
              key={opp.name}
              type="button"
              className={`${styles.oppCard} ${idx === oppIdx ? styles.oppCardSelected : ''}`}
              onClick={() => setOppIdx(idx)}
            >
              <div className={styles.oppAvatar}>{opp.name[0]}</div>
              <div className={styles.oppName}>{opp.name}</div>
              <div className={styles.oppElo}>{opp.elo} ELO</div>
            </button>
          ))}
        </div>
      </div>

      <div className={styles.field}>
        <span>Play as</span>
        <div className={styles.playasTiles}>
          {SIDES.map(s => (
            <button
              key={s.id}
              type="button"
              className={`${styles.playasTile} ${side === s.id ? styles.playasTileSelected : ''}`}
              onClick={() => setSide(s.id)}
            >
              <span className={`${styles.playasKing} ${styles[s.kingCls]}`}>{s.king}</span>
              <span className={styles.playasLabel}>{s.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className={modalStyles.actions}>
        <button type="button" className={`${modalStyles.btn} ${modalStyles.btnSecondary}`} onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className={modalStyles.btn} onClick={() => onStart({ oppIdx, side })}>
          Start
        </button>
      </div>
    </Modal>
  );
}
