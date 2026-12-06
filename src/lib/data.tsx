import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { listRows } from './db';
import { errorMessage } from './utils';
import type { ClassRoom, Department, FacultyMember, Profile, Student } from '../types';

interface DataValue {
  departments: Department[];
  classes: ClassRoom[];
  students: Student[];
  faculty: FacultyMember[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

const DataContext = createContext<DataValue | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [faculty, setFaculty] = useState<FacultyMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [deptRows, classRows, studentRows, facultyRows] = await Promise.all([
        listRows<Department>('departments'),
        listRows<ClassRoom>('classes'),
        listRows<Student>('students'),
        listRows<FacultyMember>('faculty'),
      ]);
      setDepartments([...deptRows].sort((a, b) => a.name.localeCompare(b.name)));
      setClasses([...classRows].sort((a, b) => a.year - b.year || a.section.localeCompare(b.section)));
      setStudents([...studentRows].sort((a, b) => a.register_no.localeCompare(b.register_no)));
      setFaculty([...facultyRows].sort((a, b) => a.full_name.localeCompare(b.full_name)));
    } catch (err) {
      setError(errorMessage(err, 'Could not load data from the database.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const value = useMemo<DataValue>(
    () => ({ departments, classes, students, faculty, loading, error, reload }),
    [departments, classes, students, faculty, loading, error, reload],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}

/** The faculty record that belongs to the signed-in user, if any. */
export function useMyFaculty(profile: Profile | null): FacultyMember | null {
  const { faculty } = useData();
  if (!profile) return null;
  return faculty.find((f) => f.profile_id === profile.id || f.email.toLowerCase() === profile.email.toLowerCase()) ?? null;
}

/** Classes a user is allowed to work with: all for admin, assigned only for faculty. */
export function useScopedClasses(profile: Profile | null): ClassRoom[] {
  const { classes } = useData();
  const myFaculty = useMyFaculty(profile);
  return useMemo(() => {
    if (!profile) return [];
    if (profile.role === 'admin') return classes;
    if (!myFaculty) return [];
    return classes.filter((c) => c.faculty_id === myFaculty.id);
  }, [classes, myFaculty, profile]);
}
