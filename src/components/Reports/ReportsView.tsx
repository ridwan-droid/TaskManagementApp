import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import {
  BarChart3,
  Download,
  Calendar,
  TrendingDown,
  Users,
  FolderGit2,
  AlertTriangle,
  Target,
  FileSpreadsheet,
  TrendingUp,
  Zap,
  ArrowRight,
  Clock,
} from 'lucide-react';
import {
  Sprint,
  WorkItem,
  TASK_ESTIMATION_OPTIONS,
  parseAssigneeIds,
  hasAssigneeId,
  getOverdueWorkingDaysInfo,
  getTaskEstimationLabel,
  getTaskEstimationMandays,
  formatEstimationMandays,
  normalizeTaskEstimation,
  getWorkDurationMetrics,
  formatDurationMs,
  formatShortTimestamp,
} from '../../types/index.ts';
import { WorkItemTypeIcon, StatusBadge } from '../Common/Badges.tsx';

export const ReportsView: React.FC = () => {
  const {
    projects,
    sprints,
    workItems,
    users,
    sprintScopeLogs,
    activeProject,
    activeProjectId,
    setSelectedWorkItemId,
  } = useApp();

  const [activeReportTab, setActiveReportTab] = useState<'sprint' | 'spike' | 'cycletime' | 'workload' | 'progress' | 'overdue'>('sprint');
  const [selectedSprintId, setSelectedSprintId] = useState<string>('');
  const [spikeSprintFilter, setSpikeSprintFilter] = useState<string>('ALL');
  const [cycleSprintFilter, setCycleSprintFilter] = useState<string>('ALL');
  const [cycleStatusFilter, setCycleStatusFilter] = useState<'ALL' | 'DONE' | 'IN_PROGRESS' | 'TODO'>('ALL');

  const todayStr = new Date().toISOString().split('T')[0];
  const today = new Date(todayStr);

  // Active or selected sprint
  const projectSprints = sprints.filter((s) => s.ProjectID === activeProjectId);
  const activeOrFirstSprint =
    projectSprints.find((s) => s.Status === 'Active') || projectSprints[0] || null;

  const currentSprint =
    (selectedSprintId ? projectSprints.find((s) => s.SprintID === selectedSprintId) : activeOrFirstSprint) || null;

  // Sprint Report Calculations
  const sprintWorkItems = useMemo(() => {
    if (!currentSprint) return [];
    return workItems.filter((w) => w.SprintID === currentSprint.SprintID && !w.IsArchived);
  }, [currentSprint, workItems]);

  const plannedSP = sprintWorkItems.reduce((acc, w) => acc + (w.StoryPoints || 0), 0);
  const completedSP = sprintWorkItems
    .filter((w) => w.Status === 'Done')
    .reduce((acc, w) => acc + (w.StoryPoints || 0), 0);
  const remainingSP = plannedSP - completedSP;
  const sprintCompletionPercent = plannedSP > 0 ? Math.round((completedSP / plannedSP) * 100) : 0;

  // Sprint Burndown Data Points (Actual Historical Calculation)
  const burndownPoints = useMemo(() => {
    if (!currentSprint || !currentSprint.StartDate || !currentSprint.EndDate) return [];

    const start = new Date(currentSprint.StartDate);
    const end = new Date(currentSprint.EndDate);
    const totalDays = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));

    const days: { day: number; dateStr: string; idealSP: number; actualSP: number | null }[] = [];

    for (let i = 0; i <= totalDays; i++) {
      const curDate = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
      const dateStr = curDate.toISOString().split('T')[0];

      // Ideal line is a straight line from plannedSP to 0
      const idealSP = Math.max(0, Math.round(plannedSP - (plannedSP / totalDays) * i));

      // Actual remaining up to today
      let actualSP: number | null = null;
      if (curDate <= today) {
        // Calculate work items that were completed on or before this day (prefer DoneAt, fallback UpdatedAt)
        const completedOnOrBefore = sprintWorkItems.filter((w) => {
          if (w.Status !== 'Done') return false;
          const completedTs = w.DoneAt || w.UpdatedAt;
          const doneDateStr = completedTs ? completedTs.split('T')[0] : '';
          return doneDateStr && doneDateStr <= dateStr;
        });

        const pointsCompletedThen = completedOnOrBefore.reduce(
          (sum, w) => sum + (w.StoryPoints || 0),
          0
        );
        actualSP = Math.max(0, plannedSP - pointsCompletedThen);
      }

      days.push({
        day: i + 1,
        dateStr,
        idealSP,
        actualSP,
      });
    }

    return days;
  }, [currentSprint, plannedSP, sprintWorkItems, today]);

  // Overdue Report Data (working days, excluding Saturday & Sunday)
  const overdueWorkItems = useMemo(() => {
    const now = new Date();
    const localTodayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;

    return workItems
      .filter((w) => {
        if (!w.DueDate || w.Status === 'Done' || w.IsArchived) return false;
        return getOverdueWorkingDaysInfo(w.DueDate, localTodayStr).isOverdue;
      })
      .map((w) => {
        const overdue = getOverdueWorkingDaysInfo(w.DueDate, localTodayStr);
        const assigneeNames = parseAssigneeIds(w.AssigneeID)
          .map((id) => users.find((u) => u.UserID === id)?.FullName)
          .filter(Boolean);
        return {
          ...w,
          overdueDays: overdue.workingDays,
          assigneeName: assigneeNames.length > 0 ? assigneeNames.join(', ') : 'Unassigned',
        };
      })
      .sort((a, b) => {
        if (b.overdueDays !== a.overdueDays) {
          return b.overdueDays - a.overdueDays;
        }
        return (a.DueDate || '').localeCompare(b.DueDate || '');
      });
  }, [workItems, users]);

  // Sprint Scope Additions / Spike Analytics
  const projectScopeLogs = useMemo(() => {
    return sprintScopeLogs
      .filter((l) => l.ProjectID === activeProjectId)
      .sort((a, b) => new Date(b.AddedAt).getTime() - new Date(a.AddedAt).getTime());
  }, [sprintScopeLogs, activeProjectId]);

  const currentSprintScopeLogs = useMemo(() => {
    if (!currentSprint) return [];
    return projectScopeLogs.filter((l) => l.SprintID === currentSprint.SprintID);
  }, [projectScopeLogs, currentSprint]);

  const filteredSpikeLogs = useMemo(() => {
    if (spikeSprintFilter === 'ALL') return projectScopeLogs;
    return projectScopeLogs.filter((l) => l.SprintID === spikeSprintFilter);
  }, [projectScopeLogs, spikeSprintFilter]);

  const spikeMetrics = useMemo(() => {
    const activeSpikes = filteredSpikeLogs.filter((l) => l.SprintStatusAtAdd === 'Active');
    const totalSP = filteredSpikeLogs.reduce((acc, l) => acc + (Number(l.StoryPoints) || 0), 0);
    const activeSpikeSP = activeSpikes.reduce((acc, l) => acc + (Number(l.StoryPoints) || 0), 0);

    const byDateMap = new Map<
      string,
      { date: string; totalCount: number; activeCount: number; futureCount: number; totalSP: number }
    >();
    filteredSpikeLogs.forEach((l) => {
      const date = (l.AddedAt || '').slice(0, 10) || 'Unknown';
      const existing = byDateMap.get(date) || {
        date,
        totalCount: 0,
        activeCount: 0,
        futureCount: 0,
        totalSP: 0,
      };
      existing.totalCount += 1;
      if (l.SprintStatusAtAdd === 'Active') {
        existing.activeCount += 1;
      } else {
        existing.futureCount += 1;
      }
      existing.totalSP += Number(l.StoryPoints) || 0;
      byDateMap.set(date, existing);
    });

    const dailySeries = Array.from(byDateMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    const peakDay =
      dailySeries.length > 0
        ? dailySeries.reduce((max, cur) =>
            cur.totalCount > max.totalCount ||
            (cur.totalCount === max.totalCount && cur.totalSP > max.totalSP)
              ? cur
              : max
          )
        : null;

    return {
      totalCount: filteredSpikeLogs.length,
      activeCount: activeSpikes.length,
      totalSP,
      activeSpikeSP,
      dailySeries,
      peakDay,
    };
  }, [filteredSpikeLogs]);

  // Cycle Time / Task Lifecycle Duration Analytics
  const projectActiveWorkItems = useMemo(() => {
    return workItems.filter((w) => w.ProjectID === activeProjectId && !w.IsArchived);
  }, [workItems, activeProjectId]);

  const cycleTimeRows = useMemo(() => {
    return projectActiveWorkItems
      .filter((w) => {
        if (cycleSprintFilter === 'BACKLOG') {
          if (w.SprintID) return false;
        } else if (cycleSprintFilter !== 'ALL') {
          if (w.SprintID !== cycleSprintFilter) return false;
        }

        if (cycleStatusFilter === 'DONE') return w.Status === 'Done';
        if (cycleStatusFilter === 'IN_PROGRESS') return w.Status !== 'To Do' && w.Status !== 'Done';
        if (cycleStatusFilter === 'TODO') return w.Status === 'To Do';
        return true;
      })
      .map((w) => {
        const metrics = getWorkDurationMetrics(w);
        const sprintObj = sprints.find((s) => s.SprintID === w.SprintID);
        return {
          item: w,
          metrics,
          sprintName: sprintObj ? sprintObj.SprintName : 'Backlog',
        };
      })
      .sort((a, b) => {
        // Done with complete cycle time first (newest DoneAt), then active started, then CreatedAt newest
        const aDone = a.metrics.doneAt ? Date.parse(a.metrics.doneAt) : 0;
        const bDone = b.metrics.doneAt ? Date.parse(b.metrics.doneAt) : 0;
        if (aDone !== bDone) return bDone - aDone;
        const aStart = a.metrics.startedAt ? Date.parse(a.metrics.startedAt) : 0;
        const bStart = b.metrics.startedAt ? Date.parse(b.metrics.startedAt) : 0;
        if (aStart !== bStart) return bStart - aStart;
        return Date.parse(b.metrics.createdAt || '') - Date.parse(a.metrics.createdAt || '');
      });
  }, [projectActiveWorkItems, cycleSprintFilter, cycleStatusFilter, sprints]);

  const cycleTimeSummary = useMemo(() => {
    const sprintFilteredItems = projectActiveWorkItems.filter((w) => {
      if (cycleSprintFilter === 'BACKLOG') return !w.SprintID;
      if (cycleSprintFilter !== 'ALL') return w.SprintID === cycleSprintFilter;
      return true;
    });

    const mapped = sprintFilteredItems.map((w) => ({
      item: w,
      metrics: getWorkDurationMetrics(w),
    }));

    const doneAll = mapped.filter((r) => r.metrics.isDone);
    const completedWithCycle = mapped.filter(
      (r) => r.metrics.hasCompleteCycleTime && r.metrics.durationMs !== null
    );
    const inProgressStarted = mapped.filter(
      (r) => !r.metrics.isDone && r.metrics.isStarted && r.metrics.durationMs !== null
    );

    const avgWorkingDays =
      completedWithCycle.length > 0
        ? (
            completedWithCycle.reduce((acc, r) => acc + (r.metrics.workingDays ?? 0), 0) /
            completedWithCycle.length
          ).toFixed(1)
        : null;

    const avgDurationMs =
      completedWithCycle.length > 0
        ? Math.round(
            completedWithCycle.reduce((acc, r) => acc + (r.metrics.durationMs ?? 0), 0) /
              completedWithCycle.length
          )
        : null;

    const sortedByDuration = [...completedWithCycle].sort(
      (a, b) => (a.metrics.durationMs ?? 0) - (b.metrics.durationMs ?? 0)
    );
    const fastest = sortedByDuration[0] || null;
    const slowest =
      sortedByDuration.length > 0 ? sortedByDuration[sortedByDuration.length - 1] : null;

    const avgActiveWorkingDays =
      inProgressStarted.length > 0
        ? (
            inProgressStarted.reduce((acc, r) => acc + (r.metrics.workingDays ?? 0), 0) /
            inProgressStarted.length
          ).toFixed(1)
        : null;

    const byEstimation = TASK_ESTIMATION_OPTIONS.map((opt) => {
      const matching = completedWithCycle.filter(
        (r) => normalizeTaskEstimation(r.item.Estimation) === opt.value
      );
      const avgWd =
        matching.length > 0
          ? (
              matching.reduce((acc, r) => acc + (r.metrics.workingDays ?? 0), 0) / matching.length
            ).toFixed(1)
          : null;
      return {
        ...opt,
        count: matching.length,
        avgWorkingDays: avgWd,
      };
    });

    return {
      totalDone: doneAll.length,
      completedWithCycleCount: completedWithCycle.length,
      avgWorkingDays,
      avgDurationMs,
      fastest,
      slowest,
      inProgressCount: inProgressStarted.length,
      avgActiveWorkingDays,
      byEstimation,
    };
  }, [projectActiveWorkItems, cycleSprintFilter]);

  // Export to CSV Function
  const exportToCSV = (data: any[], filename: string) => {
    if (data.length === 0) return;
    const headers = Object.keys(data[0]);
    const csvRows = [
      headers.join(','),
      ...data.map((row) =>
        headers
          .map((h) => {
            const val = row[h] === null || row[h] === undefined ? '' : String(row[h]);
            return `"${val.replace(/"/g, '""')}"`;
          })
          .join(',')
      ),
    ];

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${filename}_${todayStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/50 p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 uppercase tracking-wider">
            <span>PMO Governance &amp; Insights</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 mt-1">Reports &amp; Analytics</h1>
          <p className="text-xs text-slate-500">
            Sprint burndown charts, team workloads, project progress, and overdue item audits.
          </p>
        </div>

        {/* Tab Buttons */}
        <div className="flex flex-wrap bg-slate-200/80 p-1 rounded-lg self-start sm:self-auto text-xs font-semibold gap-0.5">
          <button
            onClick={() => setActiveReportTab('sprint')}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
              activeReportTab === 'sprint' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sprint Burndown
          </button>
          <button
            onClick={() => setActiveReportTab('spike')}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeReportTab === 'spike' ? 'bg-white text-amber-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Zap size={13} className={activeReportTab === 'spike' ? 'text-amber-600' : 'text-slate-500'} />
            <span>Sprint Spike ({projectScopeLogs.length})</span>
          </button>
          <button
            onClick={() => setActiveReportTab('cycletime')}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeReportTab === 'cycletime' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock size={13} className={activeReportTab === 'cycletime' ? 'text-blue-600' : 'text-slate-500'} />
            <span>Durasi Pengerjaan ({cycleTimeSummary.completedWithCycleCount})</span>
          </button>
          <button
            onClick={() => setActiveReportTab('workload')}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
              activeReportTab === 'workload' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Team Workload
          </button>
          <button
            onClick={() => setActiveReportTab('progress')}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
              activeReportTab === 'progress' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Project Progress
          </button>
          <button
            onClick={() => setActiveReportTab('overdue')}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
              activeReportTab === 'overdue' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Overdue Items ({overdueWorkItems.length})
          </button>
        </div>
      </div>

      {/* SPRINT BURNDOWN REPORT */}
      {activeReportTab === 'sprint' && (
        <div className="space-y-5">
          {/* Sprint Selector & Summary Cards */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-slate-700">Sprint:</span>
              <select
                value={selectedSprintId || currentSprint?.SprintID || ''}
                onChange={(e) => setSelectedSprintId(e.target.value)}
                className="p-1.5 text-xs border border-slate-300 rounded font-semibold bg-white"
              >
                {projectSprints.map((s) => (
                  <option key={s.SprintID} value={s.SprintID}>
                    {s.SprintName} ({s.Status})
                  </option>
                ))}
              </select>
            </div>

            {currentSprint && (
              <button
                onClick={() =>
                  exportToCSV(
                    sprintWorkItems.map((w) => ({
                      WorkItemID: w.WorkItemID,
                      Type: w.Type,
                      Summary: w.Summary,
                      Status: w.Status,
                      Progress: w.Progress,
                      StoryPoints: w.StoryPoints,
                      Estimation: normalizeTaskEstimation(w.Estimation),
                      EstimationMandays: getTaskEstimationMandays(w.Estimation),
                      DueDate: w.DueDate,
                    })),
                    `${currentSprint.SprintName}_Report`
                  )
                }
                className="px-3 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold rounded text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={14} />
                Export Sprint to CSV
              </button>
            )}
          </div>

          {currentSprint ? (
            <>
              {/* Metrics */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
                  <div className="text-[11px] text-slate-500 font-bold uppercase">
                    Planned Story Points
                  </div>
                  <div className="text-2xl font-black text-slate-900 mt-1 font-mono">
                    {plannedSP} SP
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {sprintWorkItems.length} work items
                  </div>
                </div>

                <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
                  <div className="text-[11px] text-slate-500 font-bold uppercase">
                    Completed Story Points
                  </div>
                  <div className="text-2xl font-black text-emerald-600 mt-1 font-mono">
                    {completedSP} SP
                  </div>
                  <div className="text-[11px] text-emerald-700 font-medium mt-0.5">
                    {sprintCompletionPercent}% completion
                  </div>
                </div>

                <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
                  <div className="text-[11px] text-slate-500 font-bold uppercase">
                    Remaining Story Points
                  </div>
                  <div className="text-2xl font-black text-blue-600 mt-1 font-mono">
                    {remainingSP} SP
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    To be completed before {currentSprint.EndDate}
                  </div>
                </div>

                <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
                  <div className="text-[11px] text-slate-500 font-bold uppercase">Sprint Goal</div>
                  <div className="text-xs font-semibold text-slate-800 mt-1 line-clamp-2">
                    {currentSprint.SprintGoal || 'No goal configured'}
                  </div>
                </div>
              </div>

              {/* SPRINT BURNDOWN VISUAL CHART */}
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <TrendingDown size={18} className="text-blue-600" />
                    <h3 className="text-sm font-bold text-slate-900">
                      Sprint Burndown Chart (Ideal vs Actual)
                    </h3>
                  </div>

                  <div className="flex items-center gap-4 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-slate-400 border border-slate-400" />
                      <span className="text-slate-500 font-medium">Ideal Line</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-2 bg-blue-600 rounded-xs" />
                      <span className="text-blue-700 font-bold">Actual Remaining Work</span>
                    </div>
                  </div>
                </div>

                {/* SVG Burndown Rendering */}
                <div className="h-64 w-full pt-4">
                  <svg className="w-full h-full" viewBox="0 0 700 220" preserveAspectRatio="none">
                    {/* Background grid lines */}
                    {[0, 25, 50, 75, 100].map((percent) => {
                      const y = 200 - (percent / 100) * 180;
                      return (
                        <g key={percent}>
                          <line
                            x1="40"
                            y1={y}
                            x2="690"
                            y2={y}
                            stroke="#e2e8f0"
                            strokeDasharray="4 4"
                          />
                          <text x="5" y={y + 4} fontSize="10" fill="#94a3b8" fontFamily="monospace">
                            {Math.round((percent / 100) * (plannedSP || 10))}
                          </text>
                        </g>
                      );
                    })}

                    {/* Ideal Line */}
                    {burndownPoints.length > 1 && (
                      <line
                        x1="50"
                        y1="20"
                        x2="680"
                        y2="200"
                        stroke="#94a3b8"
                        strokeWidth="2"
                        strokeDasharray="6 4"
                      />
                    )}

                    {/* Actual Line */}
                    {burndownPoints.length > 1 && (
                      <polyline
                        fill="none"
                        stroke="#2563eb"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={burndownPoints
                          .filter((p) => p.actualSP !== null)
                          .map((p, idx, arr) => {
                            const x = 50 + (idx / Math.max(1, burndownPoints.length - 1)) * 630;
                            const y = 200 - (Math.max(0, p.actualSP!) / Math.max(1, plannedSP)) * 180;
                            return `${x},${y}`;
                          })
                          .join(' ')}
                      />
                    )}

                    {/* Data Points */}
                    {burndownPoints.map((p, idx) => {
                      if (p.actualSP === null) return null;
                      const x = 50 + (idx / Math.max(1, burndownPoints.length - 1)) * 630;
                      const y = 200 - (Math.max(0, p.actualSP) / Math.max(1, plannedSP)) * 180;
                      return (
                        <g key={idx}>
                          <circle cx={x} cy={y} r="4.5" fill="#2563eb" stroke="#ffffff" strokeWidth="2" />
                        </g>
                      );
                    })}

                    {/* X axis line */}
                    <line x1="40" y1="200" x2="690" y2="200" stroke="#cbd5e1" strokeWidth="1.5" />
                  </svg>
                </div>

                <div className="flex justify-between text-[11px] text-slate-500 font-mono px-4 border-t border-slate-100 pt-2">
                  <span>Start: {currentSprint.StartDate}</span>
                  <span>Day by day tracking</span>
                  <span>End: {currentSprint.EndDate}</span>
                </div>
              </div>

              {/* Quick Sprint Spike / Task Added Summary for Selected Sprint */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 bg-amber-50/50 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Zap size={16} className="text-amber-600" />
                    <h3 className="text-xs font-bold text-slate-900">
                      Catatan Task Baru Masuk ke {currentSprint.SprintName} (Spike)
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-bold">
                      {currentSprintScopeLogs.length} Task
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSpikeSprintFilter(currentSprint.SprintID);
                      setActiveReportTab('spike');
                    }}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
                  >
                    <span>Lihat Analisis Spike Lengkap</span>
                    <ArrowRight size={13} />
                  </button>
                </div>

                {currentSprintScopeLogs.length === 0 ? (
                  <div className="p-4 text-xs text-slate-500">
                    Belum ada catatan task baru yang ditambahkan ke sprint ini. Setiap kali task dipindahkan atau dimasukkan ke sprint, riwayatnya otomatis tercatat di sini.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {currentSprintScopeLogs.slice(0, 5).map((log) => (
                      <div
                        key={log.LogID}
                        onClick={() => setSelectedWorkItemId(log.WorkItemID)}
                        className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <WorkItemTypeIcon type={log.WorkItemType} size={14} />
                          <span className="font-mono font-bold text-slate-700">{log.WorkItemID}</span>
                          <span className="font-medium text-slate-900 truncate max-w-md">{log.Summary}</span>
                          {log.SprintStatusAtAdd === 'Active' ? (
                            <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-800 border border-red-200 text-[10px] font-bold">
                              Mid-Sprint Spike
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-semibold">
                              {log.SprintStatusAtAdd}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-slate-500 font-mono">
                          <span>+{log.StoryPoints} SP</span>
                          <span>{new Date(log.AddedAt).toLocaleString('id-ID')}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="p-12 text-center text-xs text-slate-400 bg-white rounded-xl border border-slate-200">
              No sprints found for this project.
            </div>
          )}
        </div>
      )}

      {/* SPRINT SPIKE & SCOPE ADDITION LOGS */}
      {activeReportTab === 'spike' && (
        <div className="space-y-5">
          {/* Filter & Export Bar */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-bold text-slate-700">Filter Sprint:</span>
              <select
                value={spikeSprintFilter}
                onChange={(e) => setSpikeSprintFilter(e.target.value)}
                className="p-1.5 text-xs border border-slate-300 rounded font-semibold bg-white"
              >
                <option value="ALL">Semua Sprint ({projectScopeLogs.length} catatan)</option>
                {projectSprints.map((s) => (
                  <option key={s.SprintID} value={s.SprintID}>
                    {s.SprintName} ({s.Status})
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={() =>
                exportToCSV(
                  filteredSpikeLogs.map((l) => ({
                    AddedAt: l.AddedAt,
                    SprintName: l.SprintName,
                    SprintStatusAtAdd: l.SprintStatusAtAdd,
                    WorkItemID: l.WorkItemID,
                    Type: l.WorkItemType,
                    Summary: l.Summary,
                    StoryPoints: l.StoryPoints,
                    Estimation: l.Estimation || '',
                    Source: l.Source,
                    PreviousSprintID: l.PreviousSprintID || 'Backlog',
                    AddedBy: l.AddedBy,
                  })),
                  `${activeProject?.ProjectInitial || 'PRJ'}_Sprint_Spike_Log`
                )
              }
              disabled={filteredSpikeLogs.length === 0}
              className="px-3 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold rounded text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download size={14} />
              Export Spike Log to CSV
            </button>
          </div>

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
              <div className="text-[11px] text-slate-500 font-bold uppercase">
                Total Task Masuk Sprint
              </div>
              <div className="text-2xl font-black text-slate-900 mt-1 font-mono">
                {spikeMetrics.totalCount}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Penambahan tercatat ke sprint
              </div>
            </div>

            <div className="p-3.5 bg-white rounded-xl border border-amber-200 shadow-2xs bg-amber-50/30">
              <div className="text-[11px] text-amber-800 font-bold uppercase">
                Mid-Sprint Spike (Active)
              </div>
              <div className="text-2xl font-black text-red-600 mt-1 font-mono">
                {spikeMetrics.activeCount}
              </div>
              <div className="text-[11px] text-amber-800 font-medium mt-0.5">
                +{spikeMetrics.activeSpikeSP} SP saat sprint berjalan
              </div>
            </div>

            <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
              <div className="text-[11px] text-slate-500 font-bold uppercase">
                Total Tambahan Story Points
              </div>
              <div className="text-2xl font-black text-blue-600 mt-1 font-mono">
                +{spikeMetrics.totalSP} SP
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Akumulasi scope tambahan
              </div>
            </div>

            <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
              <div className="text-[11px] text-slate-500 font-bold uppercase">
                Hari Puncak Spike
              </div>
              <div className="text-base font-black text-slate-900 mt-1 font-mono">
                {spikeMetrics.peakDay ? spikeMetrics.peakDay.date : '-'}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {spikeMetrics.peakDay
                  ? `${spikeMetrics.peakDay.totalCount} task (+${spikeMetrics.peakDay.totalSP} SP)`
                  : 'Belum ada data spike'}
              </div>
            </div>
          </div>

          {/* Daily Spike Chart */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp size={18} className="text-amber-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Grafik Spike Harian Penambahan Task ke Sprint
                </h3>
              </div>
              <div className="flex items-center gap-4 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 bg-red-500 rounded-xs" />
                  <span className="text-slate-600 font-medium">Saat Sprint Active (Spike)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 bg-blue-500 rounded-xs" />
                  <span className="text-slate-600 font-medium">Saat Future / Planning</span>
                </div>
              </div>
            </div>

            {spikeMetrics.dailySeries.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Belum ada grafik spike karena belum ada task yang tercatat ditambahkan ke sprint.
              </div>
            ) : (
              <div className="overflow-x-auto pt-2">
                <div className="flex items-end gap-3 min-h-[170px] border-b border-slate-200 pb-2 px-2">
                  {(() => {
                    const maxCount = Math.max(
                      1,
                      ...spikeMetrics.dailySeries.map((d) => d.totalCount)
                    );
                    return spikeMetrics.dailySeries.map((day) => {
                      const activePct = Math.round((day.activeCount / maxCount) * 100);
                      const futurePct = Math.round((day.futureCount / maxCount) * 100);
                      return (
                        <div
                          key={day.date}
                          className="flex flex-col items-center gap-1.5 min-w-[64px] flex-1"
                          title={`${day.date}: ${day.totalCount} task (${day.activeCount} saat Active, ${day.futureCount} saat Future) • +${day.totalSP} SP`}
                        >
                          <div className="text-[10px] font-mono font-bold text-slate-700">
                            {day.totalCount} task
                          </div>
                          <div className="text-[9px] font-mono text-slate-400">
                            +{day.totalSP} SP
                          </div>
                          <div className="w-8 h-28 flex flex-col justify-end bg-slate-100 rounded-t overflow-hidden border border-slate-200">
                            {day.futureCount > 0 && (
                              <div
                                className="w-full bg-blue-500 transition-all"
                                style={{ height: `${Math.max(8, futurePct)}%` }}
                              />
                            )}
                            {day.activeCount > 0 && (
                              <div
                                className="w-full bg-red-500 transition-all"
                                style={{ height: `${Math.max(8, activePct)}%` }}
                              />
                            )}
                          </div>
                          <div className="text-[10px] font-mono text-slate-600 whitespace-nowrap">
                            {day.date.slice(5)}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            )}
          </div>

          {/* Detailed Spike Log Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Log Penambahan Task ke Sprint ({filteredSpikeLogs.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Mencatat setiap task baru yang dipindahkan atau ditambahkan ke sprint untuk memantau perubahan scope dan spike project.
                </p>
              </div>
            </div>

            {filteredSpikeLogs.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-400">
                Belum ada riwayat task yang ditambahkan ke sprint pada filter ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 uppercase font-bold text-[11px]">
                    <tr>
                      <th className="py-2.5 px-3">Waktu</th>
                      <th className="py-2.5 px-3">Sprint &amp; Fase</th>
                      <th className="py-2.5 px-3">Task</th>
                      <th className="py-2.5 px-3 text-center">Estimasi / SP</th>
                      <th className="py-2.5 px-3">Sumber</th>
                      <th className="py-2.5 px-3">Oleh</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filteredSpikeLogs.map((log) => {
                      const estLabel = normalizeTaskEstimation(log.Estimation);
                      return (
                        <tr
                          key={log.LogID}
                          onClick={() => setSelectedWorkItemId(log.WorkItemID)}
                          className="hover:bg-blue-50/40 cursor-pointer"
                        >
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                            {new Date(log.AddedAt).toLocaleString('id-ID')}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900">{log.SprintName}</div>
                            <span
                              className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                log.SprintStatusAtAdd === 'Active'
                                  ? 'bg-red-100 text-red-800 border border-red-200'
                                  : 'bg-blue-50 text-blue-700 border border-blue-200'
                              }`}
                            >
                              {log.SprintStatusAtAdd === 'Active'
                                ? 'Mid-Sprint Spike (Active)'
                                : `Planning (${log.SprintStatusAtAdd})`}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1.5">
                              <WorkItemTypeIcon type={log.WorkItemType} size={13} />
                              <span className="font-mono font-bold text-blue-700">
                                {log.WorkItemID}
                              </span>
                            </div>
                            <div className="text-slate-900 font-medium mt-0.5">{log.Summary}</div>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <div className="flex items-center justify-center gap-1">
                              {estLabel && (
                                <span
                                  title={getTaskEstimationLabel(estLabel)}
                                  className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono text-[10px] font-bold"
                                >
                                  {estLabel}
                                </span>
                              )}
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-bold">
                                +{log.StoryPoints} SP
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            <div>{log.Source}</div>
                            {log.PreviousSprintID && (
                              <div className="text-[10px] font-mono text-slate-400">
                                Dari: {log.PreviousSprintID}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{log.AddedBy}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CYCLE TIME & WORK DURATION REPORT */}
      {activeReportTab === 'cycletime' && (
        <div className="space-y-5">
          {/* Filter & Export Bar */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-700">Sprint:</span>
                <select
                  value={cycleSprintFilter}
                  onChange={(e) => setCycleSprintFilter(e.target.value)}
                  className="p-1.5 text-xs border border-slate-300 rounded font-semibold bg-white"
                >
                  <option value="ALL">Semua Sprint &amp; Backlog</option>
                  <option value="BACKLOG">Backlog</option>
                  {projectSprints.map((s) => (
                    <option key={s.SprintID} value={s.SprintID}>
                      {s.SprintName} ({s.Status})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-700">Status:</span>
                <select
                  value={cycleStatusFilter}
                  onChange={(e) => setCycleStatusFilter(e.target.value as any)}
                  className="p-1.5 text-xs border border-slate-300 rounded font-semibold bg-white"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="DONE">Done</option>
                  <option value="IN_PROGRESS">Sedang Berjalan (Keluar To Do)</option>
                  <option value="TODO">Masih To Do</option>
                </select>
              </div>
            </div>

            <button
              onClick={() =>
                exportToCSV(
                  cycleTimeRows.map(({ item, metrics, sprintName }) => ({
                    WorkItemID: item.WorkItemID,
                    Type: item.Type,
                    Summary: item.Summary,
                    Sprint: sprintName,
                    Estimation: normalizeTaskEstimation(item.Estimation),
                    EstimationMandays: getTaskEstimationMandays(item.Estimation),
                    StoryPoints: item.StoryPoints,
                    Status: item.Status,
                    CreatedAt: metrics.createdAt,
                    StartedAt: metrics.startedAt || '',
                    DoneAt: metrics.doneAt || '',
                    WorkingDaysDuration: metrics.workingDays ?? '',
                    ExactDuration: metrics.formattedExactDuration,
                    LeadTimeWorkingDays: metrics.leadTimeWorkingDays ?? '',
                  })),
                  `${activeProject?.ProjectInitial || 'PRJ'}_Cycle_Time_Report`
                )
              }
              disabled={cycleTimeRows.length === 0}
              className="px-3 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold rounded text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download size={14} />
              Export Cycle Time CSV
            </button>
          </div>

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
              <div className="text-[11px] text-slate-500 font-bold uppercase">
                Selesai (Cycle Time Tercatat)
              </div>
              <div className="text-2xl font-black text-emerald-600 mt-1 font-mono">
                {cycleTimeSummary.completedWithCycleCount}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Dari {cycleTimeSummary.totalDone} total card Done
              </div>
            </div>

            <div className="p-3.5 bg-white rounded-xl border border-blue-200 bg-blue-50/30 shadow-2xs">
              <div className="text-[11px] text-blue-800 font-bold uppercase">
                Rata-rata Lama Pengerjaan
              </div>
              <div className="text-2xl font-black text-blue-700 mt-1 font-mono">
                {cycleTimeSummary.avgWorkingDays !== null
                  ? `${cycleTimeSummary.avgWorkingDays} hk`
                  : '-'}
              </div>
              <div className="text-[11px] text-blue-700/80 font-medium mt-0.5">
                {cycleTimeSummary.avgDurationMs !== null
                  ? `Rata-rata total: ${formatDurationMs(cycleTimeSummary.avgDurationMs)}`
                  : 'Keluar To Do hingga Done'}
              </div>
            </div>

            <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
              <div className="text-[11px] text-slate-500 font-bold uppercase">
                Tercepat / Terlama
              </div>
              <div className="text-sm font-black text-slate-900 mt-1 font-mono">
                {cycleTimeSummary.fastest
                  ? `${cycleTimeSummary.fastest.metrics.formattedCompact} — ${cycleTimeSummary.slowest?.metrics.formattedCompact}`
                  : '-'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                {cycleTimeSummary.fastest
                  ? `Tercepat: ${cycleTimeSummary.fastest.item.WorkItemID}`
                  : 'Belum ada task selesai'}
              </div>
            </div>

            <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
              <div className="text-[11px] text-slate-500 font-bold uppercase">
                Sedang Dikerjakan (Aktif)
              </div>
              <div className="text-2xl font-black text-slate-900 mt-1 font-mono">
                {cycleTimeSummary.inProgressCount}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {cycleTimeSummary.avgActiveWorkingDays !== null
                  ? `Rata-rata berjalan: ${cycleTimeSummary.avgActiveWorkingDays} hk`
                  : 'Sudah keluar dari To Do'}
              </div>
            </div>
          </div>

          {/* Estimation vs Actual Comparison */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3">
            <div>
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Perbandingan Estimasi vs Realisasi Lama Pengerjaan (Done)
              </h3>
              <p className="text-[11px] text-slate-500">
                Membandingkan ukuran estimasi task terhadap rata-rata hari kerja aktual dari keluar To Do hingga Done.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {cycleTimeSummary.byEstimation.map((row) => (
                <div
                  key={row.value}
                  className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono text-[10px] font-bold">
                      {row.value}
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {row.count} Done
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Target: {row.duration} ({row.mandays} hari)
                  </div>
                  <div className="text-sm font-black font-mono text-slate-900">
                    {row.avgWorkingDays !== null ? `${row.avgWorkingDays} hk` : '-'}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Detailed Lifecycle & Duration Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">
                Riwayat Tanggal &amp; Durasi Pengerjaan Card ({cycleTimeRows.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Mencatat tanggal card dibuat, tanggal keluar dari To Do (mulai dikerjakan), tanggal Done, serta mengukur lama pengerjaan berdasarkan hari kerja (Senin–Jumat) dan total durasi.
              </p>
            </div>

            {cycleTimeRows.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-400">
                Tidak ada work item yang sesuai dengan filter ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 uppercase font-bold text-[11px]">
                    <tr>
                      <th className="py-2.5 px-3">Task</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Tgl Dibuat</th>
                      <th className="py-2.5 px-3">Keluar To Do (Mulai)</th>
                      <th className="py-2.5 px-3">Tgl Done</th>
                      <th className="py-2.5 px-3">Lama Pengerjaan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {cycleTimeRows.map(({ item, metrics, sprintName }) => {
                      const estLabel = normalizeTaskEstimation(item.Estimation);
                      return (
                        <tr
                          key={item.WorkItemID}
                          onClick={() => setSelectedWorkItemId(item.WorkItemID)}
                          className="hover:bg-blue-50/40 cursor-pointer"
                        >
                          <td className="py-2.5 px-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <WorkItemTypeIcon type={item.Type} size={13} />
                              <span className="font-mono font-bold text-blue-700">
                                {item.WorkItemID}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                                {sprintName}
                              </span>
                              {estLabel && (
                                <span
                                  title={getTaskEstimationLabel(estLabel)}
                                  className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono text-[10px] font-bold"
                                >
                                  {estLabel} &bull; {formatEstimationMandays(item.EstimationMandays ?? estLabel)}
                                </span>
                              )}
                            </div>
                            <div className="text-slate-900 font-medium mt-0.5">
                              {item.Summary}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <StatusBadge status={item.Status} showProgress={true} />
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                            {formatShortTimestamp(metrics.createdAt)}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">
                            {metrics.startedAt ? (
                              <span className="text-slate-800">
                                {formatShortTimestamp(metrics.startedAt)}
                              </span>
                            ) : (
                              <span className="text-slate-400">Masih To Do</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">
                            {metrics.doneAt ? (
                              <span className="text-emerald-700 font-semibold">
                                {formatShortTimestamp(metrics.doneAt)}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {metrics.hasCompleteCycleTime ? (
                              <div>
                                <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono text-[11px] font-bold">
                                  {metrics.formattedWorkingDays}
                                </span>
                                {metrics.durationMs !== null && (
                                  <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                    Total: {metrics.formattedExactDuration}
                                  </div>
                                )}
                              </div>
                            ) : metrics.isStarted && !metrics.isDone ? (
                              <div>
                                <span className="inline-block px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-mono text-[11px] font-semibold">
                                  Berjalan: {metrics.formattedWorkingDays}
                                </span>
                              </div>
                            ) : metrics.isDone && !metrics.startedAt ? (
                              <span className="text-[11px] text-slate-400">
                                Tidak ada tgl mulai
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TEAM WORKLOAD REPORT */}
      {activeReportTab === 'workload' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden space-y-4">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Team Workload Report</h3>
            <button
              onClick={() =>
                exportToCSV(
                  users.map((u) => {
                    const assigned = workItems.filter((w) => hasAssigneeId(w.AssigneeID, u.UserID) && !w.IsArchived);
                    return {
                      TeamMember: u.FullName,
                      Email: u.Email,
                      Role: u.Role,
                      TotalItems: assigned.length,
                      StoryPoints: assigned.reduce((acc, w) => acc + (w.StoryPoints || 0), 0),
                      CompletedItems: assigned.filter((w) => w.Status === 'Done').length,
                    };
                  }),
                  'Team_Workload_Report'
                )
              }
              className="px-3 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold rounded text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Download size={14} />
              Export to CSV
            </button>
          </div>

          <div className="p-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 uppercase font-bold text-[11px]">
                <tr>
                  <th className="py-2.5 px-3">Team Member</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3 text-center">Assigned Items</th>
                  <th className="py-2.5 px-3 text-center">Story Points</th>
                  <th className="py-2.5 px-3 text-center">Completed Items</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {users.map((u) => {
                  const assigned = workItems.filter((w) => hasAssigneeId(w.AssigneeID, u.UserID) && !w.IsArchived);
                  const sp = assigned.reduce((acc, w) => acc + (w.StoryPoints || 0), 0);
                  const completed = assigned.filter((w) => w.Status === 'Done').length;

                  return (
                    <tr key={u.UserID} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-bold text-slate-900">{u.FullName}</td>
                      <td className="py-2.5 px-3 text-slate-600">{u.Role}</td>
                      <td className="py-2.5 px-3 text-center font-mono">{assigned.length}</td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-blue-600">
                        {sp}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-emerald-600 font-bold">
                        {completed}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* OVERDUE WORK ITEM REPORT */}
      {activeReportTab === 'overdue' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle size={16} className="text-red-600" />
                Overdue Work Item Audit Report
              </h3>
              <p className="text-[11px] text-slate-500">
                Work items whose due dates have passed and are not marked Done (counted in working days, excluding Sat &amp; Sun).
              </p>
            </div>
            <button
              onClick={() =>
                exportToCSV(
                  overdueWorkItems.map((w) => ({
                    WorkItemID: w.WorkItemID,
                    Summary: w.Summary,
                    Assignee: w.assigneeName,
                    DueDate: w.DueDate,
                    OverdueDays: w.overdueDays,
                    Status: w.Status,
                  })),
                  'Overdue_Items_Report'
                )
              }
              className="px-3 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold rounded text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Download size={14} />
              Export Overdue to CSV
            </button>
          </div>

          <div className="overflow-x-auto">
            {overdueWorkItems.length === 0 ? (
              <div className="p-12 text-center text-xs text-emerald-700 bg-emerald-50/50">
                Excellent! Zero overdue work items across projects.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 uppercase font-bold text-[11px]">
                  <tr>
                    <th className="py-2.5 px-3">Work Item ID</th>
                    <th className="py-2.5 px-3">Summary</th>
                    <th className="py-2.5 px-3">Assignee</th>
                    <th className="py-2.5 px-3">Due Date</th>
                    <th className="py-2.5 px-3 text-center">Overdue Days</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {overdueWorkItems.map((w) => (
                    <tr key={w.WorkItemID} className="hover:bg-red-50/30">
                      <td className="py-2.5 px-3 font-mono font-bold text-red-700">
                        {w.WorkItemID}
                      </td>
                      <td className="py-2.5 px-3 text-slate-900 font-medium">{w.Summary}</td>
                      <td className="py-2.5 px-3 text-slate-600">{w.assigneeName}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-700">{w.DueDate}</td>
                      <td className="py-2.5 px-3 text-center font-bold font-mono text-red-600">
                        +{w.overdueDays} wd
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{w.Status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* PROJECT PROGRESS REPORT */}
      {activeReportTab === 'progress' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Cross-Project Progress Summary</h3>
            <button
              onClick={() =>
                exportToCSV(
                  projects.map((p) => {
                    const items = workItems.filter((w) => w.ProjectID === p.ProjectID && !w.IsArchived);
                    return {
                      ProjectName: p.ProjectName,
                      Initial: p.ProjectInitial,
                      Status: p.Status,
                      TotalItems: items.length,
                      CompletedItems: items.filter((w) => w.Status === 'Done').length,
                    };
                  }),
                  'Project_Progress_Report'
                )
              }
              className="px-3 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold rounded text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Download size={14} />
              Export to CSV
            </button>
          </div>

          <div className="p-4 space-y-4">
            {projects.map((proj) => {
              const items = workItems.filter((w) => w.ProjectID === proj.ProjectID && !w.IsArchived);
              const completed = items.filter((w) => w.Status === 'Done').length;
              const percent = items.length > 0 ? Math.round((completed / items.length) * 100) : 0;

              return (
                <div key={proj.ProjectID} className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-slate-900">
                      [{proj.ProjectInitial}] {proj.ProjectName}
                    </span>
                    <span className="text-blue-600">{percent}% Done</span>
                  </div>
                  <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                    <div className="bg-blue-600 h-full transition-all" style={{ width: `${percent}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
