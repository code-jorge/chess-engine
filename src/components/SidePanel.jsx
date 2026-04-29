import styles from './SidePanel.module.css';
import MovesList from './MovesList.jsx';
import { LANGUAGE_FLAGS, LANGUAGES } from '../utils/constants.js';

export default function SidePanel({
  // status
  statusText, statusError,
  // voice
  lang, onLangChange, voiceSupported, voiceActive, voiceListening, voiceStatus,
  onVoiceToggle,
  // preview
  isPreviewing, previewIdx, totalMoves, onResume, isGameOver,
  // review
  reviewStatus,
  // moves
  moves, moveLog, humanColor, analysisInProgress,
  onMoveClick,
  // actions
  reviewMode, saveStatus, onSaveGame, onNewGameRequest,
  onUndo, undoDisabled, onSurrender, surrenderDisabled,
}) {
  return (
    <aside className={styles.panel}>
      <Status text={statusText} error={statusError} />
      <VoiceControls
        lang={lang}
        onLangChange={onLangChange}
        supported={voiceSupported}
        active={voiceActive}
        listening={voiceListening}
        onToggle={onVoiceToggle}
      />
      <VoiceStatus text={voiceStatus} />

      {isPreviewing && (
        <PreviewBanner
          pos={previewIdx}
          total={totalMoves}
          onResume={onResume}
          showResume={!isGameOver}
        />
      )}

      <div className={styles.pane}>
        <div className={styles.paneHeader}>
          <h3>Moves<span className={styles.titleCount}>· {totalMoves}</span></h3>
        </div>
        {reviewStatus && <div className={styles.reviewStatus}>{reviewStatus}</div>}
        <MovesList
          moves={moves}
          moveLog={moveLog}
          humanColor={humanColor}
          previewIdx={isPreviewing ? previewIdx : null}
          analysisInProgress={analysisInProgress}
          onMoveClick={onMoveClick}
        />
      </div>

      {reviewMode ? (
        <div className={styles.actions}>
          {saveStatus === 'savedReady' ? (
            <button type="button" className={styles.primary} onClick={onNewGameRequest}>
              Start New Game
            </button>
          ) : (
            <button
              type="button"
              className={styles.primary}
              onClick={onSaveGame}
              disabled={saveStatus === 'saving' || saveStatus === 'saved'}
            >
              {saveStatus === 'saving' ? 'Saving…' : saveStatus === 'saved' ? 'Saved ✓' : 'Save Game'}
            </button>
          )}
          {saveStatus === 'error' && <div className={styles.saveError}>Save failed</div>}
        </div>
      ) : (
        <div className={styles.actions}>
          <button type="button" onClick={onUndo} disabled={undoDisabled}>Undo</button>
          <button type="button" className={styles.surrender} onClick={onSurrender} disabled={surrenderDisabled}>
            Surrender
          </button>
        </div>
      )}
    </aside>
  );
}

function Status({ text, error }) {
  return (
    <div className={`${styles.status} ${error ? styles.statusError : ''}`}>{text}</div>
  );
}

function VoiceControls({ lang, onLangChange, supported, active, listening, onToggle }) {
  return (
    <div className={styles.voiceGroup}>
      <button
        type="button"
        className={`${styles.primary} ${listening || active ? styles.listening : ''}`}
        disabled={!supported}
        onClick={onToggle}
        title={!supported ? 'Speech recognition is not supported in this browser' : ''}
      >
        {active || listening ? '🔴 Stop' : '🎤 Voice'}
      </button>
      <label className={styles.voiceLang}>
        <span className="sr-only">Voice language</span>
        <select value={lang} onChange={(e) => onLangChange(e.target.value)} aria-label="Voice language">
          {Object.keys(LANGUAGES).map((code) => (
            <option key={code} value={code}>
              {(LANGUAGE_FLAGS[code] ? LANGUAGE_FLAGS[code] + '  ' : '') + LANGUAGES[code].name}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className={styles.voiceHint}
        aria-label="Voice command help"
        title='Say the from-square and the to-square, e.g. "e2 e4". For promotion, add the piece: "e7 e8 queen".'
      >
        ?
      </button>
    </div>
  );
}

function VoiceStatus({ text }) {
  return <div className={styles.voiceStatus}>{text}</div>;
}

function PreviewBanner({ pos, total, onResume, showResume }) {
  return (
    <div className={styles.previewBanner}>
      <span className={styles.previewLabel}>Preview · {pos} / {total}</span>
      {showResume && <button type="button" onClick={onResume}>Resume</button>}
    </div>
  );
}
