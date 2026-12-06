import { useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2, UserCog } from 'lucide-react';
import { createDemoFacultyUser, deleteRow, insertRow, isDemo, updateRow } from '../lib/db';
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
import type { FacultyMember } from '../types';

interface FacultyForm {
  full_name: string;
  email: string;
  phone: string;
  department_id: string;
  designation: string;
}

const emptyForm: FacultyForm = {
  full_name: '',
  email: '',
  phone: '',
  department_id: '',
  designation: 'Assistant Professor',
};

const DESIGNATIONS = ['Professor', 'Associate Professor', 'Assistant Professor', 'Lecturer', 'Lab Instructor'];

export default function Faculty() {
  const { faculty, departments, classes, loading, error, reload } = useData();
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FacultyMember | null>(null);
  const [form, setForm] = useState<FacultyForm>(emptyForm);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FacultyMember | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return faculty.filter((member) => {
      if (deptFilter && member.department_id !== deptFilter) return false;
      if (!term) return true;
      return (
        member.full_name.toLowerCase().includes(term) ||
        member.email.toLowerCase().includes(term) ||
        member.designation.toLowerCase().includes(term)
      );
    });
  }, [faculty, search, deptFilter]);

  const deptName = (id: string) => departments.find((d) => d.id === id)?.name ?? '—';
  const assignedClasses = (id: string) => classes.filter((cls) => cls.faculty_id === id).length;

  function openAdd() {
    setEditing(null);
    setForm({ ...emptyForm, department_id: departments[0]?.id ?? '' });
    setFormErrors({});
    setModalOpen(true);
  }

  function openEdit(member: FacultyMember) {
    setEditing(member);
    setForm({
      full_name: member.full_name,
      email: member.email,
      phone: member.phone,
      department_id: member.department_id,
      designation: member.designation,
    });
    setFormErrors({});
    setModalOpen(true);
  }

  function validate(): boolean {
    const errors: Record<string, string> = {};
    if (!form.full_name.trim()) errors.full_name = 'Faculty name is required.';
    if (!form.email.trim()) errors.email = 'Email is required.';
    else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) errors.email = 'Enter a valid email address.';
    else if (
      faculty.some(
        (member) => member.email.toLowerCase() === form.email.trim().toLowerCase() && member.id !== editing?.id,
      )
    )
      errors.email = 'A faculty member with this email already exists.';
    if (!form.department_id) errors.department_id = 'Select a department.';
    if (!/^\d{10}$/.test(form.phone.trim())) errors.phone = 'Enter a 10 digit phone number.';
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validate()) return;

    const payload = {
      full_name: form.full_name.trim(),
      email: form.email.trim().toLowerCase(),
      phone: form.phone.trim(),
      department_id: form.department_id,
      designation: form.designation,
      profile_id: editing?.profile_id ?? null,
    };

    setSaving(true);
    try {
      if (editing) {
        await updateRow<FacultyMember>('faculty', editing.id, payload);
        toast.success(`${payload.full_name}'s profile was updated.`);
      } else {
        const created = await insertRow<FacultyMember>('faculty', payload);
        if (isDemo) {
          const user = createDemoFacultyUser({
            full_name: payload.full_name,
            email: payload.email,
            department_id: payload.department_id,
            phone: payload.phone,
          });
          await updateRow<FacultyMember>('faculty', created.id, { profile_id: user.id });
          toast.success(`${payload.full_name} added. Login: ${payload.email} / faculty123`);
        } else {
          toast.success(`${payload.full_name} was added to the faculty list.`);
        }
      }
      await reload();
      setModalOpen(false);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save the faculty member.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteRow('faculty', deleteTarget.id);
      await reload();
      toast.success(`${deleteTarget.full_name} was removed from the faculty list.`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete the faculty member.'));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Faculty Management"
        description="Manage teaching staff accounts and their departments."
        actions={
          <Button icon={Plus} onClick={openAdd}>
            Add faculty
          </Button>
        }
      />

      <Card bodyClassName="p-0">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search faculty by name, email or designation…"
            className="sm:max-w-sm"
          />
          <Select
            value={deptFilter}
            onChange={(event) => setDeptFilter(event.target.value)}
            aria-label="Filter by department"
            className="sm:ml-auto sm:max-w-48"
          >
            <option value="">All departments</option>
            {departments.map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.name}
              </option>
            ))}
          </Select>
        </div>

        {loading ? (
          <LoadingBlock label="Loading faculty…" />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void reload()} />
        ) : faculty.length === 0 ? (
          <EmptyState
            icon={UserCog}
            title="No faculty added yet"
            description="Add faculty members so they can log in and mark attendance."
            action={
              <Button icon={Plus} size="sm" onClick={openAdd}>
                Add faculty
              </Button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={UserCog}
            title="No matching faculty"
            description="Try another search term or choose a different department."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Department</th>
                    <th className="px-4 py-3 font-medium">Designation</th>
                    <th className="px-4 py-3 font-medium">Email</th>
                    <th className="hidden px-4 py-3 font-medium lg:table-cell">Phone</th>
                    <th className="px-4 py-3 font-medium">Classes</th>
                    <th className="px-4 py-3 font-medium">Login</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((member) => (
                    <tr key={member.id} className="transition-colors hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-navy-800">{member.full_name}</td>
                      <td className="px-4 py-3 text-slate-600">{deptName(member.department_id)}</td>
                      <td className="px-4 py-3 text-slate-600">{member.designation}</td>
                      <td className="px-4 py-3 text-slate-600">{member.email}</td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-slate-600 lg:table-cell">{member.phone}</td>
                      <td className="px-4 py-3 text-slate-600">{assignedClasses(member.id)}</td>
                      <td className="px-4 py-3">
                        {member.profile_id ? (
                          <Badge tone="success">Active</Badge>
                        ) : (
                          <Badge tone="warning">Not linked</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(member)}
                            aria-label={`Edit ${member.full_name}`}
                            className="rounded-md p-1.5 text-slate-500 transition hover:bg-navy-50 hover:text-navy-800"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(member)}
                            aria-label={`Delete ${member.full_name}`}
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
            <div className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
              Showing {filtered.length} of {faculty.length} faculty members
            </div>
          </>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit faculty' : 'Add faculty'}
        description={editing ? `Update details for ${editing.full_name}.` : 'Create a faculty record for a teaching staff member.'}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="faculty-form" loading={saving}>
              {editing ? 'Save changes' : 'Add faculty'}
            </Button>
          </>
        }
      >
        <form id="faculty-form" onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Field label="Full Name" htmlFor="faculty_name" error={formErrors.full_name} required>
            <TextInput
              id="faculty_name"
              value={form.full_name}
              onChange={(event) => setForm({ ...form, full_name: event.target.value })}
              placeholder="Dr. Priya Menon"
            />
          </Field>
          <Field label="Email" htmlFor="faculty_email" error={formErrors.email} required>
            <TextInput
              id="faculty_email"
              type="email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              placeholder="faculty@college.edu"
            />
          </Field>
          <Field label="Department" htmlFor="faculty_dept" error={formErrors.department_id} required>
            <Select
              id="faculty_dept"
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
          <Field label="Designation" htmlFor="faculty_designation" required>
            <Select
              id="faculty_designation"
              value={form.designation}
              onChange={(event) => setForm({ ...form, designation: event.target.value })}
            >
              {DESIGNATIONS.map((designation) => (
                <option key={designation} value={designation}>
                  {designation}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Phone Number" htmlFor="faculty_phone" error={formErrors.phone} required>
            <TextInput
              id="faculty_phone"
              inputMode="numeric"
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
              placeholder="9845012345"
              maxLength={10}
            />
          </Field>

          <div className="sm:col-span-2 rounded-lg border border-navy-100 bg-navy-50/60 px-3 py-2.5 text-xs leading-relaxed text-slate-600">
            {isDemo
              ? 'Demo mode creates a login automatically with the password "faculty123".'
              : 'After saving, create the login for this faculty member in Supabase → Authentication → Users with the role "faculty" in their user metadata.'}
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete faculty"
        message={`Remove ${deleteTarget?.full_name ?? 'this faculty member'}? Any classes assigned to them will become unassigned.`}
        confirmLabel="Delete faculty"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
