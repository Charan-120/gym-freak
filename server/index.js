import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  attachAuth,
  clearSessionCookie,
  hashPassword,
  requireAuth,
  setSessionCookie,
  signToken,
  verifyPassword,
} from './auth.js';
import { getDb } from './db.js';
import { buildLeaderboard, getLeaderboardSettings } from './scoring.js';
import { createMemberRouter } from './routes/member.js';
import { createOwnerRouter } from './routes/owner.js';
import { createTrainerRouter } from './routes/trainer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT) || 3000;

const db = getDb();
const app = express();

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '2mb' }));
app.use(attachAuth(db));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Public Gym Info & Announcements for Landing + TV Screen
app.get('/api/public/gym-info', (_req, res) => {
  const settings = getLeaderboardSettings(db);
  const announcements = db
    .prepare('SELECT * FROM announcements WHERE is_active = 1 AND show_on_screen = 1 ORDER BY priority DESC, created_at DESC')
    .all();
  const memberCount = db.prepare("SELECT COUNT(*) as c FROM users WHERE role='member' AND is_active=1").get().c;
  const totalHours = db
    .prepare("SELECT COALESCE(SUM(workout_hours), 0) as h FROM daily_logs WHERE verification_status != 'rejected'")
    .get().h;
  const totalSessions = db
    .prepare("SELECT COUNT(*) as c FROM daily_logs WHERE workout_completed = 1 AND verification_status != 'rejected'")
    .get().c;

  res.json({
    gym_name: settings.gym_name,
    gym_tagline: settings.gym_tagline,
    season_name: settings.season_name,
    active_challenge_title: settings.active_challenge_title,
    active_challenge_target_hours: settings.active_challenge_target_hours,
    auto_rotate_seconds: settings.auto_rotate_seconds,
    verified_only: Boolean(settings.verified_only),
    has_tv_pin: Boolean(settings.tv_screen_pin),
    announcements,
    metrics: {
      active_members: memberCount,
      total_hours_logged: Math.round((totalHours || 0) * 10) / 10,
      total_sessions: totalSessions,
    },
  });
});

// Public Live Leaderboard API (used by TV Screen & Member App)
app.get('/api/leaderboard', (req, res) => {
  const period = ['weekly', 'monthly', 'all', 'challenge'].includes(req.query.period)
    ? req.query.period
    : 'monthly';
  const category = ['score', 'hours', 'consistency', 'streak', 'improved', 'challenge'].includes(
    req.query.category
  )
    ? req.query.category
    : 'score';

  const mode = req.user?.role === 'owner' && req.query.mode === 'owner' ? 'owner' : 'public';
  const data = buildLeaderboard(db, { period, category, mode });
  const announcements = db
    .prepare('SELECT id, title, message, priority FROM announcements WHERE is_active = 1 AND show_on_screen = 1 ORDER BY priority DESC, created_at DESC')
    .all();
  res.json({ ...data, announcements });
});

// Optional PIN check for locked Gym TV Screen
app.post('/api/public/screen-verify-pin', (req, res) => {
  const settings = getLeaderboardSettings(db);
  if (!settings.tv_screen_pin) return res.json({ valid: true });
  res.json({ valid: String(req.body?.pin || '') === String(settings.tv_screen_pin) });
});

// --- AUTH ROUTES ---
app.post('/api/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !user.is_active || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const token = signToken({ sub: user.id, role: user.role });
  setSessionCookie(res, token);
  const { password_hash, ...safeUser } = user;
  res.json({ user: safeUser, token });
});

app.post('/api/auth/register', (req, res) => {
  const b = req.body || {};
  const fullName = String(b.full_name || '').trim();
  const email = String(b.email || '').trim().toLowerCase();
  const password = String(b.password || '');

  if (!fullName || !email || password.length < 4) {
    return res.status(400).json({ error: 'Name, valid email, and password (4+ chars) are required' });
  }
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }

  const colors = ['#a3e635', '#22d3ee', '#f59e0b', '#f472b6', '#34d399', '#a78bfa'];
  const color = colors[Math.floor(Math.random() * colors.length)];
  const uid = Number(
    db
      .prepare(
        `INSERT INTO users (email, password_hash, role, full_name, display_name, leaderboard_privacy, phone, avatar_color)
         VALUES (?, ?, 'member', ?, ?, 'full', ?, ?)`
      )
      .run(email, hashPassword(password), fullName, fullName.split(' ')[0], String(b.phone || ''), color)
      .lastInsertRowid
  );
  const weight = Number(b.current_weight_kg) || 70;
  db.prepare(
    `INSERT INTO member_profiles (user_id, gender, age, height_cm, current_weight_kg, start_weight_kg, target_weight_kg, goal, activity_level)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    uid,
    b.gender || 'male',
    Number(b.age) || 24,
    Number(b.height_cm) || 170,
    weight,
    weight,
    Number(b.target_weight_kg) || weight,
    b.goal || 'general_fitness',
    b.activity_level || 'moderate'
  );

  const user = db
    .prepare(
      'SELECT id, email, role, full_name, display_name, leaderboard_privacy, phone, avatar_color, is_active FROM users WHERE id = ?'
    )
    .get(uid);
  const token = signToken({ sub: uid, role: 'member' });
  setSessionCookie(res, token);
  res.status(201).json({ user, token });
});

app.post('/api/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// Mount protected routers
app.use('/api/member', createMemberRouter(db));
app.use('/api/trainer', createTrainerRouter(db));
app.use('/api/owner', createOwnerRouter(db));

// Serve built React app in production
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API route not found' });
    }
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// Global error handler
app.use((err, _req, res, _next) => {
  console.error('Server error:', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`\nGym Freak server running at http://localhost:${PORT}`);
  console.log(`Live Gym TV Leaderboard: http://localhost:${PORT}/gym-screen`);
  console.log(`Demo Owner login:   owner@gymfreak.local / owner123`);
  console.log(`Demo Trainer login: trainer@gymfreak.local / trainer123`);
  console.log(`Demo Member login:  aarav@gymfreak.local / member123\n`);
});
