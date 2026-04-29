import { useCallback, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { ANALYSIS_DEPTH, ANALYSIS_MULTIPV } from '../utils/constants.js';
import { computeScore, explainMove, pvCp, pvToSanList, uciToSan } from '../utils/analysis.js';

export function useGameReview({ chess, moveLog, humanColor, analysisEngine, updateAnalysis }) {
  const [status, setStatus] = useState('');
  const [inProgress, setInProgress] = useState(false);
  const tokenRef = useRef(0);

  const cancel = useCallback(() => {
    tokenRef.current += 1;
    setInProgress(false);
    setStatus('');
  }, []);

  const review = useCallback(async () => {
    const myToken = ++tokenRef.current;
    const sans = chess.history();
    if (!sans.length) return;

    setInProgress(true);
    setStatus('Preparing engine…');

    let ready;
    try { ready = await analysisEngine.waitReady(10000); }
    catch (_) {
      setStatus('Engine not ready. Analysis unavailable.');
      setInProgress(false);
      return;
    }
    if (myToken !== tokenRef.current) { setInProgress(false); return; }
    if (ready === 'failed') {
      setStatus('Engine failed to load. Analysis unavailable.');
      setInProgress(false);
      return;
    }

    const replay = new Chess();
    const fens = [replay.fen()];
    for (const san of sans) { replay.move(san); fens.push(replay.fen()); }

    analysisEngine.newGame();

    const humanIndices = [];
    for (let i = 0; i < sans.length; i++) {
      const mv = moveLog[i];
      const color = mv ? mv.color : (i % 2 === 0 ? 'w' : 'b');
      if (color === humanColor) humanIndices.push(i);
    }

    try {
      for (let k = 0; k < humanIndices.length; k++) {
        const i = humanIndices[k];
        if (myToken !== tokenRef.current) return;
        setStatus('Analyzing your move ' + (k + 1) + ' of ' + humanIndices.length + '…');

        const before = await analysisEngine.analyzeMultiPv(fens[i], ANALYSIS_DEPTH, ANALYSIS_MULTIPV);
        if (myToken !== tokenRef.current) return;
        const bestPv = before.pvLines[0];
        if (!bestPv) continue;

        const playedUci = moveLog[i]
          ? (moveLog[i].from + moveLog[i].to + (moveLog[i].promotion || ''))
          : null;
        const bestCp = pvCp(bestPv);

        let rank = null;
        let playedCp = null;
        if (playedUci) {
          for (let j = 0; j < before.pvLines.length; j++) {
            if (before.pvLines[j].move === playedUci) {
              rank = j + 1;
              playedCp = pvCp(before.pvLines[j]);
              break;
            }
          }
        }

        if (rank === null) {
          const after = await analysisEngine.analyzeMultiPv(fens[i + 1], ANALYSIS_DEPTH, 1);
          if (myToken !== tokenRef.current) return;
          const afterPv = after.pvLines[0];
          const afterOppCp = pvCp(afterPv);
          playedCp = -afterOppCp;
          rank = ANALYSIS_MULTIPV + 1;
        }

        const cpLoss = Math.max(0, bestCp - playedCp);
        const score = computeScore(rank, cpLoss);

        const alternatives = before.pvLines.map((pv, j) => ({
          rank: j + 1,
          uci: pv.move,
          san: uciToSan(fens[i], pv.move),
          cp: pv.cp,
          mate: pv.mate,
          line: pv.line || [],
        }));
        const bestLine = pvToSanList(fens[i], bestPv.line || [bestPv.move], 6);
        const explanations = explainMove({
          fenBefore: fens[i],
          fenAfter: fens[i + 1],
          bestPv,
          rank,
        });

        updateAnalysis(i, {
          cpLoss, score, rank, alternatives, bestLine, explanations,
        });
      }

      if (myToken !== tokenRef.current) return;
      setStatus('');
    } finally {
      if (myToken === tokenRef.current) setInProgress(false);
    }
  }, [chess, moveLog, humanColor, analysisEngine, updateAnalysis]);

  return { review, cancel, status, inProgress };
}
