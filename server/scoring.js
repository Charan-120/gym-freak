import { calculateMetrics, round1, shiftDateISO, todayISO } from './calculators.js';

export function getLeaderboardSettings(db) {
  return (
    db.prepare('SELECT * FROM leaderboard_settings WHERE id = 1').get() || {
      id: 1,
      gym_name: 'GYM FREAK ARENA',
      gym_tagline: 'Daily Check-In • Logged Hours • Live Board',
      workout_points: 10,
      points_per_hour: 10,
      routine_item_points: 2,
      streak_bonus_7day: 15,
      streak_bonus_30day: 60,
      max_countable_hours_per_day: 3.0,
      verified_only: 0,
      qr_bonus_points: 5,
      auto_rotate_seconds: 12,
      active_challenge_title: 'Monthly Iron Challenge',
      active_challenge_target_hours: 20,
      season_name: 'Season 01',
      season_start_date: shiftDateISO(todayISO(), -30),
      tv_screen_pin: '',
    }
  );
}

export function formatLeaderboardDisplayName(user, mode = 'public') {
  if (mode === 'owner') return user.full_name;
  if (user.leaderboard_privacy === 'anonymous') {
    return `Athlete #${String(user.id).padStart(3, '0')}`;
  }
  if (user.leaderboard_privacy === 'nickname' && user.display_name) {
    return user.display_name;
  }
  return user.full_name;
}

export function calculateStreak(logsByDate, today) {
  // Walk backwards from today (if today isn't logged yet, allow starting from yesterday so active streak stays alive)
  let streak = 0;
  let longest = 0;
  let running = 0;

  const sortedDates = Object.keys(logsByDate).sort();
  for (const dt of sortedDates) {
    const l = logsByDate[dt];
    if (l.workout_completed === 1 && l.verification_status !== 'rejected') {
      running += 1;
      if (running > longest) longest = running;
    } else if (l.is_rest_day === 1) {
      // Rest day preserves streak without adding
    } else {
      running = 0;
    }
  }

  let cursor = today;
  const todayLog = logsByDate[cursor];
  if (!todayLog || (todayLog.workout_completed === 0 && todayLog.is_rest_day === 0)) {
    cursor = shiftDateISO(today, -1);
  }

  for (let i = 0; i < 365; i++) {
    const l = logsByDate[cursor];
    if (!l) break;
    if (l.workout_completed === 1 && l.verification_status !== 'rejected') {
      streak += 1;
    } else if (l.is_rest_day === 1) {
      // Preserve streak on marked rest day
    } else {
      break;
    }
    cursor = shiftDateISO(cursor, -1);
  }

  return { currentStreak: streak, longestStreak: longest };
}

