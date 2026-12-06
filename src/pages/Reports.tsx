import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, BarChart3, Download, Percent, Users } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useData, useScopedClasses } from '../lib/data';
import { listAttendance } from '../lib/db';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  LoadingBlock,
  PageHeader,
  ProgressBar,
  SearchInput,
  Select,
  StatCard,
  TextInput,
  useToast,
} from '../components/ui';
import { attendanceTone, classLabel, downloadCSV, errorMessage, monthKey, monthLabel, percent, todayISO } from '../lib/utils';
import type { AttendanceRecord } from '../types';

const scopeKey = (c: { department_id: string; year: number; semester: number; section: string }) =>
  `${c.department_id}|${c.year}|${c.semester}|${c.section}`;

const firstOfMonth = () => {
  const now = new Date();
  return todayISO(new Date(now.getFullYear(), now.getMonth(), 1));
};

export default function Reports() {
  const { profile } = useAuth();
  const { students, departments, loading: dataLoading } = useData();
  const scopedClasses = useScopedClasses(profile);
  const toast = useToast();

  const today = todayISO();
  const [deptFilter, setDeptFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState(firstOfMonth());
  const [to, setTo] = useState(today);

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const filteredClasses = useMemo(
    () =>
      scopedClasses.filter(
        (cls) => (!deptFilter || cls.department_id === deptFilter) && (!classFilter || cls.id === classFilter),
      ),
    [scopedClasses, deptFilter, classFilter],
  );
  const filteredClassesKey = filteredClasses.map((cls) => cls.id).join(',');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await listAttendance({ from, to });
      const allowed = new Set(filteredClassesKey ? filteredClassesKey.split(',') : []);
      setRecords(rows.filter((row) => allowed.has(row.class_id)));
    } catch (err) {
      setError(errorMessage(err, 'Could not load attendance data.'));
    } finally {
      setLoading(false);
    }
  }, [from, to, filteredClassesKey]);

  useEffect(() => {
    void load();
  }, [load]);

  const classKeys = useMemo(() => new Set(filteredClasses.map(scopeKey)), [filteredClasses]);
  const scopeStudents = useMemo(
    () => students.filter((student) => classKeys.has(scopeKey(student))),
    [students, classKeys],
  );

  const studentRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return scopeStudents
      .map((student) => {
        const studentRecords = records.filter((row) => row.student_id === student.id);
        const present = studentRecords.filter((row) => row.status === 'present').length;
        const absent = studentRecords.filter((row) => row.status === 'absent').length;
        const leave = studentRecords.filter((row) => row.status === 'leave').length;
        const cls = scopedClasses.find(
          (c) =>
            c.department_id === student.department_id &&
            c.year === student.year &&
            c.semester === student.semester &&
            c.section === student.section,
        );
        return {
          student,
          cls,
          present,
          absent,
          leave,
          total: studentRecords.length,
          pct: percent(present, studentRecords.length),
        };
      })
      .filter((row) => {
        if (!term) return true;
        return (
          row.student.full_name.toLowerCase().includes(term) ||
          row.student.register_no.toLowerCase().includes(term)
        );
      })
      .sort((a, b) => a.pct - b.pct || a.student.register_no.localeCompare(b.student.register_no));
  }, [scopeStudents, records, search, scopedClasses]);

  const monthlyRows = useMemo(() => {
    const buckets = new Map<string, { present: number; absent: number; leave: number; total: number }>();
    records.forEach((row) => {
      const key = monthKey(row.date);
      const bucket = buckets.get(key) ?? { present: 0, absent: 0, leave: 0, total: 0 };
      bucket.total += 1;
      if (row.status === 'present') bucket.present += 1;
      else if (row.status === 'absent') bucket.absent += 1;
      else bucket.leave += 1;
      buckets.set(key, bucket);
    });
    return Array.from(buckets.entries())
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([key, value]) => ({ key, ...value, pct: percent(value.present, value.total) }));
  }, [records]);

  const totalRecords = records.length;
  const totalPresent = records.filter((row) => row.status === 'present').length;
  const overall = percent(totalPresent, totalRecords);
  const belowThreshold = studentRows.filter((row) => row.total > 0 && row.pct < 75).length;
  const workingDays = new Set(records.map((row) => row.date)).size;

  function exportStudents() {
    if (!studentRows.length) {
      toast.error('There is nothing to export for the current filters.');
      return;
    }
    downloadCSV(`attendance-report-${from}-to-${to}.csv`, [
      ['Register No', 'Student Name', 'Class', 'Present', 'Absent', 'On Leave', 'Total', 'Attendance %', 'Status'],
      ...studentRows.map((row) => [
        row.student.register_no,
        row.student.full_name,
        row.cls ? classLabel(row.cls, departments) : '',
        row.present,
        row.absent,
        row.leave,
        row.total,
        row.pct,
        row.total === 0 ? 'No records' : row.pct < 75 ? 'Below 75%' : 'Eligible',
      ]),
    ]);
    toast.success('Student attendance report downloaded.');
  }

  function exportMonthly() {
    if (!monthlyRows.length) {
      toast.error('There is no monthly data to export yet.');
      return;
    }
    downloadCSV(`monthly-summary-${from}-to-${to}.csv`, [
      ['Month', 'Present', 'Absent', 'On Leave', 'Total', 'Attendance %'],
      ...monthlyRows.map((row) => [monthLabel(row.key), row.present, row.absent, row.leave, row.total, row.pct]),
    ]);
    toast.success('Monthly summary downloaded.');
  }

  if (dataLoading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Attendance Reports" />
        <Card>
          <LoadingBlock label="Preparing reports…" />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Attendance Reports"
        description="See attendance percentages per student, per class and per month."
        actions={
          <>
            <Button variant="secondary" icon={Download} onClick={exportMonthly}>
              Monthly CSV
            </Button>
            <Button icon={Download} onClick={exportStudents}>
              Student CSV
            </Button>
          </>
        }
      />

      <Card>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Department" htmlFor="report-dept">
            <Select
              id="report-dept"
              value={deptFilter}
              onChange={(event) => {
                setDeptFilter(event.target.value);
                setClassFilter('');
              }}
            >
              <option value="">All departments</option>
              {departments
                .filter((dept) => scopedClasses.some((cls) => cls.department_id === dept.id))
                .map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Class" htmlFor="report-class">
            <Select id="report-class" value={classFilter} onChange={(event) => setClassFilter(event.target.value)}>
              <option value="">All classes</option>
              {scopedClasses
                .filter((cls) => !deptFilter || cls.department_id === deptFilter)
                .map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {classLabel(cls, departments)}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="From date" htmlFor="report-from">
            <TextInput
              id="report-from"
              type="date"
              value={from}
              max={to}
              onChange={(event) => setFrom(event.target.value || from)}
            />
          </Field>
          <Field label="To date" htmlFor="report-to">
            <TextInput
              id="report-to"
              type="date"
              value={to}
              min={from}
              max={today}
              onChange={(event) => setTo(event.target.value || today)}
            />
          </Field>
          <Field label="Search student" htmlFor="report-search">
            <SearchInput value={search} onChange={setSearch} placeholder="Name or register no…" />
          </Field>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Students in scope" value={scopeStudents.length} icon={Users} tone="navy" />
        <StatCard
          label="Average attendance"
          value={`${overall}%`}
          hint={`${totalPresent} of ${totalRecords} records`}
          icon={Percent}
          tone="success"
        />
        <StatCard
          label="Below 75%"
          value={belowThreshold}
          hint="Students at risk"
          icon={AlertTriangle}
          tone="danger"
        />
        <StatCard label="Working days" value={workingDays} hint="Days with records" icon={BarChart3} tone="info" />
      </div>

      <Card
        title="Monthly attendance summary"
        description="Present, absent and leave counts for each month in the selected range"
        bodyClassName="p-0"
      >
        {loading ? (
          <LoadingBlock label="Loading monthly summary…" />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : monthlyRows.length === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="No monthly data"
            description="Mark attendance to see the monthly summary here."
            action={
              <Link to="/attendance">
                <Button size="sm">Mark attendance</Button>
              </Link>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Month</th>
                  <th className="px-4 py-3 font-medium">Present</th>
                  <th className="px-4 py-3 font-medium">Absent</th>
                  <th className="px-4 py-3 font-medium">On Leave</th>
                  <th className="px-4 py-3 font-medium">Total</th>
                  <th className="px-4 py-3 font-medium">Attendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlyRows.map((row) => (
                  <tr key={row.key}>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-navy-800">{monthLabel(row.key)}</td>
                    <td className="px-4 py-3 text-emerald-700">{row.present}</td>
                    <td className="px-4 py-3 text-red-600">{row.absent}</td>
                    <td className="px-4 py-3 text-amber-600">{row.leave}</td>
                    <td className="px-4 py-3 text-slate-600">{row.total}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="w-10 text-xs font-semibold text-navy-800">{row.pct}%</span>
                        <div className="w-24">
                          <ProgressBar value={row.pct} tone={attendanceTone(row.pct)} />
                        </div>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card
        title="Student-wise attendance"
        description="Students below 75% are highlighted in red"
        action={<Badge tone="danger">75% required</Badge>}
        bodyClassName="p-0"
      >
        {loading ? (
          <LoadingBlock label="Calculating attendance percentages…" />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : studentRows.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No students in the selected range"
            description="Adjust the department or class filters, or add students from the Students page."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Register No.</th>
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Class</th>
                  <th className="px-4 py-3 font-medium">P</th>
                  <th className="px-4 py-3 font-medium">A</th>
                  <th className="px-4 py-3 font-medium">L</th>
                  <th className="px-4 py-3 font-medium">Total</th>
                  <th className="px-4 py-3 font-medium">Attendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {studentRows.map((row) => {
                  const atRisk = row.total > 0 && row.pct < 75;
                  return (
                    <tr key={row.student.id} className={atRisk ? 'bg-red-50/60' : undefined}>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-navy-800">
                        {row.student.register_no}
                      </td>
                      <td className="px-4 py-3 text-slate-800">{row.student.full_name}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {row.cls ? classLabel(row.cls, departments) : '—'}
                      </td>
                      <td className="px-4 py-3 text-emerald-700">{row.present}</td>
                      <td className="px-4 py-3 text-red-600">{row.absent}</td>
                      <td className="px-4 py-3 text-amber-600">{row.leave}</td>
                      <td className="px-4 py-3 text-slate-600">{row.total}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className={`w-10 text-xs font-semibold ${atRisk ? 'text-red-600' : 'text-navy-800'}`}>
                            {row.total === 0 ? '—' : `${row.pct}%`}
                          </span>
                          <div className="w-24">
                            <ProgressBar value={row.pct} tone={attendanceTone(row.pct)} />
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
