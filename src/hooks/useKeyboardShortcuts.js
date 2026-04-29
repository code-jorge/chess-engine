import { useEffect } from 'react';

export function useKeyboardShortcuts({ isPreviewing, onPrev, onNext, onEsc }) {
  useEffect(() => {
    const handler = (e) => {
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); onPrev?.(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); onNext?.(); }
      else if (e.key === 'Escape' && isPreviewing) { e.preventDefault(); onEsc?.(); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isPreviewing, onPrev, onNext, onEsc]);
}
