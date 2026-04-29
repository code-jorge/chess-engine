import styles from './CapturedRow.module.css';
import { PIECE_UNICODE } from '../utils/constants.js';
import { sortCaptured } from '../utils/chess.js';

export default function CapturedRow({ pieces, ownerColor, advantage }) {
  // `pieces` are pieces that `ownerColor` has captured — i.e. the opponent's color.
  const pieceColor = ownerColor === 'w' ? 'black' : 'white';
  const sorted = sortCaptured(pieces);
  return (
    <div className={styles.row}>
      <div className={styles.pieces}>
        {sorted.map((p, i) => (
          <span key={i} className={`${styles.piece} ${styles[pieceColor]}`}>
            {PIECE_UNICODE[p]}
          </span>
        ))}
      </div>
      <div className={`${styles.adv} ${advantage > 0 ? styles.advShown : ''}`}>
        {advantage > 0 ? '+' + advantage : ''}
      </div>
    </div>
  );
}
