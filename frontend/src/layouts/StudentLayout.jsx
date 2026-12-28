import {
  Bell,
  CalendarRange,
  ChevronDown,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  ShoppingBag,
  ShoppingCart,
  User,
  Utensils,
  UtensilsCrossed,
  Vote,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import Logo from '../components/Logo';
import NotificationBell from '../components/NotificationBell';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

export default function StudentLayout() {
  const { user, logout } = useAuth();
  const { totalCount } = useCart();
  const navigate = useNavigate();
  const [mobileMenu, setMobileMenu] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const isHostel = user?.student_profile?.student_type === 'hostel';

  const navLinks = [
    { to: '/student/home', label: 'Home', icon: Home },
    { to: '/student/explore', label: 'Explore Food', icon: Utensils },
    ...(isHostel ? [{ to: '/student/hostel-mess', label: 'Hostel Mess', icon: UtensilsCrossed }] : []),
    { to: '/student/weekly-menu', label: 'Weekly Menu', icon: CalendarRange },
    { to: '/student/orders', label: 'My Orders', icon: ShoppingBag },
    { to: '/student/voting', label: 'Menu Voting', icon: Vote },
    { to: '/student/feedback', label: 'Feedback', icon: MessageSquare },
  ];

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenu((p) => !p)}
              className="rounded-xl border border-[#E2E8F0] p-2 text-[#0F172A] xl:hidden"
              aria-label="Toggle navigation"
            >
              {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link to="/student/home">
              <Logo size="sm" />
            </Link>
          </div>

          <nav className="hidden xl:flex items-center gap-1">
            {navLinks.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#064E3B] text-white'
                      : 'text-[#475569] hover:bg-[#ECFDF5] hover:text-[#064E3B]'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              to="/student/cart"
              className="relative flex h-10 items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC] transition-colors"
            >
              <ShoppingCart className="h-4 w-4 text-[#064E3B]" />
              <span className="hidden sm:inline text-xs">Cart</span>
              {totalCount > 0 && (
                <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#10B981] px-1.5 text-[11px] font-bold text-white">
                  {totalCount}
                </span>
              )}
            </Link>

            <NotificationBell viewAllPath="/student/notifications" />

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((p) => !p)}
                className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 hover:bg-white transition-colors"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#064E3B] text-xs font-bold text-white">
                  {user?.full_name?.charAt(0) || 'S'}
                </div>
                <span className="hidden md:block text-xs font-semibold text-[#0F172A] max-w-[110px] truncate">
                  {user?.full_name}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 z-50 mt-2 w-56 rounded-2xl border border-[#E2E8F0] bg-white p-2 shadow-xl">
                  <div className="border-b border-[#E2E8F0] px-3 py-2 mb-1">
                    <p className="text-xs font-semibold text-[#0F172A] truncate">{user?.full_name}</p>
                    <p className="text-[11px] text-[#64748B]">
                      {user?.student_profile?.register_number} ·{' '}
                      {isHostel ? 'Hosteller' : 'Day Scholar'}
                    </p>
                  </div>
                  <Link
                    to="/student/profile"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                  >
                    <User className="h-4 w-4 text-[#64748B]" />
                    My Profile
                  </Link>
                  <Link
                    to="/student/notifications"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                  >
                    <Bell className="h-4 w-4 text-[#64748B]" />
                    Notifications
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#DC2626] hover:bg-red-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {mobileMenu && (
          <div className="border-t border-[#E2E8F0] bg-white px-4 py-3 xl:hidden">
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {navLinks.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMobileMenu(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold ${
                      isActive ? 'bg-[#064E3B] text-white' : 'bg-[#F8FAFC] text-[#475569]'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </NavLink>
              ))}
              <NavLink
                to="/student/cart"
                onClick={() => setMobileMenu(false)}
                className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold bg-[#F8FAFC] text-[#475569]"
              >
                <ShoppingCart className="h-4 w-4" />
                <span>My Cart ({totalCount})</span>
              </NavLink>
              <NavLink
                to="/student/notifications"
                onClick={() => setMobileMenu(false)}
                className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold bg-[#F8FAFC] text-[#475569]"
              >
                <Bell className="h-4 w-4" />
                <span>Notifications</span>
              </NavLink>
              <NavLink
                to="/student/profile"
                onClick={() => setMobileMenu(false)}
                className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold bg-[#F8FAFC] text-[#475569]"
              >
                <User className="h-4 w-4" />
                <span>My Profile</span>
              </NavLink>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {user?.student_profile?.account_link_status === 'pending_admin_approval' && (
          <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Your account registration matched an existing campus student record and is awaiting administrator approval before private records and ordering are unlocked.
          </div>
        )}
        <Outlet />
      </main>

      <footer className="border-t border-[#E2E8F0] bg-white px-6 py-4 text-xs text-[#64748B]">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>FoodBite — Smart Canteen &amp; Hostel Mess Management System</span>
          <span>Official Sri Shakthi Campus Dining Portal</span>
        </div>
      </footer>
    </div>
  );
}
