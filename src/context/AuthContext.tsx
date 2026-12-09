import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { type BackendMode, dataClient, getSavedToken, saveToken } from '../services/dataClient';
import type { ThemeMode, User, UserSettings } from '../types';

interface AuthContextValue {
  user: User | null;
  settings: UserSettings | null;
  loading: boolean;
  backendMode: BackendMode;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  updateProfile: (patch: { name?: string; bio?: string; avatarColor?: string }) => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function applyThemeToDocument(theme: ThemeMode): void {
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else if (theme === 'light') {
    root.classList.remove('dark');
  } else {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    root.classList.toggle('dark', prefersDark);
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [backendMode, setBackendMode] = useState<BackendMode>('api');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const token = getSavedToken();
        if (!token) {
          const savedTheme = (localStorage.getItem('taskflow_guest_theme') as ThemeMode) || 'system';
          applyThemeToDocument(savedTheme);
          if (active) setLoading(false);
          const mode = await dataClient.initMode();
          if (active) setBackendMode(mode);
          return;
        }

        const mode = await dataClient.initMode();
        if (!active) return;
        setBackendMode(mode);
        const me = await dataClient.getMe();
        if (!active) return;
        setUser(me.user);
        setSettings(me.settings);
        applyThemeToDocument(me.settings.theme);
      } catch {
        saveToken(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const theme = settings?.theme ?? ((localStorage.getItem('taskflow_guest_theme') as ThemeMode) || 'system');
    applyThemeToDocument(theme);

    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const handler = () => applyThemeToDocument('system');
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
  }, [settings?.theme]);

  const login = useCallback(async (email: string, password: string) => {
    const session = await dataClient.login(email, password);
    setUser(session.user);
    setSettings(session.settings);
    applyThemeToDocument(session.settings.theme);
  }, []);

  const register = useCallback(async (name: string, email: string, password: string) => {
    const session = await dataClient.register(name, email, password);
    setUser(session.user);
    setSettings(session.settings);
    applyThemeToDocument(session.settings.theme);
  }, []);

  const logout = useCallback(() => {
    saveToken(null);
    setUser(null);
    setSettings(null);
  }, []);

  const updateProfile = useCallback(async (patch: { name?: string; bio?: string; avatarColor?: string }) => {
    const updated = await dataClient.updateProfile(patch);
    setUser(updated);
  }, []);

  const updateSettings = useCallback(async (patch: Partial<UserSettings>) => {
    const updated = await dataClient.updateSettings(patch);
    setSettings(updated);
    if (patch.theme) {
      localStorage.setItem('taskflow_guest_theme', patch.theme);
      applyThemeToDocument(patch.theme);
    }
  }, []);

  const deleteAccount = useCallback(async () => {
    await dataClient.deleteAccount();
    setUser(null);
    setSettings(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        loading,
        backendMode,
        login,
        register,
        logout,
        updateProfile,
        updateSettings,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
