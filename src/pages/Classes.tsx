import { useMemo, useState, type FormEvent } from 'react';
import { Building2, GraduationCap, Pencil, Plus, Trash2 } from 'lucide-react';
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
  Select,
  TextInput,
  useToast,
} from '../components/ui';
import { classLabel, errorMessage } from '../lib/utils';
import type { ClassRoom, Department, Student } from '../types';

const YEARS = [1, 2, 3, 4];
const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];

export default function Classes() {
  const { departments, classes, students, faculty, loading, error, reload } = useData();
  const toast = useToast();

  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [deptForm, setDeptForm] = useState({ name: '', code: '' });
  const [deptErrors, setDeptErrors] = useState<Record<string, string>>({});
  const [deptSaving, setDeptSaving] = useState(false);
  const [deptDelete, setDeptDelete] = useState<Department | null>(null);
  const [deptDeleting, setDeptDeleting] = useState(false);

  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassRoom | null>(null);
  const [classForm, setClassForm] = useState({
    department_id: '',
    year: '1',
    semester: '1',
    section: 'A',
    faculty_id: '',
  });
  const [classErrors, setClassErrors] = useState<Record<string, string>>({});
  const [classSaving, setClassSaving] = useState(false);
  const [classDelete, setClassDelete] = useState<ClassRoom | null>(null);
  const [classDeleting, setClassDeleting] = useState(false);

  const studentsInClass = (cls: ClassRoom) =>
    students.filter(
      (student: Student) =>
        student.department_id === cls.department_id &&
        student.year === cls.year &&
        student.semester === cls.semester &&
        student.section === cls.section,
    ).length;

  const sortedClasses = useMemo(
    () =>
      [...classes].sort((a, b) => {
        const deptA = departments.find((d) => d.id === a.department_id)?.code ?? '';
        const deptB = departments.find((d) => d.id === b.department_id)?.code ?? '';
        return deptA.localeCompare(deptB) || a.year - b.year || a.section.localeCompare(b.section);
      }),
    [classes, departments],
  );

  /* ------------------------------ departments ----------------------------- */

  function openAddDept() {
    setEditingDept(null);
    setDeptForm({ name: '', code: '' });
    setDeptErrors({});
    setDeptModalOpen(true);
  }

  function openEditDept(dept: Department) {
    setEditingDept(dept);
    setDeptForm({ name: dept.name, code: dept.code });
    setDeptErrors({});
    setDeptModalOpen(true);
  }

  async function submitDept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors: Record<string, string> = {};
    if (!deptForm.name.trim()) errors.name = 'Department name is required.';
    if (!deptForm.code.trim()) errors.code = 'Short code is required.';
    else if (
      departments.some(
        (dept) => dept.code.toLowerCase() === deptForm.code.trim().toLowerCase() && dept.id !== editingDept?.id,
      )
    )
      errors.code = 'This code is already used by another department.';
    setDeptErrors(errors);
    if (Object.keys(errors).length) return;

    setDeptSaving(true);
    try {
      const payload = { name: deptForm.name.trim(), code: deptForm.code.trim().toUpperCase() };
      if (editingDept) {
        await updateRow<Department>('departments', editingDept.id, payload);
        toast.success('Department updated.');
      } else {
        await insertRow<Department>('departments', payload);
        toast.success('Department created.');
      }
      await reload();
      setDeptModalOpen(false);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save the department.'));
    } finally {
      setDeptSaving(false);
    }
  }

  async function confirmDeptDelete() {
    if (!deptDelete) return;
    if (classes.some((cls) => cls.department_id === deptDelete.id)) {
      toast.error('This department still has classes. Delete its classes first.');
      setDeptDelete(null);
      return;
    }
    setDeptDeleting(true);
    try {
      await deleteRow('departments', deptDelete.id);
      await reload();
      toast.success('Department deleted.');
      setDeptDelete(null);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete the department.'));
    } finally {
      setDeptDeleting(false);
    }
  }

  /* -------------------------------- classes ------------------------------- */

  function openAddClass() {
    setEditingClass(null);
    setClassForm({
      department_id: departments[0]?.id ?? '',
      year: '1',
      semester: '1',
      section: 'A',
      faculty_id: '',
    });
    setClassErrors({});
    setClassModalOpen(true);
  }

  function openEditClass(cls: ClassRoom) {
    setEditingClass(cls);
    setClassForm({
      department_id: cls.department_id,
      year: String(cls.year),
      semester: String(cls.semester),
      section: cls.section,
      faculty_id: cls.faculty_id ?? '',
    });
    setClassErrors({});
    setClassModalOpen(true);
  }

  async function submitClass(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors: Record<string, string> = {};
    if (!classForm.department_id) errors.department_id = 'Select a department.';
    if (!classForm.section.trim()) errors.section = 'Section is required.';
    const duplicate = classes.some(
      (cls) =>
        cls.department_id === classForm.department_id &&
        cls.year === Number(classForm.year) &&
        cls.semester === Number(classForm.semester) &&
        cls.section.toLowerCase() === classForm.section.trim().toLowerCase() &&
        cls.id !== editingClass?.id,
    );
    if (duplicate) errors.section = 'This class already exists for the selected department, year and semester.';
    setClassErrors(errors);
    if (Object.keys(errors).length) return;

    setClassSaving(true);
    try {
      const payload = {
        department_id: classForm.department_id,
        year: Number(classForm.year),
        semester: Number(classForm.semester),
        section: classForm.section.trim().toUpperCase(),
        faculty_id: classForm.faculty_id || null,
      };
      if (editingClass) {
        await updateRow<ClassRoom>('classes', editingClass.id, payload);
        toast.success('Class updated.');
      } else {
        await insertRow<ClassRoom>('classes', payload);
        toast.success('Class created.');
      }
      await reload();
      setClassModalOpen(false);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save the class.'));
    } finally {
      setClassSaving(false);
    }
  }

  async function confirmClassDelete() {
    if (!classDelete) return;
    setClassDeleting(true);
    try {
      await deleteRow('classes', classDelete.id);
      await reload();
      toast.success('Class deleted.');
      setClassDelete(null);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete the class.'));
    } finally {
      setClassDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Classes & Departments" />
        <Card>
          <LoadingBlock label="Loading classes…" />
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-5">
        <PageHeader title="Classes & Departments" />
        <Card>
          <ErrorState message={error} onRetry={() => void reload()} />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Classes & Departments"
        description="Create departments and the classes that faculty mark attendance for."
      />

      <Card
        title="Departments"
        description={`${departments.length} department(s)`}
        action={
          <Button icon={Plus} size="sm" onClick={openAddDept}>
            Add department
          </Button>
        }
        bodyClassName="p-0"
      >
        {departments.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No departments yet"
            description="Add a department such as Computer Science and Engineering."
            action={
              <Button size="sm" icon={Plus} onClick={openAddDept}>
                Add department
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Department</th>
                  <th className="px-4 py-3 font-medium">Classes</th>
                  <th className="px-4 py-3 font-medium">Students</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {departments.map((dept) => (
                  <tr key={dept.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <Badge tone="navy">{dept.code}</Badge>
                    </td>
                    <td className="px-4 py-3 font-medium text-navy-800">{dept.name}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {classes.filter((cls) => cls.department_id === dept.id).length}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {students.filter((student) => student.department_id === dept.id).length}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEditDept(dept)}
                          aria-label={`Edit ${dept.name}`}
                          className="rounded-md p-1.5 text-slate-500 transition hover:bg-navy-50 hover:text-navy-800"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeptDelete(dept)}
                          aria-label={`Delete ${dept.name}`}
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
        )}
      </Card>

      <Card
        title="Classes"
        description={`${classes.length} class(es) available for attendance`}
        action={
          <Button icon={Plus} size="sm" onClick={openAddClass} disabled={departments.length === 0}>
            Add class
          </Button>
        }
        bodyClassName="p-0"
      >
        {classes.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title="No classes yet"
            description="A class combines a department, year, semester and section."
            action={
              <Button size="sm" icon={Plus} onClick={openAddClass} disabled={departments.length === 0}>
                Add class
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Class</th>
                  <th className="px-4 py-3 font-medium">Department</th>
                  <th className="px-4 py-3 font-medium">Assigned Faculty</th>
                  <th className="px-4 py-3 font-medium">Students</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedClasses.map((cls) => {
                  const assigned = faculty.find((member) => member.id === cls.faculty_id);
                  return (
                    <tr key={cls.id} className="transition-colors hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-navy-800">
                        {classLabel(cls, departments)}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {departments.find((dept) => dept.id === cls.department_id)?.name ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {assigned ? assigned.full_name : <span className="text-amber-600">Not assigned</span>}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{studentsInClass(cls)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditClass(cls)}
                            aria-label="Edit class"
                            className="rounded-md p-1.5 text-slate-500 transition hover:bg-navy-50 hover:text-navy-800"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setClassDelete(cls)}
                            aria-label="Delete class"
                            className="rounded-md p-1.5 text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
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

      <Modal
        open={deptModalOpen}
        onClose={() => setDeptModalOpen(false)}
        title={editingDept ? 'Edit department' : 'Add department'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeptModalOpen(false)} disabled={deptSaving}>
              Cancel
            </Button>
            <Button type="submit" form="dept-form" loading={deptSaving}>
              {editingDept ? 'Save changes' : 'Add department'}
            </Button>
          </>
        }
      >
        <form id="dept-form" onSubmit={submitDept} className="space-y-4" noValidate>
          <Field label="Department Name" htmlFor="dept_name" error={deptErrors.name} required>
            <TextInput
              id="dept_name"
              value={deptForm.name}
              onChange={(event) => setDeptForm({ ...deptForm, name: event.target.value })}
              placeholder="Computer Science and Engineering"
            />
          </Field>
          <Field label="Short Code" htmlFor="dept_code" error={deptErrors.code} hint="Used in class labels, e.g. CSE" required>
            <TextInput
              id="dept_code"
              value={deptForm.code}
              onChange={(event) => setDeptForm({ ...deptForm, code: event.target.value })}
              placeholder="CSE"
              maxLength={6}
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={classModalOpen}
        onClose={() => setClassModalOpen(false)}
        title={editingClass ? 'Edit class' : 'Add class'}
        description="Attendance is marked for one class at a time."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setClassModalOpen(false)} disabled={classSaving}>
              Cancel
            </Button>
            <Button type="submit" form="class-form" loading={classSaving}>
              {editingClass ? 'Save changes' : 'Add class'}
            </Button>
          </>
        }
      >
        <form id="class-form" onSubmit={submitClass} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Field label="Department" htmlFor="class_dept" error={classErrors.department_id} required className="sm:col-span-2">
            <Select
              id="class_dept"
              value={classForm.department_id}
              onChange={(event) => setClassForm({ ...classForm, department_id: event.target.value })}
            >
              <option value="">Select department</option>
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Year" htmlFor="class_year" required>
            <Select
              id="class_year"
              value={classForm.year}
              onChange={(event) => setClassForm({ ...classForm, year: event.target.value })}
            >
              {YEARS.map((year) => (
                <option key={year} value={year}>
                  Year {year}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Semester" htmlFor="class_sem" required>
            <Select
              id="class_sem"
              value={classForm.semester}
              onChange={(event) => setClassForm({ ...classForm, semester: event.target.value })}
            >
              {SEMESTERS.map((semester) => (
                <option key={semester} value={semester}>
                  Semester {semester}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Section" htmlFor="class_section" error={classErrors.section} required>
            <TextInput
              id="class_section"
              value={classForm.section}
              onChange={(event) => setClassForm({ ...classForm, section: event.target.value })}
              maxLength={2}
              placeholder="A"
            />
          </Field>
          <Field label="Assigned Faculty" htmlFor="class_faculty" hint="Faculty see only their assigned classes.">
            <Select
              id="class_faculty"
              value={classForm.faculty_id}
              onChange={(event) => setClassForm({ ...classForm, faculty_id: event.target.value })}
            >
              <option value="">Not assigned</option>
              {faculty.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.full_name}
                </option>
              ))}
            </Select>
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deptDelete)}
        title="Delete department"
        message={`Delete ${deptDelete?.name ?? 'this department'}? This cannot be undone.`}
        confirmLabel="Delete department"
        loading={deptDeleting}
        onConfirm={() => void confirmDeptDelete()}
        onCancel={() => setDeptDelete(null)}
      />

      <ConfirmDialog
        open={Boolean(classDelete)}
        title="Delete class"
        message={`Delete ${classDelete ? classLabel(classDelete, departments) : 'this class'}? Attendance records saved for this class will also be removed.`}
        confirmLabel="Delete class"
        loading={classDeleting}
        onConfirm={() => void confirmClassDelete()}
        onCancel={() => setClassDelete(null)}
      />
    </div>
  );
}
