import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarCheck,
  CalendarX,
  Percent,
  UserCog,
  Users,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useData, useScopedClasses } from '../lib/data';
import { listAttendance } from '../lib/db';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingBlock,
  PageHeader,
  ProgressBar,
  StatCard,
} from '../components/ui';
import SimpleBarChart, { type ChartPoint } from '../components/SimpleBarChart';
import { addDays, classLabel, formatDateShort, percent, todayISO } from '../lib/utils';
import type { AttendanceRecord, ClassRoom, Student } from '../types';

const scopeKey = (c: { department_id: string; year: number; semester: number; section: string }) =>
  `${c.department_id}|${c.year}|${c.semester}|${c.section}`;

export default function Dashboard() {
  const { profile } = useAuth();
  const { students, faculty, departments, loading, error, reload } = useData();
  const scopedClasses = useScopedClasses(profile);

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [attendanceLoading, setAttendanceLoading] = useState(true);

  const today = todayISO();
  const from = addDays(today, -29);
  const classIds = useMemo(() => scopedClasses.map((c) => c.id), [scopedClasses]);
  const classIdsKey = classIds.join(',');

  const scopedStudents = useMemo<Student[]>(() => {
    const allowed = new Set(scopedClasses.map(scopeKey));
    return students.filter((student) => allowed.has(scopeKey(student)));
  }, [students, scopedClasses]);

  useEffect(() => {
    let active = true;
    setAttendanceLoading(true);
    listAttendance({ from, to: today })
      .then((rows) => {
        if (!active) return;
        const allowed = new Set(classIdsKey ? classIdsKey.split(',') : []);
        setRecords(rows.filter((row) => allowed.has(row.class_id)));
      })
      .catch(() => {
        if (active) setRecords([]);
      })
      .finally(() => {
        if (active) setAttendanceLoading(false);
      });
    return () => {
      active = false;
    };
  }, [classIdsKey, from, today]);

  const todayRecords = records.filter((row) => row.date === today);
  const presentToday = todayRecords.filter((row) => row.status === 'present').length;
  const absentToday = todayRecords.filter((row) => row.status === 'absent').length;
  const leaveToday = todayRecords.filter((row) => row.status === 'leave').length;

  const totalRecorded = records.length;
  const totalPresent = records.filter((row) => row.status === 'present').length;
  const overall = percent(totalPresent, totalRecorded);

  const chartData = useMemo<ChartPoint[]>(() => {
    const points: ChartPoint[] = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const date = addDays(today, -offset);
      const dayRecords = records.filter((row) => row.date === date);
      const present = dayRecords.filter((row) => row.status === 'present').length;
      points.push({
        label: formatDateShort(date),
        value: percent(present, dayRecords.length),
        hint: `${formatDateShort(date)}: ${present} present of ${dayRecords.length} students`,
      });
    }
    return points;
  }, [records, today]);

  const lowAttendance = useMemo(() => {
    return scopedStudents
      .map((student) => {
        const studentRecords = records.filter((row) => row.student_id === student.id);
        const present = studentRecords.filter((row) => row.status === 'present').length;
        return { student, pct: percent(present, studentRecords.length), total: studentRecords.length };
      })
      .filter((row) => row.total > 0 && row.pct < 75)
      .sort((a, b) => a.pct - b.pct)
      .slice(0, 5);
  }, [scopedStudents, records]);

  if (loading) {
    return (
      <div className="space-y-4">
        <PageHeader title="Dashboard" description="Preparing your attendance overview…" />
        <Card>
          <LoadingBlock label="Loading dashboard data…" />
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <PageHeader title="Dashboard" />
        <Card>
          <ErrorState message={error} onRetry={() => void reload()} />
        </Card>
      </div>
    );
  }

  const classesToShow: ClassRoom[] = scopedClasses.slice(0, 5);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dashboard"
        description={`Welcome back, ${profile?.full_name ?? ''}. Here is the attendance picture for the last 30 days.`}
        actions={
          <Link to="/attendance">
            <Button icon={CalendarCheck}>Mark attendance</Button>
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label="Total Students"
          value={scopedStudents.length}
          hint={profile?.role === 'admin' ? 'Across all classes' : 'In your classes'}
          icon={Users}
          tone="navy"
        />
        {profile?.role === 'admin' ? (
          <StatCard label="Total Faculty" value={faculty.length} hint="Teaching staff" icon={UserCog} tone="info" />
        ) : (
          <StatCard
            label="My Classes"
            value={scopedClasses.length}
            hint="Assigned to you"
            icon={BookOpen}
            tone="info"
          />
        )}
        <StatCard
          label="Present Today"
          value={presentToday}
          hint={todayRecords.length ? `of ${todayRecords.length} marked` : 'Not marked yet'}
          icon={CalendarCheck}
          tone="success"
        />
        <StatCard
          label="Absent Today"
          value={absentToday}
          hint={leaveToday ? `${leaveToday} on leave` : 'No leave today'}
          icon={CalendarX}
          tone="danger"
        />
        <StatCard
          label="Overall Attendance"
          value={`${overall}%`}
          hint={`${totalPresent} of ${totalRecorded} records`}
          icon={Percent}
          tone="warning"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          title="Attendance overview"
          description="Daily present percentage over the last 7 days"
          action={<Badge tone="navy">Last 7 days</Badge>}
        >
          {attendanceLoading ? (
            <LoadingBlock label="Loading chart…" />
          ) : (
            <SimpleBarChart data={chartData} emptyMessage="Mark attendance to see the trend here." />
          )}
        </Card>

        <Card
          title={profile?.role === 'admin' ? 'Classes' : 'My classes'}
          description="Quick access to attendance"
          bodyClassName="p-0"
        >
          {classesToShow.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No classes assigned"
              description={
                profile?.role === 'admin'
                  ? 'Create a class in Classes & Departments to get started.'
                  : 'Ask the administrator to assign classes to your faculty account.'
              }
              action={
                profile?.role === 'admin' ? (
                  <Link to="/classes">
                    <Button size="sm" variant="secondary">
                      Manage classes
                    </Button>
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {classesToShow.map((cls) => {
                const count = scopedStudents.filter((student) => scopeKey(student) === scopeKey(cls)).length;
                return (
                  <li key={cls.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-navy-900">{classLabel(cls, departments)}</p>
                      <p className="text-xs text-slate-500">{count} students</p>
                    </div>
                    <Link
                      to={`/attendance?dept=${cls.department_id}&year=${cls.year}&sem=${cls.semester}&section=${cls.section}`}
                      className="shrink-0 text-xs font-medium text-navy-700 hover:text-navy-900"
                    >
                      Mark
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card
          title="Students below 75%"
          description="Based on the last 30 days of attendance"
          action={
            <Link to="/reports" className="inline-flex items-center gap-1 text-xs font-medium text-navy-700">
              View reports <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          }
        >
          {lowAttendance.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No students below 75%"
              description="Great — every student in scope is above the required attendance."
            />
          ) : (
            <ul className="space-y-3">
              {lowAttendance.map(({ student, pct, total }) => (
                <li key={student.id}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-navy-900">{student.full_name}</p>
                      <p className="text-xs text-slate-500">
                        {student.register_no} · {total} records
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-red-600">{pct}%</span>
                  </div>
                  <div className="mt-1.5">
                    <ProgressBar value={pct} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Today at a glance" description={new Date().toDateString()}>
          {todayRecords.length === 0 ? (
            <EmptyState
              icon={AlertTriangle}
              title="Attendance not marked today"
              description="Start with your first class of the day to keep records up to date."
              action={
                <Link to="/attendance">
                  <Button size="sm">Mark attendance</Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-3 text-sm">
              {[
                { label: 'Present', value: presentToday, className: 'text-emerald-600' },
                { label: 'Absent', value: absentToday, className: 'text-red-600' },
                { label: 'On Leave', value: leaveToday, className: 'text-amber-600' },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between border-b border-slate-100 pb-2 last:border-0 last:pb-0">
                  <span className="text-slate-600">{row.label}</span>
                  <span className={`font-semibold ${row.className}`}>{row.value}</span>
                </div>
              ))}
              <p className="pt-1 text-xs text-slate-500">
                {todayRecords.length} students marked across {new Set(todayRecords.map((r) => r.class_id)).size} class(es).
              </p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
