import React, { useState } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import { X, FolderPlus } from 'lucide-react';
import { ProjectStatus } from '../../types/index.ts';

export const CreateProjectModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
}) => {
  const { createProject, users, showToast } = useApp();

  const [projectName, setProjectName] = useState('');
  const [projectInitial, setProjectInitial] = useState('');
  const [description, setDescription] = useState('');
  const [projectOwner, setProjectOwner] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [dueDate, setDueDate] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('Active');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanInitial = projectInitial.trim().toUpperCase();

    // Exactly 3 uppercase letters
    if (!/^[A-Z]{3}$/.test(cleanInitial)) {
      showToast('Project Initial must contain exactly 3 uppercase letters (e.g., CBT, ERP, OPS).', 'error');
      return;
    }

    if (!projectName.trim()) {
      showToast('Project Name is required.', 'error');
      return;
    }

    setIsSubmitting(true);
    const result = await createProject({
      ProjectName: projectName.trim(),
      ProjectInitial: cleanInitial,
      Description: description.trim(),
      ProjectOwner: projectOwner || users[0]?.FullName || 'PMO Lead',
      StartDate: startDate,
      DueDate: dueDate,
      Status: status,
    });
    setIsSubmitting(false);

    if (result) {
      onClose();
      setProjectName('');
      setProjectInitial('');
      setDescription('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2 text-slate-800 font-bold text-sm">
            <FolderPlus size={18} className="text-blue-600" />
            Create New Project
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-md cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Project Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g. Core Banking Transformation"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Project Initial (Exactly 3 Uppercase Letters){' '}
              <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={3}
              value={projectInitial}
              onChange={(e) => setProjectInitial(e.target.value.toUpperCase())}
              placeholder="e.g. CBT"
              className="w-32 px-3 py-2 text-xs font-mono font-bold tracking-widest uppercase border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Used as prefix for work item IDs: e.g. <span className="font-mono">{projectInitial || 'CBT'}2026-1</span>
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Project Owner
            </label>
            <select
              value={projectOwner}
              onChange={(e) => setProjectOwner(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden bg-white"
            >
              <option value="">Select Project Owner</option>
              {users.map((u) => (
                <option key={u.UserID} value={u.FullName}>
                  {u.FullName} ({u.Role})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden bg-white"
            >
              <option value="Planning">Planning</option>
              <option value="Active">Active</option>
              <option value="On Hold">On Hold</option>
              <option value="Completed">Completed</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief summary of project goals and scope..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors shadow-xs cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'Creating Project...' : 'Create Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
