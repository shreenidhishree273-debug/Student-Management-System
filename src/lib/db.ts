import { supabase, isDemoMode } from './supabase';
import { todayISO, uid } from './utils';
import type {
  AttendanceFilter,
  AttendanceRecord,
  AttendanceStatus,
  ClassRoom,
  Department,
  FacultyMember,
  Profile,
  Student,
} from '../types';

export const isDemo = isDemoMode;

const TABLES = ['profiles', 'departments', 'classes', 'students', 'faculty', 'attendance'] as const;
export type TableName = (typeof TABLES)[number];

export interface DemoUser extends Profile {
  password: string;
}

interface DemoDB {
  profiles: DemoUser[];
  departments: Department[];
  classes: ClassRoom[];
  students: Student[];
  faculty: FacultyMember[];
  attendance: AttendanceRecord[];
}

const STORAGE_KEY = 'sams.db.v1';
const SESSION_KEY = 'sams.session.v1';

/* ------------------------------------------------------------------ */
/*  Sample data (used only in Demo Mode)                              */
/* ------------------------------------------------------------------ */

function seedDemo(): DemoDB {
  const departments: Department[] = [
    { id: 'dept-cse', name: 'Computer Science and Engineering', code: 'CSE' },
    { id: 'dept-it', name: 'Information Technology', code: 'IT' },
    { id: 'dept-ece', name: 'Electronics and Communication', code: 'ECE' },
    { id: 'dept-mech', name: 'Mechanical Engineering', code: 'MECH' },
  ];

  const profiles: DemoUser[] = [
    {
      id: 'user-admin',
      full_name: 'Dr. Anitha Rao',
      email: 'admin@college.edu',
      role: 'admin',
      department_id: 'dept-cse',
      phone: '9845012301',
      password: 'admin123',
    },
    {
      id: 'user-priya',
      full_name: 'Dr. Priya Menon',
      email: 'priya.menon@college.edu',
      role: 'faculty',
      department_id: 'dept-cse',
      phone: '9845012302',
      password: 'faculty123',
    },
    {
      id: 'user-rajesh',
      full_name: 'Prof. Rajesh Kumar',
      email: 'rajesh.kumar@college.edu',
      role: 'faculty',
      department_id: 'dept-cse',
      phone: '9845012303',
      password: 'faculty123',
    },
  ];

  const faculty: FacultyMember[] = [
    {
      id: 'fac-priya',
      full_name: 'Dr. Priya Menon',
      email: 'priya.menon@college.edu',
      phone: '9845012302',
      department_id: 'dept-cse',
      designation: 'Assistant Professor',
      profile_id: 'user-priya',
    },
    {
      id: 'fac-rajesh',
      full_name: 'Prof. Rajesh Kumar',
      email: 'rajesh.kumar@college.edu',
      phone: '9845012303',
      department_id: 'dept-cse',
      designation: 'Associate Professor',
      profile_id: 'user-rajesh',
    },
    {
      id: 'fac-sneha',
      full_name: 'Dr. Sneha Iyer',
      email: 'sneha.iyer@college.edu',
      phone: '9845012304',
      department_id: 'dept-it',
      designation: 'Assistant Professor',
      profile_id: null,
    },
    {
      id: 'fac-arjun',
      full_name: 'Prof. Arjun Nair',
      email: 'arjun.nair@college.edu',
      phone: '9845012305',
      department_id: 'dept-ece',
      designation: 'Assistant Professor',
      profile_id: null,
    },
    {
      id: 'fac-kavita',
      full_name: 'Prof. Kavita Deshmukh',
      email: 'kavita.deshmukh@college.edu',
      phone: '9845012306',
      department_id: 'dept-mech',
      designation: 'Assistant Professor',
      profile_id: null,
    },
  ];

  const classes: ClassRoom[] = [
    { id: 'cls-1', department_id: 'dept-cse', year: 3, semester: 5, section: 'A', faculty_id: 'fac-priya' },
    { id: 'cls-2', department_id: 'dept-cse', year: 3, semester: 5, section: 'B', faculty_id: 'fac-rajesh' },
    { id: 'cls-3', department_id: 'dept-cse', year: 2, semester: 3, section: 'A', faculty_id: 'fac-rajesh' },
    { id: 'cls-4', department_id: 'dept-it', year: 3, semester: 5, section: 'A', faculty_id: 'fac-sneha' },
    { id: 'cls-5', department_id: 'dept-ece', year: 1, semester: 1, section: 'A', faculty_id: 'fac-arjun' },
    { id: 'cls-6', department_id: 'dept-mech', year: 2, semester: 3, section: 'A', faculty_id: 'fac-kavita' },
  ];

  const rawStudents: Array<[string, string, string, number, number, string]> = [
    ['21CS001', 'Aarav Sharma', 'dept-cse', 3, 5, 'A'],
    ['21CS002', 'Diya Patel', 'dept-cse', 3, 5, 'A'],
    ['21CS003', 'Rohan Verma', 'dept-cse', 3, 5, 'A'],
    ['21CS004', 'Ananya Gupta', 'dept-cse', 3, 5, 'A'],
    ['21CS021', 'Ishaan Reddy', 'dept-cse', 3, 5, 'B'],
    ['21CS022', 'Meera Joshi', 'dept-cse', 3, 5, 'B'],
    ['21CS023', 'Kabir Singh', 'dept-cse', 3, 5, 'B'],
    ['22CS011', 'Aditi Rao', 'dept-cse', 2, 3, 'A'],
    ['22CS012', 'Vikram Shetty', 'dept-cse', 2, 3, 'A'],
    ['22CS013', 'Neha Kulkarni', 'dept-cse', 2, 3, 'A'],
    ['21IT001', 'Sanjay Bhat', 'dept-it', 3, 5, 'A'],
    ['21IT002', 'Pooja Nambiar', 'dept-it', 3, 5, 'A'],
    ['21IT003', 'Tariq Ahmed', 'dept-it', 3, 5, 'A'],
    ['22EC001', 'Lakshmi Pillai', 'dept-ece', 1, 1, 'A'],
    ['22EC002', 'Dev Malhotra', 'dept-ece', 1, 1, 'A'],
    ['22ME001', 'Harish Pawar', 'dept-mech', 2, 3, 'A'],
    ['22ME002', 'Shreya Das', 'dept-mech', 2, 3, 'A'],
  ];

  const students: Student[] = rawStudents.map(([register_no, full_name, department_id, year, semester, section], i) => {
    const handle = full_name.toLowerCase().replace(/[^a-z]+/g, '.');
    return {
      id: `std-${register_no}`,
      register_no,
      full_name,
      department_id,
      year,
      semester,
      section,
      email: `${handle}@college.edu`,
      phone: `98${String(45000000 + i * 137).slice(0, 8)}`,
    };
  });

  // 18 most recent weekdays of attendance history for every class.
  const attendance: AttendanceRecord[] = [];
  const dates: string[] = [];
  const cursor = new Date();
  while (dates.length < 18) {
    const dow = cursor.getDay();
    if (dow !== 0 && dow !== 6) dates.push(todayISO(cursor));
    cursor.setDate(cursor.getDate() - 1);
  }

  dates.forEach((date, dayIndex) => {
    classes.forEach((cls, classIndex) => {
      const classStudents = students.filter(
        (s) =>
          s.department_id === cls.department_id &&
          s.year === cls.year &&
          s.semester === cls.semester &&
          s.section === cls.section,
      );
      classStudents.forEach((student, studentIndex) => {
        const roll = (dayIndex * 37 + classIndex * 19 + studentIndex * 11) % 100;
        const status: AttendanceStatus = roll < 74 ? 'present' : roll < 90 ? 'absent' : 'leave';
        attendance.push({
          id: `att-${date}-${student.id}`,
          student_id: student.id,
          class_id: cls.id,
          date,
          status,
          marked_by: cls.faculty_id,
          updated_at: new Date().toISOString(),
        });
      });
    });
  });

  return { profiles, departments, classes, students, faculty, attendance };
}

