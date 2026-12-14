import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { PageSpinner } from './ui.jsx';

// Pages for logged-in users. Others go to /login, which sends them back here afterwards.
export function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <PageSpinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

// Login and register: no point showing them to someone already logged in.
export function GuestRoute() {
  const { user, loading } = useAuth();

  if (loading) return <PageSpinner />;
  if (user) return <Navigate to="/" replace />;
  return <Outlet />;
}
