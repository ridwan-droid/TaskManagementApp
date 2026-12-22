import React, { useState } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import { X, PlusCircle } from 'lucide-react';
import {
  WorkItemType,
  Priority,
  WorkItemStatus,
  TaskEstimation,
  STATUS_PROGRESS_MAP,
  WORK_ITEM_STATUS_OPTIONS,
  TASK_ESTIMATION_OPTIONS,
  getTaskEstimationMandays,
  formatEstimationMandays,
  formatAssigneeIds,
} from '../../types/index.ts';
import { WorkItemTypeIcon } from '../Common/Badges.tsx';

export const CreateWorkItemModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
}) => {
  const { createWorkItem, epics, users, activeProject, showToast } = useApp();

  const [type, setType] = useState<WorkItemType>('Story');
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [epicId, setEpicId] = useState('');
  const [priority, setPriority] = useState<Priority>('Medium');
  const [assigneeId1, setAssigneeId1] = useState('');
  const [assigneeId2, setAssigneeId2] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [dueDate, setDueDate] = useState('');
  const [storyPoints, setStoryPoints] = useState<number>(3);
  const [estimation, setEstimation] = useState<TaskEstimation | ''>('');
  const [status, setStatus] = useState<WorkItemStatus>('To Do');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim()) {
      showToast('Summary is required.', 'error');
      return;
    }
    if (!estimation) {
      showToast('Estimasi pengerjaan wajib dipilih.', 'error');
      return;
    }

    setIsSubmitting(true);
    const created = await createWorkItem({
      Type: type,
      Summary: summary.trim(),
      Description: description.trim(),
      EpicID: epicId,
      Priority: priority,
      AssigneeID: formatAssigneeIds([assigneeId1, assigneeId2]),
      StartDate: startDate,
      DueDate: dueDate,
      StoryPoints: Number(storyPoints) || 0,
      Estimation: estimation,
      EstimationMandays: getTaskEstimationMandays(estimation),
      Status: status,
      Progress: STATUS_PROGRESS_MAP[status] ?? 0,
      SprintID: '', // Every newly created work item automatically enters Backlog!
    });
    setIsSubmitting(false);

    if (created) {
      onClose();
      setSummary('');
      setDescription('');
      setAssigneeId1('');
      setAssigneeId2('');
      setEstimation('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2 text-slate-800 font-bold text-sm">
            <PlusCircle size={18} className="text-blue-600" />
            Create Work Item in {activeProject?.ProjectName}
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-md cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Issue Type Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Work Item Type <span className="text-red-500">*</span>
            </label>
            <div className="flex gap-2">
              {(['Story', 'Task', 'Bug'] as WorkItemType[]).map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => setType(t)}
                  className={`flex-1 py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    type === t
                      ? 'border-blue-600 bg-blue-50 text-blue-700 ring-1 ring-blue-500/20'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <WorkItemTypeIcon type={t} size={15} />
                  <span>{t}</span>
                </button>
              ))}
            </div>
            {type === 'Task' && (
              <p className="text-[11px] text-blue-600 mt-1">
                Tasks can contain Sub-tasks once created.
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Summary / Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="What needs to be done?"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Provide background, acceptance criteria, or details..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Epic (Optional)
              </label>
              <select
                value={epicId}
                onChange={(e) => setEpicId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden bg-white"
              >
                <option value="">No Epic</option>
                {epics.map((ep) => (
                  <option key={ep.EpicID} value={ep.EpicID}>
                    {ep.EpicName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden bg-white"
              >
                <option value="Highest">Highest</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
                <option value="Lowest">Lowest</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                PIC 1 (Assignee Utama)
              </label>
              <select
                value={assigneeId1}
                onChange={(e) => {
                  const val = e.target.value;
                  setAssigneeId1(val);
                  if (val && val === assigneeId2) setAssigneeId2('');
                }}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden bg-white"
              >
                <option value="">Unassigned</option>
                {users.map((u) => (
                  <option key={u.UserID} value={u.UserID}>
                    {u.FullName} ({u.Role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                PIC 2 (Opsional)
              </label>
              <select
                value={assigneeId2}
                onChange={(e) => setAssigneeId2(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden bg-white"
              >
                <option value="">Tidak ada PIC 2</option>
                {users
                  .filter((u) => u.UserID !== assigneeId1)
                  .map((u) => (
                    <option key={u.UserID} value={u.UserID}>
                      {u.FullName} ({u.Role})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Story Point Estimate
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={storyPoints}
                onChange={(e) => setStoryPoints(parseInt(e.target.value, 10) || 0)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Estimasi Pengerjaan <span className="text-red-500">*</span>
              </label>
              <select
                required
                value={estimation}
                onChange={(e) => setEstimation(e.target.value as TaskEstimation | '')}
                className={`w-full px-3 py-2 text-xs border rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden bg-white ${
                  !estimation ? 'border-amber-400' : 'border-slate-300'
                }`}
              >
                <option value="">Pilih Estimasi</option>
                {TASK_ESTIMATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Estimasi Mandays (Otomatis)
              </label>
              <input
                type="text"
                readOnly
                value={estimation ? formatEstimationMandays(estimation) : 'Otomatis sesuai estimasi'}
                className={`w-full px-3 py-2 text-xs border rounded-md font-mono font-semibold bg-slate-50 cursor-default ${
                  estimation ? 'border-indigo-200 text-indigo-700' : 'border-slate-200 text-slate-400'
                }`}
              />
            </div>
            <div className="flex items-end pb-2 text-[11px] text-slate-500 leading-tight">
              XS = 0.5 hari &bull; S = 2 hari &bull; M = 4 hari &bull; L = 7 hari &bull; XL = 10 hari
            </div>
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
              Initial Status (Progress auto-calculated)
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as WorkItemStatus)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden bg-white"
            >
              {WORK_ITEM_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="p-3 bg-blue-50 rounded-lg border border-blue-200 text-[11px] text-blue-800">
            <strong>Backlog Rule:</strong> New work items are automatically placed in the <strong>Backlog</strong>. You can drag and drop them into the Active Sprint at any time.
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
              {isSubmitting ? 'Creating...' : 'Create in Backlog'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
