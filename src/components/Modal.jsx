import { useEffect } from 'react';
import styles from './Modal.module.css';

export default function Modal({ open, onClose, children, className = '', closeOnOverlayClick = false }) {
  useEffect(() => {
    if (!open || !onClose) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={styles.overlay}
      onClick={closeOnOverlayClick ? (e) => { if (e.target === e.currentTarget) onClose?.(); } : undefined}
    >
      <div className={`${styles.modal} ${className}`} role="dialog" aria-modal="true">
        {children}
      </div>
    </div>
  );
}

export const modalStyles = styles;
