import { useEffect, useRef } from 'react';
import { setupChessApp } from './chess-app.js';

export default function App() {
  const rootRef = useRef(null);
  const didInit = useRef(false);

  useEffect(() => {
    if (didInit.current) return;
    didInit.current = true;
    setupChessApp(rootRef.current);
  }, []);

  return (
    <div ref={rootRef}>
      <div className="app">
        <h1>Voice Chess <small>click, tap, or speak your move</small></h1>

        <div className="controls">
          <label>Difficulty
            <select id="difficulty" aria-label="Difficulty"></select>
          </label>
          <label>Language
            <select id="language" aria-label="Voice language"></select>
          </label>
          <label>Play as
            <select id="side" aria-label="Play as" defaultValue="w">
              <option value="w">White</option>
              <option value="b">Black</option>
            </select>
          </label>
          <button id="new-game">New Game</button>
          <button id="undo">Undo</button>
          <button id="flip">Flip</button>
          <button id="history-btn">History</button>
          <button id="voice" className="primary">🎤 Voice</button>
        </div>

        <div className="main">
          <div className="board-wrap">
            <div className="board" id="board"></div>
          </div>
          <div className="panel">
            <div className="status" id="status">White to move</div>
            <div className="voice-status" id="voice-status">Voice idle</div>
            <div className="history-wrap">
              <h3>Moves</h3>
              <div className="history" id="history"></div>
            </div>
          </div>
        </div>

        <footer>
          Say the from-square and the to-square, e.g. <kbd>e2 e4</kbd>. For promotion, add the piece: <kbd>e7 e8 queen</kbd>.
        </footer>
      </div>

      <div className="modal-overlay" id="promote-modal">
        <div className="modal">
          <h2 id="promote-title">Promote to</h2>
          <div className="promote-choices" id="promote-choices"></div>
          <p style={{ fontSize: '0.8rem' }}>You can also say "queen", "rook", "bishop", or "knight".</p>
        </div>
      </div>

      <div className="modal-overlay" id="gameover-modal">
        <div className="modal">
          <h2 id="gameover-title">Game over</h2>
          <p id="gameover-text"></p>
          <div className="modal-actions">
            <button className="ok secondary" id="gameover-review">Review Game</button>
            <button className="ok" id="gameover-close">New Game</button>
          </div>
        </div>
      </div>

      <div className="modal-overlay" id="review-modal">
        <div className="modal modal-review">
          <h2 id="review-title">Game Review</h2>
          <div className="review-status" id="review-status">Analyzing…</div>
          <div className="review-list" id="review-list"></div>
          <div className="review-summary" id="review-summary"></div>
          <button className="ok" id="review-close">Close</button>
        </div>
      </div>

      <div className="modal-overlay" id="history-modal">
        <div className="modal modal-history">
          <h2>Game History</h2>
          <div className="cal-nav">
            <button id="history-prev" aria-label="Previous month">◀</button>
            <div className="cal-month" id="history-month">—</div>
            <button id="history-next" aria-label="Next month">▶</button>
          </div>
          <div className="cal-grid" id="history-grid"></div>
          <h3 className="cal-day-header" id="history-day-header"></h3>
          <div className="cal-day-list" id="history-day-list">
            <div className="cal-empty">Pick a highlighted day to see games.</div>
          </div>
          <button className="ok" id="history-close">Close</button>
        </div>
      </div>
    </div>
  );
}
