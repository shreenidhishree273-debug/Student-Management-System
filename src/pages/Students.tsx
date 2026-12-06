import { useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2, Users } from 'lucide-react';
import { deleteRow, insertRow, updateRow } from '../lib/db';
import { useData } from '../lib/data';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  LoadingBlock,
  Modal,
  PageHeader,
  SearchInput,
  Select,
  TextInput,
  useToast,
} from '../components/ui';
import { errorMessage } from '../lib/utils';
import type { Student } from '../types';

interface StudentForm {
  register_no: string;
  full_name: string;
  department_id: string;
  year: string;
  semester: string;
  section: string;
  email: string;
  phone: string;
}

const emptyForm: StudentForm = {
  register_no: '',
  full_name: '',
  department_id: '',
  year: '1',
  semester: '1',
  section: 'A',
  email: '',
  phone: '',
};

const YEARS = [1, 2, 3, 4];
const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];

export default function Students() {
  const { students, departments, loading, error, reload } = useData();
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [sectionFilter, setSectionFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState<StudentForm>(emptyForm);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [deleting, setDeleting] = useState(false);

  const sections = useMemo(
    () => Array.from(new Set(students.map((student) => student.section))).sort(),
    [students],
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return students.filter((student) => {
      if (term && !student.full_name.toLowerCase().includes(term) && !student.register_no.toLowerCase().includes(term))
        return false;
      if (deptFilter && student.department_id !== deptFilter) return false;
      if (yearFilter && String(student.year) !== yearFilter) return false;
      if (sectionFilter && student.section !== sectionFilter) return false;
      return true;
    });
  }, [students, search, deptFilter, yearFilter, sectionFilter]);

  const deptName = (id: string) => departments.find((d) => d.id === id)?.name ?? '—';
  const hasFilters = Boolean(search || deptFilter || yearFilter || sectionFilter);

  function openAdd() {
    setEditing(null);
    setForm({ ...emptyForm, department_id: departments[0]?.id ?? '' });
    setFormErrors({});
    setModalOpen(true);
  }

  function openEdit(student: Student) {
    setEditing(student);
    setForm({
      register_no: student.register_no,
      full_name: student.full_name,
      department_id: student.department_id,
      year: String(student.year),
      semester: String(student.semester),
      section: student.section,
      email: student.email,
      phone: student.phone,
    });
    setFormErrors({});
    setModalOpen(true);
  }

  function validate(): boolean {
    const errors: Record<string, string> = {};
    if (!form.register_no.trim()) errors.register_no = 'Register number is required.';
    else if (
      students.some(
        (student) =>
          student.register_no.toLowerCase() === form.register_no.trim().toLowerCase() && student.id !== editing?.id,
      )
    )
      errors.register_no = 'This register number already exists.';
    if (!form.full_name.trim()) errors.full_name = 'Student name is required.';
    if (!form.department_id) errors.department_id = 'Select a department.';
    if (!form.section.trim()) errors.section = 'Section is required.';
    if (!form.email.trim()) errors.email = 'Email is required.';
    else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) errors.email = 'Enter a valid email address.';
    if (!/^\d{10}$/.test(form.phone.trim())) errors.phone = 'Enter a 10 digit phone number.';
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validate()) return;

    const payload = {
      register_no: form.register_no.trim().toUpperCase(),
      full_name: form.full_name.trim(),
      department_id: form.department_id,
      year: Number(form.year),
      semester: Number(form.semester),
      section: form.section.trim().toUpperCase(),
      email: form.email.trim(),
      phone: form.phone.trim(),
    };

    setSaving(true);
    try {
      if (editing) {
        await updateRow<Student>('students', editing.id, payload);
        toast.success(`${payload.full_name}'s details were updated.`);
      } else {
        await insertRow<Student>('students', payload);
        toast.success(`${payload.full_name} was added to the student list.`);
      }
      await reload();
      setModalOpen(false);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save the student.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteRow('students', deleteTarget.id);
      await reload();
      toast.success(`${deleteTarget.full_name} was removed.`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete the student.'));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Student Management"
        description="Add, update and search student records."
        actions={
          <Button icon={Plus} onClick={openAdd}>
            Add student
          </Button>
        }
      />

      <Card bodyClassName="p-0">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search by name or register number…"
            className="sm:max-w-xs"
          />
          <div className="grid grid-cols-2 gap-2 sm:ml-auto sm:flex sm:items-center">
            <Select value={deptFilter} onChange={(event) => setDeptFilter(event.target.value)} aria-label="Filter by department">
              <option value="">All departments</option>
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.code}
                </option>
              ))}
            </Select>
            <Select value={yearFilter} onChange={(event) => setYearFilter(event.target.value)} aria-label="Filter by year">
              <option value="">All years</option>
              {YEARS.map((year) => (
                <option key={year} value={year}>
                  Year {year}
                </option>
              ))}
            </Select>
            <Select
              value={sectionFilter}
              onChange={(event) => setSectionFilter(event.target.value)}
              aria-label="Filter by section"
            >
              <option value="">All sections</option>
              {sections.map((section) => (
                <option key={section} value={section}>
                  Section {section}
                </option>
              ))}
            </Select>
            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setDeptFilter('');
                  setYearFilter('');
                  setSectionFilter('');
                }}
              >
                Reset
              </Button>
            )}
          </div>
        </div>

        {loading ? (
          <LoadingBlock label="Loading students…" />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void reload()} />
        ) : students.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No students yet"
            description="Add your first student record to start marking attendance."
            action={
              <Button icon={Plus} size="sm" onClick={openAdd}>
                Add student
              </Button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No matching students"
            description="Try a different search term or clear the filters."
            action={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setSearch('');
                  setDeptFilter('');
                  setYearFilter('');
                  setSectionFilter('');
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Register No.</th>
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Department</th>
                    <th className="px-4 py-3 font-medium">Year / Sem</th>
                    <th className="px-4 py-3 font-medium">Section</th>
                    <th className="hidden px-4 py-3 font-medium xl:table-cell">Email</th>
                    <th className="hidden px-4 py-3 font-medium xl:table-cell">Phone</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((student) => (
                    <tr key={student.id} className="transition-colors hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-navy-800">{student.register_no}</td>
                      <td className="px-4 py-3 text-slate-800">{student.full_name}</td>
                      <td className="px-4 py-3 text-slate-600">{deptName(student.department_id)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {student.year} / {student.semester}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{student.section}</td>
                      <td className="hidden px-4 py-3 text-slate-600 xl:table-cell">{student.email}</td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-slate-600 xl:table-cell">{student.phone}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(student)}
                            aria-label={`Edit ${student.full_name}`}
                            className="rounded-md p-1.5 text-slate-500 transition hover:bg-navy-50 hover:text-navy-800"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(student)}
                            aria-label={`Delete ${student.full_name}`}
                            className="rounded-md p-1.5 text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
              <span>
                Showing {filtered.length} of {students.length} students
              </span>
              <Badge tone="navy">75% attendance required</Badge>
            </div>
          </>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit student' : 'Add new student'}
        description={editing ? `Update details for ${editing.full_name}.` : 'Fill in the student details below.'}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="student-form" loading={saving}>
              {editing ? 'Save changes' : 'Add student'}
            </Button>
          </>
        }
      >
        <form id="student-form" onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Field label="Student ID / Register Number" htmlFor="register_no" error={formErrors.register_no} required>
            <TextInput
              id="register_no"
              value={form.register_no}
              onChange={(event) => setForm({ ...form, register_no: event.target.value })}
              placeholder="21CS001"
            />
          </Field>
          <Field label="Student Name" htmlFor="full_name" error={formErrors.full_name} required>
            <TextInput
              id="full_name"
              value={form.full_name}
              onChange={(event) => setForm({ ...form, full_name: event.target.value })}
              placeholder="Aarav Sharma"
            />
          </Field>
          <Field label="Department" htmlFor="department_id" error={formErrors.department_id} required>
            <Select
              id="department_id"
              value={form.department_id}
              onChange={(event) => setForm({ ...form, department_id: event.target.value })}
            >
              <option value="">Select department</option>
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Year" htmlFor="year" required>
              <Select id="year" value={form.year} onChange={(event) => setForm({ ...form, year: event.target.value })}>
                {YEARS.map((year) => (
                  <option key={year} value={year}>
                    Year {year}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Semester" htmlFor="semester" required>
              <Select
                id="semester"
                value={form.semester}
                onChange={(event) => setForm({ ...form, semester: event.target.value })}
              >
                {SEMESTERS.map((semester) => (
                  <option key={semester} value={semester}>
                    Sem {semester}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Section" htmlFor="section" error={formErrors.section} required>
            <TextInput
              id="section"
              value={form.section}
              onChange={(event) => setForm({ ...form, section: event.target.value })}
              placeholder="A"
              maxLength={2}
            />
          </Field>
          <Field label="Email" htmlFor="email" error={formErrors.email} required>
            <TextInput
              id="email"
              type="email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              placeholder="student@college.edu"
            />
          </Field>
          <Field label="Phone Number" htmlFor="phone" error={formErrors.phone} required>
            <TextInput
              id="phone"
              inputMode="numeric"
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
              placeholder="9845012345"
              maxLength={10}
            />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete student"
        message={`Delete ${deleteTarget?.full_name ?? 'this student'}? All attendance records for this student will also be removed. This cannot be undone.`}
        confirmLabel="Delete student"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
