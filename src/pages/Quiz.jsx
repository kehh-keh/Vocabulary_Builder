import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth';

const shuffle = (a) => [...a].sort(() => Math.random() - 0.5);

export default function Quiz() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const [lists, setLists] = useState([]);
  const [sel, setSel] = useState(params.get('list') || '');
  const [qs, setQs] = useState(null);
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.from('word_lists').select('id,title').eq('owner_id', user.id).order('title')
      .then(({ data }) => setLists(data || []));
  }, [user.id]);

  async function start() {
    setError(''); setDone(false); setI(0); setScore(0); setPicked(null);
    const all = (await supabase.from('words').select('word')).data?.map((w) => w.word) || [];
    let pool;
    if (sel) {
      const { data } = await supabase.from('word_list_items').select('words(word, definition)').eq('list_id', sel);
      pool = (data || []).map((x) => x.words);
    } else {
      pool = (await supabase.from('words').select('word, definition')).data || [];
    }
    if (all.length < 4) return setError('The dictionary needs at least 4 words for a quiz.');
    if (pool.length === 0) return setError('That list has no words yet.');
    setQs(shuffle(pool).slice(0, 10).map((w) => ({
      definition: w.definition, answer: w.word,
      options: shuffle([w.word, ...shuffle(all.filter((x) => x !== w.word)).slice(0, 3)]),
    })));
  }

  function choose(opt) {
    if (picked) return;
    setPicked(opt);
    if (opt === qs[i].answer) setScore((s) => s + 1);
  }

  async function next() {
    if (i + 1 < qs.length) { setI(i + 1); setPicked(null); return; }
    const { error: err } = await supabase.from('quiz_attempts')
      .insert({ user_id: user.id, list_id: sel || null, score, total: qs.length });
    if (err) setError(err.message);
    setDone(true);
  }

  if (!qs || done) return (
    <section>
      <h2>Quiz</h2>
      {done && <div className="card"><h3>Finished!</h3><p>You scored {score} out of {qs.length}.</p></div>}
      <div className="bar">
        <select value={sel} onChange={(e) => setSel(e.target.value)}>
          <option value="">All words</option>
          {lists.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
        </select>
        <button className="btn" onClick={start}>{done ? 'Try again' : 'Start quiz'}</button>
      </div>
      {error && <p className="err">{error}</p>}
    </section>
  );

  const q = qs[i];
  return (
    <section>
      <h2>Question {i + 1} of {qs.length}</h2>
      <div className="card"><p><small className="mu">Which word matches this definition?</small></p><p><b>{q.definition}</b></p></div>
      <div className="opts">
        {q.options.map((o) => (
          <button key={o} onClick={() => choose(o)}
            className={`ghost opt ${picked ? (o === q.answer ? 'right' : o === picked ? 'wrong' : '') : ''}`}>{o}</button>))}
      </div>
      {picked && <p><button className="btn" onClick={next}>{i + 1 < qs.length ? 'Next' : 'Finish'}</button></p>}
      {error && <p className="err">{error}</p>}
    </section>
  );
}