/* ------------------------------------------------------------------ */
/*  Demo-mode storage helpers                                         */
/* ------------------------------------------------------------------ */

function readDemo(): DemoDB {
  if (typeof localStorage === 'undefined') return seedDemo();
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      return JSON.parse(raw) as DemoDB;
    } catch {
      /* fall through to reseed */
    }
  }
  const seeded = seedDemo();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
  return seeded;
}

function writeDemo(data: DemoDB): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function resetDemoData(): void {
  const seeded = seedDemo();
  writeDemo(seeded);
}

/* ------------------------------------------------------------------ */
/*  Generic CRUD                                                      */
/* ------------------------------------------------------------------ */

export async function listRows<T>(table: TableName): Promise<T[]> {
  if (supabase) {
    const { data, error } = await supabase.from(table).select('*');
    if (error) throw new Error(error.message);
    return (data ?? []) as T[];
  }
  const data = readDemo();
  return JSON.parse(JSON.stringify(data[table])) as T[];
}

export async function insertRow<T extends { id: string }>(table: TableName, row: Omit<T, 'id'>): Promise<T> {
  if (supabase) {
    const { data, error } = await supabase.from(table).insert(row as never).select().single();
    if (error) throw new Error(error.message);
    return data as T;
  }
  const data = readDemo();
  const created = { ...(row as object), id: uid() } as T;
  (data[table] as unknown as T[]).push(created);
  writeDemo(data);
  return created;
}

export async function updateRow<T extends { id: string }>(
  table: TableName,
  id: string,
  patch: Partial<T>,
): Promise<T> {
  if (supabase) {
    const { data, error } = await supabase.from(table).update(patch as never).eq('id', id).select().single();
    if (error) throw new Error(error.message);
    return data as T;
  }
  const data = readDemo();
  const rows = data[table] as unknown as T[];
  const index = rows.findIndex((row) => row.id === id);
  if (index === -1) throw new Error('Record not found. It may have been deleted.');
  rows[index] = { ...rows[index], ...patch };
  writeDemo(data);
  return rows[index];
}

