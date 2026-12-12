import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { extractErrorMessage } from '../services/api.js';
import { ErrorBanner } from '../components/ErrorBanner.jsx';

export function RegisterPage() {
  const { isAuthenticated, register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to="/catalog" replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await register({ name, email, password });
      navigate('/catalog');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center px-4">
      <div className="w-full max-w-md border border-grid bg-surface p-8 rounded-sharp">
        <div className="mb-8 border-b border-grid pb-5">
          <div className="flex items-center gap-2.5 mb-2">
            <span className="h-3 w-3 bg-cobalt" />
            <span className="font-mono text-xs uppercase tracking-[0.2em] text-muted">
              KitTrack Inventory
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Member Registration</h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <ErrorBanner message={error} onDismiss={() => setError('')} />

          <div>
            <label className="block font-mono text-xs uppercase tracking-wider text-muted mb-2">
              Full Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Aarav Patel"
              className="w-full px-3 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block font-mono text-xs uppercase tracking-wider text-muted mb-2">
              Email Address
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="aarav@college.edu"
              className="w-full px-3 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block font-mono text-xs uppercase tracking-wider text-muted mb-2">
              Password (8–72 chars)
            </label>
            <input
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-cobalt px-4 py-2.5 text-xs font-semibold uppercase tracking-widest text-white hover:opacity-90 disabled:opacity-50 rounded-sharp transition-opacity"
          >
            {submitting ? 'Creating Account...' : 'Register'}
          </button>
        </form>

        <div className="mt-6 border-t border-grid pt-5 text-xs text-muted flex items-center justify-between">
          <span>Already registered?</span>
          <Link to="/login" className="text-cobalt hover:underline font-medium">
            Sign In →
          </Link>
        </div>
      </div>
    </div>
  );
}
