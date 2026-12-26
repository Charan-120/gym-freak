import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dumbbell, KeyRound, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [reg, setReg] = useState({
    full_name: '',
    email: '',
    password: '',
    phone: '',
    gender: 'male',
    age: 24,
    height_cm: 172,
    current_weight_kg: 72,
    target_weight_kg: 68,
    goal: 'fat_loss',
    activity_level: 'moderate',
  });

  const redirectByRole = (role) => {
    if (role === 'owner') navigate('/owner');
    else if (role === 'trainer') navigate('/trainer');
    else navigate('/app');
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const u = await login(email, password);
      redirectByRole(u.role);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const u = await register(reg);
      redirectByRole(u.role);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const demoFill = async (eVal, pVal) => {
    setMode('login');
    setEmail(eVal);
    setPassword(pVal);
    setError('');
    setSubmitting(true);
    try {
      const u = await login(eVal, pVal);
      redirectByRole(u.role);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-5xl items-center px-4 py-12 sm:px-6">
      <div className="grid w-full gap-8 lg:grid-cols-12">
        {/* Form */}
        <div className="lg:col-span-7">
          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6 sm:p-8 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-lime-400 text-zinc-950">
                  <Dumbbell className="h-5 w-5" />
                </div>
                <div>
                  <h1 className="font-display text-3xl font-bold uppercase text-white">
                    {mode === 'login' ? 'Sign In' : 'Create Member Account'}
                  </h1>
                  <p className="text-xs text-zinc-400">Saved directly to your SQLite database</p>
                </div>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
              <button
                onClick={() => { setMode('login'); setError(''); }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition ${
                  mode === 'login' ? 'bg-lime-400 text-zinc-950' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <KeyRound className="h-4 w-4" /> Sign In
              </button>
              <button
                onClick={() => { setMode('register'); setError(''); }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition ${
                  mode === 'register' ? 'bg-lime-400 text-zinc-950' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <UserPlus className="h-4 w-4" /> New Member
              </button>
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
                {error}
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLogin} className="mt-6 space-y-4">
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@gymfreak.local"
                    className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm text-white outline-none focus:border-lime-400"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Password</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm text-white outline-none focus:border-lime-400"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-lime-400 py-3 text-sm font-bold text-zinc-950 transition hover:bg-lime-300 disabled:opacity-60"
                >
                  {submitting ? 'Signing in…' : 'Sign In'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="mt-6 space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold uppercase text-zinc-400">Full Name</label>
                    <input
                      required
                      value={reg.full_name}
                      onChange={(e) => setReg({ ...reg, full_name: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white outline-none focus:border-lime-400"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold uppercase text-zinc-400">Phone</label>
                    <input
                      value={reg.phone}
                      onChange={(e) => setReg({ ...reg, phone: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white outline-none focus:border-lime-400"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold uppercase text-zinc-400">Email</label>
                    <input
                      type="email"
                      required
                      value={reg.email}
                      onChange={(e) => setReg({ ...reg, email: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white outline-none focus:border-lime-400"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold uppercase text-zinc-400">Password</label>
                    <input
                      type="password"
                      required
                      minLength={4}
                      value={reg.password}
                      onChange={(e) => setReg({ ...reg, password: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white outline-none focus:border-lime-400"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="text-xs font-semibold uppercase text-zinc-400">Age</label>
                    <input type="number" value={reg.age} onChange={(e) => setReg({ ...reg, age: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold uppercase text-zinc-400">Height (cm)</label>
                    <input type="number" value={reg.height_cm} onChange={(e) => setReg({ ...reg, height_cm: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold uppercase text-zinc-400">Weight (kg)</label>
                    <input type="number" step="0.1" value={reg.current_weight_kg} onChange={(e) => setReg({ ...reg, current_weight_kg: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold uppercase text-zinc-400">Goal (kg)</label>
                    <input type="number" step="0.1" value={reg.target_weight_kg} onChange={(e) => setReg({ ...reg, target_weight_kg: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <select value={reg.gender} onChange={(e) => setReg({ ...reg, gender: e.target.value })}
                    className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white">
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                  <select value={reg.goal} onChange={(e) => setReg({ ...reg, goal: e.target.value })}
                    className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white">
                    <option value="fat_loss">Fat Loss</option>
                    <option value="muscle_gain">Muscle Gain</option>
                    <option value="strength">Strength</option>
                    <option value="maintenance">Maintenance</option>
                    <option value="general_fitness">General Fitness</option>
                  </select>
                  <select value={reg.activity_level} onChange={(e) => setReg({ ...reg, activity_level: e.target.value })}
                    className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white">
                    <option value="sedentary">Sedentary</option>
                    <option value="light">Light Activity</option>
                    <option value="moderate">Moderate</option>
                    <option value="active">Active</option>
                    <option value="very_active">Very Active</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-lime-400 py-3 text-sm font-bold text-zinc-950 transition hover:bg-lime-300"
                >
                  {submitting ? 'Creating account…' : 'Create Account & Start Tracking'}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Demo Quick Access */}
        <div className="flex flex-col justify-center gap-3 lg:col-span-5">
          <p className="text-xs font-bold uppercase tracking-widest text-lime-400">One-Click Demo Logins</p>
          {[
            {
              role: 'Gym Owner / Admin',
              desc: 'Full customer CRUD, approve hours, tune leaderboard rules & SQLite Database Studio.',
              email: 'owner@gymfreak.local',
              pass: 'owner123',
              border: 'border-amber-400/30 hover:border-amber-400',
            },
            {
              role: 'Trainer',
              desc: 'View assigned clients, assign workout/diet plans & leave feedback notes.',
              email: 'trainer@gymfreak.local',
              pass: 'trainer123',
              border: 'border-cyan-400/30 hover:border-cyan-400',
            },
            {
              role: 'Member (Aarav Sharma)',
              desc: 'Check off daily routine, log workout hours, run timer, view calculators & rank.',
              email: 'aarav@gymfreak.local',
              pass: 'member123',
              border: 'border-lime-400/30 hover:border-lime-400',
            },
          ].map((d) => (
            <button
              key={d.email}
              onClick={() => demoFill(d.email, d.pass)}
              className={`rounded-2xl border bg-zinc-900/70 p-4 text-left transition ${d.border}`}
            >
              <p className="text-sm font-bold text-white">{d.role}</p>
              <p className="mt-1 text-xs text-zinc-400">{d.desc}</p>
              <p className="mt-2 font-mono text-[11px] text-zinc-300">
                {d.email} &nbsp;•&nbsp; {d.pass}
              </p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
