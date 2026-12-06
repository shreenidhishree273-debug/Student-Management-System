import { useState, type FormEvent } from 'react';
import { Database, LogOut, RefreshCw, Save, ShieldCheck, UserCircle } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/data';
import { resetDemoData } from '../lib/db';
import { isDemoMode, dbMode } from '../lib/supabase';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Field,
  PageHeader,
  TextInput,
  useToast,
} from '../components/ui';
import { errorMessage, initials } from '../lib/utils';

export default function Settings() {
  const { profile, updateProfile, signOut } = useAuth();
  const { departments, reload } = useData();
  const toast = useToast();

  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [saving, setSaving] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const department = departments.find((dept) => dept.id === profile?.department_id);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!fullName.trim()) {
      toast.error('Your name cannot be empty.');
      return;
    }
    if (phone && !/^\d{10}$/.test(phone.trim())) {
      toast.error('Enter a 10 digit phone number, or leave it blank.');
      return;
    }
    setSaving(true);
    try {
      await updateProfile({ full_name: fullName.trim(), phone: phone.trim() || null });
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(errorMessage(err, 'Could not update your profile.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    setResetting(true);
    try {
      resetDemoData();
      await reload();
      toast.success('Sample data was restored.');
      setResetOpen(false);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not restore sample data.'));
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Profile & Settings" description="Manage your account details and application settings." />

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Your profile" description="This information appears across the application." className="lg:col-span-2">
          <form onSubmit={handleSave} className="space-y-4">
            <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-navy-800 text-sm font-semibold text-white">
                {initials(profile?.full_name ?? 'U')}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-navy-900">{profile?.full_name}</p>
                <p className="truncate text-xs text-slate-500">{profile?.email}</p>
              </div>
              <Badge tone="navy">
                <span className="capitalize">{profile?.role}</span>
              </Badge>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full Name" htmlFor="settings-name" required>
                <TextInput
                  id="settings-name"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder="Your full name"
                />
              </Field>
              <Field label="Phone Number" htmlFor="settings-phone" hint="10 digits, optional">
                <TextInput
                  id="settings-phone"
                  inputMode="numeric"
                  value={phone}
                  maxLength={10}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="9845012345"
                />
              </Field>
              <Field label="Email Address" htmlFor="settings-email" hint="Contact the administrator to change your email.">
                <TextInput id="settings-email" value={profile?.email ?? ''} disabled />
              </Field>
              <Field label="Department" htmlFor="settings-dept">
                <TextInput id="settings-dept" value={department?.name ?? 'Not assigned'} disabled />
              </Field>
            </div>

            <div className="flex justify-end">
              <Button type="submit" icon={Save} loading={saving}>
                Save changes
              </Button>
            </div>
          </form>
        </Card>

        <div className="space-y-5">
          <Card title="Account">
            <ul className="space-y-3 text-sm">
              <li className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-slate-600">
                  <UserCircle className="h-4 w-4 text-slate-400" /> Role
                </span>
                <span className="font-medium capitalize text-navy-900">{profile?.role}</span>
              </li>
              <li className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-slate-600">
                  <ShieldCheck className="h-4 w-4 text-slate-400" /> Access
                </span>
                <span className="text-right text-xs text-slate-600">
                  {profile?.role === 'admin' ? 'Full administration' : 'Assigned classes only'}
                </span>
              </li>
              <li className="border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              </li>
            </ul>
          </Card>

          <Card title="Data source" description="Where records are stored">
            <div className="flex items-start gap-2">
              <Database className="mt-0.5 h-4 w-4 text-slate-400" />
              <div className="text-sm">
                <p className="font-medium text-navy-900">
                  {isDemoMode ? 'Browser storage (Demo Mode)' : 'Supabase (PostgreSQL)'}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  {isDemoMode
                    ? 'Records are saved in this browser with sample data, so the project can be demonstrated without any setup.'
                    : 'All records are stored in your Supabase project using the tables defined in supabase/schema.sql.'}
                </p>
              </div>
            </div>

            {isDemoMode ? (
              <div className="mt-4 space-y-3">
                <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => setResetOpen(true)}>
                  Restore sample data
                </Button>
                <details className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-xs text-slate-600">
                  <summary className="cursor-pointer font-medium text-navy-800">How to connect Supabase</summary>
                  <ol className="mt-2 list-decimal space-y-1 pl-4 leading-relaxed">
                    <li>Create a project at supabase.com.</li>
                    <li>Open the SQL editor and run the contents of supabase/schema.sql.</li>
                    <li>Copy Project URL and anon key into a .env file.</li>
                    <li>Restart the app with npm run dev.</li>
                  </ol>
                </details>
              </div>
            ) : (
              <p className="mt-4 inline-flex rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                Connected to {dbMode === 'supabase' ? 'Supabase' : dbMode}
              </p>
            )}
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={resetOpen}
        title="Restore sample data"
        message="This replaces all demo records in this browser with the original sample students, faculty and attendance. Your own changes will be lost."
        confirmLabel="Restore sample data"
        loading={resetting}
        onConfirm={() => void handleReset()}
        onCancel={() => setResetOpen(false)}
      />
    </div>
  );
}
