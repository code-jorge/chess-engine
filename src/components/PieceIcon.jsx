import { PIECE_UNICODE } from '../utils/constants.js';
import styles from './PieceIcon.module.css';

export default function PieceIcon({ type, color }) {
  if (!type) return null;
  return (
    <span
      className={`${styles.icon} ${color === 'b' ? styles.black : styles.white}`}
      aria-hidden="true"
    >
      {PIECE_UNICODE[type]}
    </span>
  );
}