export function computeUserStats(db, userId, { startDate, endDate, settings }) {
  const today = endDate || todayISO();
  const s = settings || getLeaderboardSettings(db);

  const logs = db
    .prepare(
      `SELECT * FROM daily_logs WHERE user_id = ? AND log_date BETWEEN ? AND ? ORDER BY log_date ASC`
    )
    .all(userId, startDate, today);

  const allRecentLogs = db
    .prepare(
      `SELECT log_date, workout_completed, is_rest_day, verification_status
       FROM daily_logs WHERE user_id = ? ORDER BY log_date ASC`
    )
    .all(userId);

  const checks = db
    .prepare(
      `SELECT log_date, completed FROM daily_routine_checks WHERE user_id = ? AND log_date BETWEEN ? AND ?`
    )
    .all(userId, startDate, today);

  const checksByDate = {};
  for (const c of checks) {
    if (!checksByDate[c.log_date]) checksByDate[c.log_date] = { done: 0, total: 0 };
    checksByDate[c.log_date].total += 1;
    if (c.completed === 1) checksByDate[c.log_date].done += 1;
  }

  const allLogsMap = {};
  for (const l of allRecentLogs) allLogsMap[l.log_date] = l;
  const { currentStreak, longestStreak } = calculateStreak(allLogsMap, todayISO());

  let totalHoursRaw = 0;
  let totalHoursCounted = 0;
  let workoutDays = 0;
  let restDays = 0;
  let verifiedDays = 0;
  let pendingDays = 0;
  let qrDays = 0;
  let routineDone = 0;
  let routineTotal = 0;
  let basePoints = 0;

  for (const l of logs) {
    if (l.is_rest_day === 1) restDays += 1;
    if (l.verification_status === 'pending' && (l.workout_completed === 1 || l.workout_hours > 0)) {
      pendingDays += 1;
    }

    const isEligible =
      l.verification_status !== 'rejected' &&
      (s.verified_only ? l.verification_status === 'approved' : true);

    if (l.workout_completed === 1 && l.verification_status !== 'rejected') {
      totalHoursRaw += Number(l.workout_hours) || 0;
      if (isEligible) {
        workoutDays += 1;
        const cappedHours = Math.min(
          Number(l.workout_hours) || 0,
          Number(s.max_countable_hours_per_day) || 3
        );
        totalHoursCounted += cappedHours;
        basePoints += Number(s.workout_points) || 10;
        basePoints += cappedHours * (Number(s.points_per_hour) || 10);
        if (l.verification_status === 'approved') verifiedDays += 1;
        if (l.qr_verified === 1) {
          qrDays += 1;
          basePoints += Number(s.qr_bonus_points) || 0;
        }
      }
    }

    const cDay = checksByDate[l.log_date];
    if (cDay) {
      routineTotal += cDay.total;
      routineDone += cDay.done;
      if (isEligible) {
        basePoints += cDay.done * (Number(s.routine_item_points) || 2);
      }
    }
  }

  let streakBonus = 0;
  if (currentStreak >= 30) streakBonus += Number(s.streak_bonus_30day) || 60;
  if (currentStreak >= 7) streakBonus += Number(s.streak_bonus_7day) || 15;

  const consistencyPct =
    routineTotal > 0 ? Math.min(100, Math.round((routineDone / routineTotal) * 100)) : 0;

  return {
    totalHours: round1(totalHoursCounted),
    totalHoursRaw: round1(totalHoursRaw),
    workoutDays,
    restDays,
    verifiedDays,
    pendingDays,
    qrDays,
    routineDone,
    routineTotal,
    consistencyPct,
    currentStreak,
    longestStreak,
    streakBonus,
    basePoints: round1(basePoints),
  };
}

export function buildLeaderboard(db, { period = 'monthly', category = 'score', mode = 'public' } = {}) {
  const settings = getLeaderboardSettings(db);
  const today = todayISO();

  let days = 30;
  if (period === 'weekly') days = 7;
  else if (period === 'all') days = 365;
  else if (period === 'challenge') days = 30;

  const startDate = shiftDateISO(today, -(days - 1));
  const prevEndDate = shiftDateISO(startDate, -1);
  const prevStartDate = shiftDateISO(prevEndDate, -(days - 1));

  const members = db
    .prepare(
      `SELECT u.id, u.full_name, u.display_name, u.leaderboard_privacy, u.avatar_color, u.email,
              p.batch, p.goal, p.current_weight_kg, p.start_weight_kg, p.target_weight_kg,
              p.height_cm, p.age, p.gender, p.activity_level, p.hide_from_leaderboard,
              p.pinned_featured, p.manual_bonus_points, p.membership_end
       FROM users u
       LEFT JOIN member_profiles p ON p.user_id = u.id
       WHERE u.role = 'member' AND u.is_active = 1`
    )
    .all();

  const visibleMembers =
    mode === 'owner'
      ? members
      : members.filter((m) => Number(m.hide_from_leaderboard) !== 1);

  const rows = visibleMembers.map((m) => {
    const cur = computeUserStats(db, m.id, { startDate, endDate: today, settings });
    const prev = computeUserStats(db, m.id, { startDate: prevStartDate, endDate: prevEndDate, settings });
    const metrics = calculateMetrics(m);
    const manualBonus = period === 'weekly' ? 0 : Number(m.manual_bonus_points) || 0;
    const totalScore = round1(cur.basePoints + cur.streakBonus + manualBonus);
    const prevScore = round1(prev.basePoints + prev.streakBonus);

    const challengePct = Math.min(
      100,
      Math.round((cur.totalHours / Math.max(1, Number(settings.active_challenge_target_hours) || 20)) * 100)
    );

    return {
      user_id: m.id,
      display_name: formatLeaderboardDisplayName(m, mode),
      full_name: mode === 'owner' ? m.full_name : undefined,
      privacy: m.leaderboard_privacy,
      avatar_color: m.avatar_color,
      batch: m.batch || 'morning',
      goal: m.goal || 'general_fitness',
      pinned_featured: Number(m.pinned_featured) === 1,
      hide_from_leaderboard: Number(m.hide_from_leaderboard) === 1,
      score: totalScore,
      prev_score: prevScore,
      hours: cur.totalHours,
      hours_raw: cur.totalHoursRaw,
      workout_days: cur.workoutDays,
      verified_days: cur.verifiedDays,
      pending_days: cur.pendingDays,
      qr_days: cur.qrDays,
      consistency_pct: cur.consistencyPct,
      streak: cur.currentStreak,
      longest_streak: cur.longestStreak,
      manual_bonus: manualBonus,
      goal_progress_pct: metrics.goal_progress_pct,
      challenge_pct: challengePct,
    };
  });

  const metricKey = {
    score: (a, b) => b.score - a.score || b.hours - a.hours,
    hours: (a, b) => b.hours - a.hours || b.workout_days - a.workout_days,
    consistency: (a, b) => b.consistency_pct - a.consistency_pct || b.workout_days - a.workout_days,
    streak: (a, b) => b.streak - a.streak || b.longest_streak - a.longest_streak,
    improved: (a, b) => b.goal_progress_pct - a.goal_progress_pct || b.score - a.score,
    challenge: (a, b) => b.challenge_pct - a.challenge_pct || b.hours - a.hours,
  };

  const prevRankMap = {};
  [...rows]
    .sort((a, b) => b.prev_score - a.prev_score)
    .forEach((r, idx) => {
      prevRankMap[r.user_id] = idx + 1;
    });

  const sorted = rows.sort(metricKey[category] || metricKey.score).map((r, idx) => {
    const rank = idx + 1;
    const prevRank = prevRankMap[r.user_id] || rank;
    return {
      ...r,
      rank,
      rank_delta: r.prev_score > 0 ? prevRank - rank : 0,
    };
  });

  const spotlight =
    sorted.find((r) => r.pinned_featured) || sorted[0] || null;

  const totalGymHours = round1(sorted.reduce((sum, r) => sum + r.hours, 0));
  const totalSessions = sorted.reduce((sum, r) => sum + r.workout_days, 0);

  return {
    settings,
    period,
    category,
    startDate,
    endDate: today,
    updatedAt: new Date().toISOString(),
    totals: {
      participants: sorted.length,
      total_hours: totalGymHours,
      total_sessions: totalSessions,
    },
    spotlight,
    rankings: sorted,
  };
}

