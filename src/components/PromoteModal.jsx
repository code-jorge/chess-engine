import Modal, { modalStyles } from './Modal.jsx';
import styles from './PromoteModal.module.css';
import { PIECE_UNICODE } from '../utils/constants.js';

const PIECES = ['q', 'r', 'b', 'n'];

export default function PromoteModal({ open, humanColor, onChoose }) {
  return (
    <Modal open={open}>
      <h2 className={modalStyles.title}>Promote to</h2>
      <div className={styles.choices}>
        {PIECES.map((p) => (
          <button
            key={p}
            type="button"
            className={humanColor === 'w' ? styles.white : styles.black}
            onClick={() => onChoose(p)}
          >
            {PIECE_UNICODE[p]}
          </button>
        ))}
      </div>
      <p className={styles.hint}>You can also say &ldquo;queen&rdquo;, &ldquo;rook&rdquo;, &ldquo;bishop&rdquo;, or &ldquo;knight&rdquo;.</p>
    </Modal>
  );
}
