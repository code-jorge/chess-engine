import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import Board from '../components/Board.jsx';
import CapturedRow from '../components/CapturedRow.jsx';
import MoveInsight from '../components/MoveInsight.jsx';
import SidePanel from '../components/SidePanel.jsx';
import PromoteModal from '../components/PromoteModal.jsx';
import GameoverModal from '../components/GameoverModal.jsx';
import NewGameModal from '../components/NewGameModal.jsx';

import { useChessGame } from '../hooks/useChessGame.js';
import { useEngine } from '../hooks/useEngine.js';
import { useAnalysisEngine } from '../hooks/useAnalysisEngine.js';
import { useGameReview } from '../hooks/useGameReview.js';
import { useVoice } from '../hooks/useVoice.js';
import { useAudio } from '../hooks/useAudio.js';
import { useBoardDrag } from '../hooks/useBoardDrag.js';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts.js';

import { buildExplorationEndChess, collectCaptures, materialValue } from '../utils/chess.js';
import { pvToSanList } from '../utils/analysis.js';
import { ANALYSIS_DEPTH, LANGUAGES, OPPONENTS } from '../utils/constants.js';
import { saveGame } from '../api.js';
import { statusText as buildStatusText } from '../utils/status.js';

import layout from '../components/Layout.module.css';

const ERROR_MS = 2200;

