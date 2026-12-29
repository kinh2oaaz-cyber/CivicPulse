import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { supabase, supabaseConfigured } from '@/lib/supabase';
import { api } from '@/lib/api';
import type { Profile } from '@/types';

interface AuthContextValue {
  profile: Profile | null;
  loading: boolean;
  configured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  devSignIn: (role: 'citizen' | 'moderator' | 'admin') => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = async () => {
    try {
      const me = await api.get<Profile>('/auth/me');
      setProfile(me);
    } catch {
      setProfile(null);
    }
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        if (supabase) {
          const { data } = await supabase.auth.getSession();
          if (data.session && mounted) await refreshProfile();
        } else {
          const token = localStorage.getItem('cp_dev_token');
          if (token && mounted) await refreshProfile();
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    const { data: sub } = supabase?.auth.onAuthStateChange(async (_event, session) => {
      if (session) await refreshProfile();
      else setProfile(null);
    }) || { data: { subscription: { unsubscribe: () => {} } } };

    return () => { mounted = false; sub.subscription.unsubscribe(); };
  }, []);

  const signIn = async (email: string, password: string) => {
    if (!supabase) throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    await refreshProfile();
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    if (!supabase) throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    if (error) throw error;
  };

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut();
    localStorage.removeItem('cp_dev_token');
    setProfile(null);
  };

  const devSignIn = async (role: 'citizen' | 'moderator' | 'admin') => {
    // Works only when backend AUTH_DEV_BYPASS=true and app_env != production.
    const ids: Record<string, string> = {
      citizen: '11111111-1111-1111-1111-111111111111',
      moderator: '22222222-2222-2222-2222-222222222222',
      admin: '33333333-3333-3333-3333-333333333333',
    };
    const token = `dev:${ids[role]}:${role}@civicpulse.local:${role}`;
    localStorage.setItem('cp_dev_token', token);
    await refreshProfile();
  };

  return (
    <AuthContext.Provider value={{ profile, loading, configured: supabaseConfigured, signIn, signUp, signOut, refreshProfile, devSignIn }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
