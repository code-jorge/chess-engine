import { useMemo } from 'react';
import Square from './Square.jsx';
import styles from './Board.module.css';
import { FILES, PIECE_UNICODE, RANKS } from '../utils/constants.js';
import { findKing } from '../utils/chess.js';

export default function Board({
  view, orientation, selectedSquare, lastMove, isPreviewing,
  drag, dragOverSquare,
  onSquarePointerDown, onSquareClick,
}) {
  const fileOrder = orientation === 'w' ? FILES : FILES.slice().reverse();
  const rankOrder = orientation === 'w' ? RANKS : RANKS.slice().reverse();

  const checkSquare = view.in_check() ? findKing(view, view.turn()) : null;

  const { legalTargets, captureTargets } = useMemo(() => {
    if (!selectedSquare || isPreviewing) return { legalTargets: new Set(), captureTargets: new Set() };
    const verb = view.moves({ square: selectedSquare, verbose: true });
    return {
      legalTargets: new Set(verb.map(m => m.to)),
      captureTargets: new Set(
        verb.filter(m => m.captured || m.flags.indexOf('e') !== -1).map(m => m.to)
      ),
    };
  }, [view, selectedSquare, isPreviewing]);

  // In preview mode, use the preview's own last move; otherwise, use the live one.
  let highlightLast = lastMove;
  if (isPreviewing) {
    const verb = view.history({ verbose: true });
    highlightLast = verb.length
      ? { from: verb[verb.length - 1].from, to: verb[verb.length - 1].to }
      : null;
  }

  const cells = [];
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const file = fileOrder[f];
      const rank = rankOrder[r];
      const sq = file + rank;
      const isLight = ((FILES.indexOf(file) + rank) % 2) === 0;
      const piece = view.get(sq);
      const isSelected = !isPreviewing && sq === selectedSquare;
      const isLastMove = !!(highlightLast && (sq === highlightLast.from || sq === highlightLast.to));
      const isCheck = sq === checkSquare;
      const isMoveTarget = legalTargets.has(sq);
      const isCaptureTarget = captureTargets.has(sq);
      const isDragOver = sq === dragOverSquare;
      const hidePiece = drag && drag.from === sq;
      cells.push(
        <Square
          key={sq}
          square={sq}
          file={file}
          rank={rank}
          isLight={isLight}
          isLastFileRow={r === 7}
          isFirstFile={f === 0}
          piece={piece}
          isSelected={isSelected}
          isLastMove={isLastMove}
          isCheck={isCheck}
          isMoveTarget={isMoveTarget}
          isCaptureTarget={isCaptureTarget}
          isDragOver={isDragOver}
          hidePiece={hidePiece}
          onPointerDown={onSquarePointerDown}
          onClick={onSquareClick}
        />
      );
    }
  }

  return (
    <>
      <div className={styles.board}>{cells}</div>
      {drag && (
        <DragGhost x={drag.x} y={drag.y} width={drag.width} height={drag.height}
                   pieceType={drag.pieceType} pieceColor={drag.pieceColor} />
      )}
    </>
  );
}

function DragGhost({ x, y, width, height, pieceType, pieceColor }) {
  const pieceSize = (height || width * 0.82);
  return (
    <div
      className={styles.dragGhost}
      style={{
        left: (x - width / 2) + 'px',
        top: (y - height / 2) + 'px',
        width: width + 'px',
        height: height + 'px',
      }}
    >
      <span
        className={`${styles.piece} ${pieceColor === 'w' ? styles.pieceWhite : styles.pieceBlack}`}
        style={{ fontSize: pieceSize + 'px' }}
      >
        {PIECE_UNICODE[pieceType]}
      </span>
    </div>
  );
}
