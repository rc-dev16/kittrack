import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export function ProtectedRoute({ requiredRole = null }) {
  const { isAuthenticated, user, bootstrapping } = useAuth();

  if (bootstrapping) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="border border-grid bg-surface px-6 py-4 font-mono text-xs uppercase tracking-widest text-muted">
          Restoring session...
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (requiredRole && user?.role !== requiredRole) {
    return <Navigate to="/catalog" replace />;
  }

  return <Outlet />;
}
