import { Link, NavLink, useNavigate } from 'react-router-dom';
import BishopLogo from './BishopLogo.jsx';
import styles from './TopBar.module.css';

export default function TopBar() {
  const navigate = useNavigate();
  return (
    <header className={styles.bar}>
      <Link to="/" className={styles.brand}>
        <BishopLogo size={28} />
        <span className={styles.brandTitle}>Voice Chess</span>
      </Link>
      <nav className={styles.nav}>
        <button
          type="button"
          className={styles.primary}
          onClick={() => navigate('/?new=1')}
        >
          New Game
        </button>
        <NavLink
          to="/history"
          className={({ isActive }) => `${styles.linkBtn} ${isActive ? styles.active : ''}`}
        >
          History
        </NavLink>
      </nav>
    </header>
  );
}
