import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth';

// Per-row controls on the Words page: add to one of my lists, or mark study status.
export default function WordActions({ word }) {
  const { user } = useAuth();
  const [lists, setLists] = useState([]);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    supabase.from('word_lists').select('id,title').eq('owner_id', user.id).order('title')
      .then(({ data }) => setLists(data || []));
  }, [user.id]);

  async function addToList(e) {
    const list_id = e.target.value; e.target.value = '';
    if (!list_id) return;
    const { error } = await supabase.from('word_list_items')
      .upsert({ list_id, word_id: word.id }, { onConflict: 'list_id,word_id', ignoreDuplicates: true });
    setMsg(error ? error.message : 'Added to list');
  }
  async function mark(e) {
    const status = e.target.value; e.target.value = '';
    if (!status) return;
    const { error } = await supabase.from('study_progress')
      .upsert({ user_id: user.id, word_id: word.id, status }, { onConflict: 'user_id,word_id' });
    setMsg(error ? error.message : `Marked ${status}`);
  }

  return (
    <span className="wa">
      <select defaultValue="" onChange={addToList}>
        <option value="">+ Add to list</option>
        {lists.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
      </select>
      <select defaultValue="" onChange={mark}>
        <option value="">Mark as…</option>
        <option value="learning">learning</option>
        <option value="mastered">mastered</option>
      </select>
      {msg && <small className="ok">{msg}</small>}
    </span>
  );
}
