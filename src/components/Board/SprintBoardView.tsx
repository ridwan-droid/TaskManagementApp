import React, { useState } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import {
  KanbanSquare,
  Plus,
  Target,
  CheckCircle2,
  Clock,
  PauseCircle,
  Sparkles,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import {
  WorkItem,
  WorkItemStatus,
  STATUS_PROGRESS_MAP,
  WORK_ITEM_STATUS_OPTIONS,
  normalizeWorkItemStatus,
  parseAssigneeIds,
  normalizeTaskEstimation,
  getTaskEstimationLabel,
  getTaskEstimationMandays,
  formatMandaysValue,
  formatEstimationMandays,
  countInclusiveWorkingDays,
  getSprintDeadlineAlert,
  getWorkDurationMetrics,
  formatShortTimestamp,
} from '../../types/index.ts';
import {
  WorkItemTypeIcon,
  PriorityIcon,
  UserAvatar,
} from '../Common/Badges.tsx';
import { ConfirmDeleteModal } from '../Modals/ConfirmDeleteModal.tsx';

interface ColumnDef {
  id: string;
  title: string;
  statuses: WorkItemStatus[];
  color: string;
  badgeColor: string;
}

const COLUMNS: ColumnDef[] = [
  {
    id: 'todo',
    title: 'To Do',
    statuses: ['To Do'],
    color: 'border-slate-300',
    badgeColor: 'bg-slate-200 text-slate-700',
  },
  {
    id: 'in_progress',
    title: 'In Progress',
    statuses: ['In Progress 20%', 'In Progress 50%', 'In Progress + SIT 80%'],
    color: 'border-blue-400',
    badgeColor: 'bg-blue-100 text-blue-800',
  },
  {
    id: 'ready_uat',
    title: 'Ready UAT',
    statuses: ['Ready UAT'],
    color: 'border-purple-400',
    badgeColor: 'bg-purple-100 text-purple-800',
  },
  {
    id: 'uat_fixing',
    title: 'UAT & Fixing',
    statuses: ['UAT & Fixing'],
    color: 'border-fuchsia-400',
    badgeColor: 'bg-fuchsia-100 text-fuchsia-800',
  },
  {
    id: 'hold',
    title: 'Hold',
    statuses: ['Hold'],
    color: 'border-amber-400',
    badgeColor: 'bg-amber-100 text-amber-900',
  },
  {
    id: 'done',
    title: 'Done',
    statuses: ['Done'],
    color: 'border-emerald-400',
    badgeColor: 'bg-emerald-100 text-emerald-800',
  },
];

export const SprintBoardView: React.FC = () => {
  const {
    activeProject,
    sprints,
    workItems,
    epics,
    users,
    updateWorkItem,
    deleteWorkItem,
    setSelectedWorkItemId,
    setCurrentView,
  } = useApp();

  const [itemToDelete, setItemToDelete] = useState<WorkItem | null>(null);
  const activeSprint = sprints.find((s) => s.Status === 'Active') || null;

  // Filter items in active sprint
  const sprintItems = activeSprint
    ? workItems.filter((w) => w.SprintID === activeSprint.SprintID && !w.IsArchived)
    : [];

  const sumMD = (items: WorkItem[]) =>
    items.reduce((sum, w) => sum + (Number(getTaskEstimationMandays(w.Estimation)) || 0), 0);

  const totalSprintMD = sumMD(sprintItems);
  const doneSprintMD = sumMD(sprintItems.filter((w) => w.Status === 'Done'));
  const remainingSprintMD = Math.max(0, totalSprintMD - doneSprintMD);
  const sprintWorkingDays = activeSprint
    ? countInclusiveWorkingDays(activeSprint.StartDate, activeSprint.EndDate)
    : 0;
  const sprintBalanceMD = sprintWorkingDays - remainingSprintMD;

  const handleStatusChange = async (item: WorkItem, newStatus: WorkItemStatus) => {
    await updateWorkItem(item.WorkItemID, {
      Status: newStatus,
    });
  };

  if (!activeSprint) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-50/50">
        <div className="w-16 h-16 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
          <KanbanSquare size={32} />
        </div>
        <h2 className="text-lg font-bold text-slate-800 mb-1">No Active Sprint</h2>
        <p className="text-xs text-slate-500 max-w-sm mb-4">
          The Sprint Board requires an active sprint. Start a sprint from your backlog to visualize work in progress.
        </p>
        <button
          onClick={() => setCurrentView('backlog')}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-md shadow-xs transition-colors cursor-pointer"
        >
          Go to Backlog &amp; Sprints
        </button>
      </div>
    );
  }

  const activeSprintAlert = getSprintDeadlineAlert(activeSprint);
  const isCriticalDeadline = Boolean(activeSprintAlert && activeSprintAlert.daysRemaining <= 0);

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-slate-100/70">
      {/* Board Header */}
      <div
        className={`p-4 border-b shrink-0 ${
          activeSprintAlert
            ? isCriticalDeadline
              ? 'bg-red-50/70 border-red-300'
              : 'bg-amber-50/70 border-amber-300'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
              <span>{activeProject?.ProjectName}</span>
              <span>/</span>
              <span className="text-blue-600 font-semibold">{activeSprint.SprintName}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 mt-1">
              <h1 className="text-lg font-bold text-slate-900">Sprint Board</h1>
              <span className="text-xs text-slate-500 font-mono">
                {activeSprint.StartDate} &ndash; {activeSprint.EndDate}
              </span>
              {activeSprintAlert && (
                <span
                  title={`Sprint berakhir pada ${activeSprint.EndDate} (dihitung berdasarkan hari kerja, tidak termasuk Sabtu & Minggu)`}
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                    isCriticalDeadline
                      ? 'bg-red-100 text-red-800 border-red-300 animate-pulse'
                      : 'bg-amber-100 text-amber-900 border-amber-300'
                  }`}
                >
                  {isCriticalDeadline ? (
                    <AlertTriangle size={12} className="text-red-600 shrink-0" />
                  ) : (
                    <Clock size={12} className="text-amber-700 shrink-0" />
                  )}
                  <span>{activeSprintAlert.label}</span>
                </span>
              )}
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
                <span className="px-2.5 py-0.5 rounded-md bg-blue-600 text-white font-bold">
                  Total MD: {formatMandaysValue(totalSprintMD)} MD
                </span>
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                  Done: {formatMandaysValue(doneSprintMD)} MD
                </span>
                <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold">
                  Sprint: {formatMandaysValue(remainingSprintMD)} MD
                </span>
                <span
                  title={`Rumus: Hari Kerja Sprint (${sprintWorkingDays} hk) - Total MD Belum Done (${formatMandaysValue(remainingSprintMD)} MD)`}
                  className={`px-2 py-0.5 rounded-md border font-bold ${
                    sprintBalanceMD < 0
                      ? 'bg-red-100 text-red-800 border-red-300'
                      : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                  }`}
                >
                  {sprintWorkingDays} hk &minus; {formatMandaysValue(remainingSprintMD)} MD ={' '}
                  {sprintBalanceMD > 0 ? '+' : ''}
                  {formatMandaysValue(sprintBalanceMD)} MD
                </span>
              </div>
            </div>
          </div>

          {activeSprint.SprintGoal && (
            <div className="p-2 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900 flex items-center gap-1.5 max-w-md">
              <Target size={14} className="text-blue-600 shrink-0" />
              <span className="truncate">
                <strong>Goal:</strong> {activeSprint.SprintGoal}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Board Columns Grid */}
      <div className="flex-1 overflow-x-auto p-4 flex gap-4">
        {COLUMNS.map((col) => {
          const colItems = sprintItems.filter((w) => col.statuses.includes(w.Status));
          const colMD = sumMD(colItems);

          return (
            <div
              key={col.id}
              className={`w-72 shrink-0 bg-slate-200/60 rounded-xl flex flex-col max-h-full border ${col.color}`}
            >
              {/* Column Header */}
              <div className="p-3 flex items-center justify-between bg-white/70 rounded-t-xl border-b border-slate-200/80">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-800">{col.title}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${col.badgeColor}`}
                  >
                    {colItems.length}
                  </span>
                </div>
                <span className="text-[10px] text-slate-500 font-mono font-semibold">
                  {formatMandaysValue(colMD)} MD
                </span>
              </div>

              {/* Column Cards */}
              <div className="flex-1 overflow-y-auto p-2 space-y-2.5">
                {colItems.map((item) => {
                  const epic = epics.find((e) => e.EpicID === item.EpicID);
                  const assignees = parseAssigneeIds(item.AssigneeID)
                    .map((id) => users.find((u) => u.UserID === id))
                    .filter((u): u is NonNullable<typeof u> => Boolean(u));
                  const isHold = item.Status === 'Hold';

                  return (
                    <div
                      key={item.WorkItemID}
                      onClick={() => setSelectedWorkItemId(item.WorkItemID)}
                      className={`group p-3 bg-white rounded-lg shadow-2xs border transition-all hover:shadow-md cursor-pointer ${
                        isHold
                          ? 'border-amber-400 bg-amber-50/40 ring-1 ring-amber-300'
                          : 'border-slate-200 hover:border-blue-400'
                      }`}
                    >
                      {/* Top key & priority */}
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <div className="flex items-center gap-1.5">
                          <WorkItemTypeIcon type={item.Type} size={13} />
                          <span className="font-mono font-semibold text-slate-700 text-[11px]">
                            {item.WorkItemID}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <PriorityIcon priority={item.Priority} />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setItemToDelete(item);
                            }}
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-all cursor-pointer"
                            title={`Hapus ${item.Type} ${item.WorkItemID}`}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>

                      {/* Summary */}
                      <div className="text-xs font-semibold text-slate-900 line-clamp-2 mb-2">
                        {item.Summary}
                      </div>

                      {/* Epic tag & Lifecycle / Cycle Time indicator */}
                      {(() => {
                        const duration = getWorkDurationMetrics(item);
                        const hasTagOrDuration = Boolean(epic || duration.isStarted || duration.hasCompleteCycleTime);
                        if (!hasTagOrDuration) return null;
                        return (
                          <div className="mb-2 flex flex-wrap items-center gap-1.5">
                            {epic && (
                              <span className="bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-semibold px-2 py-0.5 rounded-full inline-block truncate max-w-full">
                                {epic.EpicName}
                              </span>
                            )}
                            {duration.hasCompleteCycleTime ? (
                              <span
                                title={`Dibuat: ${formatShortTimestamp(duration.createdAt)}\nMulai (Keluar To Do): ${formatShortTimestamp(duration.startedAt)}\nDone: ${formatShortTimestamp(duration.doneAt)}\nLama Pengerjaan: ${duration.formattedWorkingDays} (Total: ${duration.formattedExactDuration})`}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold font-mono"
                              >
                                <CheckCircle2 size={10} />
                                {duration.formattedCompact}
                              </span>
                            ) : duration.isStarted && !duration.isDone ? (
                              <span
                                title={`Dibuat: ${formatShortTimestamp(duration.createdAt)}\nMulai (Keluar To Do): ${formatShortTimestamp(duration.startedAt)}\nSedang berjalan: ${duration.formattedWorkingDays}`}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-semibold font-mono"
                              >
                                <Clock size={10} />
                                {duration.formattedCompact}
                              </span>
                            ) : null}
                          </div>
                        );
                      })()}

                      {/* Bottom row: status change dropdown, SP, avatar */}
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                        {/* Quick transition dropdown */}
                        <select
                          value={normalizeWorkItemStatus(item.Status)}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            handleStatusChange(item, e.target.value as WorkItemStatus)
                          }
                          className="text-[10px] font-semibold py-0.5 px-1 bg-slate-50 border border-slate-200 rounded text-slate-700 max-w-[140px] truncate"
                        >
                          {WORK_ITEM_STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>

                        <div className="flex items-center gap-1.5">
                          {normalizeTaskEstimation(item.Estimation) && (
                            <span
                              title={`Estimasi: ${getTaskEstimationLabel(item.Estimation)}`}
                              className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold font-mono rounded"
                            >
                              {normalizeTaskEstimation(item.Estimation)}
                            </span>
                          )}
                          {(() => {
                            const cardMd = getTaskEstimationMandays(item.Estimation);
                            return (
                              <span
                                title={
                                  cardMd !== ''
                                    ? `Estimasi Mandays: ${formatEstimationMandays(cardMd)}`
                                    : 'Belum ada Estimasi Mandays'
                                }
                                className="px-1.5 py-0.5 bg-slate-100 text-slate-700 text-[10px] font-bold font-mono rounded whitespace-nowrap"
                              >
                                {cardMd !== '' ? `${cardMd} MD` : '- MD'}
                              </span>
                            );
                          })()}
                          {assignees.length > 0 ? (
                            <div
                              className="flex items-center -space-x-1.5"
                              title={assignees.map((a) => a.FullName).join(', ')}
                            >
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
                            <div className="w-5 h-5 rounded-full bg-slate-200 text-slate-400 flex items-center justify-center text-[9px]">
                              ?
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Confirm Delete Work Item Modal */}
      <ConfirmDeleteModal
        isOpen={!!itemToDelete}
        title={itemToDelete ? `Hapus ${itemToDelete.Type}` : 'Hapus Work Item'}
        itemCode={itemToDelete?.WorkItemID}
        itemName={itemToDelete?.Summary || ''}
        description="Work item ini akan dihapus dari Sprint Board & Backlog, serta sub-task dan link terkait akan dibersihkan (ID berurutan tidak akan dipakai ulang)."
        confirmLabel={itemToDelete ? `Hapus ${itemToDelete.Type}` : 'Hapus'}
        onConfirm={async () => {
          if (itemToDelete) {
            await deleteWorkItem(itemToDelete.WorkItemID);
          }
        }}
        onClose={() => setItemToDelete(null)}
      />
    </div>
  );
};
