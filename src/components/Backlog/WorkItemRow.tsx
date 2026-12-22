import React, { useState } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import {
  GripVertical,
  ChevronRight,
  ChevronDown,
  ShieldAlert,
  CornerDownRight,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  WorkItem,
  SubTask,
  parseAssigneeIds,
  normalizeTaskEstimation,
  getTaskEstimationLabel,
  getTaskEstimationMandays,
  formatEstimationMandays,
} from '../../types/index.ts';
import {
  WorkItemTypeIcon,
  PriorityIcon,
  StatusBadge,
  UserAvatar,
} from '../Common/Badges.tsx';
import { ConfirmDeleteModal } from '../Modals/ConfirmDeleteModal.tsx';

interface WorkItemRowProps {
  item: WorkItem;
  dragHandleProps?: any;
  onOpenCreateSubtask?: (parentTaskId: string) => void;
}

export const WorkItemRow: React.FC<WorkItemRowProps> = ({
  item,
  dragHandleProps,
  onOpenCreateSubtask,
}) => {
  const {
    setSelectedWorkItemId,
    subtasks,
    epics,
    users,
    linkedItems,
    deleteWorkItem,
    deleteSubTask,
  } = useApp();

  const [isExpanded, setIsExpanded] = useState(false);
  const [confirmDeleteType, setConfirmDeleteType] = useState<'workitem' | 'subtask' | null>(null);
  const [subtaskToDelete, setSubtaskToDelete] = useState<SubTask | null>(null);

  const itemSubtasks = subtasks.filter((s) => s.ParentTaskID === item.WorkItemID);
  const completedSubtasks = itemSubtasks.filter((s) => s.Status === 'Done');

  const epic = epics.find((e) => e.EpicID === item.EpicID);
  const assignees = parseAssigneeIds(item.AssigneeID)
    .map((id) => users.find((u) => u.UserID === id))
    .filter((u): u is NonNullable<typeof u> => Boolean(u));

  // Check if blocked by any work item
  const isBlocked = linkedItems.some(
    (l) => l.TargetWorkItemID === item.WorkItemID && l.RelationshipType === 'Blocks'
  );

  return (
    <div className="group border-b border-slate-200/80 last:border-b-0 bg-white hover:bg-blue-50/40 transition-colors">
      <div
        onClick={() => setSelectedWorkItemId(item.WorkItemID)}
        className="flex items-center gap-2 px-3 py-2 text-xs select-none cursor-pointer"
      >
        {/* Drag Handle */}
        <div
          {...dragHandleProps}
          onClick={(e) => e.stopPropagation()}
          className="text-slate-300 group-hover:text-slate-500 cursor-grab active:cursor-grabbing p-0.5 shrink-0"
          title="Drag to move between Sprints or Backlog"
        >
          <GripVertical size={14} />
        </div>

        {/* Expand Subtasks toggle if Task has subtasks */}
        {item.Type === 'Task' ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsExpanded(!isExpanded);
            }}
            className="text-slate-400 hover:text-slate-700 w-4 flex items-center justify-center rounded cursor-pointer shrink-0"
            title={isExpanded ? 'Collapse Sub-tasks' : 'Expand Sub-tasks'}
          >
            {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        ) : (
          <div className="w-4 shrink-0" />
        )}

        {/* Issue Type Icon */}
        <div className="shrink-0 flex items-center justify-center">
          <WorkItemTypeIcon type={item.Type} size={14} />
        </div>

        {/* Work Item ID Key */}
        <span className="font-mono font-semibold text-slate-700 min-w-[85px] shrink-0 text-[11px]">
          {item.WorkItemID}
        </span>

        {/* Blocked Badge */}
        {isBlocked && (
          <span
            title="Blocked by another work item"
            className="inline-flex items-center gap-1 bg-red-100 text-red-700 border border-red-200 px-1.5 py-0.5 rounded text-[10px] font-bold"
          >
            <ShieldAlert size={11} className="text-red-600" />
            BLOCKED
          </span>
        )}

        {/* Summary Title */}
        <div className="flex-1 font-medium text-slate-900 truncate">
          {item.Summary}
        </div>

        {/* Subtask count badge */}
        {item.Type === 'Task' && itemSubtasks.length > 0 && (
          <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-mono shrink-0">
            {completedSubtasks.length}/{itemSubtasks.length} Sub-tasks
          </span>
        )}

        {/* Epic Badge */}
        {epic && (
          <span className="hidden md:inline-block bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-semibold px-2 py-0.5 rounded-full max-w-[130px] truncate shrink-0">
            {epic.EpicName}
          </span>
        )}

        {/* Status Badge */}
        <div className="shrink-0 min-w-[110px]">
          <StatusBadge status={item.Status} showProgress={true} />
        </div>

        {/* Priority Icon */}
        <div className="shrink-0 w-6 flex justify-center">
          <PriorityIcon priority={item.Priority} />
        </div>

        {/* Estimation Size Badge */}
        <div className="shrink-0 w-8 flex justify-center">
          {normalizeTaskEstimation(item.Estimation) ? (
            <span
              className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold font-mono bg-indigo-50 text-indigo-700 border border-indigo-200"
              title={`Estimasi: ${getTaskEstimationLabel(item.Estimation)}`}
            >
              {normalizeTaskEstimation(item.Estimation)}
            </span>
          ) : (
            <span className="text-[10px] text-slate-300 font-mono">-</span>
          )}
        </div>

        {/* Est. MD (Estimasi Mandays) */}
        <div className="shrink-0 w-14 text-center">
          {(() => {
            const mandays = getTaskEstimationMandays(item.Estimation);
            return (
              <span
                className={`inline-block min-w-[34px] px-1.5 py-0.5 rounded text-[10px] font-bold font-mono ${
                  mandays !== ''
                    ? 'bg-slate-100 text-slate-700 border border-slate-200'
                    : 'text-slate-400'
                }`}
                title={
                  mandays !== ''
                    ? `Estimasi Mandays: ${formatEstimationMandays(mandays)}`
                    : 'Belum ada Estimasi Mandays'
                }
              >
                {mandays !== '' ? mandays : '-'}
              </span>
            );
          })()}
        </div>

        {/* Assignee Avatars (up to 2 PICs) */}
        <div
          className="shrink-0 min-w-[32px] flex items-center justify-center"
          title={assignees.length > 0 ? assignees.map((a) => a.FullName).join(', ') : 'Unassigned'}
        >
          {assignees.length > 0 ? (
            <div className="flex items-center -space-x-1.5">
              {assignees.map((a) => (
                <UserAvatar
                  key={a.UserID}
                  name={a.FullName}
                  avatarText={a.Avatar}
                  size="xs"
                  className="ring-1 ring-white"
                />
              ))}
            </div>
          ) : (
            <div
              title="Unassigned"
              className="w-5 h-5 rounded-full bg-slate-200 border border-dashed border-slate-300 flex items-center justify-center text-[9px] text-slate-400"
            >
              ?
            </div>
          )}
        </div>

        {/* Quick Delete Action */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setConfirmDeleteType('workitem');
          }}
          className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-all cursor-pointer shrink-0"
          title={`Hapus ${item.Type} ${item.WorkItemID}`}
        >
          <Trash2 size={13} />
        </button>
      </div>

      {/* Expandable Sub-tasks section */}
      {isExpanded && item.Type === 'Task' && (
        <div className="bg-slate-50/80 border-t border-slate-100 py-1.5 pl-10 pr-4 space-y-1">
          {itemSubtasks.length === 0 ? (
            <div className="text-[11px] text-slate-500 py-1 flex items-center justify-between">
              <span>No sub-tasks yet for this Task.</span>
              {onOpenCreateSubtask && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenCreateSubtask(item.WorkItemID);
                  }}
                  className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 text-[11px] font-semibold cursor-pointer"
                >
                  <Plus size={12} /> Add Sub-task
                </button>
              )}
            </div>
          ) : (
            <>
              {itemSubtasks.map((st: SubTask) => {
                const subAssignees = parseAssigneeIds(st.AssigneeID)
                  .map((id) => users.find((u) => u.UserID === id))
                  .filter((u): u is NonNullable<typeof u> => Boolean(u));
                return (
                  <div
                    key={st.SubTaskID}
                    className="flex items-center justify-between text-xs py-1 px-2 rounded hover:bg-white border border-transparent hover:border-slate-200 transition-colors"
                  >
                    <div className="flex items-center gap-2 flex-1 truncate">
                      <CornerDownRight size={13} className="text-slate-400 shrink-0" />
                      <span className="font-mono text-[10px] text-slate-500 shrink-0">
                        {st.SubTaskID}
                      </span>
                      <span className="font-medium text-slate-800 truncate">
                        {st.SubTaskName}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <StatusBadge status={st.Status} showProgress={true} />
                      <div className="w-6 flex justify-center">
                        <PriorityIcon priority={st.Priority} />
                      </div>
                      <div className="w-8 flex justify-center">
                        {normalizeTaskEstimation(st.Estimation) ? (
                          <span
                            className="px-1.5 py-0.5 rounded text-[10px] font-bold font-mono bg-indigo-50 text-indigo-700 border border-indigo-200"
                            title={`Estimasi: ${getTaskEstimationLabel(st.Estimation)}`}
                          >
                            {normalizeTaskEstimation(st.Estimation)}
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-300 font-mono">-</span>
                        )}
                      </div>
                      <div className="w-14 text-center">
                        {(() => {
                          const stMandays = getTaskEstimationMandays(st.Estimation);
                          return (
                            <span
                              className={`inline-block min-w-[34px] px-1.5 py-0.5 rounded text-[10px] font-bold font-mono ${
                                stMandays !== ''
                                  ? 'bg-slate-100 text-slate-700 border border-slate-200'
                                  : 'text-slate-400'
                              }`}
                              title={
                                stMandays !== ''
                                  ? `Estimasi Mandays: ${formatEstimationMandays(stMandays)}`
                                  : 'Belum ada Estimasi Mandays'
                              }
                            >
                              {stMandays !== '' ? stMandays : '-'}
                            </span>
                          );
                        })()}
                      </div>
                      {subAssignees.length > 0 ? (
                        <div className="flex items-center -space-x-1.5">
                          {subAssignees.map((sa) => (
                            <UserAvatar
                              key={sa.UserID}
                              name={sa.FullName}
                              avatarText={sa.Avatar}
                              size="xs"
                              className="ring-1 ring-white"
                            />
                          ))}
                        </div>
                      ) : (
                        <div className="w-5 h-5 rounded-full bg-slate-200 flex items-center justify-center text-[9px] text-slate-400">
                          -
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSubtaskToDelete(st);
                          setConfirmDeleteType('subtask');
                        }}
                        className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                        title={`Hapus Sub-task ${st.SubTaskID}`}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}

              {onOpenCreateSubtask && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenCreateSubtask(item.WorkItemID);
                    }}
                    className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 text-[11px] font-semibold cursor-pointer"
                  >
                    <Plus size={12} /> Add Sub-task
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Confirm Delete Modal */}
      <ConfirmDeleteModal
        isOpen={confirmDeleteType !== null}
        title={confirmDeleteType === 'subtask' ? 'Hapus Sub-task' : `Hapus ${item.Type}`}
        itemCode={confirmDeleteType === 'subtask' ? subtaskToDelete?.SubTaskID : item.WorkItemID}
        itemName={confirmDeleteType === 'subtask' ? subtaskToDelete?.SubTaskName || '' : item.Summary}
        description={
          confirmDeleteType === 'subtask'
            ? 'Sub-task ini akan dihapus permanen dari Google Spreadsheet.'
            : `${item.Type} ini akan dihapus dari Backlog & Sprint Board, serta sub-task dan link terkait akan dibersihkan (ID berurutan tidak akan dipakai ulang).`
        }
        confirmLabel={confirmDeleteType === 'subtask' ? 'Hapus Sub-task' : `Hapus ${item.Type}`}
        onConfirm={async () => {
          if (confirmDeleteType === 'subtask' && subtaskToDelete) {
            await deleteSubTask(subtaskToDelete.SubTaskID);
          } else if (confirmDeleteType === 'workitem') {
            await deleteWorkItem(item.WorkItemID);
          }
        }}
        onClose={() => {
          setConfirmDeleteType(null);
          setSubtaskToDelete(null);
        }}
      />
    </div>
  );
};
