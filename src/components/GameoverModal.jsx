import Modal, { modalStyles } from './Modal.jsx';

function gameOverText({ chess, humanColor, resigned }) {
  if (resigned) return { title: 'Resigned', body: 'You surrendered.' };
  if (chess.in_checkmate()) {
    const youLost = chess.turn() === humanColor;
    return { title: 'Checkmate', body: youLost ? 'You lose.' : 'You win!' };
  }
  if (chess.in_stalemate()) return { title: 'Stalemate', body: 'The game is a draw.' };
  return { title: 'Draw', body: 'The game is a draw.' };
}

export default function GameoverModal({ open, chess, humanColor, resigned, onReview, onNewGame }) {
  if (!open) return null;
  const { title, body } = gameOverText({ chess, humanColor, resigned });
  return (
    <Modal open={open}>
      <h2 className={modalStyles.title}>{title}</h2>
      <p className={modalStyles.text}>{body}</p>
      <div className={modalStyles.actions}>
        <button type="button" className={`${modalStyles.btn} ${modalStyles.btnSecondary}`} onClick={onReview}>
          Review Game
        </button>
        <button type="button" className={modalStyles.btn} onClick={onNewGame}>New Game</button>
      </div>
    </Modal>
  );
}
