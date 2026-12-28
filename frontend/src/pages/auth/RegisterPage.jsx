import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import Logo from '../../components/Logo';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { normalizeAndValidateStudentEmail } from '../../utils/emailValidation';

const DEPARTMENTS = ['CSE', 'ECE', 'EEE', 'MECH', 'CIVIL', 'IT', 'AI&DS', 'MBA'];

export default function RegisterPage() {
  const [blocks, setBlocks] = useState([]);
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const { registerStudent } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    full_name: '',
    register_number: '',
    email: '',
    department: 'CSE',
    year: 1,
    section: 'A',
    student_type: 'hostel',
    hostel_block_id: '',
    room_number: '',
    dietary_preference: 'veg',
    phone: '',
    password: '',
    confirm_password: '',
  });

  useEffect(() => {
    api.get('/auth/blocks').then((res) => {
      setBlocks(res.data);
      if (res.data.length > 0) {
        setForm((prev) => ({ ...prev, hostel_block_id: String(res.data[0].id) }));
      }
    }).catch(() => {});
  }, []);

  const handleChange = (field, val) => {
    setForm((prev) => ({ ...prev, [field]: val }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const emailCheck = normalizeAndValidateStudentEmail(form.email);
    if (!emailCheck.valid) {
      setErrorMsg(emailCheck.error);
      return;
    }

    if (form.password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    if (form.password !== form.confirm_password) {
      setErrorMsg('Password and Confirm Password do not match.');
      return;
    }
    if (form.student_type === 'hostel' && (!form.hostel_block_id || !form.room_number.trim())) {
      setErrorMsg('Please select a hostel block and enter your room number.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...form,
        email: emailCheck.normalized,
        year: Number(form.year),
        section: form.section.trim().toUpperCase() || 'A',
        hostel_block_id: form.student_type === 'hostel' ? Number(form.hostel_block_id) : null,
        room_number: form.student_type === 'hostel' ? form.room_number.trim() : null,
      };
      const user = await registerStudent(payload);
      if (user?.student_profile?.account_link_status === 'pending_admin_approval') {
        toast.info('Registration submitted! Administrator approval is required to link your existing campus record.');
      } else {
        toast.success('Registration successful! Welcome to FoodBite.');
      }
      navigate('/student/home');
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Registration failed. Check your details.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] py-8 px-4 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between">
          <Logo size="md" />
          <Link to="/login" className="btn-secondary text-xs">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Login
          </Link>
        </div>

        <div className="card p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="font-heading text-2xl font-bold text-[#0F172A]">
              Student Account Registration
            </h1>
            <p className="mt-1 text-sm text-[#64748B]">
              Register using your official <code className="font-mono text-[#064E3B]">@srishakthi.ac.in</code> college email to access FoodBite.
            </p>
          </div>

          {errorMsg && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#DC2626]">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">Full Name *</label>
                <input
                  type="text"
                  required
                  value={form.full_name}
                  onChange={(e) => handleChange('full_name', e.target.value)}
                  placeholder="e.g. Ananya S"
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">Register Number *</label>
                <input
                  type="text"
                  required
                  value={form.register_number}
                  onChange={(e) => handleChange('register_number', e.target.value)}
                  placeholder="e.g. 25CSE001"
                  className="input-field uppercase"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">Official College Email *</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => handleChange('email', e.target.value)}
                  placeholder="student@srishakthi.ac.in"
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">Phone Number</label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => handleChange('phone', e.target.value)}
                  placeholder="10-digit mobile"
                  className="input-field"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">Department *</label>
                <select
                  value={form.department}
                  onChange={(e) => handleChange('department', e.target.value)}
                  className="input-field"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">Year *</label>
                <select
                  value={form.year}
                  onChange={(e) => handleChange('year', e.target.value)}
                  className="input-field"
                >
                  <option value={1}>1st Year</option>
                  <option value={2}>2nd Year</option>
                  <option value={3}>3rd Year</option>
                  <option value={4}>4th Year</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">Section *</label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={form.section}
                  onChange={(e) => handleChange('section', e.target.value)}
                  placeholder="A"
                  className="input-field uppercase"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">Food Preference *</label>
                <select
                  value={form.dietary_preference}
                  onChange={(e) => handleChange('dietary_preference', e.target.value)}
                  className="input-field"
                >
                  <option value="veg">Vegetarian</option>
                  <option value="non_veg">Non-Vegetarian</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">Student Type *</label>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { val: 'hostel', label: 'Hostel Student' },
                  { val: 'day_scholar', label: 'Day Scholar' },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => handleChange('student_type', opt.val)}
                    className={`rounded-xl border py-2.5 text-sm font-semibold transition-all ${
                      form.student_type === opt.val
                        ? 'border-[#064E3B] bg-[#ECFDF5] text-[#064E3B]'
                        : 'border-[#E2E8F0] bg-white text-[#64748B]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {form.student_type === 'hostel' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">Hostel Block *</label>
                  <select
                    value={form.hostel_block_id}
                    onChange={(e) => handleChange('hostel_block_id', e.target.value)}
                    className="input-field"
                    required
                  >
                    {blocks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">Room Number *</label>
                  <input
                    type="text"
                    required
                    value={form.room_number}
                    onChange={(e) => handleChange('room_number', e.target.value)}
                    placeholder="e.g. 204"
                    className="input-field"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">Password *</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={form.password}
                    onChange={(e) => handleChange('password', e.target.value)}
                    placeholder="Min 6 characters"
                    className="input-field pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    className="absolute right-3 top-2.5 text-[#64748B]"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">Confirm Password *</label>
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={form.confirm_password}
                  onChange={(e) => handleChange('confirm_password', e.target.value)}
                  placeholder="Re-enter password"
                  className="input-field"
                />
              </div>
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full py-3 mt-2">
              {submitting ? 'Creating Account...' : 'Register Student Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
