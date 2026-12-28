import {
  Archive,
  Building2,
  CheckCircle2,
  Download,
  Edit3,
  Plus,
  RotateCcw,
  Search,
  Upload,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import BulkImportModal from '../../components/BulkImportModal';
import Modal from '../../components/Modal';
import api from '../../services/api';
import { normalizeAndValidateStudentEmail } from '../../utils/emailValidation';

const DEPARTMENTS = ['CSE', 'ECE', 'EEE', 'MECH', 'CIVIL', 'IT', 'AI&DS', 'MBA'];
const MEAL_SESSIONS = ['breakfast', 'lunch', 'snacks', 'dinner'];
const PAGE_SIZE = 12;

export default function StudentManagementPage() {
  const [activeTab, setActiveTab] = useState('hostel'); // 'hostel' | 'day_scholar'
  const [students, setStudents] = useState([]);
  const [summary, setSummary] = useState({});
  const [blocks, setBlocks] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [sectionFilter, setSectionFilter] = useState('');
  const [blockFilter, setBlockFilter] = useState('');
  const [prefFilter, setPrefFilter] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [page, setPage] = useState(1);

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const [form, setForm] = useState({
    register_number: '',
    full_name: '',
    email: '',
    department: 'CSE',
    year: 1,
    section: 'A',
    student_type: 'hostel',
    hostel_block_id: '',
    room_number: '',
    dietary_preference: 'veg',
    required_meal_sessions: ['lunch'],
    is_food_enrolled: true,
    is_active: true,
    phone: '',
  });

  const [blockForm, setBlockForm] = useState({
    name: '',
    code: '',
    total_rooms: 60,
    warden_name: '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [bRes, sRes] = await Promise.all([
        api.get('/students/blocks'),
        api.get('/students', {
          params: {
            student_type: activeTab,
            food_enrolled_only: activeTab === 'day_scholar',
            department: deptFilter || undefined,
            year: yearFilter || undefined,
            section: sectionFilter || undefined,
            hostel_block_id: activeTab === 'hostel' && blockFilter ? blockFilter : undefined,
            food_preference: prefFilter || undefined,
            include_archived: includeArchived,
            search: search || undefined,
          },
        }),
      ]);
      setBlocks(bRes.data);
      setSummary(sRes.data.summary || {});
      setStudents(sRes.data.items || []);
      setPage(1);
    } catch {
      toast.error('Failed to load student records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeTab, deptFilter, yearFilter, sectionFilter, blockFilter, prefFilter, includeArchived]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      register_number: '',
      full_name: '',
      email: '',
      department: 'CSE',
      year: 1,
      section: 'A',
      student_type: activeTab,
      hostel_block_id: blocks[0]?.id ? String(blocks[0].id) : '',
      room_number: '',
      dietary_preference: 'veg',
      required_meal_sessions: activeTab === 'hostel' ? [...MEAL_SESSIONS] : ['lunch'],
      is_food_enrolled: true,
      is_active: true,
      phone: '',
    });
    setModalOpen(true);
  };

  const openEdit = (s) => {
    setEditing(s);
    setForm({
      register_number: s.register_number,
      full_name: s.full_name,
      email: s.email,
      department: s.department,
      year: s.year,
      section: s.section || 'A',
      student_type: s.student_type,
      hostel_block_id: s.hostel_block_id ? String(s.hostel_block_id) : (blocks[0]?.id ? String(blocks[0].id) : ''),
      room_number: s.room_number || '',
      dietary_preference: s.dietary_preference,
      required_meal_sessions: s.required_meal_sessions || ['lunch'],
      is_food_enrolled: s.is_food_enrolled,
      is_active: s.is_active,
      phone: s.phone || '',
    });
    setModalOpen(true);
  };

  const toggleMealSession = (sess) => {
    setForm((prev) => {
      const exists = prev.required_meal_sessions.includes(sess);
      const next = exists
        ? prev.required_meal_sessions.filter((x) => x !== sess)
        : [...prev.required_meal_sessions, sess];
      return { ...prev, required_meal_sessions: next.length ? next : ['lunch'] };
    });
  };

  const handleSaveStudent = async (e) => {
    e.preventDefault();
    const emailCheck = normalizeAndValidateStudentEmail(form.email);
    if (!emailCheck.valid) {
      toast.error(emailCheck.error);
      return;
    }
    if (form.student_type === 'hostel' && (!form.hostel_block_id || !form.room_number.trim())) {
      toast.error('Hostel block and room number are required for hostel students.');
      return;
    }
    try {
      const payload = {
        ...form,
        email: emailCheck.normalized,
        year: Number(form.year),
        section: form.section.trim().toUpperCase() || 'A',
        hostel_block_id: form.student_type === 'hostel' ? Number(form.hostel_block_id) : null,
        room_number: form.student_type === 'hostel' ? form.room_number.trim() : null,
        required_meal_sessions:
          form.student_type === 'hostel' ? [...MEAL_SESSIONS] : form.required_meal_sessions,
      };
      if (editing) {
        await api.put(`/students/${editing.id}`, payload);
        toast.success('Student record updated');
      } else {
        await api.post('/students', payload);
        toast.success('Student added');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to save student');
    }
  };

  const handleArchiveToggle = async (s) => {
    await api.put(`/students/${s.id}`, {
      is_archived: !s.is_archived,
      is_active: s.is_archived ? true : false,
    });
    toast.success(s.is_archived ? `Restored ${s.full_name}` : `Archived ${s.full_name}`);
    loadData();
  };

  const handleApproveLink = async (s) => {
    await api.post(`/students/${s.id}/approve-link`);
    toast.success(`Approved campus account link for ${s.register_number}`);
    loadData();
  };

  const handleSaveBlock = async (e) => {
    e.preventDefault();
    try {
      await api.post('/students/blocks', { ...blockForm, total_rooms: Number(blockForm.total_rooms) });
      toast.success('Hostel block added');
      setBlockModalOpen(false);
      setBlockForm({ name: '', code: '', total_rooms: 60, warden_name: '' });
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to create hostel block');
    }
  };

  const downloadFile = async (endpoint, params, filename) => {
    const res = await api.get(endpoint, { params, responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalPages = Math.max(1, Math.ceil(students.length / PAGE_SIZE));
  const pagedStudents = students.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pendingLinks = students.filter((s) => s.account_link_status === 'pending_admin_approval');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F172A]">Student Management</h1>
          <p className="text-sm text-[#64748B]">
            Manage Hostel Students and Day Scholars Requiring Food with CSV/Excel templates and verified import previews.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setBlockModalOpen(true)} className="btn-secondary text-xs">
            <Building2 className="h-4 w-4" /> Add Hostel Block
          </button>
          <button type="button" onClick={openAdd} className="btn-primary text-xs">
            <Plus className="h-4 w-4" /> Add Student
          </button>
        </div>
      </div>

      {/* 5 Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { label: 'Total Registered', val: summary.total_students ?? 0 },
          { label: 'Hostel Students', val: summary.hostel_students ?? 0 },
          { label: 'Day Scholars (Food)', val: summary.day_scholars_requiring_food ?? 0 },
          { label: 'Vegetarian', val: summary.veg_students ?? 0 },
          { label: 'Non-Vegetarian', val: summary.non_veg_students ?? 0 },
        ].map((c) => (
          <div key={c.label} className="card p-4">
            <p className="text-xs font-semibold text-[#64748B]">{c.label}</p>
            <p className="mt-1 font-heading text-2xl font-bold text-[#0F172A]">{c.val}</p>
          </div>
        ))}
      </div>

      {/* Pending Account Link Approvals Banner */}
      {pendingLinks.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-2">
          <p className="text-xs font-bold uppercase text-amber-900">
            Pending Student Account Link Approvals ({pendingLinks.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {pendingLinks.map((s) => (
              <div key={s.id} className="flex items-center gap-2 rounded-xl bg-white border border-amber-200 px-3 py-1.5 text-xs">
                <span><strong>{s.register_number}</strong> ({s.email})</span>
                <button type="button" onClick={() => handleApproveLink(s)} className="text-[#064E3B] font-bold hover:underline">
                  Approve Link
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Two Tabs */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-2xl border border-[#E2E8F0] bg-white p-1">
          {[
            { key: 'hostel', label: 'Hostel Students' },
            { key: 'day_scholar', label: 'Day Scholars Requiring Food' },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                activeTab === t.key
                  ? 'bg-[#064E3B] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Actions inside active tab */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              downloadFile(
                '/students/template',
                { student_type: activeTab, file_format: 'csv' },
                `foodbite_${activeTab}_template.csv`
              )
            }
            className="btn-secondary px-3 py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5" /> CSV Template
          </button>
          <button
            type="button"
            onClick={() =>
              downloadFile(
                '/students/template',
                { student_type: activeTab, file_format: 'xlsx' },
                `foodbite_${activeTab}_template.xlsx`
              )
            }
            className="btn-secondary px-3 py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5" /> Excel Template
          </button>
          <button type="button" onClick={() => setImportOpen(true)} className="btn-accent px-3 py-2 text-xs">
            <Upload className="h-3.5 w-3.5" /> Upload CSV / Excel
          </button>
          <button
            type="button"
            onClick={() =>
              downloadFile(
                '/students/export',
                {
                  student_type: activeTab,
                  file_format: 'xlsx',
                  department: deptFilter || undefined,
                  year: yearFilter || undefined,
                  section: sectionFilter || undefined,
                  hostel_block_id: activeTab === 'hostel' && blockFilter ? blockFilter : undefined,
                },
                `foodbite_${activeTab}_export.xlsx`
              )
            }
            className="btn-secondary px-3 py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5" /> Export Excel
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadData()}
            placeholder="Search register no, name, email..."
            className="input-field pl-9"
          />
        </div>
        <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="input-field">
          <option value="">All Depts</option>
          {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} className="input-field">
          <option value="">All Years</option>
          {[1, 2, 3, 4].map((y) => <option key={y} value={y}>Year {y}</option>)}
        </select>
        <select value={prefFilter} onChange={(e) => setPrefFilter(e.target.value)} className="input-field">
          <option value="">All Preferences</option>
          <option value="veg">Vegetarian</option>
          <option value="non_veg">Non-Vegetarian</option>
        </select>
        {activeTab === 'hostel' ? (
          <select value={blockFilter} onChange={(e) => setBlockFilter(e.target.value)} className="input-field">
            <option value="">All Blocks</option>
            {blocks.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}
          </select>
        ) : (
          <input
            type="text"
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            placeholder="Section (e.g. A)"
            className="input-field uppercase"
          />
        )}
        <div className="flex items-center gap-2">
          <button type="button" onClick={loadData} className="btn-primary flex-1 text-xs">Filter</button>
          <label className="text-[11px] flex items-center gap-1 text-[#64748B] shrink-0">
            <input type="checkbox" checked={includeArchived} onChange={(e) => setIncludeArchived(e.target.checked)} />
            Archived
          </label>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold uppercase text-[#64748B]">
              <tr>
                <th className="px-4 py-3">Register No</th>
                <th className="px-4 py-3">Student Name &amp; Email</th>
                <th className="px-4 py-3">Dept / Year / Sec</th>
                {activeTab === 'hostel' ? (
                  <th className="px-4 py-3">Block &amp; Room</th>
                ) : (
                  <th className="px-4 py-3">Required Meals</th>
                )}
                <th className="px-4 py-3">Preference</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-[#64748B]">Loading student records...</td></tr>
              ) : pagedStudents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-[#64748B]">
                    No {activeTab === 'hostel' ? 'hostel students' : 'day scholars requiring food'} added yet.
                    Use <strong>Add Student</strong> or <strong>Upload CSV / Excel</strong> above.
                  </td>
                </tr>
              ) : (
                pagedStudents.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#0F172A]">{s.register_number}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#0F172A]">{s.full_name}</p>
                      <p className="text-xs text-[#64748B]">{s.email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#0F172A]">
                      {s.department} · Yr {s.year} · Sec {s.section}
                    </td>
                    {activeTab === 'hostel' ? (
                      <td className="px-4 py-3 text-xs text-[#64748B]">
                        {s.hostel_block_code || '-'} · Rm {s.room_number || '-'}
                      </td>
                    ) : (
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {(s.required_meal_sessions || []).map((ms) => (
                            <span key={ms} className="rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold capitalize text-[#064E3B]">
                              {ms}
                            </span>
                          ))}
                        </div>
                      </td>
                    )}
                    <td className="px-4 py-3 text-xs font-medium text-[#0F172A]">
                      {s.food_preference}
                    </td>
                    <td className="px-4 py-3">
                      {s.is_archived ? (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">Archived</span>
                      ) : s.is_active ? (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">Active</span>
                      ) : (
                        <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-[#DC2626]">Inactive</span>
                      )}
                      {s.account_link_status === 'pending_admin_approval' && (
                        <button
                          type="button"
                          onClick={() => handleApproveLink(s)}
                          className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-800"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Approve Link
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#475569] hover:text-[#064E3B]"
                          title="Edit student"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleArchiveToggle(s)}
                          className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#475569] hover:text-[#DC2626]"
                          title={s.is_archived ? 'Restore student' : 'Archive student'}
                        >
                          {s.is_archived ? <RotateCcw className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {students.length > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-[#E2E8F0] px-4 py-3 text-xs text-[#64748B]">
            <span>
              Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, students.length)} of {students.length}
            </span>
            <div className="flex gap-1.5">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="btn-secondary px-3 py-1 text-xs">
                Prev
              </button>
              <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="btn-secondary px-3 py-1 text-xs">
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Student Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Student Record' : `Add ${activeTab === 'hostel' ? 'Hostel Student' : 'Day Scholar (Food Enrolled)'}`}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveStudent} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Register Number *</label>
              <input required disabled={!!editing} value={form.register_number} onChange={(e) => setForm({ ...form, register_number: e.target.value })} placeholder="25CSE001" className="input-field uppercase" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Full Name *</label>
              <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="input-field" />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Official College Email (@srishakthi.ac.in) *</label>
            <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="student@srishakthi.ac.in" className="input-field" />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold">Department *</label>
              <select value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="input-field">
                {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Year *</label>
              <input type="number" min="1" max="5" required value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} className="input-field" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Section *</label>
              <input required value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })} className="input-field uppercase" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Food Preference</label>
              <select value={form.dietary_preference} onChange={(e) => setForm({ ...form, dietary_preference: e.target.value })} className="input-field">
                <option value="veg">Vegetarian</option>
                <option value="non_veg">Non-Vegetarian</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Student Category</label>
              <select value={form.student_type} onChange={(e) => setForm({ ...form, student_type: e.target.value })} className="input-field">
                <option value="hostel">Hostel Student</option>
                <option value="day_scholar">Day Scholar Requiring Food</option>
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
                Active Status
              </label>
            </div>
          </div>

          {form.student_type === 'hostel' ? (
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Hostel Block *</label>
                <select value={form.hostel_block_id} onChange={(e) => setForm({ ...form, hostel_block_id: e.target.value })} className="input-field">
                  {blocks.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Room Number *</label>
                <input required value={form.room_number} onChange={(e) => setForm({ ...form, room_number: e.target.value })} className="input-field" />
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2">
              <p className="text-xs font-semibold text-[#0F172A]">Required Meal Sessions *</p>
              <div className="flex flex-wrap gap-3">
                {MEAL_SESSIONS.map((ms) => (
                  <label key={ms} className="flex items-center gap-1.5 text-xs capitalize cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.required_meal_sessions.includes(ms)}
                      onChange={() => toggleMealSession(ms)}
                    />
                    {ms === 'snacks' ? 'Evening Snacks' : ms}
                  </label>
                ))}
              </div>
              <label className="flex items-center gap-2 text-xs font-medium pt-1">
                <input type="checkbox" checked={form.is_food_enrolled} onChange={(e) => setForm({ ...form, is_food_enrolled: e.target.checked })} />
                Active Food Enrollment (include in daily food demand)
              </label>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Student</button>
          </div>
        </form>
      </Modal>

      {/* Add Hostel Block Modal */}
      <Modal open={blockModalOpen} onClose={() => setBlockModalOpen(false)} title="Add Hostel Block">
        <form onSubmit={handleSaveBlock} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold">Block Name *</label>
            <input required value={blockForm.name} onChange={(e) => setBlockForm({ ...blockForm, name: e.target.value })} placeholder="Block E - Narmada" className="input-field" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Code *</label>
              <input required value={blockForm.code} onChange={(e) => setBlockForm({ ...blockForm, code: e.target.value })} placeholder="BLK-E" className="input-field uppercase" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Total Rooms</label>
              <input type="number" min="1" value={blockForm.total_rooms} onChange={(e) => setBlockForm({ ...blockForm, total_rooms: e.target.value })} className="input-field" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Warden Name</label>
            <input value={blockForm.warden_name} onChange={(e) => setBlockForm({ ...blockForm, warden_name: e.target.value })} className="input-field" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setBlockModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create Block</button>
          </div>
        </form>
      </Modal>

      {/* Reusable Bulk Import Preview & Confirm Modal */}
      <BulkImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title={`Bulk Import ${activeTab === 'hostel' ? 'Hostel Students' : 'Day Scholars Requiring Food'}`}
        previewUrl={`/students/import/preview?student_type=${activeTab}`}
        confirmUrl="/students/import/confirm"
        mode="students"
        onSuccess={loadData}
      />
    </div>
  );
}
