import {
  BarChart3,
  Boxes,
  CalendarDays,
  CalendarRange,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileBarChart,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Settings,
  ShoppingBag,
  Trash2,
  TrendingUp,
  Users,
  Utensils,
  Vote,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Logo from '../components/Logo';
import NotificationBell from '../components/NotificationBell';

const NAV_ITEMS = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/food', label: 'Food Management', icon: Utensils },
  { to: '/admin/students', label: 'Student Management', icon: Users },
  { to: '/admin/attendance', label: 'Attendance Management', icon: ClipboardCheck },
  { to: '/admin/weekly-menu', label: 'Weekly Menu Planner', icon: CalendarRange },
  { to: '/admin/orders', label: 'Orders', icon: ShoppingBag },
  { to: '/admin/kitchen', label: 'Kitchen Display', icon: ChefHat },
  { to: '/admin/demand', label: 'Demand Estimation', icon: TrendingUp },
  { to: '/admin/inventory', label: 'Inventory', icon: Boxes },
  { to: '/admin/wastage', label: 'Food Wastage', icon: Trash2 },
  { to: '/admin/voting', label: 'Menu Voting', icon: Vote },
  { to: '/admin/feedback', label: 'Feedback', icon: MessageSquare },
  { to: '/admin/announcements', label: 'Announcements', icon: Megaphone },
  { to: '/admin/reports', label: 'Reports', icon: FileBarChart },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

export default function AdminLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const todayFormatted = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const handleLogout = () => {
    logout();
    navigate('/admin/login');
  };

  const SidebarContent = ({ isMobile = false }) => (
    <div className="flex h-full flex-col bg-white border-r border-[#E2E8F0]">
      <div className="flex h-16 items-center justify-between border-b border-[#E2E8F0] px-4">
        {(!collapsed || isMobile) && <Logo size="sm" />}
        {!isMobile ? (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F8FAFC]"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => isMobile && setMobileOpen(false)}
            title={collapsed && !isMobile ? label : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-[#064E3B] text-white shadow-sm'
                  : 'text-[#475569] hover:bg-[#ECFDF5] hover:text-[#064E3B]'
              }`
            }
          >
            <Icon className="h-4.5 w-4.5 shrink-0" />
            {(!collapsed || isMobile) && <span className="truncate">{label}</span>}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-[#E2E8F0] p-2.5">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-[#DC2626] hover:bg-red-50 transition-colors"
        >
          <LogOut className="h-4.5 w-4.5 shrink-0" />
          {(!collapsed || isMobile) && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFC]">
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-64'
        } sticky top-0 h-screen`}
      >
        <SidebarContent />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-64 max-w-[80vw] h-full">
            <SidebarContent isMobile />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#E2E8F0] bg-white/95 px-4 sm:px-6 backdrop-blur">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-[#E2E8F0] p-2 text-[#0F172A] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#64748B]">
              <CalendarDays className="h-3.5 w-3.5 text-[#064E3B]" />
              <span>{todayFormatted}</span>
            </div>
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-2.5 py-1 text-xs font-semibold text-[#064E3B]">
              <BarChart3 className="h-3.5 w-3.5" />
              FoodBite Admin Console
            </span>
          </div>

          <div className="flex items-center gap-3">
            <NotificationBell viewAllPath="/admin/announcements" />
            <div className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#064E3B] text-xs font-bold text-white">
                {user?.full_name?.charAt(0) || 'A'}
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-xs font-semibold text-[#0F172A] max-w-[140px] truncate">
                  {user?.full_name}
                </p>
                <p className="text-[11px] text-[#64748B]">Administrator</p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>

        <footer className="border-t border-[#E2E8F0] bg-white px-6 py-3 text-xs text-[#64748B] flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>FoodBite — Smart Canteen &amp; Hostel Mess Management System</span>
          <span>Database-Driven Campus Dining Operations</span>
        </footer>
      </div>
    </div>
  );
}
