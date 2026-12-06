export type Role = 'admin' | 'faculty';

export type AttendanceStatus = 'present' | 'absent' | 'leave';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  role: Role;
  department_id: string | null;
  phone: string | null;
}

export interface Department {
  id: string;
  name: string;
  code: string;
}

export interface ClassRoom {
  id: string;
  department_id: string;
  year: number;
  semester: number;
  section: string;
  faculty_id: string | null;
}

export interface Student {
  id: string;
  register_no: string;
  full_name: string;
  department_id: string;
  year: number;
  semester: number;
  section: string;
  email: string;
  phone: string;
}

export interface FacultyMember {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  department_id: string;
  designation: string;
  profile_id: string | null;
}

export interface AttendanceRecord {
  id: string;
  student_id: string;
  class_id: string;
  date: string;
  status: AttendanceStatus;
  marked_by: string | null;
  updated_at: string;
}

export interface AttendanceFilter {
  class_id?: string;
  student_id?: string;
  date?: string;
  from?: string;
  to?: string;
}
