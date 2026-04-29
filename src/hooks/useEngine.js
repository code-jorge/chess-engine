import { useEffect, useRef } from 'react';
import { STOCKFISH_URL } from '../utils/constants.js';

function configureEngine(engine, difficulty) {
  if (!engine) return;
  if (difficulty >= 1400) {
    engine.postMessage('setoption name UCI_LimitStrength value true');
    engine.postMessage('setoption name UCI_Elo value ' + difficulty);
    engine.postMessage('setoption name Skill Level value 20');
  } else {
    engine.postMessage('setoption name UCI_LimitStrength value false');
    const skillMap = { 800:0, 900:0, 1000:2, 1100:3, 1200:5, 1300:7 };
    engine.postMessage('setoption name Skill Level value ' + (skillMap[difficulty] ?? 5));
  }
}

function engineMovetime(difficulty) {
  if (difficulty >= 1400) return Math.min(250 + (difficulty - 1400) * 70, 1600);
  const timeMap = { 800:30, 900:50, 1000:80, 1100:100, 1200:150, 1300:220 };
  return timeMap[difficulty] || 150;
}

function pickFallbackMove(chess) {
  const moves = chess.moves({ verbose: true });
  if (!moves.length) return null;
  const captures = moves.filter(m => m.captured);
  const checks = moves.filter(m => m.san && m.san.indexOf('+') !== -1);
  const pool = captures.length ? captures : (checks.length ? checks : moves);
  return pool[Math.floor(Math.random() * pool.length)];
}

export function useEngine({ chess, humanColor, difficulty, isGameOver, onBestMove, onFallback }) {
  const engineRef = useRef(null);
  const readyRef = useRef(false);
  const failedRef = useRef(false);

  // Stable callback refs so worker handlers see fresh closures.
  const onBestRef = useRef(onBestMove);
  const onFallRef = useRef(onFallback);
  const chessRef = useRef(chess);
  const humanColorRef = useRef(humanColor);
  const difficultyRef = useRef(difficulty);
  const gameOverRef = useRef(isGameOver);
  useEffect(() => { onBestRef.current = onBestMove; }, [onBestMove]);
  useEffect(() => { onFallRef.current = onFallback; }, [onFallback]);
  useEffect(() => { chessRef.current = chess; }, [chess]);
  useEffect(() => { humanColorRef.current = humanColor; }, [humanColor]);
  useEffect(() => { difficultyRef.current = difficulty; }, [difficulty]);
  useEffect(() => { gameOverRef.current = isGameOver; }, [isGameOver]);

  useEffect(() => {
    let engine;
    try {
      engine = new Worker(STOCKFISH_URL);
    } catch (err) {
      console.warn('Engine init failed, using fallback', err);
      failedRef.current = true;
      return;
    }
    engineRef.current = engine;

    let gotUciOk = false;
    const bootTimeout = setTimeout(() => {
      if (!gotUciOk) {
        console.warn('Engine boot timed out, using fallback');
        failedRef.current = true;
        try { engine.terminate(); } catch (_) {}
        engineRef.current = null;
        const ch = chessRef.current;
        if (!gameOverRef.current && !ch.game_over() && ch.turn() !== humanColorRef.current) {
          maybeFallback();
        }
      }
    }, 8000);

    engine.onerror = () => {
      if (!gotUciOk) {
        failedRef.current = true;
        clearTimeout(bootTimeout);
        const ch = chessRef.current;
        if (!gameOverRef.current && !ch.game_over() && ch.turn() !== humanColorRef.current) {
          maybeFallback();
        }
      }
    };

    engine.onmessage = (ev) => {
      const line = typeof ev.data === 'string' ? ev.data : '';
      if (!line) return;
      if (line === 'uciok') {
        gotUciOk = true;
        clearTimeout(bootTimeout);
        engine.postMessage('isready');
      } else if (line === 'readyok') {
        readyRef.current = true;
        const ch = chessRef.current;
        if (!gameOverRef.current && !ch.game_over() && ch.turn() !== humanColorRef.current) {
          requestMove();
        }
      } else if (line.indexOf('bestmove') === 0) {
        const parts = line.split(/\s+/);
        const best = parts[1];
        if (best && best !== '(none)') onBestRef.current?.(best);
        else onBestRef.current?.(null);
      }
    };

    engine.postMessage('uci');

    return () => {
      clearTimeout(bootTimeout);
      try { engine.terminate(); } catch (_) {}
      engineRef.current = null;
      readyRef.current = false;
      failedRef.current = false;
    };
  }, []);

  function maybeFallback() {
    setTimeout(() => {
      const ch = chessRef.current;
      if (gameOverRef.current || ch.game_over()) return;
      const pick = pickFallbackMove(ch);
      if (!pick) return;
      const uci = pick.from + pick.to + (pick.promotion || '');
      onFallRef.current?.(uci);
    }, 350);
  }

  function requestMove() {
    const engine = engineRef.current;
    const ch = chessRef.current;
    if (gameOverRef.current || ch.game_over()) return;
    if (ch.turn() === humanColorRef.current) return;
    if (!engine || failedRef.current) {
      maybeFallback();
      return;
    }
    if (!readyRef.current) return;
    configureEngine(engine, difficultyRef.current);
    engine.postMessage('position fen ' + ch.fen());
    engine.postMessage('go movetime ' + engineMovetime(difficultyRef.current));
  }

  function notifyNewGame() {
    const engine = engineRef.current;
    if (engine && !failedRef.current) engine.postMessage('ucinewgame');
  }

  return { requestMove, notifyNewGame };
}
