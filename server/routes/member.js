import { Router } from 'express';
import { requireAuth, verifyDailyQrToken } from '../auth.js';
import { calcOneRM, calculateMetrics, round1, shiftDateISO, todayISO } from '../calculators.js';
import {
  buildLeaderboard,
  computeUserStats,
  evaluateBadges,
  getLeaderboardSettings,
} from '../scoring.js';

function getMemberTemplates(db, userId) {
  return db
    .prepare(
      `SELECT * FROM routine_templates
       WHERE is_active = 1 AND (owner_user_id IS NULL OR owner_user_id = ?)
       ORDER BY sort_order ASC, id ASC`
    )
    .all(userId);
}

function getOrBuildDayPayload(db, userId, dateStr) {
  const log = db
    .prepare('SELECT * FROM daily_logs WHERE user_id = ? AND log_date = ?')
    .get(userId, dateStr);
  const templates = getMemberTemplates(db, userId);
  const checks = db
    .prepare('SELECT template_id, completed FROM daily_routine_checks WHERE user_id = ? AND log_date = ?')
    .all(userId, dateStr);
  const checkMap = {};
  for (const c of checks) checkMap[c.template_id] = c.completed === 1;

  const attendance = db
    .prepare('SELECT * FROM attendance WHERE user_id = ? AND check_date = ?')
    .get(userId, dateStr);

  return {
    log_date: dateStr,
    workout_completed: log ? log.workout_completed === 1 : false,
    is_rest_day: log ? log.is_rest_day === 1 : false,
    workout_hours: log ? Number(log.workout_hours) : 0,
    workout_type: log ? log.workout_type : 'Full Body',
    intensity: log ? log.intensity : 'Good',
    notes: log ? log.notes : '',
    proof_url: log ? log.proof_url : '',
    verification_status: log ? log.verification_status : 'approved',
    owner_note: log ? log.owner_note : '',
    qr_verified: log ? log.qr_verified === 1 : Boolean(attendance?.method === 'qr'),
    attendance: attendance || null,
    checklist: templates.map((t) => ({
      template_id: t.id,
      label: t.label,
      category: t.category,
      points: t.points,
      is_required: t.is_required === 1,
      is_custom: t.owner_user_id !== null,
      completed: Boolean(checkMap[t.id]),
    })),
  };
}

