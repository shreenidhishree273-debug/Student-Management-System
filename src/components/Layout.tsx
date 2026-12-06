import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Building2,
  CalendarCheck,
  GraduationCap,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { isDemoMode } from '../lib/supabase';
import { cn, formatDate, initials, todayISO } from '../lib/utils';
import type { Role } from '../types';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles: Role[];
}

const navItems: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'faculty'] },
  { to: '/students', label: 'Students', icon: Users, roles: ['admin'] },
  { to: '/faculty', label: 'Faculty', icon: UserCog, roles: ['admin'] },
  { to: '/classes', label: 'Classes & Departments', icon: Building2, roles: ['admin'] },
  { to: '/attendance', label: 'Mark Attendance', icon: CalendarCheck, roles: ['admin', 'faculty'] },
  { to: '/history', label: 'Attendance History', icon: History, roles: ['admin', 'faculty'] },
  { to: '/reports', label: 'Reports', icon: BarChart3, roles: ['admin', 'faculty'] },
  { to: '/settings', label: 'Profile & Settings', icon: Settings, roles: ['admin', 'faculty'] },
];

export default function Layout() {
  const { profile, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const role: Role = profile?.role ?? 'faculty';
  const items = navItems.filter((item) => item.roles.includes(role));
  const current = items.find((item) => item.to === location.pathname);

  const sidebar = (
    <div className="flex h-full flex-col bg-navy-900 text-navy-100">
      <div className="flex items-center gap-3 px-5 py-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10">
          <GraduationCap className="h-5 w-5 text-white" />
        </span>
        <div className="leading-tight">
          <p className="text-sm font-semibold text-white">Attendance System</p>
          <p className="text-[11px] text-navy-300">College Management Portal</p>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="ml-auto rounded-md p-1 text-navy-200 hover:bg-white/10 lg:hidden"
          aria-label="Close menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-navy-200 hover:bg-white/10 hover:text-white',
              )
            }
          >
            <item.icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy-600 text-xs font-semibold text-white">
            {initials(profile?.full_name ?? 'U')}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{profile?.full_name}</p>
            <p className="truncate text-[11px] capitalize text-navy-300">{profile?.role}</p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-md p-1.5 text-navy-200 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
        {isDemoMode && (
          <p className="mt-1 rounded-md bg-white/5 px-2 py-1.5 text-[10px] leading-snug text-navy-300">
            Demo mode — data is stored in this browser.
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <aside className="fixed inset-y-0 left-0 hidden w-64 lg:block">{sidebar}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy-900/50" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85%] shadow-xl">{sidebar}</div>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg border border-slate-200 p-2 text-slate-600 lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold text-navy-900">{current?.label ?? 'Dashboard'}</h1>
            <p className="hidden text-[11px] text-slate-500 sm:block">{formatDate(todayISO())}</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden rounded-full border border-navy-200 bg-navy-50 px-3 py-1 text-[11px] font-medium capitalize text-navy-700 sm:inline-flex">
              {profile?.role}
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-navy-800 text-[11px] font-semibold text-white">
              {initials(profile?.full_name ?? 'U')}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
