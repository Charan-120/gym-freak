import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Calculator,
  CheckSquare,
  Clock,
  Database,
  Flame,
  MonitorPlay,
  QrCode,
  Shield,
  Trophy,
  Users,
} from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { Avatar, BadgePill } from '../components/UI';

export default function LandingPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [info, setInfo] = useState(null);
  const [board, setBoard] = useState([]);
  const [busyRole, setBusyRole] = useState('');

  useEffect(() => {
    api('/api/public/gym-info').then(setInfo).catch(() => {});
    api('/api/leaderboard?period=monthly&category=score')
      .then((d) => setBoard((d.rankings || []).slice(0, 5)))
      .catch(() => {});
  }, []);

  const quickEnter = async (role, email, password, dest) => {
    try {
      setBusyRole(role);
      await login(email, password);
      navigate(dest);
    } finally {
      setBusyRole('');
    }
  };

  const features = [
    {
      icon: CheckSquare,
      title: 'Daily Routine Checkboxes',
      desc: 'One-tap daily workout completion checkbox, rest day toggle, plus custom habits (diet, cardio, water, sleep, mobility).',
      accent: 'text-lime-400 bg-lime-400/10 border-lime-400/20',
    },
    {
      icon: Clock,
      title: 'Workout Hours & Live Timer',
      desc: 'Upload exact workout hours per day or run the built-in stopwatch timer. Auto-caps suspicious spikes for fair scoring.',
      accent: 'text-cyan-400 bg-cyan-400/10 border-cyan-400/20',
    },
    {
      icon: MonitorPlay,
      title: 'Live Gym TV Leaderboard',
      desc: 'Dedicated full-screen /gym-screen kiosk display that auto-rotates Score, Hours, Consistency, Streaks, and Challenge rankings.',
      accent: 'text-amber-400 bg-amber-400/10 border-amber-400/20',
    },
    {
      icon: Shield,
      title: 'Full Owner Management',
      desc: 'Add, edit, or delete customers, override any daily checkbox/hours log, approve pending submissions, manage plans & payments.',
      accent: 'text-rose-400 bg-rose-400/10 border-rose-400/20',
    },
    {
      icon: Database,
      title: 'Built-in SQLite Database Studio',
      desc: '17 real relational SQLite tables persisted in data/gymfreak.db. Browse, search, edit, insert, delete, and export directly in the browser.',
      accent: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20',
    },
    {
      icon: Calculator,
      title: 'Auto Fitness Calculators',
      desc: 'Instant BMI, BMR, TDEE calories, protein/carb/fat macros, ideal weight, water intake, Epley 1RM, and PR detection.',
      accent: 'text-violet-400 bg-violet-400/10 border-violet-400/20',
    },
  ];

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-grid-pattern">
      {/* Hero */}
      <section className="mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-6 lg:pt-16">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <BadgePill variant="lime">
              <Flame className="h-3.5 w-3.5" />
              {info?.season_name || 'Live SQLite Gym OS'}
            </BadgePill>
            <h1 className="mt-4 font-display text-5xl font-extrabold uppercase leading-[0.95] tracking-tight text-white sm:text-7xl">
              Track Every <span className="text-lime-400">Rep, Hour</span> &amp; Daily Routine.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-lg">
              One complete web platform for your gym: member fitness calculators, daily workout checkboxes,
              duration logging, QR attendance, a live auto-rotating <strong className="text-zinc-200">Gym TV Leaderboard</strong>,
              and a full <strong className="text-zinc-200">Owner Console with editable SQLite Database Studio</strong>.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              {user ? (
                <Link
                  to={user.role === 'owner' ? '/owner' : user.role === 'trainer' ? '/trainer' : '/app'}
                  className="inline-flex items-center gap-2 rounded-xl bg-lime-400 px-6 py-3 text-sm font-bold text-zinc-950 shadow-lg shadow-lime-400/20 transition hover:bg-lime-300"
                >
                  Open My Workspace <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-xl bg-lime-400 px-6 py-3 text-sm font-bold text-zinc-950 shadow-lg shadow-lime-400/20 transition hover:bg-lime-300"
                >
                  Sign In / Register <ArrowRight className="h-4 w-4" />
                </Link>
              )}
              <Link
                to="/gym-screen"
                className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-6 py-3 text-sm font-bold text-white transition hover:border-lime-400/60 hover:text-lime-300"
              >
                <MonitorPlay className="h-4 w-4 text-lime-400" />
                Launch Gym TV Screen
              </Link>
            </div>

            {/* Live Stats */}
            <div className="mt-8 grid max-w-xl grid-cols-3 gap-4 border-t border-zinc-800/80 pt-6">
              <div>
                <p className="font-display text-3xl font-extrabold text-white">
                  {info?.metrics?.active_members ?? '—'}
                </p>
                <p className="text-xs uppercase tracking-wider text-zinc-400">Active Members</p>
              </div>
              <div>
                <p className="font-display text-3xl font-extrabold text-lime-400">
                  {info?.metrics?.total_hours_logged ?? '—'}h
                </p>
                <p className="text-xs uppercase tracking-wider text-zinc-400">Hours Logged</p>
              </div>
              <div>
                <p className="font-display text-3xl font-extrabold text-cyan-400">
                  {info?.metrics?.total_sessions ?? '—'}
                </p>
                <p className="text-xs uppercase tracking-wider text-zinc-400">Workouts Tracked</p>
              </div>
            </div>
          </div>

          {/* Live Leaderboard Preview Card */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6 lime-glow backdrop-blur">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-lime-400">
                    Live Gym Screen Preview
                  </p>
                  <h2 className="font-display text-2xl font-bold uppercase text-white">
                    {info?.gym_name || 'GYM FREAK ARENA'}
                  </h2>
                </div>
                <Trophy className="h-7 w-7 text-amber-400" />
              </div>

              <div className="mt-4 space-y-2.5">
                {board.length === 0 ? (
                  <p className="py-8 text-center text-sm text-zinc-500">Loading live standings…</p>
                ) : (
                  board.map((r) => (
                    <div
                      key={r.user_id}
                      className={`flex items-center gap-3 rounded-2xl border px-3.5 py-2.5 ${
                        r.rank === 1
                          ? 'border-amber-400/40 bg-amber-400/10'
                          : 'border-zinc-800 bg-zinc-950/60'
                      }`}
                    >
                      <span
                        className={`w-6 text-center font-display text-xl font-extrabold ${
                          r.rank === 1
                            ? 'text-amber-400'
                            : r.rank === 2
                            ? 'text-zinc-200'
                            : r.rank === 3
                            ? 'text-orange-400'
                            : 'text-zinc-500'
                        }`}
                      >
                        {r.rank}
                      </span>
                      <Avatar name={r.display_name} color={r.avatar_color} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-white">{r.display_name}</p>
                        <p className="text-[11px] text-zinc-400">
                          {r.hours}h • {r.consistency_pct}% routine • {r.streak}d streak
                        </p>
                      </div>
                      <span className="font-display text-xl font-extrabold text-lime-400">
                        {Math.round(r.score)}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <Link
                to="/gym-screen"
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 text-xs font-bold uppercase tracking-wider text-zinc-300 transition hover:border-lime-400/50 hover:text-lime-300"
              >
                Open Full-Screen TV Display <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Instant Role Launchers */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-lime-400">Instant Demo Access</p>
              <h2 className="font-display text-3xl font-bold uppercase text-white">Try Every Role in One Click</h2>
            </div>
            <p className="text-xs text-zinc-400">Backed by live SQLite database with pre-seeded 30-day history</p>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <button
              onClick={() => quickEnter('member', 'aarav@gymfreak.local', 'member123', '/app')}
              disabled={busyRole === 'member'}
              className="group rounded-2xl border border-zinc-800 bg-zinc-950 p-5 text-left transition hover:border-lime-400/60"
            >
              <div className="flex items-center justify-between">
                <Activity className="h-6 w-6 text-lime-400" />
                <BadgePill variant="lime">Member</BadgePill>
              </div>
              <h3 className="mt-3 text-base font-bold text-white">Member App (Aarav)</h3>
              <p className="mt-1 text-xs text-zinc-400">Daily routine checkboxes, workout hours timer, calculators, PR logger, QR check-in.</p>
              <p className="mt-3 text-[11px] font-mono text-zinc-500">aarav@gymfreak.local / member123</p>
            </button>

            <button
              onClick={() => quickEnter('trainer', 'trainer@gymfreak.local', 'trainer123', '/trainer')}
              disabled={busyRole === 'trainer'}
              className="group rounded-2xl border border-zinc-800 bg-zinc-950 p-5 text-left transition hover:border-cyan-400/60"
            >
              <div className="flex items-center justify-between">
                <Users className="h-6 w-6 text-cyan-400" />
                <BadgePill variant="cyan">Trainer</BadgePill>
              </div>
              <h3 className="mt-3 text-base font-bold text-white">Trainer Portal (Rhea)</h3>
              <p className="mt-1 text-xs text-zinc-400">Monitor assigned clients, assign workout/diet plans, post check-in feedback.</p>
              <p className="mt-3 text-[11px] font-mono text-zinc-500">trainer@gymfreak.local / trainer123</p>
            </button>

            <button
              onClick={() => quickEnter('owner', 'owner@gymfreak.local', 'owner123', '/owner')}
              disabled={busyRole === 'owner'}
              className="group rounded-2xl border border-zinc-800 bg-zinc-950 p-5 text-left transition hover:border-amber-400/60"
            >
              <div className="flex items-center justify-between">
                <Shield className="h-6 w-6 text-amber-400" />
                <BadgePill variant="amber">Owner &amp; DB</BadgePill>
              </div>
              <h3 className="mt-3 text-base font-bold text-white">Owner Console (Vikram)</h3>
              <p className="mt-1 text-xs text-zinc-400">Manage all customers, approve hours, tune leaderboard rules, QR code, &amp; edit SQLite DB.</p>
              <p className="mt-3 text-[11px] font-mono text-zinc-500">owner@gymfreak.local / owner123</p>
            </button>
          </div>
        </div>
      </section>

      {/* Feature Grid */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-lime-400">Everything Included</p>
          <h2 className="font-display text-4xl font-bold uppercase text-white">Complete Gym System Architecture</h2>
        </div>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <div key={f.title} className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-6 transition hover:border-zinc-700">
              <div className={`inline-flex rounded-xl border p-2.5 ${f.accent}`}>
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-white">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Setup Guide Footer */}
      <section className="border-t border-zinc-800/80 bg-zinc-950/80">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-2">
          <div>
            <h3 className="font-display text-2xl font-bold uppercase text-white">Setup &amp; Database Info</h3>
            <p className="mt-2 text-sm text-zinc-400">
              This project runs a real Express API + built-in Node 24 SQLite database (<code className="text-lime-300">data/gymfreak.db</code>)
              with 17 relational tables, automatic schema creation, WAL mode, scrypt password hashing, and signed sessions.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <BadgePill variant="emerald"><QrCode className="h-3 w-3" /> Daily HMAC QR Check-In</BadgePill>
              <BadgePill variant="cyan"><Database className="h-3 w-3" /> 17 SQLite Tables</BadgePill>
              <BadgePill variant="lime"><MonitorPlay className="h-3 w-3" /> Auto-Polling TV Mode</BadgePill>
            </div>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-5 font-mono text-xs text-zinc-300">
            <p className="text-zinc-500"># Run in Gym-freak folder</p>
            <p className="mt-1 text-lime-400">npm install</p>
            <p className="text-lime-400">npm run build</p>
            <p className="text-lime-400">npm start</p>
            <p className="mt-3 text-zinc-500"># Reset &amp; re-seed sample SQLite DB</p>
            <p className="text-cyan-400">npm run db:reset</p>
          </div>
        </div>
      </section>
    </div>
  );
}
