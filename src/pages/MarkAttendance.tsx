import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarCheck, CheckCircle2, ChevronRight, Info, Save, Users, XCircle } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useData, useScopedClasses } from '../lib/data';
import { listAttendance, saveAttendance } from '../lib/db';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  LoadingBlock,
  PageHeader,
  Select,
  TextInput,
  useToast,
} from '../components/ui';
import { classLabel, cn, errorMessage, initials, percent, todayISO } from '../lib/utils';
import type { AttendanceStatus } from '../types';

const statusMeta: Record<AttendanceStatus, { label: string; icon: typeof CheckCircle2; active: string }> = {
  present: {
    label: 'Present',
    icon: CheckCircle2,
    active: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  absent: { label: 'Absent', icon: XCircle, active: 'border-red-200 bg-red-50 text-red-700' },
  leave: { label: 'Leave', icon: CalendarCheck, active: 'border-amber-200 bg-amber-50 text-amber-700' },
};

export default function MarkAttendance() {
  const { profile } = useAuth();
  const { students, departments, loading, classes } = useData();
  const availableClasses = useScopedClasses(profile);
  const toast = useToast();
  const [params] = useSearchParams();

  const [deptId, setDeptId] = useState(params.get('dept') ?? '');
  const [year, setYear] = useState(params.get('year') ?? '');
  const [semester, setSemester] = useState(params.get('sem') ?? '');
  const [section, setSection] = useState(params.get('section') ?? '');
  const [date, setDate] = useState(params.get('date') ?? todayISO());

  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [existing, setExisting] = useState(false);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [saving, setSaving] = useState(false);

  const availableKey = availableClasses.map((cls) => cls.id).join(',');

  // Pick sensible defaults the first time classes are available.
  useEffect(() => {
    if (!availableClasses.length) return;
    const stillValid = availableClasses.some(
      (cls) =>
        cls.department_id === deptId &&
        String(cls.year) === year &&
        String(cls.semester) === semester &&
        cls.section === section,
    );
    if (stillValid) return;
    const first = availableClasses[0];
    setDeptId(first.department_id);
    setYear(String(first.year));
    setSemester(String(first.semester));
    setSection(first.section);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableKey]);

  const deptOptions = useMemo(
    () => departments.filter((dept) => availableClasses.some((cls) => cls.department_id === dept.id)),
    [departments, availableClasses],
  );
  const yearOptions = useMemo(
    () =>
      Array.from(new Set(availableClasses.filter((cls) => cls.department_id === deptId).map((cls) => cls.year))).sort(
        (a, b) => a - b,
      ),
    [availableClasses, deptId],
  );
  const semesterOptions = useMemo(
    () =>
      Array.from(
        new Set(
          availableClasses
            .filter((cls) => cls.department_id === deptId && String(cls.year) === year)
            .map((cls) => cls.semester),
        ),
      ).sort((a, b) => a - b),
    [availableClasses, deptId, year],
  );
  const sectionOptions = useMemo(
    () =>
      Array.from(
        new Set(
          availableClasses
            .filter(
              (cls) => cls.department_id === deptId && String(cls.year) === year && String(cls.semester) === semester,
            )
            .map((cls) => cls.section),
        ),
      ).sort(),
    [availableClasses, deptId, year, semester],
  );

  const selectedClass = availableClasses.find(
    (cls) =>
      cls.department_id === deptId &&
      String(cls.year) === year &&
      String(cls.semester) === semester &&
      cls.section === section,
  );

  const classStudents = useMemo(() => {
    if (!selectedClass) return [];
    return students.filter(
      (student) =>
        student.department_id === selectedClass.department_id &&
        student.year === selectedClass.year &&
        student.semester === selectedClass.semester &&
        student.section === selectedClass.section,
    );
  }, [students, selectedClass]);

  const studentIdsKey = classStudents.map((student) => student.id).join(',');
  const classKey = selectedClass?.id ?? '';

  useEffect(() => {
    if (!classKey || !studentIdsKey) {
      setStatuses({});
      setExisting(false);
      return;
    }
    let active = true;
    setLoadingRecords(true);
    listAttendance({ class_id: classKey, date })
      .then((rows) => {
        if (!active) return;
        const next: Record<string, AttendanceStatus> = {};
        classStudents.forEach((student) => {
          next[student.id] = 'present';
        });
        rows.forEach((row) => {
          next[row.student_id] = row.status;
        });
        setStatuses(next);
        setExisting(rows.length > 0);
      })
      .catch((err) => {
        if (active) {
          toast.error(errorMessage(err, 'Could not load attendance for this date.'));
          setStatuses({});
          setExisting(false);
        }
      })
      .finally(() => {
        if (active) setLoadingRecords(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classKey, date, studentIdsKey]);

  const counts = useMemo(() => {
    const values = classStudents.map((student) => statuses[student.id] ?? 'present');
    return {
      present: values.filter((value) => value === 'present').length,
      absent: values.filter((value) => value === 'absent').length,
      leave: values.filter((value) => value === 'leave').length,
      total: values.length,
    };
  }, [classStudents, statuses]);

  function setStatus(studentId: string, status: AttendanceStatus) {
    setStatuses((prev) => ({ ...prev, [studentId]: status }));
  }

  function markAllPresent() {
    const next: Record<string, AttendanceStatus> = {};
    classStudents.forEach((student) => {
      next[student.id] = 'present';
    });
    setStatuses(next);
    toast.info('All students marked present. Remember to save.');
  }

  async function handleSave() {
    if (!selectedClass) return;
    if (date > todayISO()) {
      toast.error('Attendance cannot be marked for a future date.');
      return;
    }
    setSaving(true);
    try {
      await saveAttendance(
        classStudents.map((student) => ({
          student_id: student.id,
          class_id: selectedClass.id,
          date,
          status: statuses[student.id] ?? 'present',
          marked_by: profile?.id ?? null,
        })),
      );
      setExisting(true);
      toast.success(
        existing
          ? `Attendance updated for ${classLabel(selectedClass, departments)}.`
          : `Attendance saved for ${classLabel(selectedClass, departments)}.`,
      );
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save attendance. Please try again.'));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Mark Attendance" />
        <Card>
          <LoadingBlock label="Loading classes…" />
        </Card>
      </div>
    );
  }

  if (!classes.length || !availableClasses.length) {
    return (
      <div className="space-y-5">
        <PageHeader title="Mark Attendance" description="Choose a class and mark attendance for the day." />
        <Card>
          <EmptyState
            icon={Users}
            title="No classes available"
            description={
              profile?.role === 'admin'
                ? 'Create departments and classes first, then assign students to them.'
                : 'No class has been assigned to your faculty account yet. Please contact the administrator.'
            }
            action={
              profile?.role === 'admin' ? (
                <Link to="/classes">
                  <Button size="sm">Manage classes</Button>
                </Link>
              ) : undefined
            }
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Mark Attendance"
        description="Select the class and date, then mark each student."
        actions={
          <Link to="/history">
            <Button variant="secondary" size="sm" icon={ChevronRight}>
              View history
            </Button>
          </Link>
        }
      />

      <Card title="Class & date" description="Attendance is stored against the selected class and date.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Department" htmlFor="dept">
            <Select
              id="dept"
              value={deptId}
              onChange={(event) => {
                setDeptId(event.target.value);
                setYear('');
                setSemester('');
                setSection('');
              }}
            >
              {deptOptions.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Year" htmlFor="year">
            <Select
              id="year"
              value={year}
              onChange={(event) => {
                setYear(event.target.value);
                setSemester('');
                setSection('');
              }}
            >
              <option value="">Select year</option>
              {yearOptions.map((value) => (
                <option key={value} value={value}>
                  Year {value}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Semester" htmlFor="semester">
            <Select
              id="semester"
              value={semester}
              onChange={(event) => {
                setSemester(event.target.value);
                setSection('');
              }}
            >
              <option value="">Select semester</option>
              {semesterOptions.map((value) => (
                <option key={value} value={value}>
                  Semester {value}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Section" htmlFor="section">
            <Select id="section" value={section} onChange={(event) => setSection(event.target.value)}>
              <option value="">Select section</option>
              {sectionOptions.map((value) => (
                <option key={value} value={value}>
                  Section {value}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Date" htmlFor="date">
            <TextInput
              id="date"
              type="date"
              value={date}
              max={todayISO()}
              onChange={(event) => setDate(event.target.value || todayISO())}
            />
          </Field>
        </div>
      </Card>

      {!selectedClass ? (
        <Card>
          <EmptyState
            icon={Info}
            title="No class matches this selection"
            description="Choose a department, year, semester and section combination that exists in Classes & Departments."
          />
        </Card>
      ) : classStudents.length === 0 ? (
        <Card>
          <EmptyState
            icon={Users}
            title="No students in this class"
            description={`There are no students in ${classLabel(selectedClass, departments)}. Add students from the Students page.`}
            action={
              profile?.role === 'admin' ? (
                <Link to="/students">
                  <Button size="sm">Add students</Button>
                </Link>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <Card bodyClassName="p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-navy-900">{classLabel(selectedClass, departments)}</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {classStudents.length} students · {date}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {existing && <Badge tone="warning">Already recorded — editing</Badge>}
              <Button size="sm" variant="secondary" onClick={markAllPresent}>
                Mark all present
              </Button>
            </div>
          </div>

          {existing && (
            <div className="flex items-start gap-2 border-b border-amber-100 bg-amber-50/70 px-5 py-2.5 text-xs text-amber-800">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Attendance for this class on {date} has already been saved. Changing the status and saving will update
              the existing records instead of creating duplicates.
            </div>
          )}

          {loadingRecords ? (
            <LoadingBlock label="Loading saved attendance…" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {classStudents.map((student) => {
                const current = statuses[student.id] ?? 'present';
                return (
                  <li
                    key={student.id}
                    className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-slate-50/60 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy-50 text-[11px] font-semibold text-navy-700">
                        {initials(student.full_name)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-navy-900">{student.full_name}</p>
                        <p className="text-xs text-slate-500">{student.register_no}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 sm:shrink-0">
                      {(Object.keys(statusMeta) as AttendanceStatus[]).map((status) => {
                        const meta = statusMeta[status];
                        const isActive = current === status;
                        return (
                          <button
                            key={status}
                            type="button"
                            onClick={() => setStatus(student.id, status)}
                            aria-pressed={isActive}
                            className={cn(
                              'inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors sm:flex-none sm:px-3',
                              isActive
                                ? meta.active
                                : 'border-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-700',
                            )}
                          >
                            <meta.icon className="h-3.5 w-3.5" />
                            {meta.label}
                          </button>
                        );
                      })}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <span className="text-emerald-700">Present: {counts.present}</span>
              <span className="text-red-600">Absent: {counts.absent}</span>
              <span className="text-amber-600">Leave: {counts.leave}</span>
              <span className="text-slate-500">
                {percent(counts.present, counts.total)}% present
              </span>
            </div>
            <Button icon={Save} onClick={() => void handleSave()} loading={saving}>
              {existing ? 'Update attendance' : 'Save attendance'}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
