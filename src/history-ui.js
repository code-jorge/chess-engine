import { fetchMonth, fetchDay } from './api.js';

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

export function setupHistory(opts = {}) {
  const { onGameClick } = opts;

  const modal = document.getElementById('history-modal');
  const monthLabel = document.getElementById('history-month');
  const prevBtn = document.getElementById('history-prev');
  const nextBtn = document.getElementById('history-next');
  const grid = document.getElementById('history-grid');
  const dayHeader = document.getElementById('history-day-header');
  const dayList = document.getElementById('history-day-list');

  const today = new Date();
  let year = today.getFullYear();
  let month = today.getMonth();
  let selectedDate = null;
  let monthData = {};
  let monthToken = 0;
  let dayToken = 0;

  async function loadMonth() {
    const myToken = ++monthToken;
    monthLabel.textContent = MONTH_NAMES[month] + ' ' + year;
    grid.innerHTML = '';
    const yyyyMm = year + '-' + pad2(month + 1);
    try {
      const rows = await fetchMonth(yyyyMm);
      if (myToken !== monthToken) return;
      monthData = {};
      for (const r of rows) monthData[r.day] = r.count;
    } catch (_) {
      if (myToken !== monthToken) return;
      monthData = {};
    }
    renderGrid();
  }

  function renderGrid() {
    grid.innerHTML = '';
    for (const d of DOW_SHORT) {
      const el = document.createElement('div');
      el.className = 'cal-dow';
      el.textContent = d;
      grid.appendChild(el);
    }
    const firstOfMonth = new Date(year, month, 1);
    const leadingBlanks = (firstOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    for (let i = 0; i < leadingBlanks; i++) {
      const el = document.createElement('div');
      el.className = 'cal-cell empty';
      grid.appendChild(el);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const el = document.createElement('div');
      el.className = 'cal-cell';
      el.textContent = String(d);
      const dateStr = year + '-' + pad2(month + 1) + '-' + pad2(d);
      if (monthData[dateStr]) el.classList.add('has-games');
      if (dateStr === selectedDate) el.classList.add('selected');
      el.addEventListener('click', () => selectDate(dateStr));
      grid.appendChild(el);
    }
  }

  async function selectDate(dateStr) {
    const myToken = ++dayToken;
    selectedDate = dateStr;
    renderGrid();
    dayHeader.textContent = formatLongDate(dateStr);
    dayList.innerHTML = '<div class="cal-empty">Loading…</div>';
    let games;
    try {
      games = await fetchDay(dateStr);
    } catch (_) {
      if (myToken !== dayToken) return;
      dayList.innerHTML = '<div class="cal-empty">Could not load games.</div>';
      return;
    }
    if (myToken !== dayToken) return;
    if (!games.length) {
      dayList.innerHTML = '<div class="cal-empty">No games on this day.</div>';
      return;
    }
    dayList.innerHTML = '';
    for (const g of games) {
      const row = document.createElement('div');
      row.className = 'cal-game';

      const t = new Date(g.played_at);
      const hhmm = pad2(t.getHours()) + ':' + pad2(t.getMinutes());

      let outcomeText = 'Draw';
      let outcomeClass = 'draw';
      if (g.result === 'human') { outcomeText = 'You won'; outcomeClass = 'won'; }
      else if (g.result === 'engine') { outcomeText = 'You lost'; outcomeClass = 'lost'; }

      const colorText = g.human_color === 'w' ? 'as White' : 'as Black';
      const dur = formatDuration(g.total_duration_ms);

      const timeEl = document.createElement('span');
      timeEl.className = 'cal-time';
      timeEl.textContent = hhmm;

      const outcomeEl = document.createElement('span');
      outcomeEl.className = 'cal-outcome ' + outcomeClass;
      outcomeEl.textContent = outcomeText;

      const colorEl = document.createElement('span');
      colorEl.className = 'cal-color';
      colorEl.textContent = colorText;

      const durEl = document.createElement('span');
      durEl.className = 'cal-dur';
      durEl.textContent = dur;

      row.appendChild(timeEl);
      row.appendChild(outcomeEl);
      row.appendChild(colorEl);
      row.appendChild(durEl);

      row.addEventListener('click', () => {
        if (onGameClick) onGameClick(g.id);
      });
      dayList.appendChild(row);
    }
  }

  prevBtn.addEventListener('click', () => {
    month--;
    if (month < 0) { month = 11; year--; }
    selectedDate = null;
    dayHeader.textContent = '';
    dayList.innerHTML = '<div class="cal-empty">Pick a highlighted day to see games.</div>';
    loadMonth();
  });
  nextBtn.addEventListener('click', () => {
    month++;
    if (month > 11) { month = 0; year++; }
    selectedDate = null;
    dayHeader.textContent = '';
    dayList.innerHTML = '<div class="cal-empty">Pick a highlighted day to see games.</div>';
    loadMonth();
  });

  return {
    open() {
      modal.classList.add('show');
      loadMonth();
    },
    close() {
      modal.classList.remove('show');
      monthToken++;
      dayToken++;
    },
  };
}
