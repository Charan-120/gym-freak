import React from 'react';
import { getInitials } from '../api';

export function Avatar({ name, color = '#a3e635', size = 'md' }) {
  const sizes = {
    sm: 'h-8 w-8 text-xs',
    md: 'h-10 w-10 text-sm',
    lg: 'h-14 w-14 text-lg',
    xl: 'h-20 w-20 text-2xl',
  };
  return (
    <div
      className={`${sizes[size] || sizes.md} shrink-0 rounded-full flex items-center justify-center font-extrabold text-zinc-950 select-none ring-2 ring-zinc-900`}
      style={{ backgroundColor: color || '#a3e635' }}
    >
      {getInitials(name)}
    </div>
  );
}

export function StatCard({ label, value, sub, icon: Icon, accent = 'lime' }) {
  const accents = {
    lime: 'text-lime-400 bg-lime-400/10 border-lime-400/20',
    cyan: 'text-cyan-400 bg-cyan-400/10 border-cyan-400/20',
    amber: 'text-amber-400 bg-amber-400/10 border-amber-400/20',
    rose: 'text-rose-400 bg-rose-400/10 border-rose-400/20',
    emerald: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20',
    violet: 'text-violet-400 bg-violet-400/10 border-violet-400/20',
  };

  return (
    <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-4 backdrop-blur-sm transition hover:border-zinc-700">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">{label}</p>
          <p className="mt-1 font-display text-3xl font-bold tracking-tight text-white">{value}</p>
          {sub && <p className="mt-0.5 text-xs text-zinc-400">{sub}</p>}
        </div>
        {Icon && (
          <div className={`rounded-xl border p-2.5 ${accents[accent] || accents.lime}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </div>
  );
}

export function BadgePill({ children, variant = 'zinc' }) {
  const styles = {
    lime: 'bg-lime-400/15 text-lime-300 border-lime-400/30',
    emerald: 'bg-emerald-400/15 text-emerald-300 border-emerald-400/30',
    amber: 'bg-amber-400/15 text-amber-300 border-amber-400/30',
    rose: 'bg-rose-400/15 text-rose-300 border-rose-400/30',
    cyan: 'bg-cyan-400/15 text-cyan-300 border-cyan-400/30',
    zinc: 'bg-zinc-800 text-zinc-300 border-zinc-700',
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[variant] || styles.zinc}`}>
      {children}
    </span>
  );
}

export function Modal({ open, onClose, title, subtitle, children, wide = false }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div
        className={`max-h-[90vh] w-full ${
          wide ? 'max-w-4xl' : 'max-w-xl'
        } flex flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl`}
      >
        <div className="flex items-start justify-between border-b border-zinc-800 px-6 py-4">
          <div>
            <h3 className="text-lg font-bold text-white">{title}</h3>
            {subtitle && <p className="text-xs text-zinc-400 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg px-2.5 py-1 text-sm font-medium text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            ✕
          </button>
        </div>
        <div className="overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}
