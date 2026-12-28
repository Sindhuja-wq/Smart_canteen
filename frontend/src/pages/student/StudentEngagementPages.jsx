import { Bell, CheckCheck, CheckCircle2, Save, Star, Vote } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { FoodTypeBadge, StatusBadge } from '../../components/FoodBadge';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';

// 1. STUDENT MENU VOTING PAGE
export function StudentVotingPage() {
  const [polls, setPolls] = useState([]);

  const load = async () => {
    const res = await api.get('/engagement/polls');
    setPolls(res.data);
  };

  useEffect(() => {
    load();
  }, []);

  const castVote = async (pollId, optionId) => {
    try {
      await api.post(`/engagement/polls/${pollId}/vote`, { option_id: optionId });
      toast.success('Your vote has been recorded!');
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not cast vote');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#0F172A]">Student Menu Voting</h1>
        <p className="text-sm text-[#64748B]">
          Vote for your favorite dishes! Winning choices guide next week's special menu.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {polls.map((poll) => (
          <div key={poll.id} className="card p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-heading text-base font-bold text-[#0F172A] flex items-center gap-2">
                  <Vote className="h-4 w-4 text-[#064E3B]" /> {poll.title}
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {poll.total_votes} votes · Deadline: {new Date(poll.deadline).toLocaleDateString()}
                </p>
              </div>
              <StatusBadge status={poll.status} />
            </div>

            <div className="space-y-2.5">
              {poll.options.map((opt) => {
                const isMyVote = poll.my_voted_option_id === opt.id;
                const canVote = poll.status === 'active' && !poll.my_voted_option_id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!canVote}
                    onClick={() => castVote(poll.id, opt.id)}
                    className={`w-full text-left rounded-xl border p-3 transition-all ${
                      isMyVote
                        ? 'border-[#064E3B] bg-[#ECFDF5]'
                        : canVote
                        ? 'border-[#E2E8F0] hover:border-[#10B981] bg-white'
                        : 'border-[#E2E8F0] bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#0F172A]">{opt.option_label}</span>
                        <FoodTypeBadge type={opt.food_type} />
                        {isMyVote && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#064E3B]">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Your Vote
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-bold text-[#064E3B]">
                        {opt.percentage}% ({opt.vote_count})
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-full bg-[#10B981] rounded-full transition-all" style={{ width: `${opt.percentage}%` }} />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// 2. STUDENT NOTIFICATIONS PAGE
export function StudentNotificationsPage() {
  const [data, setData] = useState({ unread_count: 0, items: [] });

  const load = async () => {
    const res = await api.get('/engagement/notifications');
    setData(res.data);
  };

  useEffect(() => {
    load();
  }, []);

  const markAll = async () => {
    await api.put('/engagement/notifications/read-all');
    toast.success('All notifications marked read');
    load();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F172A]">Notifications</h1>
          <p className="text-sm text-[#64748B]">{data.unread_count} unread alert(s)</p>
        </div>
        {data.unread_count > 0 && (
          <button type="button" onClick={markAll} className="btn-secondary text-xs">
            <CheckCheck className="h-4 w-4" /> Mark All Read
          </button>
        )}
      </div>

      <div className="card divide-y divide-[#E2E8F0]">
        {data.items.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">You have no notifications yet.</div>
        ) : (
          data.items.map((n) => (
            <div key={n.id} className={`p-4 flex items-start justify-between gap-3 ${!n.is_read ? 'bg-[#ECFDF5]/40' : ''}`}>
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#064E3B]">
                  <Bell className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#0F172A]">{n.title}</p>
                  <p className="text-xs text-[#475569] mt-0.5">{n.message}</p>
                  <p className="text-[11px] text-[#94A3B8] mt-1">{new Date(n.created_at).toLocaleString()}</p>
                </div>
              </div>
              {!n.is_read && <span className="h-2.5 w-2.5 rounded-full bg-[#10B981] shrink-0 mt-2" />}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// 3. STUDENT FEEDBACK & COMPLAINTS PAGE
export function StudentFeedbackPage() {
  const [items, setItems] = useState([]);
  const [foodItems, setFoodItems] = useState([]);
  const [form, setForm] = useState({
    food_item_id: '',
    quality_rating: 5,
    taste_rating: 5,
    hygiene_rating: 5,
    service_rating: 5,
    comments: '',
    is_complaint: false,
  });

  const load = async () => {
    const [fbRes, fRes] = await Promise.all([
      api.get('/engagement/feedback'),
      api.get('/food/items'),
    ]);
    setItems(fbRes.data.items);
    setFoodItems(fRes.data);
  };

  useEffect(() => {
    load();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    await api.post('/engagement/feedback', {
      ...form,
      food_item_id: form.food_item_id ? Number(form.food_item_id) : null,
      quality_rating: Number(form.quality_rating),
      taste_rating: Number(form.taste_rating),
      hygiene_rating: Number(form.hygiene_rating),
      service_rating: Number(form.service_rating),
    });
    toast.success('Feedback submitted! Management will review it.');
    setForm({ ...form, comments: '', is_complaint: false });
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#0F172A]">Feedback & Complaints</h1>
        <p className="text-sm text-[#64748B]">Rate food quality, taste, hygiene, and service or report an issue.</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form onSubmit={handleSubmit} className="card p-5 space-y-3.5 h-fit">
          <h2 className="font-heading text-base font-bold text-[#0F172A]">Share Your Feedback</h2>
          <div>
            <label className="mb-1 block text-xs font-semibold">Food Item (Optional)</label>
            <select value={form.food_item_id} onChange={(e) => setForm({ ...form, food_item_id: e.target.value })} className="input-field">
              <option value="">General Canteen / Mess Dining</option>
              {foodItems.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>
          {['quality_rating', 'taste_rating', 'hygiene_rating', 'service_rating'].map((field) => (
            <div key={field} className="flex items-center justify-between">
              <label className="text-xs font-semibold capitalize">{field.replace('_', ' ')}</label>
              <select
                value={form[field]}
                onChange={(e) => setForm({ ...form, [field]: Number(e.target.value) })}
                className="input-field w-28"
              >
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}
              </select>
            </div>
          ))}
          <textarea
            required
            rows={3}
            placeholder="Write your comments, suggestions, or complaint..."
            value={form.comments}
            onChange={(e) => setForm({ ...form, comments: e.target.value })}
            className="input-field"
          />
          <label className="flex items-center gap-2 text-xs font-medium text-[#DC2626]">
            <input type="checkbox" checked={form.is_complaint} onChange={(e) => setForm({ ...form, is_complaint: e.target.checked })} />
            Mark as formal complaint requiring response
          </label>
          <button type="submit" className="btn-primary w-full">Submit Feedback</button>
        </form>

        <div className="lg:col-span-2 space-y-3">
          {items.length === 0 ? (
            <div className="card p-8 text-center text-sm text-[#64748B]">You haven't submitted any feedback yet.</div>
          ) : (
            items.map((fb) => (
              <div key={fb.id} className="card p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-heading text-sm font-semibold text-[#0F172A]">{fb.food_name}</span>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0F172A]">
                      {fb.overall_rating} <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                    </span>
                    {fb.is_complaint && <StatusBadge status={fb.complaint_status} />}
                  </div>
                </div>
                <p className="text-xs text-[#475569]">{fb.comments}</p>
                {fb.admin_response && (
                  <p className="rounded-lg bg-[#ECFDF5] px-3 py-1.5 text-xs text-[#064E3B]">
                    <strong>Admin Reply:</strong> {fb.admin_response}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// 4. STUDENT PROFILE PAGE
export function StudentProfilePage() {
  const { user, refreshUser } = useAuth();
  const sp = user?.student_profile;
  const [form, setForm] = useState({
    full_name: user?.full_name || '',
    email: user?.email || '',
    department: sp?.department || '',
    year: sp?.year || 1,
    section: sp?.section || 'A',
    dietary_preference: sp?.dietary_preference || 'veg',
    phone: sp?.phone || '',
    room_number: sp?.room_number || '',
  });
  const [saving, setSaving] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    const cleaned = String(form.email || '').trim().toLowerCase();
    const parts = cleaned.split('@');
    if (parts.length !== 2 || !parts[0] || parts[1] !== 'srishakthi.ac.in') {
      toast.error('Please use your official college email address ending with @srishakthi.ac.in.');
      return;
    }
    setSaving(true);
    try {
      await api.put('/auth/profile', { ...form, email: cleaned, year: Number(form.year) });
      await refreshUser();
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#0F172A]">My Profile</h1>
        <p className="text-sm text-[#64748B]">
          Register No: <strong>{sp?.register_number}</strong> · {sp?.student_type === 'hostel' ? 'Hostel Student' : 'Day Scholar'}
        </p>
      </div>

      <form onSubmit={handleSave} className="card p-6 space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold">Full Name</label>
            <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="input-field" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Official College Email</label>
            <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="student@srishakthi.ac.in" className="input-field" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Department</label>
            <input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="input-field" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Year</label>
            <input type="number" min="1" max="5" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} className="input-field" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Section</label>
            <input value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })} className="input-field uppercase" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Food Preference</label>
            <select value={form.dietary_preference} onChange={(e) => setForm({ ...form, dietary_preference: e.target.value })} className="input-field">
              <option value="veg">Vegetarian</option>
              <option value="non_veg">Non-Vegetarian</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Phone</label>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="input-field" />
          </div>
        </div>
        {sp?.student_type === 'hostel' && (
          <div>
            <label className="mb-1 block text-xs font-semibold">Room Number ({sp?.hostel_block_name})</label>
            <input value={form.room_number} onChange={(e) => setForm({ ...form, room_number: e.target.value })} className="input-field" />
          </div>
        )}
        <button type="submit" disabled={saving} className="btn-primary">
          <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
}
