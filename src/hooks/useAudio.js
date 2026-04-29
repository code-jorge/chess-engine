import { useCallback, useEffect, useRef } from 'react';

export function useAudio() {
  const ctxRef = useRef(null);

  const unlock = useCallback(() => {
    if (!ctxRef.current) {
      try {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return;
        ctxRef.current = new Ctor();
      } catch (_) { return; }
    }
    if (ctxRef.current.state === 'suspended') {
      try { ctxRef.current.resume(); } catch (_) {}
    }
  }, []);

  useEffect(() => {
    const handler = () => unlock();
    const events = ['click', 'touchstart', 'keydown'];
    for (const e of events) window.addEventListener(e, handler, { passive: true });
    return () => {
      for (const e of events) window.removeEventListener(e, handler);
    };
  }, [unlock]);

  const playMoveSound = useCallback((isCapture) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      const f0 = isCapture ? 520 : 880;
      const f1 = isCapture ? 70  : 150;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + 0.06);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(isCapture ? 0.45 : 0.35, t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t); osc.stop(t + 0.12);

      const osc2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(f0 * 1.6, t);
      osc2.frequency.exponentialRampToValueAtTime(f1 * 1.2, t + 0.05);
      g2.gain.setValueAtTime(0, t);
      g2.gain.linearRampToValueAtTime(0.12, t + 0.002);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc2.connect(g2).connect(ctx.destination);
      osc2.start(t); osc2.stop(t + 0.1);
    } catch (_) {}
  }, []);

  return { unlock, playMoveSound };
}