export async function deleteRow(table: TableName, id: string): Promise<void> {
  if (supabase) {
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) throw new Error(error.message);
    return;
  }
  const data = readDemo();
  (data[table] as unknown as Array<{ id: string }>) = (data[table] as unknown as Array<{ id: string }>).filter(
    (row) => row.id !== id,
  );
  writeDemo(data);
}

/* ------------------------------------------------------------------ */
/*  Attendance specific                                               */
/* ------------------------------------------------------------------ */

export async function listAttendance(filter: AttendanceFilter = {}): Promise<AttendanceRecord[]> {
  if (supabase) {
    let query = supabase.from('attendance').select('*');
    if (filter.class_id) query = query.eq('class_id', filter.class_id);
    if (filter.student_id) query = query.eq('student_id', filter.student_id);
    if (filter.date) query = query.eq('date', filter.date);
    if (filter.from) query = query.gte('date', filter.from);
    if (filter.to) query = query.lte('date', filter.to);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []) as AttendanceRecord[];
  }

  const all = readDemo().attendance;
  return all.filter((row) => {
    if (filter.class_id && row.class_id !== filter.class_id) return false;
    if (filter.student_id && row.student_id !== filter.student_id) return false;
    if (filter.date && row.date !== filter.date) return false;
    if (filter.from && row.date < filter.from) return false;
    if (filter.to && row.date > filter.to) return false;
    return true;
  });
}

export type AttendanceInput = {
  student_id: string;
  class_id: string;
  date: string;
  status: AttendanceStatus;
  marked_by: string | null;
};

/**
 * Saves attendance. The (student_id, class_id, date) triple is unique in the
 * database, so re-saving the same day updates the existing row instead of
 * creating a duplicate.
 */
export async function saveAttendance(rows: AttendanceInput[]): Promise<void> {
  if (!rows.length) return;
  const stamped = rows.map((row) => ({ ...row, updated_at: new Date().toISOString() }));

  if (supabase) {
    const { error } = await supabase
      .from('attendance')
      .upsert(stamped as never, { onConflict: 'student_id,class_id,date' });
    if (error) throw new Error(error.message);
    return;
  }

  const data = readDemo();
  stamped.forEach((row) => {
    const existing = data.attendance.find(
      (a) => a.student_id === row.student_id && a.class_id === row.class_id && a.date === row.date,
    );
    if (existing) {
      existing.status = row.status;
      existing.marked_by = row.marked_by;
      existing.updated_at = row.updated_at;
    } else {
      data.attendance.push({ ...row, id: uid() });
    }
  });
  writeDemo(data);
}

/* ------------------------------------------------------------------ */
/*  Demo authentication helpers                                       */
/* ------------------------------------------------------------------ */

export function findDemoUser(email: string): DemoUser | undefined {
  return readDemo().profiles.find((user) => user.email.toLowerCase() === email.trim().toLowerCase());
}

/** Self-service registration in demo mode. New accounts are always faculty. */
export function createDemoAccount(input: { full_name: string; email: string; password: string }): DemoUser {
  const data = readDemo();
  const email = input.email.trim();
  const exists = data.profiles.some((user) => user.email.toLowerCase() === email.toLowerCase());
  if (exists) throw new Error('An account with this email already exists. Try signing in instead.');
  const user: DemoUser = {
    id: uid(),
    full_name: input.full_name.trim(),
    email,
    role: 'faculty',
    department_id: null,
    phone: null,
    password: input.password,
  };
  data.profiles.push(user);
  writeDemo(data);
  return user;
}

export function createDemoFacultyUser(
  input: { full_name: string; email: string; department_id: string; phone: string },
  password = 'faculty123',
): DemoUser {
  const data = readDemo();
  const exists = data.profiles.some((user) => user.email.toLowerCase() === input.email.toLowerCase());
  if (exists) throw new Error('A login with this email already exists.');
  const user: DemoUser = {
    id: uid(),
    full_name: input.full_name,
    email: input.email,
    role: 'faculty',
    department_id: input.department_id,
    phone: input.phone,
    password,
  };
  data.profiles.push(user);
  writeDemo(data);
  return user;
}

export async function updateDemoUserPassword(userId: string, password: string): Promise<void> {
  const data = readDemo();
  const user = data.profiles.find((u) => u.id === userId);
  if (!user) throw new Error('Account not found.');
  user.password = password;
  writeDemo(data);
}

export function readSession(): Profile | null {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Profile;
  } catch {
    return null;
  }
}

export function writeSession(profile: Profile | null): void {
  if (profile) localStorage.setItem(SESSION_KEY, JSON.stringify(profile));
  else localStorage.removeItem(SESSION_KEY);
}
