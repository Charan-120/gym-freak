import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword } from './auth.js';
import { calcOneRM, formatDateISO, shiftDateISO, todayISO } from './calculators.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.resolve(__dirname, '..', 'data');
export const DB_PATH = path.join(DATA_DIR, 'gymfreak.db');

let dbInstance = null;

export function getDb() {
  if (dbInstance) return dbInstance;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  createSchema(db);
  seedIfEmpty(db);
  dbInstance = db;
  return db;
}

export function createSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('owner', 'trainer', 'member')) DEFAULT 'member',
      full_name TEXT NOT NULL,
      display_name TEXT,
      leaderboard_privacy TEXT NOT NULL CHECK(leaderboard_privacy IN ('full', 'nickname', 'anonymous')) DEFAULT 'full',
      phone TEXT DEFAULT '',
      avatar_color TEXT DEFAULT '#a3e635',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS membership_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      duration_days INTEGER NOT NULL,
      price REAL NOT NULL,
      description TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS member_profiles (
      user_id INTEGER PRIMARY KEY,
      gender TEXT DEFAULT 'male',
      age INTEGER DEFAULT 24,
      height_cm REAL DEFAULT 172,
      current_weight_kg REAL DEFAULT 72,
      start_weight_kg REAL DEFAULT 75,
      target_weight_kg REAL DEFAULT 68,
      body_fat_pct REAL,
      activity_level TEXT DEFAULT 'moderate',
      goal TEXT DEFAULT 'fat_loss',
      batch TEXT DEFAULT 'morning',
      assigned_trainer_id INTEGER,
      injuries_notes TEXT DEFAULT '',
      membership_plan_id INTEGER,
      membership_start TEXT,
      membership_end TEXT,
      hide_from_leaderboard INTEGER NOT NULL DEFAULT 0,
      pinned_featured INTEGER NOT NULL DEFAULT 0,
      manual_bonus_points REAL NOT NULL DEFAULT 0,
      custom_daily_target_hours REAL NOT NULL DEFAULT 1.0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (assigned_trainer_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (membership_plan_id) REFERENCES membership_plans(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS routine_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_user_id INTEGER,
      label TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('workout', 'cardio', 'diet', 'water', 'sleep', 'mobility', 'custom')) DEFAULT 'custom',
      points REAL NOT NULL DEFAULT 2,
      is_required INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS daily_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      log_date TEXT NOT NULL,
      workout_completed INTEGER NOT NULL DEFAULT 0,
      is_rest_day INTEGER NOT NULL DEFAULT 0,
      workout_hours REAL NOT NULL DEFAULT 0,
      workout_type TEXT DEFAULT 'Full Body',
      intensity TEXT DEFAULT 'Good',
      notes TEXT DEFAULT '',
      proof_url TEXT DEFAULT '',
      verification_status TEXT NOT NULL CHECK(verification_status IN ('pending', 'approved', 'rejected')) DEFAULT 'approved',
      verified_by INTEGER,
      verified_at TEXT,
      owner_note TEXT DEFAULT '',
      qr_verified INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, log_date),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS daily_routine_checks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      daily_log_id INTEGER NOT NULL,
      template_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      log_date TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      UNIQUE(user_id, log_date, template_id),
      FOREIGN KEY (daily_log_id) REFERENCES daily_logs(id) ON DELETE CASCADE,
      FOREIGN KEY (template_id) REFERENCES routine_templates(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS body_measurements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      measure_date TEXT NOT NULL,
      weight_kg REAL NOT NULL,
      body_fat_pct REAL,
      chest_cm REAL,
      waist_cm REAL,
      arms_cm REAL,
      thighs_cm REAL,
      shoulders_cm REAL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS workouts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      workout_date TEXT NOT NULL,
      title TEXT NOT NULL,
      duration_minutes INTEGER DEFAULT 60,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS workout_sets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workout_id INTEGER NOT NULL,
      exercise_name TEXT NOT NULL,
      muscle_group TEXT DEFAULT 'Full Body',
      sets_count INTEGER NOT NULL DEFAULT 3,
      reps INTEGER NOT NULL DEFAULT 10,
      weight_kg REAL NOT NULL DEFAULT 0,
      est_1rm REAL NOT NULL DEFAULT 0,
      is_pr INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (workout_id) REFERENCES workouts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      plan_id INTEGER,
      amount REAL NOT NULL,
      paid_amount REAL NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('paid', 'partial', 'pending')) DEFAULT 'paid',
      payment_method TEXT DEFAULT 'UPI',
      paid_date TEXT NOT NULL,
      valid_from TEXT,
      valid_until TEXT,
      reference_no TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (plan_id) REFERENCES membership_plans(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      check_date TEXT NOT NULL,
      check_in_time TEXT NOT NULL,
      method TEXT NOT NULL CHECK(method IN ('qr', 'manual')) DEFAULT 'manual',
      qr_token TEXT DEFAULT '',
      marked_by INTEGER,
      notes TEXT DEFAULT '',
      UNIQUE(user_id, check_date),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (marked_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS assigned_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      trainer_id INTEGER,
      plan_type TEXT NOT NULL CHECK(plan_type IN ('workout', 'diet')) DEFAULT 'workout',
      title TEXT NOT NULL,
      schedule_json TEXT NOT NULL DEFAULT '[]',
      target_calories INTEGER,
      target_protein INTEGER,
      notes TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (member_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (trainer_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS trainer_feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      trainer_id INTEGER,
      feedback_date TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (member_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (trainer_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      show_on_screen INTEGER NOT NULL DEFAULT 1,
      show_in_app INTEGER NOT NULL DEFAULT 1,
      priority TEXT NOT NULL CHECK(priority IN ('normal', 'high')) DEFAULT 'normal',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS leaderboard_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      gym_name TEXT NOT NULL DEFAULT 'GYM FREAK ARENA',
      gym_tagline TEXT NOT NULL DEFAULT 'Track Daily. Lift Heavy. Own The Board.',
      workout_points REAL NOT NULL DEFAULT 10,
      points_per_hour REAL NOT NULL DEFAULT 10,
      routine_item_points REAL NOT NULL DEFAULT 2,
      streak_bonus_7day REAL NOT NULL DEFAULT 15,
      streak_bonus_30day REAL NOT NULL DEFAULT 60,
      max_countable_hours_per_day REAL NOT NULL DEFAULT 3.0,
      verified_only INTEGER NOT NULL DEFAULT 0,
      qr_bonus_points REAL NOT NULL DEFAULT 5,
      auto_rotate_seconds INTEGER NOT NULL DEFAULT 12,
      active_challenge_title TEXT NOT NULL DEFAULT '30-Day Consistency Challenge',
      active_challenge_target_hours REAL NOT NULL DEFAULT 20,
      season_name TEXT NOT NULL DEFAULT 'Winter Shred 2026',
      season_start_date TEXT,
      tv_screen_pin TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER,
      target_user_id INTEGER,
      action TEXT NOT NULL,
      details TEXT DEFAULT '',
      points_delta REAL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS badges_awarded (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      badge_code TEXT NOT NULL,
      badge_name TEXT NOT NULL,
      awarded_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, badge_code),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_daily_logs_date ON daily_logs(log_date);
    CREATE INDEX IF NOT EXISTS idx_daily_logs_user_date ON daily_logs(user_id, log_date);
    CREATE INDEX IF NOT EXISTS idx_daily_logs_status ON daily_logs(verification_status);
    CREATE INDEX IF NOT EXISTS idx_checks_user_date ON daily_routine_checks(user_id, log_date);
    CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(check_date);
    CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);
    CREATE INDEX IF NOT EXISTS idx_measurements_user ON body_measurements(user_id, measure_date);
    CREATE INDEX IF NOT EXISTS idx_workouts_user ON workouts(user_id, workout_date);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
  `);
}

function seedIfEmpty(db) {
  const count = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  if (count > 0) return;

  const today = todayISO();
  const seasonStart = shiftDateISO(today, -30);

  db.exec('BEGIN TRANSACTION;');
  try {
    // 1. Leaderboard settings
    db.prepare(`
      INSERT INTO leaderboard_settings (
        id, gym_name, gym_tagline, workout_points, points_per_hour, routine_item_points,
        streak_bonus_7day, streak_bonus_30day, max_countable_hours_per_day, verified_only,
        qr_bonus_points, auto_rotate_seconds, active_challenge_title, active_challenge_target_hours,
        season_name, season_start_date, tv_screen_pin
      ) VALUES (1, ?, ?, 10, 10, 2, 15, 60, 3.0, 0, 5, 12, ?, 24, ?, ?, '')
    `).run(
      'GYM FREAK ARENA',
      'Daily Check-In • Logged Hours • Verified Live Board',
      'New Year Iron Challenge — 24 Hours',
      'Season 01 • Winter Grind',
      seasonStart
    );

    // 2. Membership plans
    const planStmt = db.prepare(
      'INSERT INTO membership_plans (name, duration_days, price, description) VALUES (?, ?, ?, ?)'
    );
    const planMonthly = Number(planStmt.run('Monthly Flex', 30, 1500, 'Full gym floor + app tracking + leaderboard access').lastInsertRowid);
    const planQuarterly = Number(planStmt.run('Quarterly Pro', 90, 4000, 'Gym floor + trainer check-ins + diet macro plan').lastInsertRowid);
    const planAnnual = Number(planStmt.run('Annual Beast', 365, 13500, 'Best value: unlimited access + priority PT reviews').lastInsertRowid);
    planStmt.run('Personal Training Add-On', 30, 6000, '1-on-1 coaching 5 days/week + custom routine checklists');

    // 3. Users (Owner, Trainer, 8 Members)
    const userStmt = db.prepare(`
      INSERT INTO users (email, password_hash, role, full_name, display_name, leaderboard_privacy, phone, avatar_color)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const ownerHash = hashPassword('owner123');
    const trainerHash = hashPassword('trainer123');
    const memberHash = hashPassword('member123');

    const ownerId = Number(
      userStmt.run('owner@gymfreak.local', ownerHash, 'owner', 'Vikram Rathore', 'Coach Vikram', 'full', '+91 98765 00001', '#c6f135').lastInsertRowid
    );
    const trainerId = Number(
      userStmt.run('trainer@gymfreak.local', trainerHash, 'trainer', 'Rhea Menon', 'Coach Rhea', 'full', '+91 98765 00002', '#22d3ee').lastInsertRowid
    );

    const membersData = [
      {
        email: 'aarav@gymfreak.local',
        name: 'Aarav Sharma',
        display: 'Aarav S.',
        privacy: 'full',
        phone: '+91 98201 11001',
        color: '#a3e635',
        gender: 'male',
        age: 24,
        height: 176,
        startW: 84,
        curW: 78.2,
        targetW: 74,
        bf: 17.5,
        activity: 'active',
        goal: 'fat_loss',
        batch: 'morning',
        planId: planQuarterly,
        daysLeft: 42,
        bonus: 20,
        pinned: 1,
        rate: 0.9,
        avgHrs: 1.55,
      },
      {
        email: 'diya@gymfreak.local',
        name: 'Diya Kulkarni',
        display: 'DiyaK',
        privacy: 'full',
        phone: '+91 98201 11002',
        color: '#22d3ee',
        gender: 'female',
        age: 26,
        height: 163,
        startW: 65,
        curW: 59.8,
        targetW: 57,
        bf: 22.0,
        activity: 'active',
        goal: 'fat_loss',
        batch: 'morning',
        planId: planAnnual,
        daysLeft: 180,
        bonus: 15,
        pinned: 0,
        rate: 0.93,
        avgHrs: 1.4,
      },
      {
        email: 'kabir@gymfreak.local',
        name: 'Kabir Verma',
        display: 'IronKabir',
        privacy: 'nickname',
        phone: '+91 98201 11003',
        color: '#f59e0b',
        gender: 'male',
        age: 28,
        height: 181,
        startW: 72,
        curW: 77.6,
        targetW: 82,
        bf: 13.8,
        activity: 'very_active',
        goal: 'muscle_gain',
        batch: 'evening',
        planId: planAnnual,
        daysLeft: 120,
        bonus: 10,
        pinned: 0,
        rate: 0.87,
        avgHrs: 1.85,
      },
      {
        email: 'meera@gymfreak.local',
        name: 'Meera Nair',
        display: 'Meera N.',
        privacy: 'full',
        phone: '+91 98201 11004',
        color: '#f472b6',
        gender: 'female',
        age: 23,
        height: 160,
        startW: 52,
        curW: 54.4,
        targetW: 57,
        bf: 20.5,
        activity: 'moderate',
        goal: 'muscle_gain',
        batch: 'evening',
        planId: planMonthly,
        daysLeft: 5,
        bonus: 0,
        pinned: 0,
        rate: 0.78,
        avgHrs: 1.15,
      },
      {
        email: 'rohan@gymfreak.local',
        name: 'Rohan Desai',
        display: 'Rohan D.',
        privacy: 'full',
        phone: '+91 98201 11005',
        color: '#34d399',
        gender: 'male',
        age: 31,
        height: 174,
        startW: 92,
        curW: 86.1,
        targetW: 78,
        bf: 21.4,
        activity: 'moderate',
        goal: 'fat_loss',
        batch: 'morning',
        planId: planQuarterly,
        daysLeft: 28,
        bonus: 5,
        pinned: 0,
        rate: 0.73,
        avgHrs: 1.2,
      },
      {
        email: 'ananya@gymfreak.local',
        name: 'Ananya Joshi',
        display: 'Ananya',
        privacy: 'anonymous',
        phone: '+91 98201 11006',
        color: '#a78bfa',
        gender: 'female',
        age: 27,
        height: 166,
        startW: 61,
        curW: 58.6,
        targetW: 57,
        bf: 21.0,
        activity: 'moderate',
        goal: 'general_fitness',
        batch: 'afternoon',
        planId: planMonthly,
        daysLeft: 14,
        bonus: 0,
        pinned: 0,
        rate: 0.8,
        avgHrs: 1.05,
      },
      {
        email: 'dev@gymfreak.local',
        name: 'Dev Patel',
        display: 'DevBeast',
        privacy: 'nickname',
        phone: '+91 98201 11007',
        color: '#fb923c',
        gender: 'male',
        age: 22,
        height: 179,
        startW: 78,
        curW: 80.5,
        targetW: 84,
        bf: 15.2,
        activity: 'active',
        goal: 'strength',
        batch: 'evening',
        planId: planQuarterly,
        daysLeft: -2,
        bonus: 0,
        pinned: 0,
        rate: 0.62,
        avgHrs: 1.45,
      },
      {
        email: 'sara@gymfreak.local',
        name: 'Sara Thomas',
        display: 'Sara T.',
        privacy: 'full',
        phone: '+91 98201 11008',
        color: '#38bdf8',
        gender: 'female',
        age: 29,
        height: 168,
        startW: 70,
        curW: 67.2,
        targetW: 62,
        bf: 24.5,
        activity: 'light',
        goal: 'fat_loss',
        batch: 'morning',
        planId: planMonthly,
        daysLeft: 2,
        bonus: 0,
        pinned: 0,
        rate: 0.56,
        avgHrs: 0.95,
      },
    ];

    const profileStmt = db.prepare(`
      INSERT INTO member_profiles (
        user_id, gender, age, height_cm, current_weight_kg, start_weight_kg, target_weight_kg,
        body_fat_pct, activity_level, goal, batch, assigned_trainer_id, membership_plan_id,
        membership_start, membership_end, hide_from_leaderboard, pinned_featured, manual_bonus_points,
        custom_daily_target_hours
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
    `);

    const memberIds = [];
    membersData.forEach((m) => {
      const uid = Number(
        userStmt.run(m.email, memberHash, 'member', m.name, m.display, m.privacy, m.phone, m.color).lastInsertRowid
      );
      const startDate = shiftDateISO(today, -60);
      const endDate = shiftDateISO(today, m.daysLeft);
      profileStmt.run(
        uid,
        m.gender,
        m.age,
        m.height,
        m.curW,
        m.startW,
        m.targetW,
        m.bf,
        m.activity,
        m.goal,
        m.batch,
        trainerId,
        m.planId,
        startDate,
        endDate,
        m.pinned,
        m.bonus,
        m.avgHrs >= 1.5 ? 1.5 : 1.0
      );
      memberIds.push({ id: uid, ...m });
    });

    // 4. Global daily routine checklist templates
    const tmplStmt = db.prepare(`
      INSERT INTO routine_templates (owner_user_id, label, category, points, is_required, sort_order, is_active)
      VALUES (NULL, ?, ?, ?, ?, ?, 1)
    `);
    const templateIds = [
      Number(tmplStmt.run('Warm-up & Mobility (10 min)', 'mobility', 2, 1, 1).lastInsertRowid),
      Number(tmplStmt.run('Cardio / 8,000+ Steps', 'cardio', 2, 1, 2).lastInsertRowid),
      Number(tmplStmt.run('Followed Diet & Protein Goal', 'diet', 3, 1, 3).lastInsertRowid),
      Number(tmplStmt.run('Drank 3L+ Water', 'water', 2, 1, 4).lastInsertRowid),
      Number(tmplStmt.run('7+ Hours Quality Sleep', 'sleep', 2, 1, 5).lastInsertRowid),
      Number(tmplStmt.run('Post-Workout Stretching', 'mobility', 1, 0, 6).lastInsertRowid),
    ];

    // Custom routine item for Aarav
    const aaravCustomTmpl = Number(
      db
        .prepare(
          `INSERT INTO routine_templates (owner_user_id, label, category, points, is_required, sort_order, is_active)
           VALUES (?, 'Creatine & Electrolytes', 'custom', 2, 0, 7, 1)`
        )
        .run(memberIds[0].id).lastInsertRowid
    );

    // 5. Seed 30 days of daily logs, routine checks, attendance
    const logStmt = db.prepare(`
      INSERT INTO daily_logs (
        user_id, log_date, workout_completed, is_rest_day, workout_hours,
        workout_type, intensity, notes, verification_status, verified_by, verified_at, qr_verified
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const checkStmt = db.prepare(`
      INSERT INTO daily_routine_checks (daily_log_id, template_id, user_id, log_date, completed)
      VALUES (?, ?, ?, ?, ?)
    `);
    const attStmt = db.prepare(`
      INSERT OR IGNORE INTO attendance (user_id, check_date, check_in_time, method, marked_by, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const splitTypes = ['Push', 'Pull', 'Legs', 'Upper', 'Lower', 'Full Body', 'Cardio', 'HIIT'];
    const intensities = ['Easy', 'Good', 'Hard'];

    // Deterministic pseudo-random helper so seeding is clean and realistic
    let seedVal = 42;
    const rand = () => {
      seedVal = (seedVal * 1664525 + 1013904223) % 4294967296;
      return seedVal / 4294967296;
    };

    memberIds.forEach((m, mIdx) => {
      for (let dAgo = 29; dAgo >= 0; dAgo--) {
        const dateStr = shiftDateISO(today, -dAgo);
        const isSunday = new Date(dateStr + 'T12:00:00').getDay() === 0;
        const r = rand();

        // Keep today fresh for pending items on a couple members & completed for leaders
        let workoutDone = 0;
        let isRest = 0;
        let hrs = 0;
        let status = 'approved';
        let qrVerified = 0;
        let notes = '';

        if (dAgo === 0 && mIdx === 0) {
          // Aarav completed today with nice hours
          workoutDone = 1;
          hrs = 1.5;
          qrVerified = 1;
          notes = 'Crushed incline bench PR + 20 min incline walk.';
        } else if (dAgo === 0 && mIdx === 2) {
          // Kabir has a pending high-hour log for Owner Verification Queue demo!
          workoutDone = 1;
          hrs = 2.75;
          status = 'pending';
          notes = 'Double session: heavy back + evening HIIT conditioning.';
        } else if (dAgo === 0 && mIdx === 6) {
          // Dev also pending verification
          workoutDone = 1;
          hrs = 3.5;
          status = 'pending';
          notes = 'Powerlifting meet prep + accessory volume.';
        } else if (dAgo === 0 && mIdx === 4) {
          workoutDone = 0;
          hrs = 0;
          notes = '';
        } else if (isSunday && r < 0.65) {
          isRest = 1;
        } else if (dAgo <= 6 && mIdx < 3) {
          workoutDone = 1;
          hrs = Math.round((m.avgHrs + (r - 0.4) * 0.6) * 4) / 4;
          qrVerified = r < 0.65 ? 1 : 0;
        } else if (r < m.rate) {
          workoutDone = 1;
          hrs = Math.round(Math.max(0.5, m.avgHrs + (r - 0.5) * 0.8) * 4) / 4;
          qrVerified = r < 0.55 ? 1 : 0;
        }

        if (dAgo === 1 && mIdx === 5) {
          status = 'pending';
        }

        const logType = splitTypes[(dAgo + mIdx) % splitTypes.length];
        const intensity = intensities[Math.floor(rand() * intensities.length)];

        if (workoutDone || isRest || dAgo <= 10) {
          const logId = Number(
            logStmt.run(
              m.id,
              dateStr,
              workoutDone,
              isRest,
              hrs,
              workoutDone ? logType : 'Rest',
              workoutDone ? intensity : 'Easy',
              notes,
              status,
              status === 'approved' ? ownerId : null,
              status === 'approved' ? `${dateStr} 20:00:00` : null,
              qrVerified
            ).lastInsertRowid
          );

          const tmpls = mIdx === 0 ? [...templateIds, aaravCustomTmpl] : templateIds;
          tmpls.forEach((tid, tIdx) => {
            const checked = workoutDone
              ? rand() < 0.72 + (m.rate - 0.6) * 0.45
                ? 1
                : 0
              : isRest
              ? tIdx === 3 || tIdx === 4
                ? 1
                : 0
              : rand() < 0.25
              ? 1
              : 0;
            checkStmt.run(logId, tid, m.id, dateStr, checked);
          });

          if (workoutDone && (qrVerified || rand() < 0.7)) {
            const hourStr = m.batch === 'morning' ? '06:' : m.batch === 'afternoon' ? '15:' : '18:';
            const minStr = String(Math.floor(rand() * 50) + 5).padStart(2, '0');
            attStmt.run(
              m.id,
              dateStr,
              `${hourStr}${minStr}`,
              qrVerified ? 'qr' : 'manual',
              qrVerified ? null : ownerId,
              qrVerified ? 'Scanned gym entry QR' : 'Marked at front desk'
            );
          }
        }
      }
    });

    // 6. Body Measurements history
    const measStmt = db.prepare(`
      INSERT INTO body_measurements (user_id, measure_date, weight_kg, body_fat_pct, chest_cm, waist_cm, arms_cm, thighs_cm, shoulders_cm, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    memberIds.forEach((m, idx) => {
      for (let i = 5; i >= 0; i--) {
        const dt = shiftDateISO(today, -i * 10);
        const progress = (5 - i) / 5;
        const w = Math.round((m.startW + (m.curW - m.startW) * progress) * 10) / 10;
        const bf = Math.round((m.bf + (5 - i) * (m.goal === 'fat_loss' ? -0.4 : 0.1)) * 10) / 10;
        const waistBase = m.gender === 'female' ? 76 : 90;
        measStmt.run(
          m.id,
          dt,
          w,
          bf,
          Math.round((92 + idx * 1.5) * 10) / 10,
          Math.round((waistBase - progress * (m.goal === 'fat_loss' ? 4 : 0.5)) * 10) / 10,
          Math.round((33 + progress * 1.2 + (m.gender === 'male' ? 4 : 0)) * 10) / 10,
          Math.round((54 + progress * 0.8) * 10) / 10,
          Math.round((108 + (m.gender === 'male' ? 10 : -4)) * 10) / 10,
          i === 0 ? 'Latest check-in' : 'Bi-weekly scan'
        );
      }
    });

    // 7. Sample Workouts & Sets (with PR flags)
    const wStmt = db.prepare(
      'INSERT INTO workouts (user_id, workout_date, title, duration_minutes, notes) VALUES (?, ?, ?, ?, ?)'
    );
    const sStmt = db.prepare(`
      INSERT INTO workout_sets (workout_id, exercise_name, muscle_group, sets_count, reps, weight_kg, est_1rm, is_pr)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const sampleSessions = [
      {
        dAgo: 0,
        title: 'Push Day — Chest & Shoulders',
        dur: 90,
        sets: [
          ['Barbell Bench Press', 'Chest', 4, 8, 80, 1],
          ['Incline Dumbbell Press', 'Chest', 3, 10, 28, 1],
          ['Overhead Press', 'Shoulders', 3, 8, 50, 0],
          ['Cable Tricep Pushdown', 'Arms', 3, 12, 32, 0],
        ],
      },
      {
        dAgo: 2,
        title: 'Pull Day — Back & Biceps',
        dur: 75,
        sets: [
          ['Conventional Deadlift', 'Back', 3, 5, 125, 1],
          ['Weighted Pull-Ups', 'Back', 4, 8, 10, 0],
          ['Barbell Row', 'Back', 3, 10, 70, 0],
          ['Incline Dumbbell Curl', 'Arms', 3, 12, 14, 0],
        ],
      },
      {
        dAgo: 4,
        title: 'Leg Day — Strength Focus',
        dur: 85,
        sets: [
          ['Back Squat', 'Legs', 4, 6, 110, 1],
          ['Romanian Deadlift', 'Legs', 3, 10, 85, 0],
          ['Walking Lunges', 'Legs', 3, 12, 20, 0],
          ['Standing Calf Raise', 'Legs', 4, 15, 60, 0],
        ],
      },
    ];
    sampleSessions.forEach((sess) => {
      const wid = Number(
        wStmt.run(memberIds[0].id, shiftDateISO(today, -sess.dAgo), sess.title, sess.dur, 'Felt strong and controlled').lastInsertRowid
      );
      sess.sets.forEach(([ex, mg, sc, rep, wt, pr]) => {
        sStmt.run(wid, ex, mg, sc, rep, wt, calcOneRM(wt, rep), pr);
      });
    });

    // 8. Payments
    const payStmt = db.prepare(`
      INSERT INTO payments (user_id, plan_id, amount, paid_amount, status, payment_method, paid_date, valid_from, valid_until, reference_no, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    memberIds.forEach((m, i) => {
      const price = m.planId === planAnnual ? 13500 : m.planId === planQuarterly ? 4000 : 1500;
      const status = i === 6 ? 'pending' : i === 7 ? 'partial' : 'paid';
      const paidAmt = status === 'paid' ? price : status === 'partial' ? price * 0.5 : 0;
      payStmt.run(
        m.id,
        m.planId,
        price,
        paidAmt,
        status,
        i % 2 === 0 ? 'UPI' : i % 3 === 0 ? 'Card' : 'Cash',
        shiftDateISO(today, -20 + i * 2),
        shiftDateISO(today, -60),
        shiftDateISO(today, m.daysLeft),
        `INV-2026-${String(101 + i)}`,
        status === 'pending' ? 'Renewal overdue — send reminder' : status === 'partial' ? 'Balance due next week' : 'Paid in full'
      );
    });

    // 9. Assigned Plans
    const assignStmt = db.prepare(`
      INSERT INTO assigned_plans (member_id, trainer_id, plan_type, title, schedule_json, target_calories, target_protein, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    assignStmt.run(
      memberIds[0].id,
      trainerId,
      'workout',
      '6-Day Push / Pull / Legs Hypertrophy',
      JSON.stringify([
        { day: 'Mon', focus: 'Push (Chest, Shoulders, Triceps)', duration: '75 min' },
        { day: 'Tue', focus: 'Pull (Back, Rear Delts, Biceps)', duration: '75 min' },
        { day: 'Wed', focus: 'Legs + Core', duration: '80 min' },
        { day: 'Thu', focus: 'Upper Strength', duration: '65 min' },
        { day: 'Fri', focus: 'Lower Power + Conditioning', duration: '70 min' },
        { day: 'Sat', focus: 'Cardio & Mobility Flow', duration: '45 min' },
        { day: 'Sun', focus: 'Active Rest / Recovery Walk', duration: '30 min' },
      ]),
      2250,
      155,
      'Increase bench & squat by 2.5 kg once you hit all target reps cleanly.'
    );
    assignStmt.run(
      memberIds[0].id,
      trainerId,
      'diet',
      'Lean Cut Macro Plan',
      JSON.stringify([
        { meal: 'Breakfast', details: 'Oats + Whey + Berries + 2 Boiled Eggs', protein: '40g' },
        { meal: 'Lunch', details: 'Grilled Chicken/Paneer Bowl + Rice + Salad', protein: '45g' },
        { meal: 'Pre-Workout', details: 'Banana + Black Coffee + Toast', protein: '8g' },
        { meal: 'Post-Workout', details: 'Whey Shake + Greek Yogurt', protein: '35g' },
        { meal: 'Dinner', details: 'Stir-fry Veggies + Tofu/Fish/Eggs + Roti', protein: '30g' },
      ]),
      2250,
      155,
      'Hit minimum 3.2L water daily and keep sodium consistent.'
    );

    // 10. Trainer Feedback
    db.prepare(
      'INSERT INTO trainer_feedback (member_id, trainer_id, feedback_date, message) VALUES (?, ?, ?, ?)'
    ).run(
      memberIds[0].id,
      trainerId,
      shiftDateISO(today, -1),
      'Awesome consistency this week! Waist is down 1.5 cm while bench strength went up. Keep logging your daily routine checkboxes.'
    );

    // 11. Announcements
    const annStmt = db.prepare(
      'INSERT INTO announcements (title, message, show_on_screen, show_in_app, priority, is_active) VALUES (?, ?, ?, ?, ?, 1)'
    );
    annStmt.run(
      'New Year Iron Challenge',
      'Hit 24+ verified workout hours this month to earn the Iron Legend badge & 1 week free extension!',
      1,
      1,
      'high'
    );
    annStmt.run(
      'QR Check-In Bonus Live',
      'Scan the front-desk QR code when arriving to unlock +5 bonus points per session on the Gym TV Leaderboard!',
      1,
      1,
      'normal'
    );
    annStmt.run(
      'Sunday Deep Clean Schedule',
      'Gym opens at 7:00 AM and closes at 2:00 PM this Sunday. Plan your morning session accordingly.',
      1,
      1,
      'normal'
    );

    // 12. Audit logs
    const audStmt = db.prepare(
      'INSERT INTO audit_logs (actor_id, target_user_id, action, details, points_delta) VALUES (?, ?, ?, ?, ?)'
    );
    audStmt.run(ownerId, memberIds[0].id, 'BONUS_POINTS', 'Won weekly mobility & check-in consistency spotlight', 20);
    audStmt.run(ownerId, memberIds[1].id, 'BONUS_POINTS', 'Zero missed morning sessions for 2 straight weeks', 15);
    audStmt.run(ownerId, memberIds[2].id, 'LOG_REVIEW', 'Requested verification for 2.75h double session', 0);

    // Suppress unused warning if formatDateISO isn't referenced directly
    void formatDateISO;

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export const EDITABLE_TABLES = [
  'users',
  'member_profiles',
  'routine_templates',
  'daily_logs',
  'daily_routine_checks',
  'body_measurements',
  'workouts',
  'workout_sets',
  'membership_plans',
  'payments',
  'attendance',
  'assigned_plans',
  'trainer_feedback',
  'announcements',
  'leaderboard_settings',
  'audit_logs',
  'badges_awarded',
];
