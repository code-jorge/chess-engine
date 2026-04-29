import { Chess } from 'chess.js';
import { CAPTURED_ORDER, FILES, PIECE_VALUE } from './constants.js';

export function findKing(ch, color) {
  const board = ch.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r][f];
      if (p && p.type === 'k' && p.color === color) {
        return FILES[f] + (8 - r);
      }
    }
  }
  return null;
}

export function collectCaptures(view) {
  const capturedBy = { w: [], b: [] };
  const hist = view.history({ verbose: true });
  for (const mv of hist) {
    if (mv.captured) capturedBy[mv.color].push(mv.captured);
  }
  return capturedBy;
}

export function materialValue(pieces) {
  let s = 0;
  for (const p of pieces) s += PIECE_VALUE[p] || 0;
  return s;
}

export function sortCaptured(pieces) {
  return pieces.slice().sort(
    (a, b) => CAPTURED_ORDER.indexOf(a) - CAPTURED_ORDER.indexOf(b)
  );
}

export function buildPreviewChess(sans, idx) {
  const replay = new Chess();
  for (let i = 0; i < idx; i++) replay.move(sans[i]);
  return replay;
}

export function scoreClass(score) {
  if (score >= 4.5) return 'best';
  if (score >= 4.0) return 'good';
  if (score >= 3.0) return 'ok';
  if (score >= 2.0) return 'inacc';
  if (score >= 1.0) return 'mistake';
  return 'blunder';
}

// Determine the moving piece type from SAN. Castling moves the king;
// SAN starting with N/B/R/Q/K names that piece; everything else is a pawn.
export function pieceFromSan(san) {
  if (!san) return null;
  if (san.startsWith('O-O')) return 'k';
  const c = san[0];
  if (c === 'N' || c === 'B' || c === 'R' || c === 'Q' || c === 'K') return c.toLowerCase();
  return 'p';
}
