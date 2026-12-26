import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  Crown,
  Dumbbell,
  Flame,
  Maximize,
  Minimize,
  Pause,
  Play,
  SkipForward,
  Trophy,
  TrendingUp,
} from 'lucide-react';
import { api } from '../api';
import { Avatar } from '../components/UI';

const SLIDES = [
  { id: 'monthly_score', period: 'monthly', category: 'score', title: 'Monthly Overall Champions', unit: 'pts', key: 'score', color: 'text-lime-400' },
  { id: 'weekly_score', period: 'weekly', category: 'score', title: 'This Week Power Board', unit: 'pts', key: 'score', color: 'text-cyan-400' },
  { id: 'hours', period: 'monthly', category: 'hours', title: 'Most Workout Hours (30d)', unit: 'hrs', key: 'hours', color: 'text-lime-400' },
  { id: 'consistency', period: 'monthly', category: 'consistency', title: 'Daily Routine Consistency', unit: '%', key: 'consistency_pct', color: 'text-emerald-400' },
  { id: 'streak', period: 'monthly', category: 'streak', title: 'Longest Active Streaks', unit: 'days', key: 'streak', color: 'text-amber-400' },
  { id: 'challenge', period: 'challenge', category: 'challenge', title: 'Monthly Challenge Progress', unit: '%', key: 'challenge_pct', color: 'text-violet-400' },
];

