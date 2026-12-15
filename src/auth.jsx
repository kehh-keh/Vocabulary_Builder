import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from './lib/supabase';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (!data.session) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (!s) {
        setProfile(null);
        setProfileError('');
        setLoading(false);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const uid = session?.user?.id;
  useEffect(() => {
    if (!uid) return;
    setLoading(true);
    setProfileError('');
    supabase.from('profiles').select('*').eq('id', uid).maybeSingle()
      .then(({ data, error }) => {
        setProfile(data);
        setProfileError(error ? error.message
          : !data ? 'No profile found for this account. Re-run schema.sql (backfill) in Supabase.' : '');
        setLoading(false);
      });
  }, [uid]);

  const value = {
    user: session?.user ?? null,
    profile,
    profileError,
    isAdmin: profile?.role === 'admin',
    loading,
    signOut: () => supabase.auth.signOut(),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
