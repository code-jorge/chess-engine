import { useCallback, useEffect, useRef, useState } from 'react';
import { LANGUAGES } from '../utils/constants.js';
import { parsePromotionOnly, parseVoiceMove } from '../utils/analysis.js';

export function useVoice({ lang, isGameOver, isPreviewing, pendingPromotion, attemptMove, completePromotion }) {
  const recRef = useRef(null);
  const [supported, setSupported] = useState(true);
  const [active, setActive] = useState(false);
  const [listening, setListening] = useState(false);
  const [statusText, setStatusText] = useState('Voice recognition disabled');

  // Stable refs so SR handlers see fresh values.
  const langRef = useRef(lang);
  const activeRef = useRef(active);
  const listeningRef = useRef(listening);
  const isGameOverRef = useRef(isGameOver);
  const isPreviewingRef = useRef(isPreviewing);
  const pendingPromotionRef = useRef(pendingPromotion);
  const attemptMoveRef = useRef(attemptMove);
  const completePromotionRef = useRef(completePromotion);
  useEffect(() => { langRef.current = lang; if (recRef.current) recRef.current.lang = lang; }, [lang]);
  useEffect(() => { activeRef.current = active; }, [active]);
  useEffect(() => { listeningRef.current = listening; }, [listening]);
  useEffect(() => { isGameOverRef.current = isGameOver; }, [isGameOver]);
  useEffect(() => { isPreviewingRef.current = isPreviewing; }, [isPreviewing]);
  useEffect(() => { pendingPromotionRef.current = pendingPromotion; }, [pendingPromotion]);
  useEffect(() => { attemptMoveRef.current = attemptMove; }, [attemptMove]);
  useEffect(() => { completePromotionRef.current = completePromotion; }, [completePromotion]);

  useEffect(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setSupported(false);
      setStatusText('Voice not supported in this browser');
      return;
    }
    const rec = new SR();
    rec.continuous = false;
    rec.interimResults = false;
    rec.maxAlternatives = 4;
    rec.lang = langRef.current;
    recRef.current = rec;

    rec.onstart = () => {
      setListening(true);
      setStatusText((LANGUAGES[langRef.current] || LANGUAGES['en-US']).msgListening);
    };
    rec.onend = () => {
      setListening(false);
      if (activeRef.current && !isGameOverRef.current) {
        setTimeout(() => {
          if (!activeRef.current || listeningRef.current || isGameOverRef.current) return;
          rec.lang = langRef.current;
          try { rec.start(); } catch (_) {}
        }, 120);
      }
    };
    rec.onerror = (e) => {
      const errKind = e && e.error;
      if (activeRef.current && (errKind === 'no-speech' || errKind === 'aborted')) return;
      setStatusText('Voice error: ' + (errKind || 'unknown'));
      if (errKind === 'not-allowed' || errKind === 'service-not-allowed') {
        setActive(false);
      }
    };
    rec.onresult = (event) => {
      if (isPreviewingRef.current) return;
      const langObj = LANGUAGES[langRef.current] || LANGUAGES['en-US'];
      const alts = [];
      for (let i = 0; i < event.results[0].length; i++) alts.push(event.results[0][i].transcript);
      const heard = alts[0] || '';
      setStatusText(langObj.msgHeard + '"' + heard + '"');

      if (pendingPromotionRef.current) {
        let piece = null;
        for (const alt of alts) { piece = parsePromotionOnly(alt, langRef.current); if (piece) break; }
        if (piece) completePromotionRef.current?.(piece);
        else setStatusText(langObj.msgHeard + '"' + heard + '" — ' + langObj.msgPromptPromote);
        return;
      }

      for (const alt of alts) {
        const parsed = parseVoiceMove(alt, langRef.current);
        if (!parsed) continue;
        const r = attemptMoveRef.current?.(parsed.from, parsed.to, parsed.promotion);
        if (r && r.ok) {
          setStatusText(langObj.msgHeard + '"' + heard + '" ✓ ' + parsed.from + '→' + parsed.to);
          return;
        }
        if (!pendingPromotionRef.current) {
          setStatusText(langObj.msgInvalid + parsed.from + '→' + parsed.to + ' (heard "' + heard + '")');
          return;
        }
        return;
      }
      setStatusText(langObj.msgHeard + '"' + heard + '" — ' + langObj.msgNoMove);
    };

    return () => {
      try { rec.stop(); } catch (_) {}
      recRef.current = null;
    };
  }, []);

  // When the game ends, drop voice mode and stop listening.
  useEffect(() => {
    if (isGameOver && active) {
      setActive(false);
      try { recRef.current?.stop(); } catch (_) {}
    }
  }, [isGameOver, active]);

  const toggle = useCallback(() => {
    const rec = recRef.current;
    if (!rec) return;
    if (active) {
      setActive(false);
      try { rec.stop(); } catch (_) {}
    } else {
      if (isGameOverRef.current) return;
      setActive(true);
      rec.lang = langRef.current;
      try { rec.start(); } catch (_) {}
    }
  }, [active]);

  return { supported, active, listening, statusText, toggle, setStatusText };
}
