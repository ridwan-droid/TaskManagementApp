import React, { useState } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import {
  Database,
  CheckCircle,
  ExternalLink,
  RefreshCw,
  FolderOpen,
  Table,
  Layers,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { TARGET_FOLDER_ID, SCHEMA_TABS, DATABASE_NAME } from '../../constants/database.ts';

export const DatabaseSetupModal: React.FC<{ isOpen: boolean; onClose?: () => void }> = ({
  isOpen,
  onClose,
}) => {
  const {
    dbStatus,
    isLoadingDb,
    setupDatabase,
    reconnectDatabase,
  } = useApp();

  const [folderId, setFolderId] = useState<string>(TARGET_FOLDER_ID);
  const [sheetName, setSheetName] = useState<string>(DATABASE_NAME);
  const [customSheetId, setCustomSheetId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'create' | 'reconnect'>('create');
  const [step, setStep] = useState<number>(1);

  if (!isOpen) return null;

  const handleStartSetup = async () => {
    setStep(2);
    const success = await setupDatabase(folderId.trim(), undefined, sheetName.trim() || 'DB_Project');
    if (success) {
      setStep(3);
    } else {
      setStep(1);
    }
  };

  const handleReconnect = async () => {
    if (!customSheetId.trim()) return;
    setStep(2);
    const success = await reconnectDatabase(customSheetId.trim());
    if (success) {
      setStep(3);
    } else {
      setStep(1);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-2xl w-full overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-700 px-6 py-5 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/10 flex items-center justify-center backdrop-blur-xs">
              <Database size={22} className="text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Google Sheets Database Setup</h2>
              <p className="text-xs text-blue-100">
                Automated persistent PMO database configuration
              </p>
            </div>
          </div>
          {onClose && (dbStatus?.isConnected || dbStatus?.isConfigured) && (
            <button
              onClick={onClose}
              className="text-white/80 hover:text-white px-2.5 py-1 rounded-md text-xs font-semibold bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
            >
              Close
            </button>
          )}
        </div>

        <div className="p-6 space-y-6">
          <div className="space-y-6">
              {/* Service Account Connection Badge */}
              <div className="flex items-center justify-between p-3.5 bg-blue-50 border border-blue-200 rounded-lg">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs">
                    <ShieldCheck size={16} />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      Google Service Account
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {dbStatus?.serviceAccountEmail || 'GOOGLE_SERVICE_ACCOUNT_JSON'}
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-100 text-emerald-800 text-[11px] font-semibold rounded-full">
                  <CheckCircle size={13} />
                  {dbStatus?.serviceAccountConfigured ? 'Permissions Active' : 'Not Configured'}
                </span>
              </div>

              {/* Status or Configuration Form */}
              {(dbStatus?.isConnected || dbStatus?.isConfigured) && !customSheetId ? (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CheckCircle size={18} className="text-emerald-600" />
                      <h4 className="font-semibold text-emerald-950 text-sm">
                        {dbStatus.isConnected
                          ? 'Database Connected & Verified'
                          : 'Spreadsheet Terhubung (Siap Diverifikasi)'}
                      </h4>
                    </div>
                    <span className="text-[11px] bg-emerald-200/70 text-emerald-900 font-bold px-2 py-0.5 rounded">
                      {dbStatus.isConnected ? `All ${Object.keys(SCHEMA_TABS).length} Tabs Ready` : 'Tersimpan Permanen'}
                    </span>
                  </div>

                  <p className="text-xs text-emerald-900">
                    {dbStatus.isConnected
                      ? 'Database spreadsheet sudah aktif. Tidak perlu melakukan setup atau koneksi ulang.'
                      : 'Konfigurasi spreadsheet sudah tersimpan. Klik Verifikasi untuk menyinkronkan data dari Google Sheets tanpa membuat file baru.'}
                  </p>

                  <div className="text-xs text-slate-600 space-y-1 bg-white p-3 rounded border border-emerald-100">
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-500">Spreadsheet Name:</span>
                      <span className="font-medium text-slate-800">{dbStatus.sheetTitle}</span>
                    </div>
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-500">Spreadsheet ID:</span>
                      <span className="font-mono text-slate-700 text-[11px]">
                        {dbStatus.spreadsheetId}
                      </span>
                    </div>
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-500">Target Folder:</span>
                      <span className="font-mono text-slate-700 text-[11px]">{dbStatus.folderId}</span>
                    </div>
                  </div>

                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                    {dbStatus.spreadsheetUrl ? (
                      <a
                        href={dbStatus.spreadsheetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-800 font-semibold"
                      >
                        <ExternalLink size={14} />
                        Open Spreadsheet in Google Sheets
                      </a>
                    ) : (
                      <span />
                    )}

                    <div className="flex items-center gap-2">
                      {!dbStatus.isConnected && dbStatus.spreadsheetId && (
                        <button
                          onClick={() =>
                            setupDatabase(
                              dbStatus.folderId || undefined,
                              dbStatus.spreadsheetId || undefined,
                              dbStatus.sheetTitle || 'DB_Project'
                            )
                          }
                          disabled={isLoadingDb}
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded shadow-xs cursor-pointer transition-colors disabled:opacity-50"
                        >
                          {isLoadingDb ? 'Memverifikasi...' : 'Verifikasi & Muat Data'}
                        </button>
                      )}

                      {onClose && (
                        <button
                          onClick={onClose}
                          className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded shadow-xs cursor-pointer transition-colors"
                        >
                          Continue to App
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Tabs: Create New vs Reconnect */}
                  <div className="flex border-b border-slate-200">
                    <button
                      onClick={() => setActiveTab('create')}
                      className={`pb-2.5 px-4 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
                        activeTab === 'create'
                          ? 'border-blue-600 text-blue-600'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Automatic Spreadsheet Setup
                    </button>
                    <button
                      onClick={() => setActiveTab('reconnect')}
                      className={`pb-2.5 px-4 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
                        activeTab === 'reconnect'
                          ? 'border-blue-600 text-blue-600'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Connect Existing Spreadsheet ID
                    </button>
                  </div>

                  {activeTab === 'create' ? (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Database Spreadsheet Name
                        </label>
                        <input
                          type="text"
                          value={sheetName}
                          onChange={(e) => setSheetName(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-semibold text-slate-800 border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
                          placeholder="e.g. DB_Project"
                        />
                        <p className="text-[11px] text-slate-500 mt-1">
                          Will create a new Google Spreadsheet named <strong>{sheetName || 'DB_Project'}</strong> in your Drive folder.
                        </p>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Target Google Drive Folder ID
                        </label>
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <FolderOpen
                              size={16}
                              className="absolute left-3 top-2.5 text-slate-400"
                            />
                            <input
                              type="text"
                              value={folderId}
                              onChange={(e) => setFolderId(e.target.value)}
                              className="w-full pl-9 pr-3 py-2 text-xs font-mono border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
                              placeholder="Google Drive Folder ID"
                            />
                          </div>
                          <a
                            href={`https://drive.google.com/drive/folders/${folderId}?usp=sharing`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-2 border border-slate-200 hover:bg-slate-50 rounded text-slate-600 text-xs flex items-center gap-1 shrink-0 font-medium"
                            title="Open Drive Folder"
                          >
                            <ExternalLink size={14} />
                            View Folder
                          </a>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1">
                          Target folder: <span className="font-mono text-slate-700">{TARGET_FOLDER_ID}</span>
                        </p>
                      </div>

                      <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                        <div className="text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                          <Table size={14} className="text-blue-600" />
                          Automatic Schema Initialization ({Object.keys(SCHEMA_TABS).length} Required Tabs):
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 text-[11px] text-slate-600 mt-2 font-mono">
                          {Object.keys(SCHEMA_TABS).map((tab) => (
                            <div
                              key={tab}
                              className="bg-white px-2 py-1 rounded border border-slate-200 flex items-center gap-1"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                              {tab}
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="pt-2">
                        <button
                          onClick={handleStartSetup}
                          disabled={isLoadingDb}
                          className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-xs flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {isLoadingDb ? (
                            <>
                              <RefreshCw size={15} className="animate-spin" />
                              Creating &amp; Initializing {sheetName} in Drive...
                            </>
                          ) : (
                            <>
                              <Layers size={16} />
                              Create &amp; Initialize &ldquo;{sheetName}&rdquo; Database Now
                              <ArrowRight size={14} />
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Existing Spreadsheet ID or URL
                        </label>
                        <input
                          type="text"
                          value={customSheetId}
                          onChange={(e) => setCustomSheetId(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
                          placeholder="e.g. 1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms"
                        />
                        <p className="text-[11px] text-slate-500 mt-1">
                          Paste the ID from your spreadsheet URL (e.g., https://docs.google.com/spreadsheets/d/
                          <strong>[SPREADSHEET_ID]</strong>/edit).
                        </p>
                      </div>

                      <button
                        onClick={handleReconnect}
                        disabled={isLoadingDb || !customSheetId.trim()}
                        className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-lg text-xs flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isLoadingDb ? (
                          <>
                            <RefreshCw size={15} className="animate-spin" />
                            Validating Spreadsheet...
                          </>
                        ) : (
                          <>
                            <RefreshCw size={15} />
                            Connect &amp; Validate Spreadsheet
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-6 py-3 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            Idempotent setup &bull; No duplicate sheets &bull; Safe column headers
          </span>
          <span className="font-mono">Google Sheets API v4</span>
        </div>
      </div>
    </div>
  );
};
