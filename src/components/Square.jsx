import { useCallback } from 'react';
import styles from './Board.module.css';
import { PIECE_UNICODE } from '../utils/constants.js';

function pieceClass(color) {
  return color === 'w' ? styles.pieceWhite : styles.pieceBlack;
}

export default function Square({
  square, file, rank, isLight, isLastFileRow, isFirstFile,
  piece, isSelected, isLastMove, isCheck, isMoveTarget, isCaptureTarget, isDragOver,
  hidePiece, onPointerDown, onClick,
}) {
  const handlePointerDown = useCallback((e) => {
    onPointerDown?.(e, square, e.currentTarget);
  }, [onPointerDown, square]);

  const handleClick = useCallback(() => {
    onClick?.(square);
  }, [onClick, square]);

  const cls = [
    styles.square,
    isLight ? styles.light : styles.dark,
    isSelected && styles.selected,
    isLastMove && styles.lastmove,
    isCheck && styles.check,
    isMoveTarget && (isCaptureTarget ? styles.captureTarget : styles.moveTarget),
    isDragOver && styles.dragOver,
  ].filter(Boolean).join(' ');

  return (
    <div
      className={cls}
      data-square={square}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
    >
      {isLastFileRow && <span className={`${styles.label} ${styles.file}`}>{file}</span>}
      {isFirstFile && <span className={`${styles.label} ${styles.rank}`}>{rank}</span>}
      {piece && (
        <span className={`${styles.piece} ${pieceClass(piece.color)} ${hidePiece ? styles.pieceHidden : ''}`}>
          {PIECE_UNICODE[piece.type]}
        </span>
      )}
    </div>
  );
}
