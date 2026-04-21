import { useEffect, useRef } from 'react';
import { setupChessApp } from './chess-app.js';

function BishopLogo({ size = 28 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <g fill="#f0d9b5" stroke="#1a1a1a" strokeWidth="1.6" strokeLinejoin="round">
        <path d="M32 10c-3.2 0-5.8 2.6-5.8 5.8 0 1.6.6 3 1.7 4-3.5 2.4-5.9 6.4-5.9 11 0 2.4.7 4.6 1.9 6.4H40.1c1.2-1.8 1.9-4 1.9-6.4 0-4.6-2.4-8.6-5.9-11 1.1-1 1.7-2.4 1.7-4C37.8 12.6 35.2 10 32 10z" />
        <path d="M22 37.5h20l-2 6.5H24l-2-6.5z" />
        <path d="M20 47h24v4H20z" />
        <path d="M18 54h28v4H18z" />
      </g>
      <path d="M29 22h6" stroke="#1a1a1a" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M32 18v8" stroke="#1a1a1a" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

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
      <header className="top-bar">
        <div className="brand">
          <BishopLogo size={28} />
          <span className="brand-title">Voice Chess</span>
        </div>
        <nav className="top-nav">
          <button id="new-game">New Game</button>
          <button id="history-btn">History</button>
        </nav>
      </header>

      <div className="app">
        <div className="main">
          <div className="board-wrap">
            <div className="captured-row" id="captured-top">
              <div className="captured-pieces" id="captured-top-pieces"></div>
              <div className="material-adv" id="material-adv-top"></div>
            </div>
            <div className="board" id="board"></div>
            <div className="captured-row" id="captured-bottom">
              <div className="captured-pieces" id="captured-bottom-pieces"></div>
              <div className="material-adv" id="material-adv-bottom"></div>
            </div>
          </div>
          <div className="panel">
            <div className="status" id="status">White to move</div>

            <div className="voice-group">
              <label className="voice-lang">
                <span className="sr-only">Voice language</span>
                <select id="language" aria-label="Voice language"></select>
              </label>
              <button id="voice" className="primary">🎤 Voice</button>
              <button
                id="voice-hint"
                className="voice-hint"
                type="button"
                aria-label="Voice command help"
                title={'Say the from-square and the to-square, e.g. "e2 e4". '
                  + 'For promotion, add the piece: "e7 e8 queen".'}
              >
                ?
              </button>
            </div>

            <div className="voice-status" id="voice-status">Voice idle</div>

            <div className="preview-banner hidden" id="preview-banner">
              <span className="preview-label">Preview · <span id="preview-pos">—</span></span>
              <button id="preview-resume">Resume</button>
            </div>

            <div className="pane moves-pane" id="moves-pane">
              <div className="pane-header">
                <h3>Moves</h3>
              </div>
              <div className="history" id="history"></div>
            </div>

            <div className="pane review-pane hidden" id="review-pane">
              <div className="pane-header">
                <h3>Review</h3>
                <button id="review-back" className="pane-back">← Moves</button>
              </div>
              <div className="review-status" id="review-status-pane">Analyzing…</div>
              <div className="review-list" id="review-list-pane"></div>
              <div className="review-summary" id="review-summary-pane"></div>
            </div>

            <div className="panel-actions">
              <button id="undo">Undo</button>
              <button id="surrender">Surrender</button>
            </div>
          </div>
        </div>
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

      <div className="modal-overlay" id="newgame-modal">
        <div className="modal modal-newgame">
          <h2>New Game</h2>
          <div className="newgame-warning hidden" id="newgame-warning">
            ⚠ Starting a new game will forfeit the current one.
          </div>

          <div className="newgame-field">
            <span>Opponent</span>
            <div className="opponent-grid" id="opponent-grid"></div>
          </div>

          <div className="newgame-field">
            <span>Play as</span>
            <div className="playas-tiles" id="playas-tiles">
              <button type="button" className="playas-tile" data-side="w">
                <span className="playas-king white">♚</span>
                <span className="playas-label">White</span>
              </button>
              <button type="button" className="playas-tile" data-side="b">
                <span className="playas-king black">♚</span>
                <span className="playas-label">Black</span>
              </button>
              <button type="button" className="playas-tile" data-side="random">
                <span className="playas-king random">♚</span>
                <span className="playas-label">Random</span>
              </button>
            </div>
          </div>

          <div className="modal-actions">
            <button className="ok secondary" id="newgame-cancel">Cancel</button>
            <button className="ok" id="newgame-start">Start</button>
          </div>
        </div>
      </div>
    </div>
  );
}
