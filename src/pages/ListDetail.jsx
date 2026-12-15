import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';

export default function ListDetail() {
  const { id } = useParams();
  const [list, setList] = useState(null);
  const [items, setItems] = useState([]);
  const [allWords, setAllWords] = useState([]);
  const [pick, setPick] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const a = await supabase.from('word_lists').select('*').eq('id', id).single();
    const b = await supabase.from('word_list_items').select('word_id, added_at, words(word, definition)').eq('list_id', id);
    const c = await supabase.from('words').select('id,word').order('word');
    if (a.error) setError(a.error.message);
    setList(a.data); setItems(b.data || []); setAllWords(c.data || []);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function add() {
    if (!pick) return;
    const { error: err } = await supabase.from('word_list_items').insert({ list_id: id, word_id: pick });
    setError(err ? (err.code === '23505' ? 'That word is already in this list.' : err.message) : '');
    setPick(''); load();
  }
  async function remove(wordId) {
    if (!window.confirm('Remove this word from the list?')) return;
    const { error: err } = await supabase.from('word_list_items').delete().eq('list_id', id).eq('word_id', wordId);
    if (err) setError(err.message); else load();
  }

  if (!list) return <p>{error || 'Loading…'}</p>;
  const inList = new Set(items.map((i) => i.word_id));
  return (
    <section>
      <p><Link to="/lists">← Back to lists</Link></p>
      <h2>{list.title}</h2>
      {list.description && <p className="mu">{list.description}</p>}
      {error && <p className="err">{error}</p>}
      <div className="bar">
        <select value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Choose a word to add…</option>
          {allWords.filter((w) => !inList.has(w.id)).map((w) => <option key={w.id} value={w.id}>{w.word}</option>)}
        </select>
        <button className="btn" onClick={add}>Add word</button>
        <Link className="btn" to={`/quiz?list=${id}`}>Quiz this list</Link>
      </div>
      <div className="tw"><table>
        <thead><tr><th>Word</th><th>Definition</th><th /></tr></thead>
        <tbody>
          {items.length === 0 && <tr><td colSpan="3" className="mu">No words in this list yet.</td></tr>}
          {items.map((i) => <tr key={i.word_id}><td>{i.words?.word}</td><td className="wrap">{i.words?.definition}</td>
            <td className="act"><button className="ghost danger" onClick={() => remove(i.word_id)}>Remove</button></td></tr>)}
        </tbody></table></div>
    </section>
  );
}
