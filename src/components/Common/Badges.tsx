import React from 'react';
import {
  Bookmark,
  CheckSquare,
  AlertCircle,
  ChevronsUp,
  ChevronUp,
  Equal,
  ChevronDown,
  ChevronsDown,
  PauseCircle,
} from 'lucide-react';
import {
  WorkItemType,
  WorkItemStatus,
  Priority,
  STATUS_PROGRESS_MAP,
  normalizeWorkItemStatus,
} from '../../types/index.ts';

export const WorkItemTypeIcon: React.FC<{ type: WorkItemType; size?: number; className?: string }> = ({
  type,
  size = 16,
  className = '',
}) => {
  switch (type) {
    case 'Story':
      return (
        <span
          title="Story"
          className={`inline-flex items-center justify-center bg-emerald-100 text-emerald-700 rounded p-1 ${className}`}
        >
          <Bookmark size={size} className="fill-emerald-600 stroke-emerald-600" />
        </span>
      );
    case 'Task':
      return (
        <span
          title="Task"
          className={`inline-flex items-center justify-center bg-blue-100 text-blue-700 rounded p-1 ${className}`}
        >
          <CheckSquare size={size} className="fill-blue-600 text-white" />
        </span>
      );
    case 'Bug':
      return (
        <span
          title="Bug"
          className={`inline-flex items-center justify-center bg-red-100 text-red-700 rounded p-1 ${className}`}
        >
          <AlertCircle size={size} className="fill-red-600 text-white" />
        </span>
      );
    default:
      return null;
  }
};

export const PriorityIcon: React.FC<{ priority: Priority; showLabel?: boolean }> = ({
  priority,
  showLabel = false,
}) => {
  let icon = null;
  let labelColor = 'text-gray-700';

  switch (priority) {
    case 'Highest':
      icon = <ChevronsUp size={16} className="text-red-600 stroke-[2.5]" />;
      labelColor = 'text-red-700 font-semibold';
      break;
    case 'High':
      icon = <ChevronUp size={16} className="text-orange-500 stroke-[2.5]" />;
      labelColor = 'text-orange-700 font-medium';
      break;
    case 'Medium':
      icon = <Equal size={16} className="text-yellow-600 stroke-[2.5]" />;
      labelColor = 'text-yellow-800';
      break;
    case 'Low':
      icon = <ChevronDown size={16} className="text-cyan-600 stroke-[2.5]" />;
      labelColor = 'text-cyan-700';
      break;
    case 'Lowest':
      icon = <ChevronsDown size={16} className="text-slate-400 stroke-[2.5]" />;
      labelColor = 'text-slate-600';
      break;
  }

  return (
    <span className="inline-flex items-center gap-1.5" title={`Priority: ${priority}`}>
      {icon}
      {showLabel && <span className={`text-xs ${labelColor}`}>{priority}</span>}
    </span>
  );
};

export const StatusBadge: React.FC<{ status: WorkItemStatus; showProgress?: boolean }> = ({
  status,
  showProgress = true,
}) => {
  const normalizedStatus = normalizeWorkItemStatus(status);
  const progress = STATUS_PROGRESS_MAP[normalizedStatus] ?? 0;

  let colorClasses = 'bg-gray-100 text-gray-700 border-gray-200';
  let dotColor = 'bg-gray-400';

  switch (normalizedStatus) {
    case 'To Do':
      colorClasses = 'bg-slate-100 text-slate-700 border-slate-300';
      dotColor = 'bg-slate-400';
      break;
    case 'In Progress 20%':
      colorClasses = 'bg-sky-50 text-sky-700 border-sky-300';
      dotColor = 'bg-sky-500';
      break;
    case 'In Progress 50%':
      colorClasses = 'bg-blue-50 text-blue-700 border-blue-300';
      dotColor = 'bg-blue-600';
      break;
    case 'In Progress + SIT 80%':
      colorClasses = 'bg-indigo-50 text-indigo-700 border-indigo-300';
      dotColor = 'bg-indigo-600';
      break;
    case 'Ready UAT':
      colorClasses = 'bg-purple-50 text-purple-700 border-purple-300';
      dotColor = 'bg-purple-600';
      break;
    case 'UAT & Fixing':
      colorClasses = 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-300';
      dotColor = 'bg-fuchsia-600';
      break;
    case 'Hold':
      colorClasses = 'bg-amber-100 text-amber-800 border-amber-300 ring-1 ring-amber-400/40';
      dotColor = 'bg-amber-600';
      break;
    case 'Done':
      colorClasses = 'bg-emerald-100 text-emerald-800 border-emerald-300';
      dotColor = 'bg-emerald-600';
      break;
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium border ${colorClasses}`}
    >
      {normalizedStatus === 'Hold' ? (
        <PauseCircle size={12} className="text-amber-600 stroke-[2.5]" />
      ) : (
        <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
      )}
      <span>{normalizedStatus}</span>
      {showProgress && (
        <span className="text-[10px] opacity-75 font-mono">({progress}%)</span>
      )}
    </span>
  );
};

export const UserAvatar: React.FC<{
  name?: string;
  avatarText?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ name = 'User', avatarText, size = 'sm', className = '' }) => {
  const initials =
    avatarText ||
    name
      .split(' ')
      .map((w) => w[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);

  const sizeClasses = {
    xs: 'w-5 h-5 text-[9px]',
    sm: 'w-6 h-6 text-[10px]',
    md: 'w-8 h-8 text-xs',
    lg: 'w-10 h-10 text-sm',
  };

  // Generate pleasant background color based on name
  const colors = [
    'bg-blue-600 text-white',
    'bg-purple-600 text-white',
    'bg-emerald-600 text-white',
    'bg-amber-600 text-white',
    'bg-rose-600 text-white',
    'bg-teal-600 text-white',
  ];
  const charCodeSum = name.split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  const color = colors[charCodeSum % colors.length];

  return (
    <div
      title={name}
      className={`rounded-full flex items-center justify-center font-bold tracking-tight select-none shadow-xs ${sizeClasses[size]} ${color} ${className}`}
    >
      {initials}
    </div>
  );
};
