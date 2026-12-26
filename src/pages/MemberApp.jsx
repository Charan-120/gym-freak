import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Award,
  Calculator,
  CalendarDays,
  Check,
  CheckSquare,
  Clock,
  Dumbbell,
  Flame,
  Pause,
  Play,
  Plus,
  QrCode,
  RotateCcw,
  Save,
  Scale,
  Trash2,
  Trophy,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, getTodayISO, goalLabel } from '../api';
import { useAuth } from '../context/AuthContext';
import { Avatar, BadgePill, StatCard } from '../components/UI';

const TABS = [
  { id: 'today', label: 'Daily Check-In', icon: CheckSquare },
  { id: 'calculator', label: 'Calculators & Profile', icon: Calculator },
  { id: 'progress', label: 'Progress & Heatmap', icon: TrendingUp },
  { id: 'workouts', label: 'Workout & PR Log', icon: Dumbbell },
  { id: 'plans', label: 'Plans & Rank', icon: Trophy },
];

export default function MemberApp() {
  const { refreshMe } = useAuth();
  const [tab, setTab] = useState('today');
  const [data, setData] = useState(null);
  const [selectedDate, setSelectedDate] = useState(getTodayISO());
  const [dayForm, setDayForm] = useState(null);
  const [savingDay, setSavingDay] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [qrInput, setQrInput] = useState('');
  const [newHabit, setNewHabit] = useState({ label: '', category: 'custom' });

  // Live Workout Stopwatch Timer
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const timerRef = useRef(null);

  // Profile Editor
  const [profileForm, setProfileForm] = useState(null);
  // Measurement Form
  const [measForm, setMeasForm] = useState({
    measure_date: getTodayISO(),
    weight_kg: '',
    body_fat_pct: '',
    chest_cm: '',
    waist_cm: '',
    arms_cm: '',
    thighs_cm: '',
    notes: '',
  });
  // Workout Logger
  const [workouts, setWorkouts] = useState([]);
  const [wForm, setWForm] = useState({
    title: 'Push / Strength Session',
    workout_date: getTodayISO(),
    duration_minutes: 60,
    notes: '',
    sets: [{ exercise_name: '', muscle_group: 'Chest', sets_count: 3, reps: 10, weight_kg: 40 }],
  });
  // Leaderboard preview
  const [board, setBoard] = useState([]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const loadDashboard = useCallback(async () => {
    try {
      const d = await api('/api/member/dashboard');
      setData(d);
      if (!profileForm) {
        setProfileForm({
          full_name: d.user.full_name,
          display_name: d.user.display_name || '',
          phone: d.user.phone || '',
          leaderboard_privacy: d.user.leaderboard_privacy || 'full',
          avatar_color: d.user.avatar_color || '#a3e635',
          ...d.profile,
        });
      }
      if (selectedDate === getTodayISO()) {
        setDayForm(d.today);
      }
    } catch (err) {
      setError(err.message);
    }
  }, [profileForm, selectedDate]);

  useEffect(() => {
    loadDashboard();
  }, []);

  useEffect(() => {
    if (tab === 'workouts') {
      api('/api/member/workouts').then(setWorkouts).catch(() => {});
    }
    if (tab === 'plans') {
      api('/api/leaderboard?period=monthly&category=score')
        .then((res) => setBoard(res.rankings || []))
        .catch(() => {});
    }
  }, [tab]);

  useEffect(() => {
    if (timerRunning) {
      timerRef.current = setInterval(() => setTimerSeconds((s) => s + 1), 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [timerRunning]);

  const loadSpecificDate = async (dateStr) => {
    setSelectedDate(dateStr);
    try {
      const day = await api(`/api/member/daily/${dateStr}`);
      setDayForm(day);
    } catch (err) {
      setError(err.message);
    }
  };

  const saveDay = async (overrideForm = null) => {
    const formToSave = overrideForm || dayForm;
    if (!formToSave) return;
    setSavingDay(true);
    setError('');
    try {
      const res = await api(`/api/member/daily/${selectedDate}`, {
        method: 'PUT',
        body: formToSave,
      });
      setDayForm(res.day);
      showToast('Daily routine & workout hours saved!');
      const d = await api('/api/member/dashboard');
      setData(d);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingDay(false);
    }
  };

  const toggleChecklistItem = (tid) => {
    if (!dayForm) return;
    const updated = {
      ...dayForm,
      checklist: dayForm.checklist.map((item) =>
        item.template_id === tid ? { ...item, completed: !item.completed } : item
      ),
    };
    setDayForm(updated);
  };

  const estimatedTodayPoints = useMemo(() => {
    if (!dayForm || !data?.settings) return 0;
    const s = data.settings;
    let pts = 0;
    if (dayForm.workout_completed) {
      pts += Number(s.workout_points) || 10;
      const capped = Math.min(Number(dayForm.workout_hours) || 0, Number(s.max_countable_hours_per_day) || 3);
      pts += capped * (Number(s.points_per_hour) || 10);
      if (dayForm.qr_verified) pts += Number(s.qr_bonus_points) || 0;
    }
    const doneChecks = dayForm.checklist.filter((c) => c.completed).length;
    pts += doneChecks * (Number(s.routine_item_points) || 2);
    return Math.round(pts * 10) / 10;
  }, [dayForm, data]);

  const applyTimerToHours = () => {
    const hrs = Math.max(0.25, Math.round((timerSeconds / 3600) * 4) / 4);
    setTimerRunning(false);
    setDayForm((prev) => ({ ...prev, workout_completed: true, is_rest_day: false, workout_hours: hrs }));
    showToast(`Applied ${hrs}h from stopwatch timer`);
  };

  const formatTimer = (sec) => {
    const h = String(Math.floor(sec / 3600)).padStart(2, '0');
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  };

  const handleAddHabit = async (e) => {
    e.preventDefault();
    if (!newHabit.label.trim()) return;
    await api('/api/member/routine-items', { method: 'POST', body: newHabit });
    setNewHabit({ label: '', category: 'custom' });
    await loadSpecificDate(selectedDate);
    showToast('Custom routine checkbox added!');
  };

  const handleDeleteHabit = async (tid) => {
    await api(`/api/member/routine-items/${tid}`, { method: 'DELETE' });
    await loadSpecificDate(selectedDate);
  };

  const handleQrCheckIn = async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/member/attendance/qr-checkin', {
        method: 'POST',
        body: { qr_token: qrInput },
      });
      showToast(res.message);
      setQrInput('');
      await loadSpecificDate(selectedDate);
      const d = await api('/api/member/dashboard');
      setData(d);
    } catch (err) {
      setError(err.message);
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/member/profile', { method: 'PUT', body: profileForm });
      setData((prev) => ({ ...prev, user: res.user, profile: res.profile, metrics: res.metrics }));
      refreshMe();
      showToast('Profile & calculated fitness targets updated!');
    } catch (err) {
      setError(err.message);
    }
  };

  const addMeasurement = async (e) => {
    e.preventDefault();
    try {
      await api('/api/member/measurements', { method: 'POST', body: measForm });
      setMeasForm({ ...measForm, weight_kg: '', body_fat_pct: '', chest_cm: '', waist_cm: '', arms_cm: '', thighs_cm: '', notes: '' });
      const d = await api('/api/member/dashboard');
      setData(d);
      showToast('Body measurement logged!');
    } catch (err) {
      setError(err.message);
    }
  };

  const addWorkout = async (e) => {
    e.preventDefault();
    try {
      await api('/api/member/workouts', { method: 'POST', body: wForm });
      setWForm({
        title: 'Gym Session',
        workout_date: getTodayISO(),
        duration_minutes: 60,
        notes: '',
        sets: [{ exercise_name: '', muscle_group: 'Chest', sets_count: 3, reps: 10, weight_kg: 40 }],
      });
      const list = await api('/api/member/workouts');
      setWorkouts(list);
      showToast('Workout logged & checked for new PRs!');
    } catch (err) {
      setError(err.message);
    }
  };

  if (!data) {
    return <div className="p-10 text-center text-zinc-400">Loading your fitness dashboard…</div>;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-zinc-800 bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-950 p-6 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <Avatar name={data.user.full_name} color={data.user.avatar_color} size="lg" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-3xl font-extrabold uppercase text-white">
                {data.user.full_name}
              </h1>
              <BadgePill variant="lime">{goalLabel(data.profile?.goal)}</BadgePill>
              {data.rank && <BadgePill variant="amber">Rank #{data.rank.rank}</BadgePill>}
            </div>
            <p className="mt-0.5 text-sm text-zinc-400">
              {data.plan ? `${data.plan.name} • Valid until ${data.profile.membership_end}` : 'No active plan assigned'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {data.pointsToNextRank > 0 && (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 px-4 py-2 text-right">
              <p className="text-[11px] uppercase tracking-wider text-zinc-500">To Beat #{(data.rank?.rank || 2) - 1}</p>
              <p className="font-display text-xl font-bold text-lime-400">+{data.pointsToNextRank} pts</p>
            </div>
          )}
          <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-2 text-right">
            <p className="text-[11px] uppercase tracking-wider text-amber-300">Active Streak</p>
            <p className="font-display text-2xl font-bold text-amber-400">
              {data.monthStats.currentStreak}d 🔥
            </p>
          </div>
        </div>
      </div>

      {/* Announcements */}
      {data.announcements?.length > 0 && (
        <div className="mt-4 flex items-start gap-3 rounded-2xl border border-lime-400/25 bg-lime-400/10 px-4 py-2.5 text-xs text-lime-200">
          <Flame className="mt-0.5 h-4 w-4 shrink-0 text-lime-400" />
          <div>
            <strong className="text-lime-300">{data.announcements[0].title}:</strong> {data.announcements[0].message}
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 rounded-xl border border-lime-400/40 bg-zinc-900 px-5 py-3 text-sm font-semibold text-lime-300 shadow-2xl">
          ✓ {toast}
        </div>
      )}
      {error && (
        <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="This Week Hours"
          value={`${data.weekStats.totalHours}h`}
          sub={`${data.weekStats.workoutDays} workouts completed`}
          icon={Clock}
          accent="lime"
        />
        <StatCard
          label="Routine Consistency"
          value={`${data.monthStats.consistencyPct}%`}
          sub={`${data.monthStats.routineDone}/${data.monthStats.routineTotal} habits checked`}
          icon={CheckSquare}
          accent="emerald"
        />
        <StatCard
          label="Daily Calorie Target"
          value={`${data.metrics.target_calories}`}
          sub={`Protein ${data.metrics.macros.protein_g}g • BMI ${data.metrics.bmi}`}
          icon={Flame}
          accent="cyan"
        />
        <StatCard
          label="Leaderboard Points"
          value={Math.round(data.rank?.score || 0)}
          sub={`Monthly rank #${data.rank?.rank || '—'}`}
          icon={Trophy}
          accent="amber"
        />
      </div>

      {/* Navigation Tabs */}
      <div className="mt-6 flex flex-wrap gap-1.5 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-1.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              tab === t.id
                ? 'bg-lime-400 text-zinc-950'
                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            <t.icon className="h-4 w-4" />
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: DAILY ROUTINE CHECKBOX + WORKOUT HOURS UPLOAD */}
      {tab === 'today' && dayForm && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
                <div>
                  <h2 className="font-display text-2xl font-bold uppercase text-white">
                    Daily Routine &amp; Workout Check-In
                  </h2>
                  <p className="text-xs text-zinc-400">Tick today’s workout checkbox, log hours, and track daily habits</p>
                </div>
                <div className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-zinc-400" />
                  <input
                    type="date"
                    value={selectedDate}
                    max={getTodayISO()}
                    onChange={(e) => loadSpecificDate(e.target.value)}
                    className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white outline-none focus:border-lime-400"
                  />
                </div>
              </div>

              {/* Main Workout Done Checkbox + Rest Day Toggle */}
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() =>
                    setDayForm((prev) => ({
                      ...prev,
                      workout_completed: !prev.workout_completed,
                      is_rest_day: !prev.workout_completed ? false : prev.is_rest_day,
                      workout_hours:
                        !prev.workout_completed && prev.workout_hours === 0
                          ? Number(data.profile?.custom_daily_target_hours) || 1
                          : prev.workout_hours,
                    }))
                  }
                  className={`flex items-center gap-4 rounded-2xl border-2 p-4 text-left transition ${
                    dayForm.workout_completed
                      ? 'border-lime-400 bg-lime-400/15'
                      : 'border-zinc-700 bg-zinc-950 hover:border-zinc-500'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 ${
                      dayForm.workout_completed
                        ? 'border-lime-400 bg-lime-400 text-zinc-950'
                        : 'border-zinc-600 text-transparent'
                    }`}
                  >
                    <Check className="h-5 w-5" strokeWidth={3} />
                  </div>
                  <div>
                    <p className="text-base font-bold text-white">Workout Completed Today</p>
                    <p className="text-xs text-zinc-400">
                      {dayForm.workout_completed ? 'Checked! Counts toward streak & leaderboard' : 'Tap to mark today complete'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setDayForm((prev) => ({
                      ...prev,
                      is_rest_day: !prev.is_rest_day,
                      workout_completed: !prev.is_rest_day ? false : prev.workout_completed,
                    }))
                  }
                  className={`flex items-center gap-4 rounded-2xl border-2 p-4 text-left transition ${
                    dayForm.is_rest_day
                      ? 'border-cyan-400 bg-cyan-400/15'
                      : 'border-zinc-700 bg-zinc-950 hover:border-zinc-500'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 ${
                      dayForm.is_rest_day
                        ? 'border-cyan-400 bg-cyan-400 text-zinc-950'
                        : 'border-zinc-600 text-transparent'
                    }`}
                  >
                    <Check className="h-5 w-5" strokeWidth={3} />
                  </div>
                  <div>
                    <p className="text-base font-bold text-white">Scheduled Rest Day</p>
                    <p className="text-xs text-zinc-400">Protects your active streak without workout</p>
                  </div>
                </button>
              </div>

              {/* Workout Hours Upload + Session Meta */}
              <div className="mt-5 grid gap-4 rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Workout Hours Today
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="12"
                    step="0.25"
                    value={dayForm.workout_hours}
                    onChange={(e) => setDayForm({ ...dayForm, workout_hours: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-lg font-bold text-lime-400 outline-none focus:border-lime-400"
                  />
                  <div className="mt-2 flex gap-1.5">
                    {[0.5, 1, 1.5, 2].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDayForm({ ...dayForm, workout_completed: true, is_rest_day: false, workout_hours: preset })}
                        className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] font-semibold text-zinc-300 hover:border-lime-400 hover:text-lime-300"
                      >
                        {preset}h
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Session Type</label>
                  <select
                    value={dayForm.workout_type}
                    onChange={(e) => setDayForm({ ...dayForm, workout_type: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-sm text-white"
                  >
                    {['Push', 'Pull', 'Legs', 'Upper', 'Lower', 'Full Body', 'Cardio', 'HIIT', 'Yoga', 'Sports', 'Rest'].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Intensity</label>
                  <select
                    value={dayForm.intensity}
                    onChange={(e) => setDayForm({ ...dayForm, intensity: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-sm text-white"
                  >
                    <option>Easy</option>
                    <option>Good</option>
                    <option>Hard</option>
                  </select>
                </div>
              </div>

              {/* Extra Routine Checkboxes */}
              <div className="mt-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-zinc-300">
                    Daily Routine Habit Checklist
                  </h3>
                  <span className="text-xs text-lime-400 font-semibold">
                    {dayForm.checklist.filter((c) => c.completed).length} / {dayForm.checklist.length} done
                  </span>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {dayForm.checklist.map((item) => (
                    <div
                      key={item.template_id}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 transition ${
                        item.completed
                          ? 'border-emerald-500/40 bg-emerald-500/10'
                          : 'border-zinc-800 bg-zinc-950/70 hover:border-zinc-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleChecklistItem(item.template_id)}
                        className="flex flex-1 items-center gap-3 text-left"
                      >
                        <div
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            item.completed
                              ? 'border-emerald-400 bg-emerald-400 text-zinc-950'
                              : 'border-zinc-600'
                          }`}
                        >
                          {item.completed && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                        </div>
                        <span className={`text-sm font-medium ${item.completed ? 'text-white' : 'text-zinc-300'}`}>
                          {item.label}
                        </span>
                      </button>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold text-zinc-500">+{item.points}pt</span>
                        {item.is_custom && (
                          <button
                            type="button"
                            onClick={() => handleDeleteHabit(item.template_id)}
                            className="text-zinc-500 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add custom routine checkbox */}
                <form onSubmit={handleAddHabit} className="mt-3 flex gap-2">
                  <input
                    value={newHabit.label}
                    onChange={(e) => setNewHabit({ ...newHabit, label: e.target.value })}
                    placeholder="Add custom daily checkbox (e.g., 10 min abs, Take whey)..."
                    className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white outline-none focus:border-lime-400"
                  />
                  <button
                    type="submit"
                    className="flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-semibold text-white hover:bg-zinc-700"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                </form>
              </div>

              {/* Notes & Optional Proof Link */}
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold uppercase text-zinc-400">Session Notes</label>
                  <input
                    value={dayForm.notes}
                    onChange={(e) => setDayForm({ ...dayForm, notes: e.target.value })}
                    placeholder="How did today’s workout feel?"
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-lime-400"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase text-zinc-400">Proof URL (Optional)</label>
                  <input
                    value={dayForm.proof_url}
                    onChange={(e) => setDayForm({ ...dayForm, proof_url: e.target.value })}
                    placeholder="https://... (watch screenshot / gym selfie)"
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-lime-400"
                  />
                </div>
              </div>

              {/* Verification Status & Save Bar */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-zinc-800 pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <BadgePill variant="lime">Est. +{estimatedTodayPoints} pts</BadgePill>
                  <BadgePill
                    variant={
                      dayForm.verification_status === 'approved'
                        ? 'emerald'
                        : dayForm.verification_status === 'rejected'
                        ? 'rose'
                        : 'amber'
                    }
                  >
                    Status: {dayForm.verification_status}
                  </BadgePill>
                  {dayForm.qr_verified && <BadgePill variant="cyan">QR Verified ✓</BadgePill>}
                  {dayForm.owner_note && (
                    <span className="text-xs text-zinc-400">Owner: “{dayForm.owner_note}”</span>
                  )}
                </div>
                <button
                  onClick={() => saveDay()}
                  disabled={savingDay}
                  className="inline-flex items-center gap-2 rounded-xl bg-lime-400 px-6 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-lime-300 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {savingDay ? 'Saving…' : 'Save Daily Routine'}
                </button>
              </div>
            </div>
          </div>

          {/* Right Rail: Live Workout Timer + QR Check-in */}
          <div className="space-y-6 lg:col-span-4">
            <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6 text-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">Live Workout Timer</p>
              <p className="mt-3 font-display text-6xl font-extrabold tracking-tight text-white tabular-nums">
                {formatTimer(timerSeconds)}
              </p>
              <div className="mt-5 flex justify-center gap-2">
                <button
                  onClick={() => setTimerRunning((r) => !r)}
                  className={`flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-bold transition ${
                    timerRunning
                      ? 'bg-amber-400 text-zinc-950 hover:bg-amber-300'
                      : 'bg-lime-400 text-zinc-950 hover:bg-lime-300'
                  }`}
                >
                  {timerRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {timerRunning ? 'Pause' : 'Start'}
                </button>
                <button
                  onClick={() => { setTimerRunning(false); setTimerSeconds(0); }}
                  className="rounded-xl border border-zinc-700 bg-zinc-800 p-2.5 text-zinc-300 hover:text-white"
                  title="Reset timer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>
              {timerSeconds >= 60 && (
                <button
                  onClick={applyTimerToHours}
                  className="mt-4 w-full rounded-xl border border-lime-400/40 bg-lime-400/10 py-2 text-xs font-bold text-lime-300 hover:bg-lime-400/20"
                >
                  Use Elapsed Time in Workout Hours
                </button>
              )}
              <p className="mt-3 text-[11px] text-zinc-500">
                Daily cap for leaderboard points: {data.settings.max_countable_hours_per_day} hrs/day
              </p>
            </div>

            <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6">
              <div className="flex items-center gap-2">
                <QrCode className="h-5 w-5 text-lime-400" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-white">Gym QR Check-In</h3>
              </div>
              <p className="mt-1.5 text-xs text-zinc-400">
                Enter today’s code displayed at the Owner desk to verify attendance &amp; earn{' '}
                <strong className="text-lime-400">+{data.settings.qr_bonus_points} bonus pts</strong>.
              </p>
              {dayForm.qr_verified ? (
                <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-center text-sm font-bold text-emerald-300">
                  ✓ Attendance QR Verified Today
                </div>
              ) : (
                <form onSubmit={handleQrCheckIn} className="mt-4 space-y-2.5">
                  <input
                    value={qrInput}
                    onChange={(e) => setQrInput(e.target.value)}
                    placeholder="GF-YYYYMMDD-..."
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-xs uppercase text-white outline-none focus:border-lime-400"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-cyan-400 py-2 text-xs font-bold text-zinc-950 hover:bg-cyan-300"
                  >
                    Verify Daily Check-In
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FITNESS CALCULATORS & PROFILE */}
      {tab === 'calculator' && profileForm && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <form onSubmit={saveProfile} className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6 space-y-4">
              <h2 className="font-display text-2xl font-bold uppercase text-white">
                Body Stats &amp; Leaderboard Privacy
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold uppercase text-zinc-400">Full Name</label>
                  <input value={profileForm.full_name} onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase text-zinc-400">Display Nickname (TV Board)</label>
                  <input value={profileForm.display_name} onChange={(e) => setProfileForm({ ...profileForm, display_name: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase text-zinc-400">Leaderboard Privacy</label>
                  <select value={profileForm.leaderboard_privacy} onChange={(e) => setProfileForm({ ...profileForm, leaderboard_privacy: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white">
                    <option value="full">Show Full Name</option>
                    <option value="nickname">Show Nickname Only</option>
                    <option value="anonymous">Anonymous (Athlete #ID)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase text-zinc-400">Phone</label>
                  <input value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="text-xs font-semibold uppercase text-zinc-400">Age</label>
                  <input type="number" value={profileForm.age} onChange={(e) => setProfileForm({ ...profileForm, age: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase text-zinc-400">Height (cm)</label>
                  <input type="number" value={profileForm.height_cm} onChange={(e) => setProfileForm({ ...profileForm, height_cm: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase text-zinc-400">Current Weight (kg)</label>
                  <input type="number" step="0.1" value={profileForm.current_weight_kg} onChange={(e) => setProfileForm({ ...profileForm, current_weight_kg: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase text-zinc-400">Target Weight (kg)</label>
                  <input type="number" step="0.1" value={profileForm.target_weight_kg} onChange={(e) => setProfileForm({ ...profileForm, target_weight_kg: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-semibold uppercase text-zinc-400">Gender</label>
                  <select value={profileForm.gender} onChange={(e) => setProfileForm({ ...profileForm, gender: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white">
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase text-zinc-400">Goal</label>
                  <select value={profileForm.goal} onChange={(e) => setProfileForm({ ...profileForm, goal: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white">
                    <option value="fat_loss">Fat Loss</option>
                    <option value="muscle_gain">Muscle Gain</option>
                    <option value="strength">Strength</option>
                    <option value="maintenance">Maintenance</option>
                    <option value="general_fitness">General Fitness</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase text-zinc-400">Activity Level</label>
                  <select value={profileForm.activity_level} onChange={(e) => setProfileForm({ ...profileForm, activity_level: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white">
                    <option value="sedentary">Sedentary (1.2×)</option>
                    <option value="light">Light (1.375×)</option>
                    <option value="moderate">Moderate (1.55×)</option>
                    <option value="active">Active (1.725×)</option>
                    <option value="very_active">Very Active (1.9×)</option>
                  </select>
                </div>
              </div>

              <button type="submit" className="rounded-xl bg-lime-400 px-6 py-2.5 text-sm font-bold text-zinc-950 hover:bg-lime-300">
                Save &amp; Recalculate Metrics
              </button>
            </form>
          </div>

          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6">
              <p className="text-xs font-bold uppercase tracking-widest text-lime-400">Auto-Calculated Health Engine</p>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-3.5">
                  <p className="text-[11px] uppercase text-zinc-400">BMI</p>
                  <p className="font-display text-3xl font-bold text-white">{data.metrics.bmi}</p>
                  <p className="text-xs text-lime-400">{data.metrics.bmi_category}</p>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-3.5">
                  <p className="text-[11px] uppercase text-zinc-400">BMR (Rest)</p>
                  <p className="font-display text-3xl font-bold text-white">{data.metrics.bmr}</p>
                  <p className="text-xs text-zinc-400">kcal / day</p>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-3.5">
                  <p className="text-[11px] uppercase text-zinc-400">TDEE (Maintain)</p>
                  <p className="font-display text-3xl font-bold text-cyan-400">{data.metrics.tdee}</p>
                  <p className="text-xs text-zinc-400">kcal / day</p>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-3.5">
                  <p className="text-[11px] uppercase text-zinc-400">Target Calories</p>
                  <p className="font-display text-3xl font-bold text-lime-400">{data.metrics.target_calories}</p>
                  <p className="text-xs text-zinc-400">{goalLabel(data.profile?.goal)}</p>
                </div>
              </div>

              <div className="mt-4 space-y-2.5 rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
                <p className="text-xs font-bold uppercase text-zinc-300">Daily Macro Split</p>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-rose-500/10 py-2">
                    <p className="font-display text-2xl font-bold text-rose-400">{data.metrics.macros.protein_g}g</p>
                    <p className="text-[11px] text-zinc-400">Protein</p>
                  </div>
                  <div className="rounded-xl bg-amber-500/10 py-2">
                    <p className="font-display text-2xl font-bold text-amber-400">{data.metrics.macros.carbs_g}g</p>
                    <p className="text-[11px] text-zinc-400">Carbs</p>
                  </div>
                  <div className="rounded-xl bg-cyan-500/10 py-2">
                    <p className="font-display text-2xl font-bold text-cyan-400">{data.metrics.macros.fat_g}g</p>
                    <p className="text-[11px] text-zinc-400">Fats</p>
                  </div>
                </div>
                <p className="pt-2 text-xs text-zinc-400">
                  Ideal Weight Range: <strong className="text-white">{data.metrics.ideal_weight_min}–{data.metrics.ideal_weight_max} kg</strong> • Water Target: <strong className="text-cyan-400">{data.metrics.water_liters} L/day</strong>
                </p>
              </div>

              <div className="mt-4">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-400">Goal Progress ({data.profile.start_weight_kg} → {data.profile.target_weight_kg} kg)</span>
                  <span className="font-bold text-lime-400">{data.metrics.goal_progress_pct}%</span>
                </div>
                <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-lime-400 to-emerald-400 transition-all"
                    style={{ width: `${data.metrics.goal_progress_pct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PROGRESS CHARTS, HEATMAP & BODY MEASUREMENTS */}
      {tab === 'progress' && (
        <div className="mt-6 space-y-6">
          {/* 30-Day Consistency Heatmap */}
          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl font-bold uppercase text-white">30-Day Consistency Calendar</h2>
                <p className="text-xs text-zinc-400">Click any day to open or edit its routine checkbox and workout hours</p>
              </div>
              <div className="flex flex-wrap gap-3 text-[11px] text-zinc-400">
                <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-lime-400" /> Workout Done</span>
                <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-cyan-400/70" /> Rest Day</span>
                <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-amber-400/70" /> Pending</span>
                <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-zinc-800" /> Missed</span>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-6 gap-2 sm:grid-cols-10">
              {data.calendar.map((c) => (
                <button
                  key={c.date}
                  onClick={() => {
                    loadSpecificDate(c.date);
                    setTab('today');
                  }}
                  title={`${c.date}: ${c.workout_hours}h • ${c.routine_pct}% routine`}
                  className={`rounded-xl border p-2 text-center transition hover:scale-105 ${
                    c.verification_status === 'pending' && c.workout_completed
                      ? 'border-amber-400/50 bg-amber-400/20 text-amber-200'
                      : c.workout_completed
                      ? 'border-lime-400/40 bg-lime-400/20 text-lime-200'
                      : c.is_rest_day
                      ? 'border-cyan-400/40 bg-cyan-400/15 text-cyan-200'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-500'
                  }`}
                >
                  <p className="text-[10px] font-bold">{c.short_date}</p>
                  <p className="font-display text-lg font-bold leading-tight">
                    {c.workout_completed ? `${c.workout_hours}h` : c.is_rest_day ? 'R' : '—'}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6">
              <h3 className="font-display text-xl font-bold uppercase text-white">Daily Workout Hours (Last 14 Days)</h3>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.calendar.slice(-14)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                    <XAxis dataKey="short_date" stroke="#71717a" fontSize={11} />
                    <YAxis stroke="#71717a" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: '#18181b', border: '1px solid #3f3f46', borderRadius: 12 }} />
                    <Bar dataKey="workout_hours" fill="#a3e635" radius={[6, 6, 0, 0]} name="Hours" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6">
              <h3 className="font-display text-xl font-bold uppercase text-white">Body Weight Trend (kg)</h3>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.measurements}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                    <XAxis dataKey="measure_date" stroke="#71717a" fontSize={11} tickFormatter={(v) => v.slice(5)} />
                    <YAxis stroke="#71717a" fontSize={11} domain={['auto', 'auto']} />
                    <Tooltip contentStyle={{ backgroundColor: '#18181b', border: '1px solid #3f3f46', borderRadius: 12 }} />
                    <Line type="monotone" dataKey="weight_kg" stroke="#22d3ee" strokeWidth={3} dot={{ r: 4 }} name="Weight (kg)" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Add Body Measurement + Badges */}
          <div className="grid gap-6 lg:grid-cols-12">
            <form onSubmit={addMeasurement} className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6 lg:col-span-7">
              <div className="flex items-center gap-2">
                <Scale className="h-5 w-5 text-cyan-400" />
                <h3 className="font-display text-xl font-bold uppercase text-white">Log Body Measurements</h3>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <input type="date" value={measForm.measure_date} onChange={(e) => setMeasForm({ ...measForm, measure_date: e.target.value })}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
                <input required type="number" step="0.1" placeholder="Weight kg *" value={measForm.weight_kg} onChange={(e) => setMeasForm({ ...measForm, weight_kg: e.target.value })}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
                <input type="number" step="0.1" placeholder="Body fat %" value={measForm.body_fat_pct} onChange={(e) => setMeasForm({ ...measForm, body_fat_pct: e.target.value })}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
                <input type="number" step="0.1" placeholder="Waist cm" value={measForm.waist_cm} onChange={(e) => setMeasForm({ ...measForm, waist_cm: e.target.value })}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
                <input type="number" step="0.1" placeholder="Chest cm" value={measForm.chest_cm} onChange={(e) => setMeasForm({ ...measForm, chest_cm: e.target.value })}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
                <input type="number" step="0.1" placeholder="Arms cm" value={measForm.arms_cm} onChange={(e) => setMeasForm({ ...measForm, arms_cm: e.target.value })}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
                <input type="number" step="0.1" placeholder="Thighs cm" value={measForm.thighs_cm} onChange={(e) => setMeasForm({ ...measForm, thighs_cm: e.target.value })}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
                <button type="submit" className="rounded-xl bg-cyan-400 px-3 py-2 text-xs font-bold text-zinc-950 hover:bg-cyan-300">
                  Save Entry
                </button>
              </div>
            </form>

            <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6 lg:col-span-5">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-amber-400" />
                <h3 className="font-display text-xl font-bold uppercase text-white">Earned Badges ({data.badges.length})</h3>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {data.badges.length === 0 ? (
                  <p className="text-xs text-zinc-500">Complete check-ins to unlock badges!</p>
                ) : (
                  data.badges.map((b) => (
                    <BadgePill key={b.badge_code} variant="amber">
                      <Award className="h-3 w-3" /> {b.badge_name}
                    </BadgePill>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: WORKOUTS & PR LOGGER */}
      {tab === 'workouts' && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <form onSubmit={addWorkout} className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6 lg:col-span-5 space-y-4">
            <h2 className="font-display text-2xl font-bold uppercase text-white">Log Exercises &amp; PRs</h2>
            <div className="grid grid-cols-2 gap-3">
              <input value={wForm.title} onChange={(e) => setWForm({ ...wForm, title: e.target.value })} placeholder="Workout Title"
                className="col-span-2 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
              <input type="date" value={wForm.workout_date} onChange={(e) => setWForm({ ...wForm, workout_date: e.target.value })}
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
              <input type="number" placeholder="Duration (min)" value={wForm.duration_minutes} onChange={(e) => setWForm({ ...wForm, duration_minutes: e.target.value })}
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
            </div>

            <div className="space-y-2">
              {wForm.sets.map((s, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 p-2">
                  <input placeholder="Exercise" value={s.exercise_name}
                    onChange={(e) => {
                      const next = [...wForm.sets];
                      next[idx].exercise_name = e.target.value;
                      setWForm({ ...wForm, sets: next });
                    }}
                    className="col-span-5 rounded-lg bg-zinc-900 px-2 py-1.5 text-xs text-white" />
                  <input type="number" placeholder="Sets" value={s.sets_count}
                    onChange={(e) => {
                      const next = [...wForm.sets];
                      next[idx].sets_count = e.target.value;
                      setWForm({ ...wForm, sets: next });
                    }}
                    className="col-span-2 rounded-lg bg-zinc-900 px-2 py-1.5 text-xs text-white" />
                  <input type="number" placeholder="Reps" value={s.reps}
                    onChange={(e) => {
                      const next = [...wForm.sets];
                      next[idx].reps = e.target.value;
                      setWForm({ ...wForm, sets: next });
                    }}
                    className="col-span-2 rounded-lg bg-zinc-900 px-2 py-1.5 text-xs text-white" />
                  <input type="number" placeholder="kg" value={s.weight_kg}
                    onChange={(e) => {
                      const next = [...wForm.sets];
                      next[idx].weight_kg = e.target.value;
                      setWForm({ ...wForm, sets: next });
                    }}
                    className="col-span-3 rounded-lg bg-zinc-900 px-2 py-1.5 text-xs text-lime-400" />
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setWForm({
                    ...wForm,
                    sets: [...wForm.sets, { exercise_name: '', muscle_group: 'Back', sets_count: 3, reps: 10, weight_kg: 30 }],
                  })
                }
                className="text-xs font-semibold text-cyan-400 hover:text-cyan-300"
              >
                + Add another exercise
              </button>
            </div>
            <button type="submit" className="w-full rounded-xl bg-lime-400 py-2.5 text-sm font-bold text-zinc-950 hover:bg-lime-300">
              Save Workout &amp; Detect PRs
            </button>
          </form>

          <div className="space-y-4 lg:col-span-7">
            {workouts.map((w) => (
              <div key={w.id} className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-base font-bold text-white">{w.title}</h3>
                    <p className="text-xs text-zinc-400">
                      {w.workout_date} • {w.duration_minutes} min • Total Volume: <strong className="text-lime-400">{w.total_volume} kg</strong>
                    </p>
                  </div>
                </div>
                <div className="mt-3 space-y-1.5">
                  {w.sets?.map((s) => (
                    <div key={s.id} className="flex items-center justify-between rounded-xl bg-zinc-950 px-3 py-2 text-xs">
                      <span className="font-semibold text-zinc-200">{s.exercise_name}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-zinc-400">
                          {s.sets_count}×{s.reps} @ {s.weight_kg} kg (1RM: {s.est_1rm} kg)
                        </span>
                        {s.is_pr === 1 && <BadgePill variant="amber">PR 🏆</BadgePill>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: PLANS, FEEDBACK & RANK */}
      {tab === 'plans' && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            {data.assignedPlans.map((p) => (
              <div key={p.id} className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <BadgePill variant={p.plan_type === 'diet' ? 'cyan' : 'lime'}>{p.plan_type.toUpperCase()} PLAN</BadgePill>
                    <h3 className="mt-2 font-display text-2xl font-bold uppercase text-white">{p.title}</h3>
                    <p className="text-xs text-zinc-400">Assigned by {p.trainer_name || 'Coach'}</p>
                  </div>
                  {p.target_calories && (
                    <div className="text-right">
                      <p className="font-display text-2xl font-bold text-lime-400">{p.target_calories} kcal</p>
                      <p className="text-xs text-zinc-400">{p.target_protein}g protein</p>
                    </div>
                  )}
                </div>
                <div className="mt-4 space-y-2">
                  {p.schedule?.map((row, idx) => (
                    <div key={idx} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs">
                      <span className="font-bold text-white">{row.day || row.meal}</span>
                      <span className="text-zinc-300">{row.focus || row.details}</span>
                      <span className="font-semibold text-lime-400">{row.duration || row.protein}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {data.feedback.length > 0 && (
              <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6">
                <h3 className="font-display text-xl font-bold uppercase text-white">Trainer Feedback</h3>
                <div className="mt-3 space-y-2">
                  {data.feedback.map((f) => (
                    <div key={f.id} className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3 text-xs text-zinc-200">
                      <p className="font-semibold text-cyan-300">{f.trainer_name} • {f.feedback_date}</p>
                      <p className="mt-1">{f.message}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6 lg:col-span-5">
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-amber-400" />
              <h3 className="font-display text-2xl font-bold uppercase text-white">Monthly Leaderboard</h3>
            </div>
            <div className="mt-4 space-y-2">
              {board.map((r) => (
                <div
                  key={r.user_id}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
                    r.user_id === data.user.id
                      ? 'border-lime-400 bg-lime-400/10'
                      : 'border-zinc-800 bg-zinc-950'
                  }`}
                >
                  <span className="w-6 text-center font-display text-xl font-bold text-amber-400">#{r.rank}</span>
                  <Avatar name={r.display_name} color={r.avatar_color} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-white">
                      {r.display_name} {r.user_id === data.user.id && '(You)'}
                    </p>
                    <p className="text-[11px] text-zinc-400">{r.hours}h • {r.streak}d streak • {r.consistency_pct}%</p>
                  </div>
                  <span className="font-display text-xl font-bold text-lime-400">{Math.round(r.score)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