export function evaluateBadges(db, userId) {
  const today = todayISO();
  const stats = computeUserStats(db, userId, {
    startDate: shiftDateISO(today, -365),
    endDate: today,
  });

  const prCount = db
    .prepare(
      `SELECT COUNT(*) as c FROM workout_sets ws
       JOIN workouts w ON w.id = ws.workout_id
       WHERE w.user_id = ? AND ws.is_pr = 1`
    )
    .get(userId).c;

  const eligible = [
    { code: 'FIRST_STEP', name: 'First Check-In', ok: stats.workoutDays >= 1 },
    { code: 'STREAK_7', name: '7-Day Iron Streak', ok: stats.longestStreak >= 7 },
    { code: 'STREAK_14', name: '14-Day Unstoppable', ok: stats.longestStreak >= 14 },
    { code: 'STREAK_30', name: '30-Day Legend', ok: stats.longestStreak >= 30 },
    { code: 'HOURS_10', name: '10 Hours Logged', ok: stats.totalHours >= 10 },
    { code: 'HOURS_25', name: '25 Hours Club', ok: stats.totalHours >= 25 },
    { code: 'HOURS_50', name: '50 Hours Machine', ok: stats.totalHours >= 50 },
    { code: 'CONSISTENCY_80', name: 'Routine Master (80%+)', ok: stats.consistencyPct >= 80 && stats.workoutDays >= 5 },
    { code: 'QR_REGULAR', name: 'Verified Regular (5+ QR)', ok: stats.qrDays >= 5 },
    { code: 'PR_CRUSHER', name: 'PR Crusher', ok: prCount >= 1 },
  ];

  const ins = db.prepare(
    'INSERT OR IGNORE INTO badges_awarded (user_id, badge_code, badge_name) VALUES (?, ?, ?)'
  );
  for (const b of eligible) {
    if (b.ok) ins.run(userId, b.code, b.name);
  }

  return db
    .prepare('SELECT badge_code, badge_name, awarded_at FROM badges_awarded WHERE user_id = ? ORDER BY awarded_at DESC')
    .all(userId);
}
