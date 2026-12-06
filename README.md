# Student Attendance Management System

A simple, responsive attendance management web application for colleges. Faculty mark daily
attendance for their classes and the administration manages students, faculty, departments and
classes — with clear attendance reports.

Built with **React + TypeScript + Tailwind CSS** and **Supabase** (PostgreSQL + Authentication).

---

## 1. Features

### Admin
- Secure login
- Add, edit and delete student records with search and filters
- Add and manage faculty accounts
- Create and manage departments and classes, and assign a faculty member to each class
- View overall attendance reports for every class, department and month
- Download reports as CSV

### Faculty
- Secure login
- Only see the classes assigned to them
- View the student list of a class
- Mark students **Present / Absent / On Leave**, with "Mark all present"
- Edit attendance for a date that was already recorded
- View daily and monthly attendance reports for their classes

### Dashboard
- Summary cards: Total Students, Total Faculty, Present Today, Absent Today, Overall Attendance
- 7-day attendance overview chart
- Students below 75% attendance list
- "Attendance not marked today" reminder

### Attendance rules
- Attendance is saved per **student + class + date**
- The database has a `unique (student_id, class_id, date)` constraint, so saving the same day
  twice updates the existing record instead of creating duplicates
- Students below **75%** are highlighted in red in the reports

---

## 2. Quick start (no setup needed)

The app runs in **Demo Mode** when no Supabase keys are configured. Demo Mode stores records in the
browser (localStorage) and starts with sample students, faculty, classes and 3 weeks of attendance,
so the project can be demonstrated immediately.

```bash
npm install
npm run dev
```

Open the URL printed in the terminal (usually http://localhost:3000).

### Demo logins

| Role    | Email                       | Password     |
| ------- | --------------------------- | ------------ |
| Admin   | `admin@college.edu`         | `admin123`   |
| Faculty | `priya.menon@college.edu`   | `faculty123` |
| Faculty | `rajesh.kumar@college.edu`  | `faculty123` |

> Demo Mode is for demonstration only. To use a real database, follow section 3.

---

## 3. Connect Supabase (real database + real authentication)

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**, paste the whole of [`supabase/schema.sql`](supabase/schema.sql)
   and click **Run**. This creates the tables, relationships, constraints, row level security
   policies and sample records.
3. Go to **Authentication → Users → Add user** and create the logins:

   | Email                      | Password     | User metadata (raw JSON)                                |
   | -------------------------- | ------------ | ------------------------------------------------------- |
   | `admin@college.edu`        | `admin123`   | `{ "full_name": "Dr. Anitha Rao", "role": "admin" }`     |
   | `priya.menon@college.edu`  | `faculty123` | `{ "full_name": "Dr. Priya Menon", "role": "faculty" }`  |

   A database trigger (`handle_new_user`) creates the matching row in `profiles` with the role from
   the metadata. Use "Auto Confirm User" so you can sign in straight away.

4. Link the faculty login to its faculty record (SQL Editor):

   ```sql
   update public.faculty
      set profile_id = (select id from public.profiles where email = 'priya.menon@college.edu')
    where email = 'priya.menon@college.edu';
   ```

5. Copy `.env.example` to `.env` and fill in the values from **Project Settings → API**:

   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```

6. Restart the dev server. The login page will now say "Connected to Supabase".

Only the **anon** key is used in the browser — never put the service role key in this app. Row
Level Security makes sure a faculty member can only write attendance for classes assigned to them,
and only admins can change students, faculty, departments and classes.

---

## 4. Run it online

### Build

```bash
npm run build     # type-checks and produces the dist/ folder
npm run preview   # preview the production build locally
```

### Deploy to Vercel

1. Push this folder to GitHub.
2. Import the repository at [vercel.com](https://vercel.com).
3. Framework preset: **Vite** — Build command `npm run build`, output directory `dist`.
4. Add the environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (optional; without
   them the deployed app runs in Demo Mode).
5. Deploy. `vercel.json` is already included so page refreshes work with client-side routing.

### Deploy to Netlify

1. Drag the `dist` folder onto [app.netlify.com/drop](https://app.netlify.com/drop), or connect the
   repository with build command `npm run build` and publish directory `dist`.
2. `public/_redirects` is included, so routes such as `/reports` also work when opened directly.

Any static host works, because the built app is a single page application.

---

## 5. Project structure

```
├── index.html
├── src
│   ├── main.tsx                 # React entry point
│   ├── App.tsx                  # Routes + role based route guards
│   ├── index.css                # Tailwind entry
│   ├── types.ts                 # Shared TypeScript types
│   ├── lib
│   │   ├── supabase.ts          # Supabase client + demo mode detection
│   │   ├── db.ts                # Data access layer (Supabase or demo storage)
│   │   ├── auth.tsx             # Authentication context
│   │   ├── data.tsx             # Departments, classes, students, faculty context
│   │   └── utils.ts             # Dates, percentages, CSV export helpers
│   ├── components
│   │   ├── Layout.tsx           # Sidebar + header shell
│   │   ├── ui.tsx               # Buttons, cards, inputs, modal, toast, states
│   │   └── SimpleBarChart.tsx   # Attendance overview chart
│   └── pages
│       ├── Login.tsx
│       ├── Dashboard.tsx
│       ├── Students.tsx
│       ├── Faculty.tsx
│       ├── Classes.tsx          # Departments + classes
│       ├── MarkAttendance.tsx
│       ├── History.tsx
│       ├── Reports.tsx
│       └── Settings.tsx
└── supabase
    └── schema.sql               # Tables, constraints and RLS policies
```

## 6. Database design

| Table         | Purpose                                                        |
| ------------- | -------------------------------------------------------------- |
| `profiles`    | One row per login account, with `role` = `admin` or `faculty`  |
| `departments` | Department name + short code (`CSE`, `IT`, …)                   |
| `faculty`     | Teaching staff, linked to a department and optionally a profile |
| `classes`     | Department + year + semester + section, with assigned faculty   |
| `students`    | Student records, linked to a department                         |
| `attendance`  | Student + class + date + status (`present`/`absent`/`leave`)    |

Relationships use foreign keys, and `attendance` has a unique constraint on
`(student_id, class_id, date)` to prevent duplicate entries.

## 7. Notes

- Change a student's section so that it matches an existing class to make them appear in that
  class' attendance list.
- Deleting a student also deletes their attendance records (cascade).
- In Demo Mode use **Profile & Settings → Restore sample data** to reset the demo.
