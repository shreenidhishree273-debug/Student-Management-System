import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase } from './supabase';
import { createDemoAccount, findDemoUser, readSession, updateRow, writeSession, isDemo } from './db';
import type { Profile } from '../types';

export interface SignUpInput {
  full_name: string;
  email: string;
  password: string;
}

interface AuthValue {
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  /** Creates the account and signs in, unless email confirmation is required. */
  signUp: (input: SignUpInput) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  updateProfile: (patch: Partial<Profile>) => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

async function fetchSupabaseProfile(userId: string): Promise<Profile> {
  const { data, error } = await supabase!.from('profiles').select('*').eq('id', userId).single();
  if (error || !data) {
    throw new Error(
      'Signed in, but no profile is linked to this account. Ask the administrator to add a row in the "profiles" table for this user.',
    );
  }
  return data as Profile;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!supabase) {
      setProfile(readSession());
      setLoading(false);
      return;
    }

    let active = true;
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (data.session?.user) {
          try {
            const next = await fetchSupabaseProfile(data.session.user.id);
            if (active) setProfile(next);
          } catch {
            if (active) setProfile(null);
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) {
        setProfile(null);
      }
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw new Error(error.message);
      if (!data.user) throw new Error('Unable to sign in. Please try again.');
      const next = await fetchSupabaseProfile(data.user.id);
      setProfile(next);
      return;
    }

    const user = findDemoUser(email);
    if (!user || user.password !== password) {
      throw new Error('Incorrect email or password.');
    }
    const { password: _password, ...safeProfile } = user;
    setProfile(safeProfile);
    writeSession(safeProfile);
  }, []);

  const signUp = useCallback(async ({ full_name, email, password }: SignUpInput) => {
    const name = full_name.trim();
    const address = email.trim();

    if (supabase) {
      const { data, error } = await supabase.auth.signUp({
        email: address,
        password,
        options: { data: { full_name: name, role: 'faculty' } },
      });
      if (error) throw new Error(error.message);
      // With email confirmation enabled Supabase returns no session until the
      // user clicks the link in their inbox.
      if (!data.session?.user) return { needsEmailConfirmation: true };
      const next = await fetchSupabaseProfile(data.session.user.id);
      setProfile(next);
      return { needsEmailConfirmation: false };
    }

    const created = createDemoAccount({ full_name: name, email: address, password });
    const { password: _password, ...safeProfile } = created;
    setProfile(safeProfile);
    writeSession(safeProfile);
    return { needsEmailConfirmation: false };
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
    } else {
      writeSession(null);
    }
    setProfile(null);
  }, []);

  const updateProfile = useCallback(
    async (patch: Partial<Profile>) => {
      if (!profile) throw new Error('You are not signed in.');
      const updated = await updateRow<Profile & { id: string }>('profiles', profile.id, patch);
      const next = { ...profile, ...updated };
      setProfile(next);
      if (isDemo) writeSession(next);
    },
    [profile],
  );

  const value = useMemo<AuthValue>(
    () => ({ profile, loading, signIn, signUp, signOut, updateProfile }),
    [profile, loading, signIn, signUp, signOut, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
