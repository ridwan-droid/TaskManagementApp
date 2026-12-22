import React, { useState } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import { X, CheckCircle, AlertTriangle, ArrowRight } from 'lucide-react';
import { Sprint } from '../../types/index.ts';

export const CompleteSprintModal: React.FC<{
  isOpen: boolean;
  sprint: Sprint | null;
  onClose: () => void;
}> = ({ isOpen, sprint, onClose }) => {
  const { workItems, sprints, completeSprint } = useApp();

  const [unfinishedAction, setUnfinishedAction] = useState<'backlog' | 'sprint'>('backlog');
  const [targetSprintId, setTargetSprintId] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  if (!isOpen || !sprint) return null;

  const sprintItems = workItems.filter((w) => w.SprintID === sprint.SprintID);
  const completedItems = sprintItems.filter((w) => w.Status === 'Done');
  const unfinishedItems = sprintItems.filter((w) => w.Status !== 'Done');

  const otherSprints = sprints.filter(
    (s) => s.SprintID !== sprint.SprintID && s.Status !== 'Completed'
  );

  const handleComplete = async () => {
    setIsSubmitting(true);
    await completeSprint(sprint.SprintID, unfinishedAction, targetSprintId);
    setIsSubmitting(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
            <CheckCircle size={18} className="text-emerald-600" />
            Complete {sprint.SprintName}
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-md cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Summary metrics */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-center">
              <div className="text-xl font-bold text-emerald-800">
                {completedItems.length}
              </div>
              <div className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider">
                Completed Items
              </div>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-center">
              <div className="text-xl font-bold text-amber-800">
                {unfinishedItems.length}
              </div>
              <div className="text-[11px] font-semibold text-amber-600 uppercase tracking-wider">
                Unfinished Items
              </div>
            </div>
          </div>

          {unfinishedItems.length > 0 ? (
            <div className="space-y-3">
              <div className="flex items-start gap-2 p-3 bg-amber-50/70 border border-amber-200 rounded-lg text-xs text-amber-900">
                <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong>Unfinished work detected.</strong> Unfinished items will NOT be
                  marked as Done. Where should they be moved?
                </div>
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="radio"
                    name="unfinishedAction"
                    value="backlog"
                    checked={unfinishedAction === 'backlog'}
                    onChange={() => setUnfinishedAction('backlog')}
                    className="text-blue-600"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-slate-800">Move to Backlog</div>
                    <div className="text-slate-500 text-[11px]">
                      Items will return to the unassigned backlog for future prioritization.
                    </div>
                  </div>
                </label>

                <label className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="radio"
                    name="unfinishedAction"
                    value="sprint"
                    checked={unfinishedAction === 'sprint'}
                    onChange={() => setUnfinishedAction('sprint')}
                    className="text-blue-600"
                  />
                  <div className="text-xs flex-1">
                    <div className="font-semibold text-slate-800">Move to Another Sprint</div>
                    {unfinishedAction === 'sprint' && (
                      <select
                        value={targetSprintId}
                        onChange={(e) => setTargetSprintId(e.target.value)}
                        className="mt-1.5 w-full p-1.5 text-xs border border-slate-300 rounded bg-white"
                      >
                        <option value="">Select Target Sprint</option>
                        {otherSprints.map((s) => (
                          <option key={s.SprintID} value={s.SprintID}>
                            {s.SprintName} ({s.Status})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </label>
              </div>
            </div>
          ) : (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 text-center font-medium">
              Outstanding work! All {completedItems.length} items in this sprint were completed.
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSubmitting || (unfinishedAction === 'sprint' && !targetSprintId)}
              onClick={handleComplete}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            >
              {isSubmitting ? 'Completing Sprint...' : 'Complete Sprint'}
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
