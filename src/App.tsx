import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { DataProvider } from './lib/data';
import { ToastProvider, Spinner } from './components/ui';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Students from './pages/Students';
import Faculty from './pages/Faculty';
import Classes from './pages/Classes';
import MarkAttendance from './pages/MarkAttendance';
import History from './pages/History';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import type { Role } from './types';

function FullScreenLoader() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 text-sm text-slate-500">
      <Spinner className="h-6 w-6" />
      Loading your workspace…
    </div>
  );
}

/** Guards every authenticated page and applies role based access. */
function Protected({ roles }: { roles?: Role[] }) {
  const { profile, loading } = useAuth();

  if (loading) return <FullScreenLoader />;
  if (!profile) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(profile.role)) return <Navigate to="/" replace />;

  return (
    <DataProvider>
      <Layout />
    </DataProvider>
  );
}

function LoginRoute() {
  const { profile, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (profile) return <Navigate to="/" replace />;
  return <Login />;
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Routes>
          <Route path="/login" element={<LoginRoute />} />
          <Route element={<Protected />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/attendance" element={<MarkAttendance />} />
            <Route path="/history" element={<History />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
          <Route element={<Protected roles={['admin']} />}>
            <Route path="/students" element={<Students />} />
            <Route path="/faculty" element={<Faculty />} />
            <Route path="/classes" element={<Classes />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ToastProvider>
    </AuthProvider>
  );
}
