import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Download, History as HistoryIcon, Pencil } from 'lucide-react';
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
  SearchInput,
  Select,
  StatusBadge,
  TextInput,
  useToast,
} from '../components/ui';
import { addDays, classLabel, downloadCSV, errorMessage, formatDate, todayISO } from '../lib/utils';
import type { AttendanceRecord } from '../types';

export default function History() {
  const { profile } = useAuth();
  const { students, departments } = useData();
  const scopedClasses = useScopedClasses(profile);
  const toast = useToast();

  const today = todayISO();
  const [classId, setClassId] = useState('');
  const [from, setFrom] = useState(addDays(today, -6));
  const [to, setTo] = useState(today);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const scopedIds = useMemo(() => scopedClasses.map((cls) => cls.id), [scopedClasses]);
  const scopedIdsKey = scopedIds.join(',');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await listAttendance({ class_id: classId || undefined, from, to });
      const allowed = new Set(scopedIdsKey ? scopedIdsKey.split(',') : []);
      setRecords(rows.filter((row) => allowed.has(row.class_id)));
    } catch (err) {
      setError(errorMessage(err, 'Could not load attendance history.'));
    } finally {
      setLoading(false);
    }
  }, [classId, from, to, scopedIdsKey]);

  useEffect(() => {
    void load();
  }, [load]);

  const studentById = useMemo(() => new Map(students.map((student) => [student.id, student])), [students]);
  const classById = useMemo(() => new Map(scopedClasses.map((cls) => [cls.id, cls])), [scopedClasses]);

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return records
      .map((record) => ({
        record,
        student: studentById.get(record.student_id),
        cls: classById.get(record.class_id),
      }))
      .filter(({ record, student }) => {
        if (statusFilter && record.status !== statusFilter) return false;
        if (!term) return true;
        if (!student) return false;
        return student.full_name.toLowerCase().includes(term) || student.register_no.toLowerCase().includes(term);
      })
      .sort((a, b) => {
        if (a.record.date !== b.record.date) return a.record.date < b.record.date ? 1 : -1;
        return (a.student?.register_no ?? '').localeCompare(b.student?.register_no ?? '');
      });
  }, [records, studentById, classById, statusFilter, search]);

  const summary = useMemo(
    () => ({
      present: records.filter((row) => row.status === 'present').length,
      absent: records.filter((row) => row.status === 'absent').length,
      leave: records.filter((row) => row.status === 'leave').length,
      days: new Set(records.map((row) => row.date)).size,
    }),
    [records],
  );

  function handleExport() {
    if (!rows.length) {
      toast.error('There is nothing to export for the current filters.');
      return;
    }
    downloadCSV(`attendance-history-${from}-to-${to}.csv`, [
      ['Date', 'Register No', 'Student Name', 'Class', 'Status'],
      ...rows.map(({ record, student, cls }) => [
        record.date,
        student?.register_no ?? '',
        student?.full_name ?? 'Unknown student',
        cls ? classLabel(cls, departments) : '',
        record.status,
      ]),
    ]);
    toast.success('CSV file downloaded.');
  }

  const invalidRange = from > to;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Attendance History"
        description="Review saved attendance records and correct mistakes when needed."
        actions={
          <Button variant="secondary" icon={Download} onClick={handleExport}>
            Export CSV
          </Button>
        }
      />

      <Card>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Class" htmlFor="history-class">
            <Select id="history-class" value={classId} onChange={(event) => setClassId(event.target.value)}>
              <option value="">All my classes</option>
              {scopedClasses.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {classLabel(cls, departments)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="From date" htmlFor="history-from">
            <TextInput
              id="history-from"
              type="date"
              value={from}
              max={to}
              onChange={(event) => setFrom(event.target.value || today)}
            />
          </Field>
          <Field label="To date" htmlFor="history-to">
            <TextInput
              id="history-to"
              type="date"
              value={to}
              min={from}
              max={today}
              onChange={(event) => setTo(event.target.value || today)}
            />
          </Field>
          <Field label="Status" htmlFor="history-status">
            <Select
              id="history-status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="">All statuses</option>
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="leave">On Leave</option>
            </Select>
          </Field>
          <Field label="Search student" htmlFor="history-search">
            <SearchInput value={search} onChange={setSearch} placeholder="Name or register no…" />
          </Field>
        </div>
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="navy">
          {rows.length} record{rows.length === 1 ? '' : 's'}
        </Badge>
        <Badge tone="success">Present {summary.present}</Badge>
        <Badge tone="danger">Absent {summary.absent}</Badge>
        <Badge tone="warning">Leave {summary.leave}</Badge>
        <Badge>{summary.days} day(s)</Badge>
      </div>

      <Card bodyClassName="p-0">
        {invalidRange ? (
          <EmptyState
            icon={CalendarDays}
            title="Invalid date range"
            description="The From date must be on or before the To date."
          />
        ) : loading ? (
          <LoadingBlock label="Loading attendance records…" />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={HistoryIcon}
            title="No attendance records found"
            description="Try a wider date range, a different class, or mark attendance for a class first."
            action={
              <Link to="/attendance">
                <Button size="sm">Mark attendance</Button>
              </Link>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Register No.</th>
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Class</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.slice(0, 500).map(({ record, student, cls }) => (
                  <tr key={record.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDate(record.date)}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-navy-800">
                      {student?.register_no ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-800">{student?.full_name ?? 'Unknown student'}</td>
                    <td className="px-4 py-3 text-slate-600">{cls ? classLabel(cls, departments) : '—'}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={record.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {cls && (
                        <Link
                          to={`/attendance?dept=${cls.department_id}&year=${cls.year}&sem=${cls.semester}&section=${cls.section}&date=${record.date}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-navy-700 hover:text-navy-900"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length > 500 && (
              <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
                Showing the first 500 records. Narrow the filters to see more, or export the CSV for the full list.
              </p>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
