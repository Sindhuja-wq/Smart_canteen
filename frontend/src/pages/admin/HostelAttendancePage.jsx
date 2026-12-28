import {
  AlertTriangle,
  CheckCircle2,
  Download,
  History,
  RotateCcw,
  Save,
  Search,
  Upload,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { toast } from 'sonner';
import BulkImportModal from '../../components/BulkImportModal';
import Modal from '../../components/Modal';
import api from '../../services/api';

const DEPARTMENTS = ['CSE', 'ECE', 'EEE', 'MECH', 'CIVIL', 'IT', 'AI&DS', 'MBA'];

export default function HostelAttendancePage() {
  const [activeTab, setActiveTab] = useState('hostel'); // 'hostel' | 'day_scholar'
  const [attDate, setAttDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [blockFilter, setBlockFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [sectionFilter, setSectionFilter] = useState('');
  const [search, setSearch] = useState('');

  const [blocks, setBlocks] = useState([]);
  const [data, setData] = useState(null);
  const [edits, setEdits] = useState({});
  const [originalMap, setOriginalMap] = useState({});
  const [saving, setSaving] = useState(false);

  const [confirmBulk, setConfirmBulk] = useState(null); // 'present' | 'absent' | null
  const [importOpen, setImportOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState([]);

  const loadData = async () => {
    try {
      const [bRes, aRes] = await Promise.all([
        api.get('/students/blocks'),
        api.get('/attendance', {
          params: {
            attendance_date: attDate,
            student_type: activeTab,
            hostel_block_id: activeTab === 'hostel' && blockFilter ? blockFilter : undefined,
            department: deptFilter || undefined,
            year: yearFilter || undefined,
            section: sectionFilter || undefined,
            search: search || undefined,
          },
        }),
      ]);
      setBlocks(bRes.data);
      setData(aRes.data);
      const map = {};
      for (const rec of aRes.data.records) {
        map[rec.student_id] = rec.status;
      }
      setOriginalMap(map);
      setEdits(map);
    } catch {
      toast.error('Failed to load attendance records');
    }
  };

  useEffect(() => {
    loadData();
  }, [attDate, activeTab, blockFilter, deptFilter, yearFilter, sectionFilter]);

  const loadHistory = async () => {
    const res = await api.get('/attendance/history', { params: { days: 14, student_type: activeTab } });
    setHistory(res.data);
    setHistoryOpen(true);
  };

  const setStudentStatus = (studentId, nextStatus) => {
    setEdits((prev) => ({ ...prev, [studentId]: nextStatus }));
  };

  const applyBulkMark = () => {
    if (!confirmBulk) return;
    setEdits((prev) => {
      const next = { ...prev };
      (data?.records || []).forEach((r) => {
        next[r.student_id] = confirmBulk;
      });
      return next;
    });
    toast.info(`Marked all displayed students as ${confirmBulk}. Click Save Attendance to persist.`);
    setConfirmBulk(null);
  };

  const clearUnsavedChanges = () => {
    setEdits({ ...originalMap });
    toast.info('Reverted unsaved changes');
  };

  const handleSave = async () => {
    const toSave = Object.entries(edits)
      .filter(([, st]) => st === 'present' || st === 'absent')
      .map(([sid, st]) => ({ student_id: Number(sid), status: st }));
    if (toSave.length === 0) {
      toast.warning('Select Present or Absent for at least one student before saving.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post('/attendance/mark', {
        attendance_date: attDate,
        records: toSave,
      });
      toast.success(res.data.message);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to save attendance');
    } finally {
      setSaving(false);
    }
  };

  const downloadFile = async (endpoint, filename) => {
    const res = await api.get(endpoint, {
      params: {
        attendance_date: attDate,
        student_type: activeTab,
        file_format: filename.endsWith('.xlsx') ? 'xlsx' : 'csv',
        hostel_block_id: activeTab === 'hostel' && blockFilter ? blockFilter : undefined,
        department: deptFilter || undefined,
        year: yearFilter || undefined,
        section: sectionFilter || undefined,
      },
      responseType: 'blob',
    });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const liveCounts = (data?.records || []).reduce(
    (acc, r) => {
      const st = edits[r.student_id] || 'not_marked';
      acc[st] = (acc[st] || 0) + 1;
      return acc;
    },
    { present: 0, absent: 0, not_marked: 0 }
  );

  const hasUnsaved = JSON.stringify(edits) !== JSON.stringify(originalMap);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F172A]">Attendance Management</h1>
          <p className="text-sm text-[#64748B]">
            Mark Present or Absent for Hostel Students and Day Scholars Requiring Food. Saving updates demand calculations automatically.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={loadHistory} className="btn-secondary text-xs">
            <History className="h-4 w-4" /> View Attendance History
          </button>
          <button type="button" onClick={() => setImportOpen(true)} className="btn-accent text-xs">
            <Upload className="h-4 w-4" /> Upload CSV / Excel
          </button>
          <button type="button" onClick={handleSave} disabled={saving} className="btn-primary text-xs">
            <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Attendance'}
          </button>
        </div>
      </div>

      {/* Tabs */}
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

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadFile('/attendance/template', `foodbite_attendance_${activeTab}_template.xlsx`)}
            className="btn-secondary px-3 py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5" /> Download Template (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => downloadFile('/attendance/export', `foodbite_attendance_${activeTab}_export.xlsx`)}
            className="btn-secondary px-3 py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5" /> Export Attendance
          </button>
        </div>
      </div>

      {/* Warning Banner */}
      {liveCounts.not_marked > 0 && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="h-5 w-5 shrink-0 text-[#F59E0B]" />
          <span>
            <strong>{liveCounts.not_marked}</strong> student(s) in this view are currently <strong>Not Yet Marked</strong> for {attDate}. Unmarked students are not assumed absent or present.
          </span>
        </div>
      )}

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="card p-4">
          <p className="text-xs font-semibold text-[#64748B]">Total Students</p>
          <p className="mt-1 font-heading text-2xl font-bold text-[#0F172A]">{data?.total_students ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-xs font-semibold text-emerald-800">Present</p>
          <p className="mt-1 font-heading text-2xl font-bold text-emerald-800">{liveCounts.present}</p>
        </div>
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
          <p className="text-xs font-semibold text-[#DC2626]">Absent</p>
          <p className="mt-1 font-heading text-2xl font-bold text-[#DC2626]">{liveCounts.absent}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-100 p-4">
          <p className="text-xs font-semibold text-slate-700">Not Yet Marked</p>
          <p className="mt-1 font-heading text-2xl font-bold text-slate-800">{liveCounts.not_marked}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Date</label>
          <input type="date" value={attDate} onChange={(e) => setAttDate(e.target.value)} className="input-field" />
        </div>
        {activeTab === 'hostel' && (
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Hostel Block</label>
            <select value={blockFilter} onChange={(e) => setBlockFilter(e.target.value)} className="input-field">
              <option value="">All Blocks</option>
              {blocks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Department</label>
          <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="input-field">
            <option value="">All Depts</option>
            {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Year</label>
          <select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} className="input-field">
            <option value="">All Years</option>
            {[1, 2, 3, 4].map((y) => <option key={y} value={y}>Year {y}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Section</label>
          <input
            type="text"
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            placeholder="All"
            className="input-field uppercase"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Search</label>
          <div className="flex gap-1.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-3 h-4 w-4 text-[#64748B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadData()}
                placeholder="Name / Reg No"
                className="input-field pl-8"
              />
            </div>
            <button type="button" onClick={loadData} className="btn-secondary px-3 text-xs">Go</button>
          </div>
        </div>
      </div>

      {/* Bulk Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!data?.records?.length}
            onClick={() => setConfirmBulk('present')}
            className="btn-secondary text-xs"
          >
            <CheckCircle2 className="h-4 w-4 text-[#10B981]" /> Mark All Present
          </button>
          <button
            type="button"
            disabled={!data?.records?.length}
            onClick={() => setConfirmBulk('absent')}
            className="btn-secondary text-xs"
          >
            <XCircle className="h-4 w-4 text-[#DC2626]" /> Mark All Absent
          </button>
          {hasUnsaved && (
            <button type="button" onClick={clearUnsavedChanges} className="btn-secondary text-xs">
              <RotateCcw className="h-4 w-4" /> Clear Unsaved Changes
            </button>
          )}
        </div>
        {hasUnsaved && (
          <span className="text-xs font-semibold text-[#F59E0B]">
            Unsaved changes pending — click Save Attendance to apply.
          </span>
        )}
      </div>

      {/* Attendance Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold uppercase text-[#64748B]">
              <tr>
                <th className="px-4 py-3 w-14">S.No</th>
                <th className="px-4 py-3">Register No</th>
                <th className="px-4 py-3">Student Name</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Year</th>
                <th className="px-4 py-3">Food Preference</th>
                <th className="px-4 py-3 text-center">Present</th>
                <th className="px-4 py-3 text-center">Absent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {!data?.records?.length ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-[#64748B]">
                    No active students found in this group. Add students in Student Management first.
                  </td>
                </tr>
              ) : (
                data.records.map((rec) => {
                  const st = edits[rec.student_id] || 'not_marked';
                  return (
                    <tr key={rec.student_id} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3 text-xs text-[#64748B]">{rec.serial_no}</td>
                      <td className="px-4 py-3 font-mono text-xs font-bold text-[#0F172A]">{rec.register_number}</td>
                      <td className="px-4 py-3 font-semibold text-[#0F172A]">{rec.full_name}</td>
                      <td className="px-4 py-3 text-xs text-[#475569]">{rec.department} ({rec.section})</td>
                      <td className="px-4 py-3 text-xs text-[#475569]">Year {rec.year}</td>
                      <td className="px-4 py-3 text-xs font-medium text-[#0F172A]">{rec.food_preference}</td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => setStudentStatus(rec.student_id, 'present')}
                          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold border transition-all ${
                            st === 'present'
                              ? 'bg-[#10B981] text-white border-[#10B981] shadow-sm'
                              : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#10B981]'
                          }`}
                        >
                          Present
                        </button>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => setStudentStatus(rec.student_id, 'absent')}
                          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold border transition-all ${
                            st === 'absent'
                              ? 'bg-[#DC2626] text-white border-[#DC2626] shadow-sm'
                              : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#DC2626]'
                          }`}
                        >
                          Absent
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bulk Confirmation Modal */}
      <Modal
        open={!!confirmBulk}
        onClose={() => setConfirmBulk(null)}
        title={`Confirm Mark All ${confirmBulk === 'present' ? 'Present' : 'Absent'}`}
      >
        <div className="space-y-4">
          <p className="text-sm text-[#0F172A]">
            Are you sure you want to mark all <strong>{data?.records?.length || 0}</strong> displayed students as{' '}
            <strong className="uppercase">{confirmBulk}</strong> for <strong>{attDate}</strong>?
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setConfirmBulk(null)} className="btn-secondary">
              Cancel
            </button>
            <button
              type="button"
              onClick={applyBulkMark}
              className={confirmBulk === 'absent' ? 'btn-danger' : 'btn-primary'}
            >
              Confirm Bulk Selection
            </button>
          </div>
        </div>
      </Modal>

      {/* Attendance Bulk Import Modal */}
      <BulkImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title={`Import Attendance (${activeTab === 'hostel' ? 'Hostel Students' : 'Day Scholars'})`}
        previewUrl={`/attendance/import/preview?student_type=${activeTab}`}
        confirmUrl="/attendance/import/confirm"
        mode="attendance"
        onSuccess={loadData}
      />

      {/* Attendance History Modal */}
      <Modal open={historyOpen} onClose={() => setHistoryOpen(false)} title="14-Day Attendance History" maxWidth="max-w-3xl">
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={history}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="present" stackId="a" name="Present" fill="#10B981" />
              <Bar dataKey="absent" stackId="a" name="Absent" fill="#DC2626" />
              <Bar dataKey="not_marked" stackId="a" name="Not Marked" fill="#CBD5E1" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Modal>
    </div>
  );
}
