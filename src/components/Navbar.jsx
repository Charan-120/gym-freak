import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Dumbbell, LayoutDashboard, LogOut, MonitorPlay, Shield, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Avatar } from './UI';

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const navLink = (to, label, Icon) => {
    const active = location.pathname === to || (to !== '/' && location.pathname.startsWith(to));
    return (
      <Link
        to={to}
        className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition ${
          active
            ? 'bg-lime-400 text-zinc-950'
            : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
        }`}
      >
        <Icon className="h-4 w-4" />
        <span className="hidden sm:inline">{label}</span>
      </Link>
    );
  };

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-lime-400 text-zinc-950 shadow-lg shadow-lime-400/20">
            <Dumbbell className="h-5 w-5" strokeWidth={2.5} />
          </div>
          <div className="leading-none">
            <span className="font-display text-2xl font-extrabold tracking-tight text-white">
              GYM <span className="text-lime-400">FREAK</span>
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-1.5">
          {user && navLink('/app', 'Member App', LayoutDashboard)}
          {user && (user.role === 'trainer' || user.role === 'owner') &&
            navLink('/trainer', 'Trainer', Users)}
          {user && user.role === 'owner' && navLink('/owner', 'Owner & DB', Shield)}
          {navLink('/gym-screen', 'Gym TV', MonitorPlay)}
        </nav>

        <div className="flex items-center gap-2.5">
          {user ? (
            <>
              <div className="hidden items-center gap-2 md:flex">
                <Avatar name={user.full_name} color={user.avatar_color} size="sm" />
                <div className="leading-tight">
                  <p className="text-xs font-semibold text-white">{user.full_name}</p>
                  <p className="text-[11px] uppercase tracking-wider text-lime-400">{user.role}</p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                title="Sign out"
                className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-300 hover:border-zinc-700 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="rounded-xl bg-lime-400 px-4 py-2 text-sm font-bold text-zinc-950 transition hover:bg-lime-300"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
