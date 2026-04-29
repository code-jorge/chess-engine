import { useEffect, useRef } from 'react';
import styles from './SidePanel.module.css';
import { LANGUAGE_FLAGS, LANGUAGES } from '../utils/constants.js';
import { scoreClass } from '../utils/chess.js';

const SCORE_CLS = {
  best:    styles.moveScoreBest,
  good:    styles.moveScoreGood,
  ok:      styles.moveScoreOk,
  inacc:   styles.moveScoreInacc,
  mistake: styles.moveScoreMistake,
  blunder: styles.moveScoreBlunder,
};

export default function SidePanel({
  // status
  statusText, statusError,
  // voice
  lang, onLangChange, voiceSupported, voiceActive, voiceListening, voiceStatus,
  onVoiceToggle,
  // preview
  isPreviewing, previewIdx, totalMoves, onResume,
  // review
  reviewStatus,
  // moves
  moves, moveLog, humanColor, analysisInProgress,
  onMoveClick,
  // actions
  reviewMode, saveStatus, onSaveGame,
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
        <PreviewBanner pos={previewIdx} total={totalMoves} onResume={onResume} />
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
          <button
            type="button"
            className={styles.primary}
            onClick={onSaveGame}
            disabled={saveStatus === 'saving' || saveStatus === 'saved'}
          >
            {saveStatus === 'saving' ? 'Saving…' : saveStatus === 'saved' ? 'Saved ✓' : 'Save Game'}
          </button>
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
        className={`${styles.primary} ${listening || active ? styles.listening : ''}`}
        disabled={!supported}
        onClick={onToggle}
        title={!supported ? 'Speech recognition is not supported in this browser' : ''}
      >
        {active || listening ? '🔴 Stop' : '🎤 Voice'}
      </button>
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

function PreviewBanner({ pos, total, onResume }) {
  return (
    <div className={styles.previewBanner}>
      <span className={styles.previewLabel}>Preview · {pos} / {total}</span>
      <button type="button" onClick={onResume}>Resume</button>
    </div>
  );
}

function MovesList({ moves, moveLog, humanColor, previewIdx, analysisInProgress, onMoveClick }) {
  const ref = useRef(null);
  // Scroll to bottom whenever moves grow and we're not previewing.
  useEffect(() => {
    if (previewIdx !== null) return;
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [moves.length, previewIdx]);

  const cells = [];
  for (let i = 0; i < moves.length; i += 2) {
    const num = (i / 2 + 1) + '.';
    cells.push(<div key={'n' + i} className={styles.movesNum}>{num}</div>);
    cells.push(<MoveCell key={'w' + i} san={moves[i]} idx={i + 1}
                        meta={moveLog[i]} humanColor={humanColor}
                        active={previewIdx === i + 1}
                        analysisInProgress={analysisInProgress}
                        onClick={onMoveClick} />);
    cells.push(<MoveCell key={'b' + i} san={moves[i + 1]} idx={i + 2}
                        meta={moveLog[i + 1]} humanColor={humanColor}
                        active={previewIdx === i + 2}
                        analysisInProgress={analysisInProgress}
                        onClick={onMoveClick} />);
  }

  return <div className={styles.moves} ref={ref}>{cells}</div>;
}

function MoveCell({ san, idx, meta, humanColor, active, analysisInProgress, onClick }) {
  if (!san) return <div className={`${styles.move} ${styles.moveEmpty}`} />;

  let badge = null;
  if (meta && meta.color === humanColor) {
    if (meta.score != null) {
      const cls = SCORE_CLS[scoreClass(Number(meta.score))];
      badge = (
        <span
          className={`${styles.moveScore} ${cls || ''}`}
          title={'rank ' + meta.rank + ' · cp loss ' + Math.round(meta.cpLoss)}
        >
          {Number(meta.score).toFixed(1)}
        </span>
      );
    } else if (analysisInProgress) {
      badge = <span className={`${styles.moveScore} ${styles.moveScorePending}`}>…</span>;
    }
  }

  const cls = [
    styles.move, styles.moveClickable,
    active && styles.moveActive,
  ].filter(Boolean).join(' ');

  return (
    <div className={cls} onClick={() => onClick(idx)}>
      <span className={styles.moveSan}>{san}</span>
      {badge}
    </div>
  );
}
