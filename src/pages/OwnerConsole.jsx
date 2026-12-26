import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CreditCard,
  Database,
  ExternalLink,
  History,
  LayoutDashboard,
  Megaphone,
  MonitorPlay,
  Pencil,
  Plus,
  QrCode,
  Save,
  Search,
  Settings,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, formatCurrency, getTodayISO } from '../api';
import { Avatar, BadgePill, Modal, StatCard } from '../components/UI';
import DatabaseStudio from '../components/DatabaseStudio';

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'members', label: 'Customers', icon: Users },
  { id: 'approvals', label: 'Approvals', icon: ClipboardCheck },
  { id: 'leaderboard', label: 'TV & Rules', icon: Settings },
  { id: 'payments', label: 'Plans & Fees', icon: CreditCard },
  { id: 'attendance', label: 'QR Attendance', icon: QrCode },
  { id: 'announcements', label: 'Announcements', icon: Megaphone },
  { id: 'database', label: 'Database Studio', icon: Database },
  { id: 'audit', label: 'Audit Log', icon: History },
];

export default function OwnerConsole() {
  const [tab, setTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [members, setMembers] = useState([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [approvals, setApprovals] = useState([]);
  const [rules, setRules] = useState(null);
  const [plans, setPlans] = useState([]);
  const [payments, setPayments] = useState([]);
  const [attendance, setAttendance] = useState(null);
  const [attDate, setAttDate] = useState(getTodayISO());
  const [announcements, setAnnouncements] = useState([]);
  const [audits, setAudits] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [templates, setTemplates] = useState([]);

  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  // Modals
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [newMember, setNewMember] = useState({
    full_name: '', email: '', phone: '', password: 'member123', gender: 'male',
    age: 24, height_cm: 172, current_weight_kg: 72, target_weight_kg: 68, goal: 'fat_loss', batch: 'morning',
  });
  const [memberDetail, setMemberDetail] = useState(null);
  const [memberEditForm, setMemberEditForm] = useState(null);
  const [overrideDay, setOverrideDay] = useState({
    log_date: getTodayISO(), workout_completed: true, is_rest_day: false, workout_hours: 1.5,
    workout_type: 'Full Body', verification_status: 'approved', owner_note: 'Verified by owner',
  });

  const [payForm, setPayForm] = useState({
    user_id: '', plan_id: '', amount: 1500, paid_amount: 1500, payment_method: 'UPI', notes: '',
  });
  const [planForm, setPlanForm] = useState({ name: '', duration_days: 30, price: 1500, description: '' });
  const [annForm, setAnnForm] = useState({ title: '', message: '', priority: 'normal', show_on_screen: true, show_in_app: true });
  const [newTemplate, setNewTemplate] = useState({ label: '', category: 'custom', points: 2 });

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const loadAll = useCallback(async () => {
    try {
      const [ov, mem, pl, tr] = await Promise.all([
        api('/api/owner/overview'),
        api('/api/owner/members'),
        api('/api/owner/plans'),
        api('/api/owner/trainers'),
      ]);
      setOverview(ov);
      setMembers(mem);
      setPlans(pl);
      setTrainers(tr);
      setRules(ov.settings);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (tab === 'approvals') api('/api/owner/approvals').then(setApprovals).catch(() => {});
    if (tab === 'leaderboard') {
      api('/api/owner/leaderboard/settings').then(setRules).catch(() => {});
      api('/api/owner/routine-templates').then(setTemplates).catch(() => {});
    }
    if (tab === 'payments') api('/api/owner/payments').then(setPayments).catch(() => {});
    if (tab === 'attendance') api(`/api/owner/attendance?date=${attDate}`).then(setAttendance).catch(() => {});
    if (tab === 'announcements') api('/api/owner/announcements').then(setAnnouncements).catch(() => {});
    if (tab === 'audit') api('/api/owner/audit-logs').then(setAudits).catch(() => {});
  }, [tab, attDate]);

  const openMemberEditor = async (uid) => {
    try {
      const d = await api(`/api/owner/members/${uid}`);
      setMemberDetail(d);
      setMemberEditForm({
        ...d.user,
        ...d.profile,
        audit_reason: '',
        new_password: '',
      });
      const existingToday = d.logs.find((l) => l.log_date === getTodayISO());
      setOverrideDay({
        log_date: getTodayISO(),
        workout_completed: existingToday ? existingToday.workout_completed === 1 : true,
        is_rest_day: existingToday ? existingToday.is_rest_day === 1 : false,
        workout_hours: existingToday ? Number(existingToday.workout_hours) : 1.0,
        workout_type: existingToday ? existingToday.workout_type : 'Full Body',
        verification_status: existingToday ? existingToday.verification_status : 'approved',
        owner_note: existingToday ? existingToday.owner_note : '',
        checks: existingToday ? existingToday.checks : {},
      });
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    try {
      await api('/api/owner/members', { method: 'POST', body: newMember });
      setAddMemberOpen(false);
      setNewMember({ full_name: '', email: '', phone: '', password: 'member123', gender: 'male', age: 24, height_cm: 172, current_weight_kg: 72, target_weight_kg: 68, goal: 'fat_loss', batch: 'morning' });
      await loadAll();
      notify('New member added to database!');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveMemberEdit = async (e) => {
    e.preventDefault();
    try {
      await api(`/api/owner/members/${memberDetail.user.id}`, { method: 'PUT', body: memberEditForm });
      notify('Customer record updated!');
      await loadAll();
      await openMemberEditor(memberDetail.user.id);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveOverrideDay = async (e) => {
    e.preventDefault();
    try {
      await api(`/api/owner/members/${memberDetail.user.id}/daily/${overrideDay.log_date}`, {
        method: 'PUT',
        body: overrideDay,
      });
      notify(`Updated ${overrideDay.log_date} log & checkboxes!`);
      await loadAll();
      await openMemberEditor(memberDetail.user.id);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteMember = async (uid, name) => {
    if (!window.confirm(`Permanently delete ${name} and all their logs from SQLite?`)) return;
    await api(`/api/owner/members/${uid}`, { method: 'DELETE' });
    setMemberDetail(null);
    await loadAll();
    notify(`Deleted member ${name}`);
  };

  const handleApproval = async (logId, status, hours) => {
    await api(`/api/owner/approvals/${logId}`, {
      method: 'POST',
      body: { status, workout_hours: hours },
    });
    const list = await api('/api/owner/approvals');
    setApprovals(list);
    loadAll();
    notify(`Log marked ${status}!`);
  };

  const handleSaveRules = async (e) => {
    e.preventDefault();
    const updated = await api('/api/owner/leaderboard/settings', { method: 'PUT', body: rules });
    setRules(updated);
    loadAll();
    notify('Leaderboard rules & TV screen settings saved!');
  };

  const handleAddTemplate = async (e) => {
    e.preventDefault();
    if (!newTemplate.label.trim()) return;
    await api('/api/owner/routine-templates', { method: 'POST', body: newTemplate });
    setNewTemplate({ label: '', category: 'custom', points: 2 });
    setTemplates(await api('/api/owner/routine-templates'));
    notify('Added global daily routine checkbox!');
  };

  const handleAddPayment = async (e) => {
    e.preventDefault();
    await api('/api/owner/payments', { method: 'POST', body: payForm });
    setPayForm({ user_id: '', plan_id: '', amount: 1500, paid_amount: 1500, payment_method: 'UPI', notes: '' });
    setPayments(await api('/api/owner/payments'));
    loadAll();
    notify('Payment recorded & membership extended!');
  };

  const handleAddPlan = async (e) => {
    e.preventDefault();
    await api('/api/owner/plans', { method: 'POST', body: planForm });
    setPlanForm({ name: '', duration_days: 30, price: 1500, description: '' });
    setPlans(await api('/api/owner/plans'));
    notify('Membership plan created!');
  };

  const handleManualAttendance = async (uid) => {
    await api('/api/owner/attendance/manual', { method: 'POST', body: { user_id: uid, check_date: attDate } });
    setAttendance(await api(`/api/owner/attendance?date=${attDate}`));
    notify('Attendance marked present!');
  };

  const handleAddAnnouncement = async (e) => {
    e.preventDefault();
    await api('/api/owner/announcements', { method: 'POST', body: annForm });
    setAnnForm({ title: '', message: '', priority: 'normal', show_on_screen: true, show_in_app: true });
    setAnnouncements(await api('/api/owner/announcements'));
    notify('Announcement posted to App & Gym TV!');
  };

  const filteredMembers = members.filter((m) =>
    `${m.full_name} ${m.email} ${m.phone} ${m.batch}`.toLowerCase().includes(memberSearch.toLowerCase())
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-amber-400">Gym Owner &amp; Admin Console</p>
          <h1 className="font-display text-4xl font-extrabold uppercase text-white">
            {overview?.settings?.gym_name || 'Gym Command Center'}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setAddMemberOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-lime-400 px-4 py-2.5 text-sm font-bold text-zinc-950 hover:bg-lime-300"
          >
            <Plus className="h-4 w-4" /> Add Customer
          </button>
          <Link
            to="/gym-screen"
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-bold text-white hover:border-lime-400/50 hover:text-lime-300"
          >
            <MonitorPlay className="h-4 w-4 text-lime-400" /> Open Gym TV <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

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

      {/* Navigation Tabs */}
      <div className="mt-6 flex flex-wrap gap-1.5 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-1.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === t.id
                ? 'bg-lime-400 text-zinc-950'
                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            <t.icon className="h-3.5 w-3.5" />
            {t.label}
            {t.id === 'approvals' && overview?.stats?.pendingApprovals > 0 && (
              <span className="ml-1 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-zinc-950">
                {overview.stats.pendingApprovals}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* OVERVIEW */}
      {tab === 'overview' && overview && (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Active Customers" value={overview.stats.totalMembers} sub={`${overview.stats.totalTrainers} trainer(s)`} icon={Users} accent="lime" />
            <StatCard label="Today Check-Ins" value={overview.stats.todayCheckins} sub={`${overview.stats.todayWorkouts} logged workouts`} icon={CheckCircle2} accent="cyan" />
            <StatCard label="Pending Approvals" value={overview.stats.pendingApprovals} sub={`${overview.stats.totalMonthHours}h logged this month`} icon={Clock} accent="amber" />
            <StatCard label="30-Day Revenue" value={formatCurrency(overview.stats.monthCollected)} sub={`Dues: ${formatCurrency(overview.stats.pendingDues)}`} icon={CreditCard} accent="emerald" />
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6 lg:col-span-8">
              <h2 className="font-display text-2xl font-bold uppercase text-white">14-Day Gym Activity (Total Hours &amp; Check-ins)</h2>
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overview.trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                    <XAxis dataKey="label" stroke="#71717a" fontSize={11} />
                    <YAxis stroke="#71717a" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: '#18181b', border: '1px solid #3f3f46', borderRadius: 12 }} />
                    <Bar dataKey="hours" fill="#a3e635" radius={[6, 6, 0, 0]} name="Workout Hours" />
                    <Bar dataKey="attendance" fill="#22d3ee" radius={[6, 6, 0, 0]} name="Attendance" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="space-y-4 lg:col-span-4">
              <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-5 text-center">
                <p className="text-xs font-bold uppercase tracking-widest text-lime-400">Today’s Check-In QR</p>
                <div className="mt-3 inline-block rounded-2xl bg-white p-3">
                  <QRCodeSVG value={overview.dailyQrToken} size={132} />
                </div>
                <p className="mt-2 font-mono text-xs text-zinc-300">{overview.dailyQrToken}</p>
              </div>

              <div className="rounded-3xl border border-amber-400/25 bg-amber-400/5 p-5">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-400" />
                  <h3 className="text-sm font-bold text-amber-300">Expiring Within 7 Days</h3>
                </div>
                <div className="mt-3 space-y-2">
                  {overview.expiringSoon.length === 0 ? (
                    <p className="text-xs text-zinc-400">All memberships active!</p>
                  ) : (
                    overview.expiringSoon.map((m) => (
                      <div key={m.id} className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-white">{m.full_name}</span>
                        <span className="font-mono text-amber-300">{m.membership_end}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CUSTOMERS CRUD */}
      {tab === 'members' && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
              <input
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Search customer by name, email, phone, batch…"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 pl-9 pr-4 text-sm text-white outline-none focus:border-lime-400"
              />
            </div>
            <p className="text-xs text-zinc-400">{filteredMembers.length} customers in database</p>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900/80">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-800 bg-zinc-950 text-[11px] uppercase tracking-wider text-zinc-400">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Today</th>
                  <th className="px-4 py-3">30d Hours</th>
                  <th className="px-4 py-3">Routine %</th>
                  <th className="px-4 py-3">Streak</th>
                  <th className="px-4 py-3">BMI / Goal</th>
                  <th className="px-4 py-3">Plan Expiry</th>
                  <th className="px-4 py-3 text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80">
                {filteredMembers.map((m) => (
                  <tr key={m.id} className="hover:bg-zinc-800/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={m.full_name} color={m.avatar_color} size="sm" />
                        <div>
                          <p className="font-bold text-white flex items-center gap-1.5">
                            {m.full_name}
                            {m.pinned_featured === 1 && <span title="Pinned Spotlight">⭐</span>}
                            {m.hide_from_leaderboard === 1 && <BadgePill variant="zinc">Hidden</BadgePill>}
                          </p>
                          <p className="text-[11px] text-zinc-400">{m.email} • {m.batch}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {m.todayLog?.workout_completed ? (
                        <BadgePill variant="lime">✓ {m.todayLog.workout_hours}h</BadgePill>
                      ) : m.todayLog?.is_rest_day ? (
                        <BadgePill variant="cyan">Rest</BadgePill>
                      ) : (
                        <BadgePill variant="zinc">Not yet</BadgePill>
                      )}
                    </td>
                    <td className="px-4 py-3 font-bold text-white">{m.monthStats.totalHours}h</td>
                    <td className="px-4 py-3 text-emerald-400 font-semibold">{m.monthStats.consistencyPct}%</td>
                    <td className="px-4 py-3 text-amber-400 font-semibold">{m.monthStats.currentStreak}d</td>
                    <td className="px-4 py-3 text-zinc-300">
                      {m.metrics.bmi} • {m.current_weight_kg}→{m.target_weight_kg}kg
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-300">{m.membership_end || '—'}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          onClick={() => openMemberEditor(m.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-lime-400 px-2.5 py-1.5 text-[11px] font-bold text-zinc-950 hover:bg-lime-300"
                        >
                          <Pencil className="h-3 w-3" /> Edit / Logs
                        </button>
                        <button
                          onClick={() => handleDeleteMember(m.id, m.full_name)}
                          className="rounded-lg border border-zinc-700 bg-zinc-800 p-1.5 text-rose-400 hover:bg-rose-500/20"
                          title="Delete customer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* APPROVALS QUEUE */}
      {tab === 'approvals' && (
        <div className="mt-6 space-y-3">
          {approvals.map((l) => (
            <div
              key={l.id}
              className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center ${
                l.verification_status === 'pending'
                  ? 'border-amber-400/50 bg-amber-400/10'
                  : 'border-zinc-800 bg-zinc-900/80'
              }`}
            >
              <div className="flex items-center gap-3">
                <Avatar name={l.full_name} color={l.avatar_color} size="md" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-white">{l.full_name}</p>
                    <BadgePill variant={l.verification_status === 'pending' ? 'amber' : l.verification_status === 'approved' ? 'emerald' : 'rose'}>
                      {l.verification_status}
                    </BadgePill>
                    {l.qr_verified === 1 && <BadgePill variant="cyan">QR Verified</BadgePill>}
                    {l.has_checkin > 0 && <BadgePill variant="lime">Checked In</BadgePill>}
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-300">
                    {l.log_date} • <strong className="text-lime-400">{l.workout_hours} hrs</strong> • {l.workout_type} ({l.intensity})
                  </p>
                  {l.notes && <p className="mt-1 text-xs italic text-zinc-400">“{l.notes}”</p>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleApproval(l.id, 'approved', l.workout_hours)}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
                >
                  <Check className="h-3.5 w-3.5" /> Approve
                </button>
                <button
                  onClick={() => handleApproval(l.id, 'rejected', l.workout_hours)}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/20"
                >
                  <XCircle className="h-3.5 w-3.5" /> Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* LEADERBOARD RULES & GLOBAL CHECKBOX TEMPLATES */}
      {tab === 'leaderboard' && rules && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleSaveRules} className="space-y-4 rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6 lg:col-span-7">
            <h2 className="font-display text-2xl font-bold uppercase text-white">Gym TV Screen &amp; Scoring Rules</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold uppercase text-zinc-400">Gym Name</label>
                <input value={rules.gym_name} onChange={(e) => setRules({ ...rules, gym_name: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-zinc-400">Season Name</label>
                <input value={rules.season_name} onChange={(e) => setRules({ ...rules, season_name: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold uppercase text-zinc-400">TV Tagline</label>
                <input value={rules.gym_tagline} onChange={(e) => setRules({ ...rules, gym_tagline: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-zinc-400">Active Challenge Title</label>
                <input value={rules.active_challenge_title} onChange={(e) => setRules({ ...rules, active_challenge_title: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-zinc-400">Challenge Target Hours</label>
                <input type="number" value={rules.active_challenge_target_hours} onChange={(e) => setRules({ ...rules, active_challenge_target_hours: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <label className="text-[11px] uppercase text-zinc-400">Workout Checkbox Pts</label>
                <input type="number" value={rules.workout_points} onChange={(e) => setRules({ ...rules, workout_points: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-lime-400" />
              </div>
              <div>
                <label className="text-[11px] uppercase text-zinc-400">Points / Hour</label>
                <input type="number" value={rules.points_per_hour} onChange={(e) => setRules({ ...rules, points_per_hour: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-lime-400" />
              </div>
              <div>
                <label className="text-[11px] uppercase text-zinc-400">Habit Checkbox Pts</label>
                <input type="number" value={rules.routine_item_points} onChange={(e) => setRules({ ...rules, routine_item_points: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-lime-400" />
              </div>
              <div>
                <label className="text-[11px] uppercase text-zinc-400">Max Countable Hrs/Day</label>
                <input type="number" step="0.5" value={rules.max_countable_hours_per_day} onChange={(e) => setRules({ ...rules, max_countable_hours_per_day: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
              </div>
              <div>
                <label className="text-[11px] uppercase text-zinc-400">QR Bonus Pts</label>
                <input type="number" value={rules.qr_bonus_points} onChange={(e) => setRules({ ...rules, qr_bonus_points: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-cyan-400" />
              </div>
              <div>
                <label className="text-[11px] uppercase text-zinc-400">TV Rotate (Seconds)</label>
                <input type="number" min="4" value={rules.auto_rotate_seconds} onChange={(e) => setRules({ ...rules, auto_rotate_seconds: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-zinc-800 pt-4">
              <label className="flex items-center gap-2 text-sm text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(rules.verified_only)}
                  onChange={(e) => setRules({ ...rules, verified_only: e.target.checked ? 1 : 0 })}
                  className="h-4 w-4 accent-lime-400"
                />
                Count only Owner-Verified logs on Gym TV Screen
              </label>
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-lime-400 px-5 py-2.5 text-sm font-bold text-zinc-950 hover:bg-lime-300">
                <Save className="h-4 w-4" /> Save Rules
              </button>
            </div>
          </form>

          <div className="space-y-4 rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6 lg:col-span-5">
            <h3 className="font-display text-2xl font-bold uppercase text-white">Default Daily Checkboxes</h3>
            <p className="text-xs text-zinc-400">These routine checkboxes appear for every customer in the gym.</p>
            <div className="space-y-2">
              {templates.map((t) => (
                <div key={t.id} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs">
                  <div>
                    <p className="font-semibold text-white">{t.label}</p>
                    <p className="text-[10px] text-zinc-500">
                      {t.member_name ? `Custom: ${t.member_name}` : 'Global'} • +{t.points} pts
                    </p>
                  </div>
                  <button
                    onClick={async () => {
                      await api(`/api/owner/routine-templates/${t.id}`, { method: 'DELETE' });
                      setTemplates(await api('/api/owner/routine-templates'));
                    }}
                    className="text-zinc-500 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddTemplate} className="flex gap-2 pt-2">
              <input
                value={newTemplate.label}
                onChange={(e) => setNewTemplate({ ...newTemplate, label: e.target.value })}
                placeholder="New global habit checkbox…"
                className="flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"
              />
              <input
                type="number"
                value={newTemplate.points}
                onChange={(e) => setNewTemplate({ ...newTemplate, points: e.target.value })}
                className="w-16 rounded-xl border border-zinc-700 bg-zinc-950 px-2 py-2 text-xs text-lime-400"
              />
              <button type="submit" className="rounded-xl bg-lime-400 px-3 py-2 text-xs font-bold text-zinc-950">Add</button>
            </form>
          </div>
        </div>
      )}

      {/* PAYMENTS & PLANS */}
      {tab === 'payments' && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <form onSubmit={handleAddPayment} className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6">
              <h2 className="font-display text-2xl font-bold uppercase text-white">Record Payment</h2>
              <select required value={payForm.user_id} onChange={(e) => setPayForm({ ...payForm, user_id: e.target.value })}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white">
                <option value="">Select customer…</option>
                {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
              </select>
              <select value={payForm.plan_id} onChange={(e) => {
                const pl = plans.find((p) => String(p.id) === e.target.value);
                setPayForm({ ...payForm, plan_id: e.target.value, amount: pl?.price || payForm.amount, paid_amount: pl?.price || payForm.paid_amount });
              }}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white">
                <option value="">Select plan…</option>
                {plans.map((p) => <option key={p.id} value={p.id}>{p.name} ({formatCurrency(p.price)})</option>)}
              </select>
              <div className="grid grid-cols-3 gap-2">
                <input type="number" placeholder="Total ₹" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
                <input type="number" placeholder="Paid ₹" value={payForm.paid_amount} onChange={(e) => setPayForm({ ...payForm, paid_amount: e.target.value })}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-lime-400" />
                <select value={payForm.payment_method} onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-2 py-2 text-xs text-white">
                  <option>UPI</option><option>Cash</option><option>Card</option><option>Bank</option>
                </select>
              </div>
              <button type="submit" className="w-full rounded-xl bg-lime-400 py-2.5 text-sm font-bold text-zinc-950 hover:bg-lime-300">
                Save Payment &amp; Extend Plan
              </button>
            </form>

            <form onSubmit={handleAddPlan} className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6">
              <h3 className="font-display text-xl font-bold uppercase text-white">Create Membership Plan</h3>
              <div className="grid grid-cols-3 gap-2">
                <input required placeholder="Plan Name" value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                  className="col-span-3 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
                <input type="number" placeholder="Days" value={planForm.duration_days} onChange={(e) => setPlanForm({ ...planForm, duration_days: e.target.value })}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
                <input type="number" placeholder="Price ₹" value={planForm.price} onChange={(e) => setPlanForm({ ...planForm, price: e.target.value })}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-lime-400" />
                <button type="submit" className="rounded-xl bg-cyan-400 px-3 py-2 text-xs font-bold text-zinc-950">Add</button>
              </div>
            </form>
          </div>

          <div className="overflow-x-auto rounded-3xl border border-zinc-800 bg-zinc-900/80 p-4 lg:col-span-7">
            <h3 className="px-2 pb-3 font-display text-2xl font-bold uppercase text-white">Recent Payments</h3>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-800 text-[11px] uppercase text-zinc-400">
                <tr>
                  <th className="px-3 py-2">Customer</th>
                  <th className="px-3 py-2">Plan</th>
                  <th className="px-3 py-2">Amount</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80">
                {payments.map((py) => (
                  <tr key={py.id}>
                    <td className="px-3 py-2.5 font-semibold text-white">{py.full_name}</td>
                    <td className="px-3 py-2.5 text-zinc-300">{py.plan_name || '—'}</td>
                    <td className="px-3 py-2.5 font-mono text-lime-400">{formatCurrency(py.paid_amount)} / {formatCurrency(py.amount)}</td>
                    <td className="px-3 py-2.5">
                      <BadgePill variant={py.status === 'paid' ? 'emerald' : py.status === 'partial' ? 'amber' : 'rose'}>
                        {py.status}
                      </BadgePill>
                    </td>
                    <td className="px-3 py-2.5 text-zinc-400">{py.paid_date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* QR ATTENDANCE */}
      {tab === 'attendance' && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6 text-center lg:col-span-4">
            <h2 className="font-display text-2xl font-bold uppercase text-white">Daily Check-In QR</h2>
            <input type="date" value={attDate} onChange={(e) => setAttDate(e.target.value)}
              className="mt-3 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-white" />
            {attendance?.qrToken && (
              <>
                <div className="mt-4 inline-block rounded-2xl bg-white p-4">
                  <QRCodeSVG value={attendance.qrToken} size={180} />
                </div>
                <p className="mt-3 font-mono text-sm font-bold text-lime-400">{attendance.qrToken}</p>
                <p className="mt-1 text-xs text-zinc-400">Customers enter or scan this code in their app for verified bonus points.</p>
              </>
            )}
          </div>
          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6 lg:col-span-8">
            <h3 className="font-display text-2xl font-bold uppercase text-white">
              Attendance for {attDate} ({attendance?.records?.length || 0})
            </h3>
            <div className="mt-4 flex flex-wrap gap-2">
              {members.map((m) => {
                const present = attendance?.records?.some((r) => r.user_id === m.id);
                return (
                  <button
                    key={m.id}
                    onClick={() => !present && handleManualAttendance(m.id)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      present
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-lime-400'
                    }`}
                  >
                    {present ? '✓ ' : '+ '}{m.full_name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ANNOUNCEMENTS */}
      {tab === 'announcements' && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleAddAnnouncement} className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6 lg:col-span-5">
            <h2 className="font-display text-2xl font-bold uppercase text-white">Broadcast Announcement</h2>
            <input required placeholder="Headline" value={annForm.title} onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white" />
            <textarea required rows={3} placeholder="Message shown in Member App & Gym TV Ticker…" value={annForm.message}
              onChange={(e) => setAnnForm({ ...annForm, message: e.target.value })}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
            <div className="flex items-center justify-between text-xs text-zinc-300">
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={annForm.show_on_screen} onChange={(e) => setAnnForm({ ...annForm, show_on_screen: e.target.checked })} className="accent-lime-400" />
                Show on Gym TV
              </label>
              <select value={annForm.priority} onChange={(e) => setAnnForm({ ...annForm, priority: e.target.value })}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white">
                <option value="normal">Normal</option>
                <option value="high">High Priority</option>
              </select>
            </div>
            <button type="submit" className="w-full rounded-xl bg-lime-400 py-2.5 text-sm font-bold text-zinc-950">
              Publish Broadcast
            </button>
          </form>

          <div className="space-y-3 lg:col-span-7">
            {announcements.map((a) => (
              <div key={a.id} className="flex items-start justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-white">{a.title}</h3>
                    {a.priority === 'high' && <BadgePill variant="amber">High</BadgePill>}
                    {a.show_on_screen === 1 && <BadgePill variant="lime">On TV</BadgePill>}
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">{a.message}</p>
                </div>
                <button
                  onClick={async () => {
                    await api(`/api/owner/announcements/${a.id}`, { method: 'DELETE' });
                    setAnnouncements(await api('/api/owner/announcements'));
                  }}
                  className="text-zinc-500 hover:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* DATABASE STUDIO */}
      {tab === 'database' && <div className="mt-6"><DatabaseStudio onNotify={notify} /></div>}

      {/* AUDIT LOG */}
      {tab === 'audit' && (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900/80">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800 bg-zinc-950 text-[11px] uppercase text-zinc-400">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              {audits.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-2.5 font-mono text-zinc-500">{a.created_at}</td>
                  <td className="px-4 py-2.5"><BadgePill variant="cyan">{a.action}</BadgePill></td>
                  <td className="px-4 py-2.5 text-zinc-200">{a.actor_name || 'System'}</td>
                  <td className="px-4 py-2.5 text-zinc-200">{a.target_name || '—'}</td>
                  <td className="px-4 py-2.5 text-zinc-400">{a.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Member Modal */}
      <Modal open={addMemberOpen} onClose={() => setAddMemberOpen(false)} title="Add New Gym Customer">
        <form onSubmit={handleAddMember} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder="Full Name *" value={newMember.full_name} onChange={(e) => setNewMember({ ...newMember, full_name: e.target.value })}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
            <input required type="email" placeholder="Email *" value={newMember.email} onChange={(e) => setNewMember({ ...newMember, email: e.target.value })}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
            <input placeholder="Phone" value={newMember.phone} onChange={(e) => setNewMember({ ...newMember, phone: e.target.value })}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
            <input placeholder="Temp Password" value={newMember.password} onChange={(e) => setNewMember({ ...newMember, password: e.target.value })}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
            <input type="number" step="0.1" placeholder="Weight kg" value={newMember.current_weight_kg} onChange={(e) => setNewMember({ ...newMember, current_weight_kg: e.target.value })}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
            <input type="number" step="0.1" placeholder="Goal kg" value={newMember.target_weight_kg} onChange={(e) => setNewMember({ ...newMember, target_weight_kg: e.target.value })}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
            <select value={newMember.goal} onChange={(e) => setNewMember({ ...newMember, goal: e.target.value })}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white">
              <option value="fat_loss">Fat Loss</option><option value="muscle_gain">Muscle Gain</option><option value="strength">Strength</option><option value="general_fitness">General Fitness</option>
            </select>
            <select value={newMember.batch} onChange={(e) => setNewMember({ ...newMember, batch: e.target.value })}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white">
              <option value="morning">Morning</option><option value="afternoon">Afternoon</option><option value="evening">Evening</option>
            </select>
          </div>
          <button type="submit" className="w-full rounded-xl bg-lime-400 py-2.5 text-sm font-bold text-zinc-950">Create Customer</button>
        </form>
      </Modal>

      {/* Member Full Detail & Log Override Modal */}
      <Modal
        open={Boolean(memberDetail && memberEditForm)}
        onClose={() => setMemberDetail(null)}
        title={memberDetail ? `Manage Customer: ${memberDetail.user.full_name}` : ''}
        subtitle="Edit profile, bonus points, TV visibility, or directly override daily checkboxes & workout hours"
        wide
      >
        {memberDetail && memberEditForm && (
          <div className="grid gap-6 lg:grid-cols-2">
            <form onSubmit={handleSaveMemberEdit} className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-lime-400">Profile &amp; Leaderboard Controls</h4>
              <div className="grid grid-cols-2 gap-2.5">
                <input value={memberEditForm.full_name} onChange={(e) => setMemberEditForm({ ...memberEditForm, full_name: e.target.value })}
                  placeholder="Full name" className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
                <input value={memberEditForm.phone} onChange={(e) => setMemberEditForm({ ...memberEditForm, phone: e.target.value })}
                  placeholder="Phone" className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
                <div>
                  <label className="text-[10px] uppercase text-zinc-500">Manual Bonus Pts</label>
                  <input type="number" value={memberEditForm.manual_bonus_points} onChange={(e) => setMemberEditForm({ ...memberEditForm, manual_bonus_points: e.target.value })}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-amber-400" />
                </div>
                <div>
                  <label className="text-[10px] uppercase text-zinc-500">Plan Valid Until</label>
                  <input type="date" value={memberEditForm.membership_end || ''} onChange={(e) => setMemberEditForm({ ...memberEditForm, membership_end: e.target.value })}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
                </div>
                <div>
                  <label className="text-[10px] uppercase text-zinc-500">Weight (kg)</label>
                  <input type="number" step="0.1" value={memberEditForm.current_weight_kg} onChange={(e) => setMemberEditForm({ ...memberEditForm, current_weight_kg: e.target.value })}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
                </div>
                <div>
                  <label className="text-[10px] uppercase text-zinc-500">Assigned Trainer</label>
                  <select value={memberEditForm.assigned_trainer_id || ''} onChange={(e) => setMemberEditForm({ ...memberEditForm, assigned_trainer_id: e.target.value })}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-2 py-2 text-xs text-white">
                    <option value="">None</option>
                    {trainers.map((tr) => <option key={tr.id} value={tr.id}>{tr.full_name}</option>)}
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap gap-4 text-xs text-zinc-300">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={Boolean(memberEditForm.hide_from_leaderboard)}
                    onChange={(e) => setMemberEditForm({ ...memberEditForm, hide_from_leaderboard: e.target.checked ? 1 : 0 })} className="accent-rose-400" />
                  Hide from Gym TV
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={Boolean(memberEditForm.pinned_featured)}
                    onChange={(e) => setMemberEditForm({ ...memberEditForm, pinned_featured: e.target.checked ? 1 : 0 })} className="accent-amber-400" />
                  Pin as Member Spotlight
                </label>
              </div>
              <input placeholder="Reason for change / bonus points (saved to audit log)"
                value={memberEditForm.audit_reason} onChange={(e) => setMemberEditForm({ ...memberEditForm, audit_reason: e.target.value })}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
              <button type="submit" className="w-full rounded-xl bg-lime-400 py-2 text-xs font-bold text-zinc-950">Save Customer Changes</button>
            </form>

            <form onSubmit={handleSaveOverrideDay} className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-400">Override Daily Routine &amp; Hours</h4>
              <input type="date" value={overrideDay.log_date} onChange={(e) => setOverrideDay({ ...overrideDay, log_date: e.target.value })}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white" />
              <div className="flex gap-4 text-xs text-zinc-200">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={overrideDay.workout_completed}
                    onChange={(e) => setOverrideDay({ ...overrideDay, workout_completed: e.target.checked })} className="accent-lime-400" />
                  Workout Done
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={overrideDay.is_rest_day}
                    onChange={(e) => setOverrideDay({ ...overrideDay, is_rest_day: e.target.checked })} className="accent-cyan-400" />
                  Rest Day
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input type="number" step="0.25" value={overrideDay.workout_hours}
                  onChange={(e) => setOverrideDay({ ...overrideDay, workout_hours: e.target.value })}
                  placeholder="Hours" className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-lime-400" />
                <select value={overrideDay.verification_status}
                  onChange={(e) => setOverrideDay({ ...overrideDay, verification_status: e.target.value })}
                  className="rounded-xl border border-zinc-700 bg-zinc-900 px-2 py-2 text-xs text-white">
                  <option value="approved">Approved</option>
                  <option value="pending">Pending</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
              <input placeholder="Owner note" value={overrideDay.owner_note}
                onChange={(e) => setOverrideDay({ ...overrideDay, owner_note: e.target.value })}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white" />
              <button type="submit" className="w-full rounded-xl bg-cyan-400 py-2 text-xs font-bold text-zinc-950">Save Daily Override</button>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
}
