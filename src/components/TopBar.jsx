import BishopLogo from './BishopLogo.jsx';
import styles from './TopBar.module.css';

export default function TopBar({ onNewGame, onHistory }) {
  return (
    <header className={styles.bar}>
      <div className={styles.brand}>
        <BishopLogo size={28} />
        <span className={styles.brandTitle}>Voice Chess</span>
      </div>
      <nav className={styles.nav}>
        <button type="button" className={styles.primary} onClick={onNewGame}>New Game</button>
        <button type="button" onClick={onHistory}>History</button>
      </nav>
    </header>
  );
}
