import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { loginRequest, meRequest, onSessionExpired, signupRequest, tokenStore, type User } from '../services/api';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  /** True while a saved session is being checked with the server on load. */
  checking: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState<boolean>(() => Boolean(tokenStore.get()));

  useEffect(() => {
    // Old builds kept a fake user in localStorage; drop it.
    localStorage.removeItem('user');
    localStorage.removeItem('userId');
    if (!tokenStore.get()) return;
    meRequest()
      .then(setUser)
      .catch(() => tokenStore.clear())
      .finally(() => setChecking(false));
  }, []);

  useEffect(() => onSessionExpired(() => setUser(null)), []);

  const login = async (email: string, password: string) => {
    const res = await loginRequest(email, password);
    tokenStore.set(res.token);
    setUser(res.user);
  };

  const signup = async (name: string, email: string, password: string) => {
    const res = await signupRequest(name, email, password);
    tokenStore.set(res.token);
    setUser(res.user);
  };

  const logout = () => {
    tokenStore.clear();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, checking, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
