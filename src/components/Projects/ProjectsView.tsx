import React, { useState } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import {
  Plus,
  Calendar,
  User,
  ChevronRight,
  Trash2,
} from 'lucide-react';
import { Project, ProjectStatus } from '../../types/index.ts';
import { ConfirmDeleteModal } from '../Modals/ConfirmDeleteModal.tsx';

export const ProjectsView: React.FC<{ onOpenCreateModal: () => void }> = ({
  onOpenCreateModal,
}) => {
  const {
    projects,
    activeProjectId,
    setActiveProjectId,
    setCurrentView,
    workItems,
    deleteProject,
  } = useApp();

  const [statusFilter, setStatusFilter] = useState<ProjectStatus | 'All'>('All');
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);

  const filteredProjects = projects.filter((p) => {
    if (statusFilter !== 'All' && p.Status !== statusFilter) return false;
    return true;
  });

  const handleSelectProject = (projectId: string) => {
    setActiveProjectId(projectId);
    setCurrentView('backlog');
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/50 p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Project Management</h1>
          <p className="text-xs text-slate-500">
            Create, configure, and isolate projects with unique 3-letter initials.
          </p>
        </div>

        <button
          onClick={onOpenCreateModal}
          className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-md shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus size={15} />
          Create Project
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2 border-b border-slate-200 pb-2 text-xs">
        {(['All', 'Active', 'Planning', 'On Hold', 'Completed'] as const).map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
              statusFilter === st
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {/* Projects Grid */}
      {filteredProjects.length === 0 ? (
        <div className="p-12 text-center text-xs text-slate-400 bg-white rounded-xl border border-slate-200">
          No projects found. Click &ldquo;Create Project&rdquo; to start a new project.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProjects.map((proj) => {
            const items = workItems.filter((w) => w.ProjectID === proj.ProjectID && !w.IsArchived);
            const completed = items.filter((w) => w.Status === 'Done').length;
            const isSelected = proj.ProjectID === activeProjectId;

            return (
              <div
                key={proj.ProjectID}
                className={`bg-white rounded-xl border p-5 space-y-4 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between ${
                  isSelected ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-200'
                }`}
              >
                <div className="space-y-3">
                  {/* Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-blue-700 bg-blue-100 text-xs font-black px-2 py-0.5 rounded border border-blue-200">
                        {proj.ProjectInitial}
                      </span>
                      <h3 className="font-bold text-slate-900 text-sm leading-snug">
                        {proj.ProjectName}
                      </h3>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border shrink-0 ${
                        proj.Status === 'Active'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : proj.Status === 'Planning'
                          ? 'bg-blue-50 text-blue-800 border-blue-300'
                          : proj.Status === 'On Hold'
                          ? 'bg-amber-100 text-amber-900 border-amber-300'
                          : 'bg-slate-100 text-slate-700 border-slate-300'
                      }`}
                    >
                      {proj.Status}
                    </span>
                  </div>

                  {/* Description */}
                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {proj.Description || 'No description provided.'}
                  </p>

                  {/* Meta */}
                  <div className="space-y-1 text-xs text-slate-500 pt-1 border-t border-slate-100">
                    <div className="flex items-center gap-1.5">
                      <User size={13} className="text-slate-400 shrink-0" />
                      <span>Owner: <strong>{proj.ProjectOwner || 'Unassigned'}</strong></span>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-[11px]">
                      <Calendar size={13} className="text-slate-400 shrink-0" />
                      <span>
                        {proj.StartDate} &rarr; {proj.DueDate || 'No Due Date'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Actions */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-slate-500">
                    {isSelected ? `${items.length} work items (${completed} Done)` : proj.ProjectID}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setProjectToDelete(proj);
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                      title={`Hapus Project ${proj.ProjectName}`}
                    >
                      <Trash2 size={15} />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelectProject(proj.ProjectID)}
                      className="px-3 py-1.5 text-xs font-semibold rounded bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <span>Select &amp; Open</span>
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Confirm Delete Project Modal */}
      <ConfirmDeleteModal
        isOpen={!!projectToDelete}
        title="Hapus Project"
        itemCode={projectToDelete?.ProjectInitial}
        itemName={projectToDelete?.ProjectName || ''}
        description="Menghapus project ini akan menghapus permanen data Project beserta seluruh Epic, Sprint, Work Item (Story/Task/Bug), dan Sub-task yang terkait di Google Spreadsheet."
        confirmLabel="Hapus Project"
        onConfirm={async () => {
          if (projectToDelete) {
            await deleteProject(projectToDelete.ProjectID);
          }
        }}
        onClose={() => setProjectToDelete(null)}
      />
    </div>
  );
};
