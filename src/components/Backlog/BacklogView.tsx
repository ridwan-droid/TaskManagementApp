import React, { useState, useMemo } from 'react';
import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { useApp } from '../../context/AppContext.tsx';
import {
  Plus,
  Play,
  CheckCircle,
  ChevronDown,
  ChevronRight,
  Filter,
  Search,
  Target,
  Sparkles,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import {
  WorkItem,
  Sprint,
  WorkItemType,
  Priority,
  WorkItemStatus,
  WORK_ITEM_STATUS_OPTIONS,
  hasAssigneeId,
  getSprintDeadlineAlert,
  getTaskEstimationMandays,
  formatMandaysValue,
  countInclusiveWorkingDays,
} from '../../types/index.ts';
import { DraggableWorkItemRow } from './DraggableWorkItemRow.tsx';
import { DroppableContainer } from './DroppableContainer.tsx';
import { CreateWorkItemModal } from '../Modals/CreateWorkItemModal.tsx';
import { CreateSprintModal } from '../Modals/CreateSprintModal.tsx';
import { CompleteSprintModal } from '../Modals/CompleteSprintModal.tsx';
import { ProjectSwitchLoader } from '../Common/ProjectSwitchLoader.tsx';

const WorkItemListHeader: React.FC = () => (
  <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-50/90 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase tracking-wider select-none">
    <div className="w-[18px] shrink-0" />
    <div className="w-4 shrink-0" />
    <div className="w-[14px] shrink-0" />
    <div className="min-w-[85px] shrink-0">Key</div>
    <div className="flex-1 min-w-0">Summary</div>
    <div className="shrink-0 min-w-[110px]">Status</div>
    <div className="shrink-0 w-6 text-center" title="Priority">Prio</div>
    <div className="shrink-0 w-8 text-center" title="Ukuran Estimasi">Est.</div>
    <div className="shrink-0 w-14 text-center whitespace-nowrap" title="Estimasi Mandays (hari)">
      Est. MD
    </div>
    <div className="shrink-0 min-w-[32px] text-center">PIC</div>
    <div className="w-[21px] shrink-0" />
  </div>
);

export const BacklogView: React.FC = () => {
  const {
    activeProject,
    sprints,
    workItems,
    moveWorkItemSprint,
    updateSprint,
    epics,
    users,
    isSwitchingProject,
    showToast,
  } = useApp();

  // Modals
  const [isCreateItemModalOpen, setIsCreateItemModalOpen] = useState(false);
  const [isCreateSprintModalOpen, setIsCreateSprintModalOpen] = useState(false);
  const [completingSprint, setCompletingSprint] = useState<Sprint | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEpicId, setSelectedEpicId] = useState('');
  const [selectedAssigneeId, setSelectedAssigneeId] = useState('');
  const [selectedType, setSelectedType] = useState<WorkItemType | ''>('');
  const [selectedPriority, setSelectedPriority] = useState<Priority | ''>('');
  const [selectedStatus, setSelectedStatus] = useState<WorkItemStatus | ''>('');
  const [sortBy, setSortBy] = useState<'none' | 'due' | 'priority' | 'mandays'>('none');

  // Collapse states
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});

  const toggleCollapse = (id: string) => {
    setCollapsedSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // DnD sensors
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;

    const workItemId = active.id as string;
    const item = workItems.find((w) => w.WorkItemID === workItemId);
    if (!item) return;

    let targetSprintId = '';
    if (over.id !== 'backlog') {
      targetSprintId = over.id as string;
    }

    if (item.SprintID !== targetSprintId) {
      moveWorkItemSprint(workItemId, targetSprintId);
    }
  };

  // Sprints classification
  const activeSprint = sprints.find((s) => s.Status === 'Active') || null;
  const futureSprints = sprints.filter((s) => s.Status === 'Future');

  // Filter items
  const filteredWorkItems = useMemo(() => {
    return workItems.filter((item) => {
      if (item.IsArchived) return false;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesId = item.WorkItemID.toLowerCase().includes(query);
        const matchesSummary = item.Summary.toLowerCase().includes(query);
        if (!matchesId && !matchesSummary) return false;
      }
      if (selectedEpicId && item.EpicID !== selectedEpicId) return false;
      if (selectedAssigneeId && !hasAssigneeId(item.AssigneeID, selectedAssigneeId)) return false;
      if (selectedType && item.Type !== selectedType) return false;
      if (selectedPriority && item.Priority !== selectedPriority) return false;
      if (selectedStatus && item.Status !== selectedStatus) return false;
      return true;
    });
  }, [
    workItems,
    searchQuery,
    selectedEpicId,
    selectedAssigneeId,
    selectedType,
    selectedPriority,
    selectedStatus,
  ]);

  // Sort items
  const sortItems = (items: WorkItem[]) => {
    if (sortBy === 'none') return items;
    return [...items].sort((a, b) => {
      if (sortBy === 'mandays') {
        const mdA = Number(getTaskEstimationMandays(a.Estimation)) || 0;
        const mdB = Number(getTaskEstimationMandays(b.Estimation)) || 0;
        return mdB - mdA;
      }
      if (sortBy === 'due') {
        if (!a.DueDate) return 1;
        if (!b.DueDate) return -1;
        return new Date(a.DueDate).getTime() - new Date(b.DueDate).getTime();
      }
      if (sortBy === 'priority') {
        const order: Record<Priority, number> = {
          Highest: 5,
          High: 4,
          Medium: 3,
          Low: 2,
          Lowest: 1,
        };
        return order[b.Priority] - order[a.Priority];
      }
      return 0;
    });
  };

  const backlogItems = useMemo(() => {
    return sortItems(filteredWorkItems.filter((w) => !w.SprintID || w.SprintID === ''));
  }, [filteredWorkItems, sortBy]);

  const activeSprintItems = useMemo(() => {
    if (!activeSprint) return [];
    return sortItems(filteredWorkItems.filter((w) => w.SprintID === activeSprint.SprintID));
  }, [filteredWorkItems, activeSprint, sortBy]);

  const sumMD = (items: WorkItem[]) =>
    items.reduce((acc, w) => acc + (Number(getTaskEstimationMandays(w.Estimation)) || 0), 0);

  const totalAllMD = sumMD(filteredWorkItems);
  const completedAllMD = sumMD(filteredWorkItems.filter((w) => w.Status === 'Done'));
  const totalBacklogMD = sumMD(backlogItems);

  // Active sprint stats
  const activeSprintTotalItems = activeSprintItems.length;
  const activeSprintCompletedItems = activeSprintItems.filter((w) => w.Status === 'Done').length;
  const activeSprintRemainingItems = activeSprintTotalItems - activeSprintCompletedItems;
  const activeSprintTotalMD = sumMD(activeSprintItems);
  const activeSprintCompletedMD = sumMD(activeSprintItems.filter((w) => w.Status === 'Done'));
  const activeSprintRemainingMD = Math.max(0, activeSprintTotalMD - activeSprintCompletedMD);
  const activeSprintWorkingDays = activeSprint
    ? countInclusiveWorkingDays(activeSprint.StartDate, activeSprint.EndDate)
    : 0;
  const activeSprintBalanceMD = activeSprintWorkingDays - activeSprintRemainingMD;
  const activeSprintProgress =
    activeSprintTotalMD > 0
      ? Math.round((activeSprintCompletedMD / activeSprintTotalMD) * 100)
      : activeSprintTotalItems > 0
      ? Math.round((activeSprintCompletedItems / activeSprintTotalItems) * 100)
      : 0;

  const handleStartSprint = async (sprint: Sprint) => {
    if (!sprint.SprintGoal) {
      showToast('A sprint must have a valid goal before starting. Please set a goal first.', 'error');
      return;
    }
    await updateSprint(sprint.SprintID, { Status: 'Active' });
  };

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      <div className="flex-1 overflow-y-auto bg-slate-50/50 p-6 space-y-6">
        {/* Page Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
              <span>Projects</span>
              <span>/</span>
              <span className="text-slate-800 font-semibold">{activeProject?.ProjectName}</span>
              <span>/</span>
              <span className="text-blue-600 font-semibold">Backlog &amp; Sprints</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 mt-1">
              <h1 className="text-xl font-bold text-slate-900">Backlog</h1>
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                {isSwitchingProject ? (
                  <>
                    <span className="pmo-skeleton inline-block h-6 w-28 rounded-md" />
                    <span className="pmo-skeleton inline-block h-6 w-24 rounded-md" />
                    <span className="pmo-skeleton inline-block h-6 w-24 rounded-md" />
                    <span className="pmo-skeleton inline-block h-6 w-24 rounded-md" />
                  </>
                ) : (
                  <>
                    <span className="px-2.5 py-1 rounded-md bg-blue-600 text-white font-bold shadow-2xs">
                      Total MD: {formatMandaysValue(totalAllMD)} MD
                    </span>
                    <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                      Done: {formatMandaysValue(completedAllMD)} MD
                    </span>
                    {activeSprint && (
                      <span
                        title={`Total MD Sprint Berjalan: ${formatMandaysValue(activeSprintTotalMD)} MD (Belum Done: ${formatMandaysValue(activeSprintRemainingMD)} MD)`}
                        className="px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold"
                      >
                        Sprint: {formatMandaysValue(activeSprintTotalMD)} MD
                      </span>
                    )}
                    <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
                      Backlog: {formatMandaysValue(totalBacklogMD)} MD
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsCreateSprintModalOpen(true)}
              className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-md shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus size={14} className="text-slate-600" />
              Create Sprint
            </button>
            <button
              onClick={() => setIsCreateItemModalOpen(true)}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-md shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus size={14} />
              Create Work Item
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-white p-3 rounded-lg border border-slate-200/90 shadow-2xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-[145px_repeat(6,minmax(0,1fr))_auto] gap-2 items-center">
            {/* Search (Compact) */}
            <div className="relative col-span-2 sm:col-span-1 min-w-0">
              <Search size={13} className="absolute left-2.5 top-2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Search..."
                title="Search key or summary"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-7 pr-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded focus:bg-white focus:border-blue-500 focus:outline-hidden"
              />
            </div>

            {/* Epic Filter */}
            <select
              value={selectedEpicId}
              onChange={(e) => setSelectedEpicId(e.target.value)}
              className="w-full min-w-0 px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded text-slate-700 focus:outline-hidden truncate"
            >
              <option value="">All Epics</option>
              {epics.map((ep) => (
                <option key={ep.EpicID} value={ep.EpicID}>
                  {ep.EpicName}
                </option>
              ))}
            </select>

            {/* Assignee Filter */}
            <select
              value={selectedAssigneeId}
              onChange={(e) => setSelectedAssigneeId(e.target.value)}
              className="w-full min-w-0 px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded text-slate-700 focus:outline-hidden truncate"
            >
              <option value="">All Assignees</option>
              {users.map((u) => (
                <option key={u.UserID} value={u.UserID}>
                  {u.FullName}
                </option>
              ))}
            </select>

            {/* Type Filter */}
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value as any)}
              className="w-full min-w-0 px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded text-slate-700 focus:outline-hidden truncate"
            >
              <option value="">All Types</option>
              <option value="Story">Story</option>
              <option value="Task">Task</option>
              <option value="Bug">Bug</option>
            </select>

            {/* Priority Filter */}
            <select
              value={selectedPriority}
              onChange={(e) => setSelectedPriority(e.target.value as any)}
              className="w-full min-w-0 px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded text-slate-700 focus:outline-hidden truncate"
            >
              <option value="">All Priorities</option>
              <option value="Highest">Highest</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
              <option value="Lowest">Lowest</option>
            </select>

            {/* Status Filter */}
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as any)}
              className="w-full min-w-0 px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded text-slate-700 focus:outline-hidden truncate"
            >
              <option value="">All Statuses</option>
              {WORK_ITEM_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* Sort Selector */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              aria-label="Sort work items"
              className="w-full min-w-0 px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded text-slate-700 focus:outline-hidden truncate"
            >
              <option value="none">Sort: Default</option>
              <option value="mandays">Sort: Est. MD</option>
              <option value="due">Sort: Due Date</option>
              <option value="priority">Sort: Priority</option>
            </select>

            {(searchQuery ||
              selectedEpicId ||
              selectedAssigneeId ||
              selectedType ||
              selectedPriority ||
              selectedStatus ||
              sortBy !== 'none') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedEpicId('');
                  setSelectedAssigneeId('');
                  setSelectedType('');
                  setSelectedPriority('');
                  setSelectedStatus('');
                  setSortBy('none');
                }}
                className="col-span-2 sm:col-span-4 xl:col-span-1 text-xs text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded font-semibold px-2.5 py-1.5 cursor-pointer whitespace-nowrap justify-self-end"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {isSwitchingProject ? (
          <ProjectSwitchLoader project={activeProject} />
        ) : (
        <>
        {/* SECTION A: ACTIVE SPRINT */}
        {activeSprint ? (() => {
          const activeSprintAlert = getSprintDeadlineAlert(activeSprint);
          const isCritical = activeSprintAlert && activeSprintAlert.daysRemaining <= 0;

          return (
            <div
              className={`bg-white rounded-lg border shadow-2xs overflow-hidden transition-colors ${
                activeSprintAlert
                  ? isCritical
                    ? 'border-red-400 ring-2 ring-red-200/80'
                    : 'border-amber-400 ring-2 ring-amber-200/80'
                  : 'border-slate-200/90'
              }`}
            >
              {/* Active Sprint Header */}
              <div
                className={`p-4 border-b ${
                  activeSprintAlert
                    ? isCritical
                      ? 'bg-red-50/80 border-red-200'
                      : 'bg-amber-50/80 border-amber-200'
                    : 'bg-slate-50/70 border-slate-200'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => toggleCollapse(activeSprint.SprintID)}
                        className="text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {collapsedSections[activeSprint.SprintID] ? (
                          <ChevronRight size={16} />
                        ) : (
                          <ChevronDown size={16} />
                        )}
                      </button>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 uppercase tracking-wider">
                        Active Sprint
                      </span>
                      <h2 className="text-sm font-bold text-slate-900">
                        {activeSprint.SprintName}
                      </h2>
                      <span className="text-xs text-slate-500">
                        ({activeSprint.StartDate} &ndash; {activeSprint.EndDate})
                      </span>
                      {activeSprintAlert && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                            isCritical
                              ? 'bg-red-100 text-red-800 border-red-300 animate-pulse'
                              : 'bg-amber-100 text-amber-900 border-amber-300'
                          }`}
                          title={`Sprint berakhir pada ${activeSprint.EndDate} (dihitung berdasarkan hari kerja, tidak termasuk Sabtu & Minggu)`}
                        >
                          {isCritical ? (
                            <AlertTriangle size={12} className="text-red-600 shrink-0" />
                          ) : (
                            <Clock size={12} className="text-amber-700 shrink-0" />
                          )}
                          <span>{activeSprintAlert.label}</span>
                        </span>
                      )}
                    </div>

                    {activeSprint.SprintGoal && (
                      <div className="flex items-center gap-1.5 text-xs text-slate-600 pl-6">
                        <Target size={14} className="text-blue-600 shrink-0" />
                        <span>
                          <strong>Goal:</strong> {activeSprint.SprintGoal}
                        </span>
                      </div>
                    )}
                  </div>

                {/* Metrics & Actions */}
                <div className="flex items-center gap-4 pl-6 md:pl-0">
                  {/* Progress bar */}
                  <div className="w-32 hidden sm:block">
                    <div className="flex justify-between text-[10px] text-slate-500 font-semibold mb-1">
                      <span>Progress</span>
                      <span>{activeSprintProgress}%</span>
                    </div>
                    <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-emerald-500 h-full transition-all duration-300"
                        style={{ width: `${activeSprintProgress}%` }}
                      />
                    </div>
                  </div>

                  {/* Badges */}
                  <div className="flex items-center gap-1 text-[11px] font-mono">
                    <span
                      title="Completed items"
                      className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold"
                    >
                      {activeSprintCompletedItems} Done
                    </span>
                    <span
                      title="Remaining items"
                      className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold"
                    >
                      {activeSprintRemainingItems} Remaining
                    </span>
                    <span
                      title={`Total Est. MD Sprint: ${formatMandaysValue(activeSprintTotalMD)} MD • Done: ${formatMandaysValue(activeSprintCompletedMD)} MD • Belum Done: ${formatMandaysValue(activeSprintRemainingMD)} MD`}
                      className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold"
                    >
                      {formatMandaysValue(activeSprintTotalMD)} MD
                    </span>
                  </div>

                  {/* Complete Sprint Button */}
                  <button
                    onClick={() => setCompletingSprint(activeSprint)}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-md shadow-2xs flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <CheckCircle size={14} />
                    Complete Sprint
                  </button>
                </div>
              </div>

              {/* Sprint Working Days vs Remaining MD Formula Bar */}
              <div className="mt-3 pt-2.5 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                <div className="flex flex-wrap items-center gap-2 text-slate-700">
                  <span className="font-sans font-bold text-slate-600 uppercase text-[10px] tracking-wider">
                    Kapasitas Sprint:
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-semibold">
                    Hari Kerja: <strong>{activeSprintWorkingDays} hk</strong>
                  </span>
                  <span className="text-slate-400 font-bold">&minus;</span>
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-semibold">
                    MD Belum Done: <strong>{formatMandaysValue(activeSprintRemainingMD)} MD</strong>
                  </span>
                  <span className="text-slate-400 font-bold">=</span>
                  <span
                    className={`px-2 py-0.5 rounded border font-bold ${
                      activeSprintBalanceMD < 0
                        ? 'bg-red-100 text-red-800 border-red-300'
                        : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    }`}
                  >
                    {activeSprintBalanceMD > 0 ? '+' : ''}
                    {formatMandaysValue(activeSprintBalanceMD)} MD{' '}
                    <span className="font-sans font-semibold">
                      ({activeSprintBalanceMD < 0 ? 'Kurang / Overload' : 'Sisa Kapasitas'})
                    </span>
                  </span>
                </div>
              </div>
            </div>

            {/* Work Items in Active Sprint */}
            {!collapsedSections[activeSprint.SprintID] && (
              <DroppableContainer
                id={activeSprint.SprintID}
                className="min-h-[70px] divide-y divide-slate-100"
              >
                {activeSprintItems.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    Drag work items from Backlog here to add them to this active sprint.
                  </div>
                ) : (
                  <>
                    <WorkItemListHeader />
                    {activeSprintItems.map((item) => (
                      <DraggableWorkItemRow key={item.WorkItemID} item={item} />
                    ))}
                  </>
                )}
              </DroppableContainer>
            )}
            </div>
          );
        })() : (
          /* When no active sprint exists, show prompt to start one if available */
          <div className="p-4 bg-amber-50/60 border border-amber-200 rounded-lg flex items-center justify-between text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <Sparkles size={16} className="text-amber-600" />
              <span>
                No sprint is currently active. Start a planned sprint or create a new one to begin tracking progress.
              </span>
            </div>
            <button
              onClick={() => setIsCreateSprintModalOpen(true)}
              className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded text-xs cursor-pointer"
            >
              Create Sprint
            </button>
          </div>
        )}

        {/* Future Sprints */}
        {futureSprints.map((sprint) => {
          const sprintItems = sortItems(
            filteredWorkItems.filter((w) => w.SprintID === sprint.SprintID)
          );
          const totalMD = sumMD(sprintItems);
          const sprintAlert = getSprintDeadlineAlert(sprint);
          const isCritical = sprintAlert && sprintAlert.daysRemaining <= 0;

          return (
            <div
              key={sprint.SprintID}
              className={`bg-white rounded-lg border shadow-2xs overflow-hidden ${
                sprintAlert
                  ? isCritical
                    ? 'border-red-400 ring-1 ring-red-200'
                    : 'border-amber-400 ring-1 ring-amber-200'
                  : 'border-slate-200/90'
              }`}
            >
              <div
                className={`p-3 border-b flex items-center justify-between gap-2 ${
                  sprintAlert
                    ? isCritical
                      ? 'bg-red-50/70 border-red-200'
                      : 'bg-amber-50/70 border-amber-200'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => toggleCollapse(sprint.SprintID)}
                    className="text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {collapsedSections[sprint.SprintID] ? (
                      <ChevronRight size={16} />
                    ) : (
                      <ChevronDown size={16} />
                    )}
                  </button>
                  <span className="text-xs font-bold text-slate-800">
                    {sprint.SprintName}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    ({sprint.StartDate} &ndash; {sprint.EndDate})
                  </span>
                  <span className="text-[10px] bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded font-mono">
                    {sprintItems.length} items &bull; {formatMandaysValue(totalMD)} MD
                  </span>
                  {sprintAlert && (
                    <span
                      title={`Sprint berakhir pada ${sprint.EndDate} (dihitung berdasarkan hari kerja, tidak termasuk Sabtu & Minggu)`}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        isCritical
                          ? 'bg-red-100 text-red-800 border-red-300'
                          : 'bg-amber-100 text-amber-900 border-amber-300'
                      }`}
                    >
                      {isCritical ? (
                        <AlertTriangle size={11} className="text-red-600 shrink-0" />
                      ) : (
                        <Clock size={11} className="text-amber-700 shrink-0" />
                      )}
                      <span>{sprintAlert.label}</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleStartSprint(sprint)}
                    className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded flex items-center gap-1 cursor-pointer"
                  >
                    <Play size={12} />
                    Start Sprint
                  </button>
                </div>
              </div>

              {!collapsedSections[sprint.SprintID] && (
                <DroppableContainer
                  id={sprint.SprintID}
                  className="min-h-[60px] divide-y divide-slate-100"
                >
                  {sprintItems.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">
                      Drag work items here to plan for this sprint.
                    </div>
                  ) : (
                    <>
                      <WorkItemListHeader />
                      {sprintItems.map((item) => (
                        <DraggableWorkItemRow key={item.WorkItemID} item={item} />
                      ))}
                    </>
                  )}
                </DroppableContainer>
              )}
            </div>
          );
        })}

        {/* SECTION B: BACKLOG */}
        <div className="bg-white rounded-lg border border-slate-200/90 shadow-2xs overflow-hidden">
          {/* Backlog Header */}
          <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <button
                onClick={() => toggleCollapse('backlog')}
                className="text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                {collapsedSections['backlog'] ? (
                  <ChevronRight size={16} />
                ) : (
                  <ChevronDown size={16} />
                )}
              </button>
              <h2 className="text-sm font-bold text-slate-900">Backlog</h2>
              <span className="text-xs text-slate-500">
                ({backlogItems.length} work items &bull; {formatMandaysValue(totalBacklogMD)} MD)
              </span>
            </div>

            <button
              onClick={() => setIsCreateItemModalOpen(true)}
              className="px-2.5 py-1 text-xs text-blue-600 hover:bg-blue-50 font-semibold rounded border border-blue-200 flex items-center gap-1 cursor-pointer"
            >
              <Plus size={13} />
              Add to Backlog
            </button>
          </div>

          {/* Backlog Items List */}
          {!collapsedSections['backlog'] && (
            <DroppableContainer id="backlog" className="min-h-[100px] divide-y divide-slate-100">
              {backlogItems.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400 space-y-2">
                  <p>Your backlog is clean and empty.</p>
                  <button
                    onClick={() => setIsCreateItemModalOpen(true)}
                    className="text-blue-600 hover:underline font-semibold"
                  >
                    + Create your first work item
                  </button>
                </div>
              ) : (
                <>
                  <WorkItemListHeader />
                  {backlogItems.map((item) => (
                    <DraggableWorkItemRow key={item.WorkItemID} item={item} />
                  ))}
                </>
              )}

              {/* Quick Create Row */}
              <div className="p-2 border-t border-slate-100 bg-slate-50/50">
                <button
                  onClick={() => setIsCreateItemModalOpen(true)}
                  className="w-full text-left px-3 py-1.5 text-xs text-slate-500 hover:text-blue-600 hover:bg-white rounded transition-colors flex items-center gap-2 cursor-pointer font-medium"
                >
                  <Plus size={14} />
                  <span>Create work item in Backlog...</span>
                </button>
              </div>
            </DroppableContainer>
          )}
        </div>
        </>
        )}
      </div>

      {/* Modals */}
      <CreateWorkItemModal
        isOpen={isCreateItemModalOpen}
        onClose={() => setIsCreateItemModalOpen(false)}
      />
      <CreateSprintModal
        isOpen={isCreateSprintModalOpen}
        onClose={() => setIsCreateSprintModalOpen(false)}
      />
      <CompleteSprintModal
        isOpen={!!completingSprint}
        sprint={completingSprint}
        onClose={() => setCompletingSprint(null)}
      />
    </DndContext>
  );
};
