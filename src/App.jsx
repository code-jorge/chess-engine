import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import TopBar from './components/TopBar.jsx';
import Board from './components/Board.jsx';
import CapturedRow from './components/CapturedRow.jsx';
import MoveInsight from './components/MoveInsight.jsx';
import SidePanel from './components/SidePanel.jsx';
import PromoteModal from './components/PromoteModal.jsx';
import GameoverModal from './components/GameoverModal.jsx';
import HistoryModal from './components/HistoryModal.jsx';
import NewGameModal from './components/NewGameModal.jsx';
import ReviewModal from './components/ReviewModal.jsx';

import { useChessGame } from './hooks/useChessGame.js';
import { useEngine } from './hooks/useEngine.js';
import { useAnalysisEngine } from './hooks/useAnalysisEngine.js';
import { useGameReview } from './hooks/useGameReview.js';
import { useVoice } from './hooks/useVoice.js';
import { useAudio } from './hooks/useAudio.js';
import { useBoardDrag } from './hooks/useBoardDrag.js';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts.js';

import { collectCaptures, materialValue } from './utils/chess.js';
import { LANGUAGES, OPPONENTS } from './utils/constants.js';
import { saveGame } from './api.js';
import { statusText as buildStatusText } from './utils/status.js';

import './styles/tokens.css';
import layout from './components/Layout.module.css';

const ERROR_MS = 2200;

export default function App() {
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

  // ---------- modal / review state ----------
  const [newGameOpen, setNewGameOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [gameoverOpen, setGameoverOpen] = useState(false);
  const [reviewGameId, setReviewGameId] = useState(null);
  const [reviewMode, setReviewMode] = useState(false);
  const [saveStatus, setSaveStatus] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'

  // ---------- voice ----------
  const [lang, setLang] = useState('en-US');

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

  // ---------- engine (opponent) ----------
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

  // ---------- post-move orchestration ----------
  // Save is explicit — only triggered by the Save Game button, never automatic.
  const onSaveGame = useCallback(async () => {
    if (saveStatus === 'saving' || saveStatus === 'saved') return;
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

  // After every state change (move applied, surrender, new game, etc.).
  useEffect(() => {
    if (game.isGameOver) {
      setGameoverOpen(true);
      if (voice.active) voice.toggle();
      return;
    }
    if (!game.isPreviewing && game.chess.turn() !== game.humanColor && !game.thinking && !game.pendingPromotion) {
      game.setThinking(true);
      const id = setTimeout(() => engine.requestMove(), 180);
      return () => clearTimeout(id);
    }
  }, [game.version]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- error overlay (temporary status) ----------
  const [errorText, setErrorText] = useState(null);
  const errorTimerRef = useRef(null);
  function flashError(msg) {
    setErrorText(msg);
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    errorTimerRef.current = setTimeout(() => setErrorText(null), ERROR_MS);
  }
  useEffect(() => () => clearTimeout(errorTimerRef.current), []);

  // ---------- drag-and-drop ----------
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

  // ---------- click-to-move ----------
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

  // ---------- preview navigation (with sound) ----------
  const enterPreview = useCallback((idx) => {
    const r = game.enterPreview(idx);
    if (r && r.isCapture !== undefined) audio.playMoveSound(r.isCapture);
  }, [game, audio]);

  const previewNext = useCallback(() => {
    if (game.previewIdx === null) return;
    enterPreview(game.previewIdx + 1);
  }, [game.previewIdx, enterPreview]);

  const previewPrev = useCallback(() => {
    const total = game.chess.history().length;
    if (game.previewIdx === null) return enterPreview(total - 1);
    if (game.previewIdx === 0) return;
    enterPreview(game.previewIdx - 1);
  }, [game.previewIdx, game.chess, enterPreview]);

  useKeyboardShortcuts({
    isPreviewing: game.isPreviewing,
    onPrev: previewPrev,
    onNext: previewNext,
    onEsc: game.exitPreview,
  });

  // ---------- captured material ----------
  const captured = useMemo(() => collectCaptures(game.view), [game.view, game.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const matDiff = materialValue(captured.w) - materialValue(captured.b); // >0 white ahead

  const bottomOwner = game.orientation;
  const topOwner = game.orientation === 'w' ? 'b' : 'w';
  const bottomDiff = bottomOwner === 'w' ? matDiff : -matDiff;
  const topDiff = -bottomDiff;

  // ---------- new game flow ----------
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

  const onUndo = useCallback(() => {
    game.undoLast();
  }, [game]);

  const onReviewGame = useCallback(() => {
    setGameoverOpen(false);
    setReviewMode(true);
    review.review();
  }, [review]);

  const onPickHistoricalGame = useCallback((id) => {
    setHistoryOpen(false);
    setReviewGameId(id);
    review.cancel();
  }, [review]);

  // ---------- derived UI ----------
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

  const selectedMove = game.previewIdx ? game.moveLog[game.previewIdx - 1] : null;

  const onLangChange = useCallback((next) => {
    setLang(next);
    voice.setStatusText('Language: ' + LANGUAGES[next].name);
  }, [voice]);

  return (
    <>
      <TopBar onNewGame={() => setNewGameOpen(true)} onHistory={() => setHistoryOpen(true)} />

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
            {game.isPreviewing && selectedMove && (
              <MoveInsight move={selectedMove} humanColor={game.humanColor} />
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
            previewIdx={game.previewIdx}
            totalMoves={totalMoves}
            onResume={game.exitPreview}
            reviewStatus={review.status}
            moves={moves}
            moveLog={game.moveLog}
            humanColor={game.humanColor}
            analysisInProgress={review.inProgress}
            onMoveClick={enterPreview}
            reviewMode={reviewMode}
            saveStatus={saveStatus}
            onSaveGame={onSaveGame}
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

      <HistoryModal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        onPickGame={onPickHistoricalGame}
      />

      <ReviewModal
        open={reviewGameId != null}
        gameId={reviewGameId}
        onClose={() => setReviewGameId(null)}
      />
    </>
  );
}
