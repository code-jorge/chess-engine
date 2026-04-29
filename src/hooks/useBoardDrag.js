import { useCallback, useEffect, useRef, useState } from 'react';

const DRAG_THRESHOLD_SQ = 16;
const CLICK_SUPPRESS_MS = 450;

export function useBoardDrag({
  chess, humanColor, isPreviewing, pendingPromotion, thinking, isGameOver,
  setSelectedSquare, attemptMove, unlock,
}) {
  const [drag, setDrag] = useState(null);
  const dragRef = useRef(null);
  const suppressClickUntilRef = useRef(0);

  const updateDrag = useCallback((next) => {
    dragRef.current = next;
    setDrag(next);
  }, []);

  const canStartDrag = useCallback((piece) => {
    if (isPreviewing || pendingPromotion || thinking || isGameOver) return false;
    if (chess.turn() !== humanColor) return false;
    if (!piece || piece.color !== humanColor) return false;
    return true;
  }, [chess, humanColor, isPreviewing, pendingPromotion, thinking, isGameOver]);

  const onSquarePointerDown = useCallback((e, square, sqEl) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const piece = chess.get(square);
    if (!canStartDrag(piece)) return;
    unlock?.();
    const rect = sqEl.getBoundingClientRect();
    setSelectedSquare(square);
    updateDrag({
      from: square,
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      width: rect.width,
      height: rect.height,
      pointerId: e.pointerId,
      moved: false,
      hoverSq: null,
      pieceType: piece.type,
      pieceColor: piece.color,
    });
  }, [chess, canStartDrag, unlock, setSelectedSquare, updateDrag]);

  // Global drag handlers, only attached while dragging.
  useEffect(() => {
    if (!drag) return;

    const onMove = (e) => {
      const cur = dragRef.current;
      if (!cur || e.pointerId !== cur.pointerId) return;
      const dx = e.clientX - cur.startX;
      const dy = e.clientY - cur.startY;
      const moved = cur.moved || (dx * dx + dy * dy) > DRAG_THRESHOLD_SQ;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const sq = el && el.closest ? el.closest('[data-square]') : null;
      const hoverSq = sq && sq.dataset.square !== cur.from ? sq.dataset.square : null;
      updateDrag({
        ...cur, x: e.clientX, y: e.clientY, moved, hoverSq,
      });
    };

    const finish = (e) => {
      const cur = dragRef.current;
      if (!cur || e.pointerId !== cur.pointerId) return;
      updateDrag(null);
      suppressClickUntilRef.current = Date.now() + CLICK_SUPPRESS_MS;
      if (!cur.moved) return; // treat as click → selection already set
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const sq = el && el.closest ? el.closest('[data-square]') : null;
      const target = sq ? sq.dataset.square : null;
      if (!target) {
        setSelectedSquare(null);
        return;
      }
      if (target === cur.from) return;
      attemptMove(cur.from, target);
    };

    const cancel = (e) => {
      const cur = dragRef.current;
      if (!cur || e.pointerId !== cur.pointerId) return;
      updateDrag(null);
      setSelectedSquare(null);
    };

    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', finish);
    document.addEventListener('pointercancel', cancel);
    document.body.classList.add('dragging');
    return () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', finish);
      document.removeEventListener('pointercancel', cancel);
      document.body.classList.remove('dragging');
    };
  }, [drag, attemptMove, setSelectedSquare, updateDrag]);

  const shouldSuppressClick = useCallback(() => {
    return Date.now() < suppressClickUntilRef.current;
  }, []);

  return {
    drag,
    dragOverSquare: drag ? drag.hoverSq : null,
    onSquarePointerDown,
    shouldSuppressClick,
  };
}
