import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth';

export default function Dashboard() {
  const { isAdmin, user, profile } = useAuth();
  const [s, setS] = useState(null);
  const [extra, setExtra] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      if (isAdmin) {
        const a = await supabase.from('dashboard_summary').select('*').single();
        const b = await supabase.from('category_word_counts').select('*');
        if (a.error || b.error) setError((a.error || b.error).message);
        setS(a.data); setExtra(b.data || []);
      } else {
        const a = await supabase.from('my_stats').select('*').single();
        const b = await supabase.from('quiz_attempts').select('*').eq('user_id', user.id)
          .order('taken_at', { ascending: false }).limit(5);
        if (a.error || b.error) setError((a.error || b.error).message);
        setS(a.data); setExtra(b.data || []);
      }
    })();
  }, [isAdmin, user.id]);

  if (error) return <p className="err">{error}</p>;
  if (!s) return <p className="mu">Loading your workspace…</p>;

  const cards = isAdmin
    ? [
        ['Words', s.total_words, '📚', 'indigo'],
        ['Categories', s.total_categories, '🗂️', 'sky'],
        ['Students', s.total_users, '🎓', 'emerald'],
        ['Word lists', s.total_lists, '📝', 'amber'],
        ['Quizzes taken', s.quiz_attempts, '🎮', 'indigo'],
        ['Average score', `${s.avg_score}%`, '🏆', 'emerald'],
      ]
    : [
        ['My lists', s.my_lists, '📝', 'indigo'],
        ['Learning', s.learning, '🌱', 'amber'],
        ['Mastered', s.mastered, '⭐', 'emerald'],
        ['Quizzes taken', s.quizzes_taken, '🎮', 'sky'],
        ['Average score', `${s.avg_score}%`, '🏆', 'emerald'],
      ];

  const firstName = (profile?.full_name || 'there').split(' ')[0];

  return (
    <section>
      <div className="dash-banner">
        <div>
          <h2>Welcome back, {firstName}!</h2>
          <p>{isAdmin ? 'Manage the vocabulary library and monitor student progress.' : 'Ready to level up your vocabulary today?'}</p>
        </div>
        <Link className="btn" to={isAdmin ? '/words' : '/quiz'}>
          {isAdmin ? '📚 Manage Words' : '🎮 Play a Quiz'}
        </Link>
      </div>
      <div className="grid">
        {cards.map(([l, v, icon, tone]) => (
          <div className="card" key={l} data-tone={tone}>
            <div className="kpi-top">
              <small>{l}</small>
              <span className="kpi-ico" aria-hidden="true">{icon}</span>
            </div>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <h3>{isAdmin ? 'Words per category' : 'Recent quizzes'}</h3>
      <div className="tw"><table>
        {isAdmin ? <>
          <thead><tr><th>Category</th><th>Words</th></tr></thead>
          <tbody>{extra.map((c) => <tr key={c.category_id}><td>{c.name}</td><td><strong>{c.word_count}</strong></td></tr>)}</tbody>
        </> : <>
          <thead><tr><th>Date</th><th>Score</th><th>Percent</th></tr></thead>
          <tbody>
            {extra.length === 0 && <tr><td colSpan="3" className="mu">No quizzes yet. Hit "Play a Quiz" above to start!</td></tr>}
            {extra.map((a) => {
              const pct = Math.round((a.score * 100) / a.total);
              return (
                <tr key={a.id}>
                  <td>{a.taken_at ? String(a.taken_at).slice(0, 10) : '—'}</td>
                  <td>{a.score} / {a.total}</td>
                  <td><span className={`badge ${pct >= 80 ? 'mastered' : pct >= 50 ? 'learning' : 'hard'}`}>{pct}%</span></td>
                </tr>
              );
            })}
          </tbody>
        </>}
      </table></div>
    </section>
  );
}
