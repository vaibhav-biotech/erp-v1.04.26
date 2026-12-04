'use client';

import React, { useRef, useState } from 'react';
import { 
  FiX, 
  FiUpload, 
  FiFileText, 
  FiDownload, 
  FiCheckCircle, 
  FiAlertTriangle, 
  FiRefreshCw, 
  FiImage 
} from 'react-icons/fi';
import * as XLSX from 'xlsx';
import { buildApiUrl, getApiHeaders } from '@/lib/storeConfig';

interface BulkImageUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploadComplete?: () => void;
}

interface ParsedImageRow {
  name: string;
  category: string;
  subcategory: string;
  images: string[];
}

interface UpdatedProduct {
  row: number;
  productId: string;
  name: string;
  category: string;
  subcategory: string;
  imageCount: number;
  images: string[];
}

interface UnmatchedProduct {
  row: number;
  name: string;
  category: string;
  subcategory: string;
  reason: string;
}

interface UpdateResultSummary {
  total: number;
  updatedCount: number;
  unmatchedCount: number;
  updated: UpdatedProduct[];
  unmatched: UnmatchedProduct[];
}

interface BatchProgress {
  processed: number;
  total: number;
  currentBatch: number;
  totalBatches: number;
  updatedSoFar: number;
  unmatchedSoFar: number;
}

const BULK_IMAGE_BATCH_SIZE = 5;