export function createMemberRouter(db) {
  const router = Router();
  router.use(requireAuth);

  // Full dashboard snapshot for the signed-in user
  router.get('/dashboard', (req, res) => {
    const userId = req.user.id;
    const today = todayISO();
    const settings = getLeaderboardSettings(db);

    let profile = db.prepare('SELECT * FROM member_profiles WHERE user_id = ?').get(userId);
    if (!profile) {
      db.prepare('INSERT OR IGNORE INTO member_profiles (user_id) VALUES (?)').run(userId);
      profile = db.prepare('SELECT * FROM member_profiles WHERE user_id = ?').get(userId);
    }

    const plan = profile?.membership_plan_id
      ? db.prepare('SELECT * FROM membership_plans WHERE id = ?').get(profile.membership_plan_id)
      : null;

    const metrics = calculateMetrics(profile);
    const weekStats = computeUserStats(db, userId, {
      startDate: shiftDateISO(today, -6),
      endDate: today,
      settings,
    });
    const monthStats = computeUserStats(db, userId, {
      startDate: shiftDateISO(today, -29),
      endDate: today,
      settings,
    });

    const board = buildLeaderboard(db, { period: 'monthly', category: 'score', mode: 'public' });
    const myRank = board.rankings.find((r) => r.user_id === userId) || null;
    const nextRank =
      myRank && myRank.rank > 1
        ? board.rankings.find((r) => r.rank === myRank.rank - 1) || null
        : null;

    const badges = evaluateBadges(db, userId);

    // 30-day calendar heatmap & hours chart
    const startDate = shiftDateISO(today, -29);
    const logs = db
      .prepare(
        `SELECT * FROM daily_logs WHERE user_id = ? AND log_date BETWEEN ? AND ? ORDER BY log_date ASC`
      )
      .all(userId, startDate, today);
    const checks = db
      .prepare(
        `SELECT log_date, SUM(CASE WHEN completed=1 THEN 1 ELSE 0 END) as done, COUNT(*) as total
         FROM daily_routine_checks WHERE user_id = ? AND log_date BETWEEN ? AND ?
         GROUP BY log_date`
      )
      .all(userId, startDate, today);

    const logMap = {};
    logs.forEach((l) => (logMap[l.log_date] = l));
    const checkMap = {};
    checks.forEach((c) => (checkMap[c.log_date] = c));

    const calendar = [];
    for (let i = 29; i >= 0; i--) {
      const d = shiftDateISO(today, -i);
      const l = logMap[d];
      const c = checkMap[d];
      calendar.push({
        date: d,
        short_date: d.slice(5),
        workout_completed: l ? l.workout_completed === 1 : false,
        is_rest_day: l ? l.is_rest_day === 1 : false,
        workout_hours: l ? round1(l.workout_hours) : 0,
        verification_status: l ? l.verification_status : null,
        qr_verified: l ? l.qr_verified === 1 : false,
        routine_done: c ? c.done : 0,
        routine_total: c ? c.total : 0,
        routine_pct: c && c.total > 0 ? Math.round((c.done / c.total) * 100) : 0,
      });
    }

    const measurements = db
      .prepare(
        'SELECT * FROM body_measurements WHERE user_id = ? ORDER BY measure_date ASC LIMIT 24'
      )
      .all(userId);

    const announcements = db
      .prepare(
        'SELECT * FROM announcements WHERE is_active = 1 AND show_in_app = 1 ORDER BY priority DESC, created_at DESC LIMIT 5'
      )
      .all();

    const assignedPlans = db
      .prepare(
        `SELECT ap.*, u.full_name as trainer_name
         FROM assigned_plans ap
         LEFT JOIN users u ON u.id = ap.trainer_id
         WHERE ap.member_id = ?
         ORDER BY ap.updated_at DESC`
      )
      .all(userId);

    const feedback = db
      .prepare(
        `SELECT tf.*, u.full_name as trainer_name
         FROM trainer_feedback tf
         LEFT JOIN users u ON u.id = tf.trainer_id
         WHERE tf.member_id = ?
         ORDER BY tf.feedback_date DESC, tf.id DESC LIMIT 10`
      )
      .all(userId);

    const recentWorkouts = db
      .prepare(
        `SELECT w.*, (SELECT COUNT(*) FROM workout_sets ws WHERE ws.workout_id = w.id) as exercise_count,
                (SELECT COALESCE(SUM(ws.sets_count * ws.reps * ws.weight_kg), 0) FROM workout_sets ws WHERE ws.workout_id = w.id) as total_volume
         FROM workouts w WHERE w.user_id = ? ORDER BY w.workout_date DESC, w.id DESC LIMIT 6`
      )
      .all(userId);

    res.json({
      user: req.user,
      profile,
      plan,
      metrics,
      settings,
      today: getOrBuildDayPayload(db, userId, today),
      weekStats,
      monthStats,
      rank: myRank,
      pointsToNextRank:
        myRank && nextRank ? round1(Math.max(0, nextRank.score - myRank.score)) : 0,
      nextRankName: nextRank?.display_name || null,
      badges,
      calendar,
      measurements,
      announcements,
      assignedPlans: assignedPlans.map((p) => {
        let schedule = [];
        try {
          schedule = JSON.parse(p.schedule_json || '[]');
        } catch {
          schedule = [];
        }
        return { ...p, schedule };
      }),
      feedback,
      recentWorkouts,
    });
  });

  // Get specific day's routine & workout log
  router.get('/daily/:date', (req, res) => {
    const dateStr = req.params.date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return res.status(400).json({ error: 'Invalid date format (use YYYY-MM-DD)' });
    }
    res.json(getOrBuildDayPayload(db, req.user.id, dateStr));
  });

  // Save/update daily routine checkbox, workout hours, and checklist items
  router.put('/daily/:date', (req, res) => {
    const dateStr = req.params.date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return res.status(400).json({ error: 'Invalid date format (use YYYY-MM-DD)' });
    }
    const userId = req.user.id;
    const settings = getLeaderboardSettings(db);
    const body = req.body || {};

    const workoutCompleted = body.workout_completed ? 1 : 0;
    const isRestDay = body.is_rest_day ? 1 : 0;
    const workoutHours = Math.max(0, Math.min(12, Number(body.workout_hours) || 0));
    const workoutType = String(body.workout_type || 'Full Body').slice(0, 40);
    const intensity = ['Easy', 'Good', 'Hard'].includes(body.intensity) ? body.intensity : 'Good';
    const notes = String(body.notes || '').slice(0, 500);
    const proofUrl = String(body.proof_url || '').slice(0, 400);

    const existing = db
      .prepare('SELECT * FROM daily_logs WHERE user_id = ? AND log_date = ?')
      .get(userId, dateStr);
    const attendance = db
      .prepare('SELECT * FROM attendance WHERE user_id = ? AND check_date = ?')
      .get(userId, dateStr);

    const qrVerified = attendance?.method === 'qr' ? 1 : existing?.qr_verified || 0;

    // Auto-flag unusually high hours (> max_countable_hours_per_day) or when verified_only mode is on
    let verificationStatus = existing?.verification_status || 'approved';
    const suspicious = workoutHours > (Number(settings.max_countable_hours_per_day) || 3);
    if (workoutCompleted && (suspicious || (settings.verified_only && !qrVerified))) {
      verificationStatus = 'pending';
    } else if (workoutCompleted && !suspicious && existing?.verification_status !== 'rejected') {
      verificationStatus = settings.verified_only && !qrVerified ? 'pending' : 'approved';
    }

    db.exec('BEGIN TRANSACTION;');
    try {
      let logId;
      if (existing) {
        db.prepare(
          `UPDATE daily_logs
           SET workout_completed = ?, is_rest_day = ?, workout_hours = ?, workout_type = ?,
               intensity = ?, notes = ?, proof_url = ?, verification_status = ?, qr_verified = ?,
               updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          workoutCompleted,
          isRestDay,
          workoutHours,
          workoutType,
          intensity,
          notes,
          proofUrl,
          verificationStatus,
          qrVerified,
          existing.id
        );
        logId = existing.id;
      } else {
        logId = Number(
          db
            .prepare(
              `INSERT INTO daily_logs (
                user_id, log_date, workout_completed, is_rest_day, workout_hours, workout_type,
                intensity, notes, proof_url, verification_status, qr_verified
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              userId,
              dateStr,
              workoutCompleted,
              isRestDay,
              workoutHours,
              workoutType,
              intensity,
              notes,
              proofUrl,
              verificationStatus,
              qrVerified
            ).lastInsertRowid
        );
      }

      if (Array.isArray(body.checklist)) {
        const validIds = new Set(getMemberTemplates(db, userId).map((t) => t.id));
        const upsertCheck = db.prepare(`
          INSERT INTO daily_routine_checks (daily_log_id, template_id, user_id, log_date, completed)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(user_id, log_date, template_id)
          DO UPDATE SET completed = excluded.completed, daily_log_id = excluded.daily_log_id
        `);
        for (const item of body.checklist) {
          const tid = Number(item.template_id);
          if (validIds.has(tid)) {
            upsertCheck.run(logId, tid, userId, dateStr, item.completed ? 1 : 0);
          }
        }
      }

      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    const badges = evaluateBadges(db, userId);
    res.json({
      saved: true,
      day: getOrBuildDayPayload(db, userId, dateStr),
      badges,
    });
  });

  // Update member profile & leaderboard privacy
  router.put('/profile', (req, res) => {
    const userId = req.user.id;
    const b = req.body || {};

    const privacy = ['full', 'nickname', 'anonymous'].includes(b.leaderboard_privacy)
      ? b.leaderboard_privacy
      : req.user.leaderboard_privacy;

    db.prepare(
      `UPDATE users SET full_name = ?, display_name = ?, phone = ?, leaderboard_privacy = ?, avatar_color = ?
       WHERE id = ?`
    ).run(
      String(b.full_name || req.user.full_name).trim(),
      String(b.display_name || req.user.display_name || '').trim(),
      String(b.phone ?? req.user.phone ?? '').trim(),
      privacy,
      String(b.avatar_color || req.user.avatar_color || '#a3e635'),
      userId
    );

    const existing = db.prepare('SELECT * FROM member_profiles WHERE user_id = ?').get(userId) || {};
    const curW = Number(b.current_weight_kg ?? existing.current_weight_kg ?? 70);
    const startW = Number(b.start_weight_kg ?? existing.start_weight_kg ?? curW);
    const targetW = Number(b.target_weight_kg ?? existing.target_weight_kg ?? curW);

    db.prepare(`
      INSERT INTO member_profiles (
        user_id, gender, age, height_cm, current_weight_kg, start_weight_kg, target_weight_kg,
        body_fat_pct, activity_level, goal, batch, injuries_notes, custom_daily_target_hours, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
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
        injuries_notes = excluded.injuries_notes,
        custom_daily_target_hours = excluded.custom_daily_target_hours,
        updated_at = datetime('now')
    `).run(
      userId,
      String(b.gender || existing.gender || 'male'),
      Math.max(12, Math.min(100, Number(b.age ?? existing.age ?? 25))),
      Math.max(100, Math.min(240, Number(b.height_cm ?? existing.height_cm ?? 170))),
      curW,
      startW,
      targetW,
      b.body_fat_pct !== undefined && b.body_fat_pct !== '' ? Number(b.body_fat_pct) : existing.body_fat_pct ?? null,
      String(b.activity_level || existing.activity_level || 'moderate'),
      String(b.goal || existing.goal || 'general_fitness'),
      String(b.batch || existing.batch || 'morning'),
      String(b.injuries_notes ?? existing.injuries_notes ?? '').slice(0, 400),
      Math.max(0.25, Math.min(6, Number(b.custom_daily_target_hours ?? existing.custom_daily_target_hours ?? 1.0)))
    );

    const updatedUser = db
      .prepare(
        'SELECT id, email, role, full_name, display_name, leaderboard_privacy, phone, avatar_color, is_active FROM users WHERE id = ?'
      )
      .get(userId);
    const updatedProfile = db.prepare('SELECT * FROM member_profiles WHERE user_id = ?').get(userId);

    res.json({
      user: updatedUser,
      profile: updatedProfile,
      metrics: calculateMetrics(updatedProfile),
    });
  });

  // Body measurements CRUD
  router.get('/measurements', (req, res) => {
    const rows = db
      .prepare('SELECT * FROM body_measurements WHERE user_id = ? ORDER BY measure_date DESC, id DESC')
      .all(req.user.id);
    res.json(rows);
  });

  router.post('/measurements', (req, res) => {
    const b = req.body || {};
    const weight = Number(b.weight_kg);
    if (!weight || weight <= 0) {
      return res.status(400).json({ error: 'Valid weight_kg is required' });
    }
    const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(b.measure_date || '') ? b.measure_date : todayISO();
    const info = db
      .prepare(
        `INSERT INTO body_measurements (
          user_id, measure_date, weight_kg, body_fat_pct, chest_cm, waist_cm, arms_cm, thighs_cm, shoulders_cm, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.user.id,
        dateStr,
        weight,
        b.body_fat_pct ? Number(b.body_fat_pct) : null,
        b.chest_cm ? Number(b.chest_cm) : null,
        b.waist_cm ? Number(b.waist_cm) : null,
        b.arms_cm ? Number(b.arms_cm) : null,
        b.thighs_cm ? Number(b.thighs_cm) : null,
        b.shoulders_cm ? Number(b.shoulders_cm) : null,
        String(b.notes || '').slice(0, 300)
      );

    // Keep profile weight synced to latest measurement
    db.prepare(
      `UPDATE member_profiles SET current_weight_kg = ?, body_fat_pct = COALESCE(?, body_fat_pct), updated_at = datetime('now')
       WHERE user_id = ?`
    ).run(weight, b.body_fat_pct ? Number(b.body_fat_pct) : null, req.user.id);

    const row = db.prepare('SELECT * FROM body_measurements WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json(row);
  });

  router.delete('/measurements/:id', (req, res) => {
    db.prepare('DELETE FROM body_measurements WHERE id = ? AND user_id = ?').run(
      Number(req.params.id),
      req.user.id
    );
    res.json({ deleted: true });
  });

  // Workouts & Exercise/Set/PR Logger
  router.get('/workouts', (req, res) => {
    const workouts = db
      .prepare('SELECT * FROM workouts WHERE user_id = ? ORDER BY workout_date DESC, id DESC LIMIT 30')
      .all(req.user.id);
    const setStmt = db.prepare('SELECT * FROM workout_sets WHERE workout_id = ? ORDER BY id ASC');
    res.json(
      workouts.map((w) => {
        const sets = setStmt.all(w.id);
        const totalVolume = sets.reduce(
          (sum, s) => sum + Number(s.sets_count) * Number(s.reps) * Number(s.weight_kg),
          0
        );
        return { ...w, total_volume: Math.round(totalVolume), sets };
      })
    );
  });

  router.post('/workouts', (req, res) => {
    const b = req.body || {};
    const title = String(b.title || 'Gym Session').trim().slice(0, 120);
    const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(b.workout_date || '') ? b.workout_date : todayISO();
    const duration = Math.max(1, Math.min(600, Number(b.duration_minutes) || 60));
    const sets = Array.isArray(b.sets) ? b.sets : [];

    db.exec('BEGIN TRANSACTION;');
    try {
      const wid = Number(
        db
          .prepare('INSERT INTO workouts (user_id, workout_date, title, duration_minutes, notes) VALUES (?, ?, ?, ?, ?)')
          .run(req.user.id, dateStr, title, duration, String(b.notes || '').slice(0, 400)).lastInsertRowid
      );

      const bestStmt = db.prepare(
        `SELECT COALESCE(MAX(ws.est_1rm), 0) as best FROM workout_sets ws
         JOIN workouts w ON w.id = ws.workout_id
         WHERE w.user_id = ? AND LOWER(ws.exercise_name) = LOWER(?)`
      );
      const insSet = db.prepare(
        `INSERT INTO workout_sets (workout_id, exercise_name, muscle_group, sets_count, reps, weight_kg, est_1rm, is_pr)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );

      for (const s of sets) {
        const exName = String(s.exercise_name || '').trim();
        if (!exName) continue;
        const sc = Math.max(1, Number(s.sets_count) || 3);
        const rep = Math.max(1, Number(s.reps) || 10);
        const wt = Math.max(0, Number(s.weight_kg) || 0);
        const oneRm = calcOneRM(wt, rep);
        const prevBest = Number(bestStmt.get(req.user.id, exName).best || 0);
        const isPr = oneRm > prevBest && wt > 0 ? 1 : 0;
        insSet.run(wid, exName, String(s.muscle_group || 'Full Body'), sc, rep, wt, oneRm, isPr);
      }

      db.exec('COMMIT;');
      evaluateBadges(db, req.user.id);
      const created = db.prepare('SELECT * FROM workouts WHERE id = ?').get(wid);
      const createdSets = db.prepare('SELECT * FROM workout_sets WHERE workout_id = ?').all(wid);
      res.status(201).json({ ...created, sets: createdSets });
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  });

  router.delete('/workouts/:id', (req, res) => {
    db.prepare('DELETE FROM workouts WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
    res.json({ deleted: true });
  });

  // Member custom routine checklist item
  router.post('/routine-items', (req, res) => {
    const label = String(req.body?.label || '').trim().slice(0, 80);
    const category = ['workout', 'cardio', 'diet', 'water', 'sleep', 'mobility', 'custom'].includes(
      req.body?.category
    )
      ? req.body.category
      : 'custom';
    if (!label) return res.status(400).json({ error: 'Routine item label is required' });

    const info = db
      .prepare(
        `INSERT INTO routine_templates (owner_user_id, label, category, points, is_required, sort_order, is_active)
         VALUES (?, ?, ?, 2, 0, 99, 1)`
      )
      .run(req.user.id, label, category);
    res.status(201).json(db.prepare('SELECT * FROM routine_templates WHERE id = ?').get(info.lastInsertRowid));
  });

  router.delete('/routine-items/:id', (req, res) => {
    db.prepare('DELETE FROM routine_templates WHERE id = ? AND owner_user_id = ?').run(
      Number(req.params.id),
      req.user.id
    );
    res.json({ deleted: true });
  });

  // QR Attendance check-in
  router.post('/attendance/qr-checkin', (req, res) => {
    const today = todayISO();
    const token = String(req.body?.qr_token || '').trim();
    if (!verifyDailyQrToken(token, today)) {
      return res.status(400).json({ error: 'Invalid or expired daily QR code. Ask the front desk for today’s code.' });
    }
    const nowTime = new Date().toTimeString().slice(0, 5);
    db.prepare(
      `INSERT INTO attendance (user_id, check_date, check_in_time, method, qr_token, notes)
       VALUES (?, ?, ?, 'qr', ?, 'Verified via Gym QR Code')
       ON CONFLICT(user_id, check_date) DO UPDATE SET method = 'qr', qr_token = excluded.qr_token`
    ).run(req.user.id, today, nowTime, token);

    // Upgrade today's log qr_verified flag if it exists
    db.prepare(
      `UPDATE daily_logs SET qr_verified = 1, verification_status = 'approved', updated_at = datetime('now')
       WHERE user_id = ? AND log_date = ?`
    ).run(req.user.id, today);

    evaluateBadges(db, req.user.id);
    res.json({
      checked_in: true,
      date: today,
      time: nowTime,
      message: 'QR Check-in verified! Bonus points applied to your workout today.',
    });
  });

  return router;
}
