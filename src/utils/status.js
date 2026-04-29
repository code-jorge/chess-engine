export function statusText({ view, isPreviewing, resigned, humanColor, thinking }) {
  if (!isPreviewing && resigned) {
    return 'Resigned — ' + (humanColor === 'w' ? 'Black' : 'White') + ' wins';
  }
  if (view.in_checkmate()) {
    return 'Checkmate — ' + (view.turn() === 'w' ? 'Black' : 'White') + ' wins';
  }
  if (view.in_stalemate()) return 'Stalemate';
  if (view.in_threefold_repetition()) return 'Draw (repetition)';
  if (view.insufficient_material()) return 'Draw (insufficient material)';
  if (view.in_draw()) return 'Draw (50-move rule)';
  const who = view.turn() === 'w' ? 'White' : 'Black';
  let txt = who + ' to move';
  if (view.in_check()) txt += ' — check';
  if (!isPreviewing && thinking) txt += ' — thinking…';
  return txt;
}
