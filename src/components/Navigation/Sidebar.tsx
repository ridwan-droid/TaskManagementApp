import React, { useState } from 'react';
import { useApp, ActiveView } from '../../context/AppContext.tsx';
import {
  ListTodo,
  KanbanSquare,
  Layers,
  Users2,
  BarChart3,
  Settings,
  FolderKanban,
  CalendarCheck,
  PanelLeftClose,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';

interface NavItem {
  id: ActiveView;
  label: string;
  icon: React.ReactNode;
  badge?: number;
}

interface SidebarProps {
  isOpen?: boolean;
  onToggle?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen = true, onToggle }) => {
  const {
    currentView,
    setCurrentView,
    activeProject,
    workItems,
  } = useApp();

  // Closed by default
  const [isAccordionOpen, setIsAccordionOpen] = useState<boolean>(false);

  const dailyJobNavItem: NavItem = {
    id: 'daily-job',
    label: 'My Daily Job',
    icon: <CalendarCheck size={18} />,
  };

  const primaryNavItems: NavItem[] = [
    {
      id: 'backlog',
      label: 'Backlog & Sprint',
      icon: <ListTodo size={18} />,
      badge: workItems.length > 0 ? workItems.length : undefined,
    },
    {
      id: 'board',
      label: 'Sprint Board',
      icon: <KanbanSquare size={18} />,
    },
  ];

  const secondaryNavItems: NavItem[] = [
    {
      id: 'epics',
      label: 'Epic Management',
      icon: <Layers size={17} />,
    },
    {
      id: 'team',
      label: 'Team Management',
      icon: <Users2 size={17} />,
    },
    {
      id: 'reports',
      label: 'Reports & Analytics',
      icon: <BarChart3 size={17} />,
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: <Settings size={17} />,
    },
  ];

  const isSecondaryActive = secondaryNavItems.some((item) => item.id === currentView);

  const renderNavItem = (item: NavItem, compact: boolean = false) => {
    const isActive = currentView === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => setCurrentView(item.id)}
        className={`w-full flex items-center justify-between ${
          compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
        } rounded-md text-xs font-medium transition-colors cursor-pointer ${
          isActive
            ? 'bg-blue-600 text-white font-semibold shadow-2xs'
            : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className={isActive ? 'text-white shrink-0' : 'text-slate-500 shrink-0'}>
            {item.icon}
          </span>
          <span className="truncate">{item.label}</span>
        </div>

        {item.badge !== undefined && (
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
              isActive ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
            }`}
          >
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside
      className={`bg-slate-50/70 flex flex-col justify-between shrink-0 select-none transition-all duration-200 ease-in-out overflow-hidden ${
        isOpen
          ? 'w-64 border-r border-slate-200 opacity-100'
          : 'w-0 border-r-0 opacity-0 pointer-events-none'
      }`}
    >
      <div className="py-4 w-64 flex-1 overflow-y-auto">
        {/* Active Project Highlight Header */}
        {activeProject && (
          <div className="px-4 mb-4">
            <div className="p-3 bg-white rounded-lg border border-slate-200 shadow-2xs">
              <div className="flex items-center gap-2 mb-1">
                <div className="w-5 h-5 rounded bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-[10px]">
                  {activeProject.ProjectInitial}
                </div>
                <div className="text-xs font-bold text-slate-800 truncate">
                  {activeProject.ProjectName}
                </div>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Status:</span>
                <span className="font-semibold text-slate-700">{activeProject.Status}</span>
              </div>
            </div>
          </div>
        )}

        {/* Navigation Section */}
        <div className="px-3 space-y-3">
          {/* Standalone My Daily Job Button above WORKSPACE */}
          <nav className="pb-2 border-b border-slate-200/80">
            {renderNavItem(dailyJobNavItem)}
          </nav>

          <div>
            <div className="px-3 py-1.5 flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Workspace
              </span>
              {onToggle && (
                <button
                  type="button"
                  onClick={onToggle}
                  className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded transition-colors cursor-pointer"
                  title="Sembunyikan Menu Kiri"
                >
                  <PanelLeftClose size={13} />
                </button>
              )}
            </div>
            <nav className="space-y-1 mt-1">
              {primaryNavItems.map((item) => renderNavItem(item))}
            </nav>
          </div>

          {/* Accordion Menu (Closed by Default) */}
          <div className="pt-2 border-t border-slate-200/80">
            <button
              type="button"
              onClick={() => setIsAccordionOpen((prev) => !prev)}
              aria-expanded={isAccordionOpen}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                isSecondaryActive && !isAccordionOpen
                  ? 'bg-blue-50 text-blue-700 border border-blue-200/70'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
              }`}
            >
              <span className="text-[11px] font-bold uppercase tracking-wider">
                Management &amp; System
              </span>
              <div className="flex items-center gap-1.5">
                {isAccordionOpen ? (
                  <ChevronDown size={15} className="text-slate-500" />
                ) : (
                  <ChevronRight size={15} className="text-slate-500" />
                )}
              </div>
            </button>

            {isAccordionOpen && (
              <nav className="space-y-1 mt-1.5 pl-2 border-l-2 border-slate-200 ml-3">
                {secondaryNavItems.map((item) => renderNavItem(item, true))}
              </nav>
            )}
          </div>
        </div>
      </div>

      {/* Sidebar Footer info */}
      <div className="p-3 border-t border-slate-200 text-[11px] text-slate-400 shrink-0">
        <div className="flex items-center gap-2">
          <FolderKanban size={14} className="text-blue-500" />
          <span className="font-semibold text-slate-600">PMO Control v2.4</span>
        </div>
        <div className="text-[10px] text-slate-400 mt-0.5">
          Google Sheets Integrated
        </div>
      </div>
    </aside>
  );
};