export default function BulkImageUpdateModal({ isOpen, onClose, onUploadComplete }: BulkImageUpdateModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedImageRow[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [progress, setProgress] = useState<BatchProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<UpdateResultSummary | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const cancelRef = useRef(false);

  if (!isOpen) return null;

  // 1. Download Sample Excel Template
  const handleDownloadTemplate = () => {
    const sampleData = [
      {
        'Names': 'Monstera Deliciosa',
        'Category': 'Indoor Plants',
        'Subcategory': 'indoor-plants',
        'Images Link': 'https://drive.google.com/uc?id=GOOGLE_DRIVE_ID_1, https://drive.google.com/uc?id=GOOGLE_DRIVE_ID_2',
      },
      {
        'Names': 'Snake Plant',
        'Category': 'Indoor Plants',
        'Subcategory': 'low-maintenance',
        'Images Link': 'https://drive.google.com/uc?id=GOOGLE_DRIVE_ID_3',
      },
      {
        'Names': 'Areca Palm',
        'Category': 'Air Purifying Plants',
        'Subcategory': 'air-purifying',
        'Images Link': 'https://drive.google.com/uc?id=GOOGLE_DRIVE_ID_4',
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(sampleData);
    worksheet['!cols'] = [
      { wch: 30 }, // Names
      { wch: 25 }, // Category
      { wch: 25 }, // Subcategory
      { wch: 60 }, // Images Link
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Bulk_Image_Update');
    XLSX.writeFile(workbook, 'Bulk_Image_Update_Template.xlsx');
  };

  // Helper to extract column value case-insensitively
  const getColVal = (row: Record<string, unknown>, ...keys: string[]): unknown => {
    for (const key of keys) {
      if (row[key] !== undefined && row[key] !== null) return row[key];
      const match = Object.keys(row).find(
        (k) => k.toLowerCase().replace(/[^a-z0-9]/g, '') === key.toLowerCase().replace(/[^a-z0-9]/g, '')
      );
      if (match && row[match] !== undefined && row[match] !== null) return row[match];
    }
    return '';
  };

  // 2. Parse uploaded file (.xlsx, .xls, .csv)
  const parseFile = async (selectedFile: File) => {
    setError(null);
    setResult(null);
    setFile(selectedFile);

    try {
      const buffer = await selectedFile.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const sheetName = workbook.SheetNames[0];

      if (!sheetName) {
        throw new Error('No sheets found in the uploaded file');
      }

      const worksheet = workbook.Sheets[sheetName];
      const rawData = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { defval: '', raw: false });

      if (!rawData || rawData.length === 0) {
        throw new Error('The uploaded sheet is empty or contains no valid rows');
      }

      const rows: ParsedImageRow[] = [];
      const parseErrors: string[] = [];

      rawData.forEach((row, idx) => {
        const name = String(getColVal(row, 'Names', 'Name', 'ProductName', 'Product Name')).trim();
        const category = String(getColVal(row, 'Category', 'category', 'CategoryName')).trim();
        const subcategory = String(getColVal(row, 'Subcategory', 'subcategory', 'SubCategory')).trim();
        const imagesRaw = String(
          getColVal(row, 'Images Link', 'ImagesLink', 'Images', 'Image URLs', 'images', 'imageUrls')
        ).trim();

        if (!name && !category && !subcategory && !imagesRaw) {
          return; // Skip empty row
        }

        if (!name) {
          parseErrors.push(`Row ${idx + 2}: Product Name is missing`);
          return;
        }
        if (!category) {
          parseErrors.push(`Row ${idx + 2}: Category is missing`);
          return;
        }
        if (!subcategory) {
          parseErrors.push(`Row ${idx + 2}: Subcategory is missing`);
          return;
        }

        const images = imagesRaw
          .split(/[,|\n]/)
          .map((url) => url.trim())
          .filter(Boolean);

        if (images.length === 0) {
          parseErrors.push(`Row ${idx + 2}: No image links provided for "${name}"`);
          return;
        }

        rows.push({
          name,
          category,
          subcategory,
          images,
        });
      });

      if (rows.length === 0) {
        throw new Error(
          parseErrors.length > 0
            ? parseErrors.slice(0, 3).join(', ')
            : 'No valid rows found. Please check columns: Names, Category, Subcategory, Images Link.'
        );
      }

      setParsedRows(rows);
    } catch (err: unknown) {
      console.error('Failed to parse file:', err);
      const message = err instanceof Error ? err.message : 'Failed to read file. Please verify it is a valid Excel or CSV file.';
      setError(message);
      setParsedRows([]);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setDragActive(true);
    else if (e.type === 'dragleave') setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      void parseFile(e.dataTransfer.files[0]);
    }
  };

  // 3. Process Bulk Update via Backend in small batches to avoid 504 Gateway Timeouts
  const handleStartUpdate = async () => {
    if (parsedRows.length === 0) return;

    cancelRef.current = false;
    setIsStopping(false);
    setIsProcessing(true);
    setError(null);
    setResult(null);

    const total = parsedRows.length;
    const totalBatches = Math.ceil(total / BULK_IMAGE_BATCH_SIZE);
    const allUpdated: UpdatedProduct[] = [];
    const allUnmatched: UnmatchedProduct[] = [];
    let processedCount = 0;

    setProgress({
      processed: 0,
      total,
      currentBatch: 1,
      totalBatches,
      updatedSoFar: 0,
      unmatchedSoFar: 0,
    });

    try {
      const adminToken = localStorage.getItem('adminToken');
      const headers: Record<string, string> = {
        ...getApiHeaders(adminToken || undefined),
        'Content-Type': 'application/json',
      };
      if (adminToken) {
        headers['Authorization'] = `Bearer ${adminToken}`;
      }

      for (let batchIndex = 0; batchIndex < totalBatches; batchIndex++) {
        if (cancelRef.current) {
          setError(`Upload stopped after ${processedCount} of ${total} products. Completed updates were saved.`);
          break;
        }

        const start = batchIndex * BULK_IMAGE_BATCH_SIZE;
        const batch = parsedRows.slice(start, start + BULK_IMAGE_BATCH_SIZE);

        setProgress({
          processed: processedCount,
          total,
          currentBatch: batchIndex + 1,
          totalBatches,
          updatedSoFar: allUpdated.length,
          unmatchedSoFar: allUnmatched.length,
        });

        try {
          const response = await fetch(buildApiUrl('/api/products/bulk-image-update'), {
            method: 'POST',
            headers,
            body: JSON.stringify({ products: batch }),
          });

          const rawText = await response.text();
          type BatchApiResponse = {
            success?: boolean;
            error?: string;
            updated?: UpdatedProduct[];
            unmatched?: UnmatchedProduct[];
          };
          let data: BatchApiResponse | null = null;
          try {
            data = rawText ? (JSON.parse(rawText) as BatchApiResponse) : null;
          } catch {
            data = null;
          }

          if (response.status === 401 || response.status === 403) {
            throw new Error(data?.error || 'Authentication failed. Please sign in again and retry.');
          }

          if (!response.ok || !data?.success) {
            const reason =
              data?.error ||
              (response.status === 504
                ? 'Server gateway timed out (HTTP 504) while uploading images for this batch'
                : `Server error (HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ''})`);

            batch.forEach((row, idx) => {
              allUnmatched.push({
                row: start + idx + 1,
                name: row.name,
                category: row.category,
                subcategory: row.subcategory,
                reason,
              });
            });
          } else {
            const batchUpdated: UpdatedProduct[] = Array.isArray(data.updated) ? data.updated : [];
            const batchUnmatched: UnmatchedProduct[] = Array.isArray(data.unmatched) ? data.unmatched : [];

            batchUpdated.forEach((item) => {
              allUpdated.push({
                ...item,
                row: start + (item.row || 1),
              });
            });

            batchUnmatched.forEach((item) => {
              allUnmatched.push({
                ...item,
                row: start + (item.row || 1),
              });
            });
          }
        } catch (batchErr: unknown) {
          const errMessage = batchErr instanceof Error ? batchErr.message : '';
          if (errMessage.includes('Authentication failed')) {
            throw batchErr;
          }
          const reason = errMessage || 'Network error while processing batch';
          batch.forEach((row, idx) => {
            allUnmatched.push({
              row: start + idx + 1,
              name: row.name,
              category: row.category,
              subcategory: row.subcategory,
              reason,
            });
          });
        }

        processedCount += batch.length;
        setProgress({
          processed: processedCount,
          total,
          currentBatch: Math.min(batchIndex + 1, totalBatches),
          totalBatches,
          updatedSoFar: allUpdated.length,
          unmatchedSoFar: allUnmatched.length,
        });
      }

      setResult({
        total: processedCount || total,
        updatedCount: allUpdated.length,
        unmatchedCount: allUnmatched.length,
        updated: allUpdated,
        unmatched: allUnmatched,
      });

      if (onUploadComplete && allUpdated.length > 0) {
        onUploadComplete();
      }
    } catch (err: unknown) {
      console.error('Bulk Image Update Error:', err);
      const message = err instanceof Error ? err.message : 'An unexpected error occurred while updating images';
      setError(message);
    } finally {
      setIsProcessing(false);
      setIsStopping(false);
      setProgress(null);
    }
  };

  const handleStopUpdate = () => {
    cancelRef.current = true;
    setIsStopping(true);
  };

  const handleReset = () => {
    cancelRef.current = false;
    setFile(null);
    setParsedRows([]);
    setResult(null);
    setError(null);
    setProgress(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl flex flex-col max-h-[90vh] overflow-hidden border border-gray-100">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-100 bg-gray-50/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
              <FiImage size={22} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">Bulk Image Update</h2>
              <p className="text-sm text-gray-500">
                Match existing products by Name, Category, and Subcategory, then replace their images on AWS S3.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-200/60 rounded-full transition-colors text-gray-400 hover:text-gray-700"
            disabled={isProcessing}
          >
            <FiX size={20} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-6">
          {error && (
            <div className="p-4 bg-red-50 text-red-700 rounded-xl text-sm border border-red-200 flex items-center gap-3">
              <FiAlertTriangle className="shrink-0 text-red-500" size={18} />
              <span>{error}</span>
            </div>
          )}

          {/* Live Batch Progress Bar */}
          {isProcessing && progress && (
            <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-xl flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="font-semibold text-indigo-950 flex items-center gap-2">
                  <FiRefreshCw className="animate-spin text-indigo-600" size={16} />
                  <span>
                    {isStopping
                      ? 'Stopping after current batch finishes...'
                      : `Uploading Batch ${progress.currentBatch} of ${progress.totalBatches}`}
                  </span>
                </div>
                <span className="font-mono text-xs font-semibold text-indigo-700">
                  {progress.processed} / {progress.total} products ({Math.round((progress.processed / Math.max(progress.total, 1)) * 100)}%)
                </span>
              </div>
              <div className="w-full h-2.5 bg-indigo-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-600 transition-all duration-300 rounded-full"
                  style={{ width: `${Math.min(100, Math.round((progress.processed / Math.max(progress.total, 1)) * 100))}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-800">
                <div className="flex items-center gap-4">
                  <span className="text-emerald-700 font-semibold">Updated: {progress.updatedSoFar}</span>
                  <span className="text-amber-700 font-semibold">Unmatched / Skipped: {progress.unmatchedSoFar}</span>
                </div>
                <span className="text-indigo-600">Processing {BULK_IMAGE_BATCH_SIZE} products per request to prevent timeouts</span>
              </div>
            </div>
          )}

          {/* Result Summary View */}
          {result ? (
            <div className="flex flex-col gap-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 text-center">
                  <div className="text-sm text-gray-500 font-medium">Total Rows</div>
                  <div className="text-2xl font-bold text-gray-900 mt-1">{result.total}</div>
                </div>
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                  <div className="text-sm text-emerald-600 font-medium">Successfully Updated</div>
                  <div className="text-2xl font-bold text-emerald-700 mt-1">{result.updatedCount}</div>
                </div>
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-center">
                  <div className="text-sm text-amber-600 font-medium">Unmatched / Skipped</div>
                  <div className="text-2xl font-bold text-amber-700 mt-1">{result.unmatchedCount}</div>
                </div>
              </div>

              {/* Updated Products Table */}
              {result.updated.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-2 flex items-center gap-2">
                    <FiCheckCircle className="text-emerald-500" />
                    Updated Products ({result.updated.length})
                  </h3>
                  <div className="border border-gray-200 rounded-xl overflow-hidden max-h-48 overflow-y-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-gray-50 text-gray-600 text-xs uppercase font-semibold border-b">
                        <tr>
                          <th className="p-3">Product Name</th>
                          <th className="p-3">Category</th>
                          <th className="p-3">Subcategory</th>
                          <th className="p-3 text-right">Images Uploaded</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {result.updated.map((item, idx) => (
                          <tr key={idx} className="hover:bg-gray-50/50">
                            <td className="p-3 font-medium text-gray-900">{item.name}</td>
                            <td className="p-3 text-gray-600">{item.category}</td>
                            <td className="p-3 text-gray-600">{item.subcategory}</td>
                            <td className="p-3 text-right text-emerald-600 font-semibold">{item.imageCount} images</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Unmatched Products Table */}
              {result.unmatched.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold text-amber-800 uppercase tracking-wider mb-2 flex items-center gap-2">
                    <FiAlertTriangle className="text-amber-500" />
                    Unmatched / Failed Rows ({result.unmatched.length})
                  </h3>
                  <div className="border border-amber-200 rounded-xl overflow-hidden max-h-48 overflow-y-auto bg-amber-50/30">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-amber-100/60 text-amber-900 text-xs uppercase font-semibold border-b border-amber-200">
                        <tr>
                          <th className="p-3">Row</th>
                          <th className="p-3">Product Name</th>
                          <th className="p-3">Category / Sub</th>
                          <th className="p-3">Reason</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-amber-100">
                        {result.unmatched.map((item, idx) => (
                          <tr key={idx} className="hover:bg-amber-100/30">
                            <td className="p-3 font-mono text-xs text-amber-700">#{item.row}</td>
                            <td className="p-3 font-medium text-gray-900">{item.name}</td>
                            <td className="p-3 text-gray-600 text-xs">{item.category} &rsaquo; {item.subcategory}</td>
                            <td className="p-3 text-red-600 text-xs font-medium">{item.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Upload & Preview Step */
            <div className="flex flex-col gap-6">
              {/* Instructions & Template Download Bar */}
              <div className="bg-indigo-50/60 border border-indigo-100 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <FiFileText className="text-indigo-600 mt-1 shrink-0" size={20} />
                  <div>
                    <h4 className="text-sm font-semibold text-indigo-950">Mandatory Columns in Sheet</h4>
                    <p className="text-xs text-indigo-700 mt-0.5">
                      Your Excel or CSV only needs 4 columns: <span className="font-semibold underline">Names</span>, <span className="font-semibold underline">Category</span>, <span className="font-semibold underline">Subcategory</span>, and <span className="font-semibold underline">Images Link</span>.
                    </p>
                  </div>
                </div>
                <button
                  onClick={handleDownloadTemplate}
                  type="button"
                  className="shrink-0 flex items-center gap-2 px-3.5 py-2 bg-white border border-indigo-200 rounded-lg text-indigo-700 text-xs font-semibold hover:bg-indigo-50 transition shadow-sm"
                >
                  <FiDownload size={14} /> Download Sample Template
                </button>
              </div>

              {/* Drag & Drop File Zone */}
              <div
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-2xl p-8 text-center transition flex flex-col items-center justify-center gap-3 ${
                  dragActive ? 'border-indigo-600 bg-indigo-50/30' : 'border-gray-300 hover:border-gray-400 bg-gray-50/50'
                }`}
              >
                <div className="w-12 h-12 rounded-xl bg-white shadow-sm border border-gray-200 flex items-center justify-center text-gray-500">
                  <FiUpload size={22} className="text-indigo-600" />
                </div>
                <div>
                  <label htmlFor="file-input" className="cursor-pointer font-semibold text-indigo-600 hover:text-indigo-700">
                    Click to select Excel / CSV
                  </label>
                  <span className="text-gray-500 text-sm"> or drag and drop file here</span>
                  <input
                    id="file-input"
                    type="file"
                    accept=".xlsx, .xls, .csv"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        void parseFile(e.target.files[0]);
                      }
                    }}
                  />
                </div>
                <p className="text-xs text-gray-400">Supports .xlsx, .xls, and .csv files</p>
                {file && (
                  <div className="mt-2 text-xs font-medium text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-200 flex items-center gap-2">
                    <FiCheckCircle size={14} /> Selected: {file.name} ({parsedRows.length} rows parsed)
                  </div>
                )}
              </div>

              {/* Parsed Rows Preview */}
              {parsedRows.length > 0 && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">
                      Preview Rows to Match ({parsedRows.length})
                    </h3>
                    <span className="text-xs text-gray-500">Will match against MongoDB and replace images</span>
                  </div>
                  <div className="border border-gray-200 rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-gray-50 text-gray-600 text-xs uppercase font-semibold border-b">
                        <tr>
                          <th className="p-3">#</th>
                          <th className="p-3">Product Name</th>
                          <th className="p-3">Category</th>
                          <th className="p-3">Subcategory</th>
                          <th className="p-3 text-right">Images Detected</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {parsedRows.map((row, idx) => (
                          <tr key={idx} className="hover:bg-gray-50/50">
                            <td className="p-3 text-xs text-gray-400 font-mono">{idx + 1}</td>
                            <td className="p-3 font-medium text-gray-900">{row.name}</td>
                            <td className="p-3 text-gray-600">{row.category}</td>
                            <td className="p-3 text-gray-600">{row.subcategory}</td>
                            <td className="p-3 text-right text-indigo-600 font-semibold">{row.images.length} URLs</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-gray-100 flex items-center justify-between bg-gray-50/50">
          {result ? (
            <button
              onClick={handleReset}
              className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100 transition text-sm font-medium"
            >
              <FiRefreshCw size={16} /> Upload Another File
            </button>
          ) : (
            <div className="text-xs text-gray-500">
              {parsedRows.length > 0 ? `${parsedRows.length} product(s) ready to verify & update` : 'No file loaded'}
            </div>
          )}

          <div className="flex items-center gap-3">
            {isProcessing ? (
              <button
                onClick={handleStopUpdate}
                disabled={isStopping}
                className="px-4 py-2 border border-red-300 text-red-700 bg-red-50 rounded-lg hover:bg-red-100 transition font-medium text-sm disabled:opacity-50"
              >
                {isStopping ? 'Stopping...' : 'Stop Upload'}
              </button>
            ) : (
              <button
                onClick={onClose}
                className="px-5 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition font-medium text-sm"
              >
                {result ? 'Done' : 'Cancel'}
              </button>
            )}

            {!result && (
              <button
                onClick={handleStartUpdate}
                disabled={isProcessing || parsedRows.length === 0}
                className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition font-medium text-sm disabled:opacity-50 shadow-sm flex items-center gap-2"
              >
                {isProcessing ? (
                  <>
                    <FiRefreshCw className="animate-spin" size={16} />
                    {progress
                      ? `Uploading (${progress.processed}/${progress.total})...`
                      : 'Processing & Uploading to S3...'}
                  </>
                ) : (
                  <>
                    <FiUpload size={16} />
                    Start Bulk Update ({parsedRows.length})
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
