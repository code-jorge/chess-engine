import Modal, { modalStyles } from './Modal.jsx';
import styles from './HistoryModal.module.css';
import { useGameHistoryNav } from '../hooks/useGameHistoryNav.js';

const MONTH_NAMES = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
];
const DOW_SHORT = ['Mo','Tu','We','Th','Fr','Sa','Su'];

function pad2(n) { return String(n).padStart(2, '0'); }

function formatDuration(ms) {
  const n = Number(ms);
  if (!n || n < 0 || Number.isNaN(n)) return '—';
  const sec = Math.round(n / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return h + 'h ' + (m % 60) + 'm';
  }
  return m + ':' + pad2(s);
}

function formatLongDate(dateStr) {
  const [y, mo, d] = dateStr.split('-').map(Number);
  const date = new Date(y, mo - 1, d);
  return date.toLocaleDateString(undefined, {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  });
}

export default function HistoryModal({ open, onClose, onPickGame }) {
  const nav = useGameHistoryNav({ open });
  const { year, month, monthData, selectedDate, dayGames, dayLoading, dayError, selectDate, goPrev, goNext } = nav;

  const firstOfMonth = new Date(year, month, 1);
  const leadingBlanks = (firstOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < leadingBlanks; i++) {
    cells.push(<div key={'b' + i} className={`${styles.calCell} ${styles.calCellEmpty}`} />);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = year + '-' + pad2(month + 1) + '-' + pad2(d);
    const has = !!monthData[dateStr];
    const sel = dateStr === selectedDate;
    const cls = [styles.calCell, has && styles.hasGames, sel && styles.calSelected].filter(Boolean).join(' ');
    cells.push(
      <button key={dateStr} type="button" className={cls} onClick={() => selectDate(dateStr)}>
        {d}
      </button>
    );
  }

  return (
    <Modal open={open} onClose={onClose} className={styles.modal} closeOnOverlayClick>
      <h2 className={modalStyles.title}>Game History</h2>

      <div className={styles.calNav}>
        <button type="button" aria-label="Previous month" onClick={goPrev}>◀</button>
        <div className={styles.calMonth}>{MONTH_NAMES[month]} {year}</div>
        <button type="button" aria-label="Next month" onClick={goNext}>▶</button>
      </div>

      <div className={styles.calGrid}>
        {DOW_SHORT.map(d => <div key={d} className={styles.calDow}>{d}</div>)}
        {cells}
      </div>

      <h3 className={styles.dayHeader}>
        {selectedDate ? formatLongDate(selectedDate) : ''}
      </h3>

      <div className={styles.dayList}>
        {dayLoading && <div className={styles.empty}>Loading…</div>}
        {dayError && <div className={styles.empty}>{dayError}</div>}
        {!dayLoading && !dayError && !selectedDate && (
          <div className={styles.empty}>Pick a highlighted day to see games.</div>
        )}
        {!dayLoading && !dayError && selectedDate && (!dayGames || dayGames.length === 0) && (
          <div className={styles.empty}>No games on this day.</div>
        )}
        {dayGames && dayGames.map((g) => <GameRow key={g.id} game={g} onClick={onPickGame} />)}
      </div>

      <button type="button" className={modalStyles.btn} onClick={onClose}>Close</button>
    </Modal>
  );
}

function GameRow({ game, onClick }) {
  const t = new Date(game.played_at);
  const hhmm = pad2(t.getHours()) + ':' + pad2(t.getMinutes());

  let outcomeText = 'Draw', outcomeCls = styles.outcomeDraw;
  if (game.result === 'human') { outcomeText = 'You won';  outcomeCls = styles.outcomeWon; }
  else if (game.result === 'engine') { outcomeText = 'You lost'; outcomeCls = styles.outcomeLost; }

  const colorText = game.human_color === 'w' ? 'as White' : 'as Black';
  const dur = formatDuration(game.total_duration_ms);

  return (
    <button type="button" className={styles.gameRow} onClick={() => onClick(game.id)}>
      <span className={styles.time}>{hhmm}</span>
      <span className={`${styles.outcome} ${outcomeCls}`}>{outcomeText}</span>
      <span className={styles.gameColor}>{colorText}</span>
      <span className={styles.dur}>{dur}</span>
    </button>
  );
}
