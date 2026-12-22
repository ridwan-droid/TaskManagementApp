import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import { api } from '../../services/api.ts';
import {
  WorkItem,
  SubTask,
  Priority,
  WorkItemType,
  parseAssigneeIds,
  normalizeWorkItemStatus,
  normalizeTaskEstimation,
  getTaskEstimationLabel,
  getTaskEstimationMandays,
  formatEstimationMandays,
  getOverdueWorkingDaysInfo,
  TaskEstimation,
} from '../../types/index.ts';
import {
  WorkItemTypeIcon,
  PriorityIcon,
  StatusBadge,
  UserAvatar,
} from '../Common/Badges.tsx';
import {
  CalendarCheck,
  Calendar,
  User,
  RefreshCw,
  CornerDownRight,
  FolderKanban,
  ArrowDownUp,
  Mail,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { SendDailyJobEmailModal } from './SendDailyJobEmailModal.tsx';

type DailyJobKind = WorkItemType | 'Sub-task';

interface DailyJobItem {
  id: string;
  parentWorkItemId: string;
  parentTaskName?: string;
  projectId: string;
  kind: DailyJobKind;
  name: string;
  assigneeIds: string[];
  startDate: string;
  endDate: string;
  status: WorkItem['Status'];
  priority: Priority;
  estimation?: TaskEstimation | '';
}

const PRIORITY_RANK: Record<Priority, number> = {
  Highest: 5,
  High: 4,
  Medium: 3,
  Low: 2,
  Lowest: 1,
};

const PRIORITY_BADGE_STYLES: Record<Priority, string> = {
  Highest: 'bg-red-50 text-red-700 border-red-200',
  High: 'bg-orange-50 text-orange-700 border-orange-200',
  Medium: 'bg-amber-50 text-amber-700 border-amber-200',
  Low: 'bg-blue-50 text-blue-700 border-blue-200',
  Lowest: 'bg-slate-100 text-slate-600 border-slate-200',
};

function getLocalTodayString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isDateInRange(targetDate: string, rawStart?: string, rawEnd?: string): boolean {
  const start = (rawStart || '').trim().slice(0, 10);
  const end = (rawEnd || '').trim().slice(0, 10);

  if (!start && !end) return false;
  if (start && end) {
    const minDate = start <= end ? start : end;
    const maxDate = start <= end ? end : start;
    return targetDate >= minDate && targetDate <= maxDate;
  }
  if (start) return targetDate >= start;
  return targetDate <= end;
}

export const MyDailyJobView: React.FC = () => {
  const {
    users,
    projects,
    workItems: contextWorkItems,
    subtasks: contextSubtasks,
    activeProjectId,
    setActiveProjectId,
    setSelectedWorkItemId,
    showToast,
  } = useApp();

  const todayStr = getLocalTodayString();
  const [selectedAssigneeId, setSelectedAssigneeId] = useState<string>('ALL');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('ALL');
  const [targetDate, setTargetDate] = useState<string>(todayStr);
  const [allWorkItems, setAllWorkItems] = useState<WorkItem[]>([]);
  const [allSubtasks, setAllSubtasks] = useState<SubTask[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState<boolean>(false);
  const [isOverdueExpanded, setIsOverdueExpanded] = useState<boolean>(false);

  const loadCrossProjectJobs = async () => {
    try {
      setIsLoading(true);
      const [itemsRes, subtasksRes] = await Promise.all([
        api.getWorkItems(),
        api.getSubtasks(),
      ]);
      setAllWorkItems(itemsRes || []);
      setAllSubtasks(subtasksRes || []);
    } catch (err) {
      console.error('Failed to load daily jobs:', err);
      setAllWorkItems(contextWorkItems);
      setAllSubtasks(contextSubtasks);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCrossProjectJobs();
  }, [contextWorkItems, contextSubtasks]);

  const combinedJobs = useMemo<DailyJobItem[]>(() => {
    const workItemMap = new Map<string, WorkItem>();
    allWorkItems.forEach((w) => {
      if (!w.IsArchived) {
        workItemMap.set(w.WorkItemID, w);
      }
    });

    const jobs: DailyJobItem[] = [];

    // Story, Task, Bug
    workItemMap.forEach((w) => {
      jobs.push({
        id: w.WorkItemID,
        parentWorkItemId: w.WorkItemID,
        projectId: w.ProjectID,
        kind: w.Type,
        name: w.Summary,
        assigneeIds: parseAssigneeIds(w.AssigneeID),
        startDate: w.StartDate || '',
        endDate: w.DueDate || '',
        status: w.Status,
        priority: w.Priority || 'Medium',
        estimation: normalizeTaskEstimation(w.Estimation),
      });
    });

    // Sub-tasks (exclude sub-tasks whose parent task is archived/missing)
    allSubtasks.forEach((st) => {
      const parent = workItemMap.get(st.ParentTaskID);
      if (!parent) return;
      jobs.push({
        id: st.SubTaskID,
        parentWorkItemId: st.ParentTaskID,
        parentTaskName: parent.Summary,
        projectId: st.ProjectID || parent.ProjectID,
        kind: 'Sub-task',
        name: st.SubTaskName,
        assigneeIds: parseAssigneeIds(st.AssigneeID),
        startDate: st.StartDate || '',
        endDate: st.DueDate || '',
        status: st.Status,
        priority: st.Priority || 'Medium',
        estimation: normalizeTaskEstimation(st.Estimation),
      });
    });

    return jobs;
  }, [allWorkItems, allSubtasks]);

  const overdueJobs = useMemo(() => {
    return combinedJobs
      .map((job) => {
        const overdue = getOverdueWorkingDaysInfo(job.endDate, todayStr);
        return {
          ...job,
          isOverdue: overdue.isOverdue,
          overdueDays: overdue.workingDays,
        };
      })
      .filter((job) => {
        if (normalizeWorkItemStatus(job.status) === 'Done') {
          return false;
        }
        return job.isOverdue && job.overdueDays > 0;
      })
      .sort((a, b) => {
        // Urutkan dari yang paling lama overdue (hari kerja) ke yang paling rendah
        if (b.overdueDays !== a.overdueDays) {
          return b.overdueDays - a.overdueDays;
        }
        if (a.endDate !== b.endDate) {
          return a.endDate.localeCompare(b.endDate);
        }
        const rankDiff = (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
        if (rankDiff !== 0) return rankDiff;
        return a.name.localeCompare(b.name);
      });
  }, [combinedJobs, todayStr]);

  const dailyJobs = useMemo(() => {
    return combinedJobs
      .filter((job) => {
        if (normalizeWorkItemStatus(job.status) === 'Done') {
          return false;
        }
        if (selectedAssigneeId !== 'ALL' && !job.assigneeIds.includes(selectedAssigneeId)) {
          return false;
        }
        if (selectedProjectId !== 'ALL' && job.projectId !== selectedProjectId) {
          return false;
        }
        return isDateInRange(targetDate, job.startDate, job.endDate);
      })
      .sort((a, b) => {
        const rankDiff = (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
        if (rankDiff !== 0) return rankDiff;
        if (a.endDate !== b.endDate) {
          if (!a.endDate) return 1;
          if (!b.endDate) return -1;
          return a.endDate.localeCompare(b.endDate);
        }
        return a.name.localeCompare(b.name);
      });
  }, [combinedJobs, selectedAssigneeId, selectedProjectId, targetDate]);

  const selectedAssignee = users.find((u) => u.UserID === selectedAssigneeId) || null;

  const handleOpenJob = (job: DailyJobItem) => {
    if (job.projectId && job.projectId !== activeProjectId) {
      setActiveProjectId(job.projectId);
    }
    setSelectedWorkItemId(job.parentWorkItemId);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/50 p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <span>Workspace</span>
            <span>/</span>
            <span className="text-blue-600 font-semibold">My Daily Job</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2 mt-1">
            <CalendarCheck size={20} className="text-blue-600" />
            My Daily Job
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Pekerjaan aktif (Story, Task, Sub-task, Bug — selain status Done) yang masuk rentang tanggal Start Date &ndash; End Date pada tanggal yang dipilih, diurutkan dari prioritas tertinggi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setIsEmailModalOpen(true)}
            disabled={dailyJobs.length === 0}
            title={
              dailyJobs.length === 0
                ? 'Tidak ada daftar pekerjaan pada tanggal ini untuk dikirim'
                : 'Kirim daftar pekerjaan harian ke masing-masing PIC via Gmail'
            }
            className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-md shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Mail size={13} />
            <span>Kirim Email ke PIC</span>
          </button>

          <button
            type="button"
            onClick={loadCrossProjectJobs}
            disabled={isLoading}
            className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-md shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Overdue Task Section (All Projects, Oldest -> Lowest) */}
      <div
        className={`bg-white rounded-xl border shadow-2xs overflow-hidden ${
          overdueJobs.length > 0 ? 'border-red-200' : 'border-slate-200'
        }`}
      >
        <div
          className={`px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs ${
            isOverdueExpanded || overdueJobs.length === 0 || (isLoading && combinedJobs.length === 0)
              ? 'border-b '
              : ''
          }${
            overdueJobs.length > 0
              ? 'bg-red-50/70 border-red-200'
              : 'bg-slate-50/80 border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <AlertTriangle
              size={15}
              className={overdueJobs.length > 0 ? 'text-red-600' : 'text-slate-400'}
            />
            <span className="font-bold text-slate-900">Overdue Task</span>
            <span
              className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                overdueJobs.length > 0
                  ? 'bg-red-100 text-red-800 border border-red-200'
                  : 'bg-emerald-100 text-emerald-700 border border-emerald-200'
              }`}
            >
              {overdueJobs.length} Task
            </span>
            <span className="px-2 py-0.5 rounded bg-white/80 border border-slate-200 text-slate-600 text-[10px] font-semibold">
              Semua Project
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[11px] text-slate-500 hidden sm:flex items-center gap-1">
              <ArrowDownUp size={12} className="text-slate-400" />
              Urutan: Terlama &rarr; Terendah (Hari Kerja)
            </span>
            {overdueJobs.length > 0 && (
              <button
                type="button"
                onClick={() => setIsOverdueExpanded((prev) => !prev)}
                className="px-2 py-1 rounded bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-[11px] flex items-center gap-1 cursor-pointer"
              >
                <span>{isOverdueExpanded ? 'Sembunyikan' : 'Tampilkan'}</span>
                {isOverdueExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            )}
          </div>
        </div>

        {isLoading && combinedJobs.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <RefreshCw size={14} className="animate-spin text-blue-600" />
            <span>Memeriksa task overdue dari semua project...</span>
          </div>
        ) : overdueJobs.length === 0 ? (
          <div className="py-4 px-4 flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50/30">
            <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
            <span className="font-medium">
              Tidak ada task yang overdue di semua project per tanggal {todayStr}.
            </span>
          </div>
        ) : (
          isOverdueExpanded && (
            <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-slate-50 shadow-2xs">
                  <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-2.5 px-4">Nama Task</th>
                    <th className="py-2.5 px-2 w-20 text-center whitespace-nowrap">Est. MD</th>
                    <th className="py-2.5 px-4 w-44">Keterlambatan</th>
                    <th className="py-2.5 px-4 w-44">Status</th>
                    <th className="py-2.5 px-4 w-36">Prioritas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {overdueJobs.map((job) => {
                    const project = projects.find((p) => p.ProjectID === job.projectId);
                    const assignees = job.assigneeIds
                      .map((id) => users.find((u) => u.UserID === id))
                      .filter((u): u is NonNullable<typeof u> => Boolean(u));

                    return (
                      <tr
                        key={`overdue-${job.kind}-${job.id}`}
                        onClick={() => handleOpenJob(job)}
                        className="hover:bg-red-50/40 transition-colors cursor-pointer group"
                      >
                        <td className="py-2.5 px-4">
                          <div className="flex items-start gap-2.5">
                            <div className="mt-0.5 shrink-0">
                              {job.kind === 'Sub-task' ? (
                                <CornerDownRight size={15} className="text-indigo-500" />
                              ) : (
                                <WorkItemTypeIcon type={job.kind} size={15} />
                              )}
                            </div>
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-[11px] font-bold text-slate-600">
                                  {job.id}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    job.kind === 'Sub-task'
                                      ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                      : job.kind === 'Bug'
                                      ? 'bg-red-50 text-red-700 border border-red-200'
                                      : job.kind === 'Story'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-blue-50 text-blue-700 border border-blue-200'
                                  }`}
                                >
                                  {job.kind}
                                </span>
                                {project && (
                                  <span
                                    title={project.ProjectName}
                                    className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-semibold"
                                  >
                                    [{project.ProjectInitial}] {project.ProjectName}
                                  </span>
                                )}
                                {job.estimation && (
                                  <span
                                    title={`Estimasi: ${getTaskEstimationLabel(job.estimation)}`}
                                    className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono text-[10px] font-bold"
                                  >
                                    {getTaskEstimationLabel(job.estimation)}
                                  </span>
                                )}
                              </div>

                              <div className="font-semibold text-slate-900 group-hover:text-red-700 transition-colors">
                                {job.name}
                              </div>

                              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                                {job.parentTaskName && (
                                  <span className="truncate max-w-xs">
                                    Parent: <strong className="text-slate-700">{job.parentTaskName}</strong>
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 text-slate-600">
                                  PIC:{' '}
                                  {assignees.length > 0
                                    ? assignees.map((a) => a.FullName).join(', ')
                                    : 'Unassigned'}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-2.5 px-2 align-middle text-center">
                          {(() => {
                            const md = getTaskEstimationMandays(job.estimation);
                            return (
                              <span
                                title={
                                  md !== ''
                                    ? `Estimasi Mandays: ${formatEstimationMandays(md)}`
                                    : 'Belum ada Estimasi Mandays'
                                }
                                className={`inline-block min-w-[34px] px-1.5 py-0.5 rounded font-mono text-[11px] font-bold ${
                                  md !== ''
                                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                    : 'text-slate-400'
                                }`}
                              >
                                {md !== '' ? md : '-'}
                              </span>
                            );
                          })()}
                        </td>

                        <td className="py-2.5 px-4 align-middle">
                          <div className="space-y-1">
                            <span
                              title="Dihitung berdasarkan hari kerja (Senin - Jumat, tidak termasuk Sabtu & Minggu)"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-800 border border-red-200 text-[11px] font-bold"
                            >
                              <Clock size={11} />
                              <span>Terlambat {job.overdueDays} hari kerja</span>
                            </span>
                            <div className="text-[11px] font-mono text-slate-500">
                              Due: {job.endDate}
                            </div>
                          </div>
                        </td>

                        <td className="py-2.5 px-4 align-middle">
                          <StatusBadge status={job.status} showProgress={true} />
                        </td>

                        <td className="py-2.5 px-4 align-middle">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                              PRIORITY_BADGE_STYLES[job.priority] || PRIORITY_BADGE_STYLES.Medium
                            }`}
                          >
                            <PriorityIcon priority={job.priority} />
                            <span>{job.priority}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>

      {/* Filter Bar: Assignee, Tanggal, Project */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap items-end gap-4">
        <div className="min-w-[220px] flex-1 max-w-xs space-y-1">
          <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
            <User size={12} className="text-blue-600" />
            Pilih Assignee
          </label>
          <select
            value={selectedAssigneeId}
            onChange={(e) => setSelectedAssigneeId(e.target.value)}
            className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-hidden"
          >
            <option value="ALL">Semua Assignee ({users.length})</option>
            {users.map((u) => (
              <option key={u.UserID} value={u.UserID}>
                {u.FullName} ({u.Role})
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-[190px] space-y-1">
          <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
            <Calendar size={12} className="text-blue-600" />
            Tanggal Pekerjaan
          </label>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono font-semibold bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-hidden"
            />
            {targetDate !== todayStr && (
              <button
                type="button"
                onClick={() => setTargetDate(todayStr)}
                className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Hari Ini
              </button>
            )}
          </div>
        </div>

        <div className="min-w-[200px] space-y-1">
          <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
            <FolderKanban size={12} className="text-blue-600" />
            Filter Project
          </label>
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="w-full px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-hidden"
          >
            <option value="ALL">Semua Project ({projects.length})</option>
            {projects.map((p) => (
              <option key={p.ProjectID} value={p.ProjectID}>
                [{p.ProjectInitial}] {p.ProjectName}
              </option>
            ))}
          </select>
        </div>

        {selectedAssignee && (
          <div className="ml-auto flex items-center gap-2 px-3 py-1.5 bg-blue-50 border border-blue-200 rounded-lg">
            <UserAvatar name={selectedAssignee.FullName} avatarText={selectedAssignee.Avatar} size="xs" />
            <div className="text-xs">
              <div className="font-bold text-slate-900">{selectedAssignee.FullName}</div>
              <div className="text-[10px] text-blue-700 font-medium">{selectedAssignee.Role}</div>
            </div>
          </div>
        )}
      </div>

      {/* Daily Job List Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-800">
              Daftar Pekerjaan Tanggal <span className="font-mono text-blue-700">{targetDate}</span>
            </span>
            <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold text-[11px]">
              {dailyJobs.length} Pekerjaan
            </span>
          </div>
          <span className="text-[11px] text-slate-500 flex items-center gap-1">
            <ArrowDownUp size={12} className="text-slate-400" />
            Urutan: Prioritas Tertinggi &rarr; Terendah
          </span>
        </div>

        {isLoading && combinedJobs.length === 0 ? (
          <div className="py-16 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
            <RefreshCw size={20} className="animate-spin text-blue-600" />
            <span>Memuat pekerjaan harian dari Google Spreadsheet...</span>
          </div>
        ) : dailyJobs.length === 0 ? (
          <div className="py-16 px-4 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-700">
              Tidak ada pekerjaan terjadwal pada tanggal {targetDate}
              {selectedAssignee ? ` untuk ${selectedAssignee.FullName}` : ''}.
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Pastikan Story, Task, Sub-task, atau Bug memiliki rentang Start Date dan Due Date yang mencakup tanggal {targetDate}.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/50 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Nama Pekerjaan</th>
                  <th className="py-3 px-2 w-20 text-center whitespace-nowrap">Est. MD</th>
                  <th className="py-3 px-4 w-56">Nama Project</th>
                  <th className="py-3 px-4 w-48">Status</th>
                  <th className="py-3 px-4 w-40">Prioritas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {dailyJobs.map((job) => {
                  const project = projects.find((p) => p.ProjectID === job.projectId);
                  const assignees = job.assigneeIds
                    .map((id) => users.find((u) => u.UserID === id))
                    .filter((u): u is NonNullable<typeof u> => Boolean(u));

                  return (
                    <tr
                      key={`${job.kind}-${job.id}`}
                      onClick={() => handleOpenJob(job)}
                      className="hover:bg-blue-50/40 transition-colors cursor-pointer group"
                    >
                      {/* Nama Pekerjaan */}
                      <td className="py-3 px-4">
                        <div className="flex items-start gap-2.5">
                          <div className="mt-0.5 shrink-0">
                            {job.kind === 'Sub-task' ? (
                              <CornerDownRight size={15} className="text-indigo-500" />
                            ) : (
                              <WorkItemTypeIcon type={job.kind} size={15} />
                            )}
                          </div>
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[11px] font-bold text-slate-600">
                                {job.id}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  job.kind === 'Sub-task'
                                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                    : job.kind === 'Bug'
                                    ? 'bg-red-50 text-red-700 border border-red-200'
                                    : job.kind === 'Story'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-blue-50 text-blue-700 border border-blue-200'
                                }`}
                              >
                                {job.kind}
                              </span>
                              {job.estimation && (
                                <span
                                  title={`Estimasi: ${getTaskEstimationLabel(job.estimation)}`}
                                  className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono text-[10px] font-bold"
                                >
                                  {getTaskEstimationLabel(job.estimation)}
                                </span>
                              )}
                            </div>

                            <div className="font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                              {job.name}
                            </div>

                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                              {job.parentTaskName && (
                                <span className="truncate max-w-xs">
                                  Parent Task: <strong className="text-slate-700">{job.parentTaskName}</strong>
                                </span>
                              )}
                              <span className="font-mono">
                                {job.startDate || '-'} &rarr; {job.endDate || '-'}
                              </span>
                              {selectedAssigneeId === 'ALL' ? (
                                <span className="inline-flex items-center gap-1 text-slate-600">
                                  &bull;{' '}
                                  {assignees.length > 0
                                    ? assignees.map((a) => a.FullName).join(', ')
                                    : 'Unassigned'}
                                </span>
                              ) : (
                                assignees.length > 1 && (
                                  <span className="inline-flex items-center gap-1 text-slate-600">
                                    &bull; PIC:{' '}
                                    {assignees.map((a) => a.FullName).join(', ')}
                                  </span>
                                )
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Est. MD */}
                      <td className="py-3 px-2 align-middle text-center">
                        {(() => {
                          const md = getTaskEstimationMandays(job.estimation);
                          return (
                            <span
                              title={
                                md !== ''
                                  ? `Estimasi Mandays: ${formatEstimationMandays(md)}`
                                  : 'Belum ada Estimasi Mandays'
                              }
                              className={`inline-block min-w-[34px] px-1.5 py-0.5 rounded font-mono text-[11px] font-bold ${
                                md !== ''
                                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                  : 'text-slate-400'
                              }`}
                            >
                              {md !== '' ? md : '-'}
                            </span>
                          );
                        })()}
                      </td>

                      {/* Nama Project */}
                      <td className="py-3 px-4 align-middle">
                        {project ? (
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px] font-bold shrink-0">
                              [{project.ProjectInitial}]
                            </span>
                            <span className="font-semibold text-slate-800">
                              {project.ProjectName}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4 align-middle">
                        <StatusBadge status={job.status} showProgress={true} />
                      </td>

                      {/* Prioritas */}
                      <td className="py-3 px-4 align-middle">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                            PRIORITY_BADGE_STYLES[job.priority] || PRIORITY_BADGE_STYLES.Medium
                          }`}
                        >
                          <PriorityIcon priority={job.priority} />
                          <span>{job.priority}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <SendDailyJobEmailModal
        isOpen={isEmailModalOpen}
        onClose={() => setIsEmailModalOpen(false)}
        targetDate={targetDate}
        selectedAssigneeId={selectedAssigneeId}
        jobs={dailyJobs}
        users={users}
        projects={projects}
        onSentSuccess={(msg) => showToast(msg, 'success')}
        onSentError={(msg) => showToast(msg, 'error')}
      />
    </div>
  );
};
