import { Chess } from 'chess.js';
import { LANGUAGES, MATE_CP, MAX_CP_LOSS, PIECE_NAME, PIECE_VALUE } from './constants.js';

export function uciToSan(fen, uci) {
  if (!uci || uci.length < 4) return uci || '';
  const c = new Chess(fen);
  const mv = c.move({
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci.length > 4 ? uci[4] : undefined,
  });
  return mv ? mv.san : uci;
}

export function pvToSanList(fen, uciList, maxPlies) {
  if (!uciList || !uciList.length) return [];
  const c = new Chess(fen);
  const sans = [];
  const limit = Math.min(uciList.length, maxPlies);
  for (let i = 0; i < limit; i++) {
    const u = uciList[i];
    if (!u || u.length < 4) break;
    const mv = c.move({
      from: u.slice(0, 2),
      to: u.slice(2, 4),
      promotion: u.length > 4 ? u[4] : undefined,
    });
    if (!mv) break;
    sans.push(mv.san);
  }
  return sans;
}

export function pvCp(pv) {
  if (!pv) return 0;
  if (pv.mate !== null && pv.mate !== undefined) {
    return pv.mate > 0 ? MATE_CP : -MATE_CP;
  }
  return pv.cp || 0;
}

export function computeScore(rank, cpLoss) {
  const clamped = Math.min(MAX_CP_LOSS, Math.max(0, cpLoss));
  const lossFactor = 1 - clamped / MAX_CP_LOSS;
  const rankFactor = rank === 1 ? 1.0 : Math.pow(0.7, rank - 1);
  return Math.max(0, Math.min(5, 5 * lossFactor * rankFactor));
}

export function detectHangingPiece(fenAfter) {
  if (!fenAfter) return null;
  let c;
  try { c = new Chess(fenAfter); } catch (_) { return null; }
  const captures = c.moves({ verbose: true }).filter(m => m.captured);
  let worst = null;
  let bestOppGain = 1;
  for (const m of captures) {
    const capturedVal = PIECE_VALUE[m.captured] || 0;
    const attackerVal = PIECE_VALUE[m.piece] || 0;
    let sim;
    try { sim = new Chess(fenAfter); sim.move(m); } catch (_) { continue; }
    const recaps = sim.moves({ verbose: true }).filter(rm => rm.to === m.to);
    const gain = recaps.length ? capturedVal - attackerVal : capturedVal;
    if (gain > bestOppGain) {
      bestOppGain = gain;
      worst = m.captured;
    }
  }
  return bestOppGain >= 2 ? worst : null;
}

export function explainMove({ fenBefore, fenAfter, bestPv, rank }) {
  const tags = [];
  if (!bestPv) return tags;

  if (bestPv.mate != null && bestPv.mate > 0 && rank !== 1) {
    tags.push('Missed mate in ' + Math.abs(bestPv.mate) + '.');
  }

  if (rank !== 1 && bestPv.move) {
    try {
      const c = new Chess(fenBefore);
      const mv = c.move({
        from: bestPv.move.slice(0, 2),
        to: bestPv.move.slice(2, 4),
        promotion: bestPv.move.length > 4 ? bestPv.move[4] : undefined,
      });
      if (mv && mv.captured) {
        tags.push('Best line captures the ' + PIECE_NAME[mv.captured] + '.');
      }
    } catch (_) {}
  }

  const hung = detectHangingPiece(fenAfter);
  if (hung) tags.push('Leaves the ' + PIECE_NAME[hung] + ' en prise.');

  return tags;
}

export function normalize(s) {
  return s.toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseVoiceMove(transcript, langCode) {
  const lang = LANGUAGES[langCode] || LANGUAGES['en-US'];
  let txt = ' ' + normalize(transcript) + ' ';

  const applyDigits = (dict) => {
    for (const w in dict) {
      txt = txt.replace(new RegExp('\\b' + w + '\\b', 'g'), ' ' + dict[w] + ' ');
    }
  };
  applyDigits(lang.digits);
  if (lang !== LANGUAGES['en-US']) applyDigits(LANGUAGES['en-US'].digits);
  for (const w in LANGUAGES['en-US'].letters) {
    txt = txt.replace(new RegExp('\\b' + w + '\\b', 'g'), ' ' + LANGUAGES['en-US'].letters[w] + ' ');
  }

  txt = txt.replace(/([a-h])\s+([1-8])/g, '$1$2');

  const squares = txt.match(/[a-h][1-8]/g) || [];
  let promotion = null;
  const flat = normalize(transcript);
  for (const w in lang.promote) {
    if (flat.indexOf(w) !== -1) { promotion = lang.promote[w]; break; }
  }
  if (!promotion && lang !== LANGUAGES['en-US']) {
    for (const w in LANGUAGES['en-US'].promote) {
      if (flat.indexOf(w) !== -1) { promotion = LANGUAGES['en-US'].promote[w]; break; }
    }
  }

  if (squares.length >= 2) {
    return { from: squares[0], to: squares[1], promotion };
  }
  return null;
}

export function parsePromotionOnly(transcript, langCode) {
  const lang = LANGUAGES[langCode] || LANGUAGES['en-US'];
  const t = normalize(transcript);
  for (const w in lang.promote) if (t.indexOf(w) !== -1) return lang.promote[w];
  for (const w in LANGUAGES['en-US'].promote) if (t.indexOf(w) !== -1) return LANGUAGES['en-US'].promote[w];
  return null;
}
