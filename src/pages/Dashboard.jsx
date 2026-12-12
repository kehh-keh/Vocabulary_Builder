import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth';

export default function Dashboard() {
  const { isAdmin, user } = useAuth();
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
  if (!s) return <p>Loading…</p>;

  const cards = isAdmin
    ? [['Words', s.total_words], ['Categories', s.total_categories], ['Students', s.total_users],
       ['Word lists', s.total_lists], ['Quizzes taken', s.quiz_attempts], ['Average score', `${s.avg_score}%`]]
    : [['My lists', s.my_lists], ['Learning', s.learning], ['Mastered', s.mastered],
       ['Quizzes taken', s.quizzes_taken], ['Average score', `${s.avg_score}%`]];

  return (
    <section>
      <h2>Dashboard</h2>
      <div className="grid">{cards.map(([l, v]) => <div className="card" key={l}><small>{l}</small><strong>{v}</strong></div>)}</div>
      <h3>{isAdmin ? 'Words per category' : 'Recent quizzes'}</h3>
      <div className="tw"><table>
        {isAdmin ? <>
          <thead><tr><th>Category</th><th>Words</th></tr></thead>
          <tbody>{extra.map((c) => <tr key={c.category_id}><td>{c.name}</td><td>{c.word_count}</td></tr>)}</tbody>
        </> : <>
          <thead><tr><th>Date</th><th>Score</th><th>Percent</th></tr></thead>
          <tbody>
            {extra.length === 0 && <tr><td colSpan="3" className="mu">No quizzes yet. Try one from the Quiz tab.</td></tr>}
            {extra.map((a) => <tr key={a.id}><td>{a.taken_at.slice(0, 10)}</td><td>{a.score} / {a.total}</td>
              <td>{Math.round((a.score * 100) / a.total)}%</td></tr>)}
          </tbody>
        </>}
      </table></div>
    </section>
  );
}
