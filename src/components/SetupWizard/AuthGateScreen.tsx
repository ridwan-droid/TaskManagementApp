import React, { useState } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import {
  Database,
  FolderOpen,
  CheckCircle2,
  RefreshCw,
  ExternalLink,
  Save,
  Edit3,
  Trash2,
  Layers,
  Sparkles,
  AlertCircle,
  Check,
  Copy,
  Server,
} from 'lucide-react';
import { TARGET_FOLDER_ID, DATABASE_NAME } from '../../constants/database.ts';

export const AuthGateScreen: React.FC<{ onOpenSetupModal: () => void }> = ({ onOpenSetupModal }) => {
  const {
    isLoadingDb,
    dbStatus,
    refreshDbHealth,
  } = useApp();

  const isAlreadyConfigured = Boolean(dbStatus?.isConfigured && dbStatus?.spreadsheetId);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const handleCopySaEmail = () => {
    if (!dbStatus?.serviceAccountEmail) return;
    navigator.clipboard.writeText(dbStatus.serviceAccountEmail);
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 2000);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-4 sm:p-6 md:p-10 flex flex-col items-center justify-start">
      <div className="max-w-4xl w-full space-y-6">
        {/* Error Alert if connection had an issue */}
        {dbStatus?.error && (
          <div className="bg-red-50 border border-red-200 text-red-900 rounded-xl p-4.5 shadow-sm space-y-2 animate-in fade-in slide-in-from-top-2">
            <div className="flex items-start gap-3">
              <AlertCircle size={20} className="text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="font-bold text-sm text-red-950">
                  Status Koneksi Google Spreadsheet
                </h4>
                <p className="text-xs text-red-800 leading-relaxed">
                  {dbStatus.message || dbStatus.error}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Hero Card */}
        <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
          <div className="bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-800 p-6 sm:p-8 text-white relative">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-xs text-xs font-semibold text-blue-100 border border-white/20">
                  <Sparkles size={13} className="text-amber-300" />
                  Google Sheets Service Account Engine
                </div>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                  Jira &amp; PMO Control Center
                </h1>
                <p className="text-sm text-blue-100 max-w-xl">
                  Sistem manajemen proyek &amp; monitoring PMO dengan koneksi permanen ke Google Spreadsheet <span className="font-bold underline decoration-blue-300">DB_Project</span> melalui Service Account.
                </p>
              </div>

              <div className="shrink-0">
                <button
                  onClick={() => refreshDbHealth()}
                  disabled={isLoadingDb}
                  className="px-5 py-3 bg-white hover:bg-slate-50 text-slate-800 font-bold rounded-xl shadow-md hover:shadow-lg flex items-center justify-center gap-2.5 text-sm cursor-pointer transition-all disabled:opacity-60 border border-slate-200"
                >
                  <RefreshCw size={17} className={isLoadingDb ? 'animate-spin text-blue-600' : 'text-blue-600'} />
                  <span>{isLoadingDb ? 'Memeriksa Koneksi...' : 'Cek Koneksi Database'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Quick Info Bar */}
          <div className="bg-slate-50 border-b border-slate-200 px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex items-center gap-2 text-slate-700 font-medium">
              <FolderOpen size={16} className="text-blue-600" />
              <span>Target Google Drive Folder:</span>
              <a
                href={`https://drive.google.com/drive/folders/${dbStatus?.folderId || TARGET_FOLDER_ID}?usp=sharing`}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-blue-600 hover:underline flex items-center gap-1 font-semibold"
              >
                {dbStatus?.folderId || TARGET_FOLDER_ID}
                <ExternalLink size={12} />
              </a>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <Database size={15} className="text-indigo-600" />
              <span>Database Spreadsheet:</span>
              {dbStatus?.spreadsheetUrl ? (
                <a
                  href={dbStatus.spreadsheetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-0.5 rounded border border-emerald-200 flex items-center gap-1"
                >
                  <CheckCircle2 size={12} />
                  <span>{dbStatus.sheetTitle || DATABASE_NAME} (Terdaftar)</span>
                  <ExternalLink size={11} />
                </a>
              ) : (
                <span className="font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                  {DATABASE_NAME}
                </span>
              )}
            </div>
          </div>

          <div className="p-6 md:p-8 space-y-6">
            {dbStatus?.serviceAccountConfigured && dbStatus?.serviceAccountEmail ? (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-amber-950 font-bold text-sm">
                  <Server size={18} className="text-amber-600 shrink-0" />
                  <h3>
                    Service Account Terdeteksi — Pastikan Akses Editor Sudah Dibagikan
                  </h3>
                </div>
                <p className="text-xs text-amber-900 leading-relaxed">
                  {dbStatus.message ||
                    `Pastikan file spreadsheet "${dbStatus.sheetTitle || DATABASE_NAME}" dan folder Drive target sudah di-Share sebagai Editor ke email Service Account di bawah ini:`}
                </p>
                <div className="flex flex-wrap items-center gap-2 bg-white border border-amber-200 rounded-lg px-3 py-2">
                  <code className="text-xs font-mono text-slate-800 flex-1 truncate">
                    {dbStatus.serviceAccountEmail}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopySaEmail}
                    className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedEmail ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                    <span>{copiedEmail ? 'Tersalin' : 'Salin Email'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => refreshDbHealth()}
                    disabled={isLoadingDb}
                    className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw size={12} className={isLoadingDb ? 'animate-spin' : ''} />
                    <span>Cek Koneksi Sekarang</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-indigo-50/80 border border-indigo-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-indigo-950 font-bold text-sm">
                  <Server size={18} className="text-indigo-600 shrink-0" />
                  <h3>Konfigurasi Koneksi Permanen (Google Service Account)</h3>
                </div>
                <p className="text-xs text-indigo-900 leading-relaxed">
                  Aplikasi terhubung langsung ke Google Sheets di sisi server menggunakan <strong>Google Service Account</strong> tanpa memerlukan login Google pop-up:
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-700 bg-white/90 p-3.5 rounded-lg border border-indigo-100">
                  <li>
                    Buka <strong>Google Cloud Console</strong> &rarr; <strong>IAM &amp; Admin &rarr; Service Accounts</strong> &rarr; buat Service Account &rarr; unduh kunci <strong>JSON</strong>.
                  </li>
                  <li>
                    Aktifkan <strong>Google Sheets API</strong> dan <strong>Google Drive API</strong> pada project Google Cloud yang sama.
                  </li>
                  <li>
                    Buka spreadsheet <strong className="text-slate-900">{dbStatus?.sheetTitle || DATABASE_NAME}</strong> dan folder Drive target &rarr; klik <strong>Share</strong> &rarr; tambahkan <code className="bg-slate-100 px-1 rounded font-mono">client_email</code> Service Account sebagai <strong>Editor</strong>.
                  </li>
                  <li>
                    Simpan isi JSON tersebut ke panel <strong>Secrets</strong> AI Studio dengan nama <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono font-bold text-indigo-700">GOOGLE_SERVICE_ACCOUNT_JSON</code>, lalu muat ulang aplikasi.
                  </li>
                </ol>
              </div>
            )}

            {isAlreadyConfigured && (
              <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-5 space-y-2">
                <div className="flex items-center gap-2 text-emerald-950 font-bold text-sm">
                  <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                  <h3>
                    Spreadsheet &ldquo;{dbStatus?.sheetTitle || DATABASE_NAME}&rdquo; Sudah Terhubung Otomatis
                  </h3>
                </div>
                <p className="text-xs text-emerald-900 leading-relaxed">
                  Konfigurasi spreadsheet Anda sudah tersimpan permanen dan siap digunakan segera setelah koneksi Service Account terverifikasi.
                </p>
              </div>
            )}

            {/* Educational Explainer: How Save, Edit, and Delete work */}
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Layers size={17} className="text-blue-600" />
                  Mekanisme Simpan, Edit &amp; Hapus Data di Google Spreadsheet
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Setiap aksi yang Anda lakukan di aplikasi disinkronkan langsung ke spreadsheet <code className="font-semibold text-slate-800">DB_Project</code>:
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 shadow-2xs">
                  <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Save size={15} />
                  </div>
                  <h3 className="text-xs font-bold text-slate-900">Simpan Data Baru (Insert)</h3>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Setiap pembuatan Project, Epic, Sprint, Story, Task, Bug, dan Sub-task langsung meng-append baris baru ke tab terkait dengan ID berurutan otomatis (misal: <code className="bg-slate-100 px-1 py-0.5 rounded text-blue-700 font-mono">CBT2026-1</code>).
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 shadow-2xs">
                  <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <Edit3 size={15} />
                  </div>
                  <h3 className="text-xs font-bold text-slate-900">Edit Real-Time (Update)</h3>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Drag-and-drop antar kolom board (To Do &rarr; In Progress &rarr; Done), perubahan sprint, story point, assignee, atau deskripsi langsung memperbarui cell di spreadsheet secara instan.
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 shadow-2xs">
                  <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                    <Trash2 size={15} />
                  </div>
                  <h3 className="text-xs font-bold text-slate-900">Hapus &amp; Arsip (Delete)</h3>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Menghapus Project, Epic, atau Work Item langsung menyinkronkan penghapusan di Google Sheets tanpa merusak urutan ID yang pernah dibuat.
                  </p>
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 border-t border-slate-100">
              <button
                onClick={onOpenSetupModal}
                className="text-xs text-slate-600 hover:text-slate-900 font-semibold underline cursor-pointer"
              >
                Buka Pengaturan Database / Hubungkan ID Spreadsheet Lain
              </button>

              <button
                onClick={() => refreshDbHealth()}
                disabled={isLoadingDb}
                className="w-full sm:w-auto px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-xs flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
              >
                <RefreshCw size={14} className={isLoadingDb ? 'animate-spin' : ''} />
                <span>{isLoadingDb ? 'Menghubungkan...' : 'Hubungkan Ulang Database'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
