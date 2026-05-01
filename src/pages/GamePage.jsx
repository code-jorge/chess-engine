import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';

import Board from '../components/Board.jsx';
import CapturedRow from '../components/CapturedRow.jsx';
import MoveInsight from '../components/MoveInsight.jsx';
import MovesList from '../components/MovesList.jsx';

import { useChessGame } from '../hooks/useChessGame.js';
import { useAudio } from '../hooks/useAudio.js';
import { useAnalysisEngine } from '../hooks/useAnalysisEngine.js';
import { useGameReview } from '../hooks/useGameReview.js';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts.js';

import { buildExplorationEndChess, collectCaptures, materialValue } from '../utils/chess.js';
import { pvToSanList } from '../utils/analysis.js';
import { ANALYSIS_DEPTH } from '../utils/constants.js';
import { fetchGame } from '../api.js';

import layout from '../components/Layout.module.css';
import styles from './GamePage.module.css';

function pad2(n) { return String(n).padStart(2, '0'); }

function formatWhen(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
    + ' · ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

function outcomeOf(g) {
  if (g.result === 'human')  return ['You won',  styles.outcomeWon];
  if (g.result === 'engine') return ['You lost', styles.outcomeLost];
  return ['Draw', styles.outcomeDraw];
}

export default function GamePage() {
  const { id } = useParams();
  const game = useChessGame();
  const audio = useAudio();
  const analysisEngine = useAnalysisEngine();

  const review = useGameReview({
    chess: game.chess,
    moveLog: game.moveLog,
    humanColor: game.humanColor,
    analysisEngine,
    updateAnalysis: game.updateAnalysis,
  });

  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [analysisStarted, setAnalysisStarted] = useState(false);
  const [extending, setExtending] = useState(false);

  // Load the saved game whenever the route id changes.
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    setMeta(null);
    setAnalysisStarted(false);
    review.cancel();
    fetchGame(id)
      .then((data) => {
        if (cancelled) return;
        if (!data) { setNotFound(true); return; }
        game.loadGame(data);
        setMeta(data);
      })
      .catch(() => { if (!cancelled) setNotFound(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-start a fresh analysis once the game is loaded.
  useEffect(() => {
    if (analysisStarted) return;
    if (!meta) return;
    if (game.moveLog.length === 0) return;
    setAnalysisStarted(true);
    review.review();
  }, [meta, game.moveLog.length, analysisStarted, review]);

  const enterPreview = useCallback((idx) => {
    const r = game.enterPreview(idx);
    if (r && r.isCapture !== undefined) audio.playMoveSound(r.isCapture);
  }, [game, audio]);

  const onSelectAlt = useCallback((alt) => {
    if (!alt) return;
    const baseIdx = (game.exploration ? game.exploration.baseIdx + 1 : game.previewIdx) - 1;
    if (baseIdx < 0) return;
    const move = game.moveLog[baseIdx];

    // The engine's top alt is also the first ply of the Line; treat the click
    // as if the user had clicked the Line so they can keep walking forward.
    if (move && move.bestLine && move.bestLine.length > 0 && alt.san === move.bestLine[0]) {
      const r = game.enterExploration({
        baseIdx, lineSans: move.bestLine, pos: 1, source: 'line',
      });
      if (r && r.isCapture !== undefined) audio.playMoveSound(r.isCapture);
      return;
    }

    const r = game.enterExploration({
      baseIdx, lineSans: [alt.san], pos: 1,
      source: 'better', altRank: alt.rank,
    });
    if (r && r.isCapture !== undefined) audio.playMoveSound(r.isCapture);
  }, [game, audio]);

  const onSelectLineMove = useCallback((lineIdx) => {
    const baseIdx = game.exploration
      ? game.exploration.baseIdx
      : (game.previewIdx != null ? game.previewIdx - 1 : null);
    if (baseIdx == null || baseIdx < 0) return;
    const move = game.moveLog[baseIdx];
    if (!move || !move.bestLine || move.bestLine.length === 0) return;
    const r = game.enterExploration({
      baseIdx, lineSans: move.bestLine, pos: lineIdx + 1,
      source: 'line',
    });
    if (r && r.isCapture !== undefined) audio.playMoveSound(r.isCapture);
  }, [game, audio]);

  const onSelectBranchMove = useCallback((branchIdx) => {
    const ex = game.exploration;
    if (!ex || ex.source !== 'better') return;
    const r = game.enterExploration({
      baseIdx: ex.baseIdx, lineSans: ex.lineSans, pos: branchIdx + 1,
      source: 'better', altRank: ex.altRank,
    });
    if (r && r.isCapture !== undefined) audio.playMoveSound(r.isCapture);
  }, [game, audio]);

  const explorationEnd = useMemo(
    () => buildExplorationEndChess(game.chess.history(), game.exploration),
    [game.exploration, game.version], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const explorationEndOver = !!explorationEnd && explorationEnd.game_over();
  const canContinueAnalysis = !!game.exploration && !explorationEndOver;

  const onContinueAnalysis = useCallback(async () => {
    const ex = game.exploration;
    if (!ex || extending || review.inProgress) return;
    if (!explorationEnd || explorationEnd.game_over()) return;
    setExtending(true);
    try {
      const ready = await analysisEngine.waitReady(5000);
      if (ready !== true) return;
      // Always analyze from the END of the explored line so successive
      // clicks extend it instead of re-asking the engine the same question.
      const fen = explorationEnd.fen();
      const result = await analysisEngine.analyzeMultiPv(fen, ANALYSIS_DEPTH, 1);
      const pv = result.pvLines[0];
      if (!pv) return;
      const sans = pvToSanList(fen, pv.line || [pv.move], 8);
      if (sans.length === 0) return;
      game.extendExploration(sans);
      // Keep the displayed Line in sync when extending a 'line' exploration
      // so the analysis row grows along with the explored line.
      if (ex.source === 'line') {
        const m = game.moveLog[ex.baseIdx];
        if (m) {
          game.updateAnalysis(ex.baseIdx, {
            bestLine: [...(m.bestLine || []), ...sans],
          });
        }
      }
    } catch (_) {
      // Silent failure: button remains usable for retry.
    } finally {
      setExtending(false);
    }
  }, [game, analysisEngine, extending, review.inProgress, explorationEnd]);

  const navNext = useCallback(() => {
    if (game.exploration) {
      const r = game.explorationNext();
      if (r && r.isCapture !== undefined) audio.playMoveSound(r.isCapture);
      return;
    }
    if (game.previewIdx === null) return;
    enterPreview(game.previewIdx + 1);
  }, [game, enterPreview, audio]);

  const navPrev = useCallback(() => {
    if (game.exploration) {
      const r = game.explorationPrev();
      if (r && r.isCapture !== undefined) audio.playMoveSound(r.isCapture);
      return;
    }
    const total = game.chess.history().length;
    if (game.previewIdx === null) return enterPreview(total - 1);
    if (game.previewIdx === 0) return;
    enterPreview(game.previewIdx - 1);
  }, [game, enterPreview, audio]);

  useKeyboardShortcuts({
    isPreviewing: game.isPreviewing,
    onPrev: navPrev,
    onNext: navNext,
    onEsc: game.exitPreview,
  });

  const captured = useMemo(() => collectCaptures(game.view), [game.view, game.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const matDiff = materialValue(captured.w) - materialValue(captured.b);
  const bottomOwner = game.orientation;
  const topOwner = game.orientation === 'w' ? 'b' : 'w';
  const bottomDiff = bottomOwner === 'w' ? matDiff : -matDiff;
  const topDiff = -bottomDiff;

  const moves = game.chess.history();
  const totalMoves = moves.length;
  const insightIdx = game.exploration ? game.exploration.baseIdx + 1 : game.previewIdx;
  const selectedMove = insightIdx ? game.moveLog[insightIdx - 1] : null;
  const mode = game.exploration ? 'exploration' : (game.previewIdx !== null ? 'preview' : null);

  if (loading) return <div className={styles.loading}>Loading game…</div>;
  if (notFound) return <div className={styles.notFound}>Game not found.</div>;
  if (!meta) return null;

  const [outcomeText, outcomeCls] = outcomeOf(meta);
  const colorText = meta.human_color === 'w' ? 'as White' : 'as Black';
  let positionLabel;
  if (game.exploration) {
    positionLabel = `Exploration · ${game.exploration.pos} / ${game.exploration.lineSans.length}`;
  } else if (game.previewIdx !== null) {
    positionLabel = `After move ${game.previewIdx} of ${totalMoves}`;
  } else {
    positionLabel = `Final position · ${totalMoves} moves`;
  }

  return (
    <div className={layout.app}>
      <div className={layout.main}>
        <div className={layout.boardWrap}>
          <CapturedRow pieces={captured[topOwner]} ownerColor={topOwner} advantage={topDiff} />
          <Board
            view={game.view}
            orientation={game.orientation}
            selectedSquare={null}
            lastMove={game.lastMove}
            isPreviewing={game.isPreviewing}
            drag={null}
            dragOverSquare={null}
            onSquarePointerDown={() => {}}
            onSquareClick={() => {}}
          />
          <CapturedRow pieces={captured[bottomOwner]} ownerColor={bottomOwner} advantage={bottomDiff} />
          {selectedMove && (
            <MoveInsight
              move={selectedMove}
              humanColor={game.humanColor}
              exploration={game.exploration}
              onSelectAlt={onSelectAlt}
              onSelectLineMove={onSelectLineMove}
              onSelectBranchMove={onSelectBranchMove}
              onSelectAnchor={() => insightIdx != null && enterPreview(insightIdx)}
              onContinueAnalysis={canContinueAnalysis ? onContinueAnalysis : null}
              continueDisabled={extending || review.inProgress}
              continueBusy={extending}
            />
          )}
        </div>

        <aside className={styles.panel}>
          <div className={styles.summary}>
            <div className={styles.summaryWhen}>{formatWhen(meta.played_at)}</div>
            <div className={styles.summaryRow}>
              <span className={`${styles.summaryOutcome} ${outcomeCls}`}>{outcomeText}</span>
              <span className={styles.summaryMeta}>{colorText}</span>
              {meta.difficulty && <span className={styles.summaryMeta}>· {meta.difficulty} ELO</span>}
            </div>
          </div>

          <div className={styles.status}>{positionLabel}</div>

          <div className={styles.pane}>
            <div className={styles.paneHeader}>
              <h3>Moves<span className={styles.titleCount}>· {totalMoves}</span></h3>
            </div>
            {review.status && <div className={styles.reviewStatus}>{review.status}</div>}
            <MovesList
              moves={moves}
              moveLog={game.moveLog}
              humanColor={game.humanColor}
              activeIdx={insightIdx}
              mode={mode}
              analysisInProgress={review.inProgress}
              onMoveClick={enterPreview}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
