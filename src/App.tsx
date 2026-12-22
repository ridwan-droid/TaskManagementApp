import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { Navbar } from './components/Navigation/Navbar.tsx';
import { Sidebar } from './components/Navigation/Sidebar.tsx';
import { BacklogView } from './components/Backlog/BacklogView.tsx';
import { SprintBoardView } from './components/Board/SprintBoardView.tsx';
import { MyDailyJobView } from './components/DailyJob/MyDailyJobView.tsx';
import { EpicManagementView } from './components/Epics/EpicManagementView.tsx';
import { TeamManagementView } from './components/Team/TeamManagementView.tsx';
import { ReportsView } from './components/Reports/ReportsView.tsx';
import { SettingsView } from './components/Settings/SettingsView.tsx';
import { WorkItemDrawer } from './components/DetailPanel/WorkItemDrawer.tsx';
import { DatabaseSetupModal } from './components/SetupWizard/DatabaseSetupModal.tsx';
import { AuthGateScreen } from './components/SetupWizard/AuthGateScreen.tsx';
import { CreateProjectModal } from './components/Modals/CreateProjectModal.tsx';
import { ToastContainer } from './components/Common/ToastContainer.tsx';
import { Database, ArrowRight, RefreshCw } from 'lucide-react';

const AppContent: React.FC = () => {
  const {
    currentView,
    dbStatus,
    isLoadingDb,
  } = useApp();

  const [isSetupModalOpen, setIsSetupModalOpen] = useState(false);
  const [isCreateProjectModalOpen, setIsCreateProjectModalOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  const isConnected = Boolean(dbStatus?.isConnected);
  const showInitialBanner = Boolean(
    isConnected && dbStatus && !dbStatus.isConfigured && !dbStatus.requiresAuth
  );

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-100 font-sans text-slate-800 antialiased">
      {/* Top Navigation */}
      <Navbar
        onOpenSetupModal={() => setIsSetupModalOpen(true)}
        onOpenCreateProjectModal={() => setIsCreateProjectModalOpen(true)}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
      />

      {/* Main Layout Area */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Jira-style Sidebar */}
        <Sidebar
          isOpen={isSidebarOpen}
          onToggle={() => setIsSidebarOpen((prev) => !prev)}
        />

        {/* Center Main Work Area */}
        <main className="flex-1 flex flex-col overflow-hidden relative">
          {/* First-time Setup Wizard Alert Banner if not configured yet */}
          {showInitialBanner && (
            <div className="bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-700 px-4 py-2.5 text-white flex items-center justify-between text-xs shadow-xs z-20 shrink-0">
              <div className="flex items-center gap-2">
                <Database size={15} className="text-blue-200" />
                <span>
                  Initialize &ldquo;DB_Project&rdquo; database spreadsheet in target Google Drive folder.
                </span>
              </div>
              <button
                onClick={() => setIsSetupModalOpen(true)}
                className="px-3 py-1 bg-white text-blue-700 hover:bg-blue-50 font-bold rounded shadow-2xs flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>Initialize DB_Project</span>
                <ArrowRight size={13} />
              </button>
            </div>
          )}

          {/* Dynamic Active View, Loading State, or Connection Diagnostics */}
          <div className="flex-1 flex flex-col overflow-hidden">
            {!dbStatus && isLoadingDb ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-500">
                <RefreshCw size={26} className="animate-spin text-blue-600" />
                <p className="text-sm font-semibold text-slate-700">
                  Menghubungkan ke Google Spreadsheet DB_Project...
                </p>
              </div>
            ) : !isConnected ? (
              <AuthGateScreen onOpenSetupModal={() => setIsSetupModalOpen(true)} />
            ) : (
              <>
                {currentView === 'daily-job' && <MyDailyJobView />}
                {currentView === 'backlog' && <BacklogView />}
                {currentView === 'board' && <SprintBoardView />}
                {currentView === 'epics' && <EpicManagementView />}
                {currentView === 'team' && <TeamManagementView />}
                {currentView === 'reports' && <ReportsView />}
                {currentView === 'settings' && (
                  <SettingsView onOpenSetupModal={() => setIsSetupModalOpen(true)} />
                )}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Detail Right-side Drawer */}
      <WorkItemDrawer />

      {/* Modals */}
      <DatabaseSetupModal
        isOpen={isSetupModalOpen}
        onClose={() => setIsSetupModalOpen(false)}
      />
      <CreateProjectModal
        isOpen={isCreateProjectModalOpen}
        onClose={() => setIsCreateProjectModalOpen(false)}
      />

      {/* Toast notifications */}
      <ToastContainer />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
