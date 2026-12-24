'use client';

import { useMemo, useState } from 'react';
import { getActiveStaffMembers } from '@/lib/staffAuth';
import {
  importContactsBulk,
  parseBulkFile,
  previewBulkImport,
  type BulkRow,
} from '@/lib/staffContacts';

interface StaffBulkUploadModalProps {
  defaultAssignedToId: string;
  isAdmin?: boolean;
  onClose: () => void;
  onImported?: () => void;
}

type ModalStep = 'upload' | 'confirm' | 'done';

export default function StaffBulkUploadModal({
  defaultAssignedToId,
  isAdmin = false,
  onClose,
  onImported,
}: StaffBulkUploadModalProps) {
  const activeStaff = useMemo(() => getActiveStaffMembers(), []);
  const initialAssignee = isAdmin
    ? activeStaff[0]?.id ?? defaultAssignedToId
    : defaultAssignedToId;

  const [step, setStep] = useState<ModalStep>('upload');
  const [fileName, setFileName] = useState('');
  const [assigneeId, setAssigneeId] = useState(initialAssignee);
  const [rows, setRows] = useState<BulkRow[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<{
    imported: number;
    skipped: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const preview = useMemo(() => {
    if (!rows.length) return null;
    return previewBulkImport(rows, assigneeId, {
      staffOnlyAssignSelf: !isAdmin,
    });
  }, [rows, assigneeId, isAdmin]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setImportError(null);
    setImportSummary(null);
    setFileName(file.name);
    const result = await parseBulkFile(file);
    setLoading(false);
    if (!result.ok) {
      setParseErrors([result.error]);
      setRows([]);
      return;
    }
    setRows(result.rows);
    setParseErrors(result.errors);
  };

  const handleConfirmImport = async () => {
    if (!rows.length || !preview || preview.toImport.length === 0) return;
    setSubmitting(true);
    setImportError(null);
    const res = await importContactsBulk(rows, assigneeId, {
      staffOnlyAssignSelf: !isAdmin,
    });
    setSubmitting(false);

    if (!res.ok) {
      setImportError(res.error || 'Failed to upload contacts. Please try again.');
      return;
    }

    setImportSummary({ imported: res.imported, skipped: res.skipped });
    setStep('done');
    onImported?.();
  };

  const canProceedToConfirm = Boolean(rows.length > 0 && preview && preview.toImport.length > 0 && assigneeId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
      onClick={submitting ? undefined : onClose}
    >
      <div
        className="bg-white rounded-3xl border border-gray-100 shadow-xl w-full max-w-xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold text-gray-900 text-base">
              {step === 'upload' && 'Bulk upload contacts'}
              {step === 'confirm' && 'Confirm bulk contact upload'}
              {step === 'done' && 'Bulk upload complete'}
            </h3>
            <p className="text-xs text-gray-500 mt-1">
              {step === 'upload' &&
                `CSV or Excel — columns: name, phone, email, city, notes${isAdmin ? ', assigned_username' : ''}.`}
              {step === 'confirm' &&
                'Please verify the contact count and staff assignment before saving to the database.'}
              {step === 'done' && 'Contacts have been synced to the server.'}
            </p>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 shrink-0">
            {step === 'upload' ? 'Step 1 of 2' : step === 'confirm' ? 'Step 2 of 2' : 'Done'}
          </span>
        </div>

        {/* STEP 1: FILE SELECTION & ASSIGNEE */}
        {step === 'upload' && (
          <div className="mt-4 space-y-4">
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
              Each phone number can only exist once company-wide — duplicates are automatically skipped.
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <a
                href="/staff-contacts-sample.csv"
                download="staff-contacts-sample.csv"
                className="text-xs font-medium text-gray-800 underline underline-offset-2 hover:text-gray-600"
              >
                Download sample CSV
              </a>
            </div>

            {isAdmin && (
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Default staff assignee (for rows without assigned_username)
                </label>
                <select
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-gray-400"
                >
                  {activeStaff.length === 0 ? (
                    <option value={defaultAssignedToId}>No active staff found</option>
                  ) : (
                    activeStaff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} (@{s.username})
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}

            <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50/70 p-4">
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleFile}
                className="w-full text-sm text-gray-700"
              />
              {fileName && !loading && (
                <p className="text-xs text-gray-500 mt-2">Loaded file: {fileName}</p>
              )}
            </div>

            {loading && <p className="text-sm text-gray-500">Reading file…</p>}

            {preview && (
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-2xl bg-emerald-50 border border-emerald-100 p-3 text-center">
                  <p className="text-[11px] font-medium text-emerald-700">Ready to import</p>
                  <p className="text-lg font-bold text-emerald-900 mt-0.5">
                    {preview.toImport.length}
                  </p>
                </div>
                <div className="rounded-2xl bg-amber-50 border border-amber-100 p-3 text-center">
                  <p className="text-[11px] font-medium text-amber-700">Duplicates / Invalid</p>
                  <p className="text-lg font-bold text-amber-900 mt-0.5">
                    {preview.duplicates.length}
                  </p>
                </div>
                <div className="rounded-2xl bg-gray-50 border border-gray-200 p-3 text-center">
                  <p className="text-[11px] font-medium text-gray-600">Total rows parsed</p>
                  <p className="text-lg font-bold text-gray-900 mt-0.5">{rows.length}</p>
                </div>
              </div>
            )}

            {parseErrors.length > 0 && (
              <ul className="text-xs text-amber-800 bg-amber-50 rounded-xl p-3 space-y-1 max-h-24 overflow-y-auto">
                {parseErrors.slice(0, 8).map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
                {parseErrors.length > 8 && (
                  <li className="text-amber-700 font-medium">
                    +{parseErrors.length - 8} more parse notices…
                  </li>
                )}
              </ul>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                disabled={!canProceedToConfirm}
                onClick={() => setStep('confirm')}
                className="flex-1 bg-gray-900 hover:bg-gray-800 disabled:opacity-50 text-white py-2.5 rounded-2xl text-sm font-medium"
              >
                Review &amp; Confirm ({preview?.toImport.length ?? 0})
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-2xl text-sm border border-gray-200 hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: EXPLICIT CONFIRMATION */}
        {step === 'confirm' && preview && (
          <div className="mt-4 space-y-4">
            <div className="rounded-2xl bg-blue-50 border border-blue-100 p-3.5 text-sm text-blue-950">
              You are about to import{' '}
              <span className="font-bold">{preview.toImport.length}</span> new contact
              {preview.toImport.length !== 1 ? 's' : ''}
              {fileName ? ` from "${fileName}"` : ''}.
              {preview.duplicates.length > 0 && (
                <span className="block text-xs text-blue-800 mt-1">
                  {preview.duplicates.length} duplicate or invalid row
                  {preview.duplicates.length !== 1 ? 's' : ''} will be skipped automatically.
                </span>
              )}
            </div>

            {preview.warnings.length > 0 && (
              <ul className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-xl p-3 space-y-1 max-h-24 overflow-y-auto">
                {preview.warnings.slice(0, 5).map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
                {preview.warnings.length > 5 && (
                  <li>+{preview.warnings.length - 5} more warnings…</li>
                )}
              </ul>
            )}

            <div className="rounded-2xl border border-gray-100 overflow-hidden">
              <div className="bg-gray-50 px-3 py-2 text-[11px] font-semibold text-gray-500 uppercase tracking-wide flex justify-between">
                <span>Preview (first {Math.min(8, preview.toImport.length)} contacts)</span>
                <span>Total: {preview.toImport.length}</span>
              </div>
              <div className="max-h-52 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-gray-100 text-gray-500">
                      <th className="p-2 text-left">Name</th>
                      <th className="p-2 text-left">Phone</th>
                      <th className="p-2 text-left">City</th>
                      <th className="p-2 text-left">Assigned To</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {preview.toImport.slice(0, 8).map((item) => (
                      <tr key={item.rowNumber}>
                        <td className="p-2 font-medium text-gray-900">{item.row.name}</td>
                        <td className="p-2 text-gray-600 whitespace-nowrap">{item.normalizedPhone}</td>
                        <td className="p-2 text-gray-500">{item.row.city || '—'}</td>
                        <td className="p-2 text-gray-700 font-medium">{item.assignedToName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {preview.toImport.length > 8 && (
                  <p className="p-2 text-center text-gray-400 border-t border-gray-50">
                    +{preview.toImport.length - 8} more contact{preview.toImport.length - 8 !== 1 ? 's' : ''}
                  </p>
                )}
              </div>
            </div>

            {preview.duplicates.length > 0 && (
              <details className="rounded-xl border border-amber-100 bg-amber-50/60 p-3 text-xs">
                <summary className="cursor-pointer font-medium text-amber-900">
                  View {preview.duplicates.length} skipped duplicate/invalid row
                  {preview.duplicates.length !== 1 ? 's' : ''}
                </summary>
                <ul className="mt-2 space-y-1 max-h-28 overflow-y-auto text-amber-800">
                  {preview.duplicates.slice(0, 15).map((d, idx) => (
                    <li key={idx}>
                      Row {d.rowNumber} ({d.name} · {d.phone}): {d.reason}
                    </li>
                  ))}
                  {preview.duplicates.length > 15 && (
                    <li>+{preview.duplicates.length - 15} more…</li>
                  )}
                </ul>
              </details>
            )}

            {importError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-100 rounded-xl p-3">
                {importError}
              </p>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep('upload')}
                className="px-4 py-2.5 rounded-2xl text-sm border border-gray-200 hover:bg-gray-50 disabled:opacity-50"
              >
                Back
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmImport}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white py-2.5 rounded-2xl text-sm font-semibold"
              >
                {submitting
                  ? 'Uploading contacts…'
                  : `Confirm & Upload ${preview.toImport.length} Contact${preview.toImport.length !== 1 ? 's' : ''}`}
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: SUCCESS SUMMARY */}
        {step === 'done' && importSummary && (
          <div className="mt-4 space-y-4">
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900">
              <p className="font-semibold">
                Successfully uploaded {importSummary.imported} contact
                {importSummary.imported !== 1 ? 's' : ''}.
              </p>
              {importSummary.skipped > 0 && (
                <p className="text-xs text-emerald-800 mt-1">
                  Skipped {importSummary.skipped} duplicate or invalid row
                  {importSummary.skipped !== 1 ? 's' : ''}.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full bg-gray-900 hover:bg-gray-800 text-white py-2.5 rounded-2xl text-sm font-medium"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
