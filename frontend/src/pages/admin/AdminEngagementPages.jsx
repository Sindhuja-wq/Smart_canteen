import { CheckCircle2, Download, Megaphone, Plus, Save, Star, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { FoodTypeBadge, StatusBadge } from '../../components/FoodBadge';
import Modal from '../../components/Modal';
import api from '../../services/api';

// 1. ADMIN MENU VOTING PAGE
export function AdminVotingPage() {
  const [polls, setPolls] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [mealSession, setMealSession] = useState('lunch');
  const [deadline, setDeadline] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 16);
  });
  const [optionsText, setOptionsText] = useState('Vegetable Biryani\nChicken Biryani\nPaneer Fried Rice\nMushroom Biryani');

  const loadPolls = async () => {
    const res = await api.get('/engagement/polls');
    setPolls(res.data);
  };

  useEffect(() => {
    loadPolls();
  }, []);

  const createPoll = async (e) => {
    e.preventDefault();
    const opts = optionsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((label) => ({
        option_label: label,
        food_type: /chicken|mutton|fish|egg/i.test(label) ? 'non_veg' : 'veg',
      }));
    if (opts.length < 2) {
      toast.error('Please enter at least 2 options');
      return;
    }
    try {
      await api.post('/engagement/polls', {
        title,
        meal_session: mealSession,
        deadline: new Date(deadline).toISOString(),
        options: opts,
      });
      toast.success('Menu poll published to students!');
      setModalOpen(false);
      setTitle('');
      loadPolls();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to create poll');
    }
  };

  const approveOption = async (pollId, optionId) => {
    await api.post(`/engagement/polls/${pollId}/approve`, null, { params: { option_id: optionId } });
    toast.success('Winning dish approved for weekly menu suggestions!');
    loadPolls();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F172A]">Student Menu Voting Polls</h1>
          <p className="text-sm text-[#64748B]">
            Create special dish polls and approve top-voted selections into future weekly menus.
          </p>
        </div>
        <button type="button" onClick={() => setModalOpen(true)} className="btn-primary text-xs">
          <Plus className="h-4 w-4" /> Create Menu Poll
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {polls.map((poll) => (
          <div key={poll.id} className="card p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-heading text-base font-semibold text-[#0F172A]">{poll.title}</h2>
                <p className="text-xs text-[#64748B]">
                  {poll.total_votes} votes · Session: <span className="capitalize">{poll.meal_session}</span>
                </p>
              </div>
              <StatusBadge status={poll.status} />
            </div>

            <div className="space-y-2.5">
              {poll.options.map((opt) => (
                <div key={opt.id} className="rounded-xl border border-[#E2E8F0] p-3">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#0F172A]">{opt.option_label}</span>
                      <FoodTypeBadge type={opt.food_type} />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#064E3B]">{opt.percentage}% ({opt.vote_count})</span>
                      {poll.approved_option_id === opt.id ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#10B981]">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Approved
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => approveOption(poll.id, opt.id)}
                          className="text-xs font-semibold text-[#064E3B] hover:underline"
                        >
                          Approve
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-[#10B981] rounded-full" style={{ width: `${opt.percentage}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Menu Voting Poll">
        <form onSubmit={createPoll} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold">Poll Question *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Which special dish would you prefer next Sunday?" className="input-field" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Meal Session</label>
              <select value={mealSession} onChange={(e) => setMealSession(e.target.value)} className="input-field">
                <option value="breakfast">Breakfast</option>
                <option value="lunch">Lunch</option>
                <option value="snacks">Snacks</option>
                <option value="dinner">Dinner</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Voting Deadline</label>
              <input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="input-field" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Dish Options (one per line) *</label>
            <textarea rows={4} required value={optionsText} onChange={(e) => setOptionsText(e.target.value)} className="input-field" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Publish Poll</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// 2. ADMIN FEEDBACK & COMPLAINTS PAGE
export function AdminFeedbackPage() {
  const [data, setData] = useState({ items: [], stats: {} });
  const [complaintsOnly, setComplaintsOnly] = useState(false);
  const [replyTarget, setReplyTarget] = useState(null);
  const [replyStatus, setReplyStatus] = useState('resolved');
  const [replyText, setReplyText] = useState('');

  const loadFeedback = async () => {
    const res = await api.get('/engagement/feedback', { params: { complaints_only: complaintsOnly } });
    setData(res.data);
  };

  useEffect(() => {
    loadFeedback();
  }, [complaintsOnly]);

  const sendResponse = async (e) => {
    e.preventDefault();
    await api.put(`/engagement/feedback/${replyTarget.id}/respond`, {
      complaint_status: replyStatus,
      admin_response: replyText,
    });
    toast.success('Response sent to student');
    setReplyTarget(null);
    setReplyText('');
    loadFeedback();
  };

  const st = data.stats || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F172A]">Student Feedback & Complaints</h1>
          <p className="text-sm text-[#64748B]">Real-time food quality, taste, hygiene, and service ratings.</p>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold bg-white border border-[#E2E8F0] rounded-xl px-3.5 py-2 cursor-pointer">
          <input type="checkbox" checked={complaintsOnly} onChange={(e) => setComplaintsOnly(e.target.checked)} />
          Show Complaints Only ({st.open_complaints || 0} open)
        </label>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        {[
          { label: 'Overall Avg', val: st.avg_overall || 0 },
          { label: 'Food Quality', val: st.avg_quality || 0 },
          { label: 'Taste', val: st.avg_taste || 0 },
          { label: 'Hygiene', val: st.avg_hygiene || 0 },
          { label: 'Service', val: st.avg_service || 0 },
        ].map((m) => (
          <div key={m.label} className="card p-4">
            <p className="text-xs font-semibold text-[#64748B]">{m.label}</p>
            <p className="mt-1 flex items-center gap-1 font-heading text-2xl font-bold text-[#0F172A]">
              {m.val} <Star className="h-4 w-4 fill-[#F59E0B] text-[#F59E0B]" />
            </p>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        {data.items.map((fb) => (
          <div key={fb.id} className="card p-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-sm text-[#0F172A]">{fb.student_name}</span>
                <span className="text-xs text-[#64748B]">({fb.register_number})</span>
                <span className="rounded-lg bg-[#ECFDF5] px-2 py-0.5 text-xs font-semibold text-[#064E3B]">{fb.food_name}</span>
                {fb.is_complaint && <StatusBadge status={fb.complaint_status} />}
              </div>
              <p className="text-sm text-[#0F172A]">{fb.comments}</p>
              <p className="text-xs text-[#64748B]">
                Quality {fb.quality_rating}/5 · Taste {fb.taste_rating}/5 · Hygiene {fb.hygiene_rating}/5 · Service {fb.service_rating}/5
              </p>
              {fb.admin_response && (
                <p className="mt-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-1.5 text-xs text-[#064E3B]">
                  <strong>Admin Reply:</strong> {fb.admin_response}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setReplyTarget(fb);
                setReplyStatus(fb.complaint_status === 'open' ? 'resolved' : fb.complaint_status);
                setReplyText(fb.admin_response || '');
              }}
              className="btn-secondary text-xs shrink-0"
            >
              Respond / Resolve
            </button>
          </div>
        ))}
      </div>

      <Modal open={!!replyTarget} onClose={() => setReplyTarget(null)} title="Respond to Student Feedback">
        <form onSubmit={sendResponse} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold">Complaint Status</label>
            <select value={replyStatus} onChange={(e) => setReplyStatus(e.target.value)} className="input-field">
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Admin Response *</label>
            <textarea rows={3} required value={replyText} onChange={(e) => setReplyText(e.target.value)} className="input-field" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReplyTarget(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Send Reply</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// 3. ADMIN ANNOUNCEMENTS PAGE
export function AdminAnnouncementsPage() {
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ title: '', message: '', category: 'general', target_audience: 'all', is_pinned: false });

  const load = async () => {
    const res = await api.get('/engagement/announcements');
    setList(res.data);
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    await api.post('/engagement/announcements', form);
    toast.success('Announcement broadcast to students');
    setForm({ title: '', message: '', category: 'general', target_audience: 'all', is_pinned: false });
    load();
  };

  const handleDelete = async (id) => {
    await api.delete(`/engagement/announcements/${id}`);
    toast.success('Announcement deleted');
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#0F172A]">Announcements & Broadcasts</h1>
        <p className="text-sm text-[#64748B]">Publish menu updates, holiday notices, and campus dining alerts.</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form onSubmit={handleCreate} className="card p-5 space-y-3.5 h-fit">
          <div className="flex items-center gap-2 font-heading text-base font-semibold text-[#0F172A]">
            <Megaphone className="h-4 w-4 text-[#064E3B]" /> New Announcement
          </div>
          <input required placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="input-field" />
          <textarea required rows={3} placeholder="Announcement message..." value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="input-field" />
          <div className="grid grid-cols-2 gap-2">
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="input-field">
              <option value="general">General</option>
              <option value="menu">Menu Change</option>
              <option value="holiday">Holiday</option>
              <option value="event">Special Event</option>
              <option value="urgent">Urgent</option>
            </select>
            <select value={form.target_audience} onChange={(e) => setForm({ ...form, target_audience: e.target.value })} className="input-field">
              <option value="all">All Students</option>
              <option value="hostel">Hostel Only</option>
              <option value="day_scholar">Day Scholars</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium">
            <input type="checkbox" checked={form.is_pinned} onChange={(e) => setForm({ ...form, is_pinned: e.target.checked })} />
            Pin to top of student home
          </label>
          <button type="submit" className="btn-primary w-full">Publish Announcement</button>
        </form>

        <div className="lg:col-span-2 space-y-3">
          {list.map((a) => (
            <div key={a.id} className="card p-4 flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold uppercase text-[#064E3B]">{a.category}</span>
                  <span className="text-[11px] text-[#64748B]">Audience: {a.target_audience}</span>
                </div>
                <h3 className="font-heading text-sm font-semibold text-[#0F172A]">{a.title}</h3>
                <p className="mt-1 text-xs text-[#475569]">{a.message}</p>
              </div>
              <button type="button" onClick={() => handleDelete(a.id)} className="text-[#64748B] hover:text-[#DC2626]">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// 4. ADMIN REPORTS PAGE
export function AdminReportsPage() {
  const downloadCsv = async (type) => {
    const res = await api.get('/dashboard/reports/export', { params: { report_type: type }, responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `foodbite_${type}_report.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Downloaded ${type} CSV report`);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#0F172A]">Operational Reports & Exports</h1>
        <p className="text-sm text-[#64748B]">Export live database records in CSV format for audits and college records.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[
          { type: 'orders', title: 'Orders & Revenue Report', desc: 'Complete order ledger with payment status, collection dates, and amounts.' },
          { type: 'wastage', title: 'Food Wastage & Surplus Report', desc: 'Prepared vs served quantities, surplus percentages, and estimated cost loss.' },
          { type: 'attendance', title: 'Hostel Attendance Report', desc: 'Daily student presence, leave status, and meal-specific opt-ins.' },
        ].map((r) => (
          <div key={r.type} className="card p-5 flex flex-col justify-between space-y-4">
            <div>
              <h3 className="font-heading text-base font-semibold text-[#0F172A]">{r.title}</h3>
              <p className="mt-1 text-xs text-[#64748B]">{r.desc}</p>
            </div>
            <button type="button" onClick={() => downloadCsv(r.type)} className="btn-primary text-xs w-full">
              <Download className="h-4 w-4" /> Download CSV
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// 5. ADMIN SETTINGS & AUDIT LOGS PAGE
export function AdminSettingsPage() {
  const [settings, setSettings] = useState([]);
  const [logs, setLogs] = useState([]);

  const load = async () => {
    const [sRes, lRes] = await Promise.all([
      api.get('/dashboard/settings'),
      api.get('/dashboard/audit-logs'),
    ]);
    setSettings(sRes.data);
    setLogs(lRes.data);
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    const payload = {};
    settings.forEach((s) => {
      payload[s.key] = s.value;
    });
    await api.put('/dashboard/settings', payload);
    toast.success('System settings saved');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#0F172A]">System Settings & Audit Trail</h1>
        <p className="text-sm text-[#64748B]">Configure contingency buffers, canteen defaults, and review admin activity logs.</p>
      </div>

      <form onSubmit={handleSave} className="card p-5 space-y-4 max-w-2xl">
        {settings.map((s, idx) => (
          <div key={s.key}>
            <label className="mb-1 block text-xs font-semibold text-[#0F172A]">{s.description || s.key}</label>
            <input
              value={s.value}
              onChange={(e) => {
                const next = [...settings];
                next[idx] = { ...s, value: e.target.value };
                setSettings(next);
              }}
              className="input-field"
            />
          </div>
        ))}
        <button type="submit" className="btn-primary text-xs">
          <Save className="h-4 w-4" /> Save Settings
        </button>
      </form>

      <div className="card p-5">
        <h2 className="font-heading text-base font-semibold text-[#0F172A] mb-3">Recent Audit Logs</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] text-[#64748B] uppercase">
              <tr>
                <th className="py-2 pr-4">Action</th>
                <th className="py-2 pr-4">Entity</th>
                <th className="py-2 pr-4">Details</th>
                <th className="py-2">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2 pr-4 font-semibold text-[#064E3B]">{l.action}</td>
                  <td className="py-2 pr-4">{l.entity_type} {l.entity_id ? `#${l.entity_id}` : ''}</td>
                  <td className="py-2 pr-4 text-[#64748B]">{l.details || '-'}</td>
                  <td className="py-2 text-[#64748B]">{new Date(l.created_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
