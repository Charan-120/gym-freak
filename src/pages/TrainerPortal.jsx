import React, { useEffect, useState } from 'react';
import { ClipboardList, MessageSquare, Send, Users } from 'lucide-react';
import { api, goalLabel } from '../api';
import { Avatar, BadgePill, Modal } from '../components/UI';

export default function TrainerPortal() {
  const [clients, setClients] = useState([]);
  const [selected, setSelected] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [planForm, setPlanForm] = useState({
    plan_type: 'workout',
    title: '',
    target_calories: 2200,
    target_protein: 140,
    notes: '',
  });
  const [toast, setToast] = useState('');

  const load = async () => {
    const list = await api('/api/trainer/clients');
    setClients(list);
  };

  useEffect(() => {
    load();
  }, []);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  const sendFeedback = async (e) => {
    e.preventDefault();
    if (!feedback.trim() || !selected) return;
    await api('/api/trainer/feedback', {
      method: 'POST',
      body: { member_id: selected.id, message: feedback },
    });
    setFeedback('');
    showToast(`Feedback sent to ${selected.full_name}`);
  };

  const assignPlan = async (e) => {
    e.preventDefault();
    if (!planForm.title.trim() || !selected) return;
    await api('/api/trainer/plans', {
      method: 'POST',
      body: {
        member_id: selected.id,
        ...planForm,
        schedule:
          planForm.plan_type === 'workout'
            ? [
                { day: 'Mon / Thu', focus: 'Upper Body Strength', duration: '65 min' },
                { day: 'Tue / Fri', focus: 'Lower Body & Core', duration: '70 min' },
                { day: 'Wed / Sat', focus: 'Cardio & Mobility', duration: '45 min' },
              ]
            : [
                { meal: 'Breakfast', details: 'High protein breakfast', protein: '35g' },
                { meal: 'Lunch', details: 'Lean protein + rice + veggies', protein: '45g' },
                { meal: 'Dinner', details: 'Light protein & fiber', protein: '40g' },
              ],
      },
    });
    setPlanForm({ ...planForm, title: '', notes: '' });
    await load();
    showToast(`Assigned ${planForm.plan_type} plan to ${selected.full_name}`);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-cyan-400">Trainer Portal</p>
          <h1 className="font-display text-4xl font-extrabold uppercase text-white">Client Adherence &amp; Plans</h1>
        </div>
        <BadgePill variant="cyan"><Users className="h-3.5 w-3.5" /> {clients.length} Clients</BadgePill>
      </div>

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 rounded-xl border border-cyan-400/40 bg-zinc-900 px-5 py-3 text-sm font-semibold text-cyan-300 shadow-2xl">
          ✓ {toast}
        </div>
      )}

      <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {clients.map((c) => (
          <div key={c.id} className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3">
                <Avatar name={c.full_name} color={c.avatar_color} size="md" />
                <div>
                  <h3 className="font-bold text-white">{c.full_name}</h3>
                  <p className="text-xs text-zinc-400">{goalLabel(c.goal)} • {c.batch}</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-zinc-950 p-2">
                  <p className="font-display text-xl font-bold text-lime-400">{c.weekStats.totalHours}h</p>
                  <p className="text-[10px] text-zinc-500">7d Hours</p>
                </div>
                <div className="rounded-xl bg-zinc-950 p-2">
                  <p className="font-display text-xl font-bold text-emerald-400">{c.weekStats.consistencyPct}%</p>
                  <p className="text-[10px] text-zinc-500">Routine</p>
                </div>
                <div className="rounded-xl bg-zinc-950 p-2">
                  <p className="font-display text-xl font-bold text-amber-400">{c.weekStats.currentStreak}d</p>
                  <p className="text-[10px] text-zinc-500">Streak</p>
                </div>
              </div>
              <p className="mt-3 text-xs text-zinc-400">
                BMI {c.metrics.bmi} • Target {c.metrics.target_calories} kcal ({c.metrics.macros.protein_g}g P)
              </p>
            </div>
            <button
              onClick={() => setSelected(c)}
              className="mt-4 w-full rounded-xl border border-cyan-400/30 bg-cyan-400/10 py-2 text-xs font-bold text-cyan-300 hover:bg-cyan-400/20"
            >
              Assign Plan / Send Feedback
            </button>
          </div>
        ))}
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Coach ${selected.full_name}` : ''}
        wide
      >
        {selected && (
          <div className="grid gap-6 md:grid-cols-2">
            <form onSubmit={sendFeedback} className="space-y-3">
              <div className="flex items-center gap-2 text-cyan-400">
                <MessageSquare className="h-4 w-4" />
                <h4 className="text-xs font-bold uppercase tracking-wider">Send Check-In Feedback</h4>
              </div>
              <textarea
                rows={4}
                required
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Write weekly coaching notes or encouragement…"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
              <button type="submit" className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-cyan-400 py-2.5 text-sm font-bold text-zinc-950">
                <Send className="h-4 w-4" /> Send Note
              </button>
            </form>

            <form onSubmit={assignPlan} className="space-y-3">
              <div className="flex items-center gap-2 text-lime-400">
                <ClipboardList className="h-4 w-4" />
                <h4 className="text-xs font-bold uppercase tracking-wider">Assign New Plan</h4>
              </div>
              <select value={planForm.plan_type} onChange={(e) => setPlanForm({ ...planForm, plan_type: e.target.value })}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white">
                <option value="workout">Workout Split</option>
                <option value="diet">Diet / Macro Plan</option>
              </select>
              <input required placeholder="Plan title (e.g., 4-Day Hypertrophy)" value={planForm.title}
                onChange={(e) => setPlanForm({ ...planForm, title: e.target.value })}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" />
              <div className="grid grid-cols-2 gap-2">
                <input type="number" placeholder="Calories" value={planForm.target_calories}
                  onChange={(e) => setPlanForm({ ...planForm, target_calories: e.target.value })}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
                <input type="number" placeholder="Protein g" value={planForm.target_protein}
                  onChange={(e) => setPlanForm({ ...planForm, target_protein: e.target.value })}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
              </div>
              <button type="submit" className="w-full rounded-xl bg-lime-400 py-2.5 text-sm font-bold text-zinc-950">
                Assign Plan
              </button>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
}
