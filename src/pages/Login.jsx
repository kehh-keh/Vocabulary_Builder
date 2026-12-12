import { useState } from 'react';
import { supabase } from '../lib/supabase';

export default function Login() {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault(); setBusy(true); setMsg('');
    if (mode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email: f.email, password: f.password });
      if (error) setMsg(error.message);
    } else {
      if (!f.name.trim()) { setMsg('Please enter your full name.'); setBusy(false); return; }
      const { data, error } = await supabase.auth.signUp({
        email: f.email, password: f.password, options: { data: { full_name: f.name.trim() } },
      });
      if (error) setMsg(error.message);
      else if (!data.session) setMsg('Account created. Check your email to confirm, then log in.');
    }
    setBusy(false);
  }

  return (
    <div className="auth">
      <div className="auth-head">
        <div className="auth-logo" aria-hidden="true">✨</div>
        <h1>Vocabulary Builder</h1>
        <p className="auth-sub">Learn new words, build lists, and challenge yourself.</p>
      </div>
      <form className="card" onSubmit={submit}>
        {mode === 'register' && <input placeholder="Full name" value={f.name} onChange={set('name')} required />}
        <input type="email" placeholder="Email" value={f.email} onChange={set('email')} required />
        <input type="password" placeholder="Password (min. 6 characters)" minLength={6} value={f.password} onChange={set('password')} required />
        <button className="btn" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}</button>
        <button type="button" className="ghost" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setMsg(''); }}>
          {mode === 'login' ? 'Create a new account' : 'I already have an account'}
        </button>
        {msg && <p className="err">{msg}</p>}
      </form>
    </div>
  );
}
