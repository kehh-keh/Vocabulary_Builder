import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import { configured } from './lib/supabase';
import Crud from './components/Crud';
import WordActions from './components/WordActions';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import ListDetail from './pages/ListDetail';
import Quiz from './pages/Quiz';
import * as cfg from './config';

function Guard({ role, children }) {
  const { isAdmin } = useAuth();
  const allowed = role === 'admin' ? isAdmin : !isAdmin;
  return allowed ? children : <Navigate to="/dashboard" replace />;
}

export default function App() {
  const { user, profile, profileError, isAdmin, loading, signOut } = useAuth();

  if (!configured) return <div className="auth"><p className="err">Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. See README.md.</p></div>;
  if (loading) return <p className="center">Loading…</p>;
  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login mode="login" />} />
        <Route path="/signup" element={<Login mode="register" />} />
        <Route path="/register" element={<Navigate to="/signup" replace />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }
  if (!profile) return (
    <div className="auth">
      <p className="err">{profileError || 'Could not load your profile.'}</p>
      <button className="ghost" onClick={signOut}>Log out</button>
    </div>
  );

  const links = isAdmin
    ? [['dashboard', 'Dashboard', '📊'], ['words', 'Words', '📚'], ['categories', 'Categories', '🗂️'], ['results', 'Quiz Results', '🏆']]
    : [['dashboard', 'Dashboard', '📊'], ['words', 'Words', '📚'], ['lists', 'My Lists', '📝'], ['progress', 'My Progress', '📈'],
       ['quiz', 'Quiz', '🎮'], ['results', 'Quiz Results', '🏆']];

  const initial = (profile.full_name || 'U').trim()[0].toUpperCase();

  return (
    <>
      <header>
        <div className="brand">
          <span className="brand-icon" aria-hidden="true">✨</span>
          <b>Vocabulary Builder</b>
        </div>
        <span className="user-pill">
          <span className="avatar" aria-hidden="true">{initial}</span>
          {profile.full_name} · {profile.role}
        </span>
        <button className="ghost" onClick={signOut}>Log out</button>
      </header>
      <nav>{links.map(([to, label, icon]) => <NavLink key={to} to={`/${to}`}><span aria-hidden="true">{icon}</span>{label}</NavLink>)}</nav>
      <main>
        <Routes>
          <Route path="/login" element={<Navigate to="/dashboard" replace />} />
          <Route path="/signup" element={<Navigate to="/dashboard" replace />} />
          <Route path="/register" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/words" element={<Crud key="words" cfg={cfg.words} extra={isAdmin ? null : (r) => <WordActions word={r} />} />} />
          <Route path="/categories" element={<Guard role="admin"><Crud key="categories" cfg={cfg.categories} /></Guard>} />
          <Route path="/lists" element={<Guard role="user"><Crud key="word_lists" cfg={cfg.lists} /></Guard>} />
          <Route path="/lists/:id" element={<Guard role="user"><ListDetail /></Guard>} />
          <Route path="/progress" element={<Guard role="user"><Crud key="study_progress" cfg={cfg.progress} /></Guard>} />
          <Route path="/quiz" element={<Guard role="user"><Quiz /></Guard>} />
          <Route path="/results" element={<Crud key="quiz_attempts" cfg={cfg.attempts} />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </main>
    </>
  );
}
