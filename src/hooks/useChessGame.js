import { useCallback, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';

function createInitialState(humanColor) {
  return {
    selectedSquare: null,
    pendingPromotion: null,
    lastMove: null,
    thinking: false,
    resigned: false,
    moveLog: [],
    previewIdx: null,
    exploration: null, // { baseIdx, lineSans, pos, source: 'line'|'better', altRank }
    humanColor,
  };
}

export function useChessGame({ initialHumanColor = 'w', initialDifficulty = 1200 } = {}) {
  const chessRef = useRef(new Chess());
  const previewChessRef = useRef(null);
  const moveStartTsRef = useRef(Date.now());
  const gameStartTsRef = useRef(Date.now());

  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion(v => v + 1), []);

  const [state, setState] = useState(() => createInitialState(initialHumanColor));
  const [humanColor, setHumanColor] = useState(initialHumanColor);
  const [orientation, setOrientation] = useState(initialHumanColor);
  const [difficulty, setDifficulty] = useState(initialDifficulty);

  const chess = chessRef.current;
  const view = previewChessRef.current || chess;

  const isExploring = state.exploration !== null;
  const isPreviewing = state.previewIdx !== null || isExploring;
  const isGameOver = state.resigned || chess.game_over();

  const setSelectedSquare = useCallback((sq) => {
    setState(s => (s.selectedSquare === sq ? s : { ...s, selectedSquare: sq }));
  }, []);

  const setThinking = useCallback((v) => {
    setState(s => (s.thinking === v ? s : { ...s, thinking: v }));
  }, []);

  const setPendingPromotion = useCallback((p) => {
    setState(s => ({ ...s, pendingPromotion: p }));
  }, []);

  const commitMove = useCallback((mv) => {
    const now = Date.now();
    const entry = {
      san: mv.san,
      color: mv.color,
      from: mv.from,
      to: mv.to,
      promotion: mv.promotion || null,
      timeMs: Math.max(0, now - moveStartTsRef.current),
      cpLoss: null,
      score: null,
    };
    moveStartTsRef.current = now;
    const isCapture = !!(mv.captured || (mv.flags && mv.flags.indexOf('e') !== -1));
    setState(s => ({
      ...s,
      lastMove: { from: mv.from, to: mv.to },
      selectedSquare: null,
      moveLog: [...s.moveLog, entry],
    }));
    bump();
    return { entry, isCapture };
  }, [bump]);

  const attemptMove = useCallback((from, to, promotion) => {
    if (chess.turn() !== humanColor) return { ok: false };
    const moves = chess.moves({ square: from, verbose: true });
    const legal = moves.find(m => m.to === to);
    if (!legal) return { ok: false, error: 'Invalid: ' + from + ' → ' + to };
    if (legal.flags.indexOf('p') !== -1 && !promotion) {
      setPendingPromotion({ from, to });
      setSelectedSquare(null);
      bump();
      return { ok: false, needsPromotion: true };
    }
    const mv = chess.move({ from, to, promotion: promotion || 'q' });
    if (!mv) return { ok: false, error: 'Invalid' };
    const result = commitMove(mv);
    return { ok: true, mv, ...result };
  }, [chess, humanColor, commitMove, setPendingPromotion, setSelectedSquare, bump]);

  const completePromotion = useCallback((piece) => {
    const pending = state.pendingPromotion;
    if (!pending) return { ok: false };
    setPendingPromotion(null);
    return attemptMove(pending.from, pending.to, piece);
  }, [state.pendingPromotion, attemptMove, setPendingPromotion]);

  const applyEngineMove = useCallback((uci) => {
    if (!uci || uci === '(none)') return null;
    const mv = chess.move({
      from: uci.substring(0, 2),
      to: uci.substring(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined,
    });
    if (!mv) return null;
    const result = commitMove(mv);
    return { mv, ...result };
  }, [chess, commitMove]);

  const enterPreview = useCallback((idx) => {
    const sans = chess.history();
    const clamped = Math.max(0, Math.min(sans.length, idx));
    const wasPreviewing = previewChessRef.current !== null;

    if (clamped >= sans.length) {
      previewChessRef.current = null;
      setState(s => (s.previewIdx === null && s.exploration === null
        ? s
        : { ...s, previewIdx: null, exploration: null }));
      bump();
      if (wasPreviewing && clamped > 0) {
        const verb = chess.history({ verbose: true });
        const last = verb[clamped - 1];
        return {
          steppedToLive: true,
          isCapture: !!(last && (last.captured || (last.flags && last.flags.indexOf('e') !== -1))),
        };
      }
      return { steppedToLive: true, isCapture: false };
    }

    const replay = new Chess();
    for (let i = 0; i < clamped; i++) replay.move(sans[i]);
    previewChessRef.current = replay;
    setState(s => ({ ...s, previewIdx: clamped, exploration: null }));
    bump();
    const verb = replay.history({ verbose: true });
    const last = verb[verb.length - 1];
    return {
      steppedToLive: false,
      isCapture: !!(last && (last.captured || (last.flags && last.flags.indexOf('e') !== -1))),
    };
  }, [chess, bump]);

  const exitPreview = useCallback(() => {
    previewChessRef.current = null;
    setState(s => (s.previewIdx === null && s.exploration === null
      ? s
      : { ...s, previewIdx: null, exploration: null }));
    bump();
  }, [bump]);

  // Build a hypothetical chess instance from `baseIdx` real game moves
  // followed by `pos` plies of `lineSans`. Used to explore an engine line
  // ("Line:") or a single alternative ("Better:") without leaving the
  // game's preview state.
  const enterExploration = useCallback(({ baseIdx, lineSans, pos = 1, source, altRank }) => {
    if (!Array.isArray(lineSans) || lineSans.length === 0) return null;
    const clampedPos = Math.max(1, Math.min(lineSans.length, pos));
    const sans = chess.history();
    const replay = new Chess();
    for (let i = 0; i < baseIdx && i < sans.length; i++) replay.move(sans[i]);
    for (let i = 0; i < clampedPos; i++) {
      const r = replay.move(lineSans[i]);
      if (!r) return null;
    }
    previewChessRef.current = replay;
    setState(s => ({
      ...s,
      previewIdx: null,
      selectedSquare: null,
      exploration: { baseIdx, lineSans, pos: clampedPos, source, altRank: altRank ?? null },
    }));
    bump();
    const verb = replay.history({ verbose: true });
    const last = verb[verb.length - 1];
    return {
      isCapture: !!(last && (last.captured || (last.flags && last.flags.indexOf('e') !== -1))),
    };
  }, [chess, bump]);

  const explorationNext = useCallback(() => {
    const ex = state.exploration;
    if (!ex) return null;
    if (ex.pos >= ex.lineSans.length) return null;
    return enterExploration({
      baseIdx: ex.baseIdx, lineSans: ex.lineSans, pos: ex.pos + 1,
      source: ex.source, altRank: ex.altRank,
    });
  }, [state.exploration, enterExploration]);

  const explorationPrev = useCallback(() => {
    const ex = state.exploration;
    if (!ex) return null;
    if (ex.pos <= 1) return null;
    return enterExploration({
      baseIdx: ex.baseIdx, lineSans: ex.lineSans, pos: ex.pos - 1,
      source: ex.source, altRank: ex.altRank,
    });
  }, [state.exploration, enterExploration]);

  const extendExploration = useCallback((extraSans) => {
    if (!Array.isArray(extraSans) || extraSans.length === 0) return false;
    let extended = false;
    setState(s => {
      if (!s.exploration) return s;
      extended = true;
      return {
        ...s,
        exploration: {
          ...s.exploration,
          lineSans: [...s.exploration.lineSans, ...extraSans],
        },
      };
    });
    return extended;
  }, []);

  const previewNext = useCallback(() => {
    if (state.previewIdx === null) return;
    return enterPreview(state.previewIdx + 1);
  }, [state.previewIdx, enterPreview]);

  const previewPrev = useCallback(() => {
    const total = chess.history().length;
    if (state.previewIdx === null) return enterPreview(total - 1);
    if (state.previewIdx === 0) return;
    return enterPreview(state.previewIdx - 1);
  }, [state.previewIdx, chess, enterPreview]);

  const newGame = useCallback(({ humanColor: nextColor, difficulty: nextDiff } = {}) => {
    chessRef.current = new Chess();
    previewChessRef.current = null;
    moveStartTsRef.current = Date.now();
    gameStartTsRef.current = Date.now();
    if (typeof nextDiff === 'number') setDifficulty(nextDiff);
    const color = nextColor || humanColor;
    setHumanColor(color);
    setOrientation(color);
    setState(createInitialState(color));
    bump();
  }, [bump, humanColor]);

  // Replay a saved game into the hook so the same Board / preview / insight
  // components can drive a historical viewer.
  const loadGame = useCallback((data) => {
    if (!data || !Array.isArray(data.moves)) return;
    const ch = new Chess();
    for (const m of data.moves) {
      try { ch.move({ from: m.from, to: m.to, promotion: m.promotion || undefined }); }
      catch (_) { break; }
    }
    chessRef.current = ch;
    previewChessRef.current = null;
    moveStartTsRef.current = Date.now();
    gameStartTsRef.current = data.played_at ? new Date(data.played_at).getTime() : Date.now();
    const color = data.human_color || 'w';
    setHumanColor(color);
    setOrientation(color);
    if (typeof data.difficulty === 'number') setDifficulty(data.difficulty);
    const verbose = ch.history({ verbose: true });
    const last = verbose[verbose.length - 1];
    setState({
      selectedSquare: null,
      pendingPromotion: null,
      lastMove: last ? { from: last.from, to: last.to } : null,
      thinking: false,
      // Resigned games end with result === 'engine' but no checkmate.
      resigned: data.result === 'engine' && !ch.in_checkmate(),
      moveLog: data.moves.map((m) => ({
        san: m.san,
        color: m.color,
        from: m.from,
        to: m.to,
        promotion: m.promotion || null,
        timeMs: Number(m.timeMs) || 0,
        cpLoss: m.cpLoss != null ? Number(m.cpLoss) : null,
        score: m.score != null ? Number(m.score) : null,
        rank: m.rank != null ? Number(m.rank) : null,
      })),
      previewIdx: null,
      humanColor: color,
    });
    bump();
  }, [bump]);

  const undoLast = useCallback(() => {
    if (isPreviewing || state.thinking) return;
    if (!chess.history().length) return;
    chess.undo();
    let popped = 1;
    if (chess.history().length && chess.turn() !== humanColor) {
      chess.undo();
      popped = 2;
    }
    const verbose = chess.history({ verbose: true });
    setState(s => ({
      ...s,
      selectedSquare: null,
      lastMove: verbose.length
        ? { from: verbose[verbose.length - 1].from, to: verbose[verbose.length - 1].to }
        : null,
      moveLog: s.moveLog.slice(0, s.moveLog.length - popped),
    }));
    moveStartTsRef.current = Date.now();
    bump();
  }, [chess, humanColor, isPreviewing, state.thinking, bump]);

  const surrender = useCallback(() => {
    setState(s => ({ ...s, resigned: true }));
    bump();
  }, [bump]);

  const updateAnalysis = useCallback((idx, patch) => {
    setState(s => {
      if (!s.moveLog[idx]) return s;
      const next = s.moveLog.slice();
      next[idx] = { ...next[idx], ...patch };
      return { ...s, moveLog: next };
    });
  }, []);

  const gameResult = useCallback(() => {
    if (state.resigned) {
      return { result: 'engine', winnerColor: humanColor === 'w' ? 'b' : 'w' };
    }
    if (chess.in_checkmate()) {
      const winnerColor = chess.turn() === 'w' ? 'b' : 'w';
      return {
        result: winnerColor === humanColor ? 'human' : 'engine',
        winnerColor,
      };
    }
    return { result: 'draw', winnerColor: null };
  }, [state.resigned, chess, humanColor]);

  return useMemo(() => ({
    chess,
    view,
    version,
    humanColor,
    orientation,
    difficulty,
    setOrientation,
    selectedSquare: state.selectedSquare,
    pendingPromotion: state.pendingPromotion,
    lastMove: state.lastMove,
    thinking: state.thinking,
    resigned: state.resigned,
    moveLog: state.moveLog,
    previewIdx: state.previewIdx,
    exploration: state.exploration,
    isPreviewing,
    isExploring,
    isGameOver,
    gameStartTsRef,
    setSelectedSquare,
    setThinking,
    setPendingPromotion,
    attemptMove,
    completePromotion,
    applyEngineMove,
    enterPreview,
    exitPreview,
    previewNext,
    previewPrev,
    enterExploration,
    explorationNext,
    explorationPrev,
    extendExploration,
    newGame,
    loadGame,
    undoLast,
    surrender,
    updateAnalysis,
    gameResult,
  }), [
    chess, view, version, humanColor, orientation, difficulty, state,
    isPreviewing, isExploring, isGameOver,
    setSelectedSquare, setThinking, setPendingPromotion,
    attemptMove, completePromotion, applyEngineMove,
    enterPreview, exitPreview, previewNext, previewPrev,
    enterExploration, explorationNext, explorationPrev, extendExploration,
    newGame, loadGame, undoLast, surrender, updateAnalysis, gameResult,
  ]);
}
