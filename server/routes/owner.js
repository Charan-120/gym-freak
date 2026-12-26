import { Router } from 'express';
import { generateDailyQrToken, hashPassword, requireRole } from '../auth.js';
import { calculateMetrics, round1, shiftDateISO, todayISO } from '../calculators.js';
import { EDITABLE_TABLES } from '../db.js';
import {
  buildLeaderboard,
  computeUserStats,
  getLeaderboardSettings,
} from '../scoring.js';

function logAudit(db, actorId, targetUserId, action, details, pointsDelta = 0) {
  db.prepare(
    'INSERT INTO audit_logs (actor_id, target_user_id, action, details, points_delta) VALUES (?, ?, ?, ?, ?)'
  ).run(actorId, targetUserId || null, action, details || '', Number(pointsDelta) || 0);
}

function getSafeColumns(db, table) {
  return db.prepare(`PRAGMA table_info("${table}")`).all();
}

export function createOwnerRouter(db) {
  const router = Router();
  router.use(requireRole('owner'));

  // Owner overview analytics
  router.get('/overview', (_req, res) => {
    const today = todayISO();
    const settings = getLeaderboardSettings(db);

    const totalMembers = db.prepare("SELECT COUNT(*) as c FROM users WHERE role='member' AND is_active=1").get().c;
    const totalTrainers = db.prepare("SELECT COUNT(*) as c FROM users WHERE role='trainer' AND is_active=1").get().c;
    const todayCheckins = db.prepare('SELECT COUNT(*) as c FROM attendance WHERE check_date = ?').get(today).c;
    const todayWorkouts = db
      .prepare('SELECT COUNT(*) as c FROM daily_logs WHERE log_date = ? AND workout_completed = 1')
      .get(today).c;
    const pendingApprovals = db
      .prepare(
        `SELECT COUNT(*) as c FROM daily_logs
         WHERE verification_status = 'pending' AND (workout_completed = 1 OR workout_hours > 0)`
      )
      .get().c;

    const expiringSoon = db
      .prepare(
        `SELECT u.id, u.full_name, u.phone, p.membership_end, mp.name as plan_name
         FROM users u
         JOIN member_profiles p ON p.user_id = u.id
         LEFT JOIN membership_plans mp ON mp.id = p.membership_plan_id
         WHERE u.role='member' AND u.is_active=1 AND p.membership_end IS NOT NULL
           AND p.membership_end <= ?
         ORDER BY p.membership_end ASC LIMIT 12`
      )
      .all(shiftDateISO(today, 7));

    const monthRevenue = db
      .prepare(
        `SELECT COALESCE(SUM(paid_amount), 0) as collected,
                COALESCE(SUM(CASE WHEN status != 'paid' THEN amount - paid_amount ELSE 0 END), 0) as dues
         FROM payments WHERE paid_date >= ?`
      )
      .get(shiftDateISO(today, -30));

    // Last 14 days gym-wide hours & completed check-ins
    const trend = [];
    for (let i = 13; i >= 0; i--) {
      const d = shiftDateISO(today, -i);
      const row = db
        .prepare(
          `SELECT COALESCE(SUM(workout_hours), 0) as hours,
                  SUM(CASE WHEN workout_completed = 1 THEN 1 ELSE 0 END) as workouts
           FROM daily_logs WHERE log_date = ? AND verification_status != 'rejected'`
        )
        .get(d);
      const att = db.prepare('SELECT COUNT(*) as c FROM attendance WHERE check_date = ?').get(d).c;
      trend.push({
        date: d,
        label: d.slice(5),
        hours: round1(row.hours || 0),
        workouts: row.workouts || 0,
        attendance: att,
      });
    }

    const inactiveMembers = db
      .prepare(
        `SELECT u.id, u.full_name, u.phone, p.batch,
                MAX(dl.log_date) as last_workout
         FROM users u
         LEFT JOIN member_profiles p ON p.user_id = u.id
         LEFT JOIN daily_logs dl ON dl.user_id = u.id AND dl.workout_completed = 1
         WHERE u.role='member' AND u.is_active=1
         GROUP BY u.id
         HAVING last_workout IS NULL OR last_workout <= ?
         ORDER BY last_workout ASC`
      )
      .all(shiftDateISO(today, -3));

    const board = buildLeaderboard(db, { period: 'monthly', category: 'score', mode: 'owner' });

    res.json({
      stats: {
        totalMembers,
        totalTrainers,
        todayCheckins,
        todayWorkouts,
        pendingApprovals,
        monthCollected: Math.round(monthRevenue.collected || 0),
        pendingDues: Math.round(monthRevenue.dues || 0),
        totalMonthHours: board.totals.total_hours,
        totalMonthSessions: board.totals.total_sessions,
      },
      settings,
      trend,
      expiringSoon,
      inactiveMembers,
      topFive: board.rankings.slice(0, 5),
      dailyQrToken: generateDailyQrToken(today),
      today,
    });
  });

  // --- CUSTOMERS (MEMBERS) CRUD ---
  router.get('/members', (_req, res) => {
    const today = todayISO();
    const settings = getLeaderboardSettings(db);
    const members = db
      .prepare(
        `SELECT u.id, u.email, u.full_name, u.display_name, u.leaderboard_privacy, u.phone,
                u.avatar_color, u.is_active, u.created_at,
                p.gender, p.age, p.height_cm, p.current_weight_kg, p.start_weight_kg,
                p.target_weight_kg, p.body_fat_pct, p.activity_level, p.goal, p.batch,
                p.assigned_trainer_id, p.injuries_notes, p.membership_plan_id,
                p.membership_start, p.membership_end, p.hide_from_leaderboard,
                p.pinned_featured, p.manual_bonus_points, p.custom_daily_target_hours,
                mp.name as plan_name,
                tr.full_name as trainer_name
         FROM users u
         LEFT JOIN member_profiles p ON p.user_id = u.id
         LEFT JOIN membership_plans mp ON mp.id = p.membership_plan_id
         LEFT JOIN users tr ON tr.id = p.assigned_trainer_id
         WHERE u.role = 'member'
         ORDER BY u.is_active DESC, u.id DESC`
      )
      .all();

    const enriched = members.map((m) => {
      const month = computeUserStats(db, m.id, {
        startDate: shiftDateISO(today, -29),
        endDate: today,
        settings,
      });
      const todayLog = db
        .prepare('SELECT workout_completed, is_rest_day, workout_hours, verification_status FROM daily_logs WHERE user_id = ? AND log_date = ?')
        .get(m.id, today);
      return {
        ...m,
        metrics: calculateMetrics(m),
        monthStats: month,
        todayLog: todayLog || null,
      };
    });

    res.json(enriched);
  });

  router.post('/members', (req, res) => {
    const b = req.body || {};
    const fullName = String(b.full_name || '').trim();
    const email = String(b.email || '').trim().toLowerCase();
    if (!fullName || !email) {
      return res.status(400).json({ error: 'Full name and email are required' });
    }
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'A user with this email already exists' });
    }

    const password = String(b.password || 'member123');
    const hash = hashPassword(password);
    const colors = ['#a3e635', '#22d3ee', '#f59e0b', '#f472b6', '#34d399', '#a78bfa', '#fb923c', '#38bdf8'];
    const color = b.avatar_color || colors[Math.floor(Math.random() * colors.length)];

    db.exec('BEGIN TRANSACTION;');
    try {
      const uid = Number(
        db
          .prepare(
            `INSERT INTO users (email, password_hash, role, full_name, display_name, leaderboard_privacy, phone, avatar_color, is_active)
             VALUES (?, ?, 'member', ?, ?, ?, ?, ?, 1)`
          )
          .run(
            email,
            hash,
            fullName,
            String(b.display_name || fullName.split(' ')[0]),
            ['full', 'nickname', 'anonymous'].includes(b.leaderboard_privacy) ? b.leaderboard_privacy : 'full',
            String(b.phone || ''),
            color
          ).lastInsertRowid
      );

      const startDate = b.membership_start || todayISO();
      let endDate = b.membership_end || shiftDateISO(startDate, 30);
      if (b.membership_plan_id && !b.membership_end) {
        const plan = db.prepare('SELECT duration_days FROM membership_plans WHERE id = ?').get(Number(b.membership_plan_id));
        if (plan) endDate = shiftDateISO(startDate, plan.duration_days);
      }

      const weight = Number(b.current_weight_kg) || 70;
      db.prepare(
        `INSERT INTO member_profiles (
          user_id, gender, age, height_cm, current_weight_kg, start_weight_kg, target_weight_kg,
          body_fat_pct, activity_level, goal, batch, assigned_trainer_id, injuries_notes,
          membership_plan_id, membership_start, membership_end, hide_from_leaderboard,
          pinned_featured, manual_bonus_points, custom_daily_target_hours
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        uid,
        b.gender || 'male',
        Number(b.age) || 25,
        Number(b.height_cm) || 170,
        weight,
        Number(b.start_weight_kg) || weight,
        Number(b.target_weight_kg) || weight,
        b.body_fat_pct ? Number(b.body_fat_pct) : null,
        b.activity_level || 'moderate',
        b.goal || 'general_fitness',
        b.batch || 'morning',
        b.assigned_trainer_id ? Number(b.assigned_trainer_id) : null,
        String(b.injuries_notes || ''),
        b.membership_plan_id ? Number(b.membership_plan_id) : null,
        startDate,
        endDate,
        b.hide_from_leaderboard ? 1 : 0,
        b.pinned_featured ? 1 : 0,
        Number(b.manual_bonus_points) || 0,
        Number(b.custom_daily_target_hours) || 1.0
      );

      logAudit(db, req.user.id, uid, 'MEMBER_CREATED', `Added member ${fullName} (${email})`);
      db.exec('COMMIT;');
      res.status(201).json({ id: uid, email, full_name: fullName });
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  });

  // Full member detail view (profile, recent 30 days logs, custom templates, payments)
  router.get('/members/:id', (req, res) => {
    const uid = Number(req.params.id);
    const today = todayISO();
    const user = db
      .prepare(
        `SELECT id, email, role, full_name, display_name, leaderboard_privacy, phone, avatar_color, is_active, created_at
         FROM users WHERE id = ?`
      )
      .get(uid);
    if (!user) return res.status(404).json({ error: 'Member not found' });

    const profile = db.prepare('SELECT * FROM member_profiles WHERE user_id = ?').get(uid) || {};
    const templates = db
      .prepare(
        'SELECT * FROM routine_templates WHERE is_active = 1 AND (owner_user_id IS NULL OR owner_user_id = ?) ORDER BY sort_order ASC, id ASC'
      )
      .all(uid);

    const logs = db
      .prepare(
        'SELECT * FROM daily_logs WHERE user_id = ? AND log_date >= ? ORDER BY log_date DESC'
      )
      .all(uid, shiftDateISO(today, -30));

    const checks = db
      .prepare(
        'SELECT log_date, template_id, completed FROM daily_routine_checks WHERE user_id = ? AND log_date >= ?'
      )
      .all(uid, shiftDateISO(today, -30));

    const checkMap = {};
    for (const c of checks) {
      if (!checkMap[c.log_date]) checkMap[c.log_date] = {};
      checkMap[c.log_date][c.template_id] = c.completed === 1;
    }

    const payments = db
      .prepare(
        `SELECT py.*, mp.name as plan_name FROM payments py
         LEFT JOIN membership_plans mp ON mp.id = py.plan_id
         WHERE py.user_id = ? ORDER BY py.paid_date DESC`
      )
      .all(uid);

    const audits = db
      .prepare(
        `SELECT a.*, u.full_name as actor_name FROM audit_logs a
         LEFT JOIN users u ON u.id = a.actor_id
         WHERE a.target_user_id = ? ORDER BY a.created_at DESC LIMIT 20`
      )
      .all(uid);

    res.json({
      user,
      profile,
      metrics: calculateMetrics(profile),
      monthStats: computeUserStats(db, uid, { startDate: shiftDateISO(today, -29), endDate: today }),
      templates,
      logs: logs.map((l) => ({ ...l, checks: checkMap[l.log_date] || {} })),
      payments,
      audits,
    });
  });

  router.put('/members/:id', (req, res) => {
    const uid = Number(req.params.id);
    const b = req.body || {};
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
    if (!existing) return res.status(404).json({ error: 'Member not found' });

    const prevProfile = db.prepare('SELECT * FROM member_profiles WHERE user_id = ?').get(uid) || {};
    const prevBonus = Number(prevProfile.manual_bonus_points) || 0;
    const newBonus = b.manual_bonus_points !== undefined ? Number(b.manual_bonus_points) : prevBonus;

    db.prepare(
      `UPDATE users SET full_name = ?, display_name = ?, email = ?, phone = ?, leaderboard_privacy = ?, is_active = ?
       WHERE id = ?`
    ).run(
      String(b.full_name ?? existing.full_name).trim(),
      String(b.display_name ?? existing.display_name ?? '').trim(),
      String(b.email ?? existing.email).trim().toLowerCase(),
      String(b.phone ?? existing.phone ?? '').trim(),
      ['full', 'nickname', 'anonymous'].includes(b.leaderboard_privacy)
        ? b.leaderboard_privacy
        : existing.leaderboard_privacy,
      b.is_active !== undefined ? (b.is_active ? 1 : 0) : existing.is_active,
      uid
    );

    if (b.new_password && String(b.new_password).trim().length >= 4) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
        hashPassword(String(b.new_password).trim()),
        uid
      );
    }

    db.prepare(
      `INSERT INTO member_profiles (
        user_id, gender, age, height_cm, current_weight_kg, start_weight_kg, target_weight_kg,
        body_fat_pct, activity_level, goal, batch, assigned_trainer_id, injuries_notes,
        membership_plan_id, membership_start, membership_end, hide_from_leaderboard,
        pinned_featured, manual_bonus_points, custom_daily_target_hours, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(user_id) DO UPDATE SET
        gender = excluded.gender,
        age = excluded.age,
        height_cm = excluded.height_cm,
        current_weight_kg = excluded.current_weight_kg,
        start_weight_kg = excluded.start_weight_kg,
        target_weight_kg = excluded.target_weight_kg,
        body_fat_pct = excluded.body_fat_pct,
        activity_level = excluded.activity_level,
        goal = excluded.goal,
        batch = excluded.batch,
        assigned_trainer_id = excluded.assigned_trainer_id,
        injuries_notes = excluded.injuries_notes,
        membership_plan_id = excluded.membership_plan_id,
        membership_start = excluded.membership_start,
        membership_end = excluded.membership_end,
        hide_from_leaderboard = excluded.hide_from_leaderboard,
        pinned_featured = excluded.pinned_featured,
        manual_bonus_points = excluded.manual_bonus_points,
        custom_daily_target_hours = excluded.custom_daily_target_hours,
        updated_at = datetime('now')`
    ).run(
      uid,
      b.gender ?? prevProfile.gender ?? 'male',
      Number(b.age ?? prevProfile.age ?? 25),
      Number(b.height_cm ?? prevProfile.height_cm ?? 170),
      Number(b.current_weight_kg ?? prevProfile.current_weight_kg ?? 70),
      Number(b.start_weight_kg ?? prevProfile.start_weight_kg ?? 70),
      Number(b.target_weight_kg ?? prevProfile.target_weight_kg ?? 70),
      b.body_fat_pct !== undefined && b.body_fat_pct !== '' ? Number(b.body_fat_pct) : prevProfile.body_fat_pct ?? null,
      b.activity_level ?? prevProfile.activity_level ?? 'moderate',
      b.goal ?? prevProfile.goal ?? 'general_fitness',
      b.batch ?? prevProfile.batch ?? 'morning',
      b.assigned_trainer_id !== undefined ? (b.assigned_trainer_id ? Number(b.assigned_trainer_id) : null) : prevProfile.assigned_trainer_id ?? null,
      String(b.injuries_notes ?? prevProfile.injuries_notes ?? ''),
      b.membership_plan_id !== undefined ? (b.membership_plan_id ? Number(b.membership_plan_id) : null) : prevProfile.membership_plan_id ?? null,
      b.membership_start ?? prevProfile.membership_start ?? null,
      b.membership_end ?? prevProfile.membership_end ?? null,
      b.hide_from_leaderboard !== undefined ? (b.hide_from_leaderboard ? 1 : 0) : prevProfile.hide_from_leaderboard ?? 0,
      b.pinned_featured !== undefined ? (b.pinned_featured ? 1 : 0) : prevProfile.pinned_featured ?? 0,
      newBonus,
      Number(b.custom_daily_target_hours ?? prevProfile.custom_daily_target_hours ?? 1.0)
    );

    const delta = round1(newBonus - prevBonus);
    logAudit(
      db,
      req.user.id,
      uid,
      delta !== 0 ? 'BONUS_POINTS' : 'MEMBER_UPDATED',
      b.audit_reason || (delta !== 0 ? `Adjusted bonus points by ${delta > 0 ? '+' : ''}${delta}` : 'Updated member record'),
      delta
    );

    res.json({ updated: true });
  });

  router.delete('/members/:id', (req, res) => {
    const uid = Number(req.params.id);
    const target = db.prepare('SELECT full_name FROM users WHERE id = ?').get(uid);
    if (!target) return res.status(404).json({ error: 'Member not found' });
    db.prepare("DELETE FROM users WHERE id = ? AND role = 'member'").run(uid);
    logAudit(db, req.user.id, null, 'MEMBER_DELETED', `Deleted member ${target.full_name} (ID ${uid})`);
    res.json({ deleted: true });
  });

  // Owner directly edits or adds ANY member's daily routine & workout hours
  router.put('/members/:id/daily/:date', (req, res) => {
    const uid = Number(req.params.id);
    const dateStr = req.params.date;
    const b = req.body || {};
    const workoutCompleted = b.workout_completed ? 1 : 0;
    const isRestDay = b.is_rest_day ? 1 : 0;
    const workoutHours = Math.max(0, Math.min(12, Number(b.workout_hours) || 0));
    const status = ['pending', 'approved', 'rejected'].includes(b.verification_status)
      ? b.verification_status
      : 'approved';

    const existing = db
      .prepare('SELECT id FROM daily_logs WHERE user_id = ? AND log_date = ?')
      .get(uid, dateStr);

    let logId;
    if (existing) {
      db.prepare(
        `UPDATE daily_logs
         SET workout_completed = ?, is_rest_day = ?, workout_hours = ?, workout_type = ?,
             intensity = ?, notes = ?, verification_status = ?, owner_note = ?,
             verified_by = ?, verified_at = datetime('now'), updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        workoutCompleted,
        isRestDay,
        workoutHours,
        b.workout_type || 'Full Body',
        b.intensity || 'Good',
        String(b.notes || ''),
        status,
        String(b.owner_note || ''),
        req.user.id,
        existing.id
      );
      logId = existing.id;
    } else {
      logId = Number(
        db
          .prepare(
            `INSERT INTO daily_logs (
              user_id, log_date, workout_completed, is_rest_day, workout_hours, workout_type,
              intensity, notes, verification_status, owner_note, verified_by, verified_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
          )
          .run(
            uid,
            dateStr,
            workoutCompleted,
            isRestDay,
            workoutHours,
            b.workout_type || 'Full Body',
            b.intensity || 'Good',
            String(b.notes || ''),
            status,
            String(b.owner_note || ''),
            req.user.id
          ).lastInsertRowid
      );
    }

    if (b.checks && typeof b.checks === 'object') {
      const up = db.prepare(`
        INSERT INTO daily_routine_checks (daily_log_id, template_id, user_id, log_date, completed)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(user_id, log_date, template_id)
        DO UPDATE SET completed = excluded.completed
      `);
      for (const [tid, done] of Object.entries(b.checks)) {
        up.run(logId, Number(tid), uid, dateStr, done ? 1 : 0);
      }
    }

    logAudit(
      db,
      req.user.id,
      uid,
      'LOG_OVERRIDE',
      `Updated ${dateStr}: workout=${workoutCompleted ? 'yes' : 'no'}, hours=${workoutHours}, status=${status}`
    );
    res.json({ saved: true, log_id: logId });
  });

  // Verification Queue
  router.get('/approvals', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT dl.*, u.full_name, u.display_name, u.avatar_color, p.batch,
                (SELECT COUNT(*) FROM attendance a WHERE a.user_id = dl.user_id AND a.check_date = dl.log_date) as has_checkin
         FROM daily_logs dl
         JOIN users u ON u.id = dl.user_id
         LEFT JOIN member_profiles p ON p.user_id = dl.user_id
         WHERE dl.verification_status = 'pending' OR dl.log_date >= ?
         ORDER BY CASE WHEN dl.verification_status = 'pending' THEN 0 ELSE 1 END, dl.log_date DESC, dl.id DESC
         LIMIT 80`
      )
      .all(shiftDateISO(todayISO(), -7));
    res.json(rows);
  });

  router.post('/approvals/:logId', (req, res) => {
    const logId = Number(req.params.logId);
    const b = req.body || {};
    const status = ['approved', 'rejected', 'pending'].includes(b.status) ? b.status : 'approved';
    const existing = db.prepare('SELECT * FROM daily_logs WHERE id = ?').get(logId);
    if (!existing) return res.status(404).json({ error: 'Log not found' });

    const newHours = b.workout_hours !== undefined ? Math.max(0, Math.min(12, Number(b.workout_hours))) : existing.workout_hours;
    db.prepare(
      `UPDATE daily_logs
       SET verification_status = ?, workout_hours = ?, owner_note = ?, verified_by = ?, verified_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`
    ).run(status, newHours, String(b.owner_note || ''), req.user.id, logId);

    logAudit(
      db,
      req.user.id,
      existing.user_id,
      `LOG_${status.toUpperCase()}`,
      `${existing.log_date} (${newHours}h) marked ${status}${b.owner_note ? ` — ${b.owner_note}` : ''}`
    );
    res.json({ updated: true });
  });

  // Leaderboard settings & rules
  router.get('/leaderboard/settings', (_req, res) => {
    res.json(getLeaderboardSettings(db));
  });

  router.put('/leaderboard/settings', (req, res) => {
    const b = req.body || {};
    const cur = getLeaderboardSettings(db);
    db.prepare(
      `UPDATE leaderboard_settings SET
        gym_name = ?, gym_tagline = ?, workout_points = ?, points_per_hour = ?,
        routine_item_points = ?, streak_bonus_7day = ?, streak_bonus_30day = ?,
        max_countable_hours_per_day = ?, verified_only = ?, qr_bonus_points = ?,
        auto_rotate_seconds = ?, active_challenge_title = ?, active_challenge_target_hours = ?,
        season_name = ?, season_start_date = ?, tv_screen_pin = ?, updated_at = datetime('now')
       WHERE id = 1`
    ).run(
      String(b.gym_name ?? cur.gym_name),
      String(b.gym_tagline ?? cur.gym_tagline),
      Number(b.workout_points ?? cur.workout_points),
      Number(b.points_per_hour ?? cur.points_per_hour),
      Number(b.routine_item_points ?? cur.routine_item_points),
      Number(b.streak_bonus_7day ?? cur.streak_bonus_7day),
      Number(b.streak_bonus_30day ?? cur.streak_bonus_30day),
      Number(b.max_countable_hours_per_day ?? cur.max_countable_hours_per_day),
      b.verified_only !== undefined ? (b.verified_only ? 1 : 0) : cur.verified_only,
      Number(b.qr_bonus_points ?? cur.qr_bonus_points),
      Math.max(4, Number(b.auto_rotate_seconds ?? cur.auto_rotate_seconds)),
      String(b.active_challenge_title ?? cur.active_challenge_title),
      Number(b.active_challenge_target_hours ?? cur.active_challenge_target_hours),
      String(b.season_name ?? cur.season_name),
      String(b.season_start_date ?? cur.season_start_date ?? todayISO()),
      String(b.tv_screen_pin ?? cur.tv_screen_pin ?? '')
    );
    logAudit(db, req.user.id, null, 'SETTINGS_UPDATED', 'Updated gym leaderboard scoring rules & screen settings');
    res.json(getLeaderboardSettings(db));
  });

  // Global routine checklist templates CRUD
  router.get('/routine-templates', (_req, res) => {
    res.json(
      db
        .prepare(
          `SELECT rt.*, u.full_name as member_name FROM routine_templates rt
           LEFT JOIN users u ON u.id = rt.owner_user_id
           ORDER BY rt.owner_user_id IS NULL DESC, rt.sort_order ASC, rt.id ASC`
        )
        .all()
    );
  });

  router.post('/routine-templates', (req, res) => {
    const b = req.body || {};
    const label = String(b.label || '').trim();
    if (!label) return res.status(400).json({ error: 'Label required' });
    const info = db
      .prepare(
        `INSERT INTO routine_templates (owner_user_id, label, category, points, is_required, sort_order, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        b.owner_user_id ? Number(b.owner_user_id) : null,
        label,
        b.category || 'custom',
        Number(b.points) || 2,
        b.is_required ? 1 : 0,
        Number(b.sort_order) || 10
      );
    res.status(201).json(db.prepare('SELECT * FROM routine_templates WHERE id = ?').get(info.lastInsertRowid));
  });

  router.delete('/routine-templates/:id', (req, res) => {
    db.prepare('DELETE FROM routine_templates WHERE id = ?').run(Number(req.params.id));
    res.json({ deleted: true });
  });

  // Membership Plans CRUD
  router.get('/plans', (_req, res) => {
    res.json(db.prepare('SELECT * FROM membership_plans ORDER BY price ASC').all());
  });

  router.post('/plans', (req, res) => {
    const b = req.body || {};
    if (!b.name) return res.status(400).json({ error: 'Plan name required' });
    const info = db
      .prepare('INSERT INTO membership_plans (name, duration_days, price, description, is_active) VALUES (?, ?, ?, ?, 1)')
      .run(String(b.name).trim(), Number(b.duration_days) || 30, Number(b.price) || 0, String(b.description || ''));
    res.status(201).json(db.prepare('SELECT * FROM membership_plans WHERE id = ?').get(info.lastInsertRowid));
  });

  router.delete('/plans/:id', (req, res) => {
    db.prepare('DELETE FROM membership_plans WHERE id = ?').run(Number(req.params.id));
    res.json({ deleted: true });
  });

  // Payments CRUD
  router.get('/payments', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT py.*, u.full_name, u.phone, mp.name as plan_name
         FROM payments py
         JOIN users u ON u.id = py.user_id
         LEFT JOIN membership_plans mp ON mp.id = py.plan_id
         ORDER BY py.paid_date DESC, py.id DESC`
      )
      .all();
    res.json(rows);
  });

  router.post('/payments', (req, res) => {
    const b = req.body || {};
    const uid = Number(b.user_id);
    if (!uid) return res.status(400).json({ error: 'Member is required' });
    const amount = Number(b.amount) || 0;
    const paidAmount = Number(b.paid_amount ?? amount);
    const status = paidAmount >= amount ? 'paid' : paidAmount > 0 ? 'partial' : 'pending';
    const paidDate = b.paid_date || todayISO();
    const validFrom = b.valid_from || paidDate;
    let validUntil = b.valid_until || shiftDateISO(validFrom, 30);
    if (b.plan_id && !b.valid_until) {
      const plan = db.prepare('SELECT duration_days FROM membership_plans WHERE id = ?').get(Number(b.plan_id));
      if (plan) validUntil = shiftDateISO(validFrom, plan.duration_days);
    }

    const info = db
      .prepare(
        `INSERT INTO payments (user_id, plan_id, amount, paid_amount, status, payment_method, paid_date, valid_from, valid_until, reference_no, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        uid,
        b.plan_id ? Number(b.plan_id) : null,
        amount,
        paidAmount,
        status,
        b.payment_method || 'UPI',
        paidDate,
        validFrom,
        validUntil,
        String(b.reference_no || `INV-${Date.now().toString().slice(-6)}`),
        String(b.notes || '')
      );

    if (b.extend_membership !== false) {
      db.prepare(
        `UPDATE member_profiles SET membership_plan_id = COALESCE(?, membership_plan_id),
         membership_start = ?, membership_end = ?, updated_at = datetime('now') WHERE user_id = ?`
      ).run(b.plan_id ? Number(b.plan_id) : null, validFrom, validUntil, uid);
    }

    logAudit(db, req.user.id, uid, 'PAYMENT_RECORDED', `Recorded ${status} payment ₹${paidAmount}/${amount} (${b.payment_method || 'UPI'})`);
    res.status(201).json(db.prepare('SELECT * FROM payments WHERE id = ?').get(info.lastInsertRowid));
  });

  // Attendance & Daily QR
  router.get('/attendance', (req, res) => {
    const dateStr = req.query.date || todayISO();
    const rows = db
      .prepare(
        `SELECT a.*, u.full_name, u.phone, p.batch,
                dl.workout_completed, dl.workout_hours
         FROM attendance a
         JOIN users u ON u.id = a.user_id
         LEFT JOIN member_profiles p ON p.user_id = a.user_id
         LEFT JOIN daily_logs dl ON dl.user_id = a.user_id AND dl.log_date = a.check_date
         WHERE a.check_date = ?
         ORDER BY a.check_in_time DESC`
      )
      .all(dateStr);
    res.json({
      date: dateStr,
      qrToken: generateDailyQrToken(dateStr),
      records: rows,
    });
  });

  router.post('/attendance/manual', (req, res) => {
    const uid = Number(req.body?.user_id);
    const dateStr = req.body?.check_date || todayISO();
    if (!uid) return res.status(400).json({ error: 'user_id required' });
    const nowTime = new Date().toTimeString().slice(0, 5);
    db.prepare(
      `INSERT INTO attendance (user_id, check_date, check_in_time, method, marked_by, notes)
       VALUES (?, ?, ?, 'manual', ?, 'Marked by Owner')
       ON CONFLICT(user_id, check_date) DO UPDATE SET check_in_time = excluded.check_in_time, marked_by = excluded.marked_by`
    ).run(uid, dateStr, nowTime, req.user.id);
    logAudit(db, req.user.id, uid, 'ATTENDANCE_MARKED', `Marked present for ${dateStr}`);
    res.json({ marked: true });
  });

  // Announcements CRUD
  router.get('/announcements', (_req, res) => {
    res.json(db.prepare('SELECT * FROM announcements ORDER BY priority DESC, created_at DESC').all());
  });

  router.post('/announcements', (req, res) => {
    const b = req.body || {};
    if (!b.title || !b.message) return res.status(400).json({ error: 'Title and message required' });
    const info = db
      .prepare(
        `INSERT INTO announcements (title, message, show_on_screen, show_in_app, priority, is_active)
         VALUES (?, ?, ?, ?, ?, 1)`
      )
      .run(
        String(b.title).trim(),
        String(b.message).trim(),
        b.show_on_screen !== false ? 1 : 0,
        b.show_in_app !== false ? 1 : 0,
        b.priority === 'high' ? 'high' : 'normal'
      );
    res.status(201).json(db.prepare('SELECT * FROM announcements WHERE id = ?').get(info.lastInsertRowid));
  });

  router.put('/announcements/:id', (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    const cur = db.prepare('SELECT * FROM announcements WHERE id = ?').get(id);
    if (!cur) return res.status(404).json({ error: 'Not found' });
    db.prepare(
      `UPDATE announcements SET title = ?, message = ?, show_on_screen = ?, show_in_app = ?, priority = ?, is_active = ? WHERE id = ?`
    ).run(
      b.title ?? cur.title,
      b.message ?? cur.message,
      b.show_on_screen !== undefined ? (b.show_on_screen ? 1 : 0) : cur.show_on_screen,
      b.show_in_app !== undefined ? (b.show_in_app ? 1 : 0) : cur.show_in_app,
      b.priority ?? cur.priority,
      b.is_active !== undefined ? (b.is_active ? 1 : 0) : cur.is_active,
      id
    );
    res.json(db.prepare('SELECT * FROM announcements WHERE id = ?').get(id));
  });

  router.delete('/announcements/:id', (req, res) => {
    db.prepare('DELETE FROM announcements WHERE id = ?').run(Number(req.params.id));
    res.json({ deleted: true });
  });

  // Trainers list
  router.get('/trainers', (_req, res) => {
    res.json(
      db
        .prepare("SELECT id, email, full_name, display_name, phone, is_active FROM users WHERE role = 'trainer'")
        .all()
    );
  });

  // Audit logs
  router.get('/audit-logs', (_req, res) => {
    res.json(
      db
        .prepare(
          `SELECT a.*, actor.full_name as actor_name, target.full_name as target_name
           FROM audit_logs a
           LEFT JOIN users actor ON actor.id = a.actor_id
           LEFT JOIN users target ON target.id = a.target_user_id
           ORDER BY a.created_at DESC, a.id DESC LIMIT 100`
        )
        .all()
    );
  });

  // CSV export for members & leaderboard
  router.get('/export/members.csv', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT u.id, u.full_name, u.email, u.phone, u.leaderboard_privacy, p.batch, p.goal,
                p.current_weight_kg, p.target_weight_kg, p.height_cm, p.membership_end, p.manual_bonus_points
         FROM users u LEFT JOIN member_profiles p ON p.user_id = u.id WHERE u.role='member' ORDER BY u.id`
      )
      .all();
    const headers = Object.keys(rows[0] || { id: '', full_name: '' });
    const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => escape(r[h])).join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="gymfreak-members.csv"');
    res.send(csv);
  });

  // --- DATABASE STUDIO (Browse, Edit, Insert, Delete, Backup ANY SQLite Table via Website) ---
  router.get('/db/tables', (_req, res) => {
    const tables = EDITABLE_TABLES.map((name) => {
      const count = db.prepare(`SELECT COUNT(*) as c FROM "${name}"`).get().c;
      const columns = getSafeColumns(db, name);
      return { name, row_count: count, columns };
    });
    res.json({ engine: 'SQLite (WAL Mode)', file: 'data/gymfreak.db', tables });
  });

  router.get('/db/table/:table', (req, res) => {
    const table = req.params.table;
    if (!EDITABLE_TABLES.includes(table)) {
      return res.status(400).json({ error: 'Table not allowed' });
    }
    const columns = getSafeColumns(db, table);
    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 100));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const pkCol = columns.find((c) => c.pk === 1)?.name || columns[0]?.name || 'rowid';
    const search = String(req.query.search || '').trim();

    let rows;
    let total;
    if (search) {
      const likeCols = columns.map((c) => `CAST("${c.name}" AS TEXT) LIKE ?`).join(' OR ');
      const params = columns.map(() => `%${search}%`);
      total = db.prepare(`SELECT COUNT(*) as c FROM "${table}" WHERE ${likeCols}`).get(...params).c;
      rows = db
        .prepare(`SELECT * FROM "${table}" WHERE ${likeCols} ORDER BY "${pkCol}" DESC LIMIT ? OFFSET ?`)
        .all(...params, limit, offset);
    } else {
      total = db.prepare(`SELECT COUNT(*) as c FROM "${table}"`).get().c;
      rows = db
        .prepare(`SELECT * FROM "${table}" ORDER BY "${pkCol}" DESC LIMIT ? OFFSET ?`)
        .all(limit, offset);
    }

    // Never leak password_hash values into the UI table view
    const sanitized = rows.map((r) => {
      if ('password_hash' in r) {
        return { ...r, password_hash: '•••••••• (protected)' };
      }
      return r;
    });

    res.json({ table, pkCol, columns, total, limit, offset, rows: sanitized });
  });

  router.post('/db/table/:table', (req, res) => {
    const table = req.params.table;
    if (!EDITABLE_TABLES.includes(table)) return res.status(400).json({ error: 'Table not allowed' });
    const cols = getSafeColumns(db, table).map((c) => c.name);
    const payload = req.body || {};
    const keys = Object.keys(payload).filter((k) => cols.includes(k) && k !== 'password_hash');
    if (keys.length === 0) return res.status(400).json({ error: 'No valid columns provided' });
    if (table === 'users' && payload.new_password) {
      keys.push('password_hash');
      payload.password_hash = hashPassword(String(payload.new_password));
    }
    const placeholders = keys.map(() => '?').join(', ');
    const quotedKeys = keys.map((k) => `"${k}"`).join(', ');
    const values = keys.map((k) => (payload[k] === '' ? null : payload[k]));

    const info = db.prepare(`INSERT INTO "${table}" (${quotedKeys}) VALUES (${placeholders})`).run(...values);
    logAudit(db, req.user.id, null, 'DB_INSERT', `Inserted row into ${table}`);
    res.status(201).json({ inserted: true, id: Number(info.lastInsertRowid) });
  });

  router.put('/db/table/:table/:id', (req, res) => {
    const table = req.params.table;
    if (!EDITABLE_TABLES.includes(table)) return res.status(400).json({ error: 'Table not allowed' });
    const columns = getSafeColumns(db, table);
    const pkCol = columns.find((c) => c.pk === 1)?.name || 'id';
    const allowed = new Set(columns.map((c) => c.name));
    const payload = req.body || {};

    const keys = Object.keys(payload).filter(
      (k) => allowed.has(k) && k !== pkCol && k !== 'password_hash'
    );
    if (keys.length === 0) return res.status(400).json({ error: 'No editable fields provided' });

    const setSql = keys.map((k) => `"${k}" = ?`).join(', ');
    const values = keys.map((k) => {
      const val = payload[k];
      if (typeof val === 'string' && val.includes('(protected)')) return null;
      return val === '' ? null : val;
    });
    values.push(req.params.id);

    db.prepare(`UPDATE "${table}" SET ${setSql} WHERE "${pkCol}" = ?`).run(...values);
    logAudit(db, req.user.id, null, 'DB_UPDATE', `Updated ${table} where ${pkCol}=${req.params.id}`);
    res.json({ updated: true });
  });

  router.delete('/db/table/:table/:id', (req, res) => {
    const table = req.params.table;
    if (!EDITABLE_TABLES.includes(table)) return res.status(400).json({ error: 'Table not allowed' });
    if (table === 'leaderboard_settings') {
      return res.status(400).json({ error: 'Cannot delete singleton settings row' });
    }
    const columns = getSafeColumns(db, table);
    const pkCol = columns.find((c) => c.pk === 1)?.name || 'id';
    db.prepare(`DELETE FROM "${table}" WHERE "${pkCol}" = ?`).run(req.params.id);
    logAudit(db, req.user.id, null, 'DB_DELETE', `Deleted ${table} where ${pkCol}=${req.params.id}`);
    res.json({ deleted: true });
  });

  router.get('/db/backup', (_req, res) => {
    const dump = { exported_at: new Date().toISOString(), tables: {} };
    for (const t of EDITABLE_TABLES) {
      const rows = db.prepare(`SELECT * FROM "${t}"`).all();
      dump.tables[t] =
        t === 'users'
          ? rows.map(({ password_hash, ...rest }) => rest)
          : rows;
    }
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="gymfreak-backup-${todayISO()}.json"`);
    res.send(JSON.stringify(dump, null, 2));
  });

  return router;
}
