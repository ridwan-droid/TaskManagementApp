import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import {
  X,
  Trash2,
  Plus,
  Link as LinkIcon,
  MessageSquare,
  CheckCircle,
  ExternalLink,
  ShieldAlert,
  Clock,
} from 'lucide-react';
import {
  WorkItem,
  WorkItemType,
  WorkItemStatus,
  Priority,
  TaskEstimation,
  STATUS_PROGRESS_MAP,
  WORK_ITEM_STATUS_OPTIONS,
  TASK_ESTIMATION_OPTIONS,
  normalizeWorkItemStatus,
  normalizeTaskEstimation,
  getTaskEstimationMandays,
  formatEstimationMandays,
  parseAssigneeIds,
  formatAssigneeIds,
  getWorkDurationMetrics,
  formatShortTimestamp,
  Comment as CommentType,
  LinkedWorkItem,
  SubTask,
} from '../../types/index.ts';
import {
  WorkItemTypeIcon,
  PriorityIcon,
  StatusBadge,
  UserAvatar,
} from '../Common/Badges.tsx';
import { api } from '../../services/api.ts';
import { ConfirmDeleteModal } from '../Modals/ConfirmDeleteModal.tsx';

export const WorkItemDrawer: React.FC = () => {
  const {
    selectedWorkItemId,
    setSelectedWorkItemId,
    workItems,
    epics,
    sprints,
    users,
    subtasks,
    linkedItems,
    user,
    updateWorkItem,
    deleteWorkItem,
    createSubTask,
    updateSubTask,
    deleteSubTask,
    createLink,
    deleteLink,
    showToast,
  } = useApp();

  const item = workItems.find((w) => w.WorkItemID === selectedWorkItemId) || null;

  // Local editable form state
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<WorkItemType>('Story');
  const [epicId, setEpicId] = useState('');
  const [priority, setPriority] = useState<Priority>('Medium');
  const [status, setStatus] = useState<WorkItemStatus>('To Do');
  const [assigneeId1, setAssigneeId1] = useState('');
  const [assigneeId2, setAssigneeId2] = useState('');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [sprintId, setSprintId] = useState('');
  const [storyPoints, setStoryPoints] = useState<number>(0);
  const [estimation, setEstimation] = useState<TaskEstimation | ''>('');

  // Sub-task creation state
  const [newSubTaskName, setNewSubTaskName] = useState('');
  const [newSubTaskAssignee1, setNewSubTaskAssignee1] = useState('');
  const [newSubTaskAssignee2, setNewSubTaskAssignee2] = useState('');
  const [newSubTaskEstimation, setNewSubTaskEstimation] = useState<TaskEstimation | ''>('');

  // Link creation state
  const [linkTargetId, setLinkTargetId] = useState('');
  const [linkRelationship, setLinkRelationship] = useState<'Blocks' | 'Blocked By'>('Blocks');

  // Comments state
  const [comments, setComments] = useState<CommentType[]>([]);
  const [newCommentText, setNewCommentText] = useState('');
  const [isLoadingComments, setIsLoadingComments] = useState(false);

  const [activeTab, setActiveTab] = useState<'details' | 'subtasks' | 'links' | 'comments'>('details');
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
  const [subtaskToDelete, setSubtaskToDelete] = useState<SubTask | null>(null);

  // Sync state when item changes
  useEffect(() => {
    if (item) {
      setSummary(item.Summary);
      setDescription(item.Description || '');
      setType(item.Type);
      setEpicId(item.EpicID || '');
      setPriority(item.Priority);
      setStatus(normalizeWorkItemStatus(item.Status));
      const parsedPics = parseAssigneeIds(item.AssigneeID);
      setAssigneeId1(parsedPics[0] || '');
      setAssigneeId2(parsedPics[1] || '');
      setStartDate(item.StartDate || '');
      setDueDate(item.DueDate || '');
      setSprintId(item.SprintID || '');
      setStoryPoints(item.StoryPoints || 0);
      setEstimation(normalizeTaskEstimation(item.Estimation));

      // Load comments
      loadComments(item.WorkItemID);
    }
  }, [item]);

  const loadComments = async (workItemId: string) => {
    try {
      setIsLoadingComments(true);
      const data = await api.getComments(workItemId);
      setComments(data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoadingComments(false);
    }
  };

  if (!item) return null;

  const handleSave = async () => {
    if (!estimation) {
      showToast('Estimasi pengerjaan wajib dipilih sebelum menyimpan perubahan.', 'error');
      setActiveTab('details');
      return;
    }
    await updateWorkItem(item.WorkItemID, {
      Summary: summary.trim(),
      Description: description.trim(),
      Type: type,
      EpicID: epicId,
      Priority: priority,
      Status: status,
      AssigneeID: formatAssigneeIds([assigneeId1, assigneeId2]),
      StartDate: startDate,
      DueDate: dueDate,
      SprintID: sprintId,
      StoryPoints: Number(storyPoints) || 0,
      Estimation: estimation,
      EstimationMandays: getTaskEstimationMandays(estimation),
    });
  };

  const handleDelete = () => {
    setIsConfirmDeleteOpen(true);
  };

  const handleAddSubTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubTaskName.trim()) return;
    if (!newSubTaskEstimation) {
      showToast('Estimasi pengerjaan sub-task wajib dipilih.', 'error');
      return;
    }
    await createSubTask({
      ParentTaskID: item.WorkItemID,
      ProjectID: item.ProjectID,
      SubTaskName: newSubTaskName.trim(),
      AssigneeID: formatAssigneeIds([newSubTaskAssignee1, newSubTaskAssignee2]),
      Priority: priority,
      Status: 'To Do',
      Estimation: newSubTaskEstimation,
      EstimationMandays: getTaskEstimationMandays(newSubTaskEstimation),
    });
    setNewSubTaskName('');
    setNewSubTaskAssignee1('');
    setNewSubTaskAssignee2('');
    setNewSubTaskEstimation('');
  };

  const handleAddLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkTargetId) return;
    await createLink({
      SourceWorkItemID: item.WorkItemID,
      TargetWorkItemID: linkTargetId,
      RelationshipType: linkRelationship,
    });
    setLinkTargetId('');
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim()) return;
    await api.addComment({
      WorkItemID: item.WorkItemID,
      UserID: user?.displayName || user?.email || 'User',
      CommentText: newCommentText.trim(),
    });
    setNewCommentText('');
    loadComments(item.WorkItemID);
    showToast('Comment posted.', 'success');
  };

  // Subtasks and links for this item
  const itemSubtasks = subtasks.filter((s) => s.ParentTaskID === item.WorkItemID);
  const itemLinks = linkedItems.filter(
    (l) => l.SourceWorkItemID === item.WorkItemID || l.TargetWorkItemID === item.WorkItemID
  );

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-[540px] md:w-[620px] bg-white shadow-2xl border-l border-slate-200 flex flex-col animate-in slide-in-from-right duration-200">
      {/* Drawer Header */}
      <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <WorkItemTypeIcon type={type} size={16} />
          <span className="font-mono font-bold text-sm text-slate-800">
            {item.WorkItemID}
          </span>
          <span className="text-xs text-slate-400">&bull;</span>
          <span className="text-xs text-slate-500 font-medium">
            Reporter: {item.ReporterID || 'Author'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleDelete}
            className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-slate-200/60 transition-colors cursor-pointer"
            title="Archive / Delete Work Item"
          >
            <Trash2 size={16} />
          </button>
          <button
            onClick={() => setSelectedWorkItemId(null)}
            className="p-1.5 text-slate-400 hover:text-slate-800 rounded hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Navigation tabs within drawer */}
      <div className="flex border-b border-slate-200 px-4 bg-slate-50/50">
        <button
          onClick={() => setActiveTab('details')}
          className={`py-2 px-3 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
            activeTab === 'details'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Details
        </button>
        {type === 'Task' && (
          <button
            onClick={() => setActiveTab('subtasks')}
            className={`py-2 px-3 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
              activeTab === 'subtasks'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Sub-tasks ({itemSubtasks.length})
          </button>
        )}
        <button
          onClick={() => setActiveTab('links')}
          className={`py-2 px-3 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
            activeTab === 'links'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Linked Items ({itemLinks.length})
        </button>
        <button
          onClick={() => setActiveTab('comments')}
          className={`py-2 px-3 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
            activeTab === 'comments'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Comments ({comments.length})
        </button>
      </div>

      {/* Drawer Content Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* DETAILS TAB */}
        {activeTab === 'details' && (
          <div className="space-y-5">
            {/* Summary */}
            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Summary
              </label>
              <input
                type="text"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold text-slate-900 border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Description
              </label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add a detailed description..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden leading-relaxed"
              />
            </div>

            {/* Two column grid: Status, Progress, Priority, Type */}
            <div className="grid grid-cols-2 gap-4 p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as WorkItemStatus)}
                  className="w-full p-1.5 text-xs border border-slate-300 rounded bg-white font-medium"
                >
                  {WORK_ITEM_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                  Progress (Auto Mapped)
                </label>
                <div className="flex items-center gap-2 h-8">
                  <div className="flex-1 bg-slate-200 h-2.5 rounded-full overflow-hidden">
                    <div
                      className="bg-blue-600 h-full transition-all"
                      style={{ width: `${STATUS_PROGRESS_MAP[status] ?? 0}%` }}
                    />
                  </div>
                  <span className="font-mono text-xs font-bold text-slate-700">
                    {STATUS_PROGRESS_MAP[status] ?? 0}%
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                  Priority
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as Priority)}
                  className="w-full p-1.5 text-xs border border-slate-300 rounded bg-white"
                >
                  <option value="Highest">Highest</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                  <option value="Lowest">Lowest</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                  Item Type
                </label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as WorkItemType)}
                  className="w-full p-1.5 text-xs border border-slate-300 rounded bg-white"
                >
                  <option value="Story">Story</option>
                  <option value="Task">Task</option>
                  <option value="Bug">Bug</option>
                </select>
              </div>
            </div>

            {/* Assignment & Sprint */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                  PIC 1 (Assignee Utama)
                </label>
                <select
                  value={assigneeId1}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAssigneeId1(val);
                    if (val && val === assigneeId2) setAssigneeId2('');
                  }}
                  className="w-full p-2 text-xs border border-slate-300 rounded bg-white"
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
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                  PIC 2 (Opsional)
                </label>
                <select
                  value={assigneeId2}
                  onChange={(e) => setAssigneeId2(e.target.value)}
                  className="w-full p-2 text-xs border border-slate-300 rounded bg-white"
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

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                  Epic
                </label>
                <select
                  value={epicId}
                  onChange={(e) => setEpicId(e.target.value)}
                  className="w-full p-2 text-xs border border-slate-300 rounded bg-white"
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
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                  Sprint
                </label>
                <select
                  value={sprintId}
                  onChange={(e) => setSprintId(e.target.value)}
                  className="w-full p-2 text-xs border border-slate-300 rounded bg-white font-medium"
                >
                  <option value="">Backlog (Unassigned)</option>
                  {sprints.map((s) => (
                    <option key={s.SprintID} value={s.SprintID}>
                      {s.SprintName} ({s.Status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                  Story Points
                </label>
                <input
                  type="number"
                  min={0}
                  value={storyPoints}
                  onChange={(e) => setStoryPoints(parseInt(e.target.value, 10) || 0)}
                  className="w-full p-2 text-xs border border-slate-300 rounded bg-white font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                  Estimasi Pengerjaan <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={estimation}
                  onChange={(e) => setEstimation(e.target.value as TaskEstimation | '')}
                  className={`w-full p-2 text-xs border rounded bg-white font-medium ${
                    !estimation ? 'border-amber-400 ring-1 ring-amber-200' : 'border-slate-300'
                  }`}
                >
                  <option value="">Pilih Estimasi</option>
                  {TASK_ESTIMATION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {!estimation && (
                  <p className="text-[10px] text-amber-700 mt-1 font-medium">
                    Wajib dipilih sebelum menyimpan perubahan.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                  Estimasi Mandays (Otomatis)
                </label>
                <input
                  type="text"
                  readOnly
                  value={estimation ? formatEstimationMandays(estimation) : '-'}
                  className={`w-full p-2 text-xs border rounded font-mono font-bold bg-slate-50 cursor-default ${
                    estimation ? 'border-indigo-200 text-indigo-700' : 'border-slate-200 text-slate-400'
                  }`}
                />
              </div>

              <div className="flex items-end pb-2 text-[10px] text-slate-500 leading-tight">
                XS = 0.5 hr &bull; S = 2 hr &bull; M = 4 hr &bull; L = 7 hr &bull; XL = 10 hr
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full p-2 text-xs border border-slate-300 rounded bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                  Due Date
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full p-2 text-xs border border-slate-300 rounded bg-white"
                />
              </div>
            </div>

            {/* Lifecycle Timestamps & Cycle Time Duration */}
            {(() => {
              const durationInfo = getWorkDurationMetrics(item);
              return (
                <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Clock size={14} className="text-blue-600" />
                      <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                        Riwayat Tanggal &amp; Lama Pengerjaan
                      </span>
                    </div>
                    {durationInfo.hasCompleteCycleTime ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold font-mono">
                        Selesai dalam {durationInfo.formattedWorkingDays}
                      </span>
                    ) : durationInfo.isStarted && !durationInfo.isDone ? (
                      <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 border border-blue-200 text-[11px] font-semibold font-mono">
                        Berjalan: {durationInfo.formattedWorkingDays}
                      </span>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
                    <div className="p-2 bg-white rounded border border-slate-200">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">
                        Tgl Dibuat
                      </div>
                      <div className="font-mono font-semibold text-slate-800 mt-0.5">
                        {formatShortTimestamp(durationInfo.createdAt)}
                      </div>
                    </div>

                    <div className="p-2 bg-white rounded border border-slate-200">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">
                        Keluar To Do (Mulai)
                      </div>
                      <div className="font-mono font-semibold text-slate-800 mt-0.5">
                        {durationInfo.startedAt
                          ? formatShortTimestamp(durationInfo.startedAt)
                          : 'Masih To Do'}
                      </div>
                    </div>

                    <div className="p-2 bg-white rounded border border-slate-200">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">
                        Tgl Done
                      </div>
                      <div className="font-mono font-semibold text-slate-800 mt-0.5">
                        {durationInfo.doneAt
                          ? formatShortTimestamp(durationInfo.doneAt)
                          : 'Belum Done'}
                      </div>
                    </div>

                    <div className="p-2 bg-white rounded border border-slate-200">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">
                        Durasi (Mulai &rarr; Done)
                      </div>
                      <div className="font-mono font-bold text-blue-700 mt-0.5">
                        {durationInfo.hasCompleteCycleTime
                          ? durationInfo.formattedWorkingDays
                          : durationInfo.isStarted && !durationInfo.isDone
                          ? `~${durationInfo.formattedWorkingDays}`
                          : '-'}
                      </div>
                      {durationInfo.durationMs !== null && (
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                          Total: {durationInfo.formattedExactDuration}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* SUBTASKS TAB */}
        {activeTab === 'subtasks' && type === 'Task' && (
          <div className="space-y-4">
            <div className="text-xs text-slate-500">
              Sub-tasks inherit the parent Task's project and sprint, and provide modular breakdown.
            </div>

            {/* List */}
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden bg-white">
              {itemSubtasks.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400">
                  No sub-tasks added yet.
                </div>
              ) : (
                itemSubtasks.map((st) => {
                  const stPicIds = parseAssigneeIds(st.AssigneeID);
                  const stPic1 = stPicIds[0] || '';
                  const stPic2 = stPicIds[1] || '';
                  const stDuration = getWorkDurationMetrics(st);

                  return (
                    <div key={st.SubTaskID} className="p-3 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-slate-800 truncate">{st.SubTaskName}</div>
                          <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400 font-mono">
                            <span>{st.SubTaskID}</span>
                            {normalizeTaskEstimation(st.Estimation) && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold">
                                {normalizeTaskEstimation(st.Estimation)} ({formatEstimationMandays(st.EstimationMandays ?? st.Estimation)})
                              </span>
                            )}
                            {stDuration.hasCompleteCycleTime && (
                              <span
                                title={`Dibuat: ${formatShortTimestamp(stDuration.createdAt)} | Mulai: ${formatShortTimestamp(stDuration.startedAt)} | Done: ${formatShortTimestamp(stDuration.doneAt)}`}
                                className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold"
                              >
                                Selesai: {stDuration.formattedWorkingDays}
                              </span>
                            )}
                            {!stDuration.hasCompleteCycleTime && stDuration.isStarted && !stDuration.isDone && (
                              <span
                                title={`Dibuat: ${formatShortTimestamp(stDuration.createdAt)} | Mulai: ${formatShortTimestamp(stDuration.startedAt)}`}
                                className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-semibold"
                              >
                                Berjalan: {stDuration.formattedCompact}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={normalizeWorkItemStatus(st.Status)}
                            onChange={(e) =>
                              updateSubTask(st.SubTaskID, {
                                Status: e.target.value as WorkItemStatus,
                              })
                            }
                            className="p-1 text-xs border border-slate-200 rounded bg-slate-50"
                          >
                            {WORK_ITEM_STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => setSubtaskToDelete(st)}
                            className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                            title="Hapus Sub-task"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={stPic1}
                          onChange={(e) => {
                            const next1 = e.target.value;
                            const next2 = next1 === stPic2 ? '' : stPic2;
                            updateSubTask(st.SubTaskID, {
                              AssigneeID: formatAssigneeIds([next1, next2]),
                            });
                          }}
                          className="p-1 text-[11px] border border-slate-200 rounded bg-slate-50 text-slate-700"
                        >
                          <option value="">PIC 1: Unassigned</option>
                          {users.map((u) => (
                            <option key={u.UserID} value={u.UserID}>
                              PIC 1: {u.FullName}
                            </option>
                          ))}
                        </select>
                        <select
                          value={stPic2}
                          onChange={(e) => {
                            updateSubTask(st.SubTaskID, {
                              AssigneeID: formatAssigneeIds([stPic1, e.target.value]),
                            });
                          }}
                          className="p-1 text-[11px] border border-slate-200 rounded bg-slate-50 text-slate-700"
                        >
                          <option value="">PIC 2: Tidak ada</option>
                          {users
                            .filter((u) => u.UserID !== stPic1)
                            .map((u) => (
                              <option key={u.UserID} value={u.UserID}>
                                PIC 2: {u.FullName}
                              </option>
                            ))}
                        </select>
                        <select
                          required
                          value={normalizeTaskEstimation(st.Estimation)}
                          onChange={(e) => {
                            const val = e.target.value as TaskEstimation | '';
                            if (!val) {
                              showToast('Estimasi pengerjaan sub-task wajib dipilih.', 'error');
                              return;
                            }
                            updateSubTask(st.SubTaskID, {
                              Estimation: val,
                              EstimationMandays: getTaskEstimationMandays(val),
                            });
                          }}
                          className={`p-1 text-[11px] border rounded bg-slate-50 text-slate-700 ${
                            !normalizeTaskEstimation(st.Estimation)
                              ? 'border-amber-400'
                              : 'border-slate-200'
                          }`}
                        >
                          <option value="" disabled>
                            Estimasi *
                          </option>
                          {TASK_ESTIMATION_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Add Sub-task form */}
            <form onSubmit={handleAddSubTask} className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <span className="text-xs font-bold text-slate-700">Add Sub-task</span>
              <input
                type="text"
                required
                placeholder="Sub-task name..."
                value={newSubTaskName}
                onChange={(e) => setNewSubTaskName(e.target.value)}
                className="w-full p-2 text-xs border border-slate-300 rounded bg-white"
              />
              <div className="flex flex-wrap gap-2">
                <select
                  value={newSubTaskAssignee1}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewSubTaskAssignee1(val);
                    if (val && val === newSubTaskAssignee2) setNewSubTaskAssignee2('');
                  }}
                  className="flex-1 min-w-[130px] p-1.5 text-xs border border-slate-300 rounded bg-white"
                >
                  <option value="">PIC 1 (Opsional)</option>
                  {users.map((u) => (
                    <option key={u.UserID} value={u.UserID}>
                      {u.FullName}
                    </option>
                  ))}
                </select>
                <select
                  value={newSubTaskAssignee2}
                  onChange={(e) => setNewSubTaskAssignee2(e.target.value)}
                  className="flex-1 min-w-[130px] p-1.5 text-xs border border-slate-300 rounded bg-white"
                >
                  <option value="">PIC 2 (Opsional)</option>
                  {users
                    .filter((u) => u.UserID !== newSubTaskAssignee1)
                    .map((u) => (
                      <option key={u.UserID} value={u.UserID}>
                        {u.FullName}
                      </option>
                    ))}
                </select>
                <select
                  required
                  value={newSubTaskEstimation}
                  onChange={(e) => setNewSubTaskEstimation(e.target.value as TaskEstimation | '')}
                  className={`flex-1 min-w-[130px] p-1.5 text-xs border rounded bg-white ${
                    !newSubTaskEstimation ? 'border-amber-400' : 'border-slate-300'
                  }`}
                >
                  <option value="">Estimasi *</option>
                  {TASK_ESTIMATION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-semibold cursor-pointer"
                >
                  Add
                </button>
              </div>
              {newSubTaskEstimation && (
                <div className="text-[11px] text-indigo-700 font-mono font-semibold">
                  Estimasi Mandays: {formatEstimationMandays(newSubTaskEstimation)}
                </div>
              )}
            </form>
          </div>
        )}

        {/* LINKED ITEMS TAB */}
        {activeTab === 'links' && (
          <div className="space-y-4">
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden bg-white">
              {itemLinks.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400">
                  No linked work items or dependencies.
                </div>
              ) : (
                itemLinks.map((link) => {
                  const isSource = link.SourceWorkItemID === item.WorkItemID;
                  const otherItemId = isSource ? link.TargetWorkItemID : link.SourceWorkItemID;
                  const displayRelation = isSource
                    ? link.RelationshipType
                    : link.RelationshipType === 'Blocks'
                    ? 'Blocked By'
                    : 'Blocks';
                  const otherItem = workItems.find((w) => w.WorkItemID === otherItemId);

                  return (
                    <div key={link.LinkID} className="p-3 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            displayRelation === 'Blocks'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {displayRelation}
                        </span>
                        <button
                          onClick={() => setSelectedWorkItemId(otherItemId)}
                          className="font-mono font-semibold text-blue-600 hover:underline cursor-pointer"
                        >
                          {otherItemId}
                        </button>
                        <span className="text-slate-700 truncate max-w-xs">
                          {otherItem?.Summary || 'Work item'}
                        </span>
                      </div>

                      <button
                        onClick={() => deleteLink(link.LinkID)}
                        className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                        title="Remove dependency link"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* Add Link Form */}
            <form onSubmit={handleAddLink} className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <span className="text-xs font-bold text-slate-700">Link Work Item</span>
              <div className="flex gap-2">
                <select
                  value={linkRelationship}
                  onChange={(e) => setLinkRelationship(e.target.value as any)}
                  className="w-32 p-1.5 text-xs border border-slate-300 rounded bg-white font-medium"
                >
                  <option value="Blocks">Blocks</option>
                  <option value="Blocked By">Blocked By</option>
                </select>

                <select
                  value={linkTargetId}
                  onChange={(e) => setLinkTargetId(e.target.value)}
                  className="flex-1 p-1.5 text-xs border border-slate-300 rounded bg-white"
                  required
                >
                  <option value="">Select Work Item to Link</option>
                  {workItems
                    .filter((w) => w.WorkItemID !== item.WorkItemID)
                    .map((w) => (
                      <option key={w.WorkItemID} value={w.WorkItemID}>
                        {w.WorkItemID}: {w.Summary.slice(0, 35)}
                      </option>
                    ))}
                </select>

                <button
                  type="submit"
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-semibold cursor-pointer"
                >
                  Link
                </button>
              </div>
            </form>
          </div>
        )}

        {/* COMMENTS TAB */}
        {activeTab === 'comments' && (
          <div className="space-y-4">
            {/* Comments Timeline */}
            <div className="space-y-3">
              {comments.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-lg border border-slate-200">
                  No comments yet. Start the conversation below.
                </div>
              ) : (
                comments.map((cmt) => (
                  <div
                    key={cmt.CommentID}
                    className="p-3 bg-white rounded-lg border border-slate-200 shadow-2xs space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <UserAvatar name={cmt.UserID} size="xs" />
                        <span className="font-semibold text-slate-800">{cmt.UserID}</span>
                      </div>
                      <span className="text-[10px] text-slate-400">
                        {new Date(cmt.CreatedAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 pl-7 whitespace-pre-wrap">
                      {cmt.CommentText}
                    </p>
                  </div>
                ))
              )}
            </div>

            {/* Post comment */}
            <form onSubmit={handleAddComment} className="space-y-2 pt-2">
              <textarea
                rows={3}
                required
                value={newCommentText}
                onChange={(e) => setNewCommentText(e.target.value)}
                placeholder="Write a comment..."
                className="w-full p-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
              />
              <button
                type="submit"
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-semibold cursor-pointer"
              >
                Post Comment
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Drawer Footer Actions */}
      <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
        <button
          type="button"
          onClick={handleDelete}
          className="px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 border border-red-200 rounded-md flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Trash2 size={14} />
          <span>Hapus {type}</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedWorkItemId(null)}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
          >
            Close
          </button>

          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md shadow-xs transition-colors cursor-pointer"
          >
            Save Changes
          </button>
        </div>
      </div>

      {/* Confirm Delete Work Item Modal */}
      <ConfirmDeleteModal
        isOpen={isConfirmDeleteOpen}
        title={`Hapus ${item.Type}`}
        itemCode={item.WorkItemID}
        itemName={item.Summary}
        description={`${item.Type} ini akan dihapus dari Backlog & Sprint Board, serta sub-task dan link terkait akan dibersihkan (ID berurutan tidak akan dipakai ulang).`}
        confirmLabel={`Hapus ${item.Type}`}
        onConfirm={async () => {
          await deleteWorkItem(item.WorkItemID);
        }}
        onClose={() => setIsConfirmDeleteOpen(false)}
      />

      {/* Confirm Delete Sub-task Modal */}
      <ConfirmDeleteModal
        isOpen={!!subtaskToDelete}
        title="Hapus Sub-task"
        itemCode={subtaskToDelete?.SubTaskID}
        itemName={subtaskToDelete?.SubTaskName || ''}
        description="Sub-task ini akan dihapus permanen dari Google Spreadsheet."
        confirmLabel="Hapus Sub-task"
        onConfirm={async () => {
          if (subtaskToDelete) {
            await deleteSubTask(subtaskToDelete.SubTaskID);
          }
        }}
        onClose={() => setSubtaskToDelete(null)}
      />
    </div>
  );
};