export default function GymScreen() {
  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [data, setData] = useState(null);
  const [nowTime, setNowTime] = useState(new Date());
  const [isFs, setIsFs] = useState(false);

  const slide = SLIDES[slideIdx];
  const rotateSecs = Number(data?.settings?.auto_rotate_seconds) || 12;

  const fetchBoard = useCallback(async () => {
    try {
      const res = await api(`/api/leaderboard?period=${slide.period}&category=${slide.category}`);
      setData(res);
    } catch {
      // keep previous data on transient error
    }
  }, [slide.period, slide.category]);

  // Fetch immediately on slide change + live poll every 5 seconds
  useEffect(() => {
    fetchBoard();
    const poll = setInterval(fetchBoard, 5000);
    return () => clearInterval(poll);
  }, [fetchBoard]);

  // Auto-rotate slides
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => {
      setSlideIdx((i) => (i + 1) % SLIDES.length);
    }, rotateSecs * 1000);
    return () => clearInterval(t);
  }, [paused, rotateSecs]);

  // Clock tick
  useEffect(() => {
    const c = setInterval(() => setNowTime(new Date()), 1000);
    return () => clearInterval(c);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFs(true);
      } else {
        await document.exitFullscreen();
        setIsFs(false);
      }
    } catch {
      // ignore if unsupported
    }
  };

  const rankings = data?.rankings || [];
  const top3 = rankings.slice(0, 3);
  const rest = rankings.slice(3, 10);
  const formatVal = (r) => {
    const v = Number(r[slide.key] || 0);
    if (slide.key === 'score') return Math.round(v);
    if (slide.key === 'hours') return `${v.toFixed(1)}h`;
    if (slide.key === 'consistency_pct' || slide.key === 'challenge_pct') return `${Math.round(v)}%`;
    return `${v}d`;
  };

  const podiumOrder = [top3[1], top3[0], top3[2]].filter(Boolean);
  const announcements = data?.announcements || [];
  const tickerText = announcements.length
    ? announcements.map((a) => `★ ${a.title.toUpperCase()}: ${a.message}`).join('     •     ')
    : '★ STAY CONSISTENT: LOG YOUR DAILY ROUTINE CHECKBOXES & WORKOUT HOURS TO CLIMB THE BOARD!';

  return (
    <div className="flex min-h-screen flex-col justify-between bg-zinc-950 bg-grid-pattern text-white overflow-hidden">
      {/* Top Broadcast Header */}
      <header className="flex flex-wrap md:flex-nowrap items-center justify-between gap-4 border-b border-zinc-800/80 bg-zinc-950/90 px-6 py-4 backdrop-blur">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-lime-400 text-zinc-950 shadow-lg shadow-lime-400/25">
            <Dumbbell className="h-7 w-7" strokeWidth={2.5} />
          </div>
          <div>
            <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight leading-none text-white sm:text-4xl">
              {data?.settings?.gym_name || 'GYM FREAK ARENA'}
            </h1>
            <p className="mt-0.5 text-xs font-medium uppercase tracking-widest text-lime-400">
              {data?.settings?.season_name || 'Live Leaderboard'} • {data?.settings?.gym_tagline}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden text-right sm:block">
            <p className="font-display text-3xl font-bold leading-none text-white tabular-nums">
              {nowTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </p>
            <p className="text-[11px] uppercase tracking-wider text-zinc-400">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-400 mr-1.5 animate-pulse" />
              Live Auto-Sync
            </p>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 p-1">
            <button onClick={() => setPaused((p) => !p)} className="rounded-lg p-2 text-zinc-300 hover:bg-zinc-800 hover:text-white" title={paused ? 'Resume rotation' : 'Pause rotation'}>
              {paused ? <Play className="h-4 w-4 text-lime-400" /> : <Pause className="h-4 w-4" />}
            </button>
            <button onClick={() => setSlideIdx((i) => (i + 1) % SLIDES.length)} className="rounded-lg p-2 text-zinc-300 hover:bg-zinc-800 hover:text-white" title="Next board">
              <SkipForward className="h-4 w-4" />
            </button>
            <button onClick={toggleFullscreen} className="rounded-lg p-2 text-zinc-300 hover:bg-zinc-800 hover:text-white" title="Fullscreen">
              {isFs ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </button>
            <Link to="/" className="rounded-lg p-2 text-zinc-300 hover:bg-zinc-800 hover:text-white" title="Exit TV Screen">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Arena Stage */}
      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-6 px-6 py-6">
        {/* Slide Title & Pill Indicators */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Trophy className={`h-8 w-8 ${slide.color}`} />
            <div>
              <h2 className="font-display text-4xl font-extrabold uppercase tracking-tight text-white sm:text-5xl">
                {slide.id === 'challenge' ? data?.settings?.active_challenge_title || slide.title : slide.title}
              </h2>
              <p className="text-xs uppercase tracking-widest text-zinc-400">
                {data?.totals?.participants || 0} Athletes • {data?.totals?.total_hours || 0}h Total Gym Hours • {data?.totals?.total_sessions || 0} Check-Ins
                {data?.settings?.verified_only ? ' • Verified Only Mode' : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SLIDES.map((s, idx) => (
              <button
                key={s.id}
                onClick={() => setSlideIdx(idx)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider transition ${
                  idx === slideIdx
                    ? 'bg-lime-400 text-zinc-950'
                    : 'bg-zinc-900 text-zinc-500 hover:text-zinc-200'
                }`}
              >
                {s.id.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        <div className="grid flex-1 gap-6 lg:grid-cols-12">
          {/* Podium + Spotlight */}
          <div className="flex flex-col justify-between gap-6 lg:col-span-5">
            <div className="grid grid-cols-3 items-end gap-3 pt-6">
              {podiumOrder.map((r) => {
                const isFirst = r.rank === 1;
                const isSecond = r.rank === 2;
                return (
                  <div
                    key={r.user_id}
                    className={`relative flex flex-col items-center rounded-3xl border p-4 text-center transition-all ${
                      isFirst
                        ? 'min-h-[270px] border-amber-400/60 bg-gradient-to-b from-amber-400/20 to-zinc-900 shadow-2xl shadow-amber-400/10'
                        : isSecond
                        ? 'min-h-[225px] border-zinc-500/40 bg-gradient-to-b from-zinc-700/25 to-zinc-900'
                        : 'min-h-[205px] border-orange-500/40 bg-gradient-to-b from-orange-500/15 to-zinc-900'
                    }`}
                  >
                    {isFirst && (
                      <Crown className="absolute -top-6 h-10 w-10 text-amber-400 drop-shadow-[0_0_12px_rgba(251,191,36,0.7)]" />
                    )}
                    <span
                      className={`mb-2 font-display text-3xl font-extrabold ${
                        isFirst ? 'text-amber-400' : isSecond ? 'text-zinc-200' : 'text-orange-400'
                      }`}
                    >
                      #{r.rank}
                    </span>
                    <Avatar name={r.display_name} color={r.avatar_color} size={isFirst ? 'xl' : 'lg'} />
                    <p className="mt-3 line-clamp-1 font-display text-2xl font-bold uppercase text-white">
                      {r.display_name}
                    </p>
                    <p className={`mt-1 font-display text-4xl font-extrabold ${isFirst ? 'text-amber-300' : slide.color}`}>
                      {formatVal(r)}
                    </p>
                    <p className="mt-1 text-[11px] font-medium text-zinc-400">
                      {r.hours}h • {r.streak}d 🔥
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Member of the Month / Pinned Spotlight */}
            {data?.spotlight && (
              <div className="rounded-3xl border border-lime-400/35 bg-gradient-to-r from-lime-400/10 via-zinc-900 to-zinc-900 p-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <Avatar name={data.spotlight.display_name} color={data.spotlight.avatar_color} size="lg" />
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-widest text-lime-400">
                        ⭐ Featured Athlete Spotlight
                      </p>
                      <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                        {data.spotlight.display_name}
                      </h3>
                      <p className="text-xs text-zinc-300">
                        {data.spotlight.workout_days} sessions • {data.spotlight.consistency_pct}% routine • {data.spotlight.qr_days} QR verified
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-5xl font-extrabold text-lime-400 leading-none">
                      {Math.round(data.spotlight.score)}
                    </p>
                    <p className="text-[11px] uppercase tracking-wider text-zinc-400">Total Pts</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Ranks #4–#10 Table */}
          <div className="flex flex-col justify-between rounded-3xl border border-zinc-800 bg-zinc-900/75 p-5 lg:col-span-7">
            <div className="space-y-2.5">
              {rest.length === 0 ? (
                <div className="py-12 text-center text-zinc-500">Top 3 athletes hold the full board right now!</div>
              ) : (
                rest.map((r) => (
                  <div
                    key={r.user_id}
                    className="flex items-center gap-4 rounded-2xl border border-zinc-800 bg-zinc-950/75 px-4 py-3"
                  >
                    <div className="flex w-14 items-center gap-1.5">
                      <span className="font-display text-3xl font-extrabold text-zinc-400 tabular-nums">
                        {r.rank}
                      </span>
                      {r.rank_delta > 0 && <span className="text-xs font-bold text-emerald-400">▲{r.rank_delta}</span>}
                      {r.rank_delta < 0 && <span className="text-xs font-bold text-rose-400">▼{Math.abs(r.rank_delta)}</span>}
                    </div>
                    <Avatar name={r.display_name} color={r.avatar_color} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-2xl font-bold uppercase text-white">
                        {r.display_name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap gap-3 text-xs text-zinc-400">
                        <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5 text-lime-400" /> {r.hours}h</span>
                        <span className="flex items-center gap-1"><TrendingUp className="h-3.5 w-3.5 text-emerald-400" /> {r.consistency_pct}% routine</span>
                        <span className="flex items-center gap-1"><Flame className="h-3.5 w-3.5 text-amber-400" /> {r.streak}d streak</span>
                      </div>
                      {slide.id === 'challenge' && (
                        <div className="mt-1.5 h-2 w-full max-w-xs overflow-hidden rounded-full bg-zinc-800">
                          <div className="h-full rounded-full bg-violet-400" style={{ width: `${r.challenge_pct}%` }} />
                        </div>
                      )}
                    </div>
                    <div className="text-right">
                      <p className={`font-display text-4xl font-extrabold leading-none tabular-nums ${slide.color}`}>
                        {formatVal(r)}
                      </p>
                      <p className="text-[10px] uppercase tracking-wider text-zinc-500">{slide.unit}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Announcements Ticker */}
      <footer className="overflow-hidden border-t border-lime-400/30 bg-lime-400 py-2.5 text-zinc-950">
        <div className="animate-ticker font-display text-xl font-extrabold uppercase tracking-wider">
          <span className="px-10">{tickerText}</span>
          <span className="px-10">{tickerText}</span>
        </div>
      </footer>
    </div>
  );
}
