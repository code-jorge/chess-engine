import { Chess } from 'chess.js';
import { saveGame, fetchGame } from './api.js';
import { setupHistory } from './history-ui.js';

// Served from /public/stockfish by Vite. The .wasm sibling must live at the
// same path so the worker's emscripten loader can find it relative to itself.
const STOCKFISH_URL = '/stockfish/stockfish.js';

export function setupChessApp() {
  'use strict';

  const PIECE_UNICODE = {
    p: '\u265F', n: '\u265E', b: '\u265D',
    r: '\u265C', q: '\u265B', k: '\u265A'
  };

  const LANGUAGES = {
    'en-US': {
      name: 'English (US)',
      digits: { one:'1', two:'2', three:'3', four:'4', five:'5', six:'6', seven:'7', eight:'8',
                to:'2', too:'2', tree:'3', for:'4', fore:'4', ate:'8' },
      letters: { alpha:'a', bravo:'b', charlie:'c', delta:'d', echo:'e', foxtrot:'f', fox:'f',
                 golf:'g', hotel:'h' },
      promote: { queen:'q', rook:'r', bishop:'b', knight:'n', night:'n', horse:'n' },
      msgListening: 'Listening…',
      msgInvalid:   'Invalid move: ',
      msgHeard:     'Heard: ',
      msgNoMove:    "Couldn't parse move.",
      msgPromptPromote: 'Say queen, rook, bishop, or knight.'
    },
    'es-ES': {
      name: 'Español',
      digits: { uno:'1', dos:'2', tres:'3', cuatro:'4', cinco:'5', seis:'6', siete:'7', ocho:'8' },
      letters: {},
      promote: { dama:'q', reina:'q', torre:'r', alfil:'b', caballo:'n' },
      msgListening: 'Escuchando…',
      msgInvalid:   'Jugada inválida: ',
      msgHeard:     'Escuché: ',
      msgNoMove:    'No entendí la jugada.',
      msgPromptPromote: 'Di dama, torre, alfil o caballo.'
    },
    'fr-FR': {
      name: 'Français',
      digits: { un:'1', deux:'2', trois:'3', quatre:'4', cinq:'5', six:'6', sept:'7', huit:'8' },
      letters: {},
      promote: { dame:'q', reine:'q', tour:'r', fou:'b', cavalier:'n' },
      msgListening: 'Écoute…',
      msgInvalid:   'Coup invalide : ',
      msgHeard:     'Entendu : ',
      msgNoMove:    "Je n'ai pas compris le coup.",
      msgPromptPromote: 'Dites dame, tour, fou ou cavalier.'
    },
    'de-DE': {
      name: 'Deutsch',
      digits: { eins:'1', zwei:'2', drei:'3', vier:'4', fuenf:'5', sechs:'6', sieben:'7', acht:'8' },
      letters: {},
      promote: { dame:'q', koenigin:'q', turm:'r', laeufer:'b', springer:'n', pferd:'n' },
      msgListening: 'Höre zu…',
      msgInvalid:   'Ungültiger Zug: ',
      msgHeard:     'Gehört: ',
      msgNoMove:    'Zug nicht verstanden.',
      msgPromptPromote: 'Sage Dame, Turm, Läufer oder Springer.'
    },
    'it-IT': {
      name: 'Italiano',
      digits: { uno:'1', due:'2', tre:'3', quattro:'4', cinque:'5', sei:'6', sette:'7', otto:'8' },
      letters: {},
      promote: { donna:'q', regina:'q', torre:'r', alfiere:'b', cavallo:'n' },
      msgListening: 'Ascolto…',
      msgInvalid:   'Mossa non valida: ',
      msgHeard:     'Sentito: ',
      msgNoMove:    'Non ho capito la mossa.',
      msgPromptPromote: 'Di\' donna, torre, alfiere o cavallo.'
    },
    'pt-BR': {
      name: 'Português',
      digits: { um:'1', dois:'2', tres:'3', quatro:'4', cinco:'5', seis:'6', sete:'7', oito:'8' },
      letters: {},
      promote: { dama:'q', rainha:'q', torre:'r', bispo:'b', cavalo:'n' },
      msgListening: 'Ouvindo…',
      msgInvalid:   'Jogada inválida: ',
      msgHeard:     'Ouvi: ',
      msgNoMove:    'Não entendi a jogada.',
      msgPromptPromote: 'Diga dama, torre, bispo ou cavalo.'
    }
  };

  const chess = new Chess();
  let humanColor = 'w';
  let orientation = 'w';
  let selectedSquare = null;
  let pendingPromotion = null;
  let lastMove = null;
  let difficulty = 1200;
  let currentLang = 'en-US';
  let recognition = null;
  let listening = false;
  let engine = null;
  let engineReady = false;
  let engineFailed = false;
  let thinking = false;

  // Game log + timing (persisted to Netlify DB on game over)
  let gameStartTs = Date.now();
  let moveStartTs = Date.now();
  let moveLog = [];
  let savedGameId = null;
  let saveInFlight = null;

  let resigned = false;
  let voiceMode = false;

  // Move-preview (rewind/forward) state. `previewIdx` is the number of moves
  // applied from start; null means live game. `previewChess` is a parallel
  // Chess instance at that state.
  let previewIdx = null;
  let previewChess = null;

  const PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 };

  function isGameOver() {
    return resigned || chess.game_over();
  }
  function isPreviewing() { return previewIdx !== null; }
  function viewChess() { return previewChess || chess; }

  let dragState = null;
  function eatNextClick() {
    const handler = (ev) => {
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      window.removeEventListener('click', handler, true);
    };
    window.addEventListener('click', handler, true);
    setTimeout(() => window.removeEventListener('click', handler, true), 450);
  }

  let audioCtx = null;
  function unlockAudio() {
    if (!audioCtx) {
      try {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return;
        audioCtx = new Ctor();
      } catch (_) { return; }
    }
    if (audioCtx.state === 'suspended') {
      try { audioCtx.resume(); } catch (_) {}
    }
  }
  function playMoveSound(isCapture) {
    if (!audioCtx) return;
    try {
      const t = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      const f0 = isCapture ? 520 : 880;
      const f1 = isCapture ? 70  : 150;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + 0.06);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(isCapture ? 0.45 : 0.35, t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + 0.12);
      const osc2 = audioCtx.createOscillator();
      const g2 = audioCtx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(f0 * 1.6, t);
      osc2.frequency.exponentialRampToValueAtTime(f1 * 1.2, t + 0.05);
      g2.gain.setValueAtTime(0, t);
      g2.gain.linearRampToValueAtTime(0.12, t + 0.002);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc2.connect(g2);
      g2.connect(audioCtx.destination);
      osc2.start(t);
      osc2.stop(t + 0.1);
    } catch (_) {}
  }

  const boardEl = document.getElementById('board');
  const statusEl = document.getElementById('status');
  const historyEl = document.getElementById('history');
  const voiceStatusEl = document.getElementById('voice-status');
  const voiceBtn = document.getElementById('voice');
  const promoteModal = document.getElementById('promote-modal');
  const promoteChoices = document.getElementById('promote-choices');
  const gameoverModal = document.getElementById('gameover-modal');
  const gameoverTitle = document.getElementById('gameover-title');
  const gameoverText = document.getElementById('gameover-text');
  const gameoverReviewBtn = document.getElementById('gameover-review');
  const reviewModal = document.getElementById('review-modal');
  const reviewList = document.getElementById('review-list');
  const reviewStatus = document.getElementById('review-status');
  const reviewSummary = document.getElementById('review-summary');
  const reviewCloseBtn = document.getElementById('review-close');
  const capturedTopPieces = document.getElementById('captured-top-pieces');
  const capturedBottomPieces = document.getElementById('captured-bottom-pieces');
  const materialAdvTop = document.getElementById('material-adv-top');
  const materialAdvBottom = document.getElementById('material-adv-bottom');
  const reviewStatusPaneEl = document.getElementById('review-status-pane');
  const reviewSummaryPaneEl = document.getElementById('review-summary-pane');
  const moveInsightEl = document.getElementById('move-insight');
  const modalMoveInsightEl = document.getElementById('modal-move-insight');
  const previewBanner = document.getElementById('preview-banner');
  const previewPosEl = document.getElementById('preview-pos');
  const previewResumeBtn = document.getElementById('preview-resume');

  function initEngine() {
    try {
      engine = new Worker(STOCKFISH_URL);
    } catch (err) {
      console.warn('Engine init failed, using fallback', err);
      engineFailed = true;
      return;
    }
    let gotUciOk = false;
    const bootTimeout = setTimeout(() => {
      if (!gotUciOk) {
        console.warn('Engine boot timed out, using fallback');
        engineFailed = true;
        try { engine.terminate(); } catch (_) {}
        engine = null;
        if (!chess.game_over() && chess.turn() !== humanColor) playFallbackMove();
      }
    }, 8000);

    engine.onerror = (e) => {
      console.warn('Engine error', e);
      if (!gotUciOk) {
        engineFailed = true;
        clearTimeout(bootTimeout);
        if (!chess.game_over() && chess.turn() !== humanColor) playFallbackMove();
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
        engineReady = true;
        if (!chess.game_over() && chess.turn() !== humanColor) requestEngineMove();
      } else if (line.indexOf('bestmove') === 0) {
        const parts = line.split(/\s+/);
        const best = parts[1];
        thinking = false;
        if (resigned) { updateStatus(); return; }
        if (best && best !== '(none)') {
          const from = best.substring(0, 2);
          const to = best.substring(2, 4);
          const promo = best.length > 4 ? best[4] : undefined;
          const mv = chess.move({ from: from, to: to, promotion: promo });
          if (mv) {
            lastMove = { from: mv.from, to: mv.to };
            afterMove();
          }
        } else {
          updateStatus();
        }
      }
    };
    engine.postMessage('uci');
  }

  function configureEngine() {
    if (!engine || engineFailed) return;
    if (difficulty >= 1400) {
      engine.postMessage('setoption name UCI_LimitStrength value true');
      engine.postMessage('setoption name UCI_Elo value ' + difficulty);
      engine.postMessage('setoption name Skill Level value 20');
    } else {
      engine.postMessage('setoption name UCI_LimitStrength value false');
      const skillMap = { 800:0, 900:0, 1000:2, 1100:3, 1200:5, 1300:7 };
      engine.postMessage('setoption name Skill Level value ' + (skillMap[difficulty] !== undefined ? skillMap[difficulty] : 5));
    }
  }

  function engineMovetime() {
    if (difficulty >= 1400) return Math.min(250 + (difficulty - 1400) * 70, 1600);
    const timeMap = { 800:30, 900:50, 1000:80, 1100:100, 1200:150, 1300:220 };
    return timeMap[difficulty] || 150;
  }

  function requestEngineMove() {
    if (chess.game_over()) return;
    if (chess.turn() === humanColor) return;
    if (thinking) return;

    if (!engine || engineFailed) {
      playFallbackMove();
      return;
    }
    if (!engineReady) return;

    thinking = true;
    updateStatus();
    configureEngine();
    engine.postMessage('position fen ' + chess.fen());
    engine.postMessage('go movetime ' + engineMovetime());
  }

  function playFallbackMove() {
    if (chess.game_over()) return;
    thinking = true;
    updateStatus();
    setTimeout(() => {
      const moves = chess.moves({ verbose: true });
      if (!moves.length) { thinking = false; updateStatus(); return; }
      const captures = moves.filter(m => m.captured);
      const checks = moves.filter(m => m.san && m.san.indexOf('+') !== -1);
      const pool = captures.length ? captures : (checks.length ? checks : moves);
      const pick = pool[Math.floor(Math.random() * pool.length)];
      const mv = chess.move({ from: pick.from, to: pick.to, promotion: pick.promotion || 'q' });
      thinking = false;
      if (mv) {
        lastMove = { from: mv.from, to: mv.to };
        afterMove();
      }
    }, 350);
  }

  function render() {
    const view = viewChess();
    boardEl.innerHTML = '';
    const files = ['a','b','c','d','e','f','g','h'];
    const ranks = [8,7,6,5,4,3,2,1];
    const fileOrder = orientation === 'w' ? files : files.slice().reverse();
    const rankOrder = orientation === 'w' ? ranks : ranks.slice().reverse();

    const checkSquare = view.in_check() ? findKing(view, view.turn()) : null;
    let legalTargets = [];
    let captureTargets = [];
    // In preview mode, hide selection affordances — it's a view-only board.
    if (selectedSquare && !isPreviewing()) {
      const verb = chess.moves({ square: selectedSquare, verbose: true });
      legalTargets = verb.map(m => m.to);
      captureTargets = verb.filter(m => m.captured || m.flags.indexOf('e') !== -1).map(m => m.to);
    }

    // Resolve the "last move" highlight from whichever timeline we're showing.
    let highlightLast = lastMove;
    if (isPreviewing()) {
      const verb = view.history({ verbose: true });
      highlightLast = verb.length
        ? { from: verb[verb.length - 1].from, to: verb[verb.length - 1].to }
        : null;
    }

    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const file = fileOrder[f];
        const rank = rankOrder[r];
        const sq = file + rank;
        const isLight = ((files.indexOf(file) + rank) % 2) === 0;
        const div = document.createElement('div');
        div.className = 'square ' + (isLight ? 'light' : 'dark');
        div.dataset.square = sq;
        if (!isPreviewing() && sq === selectedSquare) div.classList.add('selected');
        if (highlightLast && (sq === highlightLast.from || sq === highlightLast.to)) div.classList.add('lastmove');
        if (sq === checkSquare) div.classList.add('check');
        if (legalTargets.indexOf(sq) !== -1) {
          if (captureTargets.indexOf(sq) !== -1) div.classList.add('capture-target');
          else div.classList.add('move-target');
        }

        if (r === 7) {
          const lbl = document.createElement('span');
          lbl.className = 'label file';
          lbl.textContent = file;
          div.appendChild(lbl);
        }
        if (f === 0) {
          const lbl = document.createElement('span');
          lbl.className = 'label rank';
          lbl.textContent = rank;
          div.appendChild(lbl);
        }

        const piece = view.get(sq);
        if (piece) {
          const span = document.createElement('span');
          span.className = 'piece ' + (piece.color === 'w' ? 'white' : 'black');
          span.textContent = PIECE_UNICODE[piece.type];
          div.appendChild(span);
        }

        boardEl.appendChild(div);
      }
    }
    updateStatus();
    renderHistory();
    renderCaptured();
    renderPreviewBanner();
    renderSelectedMoveInsight();
    surrenderBtn.disabled = isGameOver() || chess.history().length === 0 || isPreviewing();
  }

  // Captures + material balance derived from move history.
  // capturedBy.w = pieces white has taken (black pieces); capturedBy.b = white pieces taken by black.
  function collectCaptures() {
    const capturedBy = { w: [], b: [] };
    const hist = viewChess().history({ verbose: true });
    for (const mv of hist) {
      if (mv.captured) capturedBy[mv.color].push(mv.captured);
    }
    return capturedBy;
  }
  function materialValue(pieces) {
    let s = 0;
    for (const p of pieces) s += PIECE_VALUE[p] || 0;
    return s;
  }
  // Standard chess-GUI ordering: queens first, then rooks, bishops, knights, pawns.
  const CAPTURED_ORDER = ['q','r','b','n','p'];
  function renderCapturedInto(el, pieces, ownerColor) {
    el.innerHTML = '';
    const sorted = pieces.slice().sort(
      (a, b) => CAPTURED_ORDER.indexOf(a) - CAPTURED_ORDER.indexOf(b)
    );
    // `pieces` contains pieces of the opposite color from `ownerColor`
    // (e.g. capturedBy.w contains black pieces).
    const pieceColor = ownerColor === 'w' ? 'black' : 'white';
    for (const p of sorted) {
      const span = document.createElement('span');
      span.className = 'cp-piece ' + pieceColor;
      span.textContent = PIECE_UNICODE[p];
      el.appendChild(span);
    }
  }
  function renderCaptured() {
    const capturedBy = collectCaptures();
    const whiteMaterial = materialValue(capturedBy.w);
    const blackMaterial = materialValue(capturedBy.b);
    const diff = whiteMaterial - blackMaterial; // >0 white ahead

    // Bottom row = orientation player; top row = opposite.
    const bottomOwner = orientation;
    const topOwner = orientation === 'w' ? 'b' : 'w';
    renderCapturedInto(capturedBottomPieces, capturedBy[bottomOwner], bottomOwner);
    renderCapturedInto(capturedTopPieces, capturedBy[topOwner], topOwner);

    const bottomDiff = bottomOwner === 'w' ? diff : -diff;
    const topDiff = -bottomDiff;
    const fmt = (n) => (n > 0 ? '+' + n : '');
    materialAdvBottom.textContent = fmt(bottomDiff);
    materialAdvTop.textContent = fmt(topDiff);
    materialAdvBottom.classList.toggle('shown', bottomDiff > 0);
    materialAdvTop.classList.toggle('shown', topDiff > 0);
  }

  function findKing(ch, color) {
    const board = ch.board();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const p = board[r][f];
        if (p && p.type === 'k' && p.color === color) {
          return 'abcdefgh'[f] + (8 - r);
        }
      }
    }
    return null;
  }

  // ---------- PREVIEW (rewind / step forward) ----------
  function enterPreview(idx) {
    const sans = chess.history();
    const clamped = Math.max(0, Math.min(sans.length, idx));

    // Stepping onto the latest move means we're back to live play — skip
    // the preview-at-end limbo. Play the move sound only when we're
    // actually stepping (i.e. leaving preview), not when a click on the
    // current move lands on the already-live state.
    if (clamped >= sans.length) {
      if (isPreviewing() && clamped > 0) {
        const verb = chess.history({ verbose: true });
        const last = verb[clamped - 1];
        const isCap = !!(last.captured || (last.flags && last.flags.indexOf('e') !== -1));
        playMoveSound(isCap);
      }
      exitPreview();
      return;
    }

    const replay = new Chess();
    for (let i = 0; i < clamped; i++) replay.move(sans[i]);
    previewChess = replay;
    previewIdx = clamped;
    const verb = replay.history({ verbose: true });
    if (verb.length) {
      const last = verb[verb.length - 1];
      const isCap = !!(last.captured || (last.flags && last.flags.indexOf('e') !== -1));
      playMoveSound(isCap);
    }
    render();
  }
  function exitPreview() {
    previewIdx = null;
    previewChess = null;
    selectedSquare = null;
    render();
  }
  function previewNext() {
    if (previewIdx === null) return;
    enterPreview(previewIdx + 1);
  }
  function previewPrev() {
    const total = chess.history().length;
    if (total === 0) return;
    if (previewIdx === null) { enterPreview(total - 1); return; }
    if (previewIdx === 0) return;
    enterPreview(previewIdx - 1);
  }

  function onSquareClick(sq) {
    if (isPreviewing()) return;
    if (pendingPromotion) return;
    if (thinking) return;
    if (chess.turn() !== humanColor) return;
    if (chess.game_over()) return;

    const piece = chess.get(sq);
    if (selectedSquare === null) {
      if (piece && piece.color === humanColor) {
        selectedSquare = sq;
        render();
      }
      return;
    }
    if (sq === selectedSquare) {
      selectedSquare = null;
      render();
      return;
    }
    if (piece && piece.color === humanColor) {
      selectedSquare = sq;
      render();
      return;
    }
    attemptMove(selectedSquare, sq);
  }

  function onBoardPointerDown(e) {
    if (isPreviewing()) return;
    if (pendingPromotion || thinking || chess.game_over()) return;
    if (chess.turn() !== humanColor) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const sqEl = e.target.closest ? e.target.closest('.square') : null;
    if (!sqEl) return;
    const square = sqEl.dataset.square;
    const piece = chess.get(square);
    if (!piece || piece.color !== humanColor) return;

    unlockAudio();
    startDrag(square, e);
  }

  function startDrag(square, e) {
    selectedSquare = square;
    render();

    const sqEl = boardEl.querySelector('[data-square="' + square + '"]');
    if (!sqEl) return;
    const pieceSpan = sqEl.querySelector('.piece');
    if (!pieceSpan) return;

    const rect = sqEl.getBoundingClientRect();
    const pieceRect = pieceSpan.getBoundingClientRect();

    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    ghost.style.width = rect.width + 'px';
    ghost.style.height = rect.height + 'px';
    const clone = document.createElement('span');
    clone.className = pieceSpan.className;
    clone.textContent = pieceSpan.textContent;
    clone.style.fontSize = (pieceRect.height || rect.width * 0.82) + 'px';
    ghost.appendChild(clone);
    document.body.appendChild(ghost);

    pieceSpan.style.visibility = 'hidden';
    document.body.classList.add('dragging');

    dragState = {
      from: square,
      ghost: ghost,
      pieceSpan: pieceSpan,
      width: rect.width,
      height: rect.height,
      startX: e.clientX,
      startY: e.clientY,
      pointerId: e.pointerId,
      moved: false,
      hoverSq: null
    };

    moveGhost(e.clientX, e.clientY);

    document.addEventListener('pointermove', onDragMove);
    document.addEventListener('pointerup', onDragEnd);
    document.addEventListener('pointercancel', onDragCancel);
  }

  function moveGhost(x, y) {
    if (!dragState) return;
    dragState.ghost.style.left = (x - dragState.width / 2) + 'px';
    dragState.ghost.style.top  = (y - dragState.height / 2) + 'px';
  }

  function updateHoverHighlight(x, y) {
    if (!dragState) return;
    const el = document.elementFromPoint(x, y);
    const sq = el && el.closest ? el.closest('.square') : null;
    const newTarget = sq && boardEl.contains(sq) ? sq.dataset.square : null;
    if (newTarget === dragState.hoverSq) return;
    if (dragState.hoverSq) {
      const prev = boardEl.querySelector('[data-square="' + dragState.hoverSq + '"]');
      if (prev) prev.classList.remove('drag-over');
    }
    if (newTarget && newTarget !== dragState.from) {
      const cur = boardEl.querySelector('[data-square="' + newTarget + '"]');
      if (cur) cur.classList.add('drag-over');
    }
    dragState.hoverSq = newTarget;
  }

  function onDragMove(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (!dragState.moved && (dx * dx + dy * dy) > 16) dragState.moved = true;
    moveGhost(e.clientX, e.clientY);
    updateHoverHighlight(e.clientX, e.clientY);
  }

  function cleanupDrag(state) {
    document.removeEventListener('pointermove', onDragMove);
    document.removeEventListener('pointerup', onDragEnd);
    document.removeEventListener('pointercancel', onDragCancel);
    document.body.classList.remove('dragging');
    if (state) {
      if (state.pieceSpan) state.pieceSpan.style.visibility = '';
      if (state.ghost && state.ghost.parentNode) state.ghost.parentNode.removeChild(state.ghost);
    }
  }

  function onDragEnd(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const state = dragState;
    dragState = null;
    cleanupDrag(state);

    if (!state.moved) {
      eatNextClick();
      return;
    }

    eatNextClick();

    const el = document.elementFromPoint(e.clientX, e.clientY);
    const sq = el && el.closest ? el.closest('.square') : null;
    if (!sq || !boardEl.contains(sq)) {
      selectedSquare = null;
      render();
      return;
    }
    const target = sq.dataset.square;
    if (target === state.from) {
      render();
      return;
    }
    attemptMove(state.from, target);
  }

  function onDragCancel(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const state = dragState;
    dragState = null;
    cleanupDrag(state);
    selectedSquare = null;
    render();
  }

  function attemptMove(from, to, promotion) {
    if (chess.turn() !== humanColor) return false;
    const moves = chess.moves({ square: from, verbose: true });
    const legal = moves.find(m => m.to === to);
    if (!legal) {
      showError('Invalid: ' + from + ' → ' + to);
      return false;
    }
    if (legal.flags.indexOf('p') !== -1 && !promotion) {
      pendingPromotion = { from: from, to: to };
      selectedSquare = null;
      render();
      showPromotionModal();
      return false;
    }
    const mv = chess.move({ from: from, to: to, promotion: promotion || 'q' });
    if (!mv) {
      showError('Invalid: ' + from + ' → ' + to);
      return false;
    }
    lastMove = { from: mv.from, to: mv.to };
    selectedSquare = null;
    afterMove();
    return true;
  }

  function afterMove() {
    const now = Date.now();
    const hist = chess.history({ verbose: true });
    const last = hist[hist.length - 1];
    const isCapture = !!(last && (last.captured || (last.flags && last.flags.indexOf('e') !== -1)));

    if (last) {
      moveLog.push({
        san: last.san,
        color: last.color,
        from: last.from,
        to: last.to,
        promotion: last.promotion || null,
        timeMs: Math.max(0, now - moveStartTs),
        cpLoss: null,
        score: null,
      });
    }
    moveStartTs = now;

    playMoveSound(isCapture);
    render();
    if (chess.game_over()) {
      showGameOver();
      persistGame();
      return;
    }
    if (chess.turn() !== humanColor) {
      setTimeout(requestEngineMove, 180);
    }
  }

  function showPromotionModal() {
    const pieces = ['q','r','b','n'];
    promoteChoices.innerHTML = '';
    pieces.forEach(p => {
      const btn = document.createElement('button');
      btn.className = humanColor === 'w' ? 'w' : 'b';
      btn.textContent = PIECE_UNICODE[p];
      btn.addEventListener('click', () => completePromotion(p));
      promoteChoices.appendChild(btn);
    });
    promoteModal.classList.add('show');
  }
  function completePromotion(piece) {
    if (!pendingPromotion) return;
    const { from, to } = pendingPromotion;
    pendingPromotion = null;
    promoteModal.classList.remove('show');
    attemptMove(from, to, piece);
  }

  let errorTimeout = null;
  function showError(msg) {
    statusEl.textContent = msg;
    statusEl.classList.add('error');
    if (errorTimeout) clearTimeout(errorTimeout);
    errorTimeout = setTimeout(() => { statusEl.classList.remove('error'); updateStatus(); }, 2200);
  }
  function updateStatus() {
    if (statusEl.classList.contains('error')) return;
    const view = viewChess();
    // In preview, show the status of the previewed position (no checkmate/
    // resign banners unless they actually apply at that FEN).
    if (!isPreviewing() && resigned) {
      statusEl.textContent = 'Resigned — ' + (humanColor === 'w' ? 'Black' : 'White') + ' wins';
      return;
    }
    if (view.in_checkmate()) {
      statusEl.textContent = 'Checkmate — ' + (view.turn() === 'w' ? 'Black' : 'White') + ' wins';
    } else if (view.in_stalemate()) {
      statusEl.textContent = 'Stalemate';
    } else if (view.in_threefold_repetition()) {
      statusEl.textContent = 'Draw (repetition)';
    } else if (view.insufficient_material()) {
      statusEl.textContent = 'Draw (insufficient material)';
    } else if (view.in_draw()) {
      statusEl.textContent = 'Draw (50-move rule)';
    } else {
      const who = view.turn() === 'w' ? 'White' : 'Black';
      let txt = who + ' to move';
      if (view.in_check()) txt += ' — check';
      if (!isPreviewing() && thinking) txt += ' — thinking…';
      statusEl.textContent = txt;
    }
  }
  function buildMoveCell(san, idx) {
    const cell = document.createElement('div');
    cell.className = 'move';
    if (!san) return cell;
    const sanEl = document.createElement('span');
    sanEl.className = 'move-san';
    sanEl.textContent = san;
    cell.appendChild(sanEl);

    const m = moveLog[idx - 1];
    if (m && m.color === humanColor) {
      const badge = document.createElement('span');
      if (m.score != null) {
        const score = Number(m.score);
        badge.className = 'score ' + scoreClass(score);
        badge.textContent = score.toFixed(1);
        badge.title = 'rank ' + m.rank + ' · cp loss ' + Math.round(m.cpLoss);
      } else if (analysisInProgress) {
        badge.className = 'score pending';
        badge.textContent = '…';
      }
      if (badge.className) cell.appendChild(badge);
    }

    cell.dataset.idx = String(idx);
    if (previewIdx === idx) cell.classList.add('active');
    cell.addEventListener('click', () => enterPreview(idx));
    return cell;
  }

  function renderHistory() {
    const h = chess.history();
    historyEl.innerHTML = '';
    for (let i = 0; i < h.length; i += 2) {
      const num = document.createElement('div');
      num.className = 'num';
      num.textContent = (i / 2 + 1) + '.';
      historyEl.appendChild(num);
      historyEl.appendChild(buildMoveCell(h[i], i + 1));
      historyEl.appendChild(buildMoveCell(h[i + 1], i + 2));
    }
    if (previewIdx === null) {
      historyEl.scrollTop = historyEl.scrollHeight;
    }
  }

  function renderPreviewBanner() {
    if (!isPreviewing()) {
      previewBanner.classList.add('hidden');
      return;
    }
    previewBanner.classList.remove('hidden');
    previewPosEl.textContent = previewIdx + ' / ' + chess.history().length;
  }

  function renderSelectedMoveInsight() {
    if (!moveInsightEl) return;
    if (previewIdx === null || previewIdx === 0) {
      moveInsightEl.classList.add('hidden');
      moveInsightEl.innerHTML = '';
      return;
    }
    const m = moveLog[previewIdx - 1];
    renderMoveInsightInto(moveInsightEl, m);
  }

  function renderMoveInsightInto(container, m) {
    if (!container) return;
    container.innerHTML = '';
    if (!m) {
      container.classList.add('hidden');
      return;
    }
    if (m.color !== humanColor || m.score == null) {
      container.classList.add('hidden');
      return;
    }

    const score = Number(m.score);
    const rank = m.rank ?? null;

    const head = document.createElement('div');
    head.className = 'mi-head';
    const sanEl = document.createElement('span');
    sanEl.className = 'mi-san';
    sanEl.textContent = m.san;
    head.appendChild(sanEl);
    const scoreEl = document.createElement('span');
    scoreEl.className = 'score ' + scoreClass(score);
    scoreEl.textContent = score.toFixed(1);
    head.appendChild(scoreEl);
    if (rank != null) {
      const meta = document.createElement('span');
      meta.className = 'mi-meta';
      meta.textContent = 'rank ' + rank + ' · cp loss ' + Math.round(Number(m.cpLoss) || 0);
      head.appendChild(meta);
    }
    container.appendChild(head);

    const stronger = (m.alternatives || []).filter(
      (a) => rank == null ? false : Number(a.rank) < rank
    );
    if (stronger.length) {
      const altRow = document.createElement('div');
      altRow.className = 'mi-row';
      const label = document.createElement('span');
      label.className = 'mi-label';
      label.textContent = 'Better:';
      altRow.appendChild(label);
      stronger.forEach((a, i) => {
        if (i > 0) altRow.appendChild(document.createTextNode(' · '));
        const span = document.createElement('span');
        span.className = 'mi-san-text';
        span.textContent = a.san || a.uci || '?';
        altRow.appendChild(span);
      });
      container.appendChild(altRow);
    }

    if (rank !== 1 && m.bestLine && m.bestLine.length) {
      const lineRow = document.createElement('div');
      lineRow.className = 'mi-row';
      const label = document.createElement('span');
      label.className = 'mi-label';
      label.textContent = 'Line:';
      lineRow.appendChild(label);
      const moves = document.createElement('span');
      moves.className = 'mi-san-text';
      moves.textContent = m.bestLine.join(' ');
      lineRow.appendChild(moves);
      container.appendChild(lineRow);
    }

    if (m.explanations && m.explanations.length) {
      const reason = document.createElement('div');
      reason.className = 'mi-row mi-reason';
      reason.textContent = m.explanations.join(' ');
      container.appendChild(reason);
    }

    if (rank === 1 && (!m.explanations || !m.explanations.length)) {
      const ok = document.createElement('div');
      ok.className = 'mi-row mi-empty';
      ok.textContent = 'Engine\'s top choice.';
      container.appendChild(ok);
    }

    container.classList.remove('hidden');
  }

  function showGameOver() {
    if (resigned) {
      gameoverTitle.textContent = 'Resigned';
      gameoverText.textContent = 'You surrendered.';
    } else if (chess.in_checkmate()) {
      gameoverTitle.textContent = 'Checkmate';
      gameoverText.textContent = chess.turn() === humanColor ? 'You lose.' : 'You win!';
    } else if (chess.in_stalemate()) {
      gameoverTitle.textContent = 'Stalemate';
      gameoverText.textContent = 'The game is a draw.';
    } else {
      gameoverTitle.textContent = 'Draw';
      gameoverText.textContent = 'The game is a draw.';
    }
    if (voiceMode) {
      voiceMode = false;
      try { recognition && recognition.stop(); } catch (_) {}
    }
    gameoverModal.classList.add('show');
  }

  function normalize(s) {
    return s.toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseVoiceMove(transcript) {
    const lang = LANGUAGES[currentLang] || LANGUAGES['en-US'];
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
      return { from: squares[0], to: squares[1], promotion: promotion };
    }
    return null;
  }

  function parsePromotionOnly(transcript) {
    const lang = LANGUAGES[currentLang] || LANGUAGES['en-US'];
    const t = normalize(transcript);
    for (const w in lang.promote) if (t.indexOf(w) !== -1) return lang.promote[w];
    for (const w in LANGUAGES['en-US'].promote) if (t.indexOf(w) !== -1) return LANGUAGES['en-US'].promote[w];
    return null;
  }

  function initVoice() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      voiceBtn.disabled = true;
      voiceBtn.title = 'Speech recognition is not supported in this browser';
      voiceStatusEl.textContent = 'Voice not supported in this browser';
      return;
    }
    recognition = new SR();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 4;
    recognition.lang = currentLang;

    recognition.onstart = () => {
      listening = true;
      voiceBtn.classList.add('listening');
      voiceBtn.textContent = '🔴 Stop';
      voiceStatusEl.textContent = (LANGUAGES[currentLang] || LANGUAGES['en-US']).msgListening;
    };
    recognition.onend = () => {
      listening = false;
      if (voiceMode && !isGameOver()) {
        // Continuous mode — re-arm after each utterance. A short delay avoids
        // InvalidStateError in browsers that haven't finished tearing down.
        voiceBtn.classList.add('listening');
        voiceBtn.textContent = '🔴 Stop';
        setTimeout(() => {
          if (!voiceMode || listening || isGameOver()) return;
          recognition.lang = currentLang;
          try { recognition.start(); } catch (_) {}
        }, 120);
      } else {
        voiceBtn.classList.remove('listening');
        voiceBtn.textContent = '🎤 Voice';
      }
    };
    recognition.onerror = (e) => {
      const errKind = e && e.error;
      // Transient errors in continuous mode — swallow and let onend restart.
      if (voiceMode && (errKind === 'no-speech' || errKind === 'aborted')) return;
      voiceStatusEl.textContent = 'Voice error: ' + (errKind || 'unknown');
      if (errKind === 'not-allowed' || errKind === 'service-not-allowed') {
        voiceMode = false;
      }
    };
    recognition.onresult = (event) => {
      if (isPreviewing()) return;
      const lang = LANGUAGES[currentLang] || LANGUAGES['en-US'];
      const alts = [];
      for (let i = 0; i < event.results[0].length; i++) alts.push(event.results[0][i].transcript);
      const heard = alts[0] || '';
      voiceStatusEl.textContent = lang.msgHeard + '"' + heard + '"';

      if (pendingPromotion) {
        let piece = null;
        for (const alt of alts) { piece = parsePromotionOnly(alt); if (piece) break; }
        if (piece) completePromotion(piece);
        else voiceStatusEl.textContent += ' — ' + lang.msgPromptPromote;
        return;
      }

      for (const alt of alts) {
        const parsed = parseVoiceMove(alt);
        if (!parsed) continue;
        const ok = attemptMove(parsed.from, parsed.to, parsed.promotion);
        if (ok) {
          voiceStatusEl.textContent = lang.msgHeard + '"' + heard + '" ✓ ' + parsed.from + '→' + parsed.to;
          return;
        }
        if (!pendingPromotion) {
          voiceStatusEl.textContent = lang.msgInvalid + parsed.from + '→' + parsed.to + ' (heard "' + heard + '")';
          return;
        } else {
          return;
        }
      }
      voiceStatusEl.textContent += ' — ' + lang.msgNoMove;
    };
  }

  function toggleVoice() {
    if (!recognition) initVoice();
    if (!recognition) return;
    if (voiceMode) {
      voiceMode = false;
      try { recognition.stop(); } catch (_) {}
    } else {
      if (isGameOver()) return;
      voiceMode = true;
      recognition.lang = currentLang;
      try { recognition.start(); } catch (_) {}
    }
  }

  const languageSelect = document.getElementById('language');
  const newgameModal = document.getElementById('newgame-modal');
  const newgameWarning = document.getElementById('newgame-warning');
  const opponentGrid = document.getElementById('opponent-grid');
  const playAsTiles = document.querySelectorAll('.playas-tile');
  const newgameStart = document.getElementById('newgame-start');
  const newgameCancel = document.getElementById('newgame-cancel');
  const surrenderBtn = document.getElementById('surrender');

  // Roster of opponents. Placeholder avatars use an initial letter — will be
  // swapped for real images later.
  const OPPONENTS = [
    { name: 'Beatriz',  elo: 800  },
    { name: 'Carlos',   elo: 1000 },
    { name: 'Diana',    elo: 1200 },
    { name: 'Eduardo',  elo: 1400 },
    { name: 'Fernanda', elo: 1600 },
    { name: 'Gonzalo',  elo: 1800 },
    { name: 'Helena',   elo: 2000 },
  ];
  function opponentIndexForElo(elo) {
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < OPPONENTS.length; i++) {
      const d = Math.abs(OPPONENTS[i].elo - elo);
      if (d < bestDist) { bestDist = d; best = i; }
    }
    return best;
  }
  let newgameSelectedOpp = opponentIndexForElo(difficulty);
  let newgameSelectedSide = 'w';

  function renderOpponentGrid() {
    opponentGrid.innerHTML = '';
    OPPONENTS.forEach((opp, idx) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'opp-card' + (idx === newgameSelectedOpp ? ' selected' : '');

      const avatar = document.createElement('div');
      avatar.className = 'opp-avatar';
      avatar.textContent = opp.name[0];

      const name = document.createElement('div');
      name.className = 'opp-name';
      name.textContent = opp.name;

      const elo = document.createElement('div');
      elo.className = 'opp-elo';
      elo.textContent = opp.elo + ' ELO';

      card.appendChild(avatar);
      card.appendChild(name);
      card.appendChild(elo);
      card.addEventListener('click', () => {
        newgameSelectedOpp = idx;
        renderOpponentGrid();
      });
      opponentGrid.appendChild(card);
    });
  }
  function renderPlayAsTiles() {
    playAsTiles.forEach((t) => {
      t.classList.toggle('selected', t.dataset.side === newgameSelectedSide);
    });
  }
  playAsTiles.forEach((t) => {
    t.addEventListener('click', () => {
      newgameSelectedSide = t.dataset.side;
      renderPlayAsTiles();
    });
  });

  const LANGUAGE_FLAGS = {
    'en-US': '🇺🇸',
    'es-ES': '🇪🇸',
    'fr-FR': '🇫🇷',
    'de-DE': '🇩🇪',
    'it-IT': '🇮🇹',
    'pt-BR': '🇧🇷',
  };
  Object.keys(LANGUAGES).forEach(code => {
    const o = document.createElement('option');
    o.value = code;
    const flag = LANGUAGE_FLAGS[code] || '';
    o.textContent = (flag ? flag + '  ' : '') + LANGUAGES[code].name;
    if (code === 'en-US') o.selected = true;
    languageSelect.appendChild(o);
  });
  languageSelect.addEventListener('change', () => {
    currentLang = languageSelect.value;
    if (recognition) recognition.lang = currentLang;
    voiceStatusEl.textContent = 'Language: ' + LANGUAGES[currentLang].name;
  });

  function openNewGameModal() {
    newgameSelectedOpp = opponentIndexForElo(difficulty);
    newgameSelectedSide = humanColor;
    const midGame = chess.history().length > 0 && !isGameOver();
    newgameWarning.classList.toggle('hidden', !midGame);
    renderOpponentGrid();
    renderPlayAsTiles();
    newgameModal.classList.add('show');
  }
  function closeNewGameModal() {
    newgameModal.classList.remove('show');
  }
  document.getElementById('new-game').addEventListener('click', openNewGameModal);
  newgameCancel.addEventListener('click', closeNewGameModal);
  newgameStart.addEventListener('click', () => {
    const opp = OPPONENTS[newgameSelectedOpp];
    if (opp) difficulty = opp.elo;
    humanColor = newgameSelectedSide === 'random'
      ? (Math.random() < 0.5 ? 'w' : 'b')
      : newgameSelectedSide;
    orientation = humanColor;
    closeNewGameModal();
    newGame();
  });

  surrenderBtn.addEventListener('click', () => {
    if (isGameOver()) return;
    if (!chess.history().length) return; // nothing to surrender from
    resigned = true;
    if (voiceMode) { voiceMode = false; try { recognition && recognition.stop(); } catch (_) {} }
    showGameOver();
    persistGame();
    render();
  });

  document.getElementById('undo').addEventListener('click', () => {
    if (isPreviewing() || thinking) return;
    const h = chess.history();
    if (!h.length) return;
    chess.undo();
    moveLog.pop();
    if (chess.history().length && chess.turn() !== humanColor) {
      chess.undo();
      moveLog.pop();
    }
    selectedSquare = null;
    moveStartTs = Date.now();
    const verbose = chess.history({ verbose: true });
    lastMove = verbose.length ? { from: verbose[verbose.length-1].from, to: verbose[verbose.length-1].to } : null;
    render();
  });
  voiceBtn.addEventListener('click', toggleVoice);
  document.getElementById('gameover-close').addEventListener('click', () => {
    gameoverModal.classList.remove('show');
    newGame();
  });

  function newGame() {
    chess.reset();
    selectedSquare = null;
    pendingPromotion = null;
    lastMove = null;
    thinking = false;
    resigned = false;
    reviewRunToken++;
    moveLog = [];
    savedGameId = null;
    saveInFlight = null;
    gameStartTs = Date.now();
    moveStartTs = Date.now();
    previewIdx = null;
    previewChess = null;
    analysisInProgress = false;
    setReviewStatus(null);
    if (reviewSummaryPaneEl) {
      reviewSummaryPaneEl.classList.add('hidden');
      reviewSummaryPaneEl.textContent = '';
    }
    statusEl.classList.remove('error');
    gameoverModal.classList.remove('show');
    promoteModal.classList.remove('show');
    reviewModal.classList.remove('show');
    if (engine && !engineFailed) engine.postMessage('ucinewgame');
    configureEngine();
    render();
    if (chess.turn() !== humanColor) {
      setTimeout(requestEngineMove, 350);
    }
  }

  // ---------- PERSISTENCE ----------
  function gameResult() {
    let result = 'draw';
    let winnerColor = null;
    if (resigned) {
      winnerColor = humanColor === 'w' ? 'b' : 'w';
      result = 'engine';
    } else if (chess.in_checkmate()) {
      winnerColor = chess.turn() === 'w' ? 'b' : 'w';
      result = winnerColor === humanColor ? 'human' : 'engine';
    }
    return { result, winnerColor };
  }

  async function persistGame() {
    if (savedGameId || saveInFlight) return;
    const { result, winnerColor } = gameResult();
    const payload = {
      playedAt: new Date(gameStartTs).toISOString(),
      humanColor,
      result,
      winnerColor,
      totalDurationMs: Math.max(0, Date.now() - gameStartTs),
      difficulty,
      moves: moveLog,
    };
    saveInFlight = saveGame(payload)
      .then((res) => {
        savedGameId = res && res.id;
      })
      .catch((err) => {
        console.warn('Could not save game', err);
      })
      .finally(() => { saveInFlight = null; });
  }

  // ---------- GAME REVIEW ----------
  let analysisEngine = null;
  let analysisReady = false;
  let reviewRunToken = 0;
  let analysisInProgress = false;
  const MATE_CP = 100000;
  const ANALYSIS_DEPTH = 14;
  const ANALYSIS_MULTIPV = 3;
  const MAX_CP_LOSS = 1500;

  function initAnalysisEngine() {
    if (analysisEngine || analysisReady === 'failed') return;
    try {
      analysisEngine = new Worker(STOCKFISH_URL);
    } catch (err) {
      console.warn('Analysis engine init failed', err);
      analysisReady = 'failed';
      return;
    }
    analysisEngine.onerror = (err) => {
      console.warn('Analysis engine error', err);
      analysisReady = 'failed';
    };
    let uciOk = false;
    const bootHandler = (ev) => {
      const line = typeof ev.data === 'string' ? ev.data : '';
      if (line === 'uciok') {
        uciOk = true;
        // Analysis engine must always play at full strength — no Elo caps.
        analysisEngine.postMessage('setoption name UCI_LimitStrength value false');
        analysisEngine.postMessage('setoption name Skill Level value 20');
        analysisEngine.postMessage('isready');
      } else if (line === 'readyok' && uciOk) {
        analysisReady = true;
        analysisEngine.removeEventListener('message', bootHandler);
      }
    };
    analysisEngine.addEventListener('message', bootHandler);
    analysisEngine.postMessage('uci');
  }

  function waitFor(predicate, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
      const start = Date.now();
      const tick = () => {
        if (predicate()) return resolve();
        if (Date.now() - start > timeoutMs) return reject(new Error('timeout'));
        setTimeout(tick, 50);
      };
      tick();
    });
  }

  // Run Stockfish on a position at consistent depth with MultiPV and return
  // the top-N PVs ordered by multipv slot, each with its best-depth score
  // and the first move in UCI form.
  function analyzeMultiPv(fen, depth, multiPv) {
    return new Promise((resolve) => {
      if (!analysisEngine) return resolve({ pvLines: [] });
      const pvByIdx = {}; // { [multipv]: { depth, cp, mate, move } }
      const handler = (ev) => {
        const line = typeof ev.data === 'string' ? ev.data : '';
        if (!line) return;
        if (line.indexOf('info ') === 0 && line.indexOf(' pv ') !== -1) {
          // Skip provisional bounds — they can lag real eval by a lot.
          if (line.indexOf('lowerbound') !== -1 || line.indexOf('upperbound') !== -1) return;
          const depthMatch = /\bdepth (\d+)/.exec(line);
          const mpvMatch = /\bmultipv (\d+)/.exec(line);
          const scoreMatch = /\bscore (cp|mate) (-?\d+)/.exec(line);
          // Stockfish always emits `pv …` last on an info line, so grab the
          // entire tail and split into UCI plies.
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
          analysisEngine.removeEventListener('message', handler);
          const pvLines = [];
          for (let i = 1; i <= multiPv; i++) {
            if (pvByIdx[i]) pvLines.push(pvByIdx[i]);
          }
          resolve({ pvLines });
        }
      };
      analysisEngine.addEventListener('message', handler);
      analysisEngine.postMessage('setoption name MultiPV value ' + multiPv);
      analysisEngine.postMessage('position fen ' + fen);
      analysisEngine.postMessage('go depth ' + depth);
    });
  }

  // Collapse a PV (with cp or mate) to a single centipawn value from the
  // side-to-move's perspective at that PV's position.
  function pvCp(pv) {
    if (!pv) return 0;
    if (pv.mate !== null && pv.mate !== undefined) {
      return pv.mate > 0 ? MATE_CP : -MATE_CP;
    }
    return pv.cp || 0;
  }

  // Convert (rank within best-N, capped cp loss) to a 0.0–5.0 score.
  //   rank 1 = engine's top choice → always 5.0.
  //   otherwise decay 4.8 * exp(-cpLoss / 300), so 50 cp ≈ 4.1, 100 ≈ 3.4,
  //   200 ≈ 2.5, 500 ≈ 0.9. Capped at MAX_CP_LOSS so one blunder doesn't
  //   drag the curve into underflow territory.
  function computeScore(rank, cpLoss) {
    if (rank === 1) return 5.0;
    const capped = Math.min(MAX_CP_LOSS, Math.max(0, cpLoss));
    const score = 4.8 * Math.exp(-capped / 300);
    return Math.max(0, Math.min(5, score));
  }

  function scoreClass(score) {
    if (score >= 4.6) return 's-best';
    if (score >= 3.8) return 's-good';
    if (score >= 3.0) return 's-ok';
    if (score >= 2.0) return 's-inacc';
    if (score >= 1.0) return 's-mistake';
    return 's-blunder';
  }

  // Convert a UCI move to SAN relative to a position.
  function uciToSan(fen, uci) {
    if (!uci || uci.length < 4) return uci || '';
    const c = new Chess(fen);
    const mv = c.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined,
    });
    return mv ? mv.san : uci;
  }

  // Convert a UCI principal variation to an array of SANs, up to maxPlies.
  function pvToSanList(fen, uciList, maxPlies) {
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

  const PIECE_NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

  // Does the opponent have a capture after our played move that wins material?
  // Returns the (our) piece that's en prise, or null. Uses a rough static
  // exchange eval — defended piece traded with a cheaper attacker still hurts.
  function detectHangingPiece(fenAfter) {
    if (!fenAfter) return null;
    let c;
    try { c = new Chess(fenAfter); } catch (_) { return null; }
    const captures = c.moves({ verbose: true }).filter(m => m.captured);
    let worst = null;
    let bestOppGain = 1; // ignore even trades and sub-pawn gains
    for (const m of captures) {
      const capturedVal = PIECE_VALUE[m.captured] || 0;
      const attackerVal = PIECE_VALUE[m.piece] || 0;
      // Simulate the capture to see if we can recapture on that square.
      let sim;
      try { sim = new Chess(fenAfter); sim.move(m); } catch (_) { continue; }
      const recaps = sim.moves({ verbose: true }).filter(rm => rm.to === m.to);
      const gain = recaps.length
        ? capturedVal - attackerVal      // exchange
        : capturedVal;                    // straight hang
      if (gain > bestOppGain) {
        bestOppGain = gain;
        worst = m.captured;
      }
    }
    return bestOppGain >= 2 ? worst : null;
  }

  // Heuristic one-liners. Best-effort, never fatal.
  function explainMove({ fenBefore, fenAfter, bestPv, rank }) {
    const tags = [];
    if (!bestPv) return tags;

    // 1. Missed mate.
    if (bestPv.mate != null && bestPv.mate > 0 && rank !== 1) {
      tags.push('Missed mate in ' + Math.abs(bestPv.mate) + '.');
    }

    // 2. Best line's first ply captures a piece.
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

    // 3. Played move leaves a piece en prise.
    const hung = detectHangingPiece(fenAfter);
    if (hung) tags.push('Leaves the ' + PIECE_NAME[hung] + ' en prise.');

    return tags;
  }

  function setReviewStatus(text) {
    if (!reviewStatusPaneEl) return;
    if (!text) {
      reviewStatusPaneEl.textContent = '';
      reviewStatusPaneEl.classList.add('hidden');
      return;
    }
    reviewStatusPaneEl.textContent = text;
    reviewStatusPaneEl.classList.remove('hidden');
  }

  async function reviewGame() {
    const myToken = ++reviewRunToken;
    const sans = chess.history();
    if (!sans.length) return;

    gameoverModal.classList.remove('show');

    if (reviewSummaryPaneEl) {
      reviewSummaryPaneEl.classList.add('hidden');
      reviewSummaryPaneEl.textContent = '';
    }
    analysisInProgress = true;
    setReviewStatus('Preparing engine…');
    renderHistory();

    initAnalysisEngine();
    try {
      await waitFor(() => analysisReady === true || analysisReady === 'failed', 10000);
    } catch (_) {
      analysisInProgress = false;
      setReviewStatus('Engine not ready. Analysis unavailable.');
      renderHistory();
      return;
    }
    if (myToken !== reviewRunToken) { analysisInProgress = false; renderHistory(); return; }
    if (analysisReady === 'failed') {
      analysisInProgress = false;
      setReviewStatus('Engine failed to load. Analysis unavailable.');
      renderHistory();
      return;
    }

    // Replay game to collect FENs. fens[i] = position before move i, fens[i+1] = after.
    const replay = new Chess();
    const fens = [replay.fen()];
    for (const san of sans) {
      replay.move(san);
      fens.push(replay.fen());
    }

    analysisEngine.postMessage('ucinewgame');

    // Only analyze the human's moves.
    const humanIndices = [];
    for (let i = 0; i < sans.length; i++) {
      const mv = moveLog[i];
      const color = mv ? mv.color : (i % 2 === 0 ? 'w' : 'b');
      if (color === humanColor) humanIndices.push(i);
    }

    const humanScores = [];
    try {
      for (let k = 0; k < humanIndices.length; k++) {
        const i = humanIndices[k];
        if (myToken !== reviewRunToken) return;
        setReviewStatus('Analyzing your move ' + (k + 1) + ' of ' + humanIndices.length + '…');

        const before = await analyzeMultiPv(fens[i], ANALYSIS_DEPTH, ANALYSIS_MULTIPV);
        if (myToken !== reviewRunToken) return;
        const bestPv = before.pvLines[0];
        if (!bestPv) continue; // engine gave no info, skip

        const playedUci = moveLog[i]
          ? (moveLog[i].from + moveLog[i].to + (moveLog[i].promotion || ''))
          : null;
        const bestCp = pvCp(bestPv);

        // Find rank of the played move within the returned PVs.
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

        // Not in top-N — evaluate the post-move position to get a fair cp.
        if (rank === null) {
          const after = await analyzeMultiPv(fens[i + 1], ANALYSIS_DEPTH, 1);
          if (myToken !== reviewRunToken) return;
          const afterPv = after.pvLines[0];
          const afterOppCp = pvCp(afterPv);
          playedCp = -afterOppCp; // flip to mover's POV
          rank = ANALYSIS_MULTIPV + 1;
        }

        const cpLoss = Math.max(0, bestCp - playedCp);
        const score = computeScore(rank, cpLoss);
        humanScores.push(score);

        const alternatives = before.pvLines.map((pv, j) => ({
          rank: j + 1,
          uci: pv.move,
          san: uciToSan(fens[i], pv.move),
          cp: pv.cp,
          mate: pv.mate,
          line: pv.line || [],
        }));
        const bestLine = bestPv ? pvToSanList(fens[i], bestPv.line || [bestPv.move], 6) : [];
        const explanations = explainMove({
          fenBefore: fens[i],
          fenAfter: fens[i + 1],
          bestPv,
          rank,
        });

        if (moveLog[i]) {
          moveLog[i].cpLoss = cpLoss;
          moveLog[i].score = score;
          moveLog[i].rank = rank;
          moveLog[i].alternatives = alternatives;
          moveLog[i].bestLine = bestLine;
          moveLog[i].explanations = explanations;
        }

        renderHistory();
        renderSelectedMoveInsight();
      }

      if (myToken !== reviewRunToken) return;

      const avg = (arr) => arr.length ? (arr.reduce((s, v) => s + v, 0) / arr.length) : 0;
      setReviewStatus(null);
      if (reviewSummaryPaneEl) {
        reviewSummaryPaneEl.textContent = humanScores.length
          ? 'Your average: ' + avg(humanScores).toFixed(2) + ' / 5.00 (' + humanScores.length + ' moves)'
          : 'No moves to score.';
        reviewSummaryPaneEl.classList.remove('hidden');
      }
    } finally {
      if (myToken === reviewRunToken) analysisInProgress = false;
      renderHistory();
    }
  }

  // ---------- HISTORICAL GAME VIEW (reuses the review modal) ----------
  async function showHistoricalGame(id) {
    reviewRunToken++; // stop any live analysis
    history.close();

    let game;
    try {
      game = await fetchGame(id);
    } catch (err) {
      console.warn('Could not load game', err);
      return;
    }
    if (!game) return;

    reviewModal.classList.add('show');
    reviewSummary.classList.add('hidden');
    reviewSummary.textContent = '';
    if (modalMoveInsightEl) {
      modalMoveInsightEl.classList.add('hidden');
      modalMoveInsightEl.innerHTML = '';
    }

    const moves = game.moves || [];
    const humanColorOfGame = game.human_color;
    const hasScores = moves.some((m) => m.score != null);
    reviewStatus.textContent = hasScores
      ? 'Stored analysis · click a move for details'
      : 'No analysis stored for this game.';

    let selectedIdx = null;

    function renderModalList() {
      reviewList.innerHTML = '';
      for (let i = 0; i < moves.length; i += 2) {
        const num = document.createElement('div');
        num.className = 'num';
        num.textContent = (i / 2 + 1) + '.';
        reviewList.appendChild(num);
        reviewList.appendChild(buildModalCell(moves[i], i));
        reviewList.appendChild(buildModalCell(moves[i + 1], i + 1));
      }
    }

    function buildModalCell(m, idx) {
      const cell = document.createElement('div');
      cell.className = 'review-cell';
      if (!m) return cell;
      const head = document.createElement('div');
      head.className = 'review-cell-head';
      const sanEl = document.createElement('span');
      sanEl.className = 'san';
      sanEl.textContent = m.san;
      head.appendChild(sanEl);

      const scoreEl = document.createElement('span');
      if (m.color !== humanColorOfGame) {
        scoreEl.className = 'score na';
        scoreEl.textContent = '·';
      } else if (m.score != null) {
        const score = Number(m.score);
        scoreEl.className = 'score ' + scoreClass(score);
        scoreEl.textContent = score.toFixed(1);
        scoreEl.title =
          'rank ' + m.rank +
          ' · cp loss ' + Math.round(Number(m.cpLoss)) +
          ' · ' + (Number(m.timeMs) / 1000).toFixed(1) + 's';
      } else {
        scoreEl.className = 'score na';
        scoreEl.textContent = '—';
      }
      head.appendChild(scoreEl);
      cell.appendChild(head);

      cell.dataset.idx = String(idx);
      if (selectedIdx === idx) cell.classList.add('active');
      cell.addEventListener('click', () => selectModalMove(idx));
      return cell;
    }

    function selectModalMove(idx) {
      selectedIdx = selectedIdx === idx ? null : idx;
      renderModalList();
      if (selectedIdx == null) {
        modalMoveInsightEl.classList.add('hidden');
        modalMoveInsightEl.innerHTML = '';
      } else {
        renderHistoricalInsightInto(modalMoveInsightEl, moves[selectedIdx], humanColorOfGame);
      }
    }

    renderModalList();

    if (hasScores) {
      const hm = moves
        .filter((m) => m.color === humanColorOfGame && m.score != null)
        .map((m) => Number(m.score));
      const avg = hm.reduce((s, v) => s + v, 0) / hm.length;
      reviewSummary.textContent =
        'Your average: ' + avg.toFixed(2) + ' / 5.00 (' + hm.length + ' moves)';
      reviewSummary.classList.remove('hidden');
    }
  }

  function renderHistoricalInsightInto(container, m, humanColorOfGame) {
    if (!container) return;
    container.innerHTML = '';
    if (!m || m.color !== humanColorOfGame || m.score == null) {
      container.classList.add('hidden');
      return;
    }
    const score = Number(m.score);
    const rank = m.rank ?? null;

    const head = document.createElement('div');
    head.className = 'mi-head';
    const sanEl = document.createElement('span');
    sanEl.className = 'mi-san';
    sanEl.textContent = m.san;
    head.appendChild(sanEl);
    const scoreEl = document.createElement('span');
    scoreEl.className = 'score ' + scoreClass(score);
    scoreEl.textContent = score.toFixed(1);
    head.appendChild(scoreEl);
    if (rank != null) {
      const meta = document.createElement('span');
      meta.className = 'mi-meta';
      meta.textContent = 'rank ' + rank + ' · cp loss ' + Math.round(Number(m.cpLoss) || 0);
      head.appendChild(meta);
    }
    container.appendChild(head);

    const stronger = (m.alternatives || []).filter(
      (a) => rank == null ? false : Number(a.rank) < rank
    );
    if (stronger.length) {
      const altRow = document.createElement('div');
      altRow.className = 'mi-row';
      const label = document.createElement('span');
      label.className = 'mi-label';
      label.textContent = 'Better:';
      altRow.appendChild(label);
      stronger.forEach((a, i) => {
        if (i > 0) altRow.appendChild(document.createTextNode(' · '));
        const span = document.createElement('span');
        span.className = 'mi-san-text';
        span.textContent = a.san || a.uci || '?';
        altRow.appendChild(span);
      });
      container.appendChild(altRow);
    }

    if (rank !== 1 && m.bestLine && m.bestLine.length) {
      const lineRow = document.createElement('div');
      lineRow.className = 'mi-row';
      const label = document.createElement('span');
      label.className = 'mi-label';
      label.textContent = 'Line:';
      lineRow.appendChild(label);
      const moves = document.createElement('span');
      moves.className = 'mi-san-text';
      moves.textContent = m.bestLine.join(' ');
      lineRow.appendChild(moves);
      container.appendChild(lineRow);
    }

    if (m.explanations && m.explanations.length) {
      const reason = document.createElement('div');
      reason.className = 'mi-row mi-reason';
      reason.textContent = m.explanations.join(' ');
      container.appendChild(reason);
    }

    if (rank === 1 && (!m.explanations || !m.explanations.length)) {
      const ok = document.createElement('div');
      ok.className = 'mi-row mi-empty';
      ok.textContent = 'Engine\'s top choice.';
      container.appendChild(ok);
    }

    container.classList.remove('hidden');
  }

  const history = setupHistory({ onGameClick: showHistoricalGame });
  document.getElementById('history-btn').addEventListener('click', () => history.open());
  document.getElementById('history-close').addEventListener('click', () => history.close());

  gameoverReviewBtn.addEventListener('click', () => { reviewGame(); });
  reviewCloseBtn.addEventListener('click', () => {
    reviewModal.classList.remove('show');
  });
  previewResumeBtn.addEventListener('click', exitPreview);

  window.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); previewPrev(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); previewNext(); }
    else if (e.key === 'Escape' && isPreviewing()) { e.preventDefault(); exitPreview(); }
  });

  boardEl.addEventListener('click', (e) => {
    const sqEl = e.target.closest ? e.target.closest('.square') : null;
    if (!sqEl) return;
    unlockAudio();
    onSquareClick(sqEl.dataset.square);
  });
  boardEl.addEventListener('pointerdown', onBoardPointerDown);
  ['click', 'touchstart', 'keydown'].forEach(evt =>
    window.addEventListener(evt, unlockAudio, { once: false, passive: true })
  );

  render();
  initEngine();
  initVoice();
  voiceStatusEl.textContent = 'Voice idle — language: ' + LANGUAGES[currentLang].name;
}
