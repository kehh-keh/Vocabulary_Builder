import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';

const REMEMBER_KEY = 'vb_remember_email';

function loadRememberedEmail() {
  try {
    return localStorage.getItem(REMEMBER_KEY) || '';
  } catch {
    return '';
  }
}

export default function Login({ mode = 'login' }) {
  const initialEmail = loadRememberedEmail();
  const [f, setF] = useState({ name: '', email: initialEmail, password: '' });
  const [remember, setRemember] = useState(Boolean(initialEmail));
  const [showPw, setShowPw] = useState(false);
  const [msg, setMsg] = useState('');
  const [okMsg, setOkMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    setMsg('');
    setOkMsg('');
  }, [mode]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    setOkMsg('');

    const email = f.email.trim();

    try {
      if (remember && email) localStorage.setItem(REMEMBER_KEY, email);
      else localStorage.removeItem(REMEMBER_KEY);
    } catch {
      // Ignore storage restriction
    }

    if (mode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email, password: f.password });
      if (error) {
        setMsg(
          error.message === 'Invalid login credentials'
            ? 'Invalid login credentials. Check your email/password or make sure this account is registered & confirmed.'
            : error.message
        );
      }
    } else {
      if (!f.name.trim()) {
        setMsg('Please enter your full name.');
        setBusy(false);
        return;
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password: f.password,
        options: {
          data: { full_name: f.name.trim() },
          emailRedirectTo: `${window.location.origin}/login`,
        },
      });
      if (error) setMsg(error.message);
      else if (data?.user?.identities?.length === 0) {
        setMsg('This email is already registered. Please log in instead.');
      } else if (!data.session) {
        setOkMsg('Account created. Check your email to confirm, then log in.');
      }
    }
    setBusy(false);
  }

  return (
    <section className="auth-panel">
      <div className="auth-head">
        <h1>Vocabulary Builder</h1>
      </div>

      <div className="auth-card">
        <h2>{mode === 'login' ? 'Welcome Back!' : 'Create Account'}</h2>
        <p className="auth-card-sub">
          {mode === 'login' ? 'Log in to continue your vocabulary journey.' : 'Sign up to start building your vocabulary.'}
        </p>

        <form className="auth-form" onSubmit={submit}>
          {mode === 'register' && (
            <div className="auth-field">
              <label htmlFor="auth-name">Full Name</label>
              <div className="input-icon-wrap">
                <span className="input-icon-left" aria-hidden="true">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                </span>
                <input id="auth-name" placeholder="Your full name" value={f.name} onChange={set('name')} required />
              </div>
            </div>
          )}

          <div className="auth-field">
            <label htmlFor="auth-email">Email</label>
            <div className="input-icon-wrap">
              <span className="input-icon-left" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="4" width="20" height="16" rx="2" />
                  <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                </svg>
              </span>
              <input id="auth-email" type="email" autoComplete="email" placeholder="you@example.com" value={f.email} onChange={set('email')} required />
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="auth-password">Password</label>
            <div className="input-icon-wrap has-right">
              <span className="input-icon-left" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              </span>
              <input
                id="auth-password"
                type={showPw ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder="Your password (min. 6 characters)"
                minLength={6}
                value={f.password}
                onChange={set('password')}
                required
              />
              <button
                type="button"
                className="input-eye-btn"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? 'Hide password' : 'Show password'}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              </button>
            </div>
          </div>

          {mode === 'login' && (
            <label className="auth-remember">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              <span>Remember me</span>
            </label>
          )}

          <button className="btn auth-submit" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'login' ? '→ Login' : '→ Create account'}
          </button>

          {msg && <p className="err" style={{ margin: '4px 0 0' }}>{msg}</p>}
          {okMsg && <p className="ok" style={{ margin: '4px 0 0' }}>{okMsg}</p>}
        </form>

        <p className="auth-switch">
          {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}{' '}
          <Link to={mode === 'login' ? '/signup' : '/login'}>
            {mode === 'login' ? 'Sign Up' : 'Log in'}
          </Link>
        </p>
      </div>
    </section>
  );
}