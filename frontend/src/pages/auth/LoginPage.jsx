import { Eye, EyeOff, Heart, Lock, Mail, ShieldCheck, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import Logo from '../../components/Logo';
import { useAuth } from '../../context/AuthContext';
import { normalizeAndValidateStudentEmail } from '../../utils/emailValidation';

const OUTFIT_FONT = "'Outfit', system-ui, -apple-system, sans-serif";
const FRAUNCES_FONT = "'Fraunces', Georgia, 'Times New Roman', serif";
const SCRIPT_FONT = "'Dancing Script', 'Brush Script MT', cursive";

export default function LoginPage({ defaultPortal = 'student' }) {
  const [portal, setPortal] = useState(defaultPortal);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();

  const handlePortalSwitch = (nextPortal) => {
    setPortal(nextPortal);
    setErrorMsg('');
    navigate(nextPortal === 'admin' ? '/admin/login' : '/login', { replace: true });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMsg('Please enter both your email address and password.');
      return;
    }

    let finalEmail = trimmedEmail.toLowerCase();
    // Apply @srishakthi.ac.in restriction strictly to student login (never admin)
    if (portal === 'student') {
      const check = normalizeAndValidateStudentEmail(trimmedEmail);
      if (!check.valid) {
        setErrorMsg(check.error);
        return;
      }
      finalEmail = check.normalized;
    }

    setSubmitting(true);
    try {
      const user = await login(finalEmail, password, portal, rememberMe);
      toast.success(`Welcome back, ${user.full_name}`);
      navigate(user.role === 'admin' ? '/admin/dashboard' : '/student/home');
    } catch (err) {
      const detail = err.response?.data?.detail || 'Login failed. Please check your credentials.';
      setErrorMsg(detail);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-white"
      style={{ fontFamily: OUTFIT_FONT }}
    >
      {/* Left Side: South Indian food photograph + dark green overlay */}
      <div className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[#064E3B] p-12 text-white">
        <img
          src="/images/breakfast-thali.png"
          alt="Traditional South Indian Campus Feast"
          className="absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#022C22] via-[#064E3B]/75 to-[#064E3B]/55" />

        <div className="relative z-10">
          <Logo light size="lg" loginBrand />
        </div>

        <div className="relative z-10 my-auto max-w-xl py-8 space-y-4">
          <h1
            className="text-3xl lg:text-[40px] xl:text-[46px] font-bold leading-[1.18] tracking-tight text-white"
            style={{ fontFamily: FRAUNCES_FONT, fontWeight: 700 }}
          >
            Smart Canteen &amp; Hostel
            <br />
            Mess Management System
          </h1>
          <p
            className="inline-flex items-center gap-2.5 text-[28px] xl:text-[32px] font-semibold text-[#FEF3C7]"
            style={{ fontFamily: SCRIPT_FONT, fontWeight: 600 }}
          >
            <span>Served with Love</span>
            <Heart className="h-5 w-5 fill-[#FEF3C7] text-[#FEF3C7]" />
          </p>
        </div>

        <div className="relative z-10 max-w-lg">
          <div className="grid grid-cols-3 gap-4 pt-5 border-t border-white/15">
            <div>
              <p
                className="text-[18px] xl:text-[20px] font-semibold text-white"
                style={{ fontFamily: OUTFIT_FONT, fontWeight: 600 }}
              >
                Zero Queue
              </p>
              <p className="text-[13px] font-normal text-emerald-100/75">Slot-based token pickup</p>
            </div>
            <div>
              <p
                className="text-[18px] xl:text-[20px] font-semibold text-white"
                style={{ fontFamily: OUTFIT_FONT, fontWeight: 600 }}
              >
                Rule Engine
              </p>
              <p className="text-[13px] font-normal text-emerald-100/75">Accurate prep estimates</p>
            </div>
            <div>
              <p
                className="text-[18px] xl:text-[20px] font-semibold text-white"
                style={{ fontFamily: OUTFIT_FONT, fontWeight: 600 }}
              >
                Fresh Menus
              </p>
              <p className="text-[13px] font-normal text-emerald-100/75">Dynamic weekly rotation</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Side: Clean White Authentication Panel */}
      <div className="flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-16 bg-white">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Logo size="md" loginBrand />
          </div>

          <div className="mb-6">
            <h2
              className="text-[26px] sm:text-[30px] font-bold leading-tight text-[#0F172A]"
              style={{ fontFamily: OUTFIT_FONT, fontWeight: 700 }}
            >
              {portal === 'admin' ? 'Administrator Sign In' : 'Student Portal Sign In'}
            </h2>
            <p className="mt-1.5 text-[14px] sm:text-[15px] font-normal text-[#64748B]">
              {portal === 'admin'
                ? 'Authorized canteen managers and kitchen administrators only.'
                : 'Sign in with your official @srishakthi.ac.in college email address.'}
            </p>
          </div>

          {/* Portal Selector */}
          <div className="mb-6 grid grid-cols-2 gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-1.5">
            <button
              type="button"
              onClick={() => handlePortalSwitch('student')}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-[14px] font-semibold transition-all ${
                portal === 'student'
                  ? 'bg-[#064E3B] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <UserCheck className="h-4 w-4" />
              Student Login
            </button>
            <button
              type="button"
              onClick={() => handlePortalSwitch('admin')}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-[14px] font-semibold transition-all ${
                portal === 'admin'
                  ? 'bg-[#064E3B] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              Admin Login
            </button>
          </div>

          {errorMsg && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[14px] font-medium text-[#DC2626]">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[14px] font-medium text-[#0F172A]">
                {portal === 'admin' ? 'Administrator Email Address' : 'Official College Email Address'}
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    portal === 'admin' ? 'Enter administrator email' : 'student@srishakthi.ac.in'
                  }
                  className="input-field pl-10 text-[15px] font-normal"
                  autoComplete="email"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[14px] font-medium text-[#0F172A]">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="input-field pl-10 pr-10 text-[15px] font-normal"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-3 rounded-lg p-1 text-[#64748B] hover:text-[#0F172A]"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-[14px] font-normal text-[#64748B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CBD5E1] text-[#064E3B] focus:ring-[#10B981]"
                />
                Remember me on this device
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full py-3 text-[15px] font-semibold"
            >
              {submitting ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Signing in...
                </>
              ) : (
                `Sign in to ${portal === 'admin' ? 'Admin' : 'Student'} Portal`
              )}
            </button>
          </form>

          {portal === 'student' && (
            <div className="mt-6 border-t border-[#E2E8F0] pt-5 text-center text-[14px] font-normal text-[#64748B]">
              New to campus dining?{' '}
              <Link
                to="/register"
                className="font-semibold text-[#064E3B] hover:text-[#10B981]"
              >
                Create Student Account
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
