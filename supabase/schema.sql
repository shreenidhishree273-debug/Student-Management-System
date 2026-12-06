-- ============================================================================
--  Student Attendance Management System — Supabase / PostgreSQL schema
--  Run this whole file in: Supabase Dashboard → SQL Editor → New query → Run
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Tables
-- ----------------------------------------------------------------------------

-- Departments -----------------------------------------------------------------
create table if not exists public.departments (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  code       text not null unique,
  created_at timestamptz not null default now()
);

-- Profiles (one row per login account; role decides access) --------------------
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  full_name     text not null,
  email         text not null unique,
  role          text not null default 'faculty' check (role in ('admin', 'faculty')),
  department_id uuid references public.departments (id) on delete set null,
  phone         text,
  created_at    timestamptz not null default now()
);

-- Faculty ----------------------------------------------------------------------
create table if not exists public.faculty (
  id            uuid primary key default gen_random_uuid(),
  full_name     text not null,
  email         text not null unique,
  phone         text not null default '',
  department_id uuid not null references public.departments (id) on delete restrict,
  designation   text not null default 'Assistant Professor',
  profile_id    uuid unique references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);

-- Classes (a department + year + semester + section combination) ---------------
create table if not exists public.classes (
  id            uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments (id) on delete restrict,
  year          int  not null check (year between 1 and 4),
  semester      int  not null check (semester between 1 and 8),
  section       text not null,
  faculty_id    uuid references public.faculty (id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint classes_unique_combination unique (department_id, year, semester, section)
);

-- Students ---------------------------------------------------------------------
create table if not exists public.students (
  id            uuid primary key default gen_random_uuid(),
  register_no   text not null unique,
  full_name     text not null,
  department_id uuid not null references public.departments (id) on delete restrict,
  year          int  not null check (year between 1 and 4),
  semester      int  not null check (semester between 1 and 8),
  section       text not null,
  email         text not null,
  phone         text not null default '',
  created_at    timestamptz not null default now()
);

-- Attendance -------------------------------------------------------------------
-- The unique constraint below is what prevents duplicate attendance entries for
-- the same student, class and date. Saving again updates the existing row.
create table if not exists public.attendance (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  class_id   uuid not null references public.classes (id) on delete cascade,
  date       date not null,
  status     text not null check (status in ('present', 'absent', 'leave')),
  marked_by  uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint attendance_unique_entry unique (student_id, class_id, date)
);

create index if not exists attendance_class_date_idx on public.attendance (class_id, date);
create index if not exists attendance_student_idx    on public.attendance (student_id);
create index if not exists students_class_idx        on public.students (department_id, year, semester, section);

-- ----------------------------------------------------------------------------
-- 2. Helper: is the signed-in user an admin?
-- ----------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin');
$$;

-- ----------------------------------------------------------------------------
-- 3. Automatically create a profile when a login is created
--    Set the role through user metadata: {"role":"admin"} or {"role":"faculty"}
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email,
    case when new.raw_user_meta_data ->> 'role' = 'admin' then 'admin' else 'faculty' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 4. Row Level Security
-- ----------------------------------------------------------------------------
alter table public.departments enable row level security;
alter table public.profiles    enable row level security;
alter table public.faculty     enable row level security;
alter table public.classes     enable row level security;
alter table public.students    enable row level security;
alter table public.attendance  enable row level security;

-- Profiles: read your own row (admins can read everybody), update your own row.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles
  for insert to authenticated
  with check (id = auth.uid() or public.is_admin());

-- Departments: everybody signed in can read, only admins can change.
drop policy if exists departments_select on public.departments;
create policy departments_select on public.departments
  for select to authenticated using (true);

drop policy if exists departments_admin_write on public.departments;
create policy departments_admin_write on public.departments
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Faculty: read for everybody signed in, only admins can change.
drop policy if exists faculty_select on public.faculty;
create policy faculty_select on public.faculty
  for select to authenticated using (true);

drop policy if exists faculty_admin_write on public.faculty;
create policy faculty_admin_write on public.faculty
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Classes: read for everybody signed in, only admins can change.
drop policy if exists classes_select on public.classes;
create policy classes_select on public.classes
  for select to authenticated using (true);

drop policy if exists classes_admin_write on public.classes;
create policy classes_admin_write on public.classes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Students: read for everybody signed in, only admins can change.
drop policy if exists students_select on public.students;
create policy students_select on public.students
  for select to authenticated using (true);

drop policy if exists students_admin_write on public.students;
create policy students_admin_write on public.students
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Attendance: everybody signed in can read.
-- Writing is allowed for admins and for the faculty assigned to that class.
drop policy if exists attendance_select on public.attendance;
create policy attendance_select on public.attendance
  for select to authenticated using (true);

drop policy if exists attendance_insert on public.attendance;
create policy attendance_insert on public.attendance
  for insert to authenticated
  with check (
    public.is_admin()
    or exists (
      select 1
      from public.classes c
      join public.faculty f on f.id = c.faculty_id
      where c.id = attendance.class_id
        and f.profile_id = auth.uid()
    )
  );

drop policy if exists attendance_update on public.attendance;
create policy attendance_update on public.attendance
  for update to authenticated
  using (
    public.is_admin()
    or exists (
      select 1
      from public.classes c
      join public.faculty f on f.id = c.faculty_id
      where c.id = attendance.class_id
        and f.profile_id = auth.uid()
    )
  )
  with check (
    public.is_admin()
    or exists (
      select 1
      from public.classes c
      join public.faculty f on f.id = c.faculty_id
      where c.id = attendance.class_id
        and f.profile_id = auth.uid()
    )
  );

drop policy if exists attendance_delete on public.attendance;
create policy attendance_delete on public.attendance
  for delete to authenticated using (public.is_admin());

-- ----------------------------------------------------------------------------
-- 5. Sample records (safe to re-run — existing rows are skipped)
--    Faculty logins are linked after you create them in Authentication → Users.
-- ----------------------------------------------------------------------------
insert into public.departments (id, name, code) values
  ('11111111-1111-4111-8111-111111111111', 'Computer Science and Engineering', 'CSE'),
  ('22222222-2222-4222-8222-222222222222', 'Information Technology', 'IT'),
  ('33333333-3333-4333-8333-333333333333', 'Electronics and Communication', 'ECE'),
  ('44444444-4444-4444-8444-444444444444', 'Mechanical Engineering', 'MECH')
on conflict (id) do nothing;

insert into public.faculty (id, full_name, email, phone, department_id, designation) values
  ('a1111111-1111-4111-8111-111111111111', 'Dr. Priya Menon', 'priya.menon@college.edu', '9845012302', '11111111-1111-4111-8111-111111111111', 'Assistant Professor'),
  ('a2222222-2222-4222-8222-222222222222', 'Prof. Rajesh Kumar', 'rajesh.kumar@college.edu', '9845012303', '11111111-1111-4111-8111-111111111111', 'Associate Professor'),
  ('a3333333-3333-4333-8333-333333333333', 'Dr. Sneha Iyer', 'sneha.iyer@college.edu', '9845012304', '22222222-2222-4222-8222-222222222222', 'Assistant Professor'),
  ('a4444444-4444-4444-8444-444444444444', 'Prof. Arjun Nair', 'arjun.nair@college.edu', '9845012305', '33333333-3333-4333-8333-333333333333', 'Assistant Professor'),
  ('a5555555-5555-4555-8555-555555555555', 'Prof. Kavita Deshmukh', 'kavita.deshmukh@college.edu', '9845012306', '44444444-4444-4444-8444-444444444444', 'Assistant Professor')
on conflict (id) do nothing;

insert into public.classes (id, department_id, year, semester, section, faculty_id) values
  ('c1111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 3, 5, 'A', 'a1111111-1111-4111-8111-111111111111'),
  ('c2222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', 3, 5, 'B', 'a2222222-2222-4222-8222-222222222222'),
  ('c3333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 2, 3, 'A', 'a2222222-2222-4222-8222-222222222222'),
  ('c4444444-4444-4444-8444-444444444444', '22222222-2222-4222-8222-222222222222', 3, 5, 'A', 'a3333333-3333-4333-8333-333333333333'),
  ('c5555555-5555-4555-8555-555555555555', '33333333-3333-4333-8333-333333333333', 1, 1, 'A', 'a4444444-4444-4444-8444-444444444444'),
  ('c6666666-6666-4666-8666-666666666666', '44444444-4444-4444-8444-444444444444', 2, 3, 'A', 'a5555555-5555-4555-8555-555555555555')
on conflict (id) do nothing;

insert into public.students (id, register_no, full_name, department_id, year, semester, section, email, phone) values
  ('d0000001-0000-4000-8000-000000000001', '21CS001', 'Aarav Sharma',    '11111111-1111-4111-8111-111111111111', 3, 5, 'A', 'aarav.sharma@college.edu',   '9845000001'),
  ('d0000002-0000-4000-8000-000000000002', '21CS002', 'Diya Patel',      '11111111-1111-4111-8111-111111111111', 3, 5, 'A', 'diya.patel@college.edu',     '9845000002'),
  ('d0000003-0000-4000-8000-000000000003', '21CS003', 'Rohan Verma',     '11111111-1111-4111-8111-111111111111', 3, 5, 'A', 'rohan.verma@college.edu',    '9845000003'),
  ('d0000004-0000-4000-8000-000000000004', '21CS004', 'Ananya Gupta',    '11111111-1111-4111-8111-111111111111', 3, 5, 'A', 'ananya.gupta@college.edu',   '9845000004'),
  ('d0000005-0000-4000-8000-000000000005', '21CS021', 'Ishaan Reddy',    '11111111-1111-4111-8111-111111111111', 3, 5, 'B', 'ishaan.reddy@college.edu',   '9845000005'),
  ('d0000006-0000-4000-8000-000000000006', '21CS022', 'Meera Joshi',     '11111111-1111-4111-8111-111111111111', 3, 5, 'B', 'meera.joshi@college.edu',    '9845000006'),
  ('d0000007-0000-4000-8000-000000000007', '21CS023', 'Kabir Singh',     '11111111-1111-4111-8111-111111111111', 3, 5, 'B', 'kabir.singh@college.edu',    '9845000007'),
  ('d0000008-0000-4000-8000-000000000008', '22CS011', 'Aditi Rao',       '11111111-1111-4111-8111-111111111111', 2, 3, 'A', 'aditi.rao@college.edu',      '9845000008'),
  ('d0000009-0000-4000-8000-000000000009', '22CS012', 'Vikram Shetty',   '11111111-1111-4111-8111-111111111111', 2, 3, 'A', 'vikram.shetty@college.edu',  '9845000009'),
  ('d0000010-0000-4000-8000-000000000010', '22CS013', 'Neha Kulkarni',   '11111111-1111-4111-8111-111111111111', 2, 3, 'A', 'neha.kulkarni@college.edu',  '9845000010'),
  ('d0000011-0000-4000-8000-000000000011', '21IT001', 'Sanjay Bhat',     '22222222-2222-4222-8222-222222222222', 3, 5, 'A', 'sanjay.bhat@college.edu',    '9845000011'),
  ('d0000012-0000-4000-8000-000000000012', '21IT002', 'Pooja Nambiar',   '22222222-2222-4222-8222-222222222222', 3, 5, 'A', 'pooja.nambiar@college.edu',  '9845000012'),
  ('d0000013-0000-4000-8000-000000000013', '21IT003', 'Tariq Ahmed',     '22222222-2222-4222-8222-222222222222', 3, 5, 'A', 'tariq.ahmed@college.edu',    '9845000013'),
  ('d0000014-0000-4000-8000-000000000014', '22EC001', 'Lakshmi Pillai',  '33333333-3333-4333-8333-333333333333', 1, 1, 'A', 'lakshmi.pillai@college.edu', '9845000014'),
  ('d0000015-0000-4000-8000-000000000015', '22EC002', 'Dev Malhotra',    '33333333-3333-4333-8333-333333333333', 1, 1, 'A', 'dev.malhotra@college.edu',   '9845000015'),
  ('d0000016-0000-4000-8000-000000000016', '22ME001', 'Harish Pawar',    '44444444-4444-4444-8444-444444444444', 2, 3, 'A', 'harish.pawar@college.edu',   '9845000016'),
  ('d0000017-0000-4000-8000-000000000017', '22ME002', 'Shreya Das',      '44444444-4444-4444-8444-444444444444', 2, 3, 'A', 'shreya.das@college.edu',     '9845000017')
on conflict (id) do nothing;

-- Sample attendance for the last 20 weekdays (optional — delete this block if
-- you prefer to start with an empty history).
insert into public.attendance (student_id, class_id, date, status)
select
  s.id,
  c.id,
  d::date,
  case
    when abs(hashtext(s.id::text || d::text)) % 100 < 74 then 'present'
    when abs(hashtext(s.id::text || d::text)) % 100 < 90 then 'absent'
    else 'leave'
  end
from public.students s
join public.classes c
  on c.department_id = s.department_id
 and c.year = s.year
 and c.semester = s.semester
 and c.section = s.section
cross join generate_series(current_date - interval '27 days', current_date, interval '1 day') as d
where extract(isodow from d) < 6
on conflict (student_id, class_id, date) do nothing;

-- ----------------------------------------------------------------------------
-- 6. After running this file
-- ----------------------------------------------------------------------------
-- a) Authentication → Users → "Add user" → create admin@college.edu with a
--    password, and set its "User Metadata" (raw JSON) to:
--        { "full_name": "Dr. Anitha Rao", "role": "admin" }
-- b) Create priya.menon@college.edu the same way with role "faculty".
-- c) Link that faculty login to the faculty row:
--        update public.faculty
--           set profile_id = (select id from public.profiles where email = 'priya.menon@college.edu')
--         where email = 'priya.menon@college.edu';
-- d) Copy the Project URL and anon key into your .env file.
