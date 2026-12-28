import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import Modal from './Modal';
import api from '../services/api';

export default function BulkImportModal({
  open,
  onClose,
  title,
  previewUrl,
  confirmUrl,
  mode = 'students', // 'students' | 'attendance'
  acceptExt = '.csv,.xlsx',
  onSuccess,
}) {
  const [preview, setPreview] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [conflictMode, setConflictMode] = useState('skip'); // 'skip' | 'update'
  const [errorMsg, setErrorMsg] = useState('');

  const reset = () => {
    setPreview(null);
    setConflictMode('skip');
    setErrorMsg('');
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    try {
      const { data } = await api.post(previewUrl, fd);
      setPreview(data);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Failed to parse uploaded file');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const downloadErrorReport = () => {
    if (!preview) return;
    const badRows = preview.rows.filter((r) => !r.valid);
    const headers = ['row_number', 'register_number', 'errors'];
    const lines = [
      headers.join(','),
      ...badRows.map((r) =>
        [
          r.row_number,
          `"${(r.data?.register_number || '').replace(/"/g, '""')}"`,
          `"${(r.errors || []).join('; ').replace(/"/g, '""')}"`,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `foodbite_${mode}_import_errors.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirm = async () => {
    if (!preview) return;
    setConfirming(true);
    try {
      const payload =
        mode === 'students'
          ? { rows: preview.rows, conflict_mode: conflictMode }
          : { rows: preview.rows, overwrite_existing: conflictMode === 'update' };
      const { data } = await api.post(confirmUrl, payload);
      if (mode === 'students') {
        toast.success(
          `Import complete: ${data.created_count} added, ${data.updated_count} updated, ${data.skipped_count} skipped.`
        );
      } else {
        toast.success(
          `Attendance imported: ${data.added_count} added, ${data.updated_count} updated, ${data.skipped_count} skipped.`
        );
      }
      reset();
      onSuccess?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Import confirmation failed');
    } finally {
      setConfirming(false);
    }
  };

  const validCount =
    mode === 'students'
      ? preview?.valid_count || 0
      : (preview?.summary?.added || 0) + (preview?.summary?.updated || 0);
  const invalidCount =
    mode === 'students' ? preview?.invalid_count || 0 : preview?.summary?.rejected || 0;
  const duplicateOrUpdateCount =
    mode === 'students' ? preview?.duplicate_count || 0 : preview?.summary?.updated || 0;

  return (
    <Modal open={open} onClose={handleClose} title={title} maxWidth="max-w-4xl">
      <div className="space-y-5">
        {/* Upload Box */}
        <div className="rounded-2xl border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center">
          <FileSpreadsheet className="mx-auto h-9 w-9 text-[#064E3B] mb-2" />
          <p className="text-sm font-semibold text-[#0F172A]">
            Upload CSV or Excel (.xlsx) file to preview before saving
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            All column headers, duplicates, and required values are validated before any database write.
          </p>
          <label className="btn-primary mt-4 cursor-pointer text-xs">
            <Upload className="h-4 w-4" />
            {uploading ? 'Validating File...' : 'Select .CSV or .XLSX File'}
            <input type="file" accept={acceptExt} onChange={handleFileSelect} className="hidden" />
          </label>
        </div>

        {errorMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#DC2626]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {preview && (
          <>
            {/* Counts Summary */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
                <p className="text-[11px] font-semibold text-[#64748B]">Total Rows</p>
                <p className="font-heading text-xl font-bold text-[#0F172A]">{preview.total_rows}</p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <p className="text-[11px] font-semibold text-emerald-800">Valid Rows</p>
                <p className="font-heading text-xl font-bold text-emerald-800">{validCount}</p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                <p className="text-[11px] font-semibold text-amber-800">
                  {mode === 'students' ? 'Existing / Duplicates' : 'Existing to Update'}
                </p>
                <p className="font-heading text-xl font-bold text-amber-800">{duplicateOrUpdateCount}</p>
              </div>
              <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                <p className="text-[11px] font-semibold text-[#DC2626]">Invalid / Rejected</p>
                <p className="font-heading text-xl font-bold text-[#DC2626]">{invalidCount}</p>
              </div>
            </div>

            {/* Conflict Strategy + Error Download */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <span className="font-semibold text-[#0F172A]">When record already exists:</span>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="conflictMode"
                    checked={conflictMode === 'skip'}
                    onChange={() => setConflictMode('skip')}
                  />
                  Skip existing records
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="conflictMode"
                    checked={conflictMode === 'update'}
                    onChange={() => setConflictMode('update')}
                  />
                  {mode === 'students'
                    ? 'Update existing records'
                    : 'Overwrite existing attendance'}
                </label>
              </div>
              {invalidCount > 0 && (
                <button type="button" onClick={downloadErrorReport} className="btn-secondary text-xs shrink-0">
                  <Download className="h-3.5 w-3.5 text-[#DC2626]" />
                  Download Error Report
                </button>
              )}
            </div>

            {/* Preview Table */}
            <div className="max-h-72 overflow-auto rounded-xl border border-[#E2E8F0]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B] uppercase">
                  <tr>
                    <th className="px-3 py-2">Row</th>
                    <th className="px-3 py-2">Register No</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">{mode === 'students' ? 'Email / Dept' : 'Date / Status'}</th>
                    <th className="px-3 py-2">Validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {preview.rows.map((r) => (
                    <tr
                      key={r.row_number}
                      className={
                        !r.valid
                          ? 'bg-red-50/70'
                          : r.is_duplicate || r.action === 'update'
                          ? 'bg-amber-50/60'
                          : 'bg-white'
                      }
                    >
                      <td className="px-3 py-2 font-mono">{r.row_number}</td>
                      <td className="px-3 py-2 font-mono font-semibold">{r.data?.register_number || '-'}</td>
                      <td className="px-3 py-2 font-medium">{r.data?.full_name || '-'}</td>
                      <td className="px-3 py-2">
                        {mode === 'students' ? (
                          <span>{r.data?.email} · {r.data?.department}</span>
                        ) : (
                          <span>{r.data?.date} · <strong className="capitalize">{r.data?.status}</strong></span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {r.valid ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {r.is_duplicate || r.action === 'update' ? 'Duplicate/Existing' : 'Valid'}
                          </span>
                        ) : (
                          <span className="text-[#DC2626] font-medium">{(r.errors || []).join('; ')}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button type="button" onClick={handleClose} className="btn-secondary">
                Cancel
              </button>
              <button
                type="button"
                disabled={confirming || validCount === 0}
                onClick={handleConfirm}
                className="btn-primary"
              >
                {confirming ? 'Importing...' : `Confirm & Import (${validCount} valid row${validCount === 1 ? '' : 's'})`}
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