export default function PlayPage() {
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

  const [newGameOpen, setNewGameOpen] = useState(false);
  const [gameoverOpen, setGameoverOpen] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const [extending, setExtending] = useState(false);
  // 'idle' | 'saving' | 'saved' | 'savedReady' | 'error'
  // 'saved' lingers 5s, then transitions to 'savedReady' where the
  // primary action becomes "Start New Game".
  const [saveStatus, setSaveStatus] = useState('idle');
  const [lang, setLang] = useState('en-US');

  // Reading ?new=1 from the URL opens the new-game modal — lets the TopBar
  // trigger it from any page via navigation rather than a callback.
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setNewGameOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const tryMove = useCallback((from, to, promotion) => {
    const r = game.attemptMove(from, to, promotion);
    if (r.ok) audio.playMoveSound(r.isCapture);
    else if (r.error) flashError(r.error);
    return r;
  }, [game, audio]); // eslint-disable-line react-hooks/exhaustive-deps

  const completePromotion = useCallback((piece) => {
    const r = game.completePromotion(piece);
    if (r.ok) audio.playMoveSound(r.isCapture);
    return r;
  }, [game, audio]);

  const voice = useVoice({
    lang,
    isGameOver: game.isGameOver,
    isPreviewing: game.isPreviewing,
    pendingPromotion: game.pendingPromotion,
    attemptMove: tryMove,
    completePromotion,
  });

  const engine = useEngine({
    chess: game.chess,
    humanColor: game.humanColor,
    difficulty: game.difficulty,
    isGameOver: game.isGameOver,
    onBestMove: useCallback((uci) => {
      game.setThinking(false);
      if (!uci) return;
      const r = game.applyEngineMove(uci);
      if (r) audio.playMoveSound(r.isCapture);
    }, [game, audio]),
    onFallback: useCallback((uci) => {
      game.setThinking(false);
      const r = game.applyEngineMove(uci);
      if (r) audio.playMoveSound(r.isCapture);
    }, [game, audio]),
  });

  const onSaveGame = useCallback(async () => {
    if (saveStatus === 'saving' || saveStatus === 'saved' || saveStatus === 'savedReady') return;
    setSaveStatus('saving');
    const { result, winnerColor } = game.gameResult();
    const payload = {
      playedAt: new Date(game.gameStartTsRef.current).toISOString(),
      humanColor: game.humanColor,
      result,
      winnerColor,
      totalDurationMs: Math.max(0, Date.now() - game.gameStartTsRef.current),
      difficulty: game.difficulty,
      moves: game.moveLog,
    };
    try {
      await saveGame(payload);
      setSaveStatus('saved');
    } catch (err) {
      console.warn('Could not save game', err);
      setSaveStatus('error');
    }
  }, [saveStatus, game]);

  // After a successful save, hold 'Saved ✓' for 5s, then morph the
  // button into 'Start New Game'.
  useEffect(() => {
    if (saveStatus !== 'saved') return;
    const id = setTimeout(() => setSaveStatus('savedReady'), 5000);
    return () => clearTimeout(id);
  }, [saveStatus]);

  const wasGameOverRef = useRef(false);
  useEffect(() => {
    if (game.isGameOver) {
      if (!wasGameOverRef.current) {
        wasGameOverRef.current = true;
        setGameoverOpen(true);
        if (voice.active) voice.toggle();
      }
      return;
    }
    wasGameOverRef.current = false;
    if (!game.isPreviewing && game.chess.turn() !== game.humanColor && !game.thinking && !game.pendingPromotion) {
      game.setThinking(true);
      const id = setTimeout(() => engine.requestMove(), 180);
      return () => clearTimeout(id);
    }
  }, [game.version]); // eslint-disable-line react-hooks/exhaustive-deps

  const [errorText, setErrorText] = useState(null);
  const errorTimerRef = useRef(null);
  function flashError(msg) {
    setErrorText(msg);
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    errorTimerRef.current = setTimeout(() => setErrorText(null), ERROR_MS);
  }
  useEffect(() => () => clearTimeout(errorTimerRef.current), []);

  const drag = useBoardDrag({
    chess: game.chess,
    humanColor: game.humanColor,
    isPreviewing: game.isPreviewing,
    pendingPromotion: game.pendingPromotion,
    thinking: game.thinking,
    isGameOver: game.isGameOver,
    setSelectedSquare: game.setSelectedSquare,
    attemptMove: tryMove,
    unlock: audio.unlock,
  });

  const onSquareClick = useCallback((sq) => {
    if (drag.shouldSuppressClick()) return;
    audio.unlock();
    if (game.isPreviewing) return;
    if (game.pendingPromotion) return;
    if (game.thinking) return;
    if (game.chess.turn() !== game.humanColor) return;
    if (game.isGameOver) return;

    const piece = game.chess.get(sq);
    if (game.selectedSquare === null) {
      if (piece && piece.color === game.humanColor) game.setSelectedSquare(sq);
      return;
    }
    if (sq === game.selectedSquare) {
      game.setSelectedSquare(null);
      return;
    }
    if (piece && piece.color === game.humanColor) {
      game.setSelectedSquare(sq);
      return;
    }
    tryMove(game.selectedSquare, sq);
  }, [drag, audio, game, tryMove]);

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
      const fen = explorationEnd.fen();
      const result = await analysisEngine.analyzeMultiPv(fen, ANALYSIS_DEPTH, 1);
      const pv = result.pvLines[0];
      if (!pv) return;
      const sans = pvToSanList(fen, pv.line || [pv.move], 8);
      if (sans.length === 0) return;
      game.extendExploration(sans);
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

  const startNewGame = useCallback(({ oppIdx, side }) => {
    const opp = OPPONENTS[oppIdx];
    const nextDiff = opp ? opp.elo : game.difficulty;
    const nextColor = side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : side;
    review.cancel();
    game.newGame({ humanColor: nextColor, difficulty: nextDiff });
    engine.notifyNewGame();
    analysisEngine.newGame();
    setSaveStatus('idle');
    setReviewMode(false);
    setNewGameOpen(false);
    setGameoverOpen(false);
  }, [game, engine, analysisEngine, review]);

  const onSurrender = useCallback(() => {
    if (game.isGameOver) return;
    if (!game.chess.history().length) return;
    if (voice.active) voice.toggle();
    game.surrender();
  }, [game, voice]);

  const onUndo = useCallback(() => { game.undoLast(); }, [game]);

  const onReviewGame = useCallback(() => {
    setGameoverOpen(false);
    setReviewMode(true);
    review.review();
  }, [review]);

  const moves = game.chess.history();
  const totalMoves = moves.length;

  const statusError = !!errorText;
  const statusTextValue = errorText || buildStatusText({
    view: game.view,
    isPreviewing: game.isPreviewing,
    resigned: game.resigned,
    humanColor: game.humanColor,
    thinking: game.thinking,
  });

  const insightIdx = game.exploration ? game.exploration.baseIdx + 1 : game.previewIdx;
  const selectedMove = insightIdx ? game.moveLog[insightIdx - 1] : null;
  const mode = game.exploration ? 'exploration' : (game.previewIdx !== null ? 'preview' : null);
  const bannerLabel = game.exploration ? 'Exploration' : 'Preview';
  const bannerPos = game.exploration ? game.exploration.pos : game.previewIdx;
  const bannerTotal = game.exploration ? game.exploration.lineSans.length : totalMoves;

  const onLangChange = useCallback((next) => {
    setLang(next);
    voice.setStatusText('Language: ' + LANGUAGES[next].name);
  }, [voice]);

  return (
    <>
      <div className={layout.app}>
        <div className={layout.main}>
          <div className={layout.boardWrap}>
            <CapturedRow pieces={captured[topOwner]} ownerColor={topOwner} advantage={topDiff} />
            <Board
              view={game.view}
              orientation={game.orientation}
              selectedSquare={game.selectedSquare}
              lastMove={game.lastMove}
              isPreviewing={game.isPreviewing}
              drag={drag.drag}
              dragOverSquare={drag.dragOverSquare}
              onSquarePointerDown={drag.onSquarePointerDown}
              onSquareClick={onSquareClick}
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

          <SidePanel
            statusText={statusTextValue}
            statusError={statusError}
            lang={lang}
            onLangChange={onLangChange}
            voiceSupported={voice.supported}
            voiceActive={voice.active}
            voiceListening={voice.listening}
            voiceStatus={voice.statusText}
            onVoiceToggle={voice.toggle}
            isPreviewing={game.isPreviewing}
            totalMoves={totalMoves}
            onResume={game.exitPreview}
            isGameOver={game.isGameOver}
            bannerLabel={bannerLabel}
            bannerPos={bannerPos}
            bannerTotal={bannerTotal}
            reviewStatus={review.status}
            moves={moves}
            moveLog={game.moveLog}
            humanColor={game.humanColor}
            activeIdx={insightIdx}
            mode={mode}
            analysisInProgress={review.inProgress}
            onMoveClick={enterPreview}
            reviewMode={reviewMode}
            saveStatus={saveStatus}
            onSaveGame={onSaveGame}
            onNewGameRequest={() => setNewGameOpen(true)}
            onUndo={onUndo}
            undoDisabled={game.isPreviewing || game.thinking || moves.length === 0}
            onSurrender={onSurrender}
            surrenderDisabled={game.isGameOver || moves.length === 0 || game.isPreviewing}
          />
        </div>
      </div>

      <PromoteModal
        open={!!game.pendingPromotion}
        humanColor={game.humanColor}
        onChoose={(piece) => completePromotion(piece)}
      />

      <GameoverModal
        open={gameoverOpen}
        chess={game.chess}
        humanColor={game.humanColor}
        resigned={game.resigned}
        onReview={onReviewGame}
        onNewGame={() => { setGameoverOpen(false); setNewGameOpen(true); }}
      />

      <NewGameModal
        open={newGameOpen}
        midGame={game.chess.history().length > 0 && !game.isGameOver}
        currentDifficulty={game.difficulty}
        currentSide={game.humanColor}
        onCancel={() => setNewGameOpen(false)}
        onStart={startNewGame}
      />
    </>
  );
}
