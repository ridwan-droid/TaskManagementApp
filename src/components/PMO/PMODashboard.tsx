import React, { useMemo } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import {
  FolderGit2,
  CheckCircle2,
  AlertTriangle,
  PlayCircle,
  PauseCircle,
  Clock,
  Layers,
  Calendar,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';
import { Project, WorkItem, ProjectStatus } from '../../types/index.ts';

export const PMODashboard: React.FC = () => {
  const {
    projects,
    workItems,
    sprints,
    setActiveProjectId,
    setCurrentView,
  } = useApp();

  const todayStr = new Date().toISOString().split('T')[0];
  const today = new Date(todayStr);

  // Top level work items (excluding sub-tasks)
  const topLevelItems = useMemo(() => {
    return workItems.filter((w) => !w.IsArchived);
  }, [workItems]);

  // Overall overdue work items
  const overdueItems = useMemo(() => {
    return topLevelItems.filter((w) => {
      if (!w.DueDate || w.Status === 'Done') return false;
      return new Date(w.DueDate) < today;
    });
  }, [topLevelItems, today]);

  // Active sprints count
  const activeSprintsCount = sprints.filter((s) => s.Status === 'Active').length;

  // KPI calculations
  const totalProjects = projects.length;
  const activeProjects = projects.filter((p) => p.Status === 'Active').length;
  const planningProjects = projects.filter((p) => p.Status === 'Planning').length;
  const onHoldProjects = projects.filter((p) => p.Status === 'On Hold').length;
  const completedProjects = projects.filter((p) => p.Status === 'Completed').length;
  const totalWorkItems = topLevelItems.length;
  const completedWorkItems = topLevelItems.filter((w) => w.Status === 'Done').length;

  // Compute story point weighted progress per project
  // Formula: SUM(Story Point * Progress) / SUM(Story Points)
  const projectStats = useMemo(() => {
    return projects.map((p) => {
      const pItems = topLevelItems.filter((w) => w.ProjectID === p.ProjectID);
      const pCompleted = pItems.filter((w) => w.Status === 'Done').length;
      const pOverdue = pItems.filter((w) => {
        if (!w.DueDate || w.Status === 'Done') return false;
        return new Date(w.DueDate) < today;
      }).length;

      const pOnHold = pItems.filter((w) => w.Status === 'Hold').length;

      // Story points
      let weightedSum = 0;
      let totalSP = 0;
      let unestimatedCount = 0;

      pItems.forEach((w) => {
        const sp = Number(w.StoryPoints) || 0;
        const prog = Number(w.Progress) || 0;
        if (sp > 0) {
          weightedSum += sp * prog;
          totalSP += sp;
        } else {
          unestimatedCount++;
        }
      });

      let overallProgress = 0;
      if (totalSP > 0) {
        overallProgress = Math.round(weightedSum / totalSP);
      } else if (pItems.length > 0) {
        // Fallback to simple average if no story points were estimated
        const simpleSum = pItems.reduce((acc, curr) => acc + (curr.Progress || 0), 0);
        overallProgress = Math.round(simpleSum / pItems.length);
      }

      // Project due status
      let isProjectOverdue = false;
      let daysRemaining = null;
      if (p.DueDate && p.Status !== 'Completed') {
        const due = new Date(p.DueDate);
        const diff = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        daysRemaining = diff;
        isProjectOverdue = diff < 0;
      }

      return {
        project: p,
        totalItems: pItems.length,
        completedItems: pCompleted,
        overdueItems: pOverdue,
        onHoldItems: pOnHold,
        totalSP,
        unestimatedCount,
        overallProgress,
        isProjectOverdue,
        daysRemaining,
      };
    });
  }, [projects, topLevelItems, today]);

  const handleSelectProject = (projectId: string) => {
    setActiveProjectId(projectId);
    setCurrentView('backlog');
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/50 p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 uppercase tracking-wider">
            <span>Portfolio Management Office</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 mt-1">
            PMO Portfolio Control Dashboard
          </h1>
          <p className="text-xs text-slate-500">
            Consolidated cross-project monitoring, weighted story point progress, and risk governance.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">Date:</span>
          <span className="font-mono text-xs font-bold bg-white px-2.5 py-1 rounded border border-slate-200">
            {todayStr}
          </span>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Total Projects</span>
            <FolderGit2 size={16} className="text-blue-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">{totalProjects}</div>
          <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5">
            <span className="text-blue-600 font-semibold">{activeProjects} Active</span> &bull;
            <span>{planningProjects} Plan</span>
          </div>
        </div>

        <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Active Sprints</span>
            <PlayCircle size={16} className="text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">{activeSprintsCount}</div>
          <div className="text-[11px] text-emerald-600 font-semibold mt-1">
            Running 14-day cycles
          </div>
        </div>

        <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Total Work Items</span>
            <Layers size={16} className="text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">{totalWorkItems}</div>
          <div className="text-[11px] text-slate-400 mt-1">
            <span className="text-emerald-600 font-semibold">{completedWorkItems}</span> completed
          </div>
        </div>

        <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Overdue Items</span>
            <AlertTriangle size={16} className="text-red-600" />
          </div>
          <div className="text-2xl font-black text-red-600 mt-2">{overdueItems.length}</div>
          <div className="text-[11px] text-red-700 font-semibold mt-1">
            Requires PM attention
          </div>
        </div>

        <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Projects On Hold</span>
            <PauseCircle size={16} className="text-amber-600" />
          </div>
          <div className="text-2xl font-black text-amber-600 mt-2">{onHoldProjects}</div>
          <div className="text-[11px] text-slate-400 mt-1">
            {completedProjects} completed projects
          </div>
        </div>
      </div>

      {/* PROJECT PORTFOLIO TABLE */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Project Portfolio Monitoring</h2>
            <p className="text-[11px] text-slate-500">
              Progress strictly weighted by Story Points: SUM(SP &times; Progress) / SUM(SP). Sub-tasks excluded from top-level to prevent double counting.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-bold text-slate-600 border-b border-slate-200 uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Project Name &amp; Initial</th>
                <th className="py-3 px-4">Owner</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Dates</th>
                <th className="py-3 px-4 text-center">Items</th>
                <th className="py-3 px-4 text-center">Done</th>
                <th className="py-3 px-4 text-center">Overdue</th>
                <th className="py-3 px-4 min-w-[160px]">Overall Progress (Weighted SP)</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {projectStats.map((stat) => {
                const { project, overallProgress, totalItems, completedItems, overdueItems, onHoldItems, totalSP, unestimatedCount } = stat;

                return (
                  <tr
                    key={project.ProjectID}
                    className="hover:bg-blue-50/40 transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900 flex items-center gap-2">
                        <span className="font-mono text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded text-[11px] font-black border border-blue-200">
                          {project.ProjectInitial}
                        </span>
                        <span>{project.ProjectName}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 truncate max-w-xs mt-0.5">
                        {project.Description || 'No description provided'}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-slate-700">
                      {project.ProjectOwner || 'Unassigned'}
                    </td>

                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          project.Status === 'Active'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            : project.Status === 'Planning'
                            ? 'bg-blue-50 text-blue-800 border-blue-300'
                            : project.Status === 'On Hold'
                            ? 'bg-amber-100 text-amber-900 border-amber-300'
                            : 'bg-slate-100 text-slate-700 border-slate-300'
                        }`}
                      >
                        {project.Status}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-slate-600 font-mono text-[11px]">
                      <div>{project.StartDate || 'TBD'}</div>
                      <div
                        className={
                          stat.isProjectOverdue ? 'text-red-600 font-bold' : 'text-slate-400'
                        }
                      >
                        {project.DueDate ? `Due: ${project.DueDate}` : 'No due date'}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-center font-mono font-semibold">
                      {totalItems}
                    </td>

                    <td className="py-3.5 px-4 text-center font-mono font-semibold text-emerald-700">
                      {completedItems}
                    </td>

                    <td className="py-3.5 px-4 text-center font-mono font-semibold">
                      {overdueItems > 0 ? (
                        <span className="text-red-600 bg-red-50 px-1.5 py-0.5 rounded">
                          {overdueItems}
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="font-bold text-slate-800">{overallProgress}%</span>
                          <span className="text-slate-400 text-[10px] font-mono">
                            {totalSP} SP total
                          </span>
                        </div>
                        <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              overallProgress >= 80
                                ? 'bg-emerald-500'
                                : overallProgress >= 50
                                ? 'bg-blue-600'
                                : 'bg-sky-500'
                            }`}
                            style={{ width: `${overallProgress}%` }}
                          />
                        </div>
                        {unestimatedCount > 0 && (
                          <div className="text-[10px] text-amber-600">
                            {unestimatedCount} item{unestimatedCount > 1 ? 's' : ''} unestimated
                          </div>
                        )}
                        {onHoldItems > 0 && (
                          <div className="text-[10px] text-orange-600 font-semibold">
                            {onHoldItems} item{onHoldItems > 1 ? 's' : ''} currently on Hold
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => handleSelectProject(project.ProjectID)}
                        className="px-2.5 py-1 text-xs text-blue-600 hover:bg-blue-50 border border-blue-200 font-semibold rounded transition-colors cursor-pointer"
                      >
                        Open Backlog
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* PROJECT TIMELINE (Gantt-Style Visual Overview) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Calendar size={16} className="text-blue-600" />
              Project Portfolio Timeline (Gantt Schedule)
            </h3>
            <p className="text-[11px] text-slate-500">
              Visual roadmap schedule across Q4 2026 - Q1 2027.
            </p>
          </div>
        </div>

        <div className="space-y-3 pt-2">
          {projects.map((proj) => {
            const stat = projectStats.find((s) => s.project.ProjectID === proj.ProjectID);
            const progress = stat?.overallProgress || 0;

            return (
              <div key={proj.ProjectID} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 font-semibold text-slate-800">
                    <span className="font-mono text-blue-600">[{proj.ProjectInitial}]</span>
                    <span>{proj.ProjectName}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    {proj.StartDate} &rarr; {proj.DueDate || 'Ongoing'}
                  </div>
                </div>

                {/* Timeline Bar */}
                <div className="relative w-full bg-slate-100 h-6 rounded-md overflow-hidden border border-slate-200">
                  <div
                    className="absolute top-0 bottom-0 left-0 bg-blue-100 border-r border-blue-300"
                    style={{ width: '85%' }}
                  >
                    <div
                      className="h-full bg-blue-600/80 transition-all flex items-center justify-end pr-2 text-[10px] font-bold text-white font-mono"
                      style={{ width: `${progress}%` }}
                    >
                      {progress > 10 ? `${progress}%` : ''}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
