import { Router } from 'express';
import { requireRole } from '../auth.js';
import { calculateMetrics, shiftDateISO, todayISO } from '../calculators.js';
import { computeUserStats } from '../scoring.js';

export function createTrainerRouter(db) {
  const router = Router();
  router.use(requireRole('trainer', 'owner'));

  router.get('/clients', (req, res) => {
    const today = todayISO();
    const isOwner = req.user.role === 'owner';
    const members = db
      .prepare(
        `SELECT u.id, u.full_name, u.display_name, u.email, u.phone, u.avatar_color,
                p.gender, p.age, p.height_cm, p.current_weight_kg, p.start_weight_kg,
                p.target_weight_kg, p.goal, p.batch, p.activity_level, p.injuries_notes
         FROM users u
         LEFT JOIN member_profiles p ON p.user_id = u.id
         WHERE u.role = 'member' AND u.is_active = 1
           ${isOwner ? '' : 'AND (p.assigned_trainer_id = ? OR p.assigned_trainer_id IS NULL)'}
         ORDER BY u.full_name ASC`
      )
      .all(...(isOwner ? [] : [req.user.id]));

    const clients = members.map((m) => {
      const weekStats = computeUserStats(db, m.id, { startDate: shiftDateISO(today, -6), endDate: today });
      const plans = db
        .prepare('SELECT id, plan_type, title, target_calories, target_protein, notes, updated_at FROM assigned_plans WHERE member_id = ?')
        .all(m.id);
      return {
        ...m,
        metrics: calculateMetrics(m),
        weekStats,
        plans,
      };
    });

    res.json(clients);
  });

  router.post('/plans', (req, res) => {
    const b = req.body || {};
    const memberId = Number(b.member_id);
    if (!memberId || !b.title) return res.status(400).json({ error: 'member_id and title required' });

    const scheduleJson = Array.isArray(b.schedule) ? JSON.stringify(b.schedule) : '[]';
    const info = db
      .prepare(
        `INSERT INTO assigned_plans (member_id, trainer_id, plan_type, title, schedule_json, target_calories, target_protein, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        memberId,
        req.user.id,
        b.plan_type === 'diet' ? 'diet' : 'workout',
        String(b.title).trim(),
        scheduleJson,
        b.target_calories ? Number(b.target_calories) : null,
        b.target_protein ? Number(b.target_protein) : null,
        String(b.notes || '')
      );
    res.status(201).json(db.prepare('SELECT * FROM assigned_plans WHERE id = ?').get(info.lastInsertRowid));
  });

  router.post('/feedback', (req, res) => {
    const b = req.body || {};
    const memberId = Number(b.member_id);
    const message = String(b.message || '').trim();
    if (!memberId || !message) return res.status(400).json({ error: 'member_id and message required' });

    const info = db
      .prepare(
        `INSERT INTO trainer_feedback (member_id, trainer_id, feedback_date, message)
         VALUES (?, ?, ?, ?)`
      )
      .run(memberId, req.user.id, todayISO(), message);
    res.status(201).json(db.prepare('SELECT * FROM trainer_feedback WHERE id = ?').get(info.lastInsertRowid));
  });

  return router;
}
