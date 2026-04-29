import { Route, Routes } from 'react-router-dom';

import TopBar from './components/TopBar.jsx';
import PlayPage from './pages/PlayPage.jsx';
import HistoryPage from './pages/HistoryPage.jsx';
import GamePage from './pages/GamePage.jsx';

import './styles/tokens.css';

export default function App() {
  return (
    <>
      <TopBar />
      <Routes>
        <Route path="/" element={<PlayPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/games/:id" element={<GamePage />} />
        <Route path="*" element={<PlayPage />} />
      </Routes>
    </>
  );
}
