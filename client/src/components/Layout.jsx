import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { buttonClass } from './styles.js';

const navLink = ({ isActive }) =>
  `rounded-md px-3 py-1.5 text-sm font-medium ${
    isActive ? 'bg-slate-100 text-slate-900' : 'text-slate-600 hover:text-slate-900'
  }`;

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <nav className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 text-lg font-semibold">
            <img src="/favicon.svg" alt="" className="h-7 w-7" />
            PulseBoard
          </Link>

          {user ? (
            <div className="flex flex-wrap items-center gap-1 sm:gap-2">
              <NavLink to="/" end className={navLink}>
                Monitors
              </NavLink>
              <a
                href={`/status/${user.statusSlug}`}
                target="_blank"
                rel="noreferrer"
                className={navLink({ isActive: false })}
              >
                Status page ↗
              </a>
              <span className="hidden px-2 text-sm text-slate-500 sm:inline">{user.name}</span>
              <button
                type="button"
                onClick={handleLogout}
                className={buttonClass('secondary', 'py-1.5')}
              >
                Log out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <NavLink to="/login" className={navLink}>
                Log in
              </NavLink>
              <Link to="/register" className={buttonClass('primary', 'py-1.5')}>
                Sign up
              </Link>
            </div>
          )}
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
