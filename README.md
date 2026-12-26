# Gym Freak — Full-Stack Gym Management, Routine Tracker & Live TV Leaderboard

Complete web application built with **React + Vite + Tailwind CSS + Express + Built-in Node.js SQLite (`data/gymfreak.db`)**.

## Features Included

1. **Member App (`/app`)**
   - Daily workout completion **checkbox**, scheduled **rest day toggle**, and **workout hours upload**
   - Built-in **live workout stopwatch timer** that applies elapsed duration directly to hours
   - Customizable **daily routine habit checkboxes** (mobility, cardio, diet/protein, water, sleep, stretching + add your own)
   - **Auto Fitness Calculator:** BMI, BMR, TDEE calories, protein/carb/fat macros, ideal weight range, daily water target, goal progress %
   - **30-day Consistency Calendar Heatmap** + Recharts Workout Hours & Weight Trend graphs
   - **Body measurements log**, **Workout/Set/PR logger** (Epley 1RM + auto PR detection), and unlocked **Badges**
   - **Daily QR Check-In** verification for bonus leaderboard points
   - **Assigned trainer workout & diet plans**, feedback notes, and **Leaderboard Privacy** (`Full Name` / `Nickname` / `Anonymous`)

2. **Live Gym TV Screen Leaderboard (`/gym-screen`)**
   - Full-screen dark high-contrast kiosk UI for a TV/monitor inside the gym
   - Auto-rotates between **Monthly Champions**, **Weekly Power Board**, **Top Workout Hours**, **Daily Routine Consistency %**, **Longest Streaks**, and **Monthly Challenge Progress**
   - Podium highlights (#1–#3), rank movement arrows, Member Spotlight card, scrolling announcements ticker, fullscreen toggle, and **live 5-second auto-refresh**

3. **Gym Owner / Admin Console & Database Studio (`/owner`)**
   - Overview dashboard: active members, today check-ins, pending approvals, 30-day revenue/dues, expiring alerts, 14-day activity chart
   - **Full Customer CRUD & Override Editor:** add/edit/delete customers, adjust bonus points, pin/hide on TV screen, assign trainers, and **directly edit any member's daily routine checkboxes, workout hours & verification status**
   - **Log Verification Queue:** approve or reject submitted workout hours (flags logs above the daily cap)
   - **Leaderboard Rules Engine:** tune point weights, daily hour cap, QR bonus, verified-only TV mode, challenge title/target, rotation timer, and global routine checkboxes
   - **Membership Plans & Payments**, **Daily QR Code Attendance**, **Announcements Broadcast**, and **Audit Log**
   - **SQLite Database Studio:** browse, search, insert, edit, and delete rows across all **17 SQLite tables** directly through the website, plus export JSON backups & CSV reports

4. **Trainer Portal (`/trainer`)**
   - Monitor assigned clients' weekly hours, routine consistency, streaks, BMI/calories
   - Assign workout & diet plans and send coaching feedback

---

## Setup & Run

Requires **Node.js >= 22.5** (built-in `node:sqlite`).

```bash
npm install
npm run build
npm start
```

Open **http://localhost:3000** (and **http://localhost:3000/gym-screen** for the live TV display).

For development with hot reload:
```bash
npm run dev
```

To reset and re-seed the SQLite database (`data/gymfreak.db`):
```bash
npm run db:reset
```

---

## Demo Accounts (Pre-Seeded with 30 Days of History)

| Role | Email | Password |
| :--- | :--- | :--- |
| **Owner / Admin** | `owner@gymfreak.local` | `owner123` |
| **Trainer** | `trainer@gymfreak.local` | `trainer123` |
| **Member (Aarav)** | `aarav@gymfreak.local` | `member123` |

---

## Database Schema (17 SQLite Tables)

Stored in `data/gymfreak.db` (WAL mode, foreign keys enabled):
`users`, `member_profiles`, `routine_templates`, `daily_logs`, `daily_routine_checks`, `body_measurements`, `workouts`, `workout_sets`, `membership_plans`, `payments`, `attendance`, `assigned_plans`, `trainer_feedback`, `announcements`, `leaderboard_settings`, `audit_logs`, `badges_awarded`.
