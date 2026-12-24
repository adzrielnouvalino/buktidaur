import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, ENV_MOCK_MODE, getStoredToken, setStoredToken } from '../lib/api';
import type { LoginIn, Party, RegisterIn, Role } from '../types';

interface AuthContextValue {
  user: (Party & { public_key_pem?: string }) | null;
  token: string | null;
  loading: boolean;
  isMockMode: boolean;
  login: (data: LoginIn) => Promise<void>;
  register: (data: RegisterIn) => Promise<void>;
  logout: () => void;
  hasRole: (...roles: Role[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const USER_STORAGE_KEY = 'buktidaur_user';

export const DEMO_ACCOUNTS: Array<{
  email: string;
  name: string;
  role: Role;
  region: string;
  subtitle: string;
}> = [
  {
    email: 'regulator@buktidaur.id',
    name: 'DLH Provinsi Jawa Timur',
    role: 'REGULATOR',
    region: 'Jawa Timur',
    subtitle: 'Auditor Penuh · F1–F9 & Simulator',
  },
  {
    email: 'tps3r@buktidaur.id',
    name: 'TPS3R Sukolilo Bersih',
    role: 'TPS3R',
    region: 'Surabaya',
    subtitle: 'Pemasok Hulu · Buat & Kirim Batch',
  },
  {
    email: 'pengepul@buktidaur.id',
    name: 'Pengepul Maju Jaya',
    role: 'PENGEPUL',
    region: 'Surabaya',
    subtitle: 'Perantara · Terima & Kirim Lanjutan',
  },
  {
    email: 'daurulang@buktidaur.id',
    name: 'PT Daur Ulang Nusantara',
    role: 'DAUR_ULANG',
    region: 'Gresik',
    subtitle: 'Pabrik Hilir · Matching F9 & Terima',
  },
  {
    email: 'brand@buktidaur.id',
    name: 'PT Minuman Segar Indonesia',
    role: 'BRAND',
    region: 'Surabaya',
    subtitle: 'Brand EPR · Matching F9 & Audit',
  },
];

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<(Party & { public_key_pem?: string }) | null>(() => {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState<boolean>(Boolean(getStoredToken()));

  const logout = useCallback(() => {
    setStoredToken(null);
    localStorage.removeItem(USER_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      const existingToken = getStoredToken();
      if (!existingToken) {
        if (ENV_MOCK_MODE) {
          // Auto-hydrate regulator demo account in mock preview mode if no session yet
          try {
            const res = await api.login({ email: 'regulator@buktidaur.id', password: 'password123' });
            if (!active) return;
            setStoredToken(res.access_token);
            localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(res.party));
            setToken(res.access_token);
            setUser(res.party);
          } catch {
            // ignore
          }
        }
        if (active) setLoading(false);
        return;
      }

      try {
        const me = await api.me();
        if (!active) return;
        setUser(me);
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(me));
      } catch (err: unknown) {
        if (!active) return;
        // Clear expired/invalid token on 401
        if (err && typeof err === 'object' && 'status' in err && (err as { status: number }).status === 401) {
          logout();
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    hydrate();
    return () => {
      active = false;
    };
  }, [logout]);

  const login = useCallback(async (data: LoginIn) => {
    const res = await api.login(data);
    setStoredToken(res.access_token);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(res.party));
    setToken(res.access_token);
    setUser(res.party);
  }, []);

  const register = useCallback(async (data: RegisterIn) => {
    const res = await api.register(data);
    setStoredToken(res.access_token);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(res.party));
    setToken(res.access_token);
    setUser(res.party);
  }, []);

  const hasRole = useCallback(
    (...roles: Role[]) => {
      if (!user) return false;
      return roles.includes(user.role);
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isMockMode: ENV_MOCK_MODE,
        login,
        register,
        logout,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider');
  }
  return ctx;
}
