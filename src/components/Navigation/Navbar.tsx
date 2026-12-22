import React, { useState } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import {
  ChevronDown,
  Plus,
  Search,
  Database,
  FolderKanban,
  Check,
  ShieldCheck,
  PanelLeftClose,
  PanelLeftOpen,
  FolderOpen,
  ExternalLink,
  Video,
  CalendarClock,
  Loader2,
} from 'lucide-react';
import { UserAvatar } from '../Common/Badges.tsx';

export const Navbar: React.FC<{
  onOpenSetupModal: () => void;
  onOpenCreateProjectModal: () => void;
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
}> = ({ onOpenSetupModal, onOpenCreateProjectModal, isSidebarOpen, onToggleSidebar }) => {
  const {
    dbStatus,
    projects,
    activeProjectId,
    switchProject,
    activeProject,
    isSwitchingProject,
    setCurrentView,
  } = useApp();

  const [isProjectDropdownOpen, setIsProjectDropdownOpen] = useState(false);
  const [isUserDropdownOpen, setIsUserDropdownOpen] = useState(false);

  return (
    <header className="h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between sticky top-0 z-30 select-none">
      {/* Left: Sidebar Toggle & Project Switcher */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="p-2 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 shadow-2xs transition-colors cursor-pointer"
          title={isSidebarOpen ? 'Sembunyikan Menu Kiri' : 'Tampilkan Menu Kiri'}
          aria-label={isSidebarOpen ? 'Sembunyikan Menu Kiri' : 'Tampilkan Menu Kiri'}
        >
          {isSidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
        </button>

        {/* Project Selector Dropdown */}
        <div className="relative">
          <button
            onClick={() => setIsProjectDropdownOpen(!isProjectDropdownOpen)}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-slate-100 transition-colors text-xs font-semibold text-slate-800 border border-slate-200 shadow-2xs cursor-pointer"
          >
            {isSwitchingProject ? (
              <Loader2 size={15} className="text-blue-600 animate-spin" />
            ) : (
              <FolderKanban size={15} className="text-blue-600" />
            )}
            <span className="max-w-[180px] truncate">
              {activeProject
                ? `[${activeProject.ProjectInitial}] ${activeProject.ProjectName}`
                : 'Select Project'}
            </span>
            <ChevronDown size={14} className="text-slate-400" />
          </button>

          {isProjectDropdownOpen && (
            <div className="absolute left-0 mt-1 w-64 bg-white rounded-lg shadow-xl border border-slate-200 py-1.5 z-50">
              <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Switch Project ({projects.length})
              </div>
              <div className="max-h-60 overflow-y-auto py-1">
                {projects.map((proj) => (
                  <button
                    key={proj.ProjectID}
                    onClick={() => {
                      switchProject(proj.ProjectID);
                      setIsProjectDropdownOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer ${
                      proj.ProjectID === activeProjectId
                        ? 'bg-blue-50/70 font-semibold text-blue-700'
                        : 'text-slate-700'
                    }`}
                  >
                    <div className="truncate">
                      <span className="font-mono text-blue-600 font-bold mr-1.5">
                        [{proj.ProjectInitial}]
                      </span>
                      <span>{proj.ProjectName}</span>
                    </div>
                    {proj.ProjectID === activeProjectId && (
                      <Check size={14} className="text-blue-600 shrink-0" />
                    )}
                  </button>
                ))}
              </div>

              <div className="border-t border-slate-100 mt-1 pt-1 px-1">
                <button
                  onClick={() => {
                    setIsProjectDropdownOpen(false);
                    onOpenCreateProjectModal();
                  }}
                  className="w-full px-2.5 py-1.5 text-xs text-blue-600 hover:bg-blue-50 font-semibold rounded flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus size={14} />
                  Create New Project
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Center: Search */}
      <div className="hidden xl:flex items-center flex-1 max-w-xs mx-4">
        <div className="relative w-full">
          <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search work items, epics, or keys..."
            className="w-full pl-9 pr-4 py-1.5 text-xs bg-slate-100 hover:bg-slate-50 focus:bg-white border border-transparent focus:border-blue-400 rounded-md transition-all focus:outline-hidden"
          />
        </div>
      </div>

      {/* Right Actions */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Shared Document Button */}
        <a
          href="https://drive.google.com/drive/folders/127JpWrp0_VXwwgWGfINbJabW9fd0Xr-e?usp=sharing"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 shadow-2xs transition-colors whitespace-nowrap"
          title="Buka Shared Document di Google Drive (tab baru)"
        >
          <FolderOpen size={14} className="text-blue-600 shrink-0" />
          <span>Shared Document</span>
          <ExternalLink size={11} className="text-blue-500 shrink-0" />
        </a>

        {/* Meeting Room Button */}
        <a
          href="https://meet.google.com/kuf-mosx-fjo"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 shadow-2xs transition-colors whitespace-nowrap"
          title="Buka Meeting Room di Google Meet (tab baru)"
        >
          <Video size={14} className="text-emerald-600 shrink-0" />
          <span>Meeting Room</span>
          <ExternalLink size={11} className="text-emerald-500 shrink-0" />
        </a>

        {/* Daily Meeting Button */}
        <a
          href="https://teams.microsoft.com/meet/454740126622178?p=aYNBRiwc5AN4RWnz04"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 shadow-2xs transition-colors whitespace-nowrap"
          title="Buka Daily Meeting di Microsoft Teams (tab baru)"
        >
          <CalendarClock size={14} className="text-indigo-600 shrink-0" />
          <span>Daily Meeting</span>
          <ExternalLink size={11} className="text-indigo-500 shrink-0" />
        </a>

        {/* Database Status Button */}
        <button
          onClick={onOpenSetupModal}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
            dbStatus?.isConnected
              ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
              : dbStatus?.isConfigured
              ? 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100'
              : 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100 animate-pulse'
          }`}
          title="Google Sheets Database Status"
        >
          <Database
            size={13}
            className={
              dbStatus?.isConnected
                ? 'text-emerald-600'
                : dbStatus?.isConfigured
                ? 'text-blue-600'
                : 'text-amber-600'
            }
          />
          <span className="hidden sm:inline">
            {dbStatus?.isConnected
              ? 'Sheets Database Active'
              : dbStatus?.isConfigured
              ? `${dbStatus.sheetTitle || 'DB_Project'} Terhubung`
              : 'Setup Database'}
          </span>
          <span
            className={`w-2 h-2 rounded-full ${
              dbStatus?.isConnected
                ? 'bg-emerald-500'
                : dbStatus?.isConfigured
                ? 'bg-blue-500'
                : 'bg-amber-500'
            }`}
          />
        </button>

        {/* Service Account / Workspace Menu */}
        <div className="relative">
          <button
            onClick={() => setIsUserDropdownOpen(!isUserDropdownOpen)}
            className="flex items-center gap-2 p-1 rounded-full hover:ring-2 hover:ring-blue-400 transition-all cursor-pointer"
            title={dbStatus?.serviceAccountEmail || 'PMO Control Center'}
          >
            <UserAvatar name="PMO Admin" avatarText="PM" size="sm" />
          </button>

          {isUserDropdownOpen && (
            <div className="absolute right-0 mt-2 w-64 bg-white rounded-lg shadow-xl border border-slate-200 py-1.5 z-50">
              <div className="px-3 py-2 border-b border-slate-100">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  PMO Control Center
                </div>
                <div className="text-[11px] text-slate-500 truncate font-mono">
                  {dbStatus?.serviceAccountEmail || 'Service Account'}
                </div>
                <div className="text-[10px] text-emerald-600 font-semibold mt-1 flex items-center gap-1">
                  <ShieldCheck size={11} />
                  {dbStatus?.isConnected ? 'Service Account Permanent' : 'Database Offline'}
                </div>
              </div>

              <div className="py-1">
                <button
                  onClick={() => {
                    setIsUserDropdownOpen(false);
                    setCurrentView('settings');
                  }}
                  className="w-full px-3 py-1.5 text-xs text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  System Settings
                </button>
                <button
                  onClick={() => {
                    setIsUserDropdownOpen(false);
                    onOpenSetupModal();
                  }}
                  className="w-full px-3 py-1.5 text-xs text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Database Configuration
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
