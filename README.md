# Vocabulary Builder

A full-stack web app for building vocabulary. Admins (teachers) manage the shared dictionary and categories; users (students) browse words, build personal word lists, track what they are learning or have mastered, and take quizzes.

**Live URL:** https://vocabulary-builder-amber.vercel.app  
**Roles:** `admin` and `user`

## Features
- Sign up, login, logout with Supabase Auth; role-based navigation and route protection
- Admin: CRUD for words and categories, dashboard KPIs, all quiz results
- User: personal word lists (many-to-many with words), study progress, multiple-choice quizzes, personal dashboard
- Live keyword search plus filters (difficulty, category, status) running as Supabase queries
- Responsive layout (desktop and mobile)

## Tech stack
React 18 + Vite, react-router-dom, Supabase (PostgreSQL, Auth, Row Level Security), GitHub, Vercel.

## Database (3NF, 7 tables)
`profiles`, `categories`, `words`, `word_lists`, `word_list_items` (M:N junction between lists and words), `study_progress`, `quiz_attempts`.
Triggers: `handle_new_user` (creates a profile on sign-up) and `touch_progress` (refreshes `last_reviewed`).
Views: `dashboard_summary`, `category_word_counts`, `my_stats` (all `security_invoker`, so RLS applies).
Full script: `supabase/schema.sql`. ERD source for dbdiagram.io: `docs/schema.dbml`.

```mermaid
erDiagram
  profiles ||--o{ word_lists : owns
  profiles ||--o{ study_progress : tracks
  profiles ||--o{ quiz_attempts : takes
  categories ||--o{ words : groups
  word_lists ||--o{ word_list_items : contains
  words ||--o{ word_list_items : "appears in"
  words ||--o{ study_progress : "studied as"
  word_lists |o--o{ quiz_attempts : "quizzed on"
```

## Setup
1. Create a free project at supabase.com and run `supabase/schema.sql` in the SQL Editor.
2. `cp .env.example .env.local` and fill in the Project URL and **anon** key (never the service_role key).
3. `npm install` then `npm run dev`.
4. Register in the app, then make yourself admin in the SQL Editor:
   `UPDATE public.profiles SET role = 'admin' WHERE email = 'you@example.com';`
   Log out and back in.

## Deploy to Vercel
1. Push to GitHub and import the repo in Vercel.
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as Environment Variables.
3. `vercel.json` rewrites all routes to `index.html` so page refreshes work.
4. In Supabase, Authentication > URL Configuration: set Site URL to your Vercel URL and add `https://vocabulary-builder-amber.vercel.app/**` to Redirect URLs.

## Migrating from the old Express version
The earlier Node/Express + `db.json` backend is replaced by Supabase. Move it to a `legacy/` folder or a separate branch; do not commit `.env` files.
