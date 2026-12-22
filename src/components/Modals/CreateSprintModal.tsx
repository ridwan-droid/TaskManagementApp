import React, { useState } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import { X, CalendarPlus } from 'lucide-react';

export const CreateSprintModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
}) => {
  const { createSprint, activeProject, sprints, showToast } = useApp();

  const today = new Date().toISOString().split('T')[0];
  const fourteenDaysLater = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
    .toISOString()
    .split('T')[0];

  const nextSprintNum = sprints.length + 1;
  const defaultName = `${activeProject?.ProjectInitial || 'PRJ'} Sprint ${nextSprintNum}`;

  const [sprintName, setSprintName] = useState(defaultName);
  const [sprintGoal, setSprintGoal] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(fourteenDaysLater);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleStartDateChange = (val: string) => {
    setStartDate(val);
    // Automatically set end date to 14 days after start date
    const d = new Date(val);
    const end = new Date(d.getTime() + 14 * 24 * 60 * 60 * 1000);
    setEndDate(end.toISOString().split('T')[0]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sprintName.trim()) {
      showToast('Sprint Name is required.', 'error');
      return;
    }
    if (!sprintGoal.trim()) {
      showToast('Sprint Goal is required.', 'error');
      return;
    }
    if (new Date(endDate) < new Date(startDate)) {
      showToast('End Date cannot be earlier than Start Date.', 'error');
      return;
    }

    setIsSubmitting(true);
    const result = await createSprint({
      SprintName: sprintName.trim(),
      SprintGoal: sprintGoal.trim(),
      StartDate: startDate,
      EndDate: endDate,
    });
    setIsSubmitting(false);

    if (result) {
      onClose();
      setSprintGoal('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2 text-slate-800 font-bold text-sm">
            <CalendarPlus size={18} className="text-blue-600" />
            Create Sprint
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
              Sprint Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={sprintName}
              onChange={(e) => setSprintName(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden font-medium"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Sprint Goal <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={2}
              required
              value={sprintGoal}
              onChange={(e) => setSprintGoal(e.target.value)}
              placeholder="What is the objective or deliverable for this sprint?"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Wajib diisi untuk menjelaskan objektif atau target sprint ini.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Start Date
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => handleStartDateChange(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                End Date (14 Days Default)
              </label>
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
              />
            </div>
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
              {isSubmitting ? 'Creating...' : 'Create Sprint'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
