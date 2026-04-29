import { useCallback, useEffect, useRef } from 'react';
import { STOCKFISH_URL } from '../utils/constants.js';

export function useAnalysisEngine() {
  const engineRef = useRef(null);
  const readyRef = useRef(false);

  useEffect(() => {
    let engine;
    try {
      engine = new Worker(STOCKFISH_URL);
    } catch (err) {
      console.warn('Analysis engine init failed', err);
      readyRef.current = 'failed';
      return;
    }
    engineRef.current = engine;

    let uciOk = false;
    const bootHandler = (ev) => {
      const line = typeof ev.data === 'string' ? ev.data : '';
      if (line === 'uciok') {
        uciOk = true;
        engine.postMessage('setoption name UCI_LimitStrength value false');
        engine.postMessage('setoption name Skill Level value 20');
        engine.postMessage('isready');
      } else if (line === 'readyok' && uciOk) {
        readyRef.current = true;
        engine.removeEventListener('message', bootHandler);
      }
    };
    engine.onerror = () => { readyRef.current = 'failed'; };
    engine.addEventListener('message', bootHandler);
    engine.postMessage('uci');

    return () => {
      try { engine.terminate(); } catch (_) {}
      engineRef.current = null;
      readyRef.current = false;
    };
  }, []);

  const waitReady = useCallback((timeoutMs = 10000) => {
    return new Promise((resolve, reject) => {
      const start = Date.now();
      const tick = () => {
        if (readyRef.current === true || readyRef.current === 'failed') return resolve(readyRef.current);
        if (Date.now() - start > timeoutMs) return reject(new Error('timeout'));
        setTimeout(tick, 50);
      };
      tick();
    });
  }, []);

  const analyzeMultiPv = useCallback((fen, depth, multiPv) => {
    return new Promise((resolve) => {
      const engine = engineRef.current;
      if (!engine) return resolve({ pvLines: [] });
      const pvByIdx = {};
      const handler = (ev) => {
        const line = typeof ev.data === 'string' ? ev.data : '';
        if (!line) return;
        if (line.indexOf('info ') === 0 && line.indexOf(' pv ') !== -1) {
          if (line.indexOf('lowerbound') !== -1 || line.indexOf('upperbound') !== -1) return;
          const depthMatch = /\bdepth (\d+)/.exec(line);
          const mpvMatch = /\bmultipv (\d+)/.exec(line);
          const scoreMatch = /\bscore (cp|mate) (-?\d+)/.exec(line);
          const pvMatch = /\bpv\s+(.+)$/.exec(line);
          if (!depthMatch || !mpvMatch || !scoreMatch || !pvMatch) return;
          const d = parseInt(depthMatch[1], 10);
          const idx = parseInt(mpvMatch[1], 10);
          const pvList = pvMatch[1].trim().split(/\s+/);
          const entry = {
            depth: d,
            cp: scoreMatch[1] === 'cp' ? parseInt(scoreMatch[2], 10) : null,
            mate: scoreMatch[1] === 'mate' ? parseInt(scoreMatch[2], 10) : null,
            move: pvList[0],
            line: pvList,
          };
          const prev = pvByIdx[idx];
          if (!prev || prev.depth <= d) pvByIdx[idx] = entry;
        } else if (line.indexOf('bestmove') === 0) {
          engine.removeEventListener('message', handler);
          const pvLines = [];
          for (let i = 1; i <= multiPv; i++) {
            if (pvByIdx[i]) pvLines.push(pvByIdx[i]);
          }
          resolve({ pvLines });
        }
      };
      engine.addEventListener('message', handler);
      engine.postMessage('setoption name MultiPV value ' + multiPv);
      engine.postMessage('position fen ' + fen);
      engine.postMessage('go depth ' + depth);
    });
  }, []);

  const newGame = useCallback(() => {
    if (engineRef.current && readyRef.current === true) {
      engineRef.current.postMessage('ucinewgame');
    }
  }, []);

  return { waitReady, analyzeMultiPv, newGame };
}
