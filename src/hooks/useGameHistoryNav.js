import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchDay, fetchMonth } from '../api.js';

function pad2(n) { return String(n).padStart(2, '0'); }

export function useGameHistoryNav({ open }) {
  const today = useRef(new Date());
  const [year, setYear] = useState(today.current.getFullYear());
  const [month, setMonth] = useState(today.current.getMonth());
  const [monthData, setMonthData] = useState({});
  const [selectedDate, setSelectedDate] = useState(null);
  const [dayGames, setDayGames] = useState(null);
  const [dayLoading, setDayLoading] = useState(false);
  const [dayError, setDayError] = useState(null);

  const monthTokenRef = useRef(0);
  const dayTokenRef = useRef(0);

  const loadMonth = useCallback(async (y, m) => {
    const myToken = ++monthTokenRef.current;
    const yyyyMm = y + '-' + pad2(m + 1);
    try {
      const rows = await fetchMonth(yyyyMm);
      if (myToken !== monthTokenRef.current) return;
      const data = {};
      for (const r of rows) data[r.day] = r.count;
      setMonthData(data);
    } catch (_) {
      if (myToken !== monthTokenRef.current) return;
      setMonthData({});
    }
  }, []);

  // Load month when modal opens or year/month changes (only when open).
  useEffect(() => {
    if (!open) return;
    loadMonth(year, month);
  }, [open, year, month, loadMonth]);

  // Cancel pending loads on close.
  useEffect(() => {
    if (open) return;
    monthTokenRef.current += 1;
    dayTokenRef.current += 1;
    setSelectedDate(null);
    setDayGames(null);
    setDayError(null);
  }, [open]);

  const selectDate = useCallback(async (dateStr) => {
    const myToken = ++dayTokenRef.current;
    setSelectedDate(dateStr);
    setDayGames(null);
    setDayError(null);
    setDayLoading(true);
    try {
      const games = await fetchDay(dateStr);
      if (myToken !== dayTokenRef.current) return;
      setDayGames(games);
    } catch (_) {
      if (myToken !== dayTokenRef.current) return;
      setDayError('Could not load games.');
    } finally {
      if (myToken === dayTokenRef.current) setDayLoading(false);
    }
  }, []);

  const goPrev = useCallback(() => {
    setSelectedDate(null);
    setDayGames(null);
    if (month === 0) { setMonth(11); setYear(y => y - 1); }
    else setMonth(m => m - 1);
  }, [month]);

  const goNext = useCallback(() => {
    setSelectedDate(null);
    setDayGames(null);
    if (month === 11) { setMonth(0); setYear(y => y + 1); }
    else setMonth(m => m + 1);
  }, [month]);

  return {
    year, month, monthData,
    selectedDate, dayGames, dayLoading, dayError,
    selectDate, goPrev, goNext,
  };
}
