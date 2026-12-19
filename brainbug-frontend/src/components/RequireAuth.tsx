import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

/** Send signed-out visitors to the sign-in page, then back here afterwards. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated, checking } = useAuth();
  const location = useLocation();
  if (checking) return <p className="text-gray-400 py-12 text-center">Loading…</p>;
  if (!isAuthenticated) return <Navigate to="/signin" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}
