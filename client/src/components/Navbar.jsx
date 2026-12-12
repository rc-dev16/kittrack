import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { BrandLogo } from './BrandLogo.jsx';

function NavItem({ to, label }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `relative px-3 py-4 text-xs font-medium uppercase tracking-wider transition-colors ${
          isActive
            ? 'text-ink after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:bg-cobalt'
            : 'text-muted hover:text-ink'
        }`
      }
    >
      {label}
    </NavLink>
  );
}

export function Navbar() {
  const { user, logout, logoutAll } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    navigate('/', { replace: true });
    await logout();
  }

  async function handleLogoutAll() {
    navigate('/', { replace: true });
    await logoutAll();
  }

  return (
    <header className="border-b border-grid bg-surface">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <NavLink to="/" className="flex items-center py-3">
            <BrandLogo size="sm" />
          </NavLink>

          <nav className="hidden md:flex items-center gap-1 border-l border-grid pl-4">
            <NavItem to="/catalog" label="Catalog" />
            <NavItem to="/my-loans" label="My Loans" />
            {user?.role === 'admin' && (
              <>
                <span className="mx-2 h-4 w-[1px] bg-grid" />
                <NavItem to="/admin" label="Dashboard" />
                <NavItem to="/admin/inventory" label="Inventory" />
                <NavItem to="/admin/loans" label="All Loans" />
                <NavItem to="/admin/users" label="Users" />
              </>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden sm:flex items-center gap-3 border-r border-grid pr-4">
            <span className="text-xs text-ink font-medium">{user?.name}</span>
            <span className="border border-grid bg-canvas px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted">
              {user?.role}
            </span>
            <span className="font-mono text-xs tabular-nums text-muted">
              Loans: <strong className="text-ink">{user?.activeLoanCount ?? 0}</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="border border-grid bg-canvas px-3 py-1.5 text-xs uppercase tracking-wider text-muted hover:bg-surface-hover hover:text-ink transition-colors rounded-sharp"
          >
            Sign Out
          </button>
          <button
            type="button"
            onClick={handleLogoutAll}
            title="Revoke all active sessions"
            className="hidden lg:inline-block border border-grid px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-wider text-muted hover:border-vermilion hover:text-vermilion transition-colors rounded-sharp"
          >
            Revoke All
          </button>
        </div>
      </div>

      {/* Compact Mobile Nav */}
      <nav className="flex md:hidden items-center gap-2 overflow-x-auto border-t border-grid px-4">
        <NavItem to="/catalog" label="Catalog" />
        <NavItem to="/my-loans" label="My Loans" />
        {user?.role === 'admin' && (
          <>
            <NavItem to="/admin" label="Dashboard" />
            <NavItem to="/admin/inventory" label="Inventory" />
            <NavItem to="/admin/loans" label="Loans" />
            <NavItem to="/admin/users" label="Users" />
          </>
        )}
      </nav>
    </header>
  );
}
