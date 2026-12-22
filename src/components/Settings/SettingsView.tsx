import React, { useState } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import {
  Settings,
  Database,
  ExternalLink,
  RefreshCw,
  FolderOpen,
  CheckCircle,
  AlertCircle,
  Table,
  Hash,
} from 'lucide-react';
import { TARGET_FOLDER_ID, SCHEMA_TABS } from '../../constants/database.ts';

export const SettingsView: React.FC<{ onOpenSetupModal: () => void }> = ({
  onOpenSetupModal,
}) => {
  const {
    dbStatus,
    refreshDbHealth,
    isLoadingDb,
    reconnectDatabase,
    showToast,
  } = useApp();

  const [customSheetId, setCustomSheetId] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [showSwitchForm, setShowSwitchForm] = useState(false);

  const handleManualHealthCheck = async () => {
    setIsChecking(true);
    await refreshDbHealth();
    setIsChecking(false);
    showToast('Database health verification complete.', 'info');
  };

  const handleReconnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customSheetId.trim()) return;
    await reconnectDatabase(customSheetId.trim());
    setCustomSheetId('');
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/50 p-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-slate-900">System &amp; Database Settings</h1>
        <p className="text-xs text-slate-500">
          Google Workspace integration, persistent Sheets database health, and schema diagnostics.
        </p>
      </div>

      {/* Database Connection Status Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Database size={22} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Google Sheets Database Status
              </h2>
              <p className="text-xs text-slate-500">
                Persistent storage engine hosted in your Google Drive.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleManualHealthCheck}
              disabled={isChecking || isLoadingDb}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-md flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={13} className={isChecking ? 'animate-spin' : ''} />
              Health Check
            </button>

            <button
              onClick={onOpenSetupModal}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-md transition-colors cursor-pointer"
            >
              Setup Wizard
            </button>
          </div>
        </div>

        {/* Database Info Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
            <span className="text-slate-500 text-[11px] font-semibold uppercase">
              Connection State
            </span>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full ${
                    dbStatus?.isConnected
                      ? 'bg-emerald-500'
                      : dbStatus?.isConfigured
                      ? 'bg-blue-500'
                      : 'bg-red-500'
                  }`}
                />
                <span className="font-bold text-slate-800 text-sm">
                  {dbStatus?.isConnected
                    ? 'Active & Permanent (Service Account)'
                    : dbStatus?.isConfigured
                    ? 'Terhubung (Menunggu Verifikasi Service Account)'
                    : 'Disconnected / Needs Setup'}
                </span>
              </div>
            </div>
            {dbStatus?.serviceAccountEmail && (
              <div className="text-[11px] text-slate-500 font-mono truncate pt-0.5">
                SA: {dbStatus.serviceAccountEmail}
              </div>
            )}
          </div>

          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
            <span className="text-slate-500 text-[11px] font-semibold uppercase">
              Target Google Drive Folder ID
            </span>
            <div className="flex items-center justify-between font-mono text-slate-800">
              <span className="truncate">{dbStatus?.folderId || TARGET_FOLDER_ID}</span>
              <a
                href={`https://drive.google.com/drive/folders/${
                  dbStatus?.folderId || TARGET_FOLDER_ID
                }`}
                target="_blank"
                rel="noreferrer"
                className="text-blue-600 hover:text-blue-800 ml-2"
                title="Open Folder in Google Drive"
              >
                <ExternalLink size={14} />
              </a>
            </div>
          </div>

          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1 md:col-span-2">
            <span className="text-slate-500 text-[11px] font-semibold uppercase">
              Connected Spreadsheet URL
            </span>
            {dbStatus?.spreadsheetUrl ? (
              <div className="flex items-center justify-between">
                <a
                  href={dbStatus.spreadsheetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-blue-600 hover:underline truncate max-w-xl text-xs flex items-center gap-1.5"
                >
                  <ExternalLink size={13} className="shrink-0" />
                  <span className="truncate">{dbStatus.spreadsheetUrl}</span>
                </a>
                <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded shrink-0">
                  Live Sync
                </span>
              </div>
            ) : (
              <div className="text-slate-400 italic">No spreadsheet connected yet.</div>
            )}
          </div>
        </div>

        {/* Tab Verification Matrix */}
        <div className="space-y-2 pt-2">
          <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Table size={14} className="text-blue-600" />
            Verified Database Tabs ({Object.keys(SCHEMA_TABS).length} Required Sheets):
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {Object.keys(SCHEMA_TABS).map((tab) => {
              const count = dbStatus?.counts?.[tab] ?? null;
              return (
                <div
                  key={tab}
                  className="p-2.5 rounded-lg border border-slate-200 bg-white flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-1.5 font-mono text-[11px] font-medium text-slate-700">
                    <CheckCircle size={13} className="text-emerald-500 shrink-0" />
                    <span>{tab}</span>
                  </div>
                  {count !== null && (
                    <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-mono font-bold">
                      {count} rows
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Optional Switch Spreadsheet Section */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {dbStatus?.isConnected || dbStatus?.isConfigured
                ? 'Ganti File Spreadsheet (Opsional)'
                : 'Reconnect or Switch Spreadsheet ID'}
            </h2>
            <p className="text-xs text-slate-500">
              {dbStatus?.isConnected || dbStatus?.isConfigured
                ? `Database "${dbStatus?.sheetTitle || 'DB_Project'}" sudah tersimpan permanen dan tidak perlu disetting ulang.`
                : 'Link an existing PMO Google Spreadsheet by its ID.'}
            </p>
          </div>
          {(dbStatus?.isConnected || dbStatus?.isConfigured) && (
            <button
              type="button"
              onClick={() => setShowSwitchForm(!showSwitchForm)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer shrink-0"
            >
              {showSwitchForm ? 'Tutup' : 'Ganti Spreadsheet Lain'}
            </button>
          )}
        </div>

        {(showSwitchForm || (!dbStatus?.isConnected && !dbStatus?.isConfigured)) && (
          <form onSubmit={handleReconnect} className="flex gap-2 max-w-xl">
            <input
              type="text"
              required
              placeholder="Paste Spreadsheet ID..."
              value={customSheetId}
              onChange={(e) => setCustomSheetId(e.target.value)}
              className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
            />
            <button
              type="submit"
              disabled={!customSheetId.trim()}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-semibold text-xs rounded-md shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              Reconnect
            </button>
          </form>
        )}
      </div>

      {/* Safe Sequential ID Generation Info */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-6 space-y-2">
        <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
          <Hash size={16} className="text-blue-600" />
          Safe Sequential ID Mechanism
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          Work Item IDs follow strict format: <code className="bg-slate-100 px-1.5 py-0.5 rounded text-blue-600 font-bold font-mono">[PROJECT_INITIAL][YEAR]-[SEQ]</code> (e.g. <code>CBT2026-1</code>, <code>XI2026-77</code>). The backend enforces atomic locks and inspects both active and archived work items to ensure sequential numbers are strictly monotonic and never reused, even after records are deleted.
        </p>
      </div>
    </div>
  );
};
