export type WorkItemType = 'Story' | 'Task' | 'Bug';

export type Priority = 'Highest' | 'High' | 'Medium' | 'Low' | 'Lowest';

export type WorkItemStatus =
  | 'To Do'
  | 'In Progress 20%'
  | 'In Progress 50%'
  | 'In Progress + SIT 80%'
  | 'Ready UAT'
  | 'UAT & Fixing'
  | 'Hold'
  | 'Done';

export const STATUS_PROGRESS_MAP: Record<WorkItemStatus, number> = {
  'To Do': 0,
  'In Progress 20%': 20,
  'In Progress 50%': 50,
  'In Progress + SIT 80%': 80,
  'Ready UAT': 85,
  'UAT & Fixing': 90,
  'Hold': 50,
  'Done': 100,
};

export const WORK_ITEM_STATUS_OPTIONS: {
  value: WorkItemStatus;
  label: string;
  progress: number;
}[] = [
  { value: 'To Do', label: 'To Do (0%)', progress: 0 },
  { value: 'In Progress 20%', label: 'In Progress 20% (20%)', progress: 20 },
  { value: 'In Progress 50%', label: 'In Progress 50% (50%)', progress: 50 },
  { value: 'In Progress + SIT 80%', label: 'In Progress + SIT 80% (80%)', progress: 80 },
  { value: 'Ready UAT', label: 'Ready UAT (85%)', progress: 85 },
  { value: 'UAT & Fixing', label: 'UAT & Fixing (90%)', progress: 90 },
  { value: 'Hold', label: 'Hold (50%)', progress: 50 },
  { value: 'Done', label: 'Done (100%)', progress: 100 },
];

export type TaskEstimation = 'XS' | 'S' | 'M' | 'L' | 'XL';

export const TASK_ESTIMATION_MANDAYS_MAP: Record<TaskEstimation, number> = {
  XS: 0.5,
  S: 2,
  M: 4,
  L: 7,
  XL: 10,
};

export const TASK_ESTIMATION_OPTIONS: {
  value: TaskEstimation;
  label: string;
  duration: string;
  mandays: number;
}[] = [
  { value: 'XS', label: 'XS = < 1 hari (0.5 hari)', duration: '< 1 hari', mandays: 0.5 },
  { value: 'S', label: 'S = 1–2 hari (2 hari)', duration: '1–2 hari', mandays: 2 },
  { value: 'M', label: 'M = 3–4 hari (4 hari)', duration: '3–4 hari', mandays: 4 },
  { value: 'L', label: 'L = 5–7 hari (7 hari)', duration: '5–7 hari', mandays: 7 },
  { value: 'XL', label: 'XL = 8–10 hari (10 hari)', duration: '8–10 hari', mandays: 10 },
];

export function normalizeTaskEstimation(raw?: string | null): TaskEstimation | '' {
  const val = String(raw || '').trim().toUpperCase();
  if (val === 'XS' || val === 'S' || val === 'M' || val === 'L' || val === 'XL') {
    return val;
  }
  return '';
}

export function getTaskEstimationMandays(raw?: string | null): number | '' {
  const norm = normalizeTaskEstimation(raw);
  if (!norm) return '';
  return TASK_ESTIMATION_MANDAYS_MAP[norm];
}

export function formatMandaysValue(value: number): string {
  const rounded = Math.round((Number(value) || 0) * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace(/\.0$/, '');
}

export function formatEstimationMandays(raw?: number | string | null): string {
  if (raw === '' || raw === null || raw === undefined) return '-';
  const num = Number(raw);
  if (Number.isFinite(num) && num > 0) {
    return `${formatMandaysValue(num)} hari`;
  }
  const mapped = getTaskEstimationMandays(String(raw));
  return mapped !== '' ? `${formatMandaysValue(mapped)} hari` : '-';
}

export function getTaskEstimationLabel(raw?: string | null): string {
  const norm = normalizeTaskEstimation(raw);
  if (!norm) return '';
  return TASK_ESTIMATION_OPTIONS.find((o) => o.value === norm)?.label || norm;
}

export function normalizeWorkItemStatus(raw?: string): WorkItemStatus {
  if (raw === 'In Progress 80%' || raw === 'In progress 80%' || raw === 'In progress + SIT 80%') {
    return 'In Progress + SIT 80%';
  }
  if (raw && raw in STATUS_PROGRESS_MAP) {
    return raw as WorkItemStatus;
  }
  return 'To Do';
}

export function parseAssigneeIds(raw?: string | string[] | null): string[] {
  if (!raw) return [];
  const parts = Array.isArray(raw) ? raw : String(raw).split(',');
  const unique: string[] = [];
  for (const part of parts) {
    const trimmed = String(part).trim();
    if (trimmed && !unique.includes(trimmed)) {
      unique.push(trimmed);
      if (unique.length >= 2) break;
    }
  }
  return unique;
}

export function formatAssigneeIds(ids?: string | string[] | null): string {
  return parseAssigneeIds(ids).join(',');
}

export function hasAssigneeId(raw: string | undefined | null, userId: string): boolean {
  if (!userId) return false;
  return parseAssigneeIds(raw).includes(userId);
}

export function parseIsoDateUtc(rawDate?: string | null): number | null {
  const dateStr = (rawDate || '').trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function getLocalTodayUtc(referenceDateStr?: string): number {
  const refUtc = referenceDateStr ? parseIsoDateUtc(referenceDateStr) : null;
  if (refUtc !== null) return refUtc;
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

/**
 * Menghitung jumlah hari kerja (Senin–Jumat, tidak termasuk Sabtu & Minggu)
 * secara eksklusif dari `fromUtc` hingga inklusif `toUtc`.
 */
export function countWorkingDaysBetween(fromUtc: number, toUtc: number): number {
  if (toUtc <= fromUtc) return 0;

  const totalCalendarDays = Math.round((toUtc - fromUtc) / 86400000);
  const fullWeeks = Math.floor(totalCalendarDays / 7);
  let workingDays = fullWeeks * 5;
  const remainderDays = totalCalendarDays % 7;

  const startDayOfWeek = new Date(fromUtc).getUTCDay(); // 0=Sun .. 6=Sat
  for (let i = 1; i <= remainderDays; i++) {
    const dow = (startDayOfWeek + i) % 7;
    if (dow !== 0 && dow !== 6) {
      workingDays += 1;
    }
  }

  return workingDays;
}

/**
 * Menghitung jumlah hari kerja inklusif (Senin–Jumat, tidak termasuk Sabtu & Minggu)
 * dari `rawStartDate` sampai dengan `rawEndDate`.
 */
export function countInclusiveWorkingDays(
  rawStartDate?: string | null,
  rawEndDate?: string | null
): number {
  const startUtc = parseIsoDateUtc(rawStartDate);
  const endUtc = parseIsoDateUtc(rawEndDate);
  if (startUtc === null || endUtc === null || endUtc < startUtc) return 0;

  const startDow = new Date(startUtc).getUTCDay();
  const startIncluded = startDow !== 0 && startDow !== 6 ? 1 : 0;
  return startIncluded + countWorkingDaysBetween(startUtc, endUtc);
}

/**
 * Menghitung sisa hari kerja hingga `rawDueDate` (tidak termasuk Sabtu & Minggu).
 * Mengembalikan nilai negatif jika sudah melewati tanggal jatuh tempo berdasarkan hari kerja.
 */
export function getWorkingDaysRemaining(
  rawDueDate?: string | null,
  referenceDateStr?: string
): number | null {
  const endUtc = parseIsoDateUtc(rawDueDate);
  if (endUtc === null) return null;

  const todayUtc = getLocalTodayUtc(referenceDateStr);
  if (todayUtc === endUtc) return 0;
  if (todayUtc < endUtc) {
    return countWorkingDaysBetween(todayUtc, endUtc);
  }
  return -countWorkingDaysBetween(endUtc, todayUtc);
}

export interface SprintDeadlineAlert {
  isUrgent: boolean;
  isOverdue: boolean;
  daysRemaining: number;
  label: string;
}

export function getSprintDeadlineAlert(
  sprint?: Pick<Sprint, 'EndDate' | 'Status'> | null,
  referenceDateStr?: string
): SprintDeadlineAlert | null {
  if (!sprint || !sprint.EndDate || sprint.Status === 'Completed') return null;

  const endUtc = parseIsoDateUtc(sprint.EndDate);
  if (endUtc === null) return null;

  const todayUtc = getLocalTodayUtc(referenceDateStr);

  if (todayUtc > endUtc) {
    const overdueWorkingDays = countWorkingDaysBetween(endUtc, todayUtc);
    return {
      isUrgent: true,
      isOverdue: true,
      daysRemaining: -overdueWorkingDays,
      label:
        overdueWorkingDays > 0
          ? `Terlambat ${overdueWorkingDays} hari kerja`
          : 'Melewati End Date (0 hari kerja)',
    };
  }

  if (todayUtc === endUtc) {
    return {
      isUrgent: true,
      isOverdue: false,
      daysRemaining: 0,
      label: 'Berakhir hari ini!',
    };
  }

  const workingDaysRemaining = countWorkingDaysBetween(todayUtc, endUtc);
  if (workingDaysRemaining === 0) {
    return {
      isUrgent: true,
      isOverdue: false,
      daysRemaining: 0,
      label: 'Hari kerja terakhir!',
    };
  }

  if (workingDaysRemaining <= 3) {
    return {
      isUrgent: true,
      isOverdue: false,
      daysRemaining: workingDaysRemaining,
      label: `Berakhir ${workingDaysRemaining} hari kerja lagi`,
    };
  }

  return null;
}

export interface OverdueInfo {
  isOverdue: boolean;
  workingDays: number;
}

export function getOverdueWorkingDaysInfo(
  rawDueDate?: string | null,
  referenceDateStr?: string
): OverdueInfo {
  const endUtc = parseIsoDateUtc(rawDueDate);
  if (endUtc === null) return { isOverdue: false, workingDays: 0 };

  const todayUtc = getLocalTodayUtc(referenceDateStr);
  if (todayUtc <= endUtc) {
    return { isOverdue: false, workingDays: 0 };
  }

  const workingDays = countWorkingDaysBetween(endUtc, todayUtc);
  return { isOverdue: workingDays > 0, workingDays };
}

export function toLocalCalendarUtc(rawTimestamp?: string | null): number | null {
  const raw = (rawTimestamp || '').trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return parseIsoDateUtc(raw);
  }
  const d = new Date(raw);
  if (isNaN(d.getTime())) return null;
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
}

export function formatDurationMs(ms: number): string {
  if (!isFinite(ms) || ms < 0) return '-';
  const totalMinutes = Math.floor(ms / 60000);
  if (totalMinutes < 1) return '< 1 mnt';
  const totalHours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days} hr`);
  if (hours > 0) parts.push(`${hours} jam`);
  if (minutes > 0 && days === 0) parts.push(`${minutes} mnt`);
  return parts.join(' ') || '< 1 mnt';
}

export function formatShortTimestamp(raw?: string | null): string {
  const val = (raw || '').trim();
  if (!val) return '-';
  const d = new Date(val);
  if (isNaN(d.getTime())) return val;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export interface WorkDurationMetrics {
  createdAt: string;
  startedAt: string;
  doneAt: string;
  isStarted: boolean;
  isDone: boolean;
  hasCompleteCycleTime: boolean;
  workingDays: number | null;
  durationMs: number | null;
  formattedWorkingDays: string;
  formattedExactDuration: string;
  formattedCompact: string;
  leadTimeWorkingDays: number | null;
  leadTimeFormatted: string;
}

export function getWorkDurationMetrics(item: {
  Status?: string;
  CreatedAt?: string;
  StartedAt?: string;
  DoneAt?: string;
}): WorkDurationMetrics {
  const createdAt = (item.CreatedAt || '').trim();
  const startedAt = (item.StartedAt || '').trim();
  const doneAt = (item.DoneAt || '').trim();
  const normStatus = normalizeWorkItemStatus(item.Status);
  const isDone = normStatus === 'Done';
  const isStarted = Boolean(startedAt);
  const hasCompleteCycleTime = Boolean(startedAt && doneAt && isDone);

  let workingDays: number | null = null;
  let durationMs: number | null = null;

  if (startedAt) {
    const startMs = Date.parse(startedAt);
    const endIso = isDone && doneAt ? doneAt : !isDone ? new Date().toISOString() : '';
    const endMs = endIso ? Date.parse(endIso) : NaN;
    const startCalUtc = toLocalCalendarUtc(startedAt);
    const endCalUtc = endIso ? toLocalCalendarUtc(endIso) : null;

    if (!isNaN(startMs) && !isNaN(endMs) && endMs >= startMs) {
      durationMs = endMs - startMs;
    }
    if (startCalUtc !== null && endCalUtc !== null) {
      workingDays = countWorkingDaysBetween(startCalUtc, endCalUtc);
    }
  }

  let leadTimeWorkingDays: number | null = null;
  if (createdAt && isDone && doneAt) {
    const createdCalUtc = toLocalCalendarUtc(createdAt);
    const doneCalUtc = toLocalCalendarUtc(doneAt);
    if (createdCalUtc !== null && doneCalUtc !== null) {
      leadTimeWorkingDays = countWorkingDaysBetween(createdCalUtc, doneCalUtc);
    }
  }

  const formattedExactDuration = durationMs !== null ? formatDurationMs(durationMs) : '-';

  let formattedWorkingDays = '-';
  let formattedCompact = '-';

  if (workingDays !== null) {
    if (workingDays === 0) {
      formattedWorkingDays =
        durationMs !== null
          ? `0 hari kerja (${formattedExactDuration})`
          : '0 hari kerja (< 1 hari)';
      formattedCompact = durationMs !== null ? formattedExactDuration : '< 1 hk';
    } else {
      formattedWorkingDays = `${workingDays} hari kerja`;
      formattedCompact = `${workingDays} hk`;
    }
  }

  const leadTimeFormatted =
    leadTimeWorkingDays !== null
      ? leadTimeWorkingDays === 0
        ? '< 1 hari kerja'
        : `${leadTimeWorkingDays} hari kerja`
      : '-';

  return {
    createdAt,
    startedAt,
    doneAt,
    isStarted,
    isDone,
    hasCompleteCycleTime,
    workingDays,
    durationMs,
    formattedWorkingDays,
    formattedExactDuration,
    formattedCompact,
    leadTimeWorkingDays,
    leadTimeFormatted,
  };
}

export type ProjectStatus = 'Planning' | 'Active' | 'On Hold' | 'Completed';
export type SprintStatus = 'Future' | 'Active' | 'Completed';
export type UserRole = 'Administrator' | 'PMO' | 'Project Manager' | 'Team Member' | 'Viewer';
export type LinkRelationship = 'Blocks' | 'Blocked By';

export interface Project {
  ProjectID: string;
  ProjectName: string;
  ProjectInitial: string; // Exactly 3 uppercase letters
  Description: string;
  ProjectOwner: string;
  StartDate: string; // YYYY-MM-DD
  DueDate: string; // YYYY-MM-DD
  Status: ProjectStatus;
  CreatedAt: string;
  UpdatedAt: string;
}

export interface Epic {
  EpicID: string;
  ProjectID: string;
  EpicName: string;
  CreatedAt: string;
  UpdatedAt: string;
}

export interface Sprint {
  SprintID: string;
  ProjectID: string;
  SprintName: string;
  SprintGoal: string;
  StartDate: string;
  EndDate: string;
  Status: SprintStatus;
  CreatedAt: string;
  UpdatedAt: string;
}

export interface WorkItem {
  WorkItemID: string;
  ProjectID: string;
  Type: WorkItemType;
  Summary: string;
  Description: string;
  EpicID: string;
  Priority: Priority;
  AssigneeID: string;
  StartDate: string;
  DueDate: string;
  StoryPoints: number;
  ReporterID: string;
  Status: WorkItemStatus;
  Progress: number; // strictly mapped from status
  SprintID: string; // empty string for Backlog
  CreatedAt: string;
  UpdatedAt: string;
  IsArchived: boolean;
  Estimation?: TaskEstimation | '';
  EstimationMandays?: number | '';
  StartedAt?: string;
  DoneAt?: string;
  order?: number;
}

export interface SubTask {
  SubTaskID: string;
  ParentTaskID: string;
  ProjectID: string;
  SubTaskName: string;
  Description: string;
  AssigneeID: string;
  Priority: Priority;
  StartDate: string;
  DueDate: string;
  Status: WorkItemStatus;
  Progress: number;
  ReporterID: string;
  CreatedAt: string;
  UpdatedAt: string;
  Estimation?: TaskEstimation | '';
  EstimationMandays?: number | '';
  StartedAt?: string;
  DoneAt?: string;
}

export interface LinkedWorkItem {
  LinkID: string;
  SourceWorkItemID: string;
  TargetWorkItemID: string;
  RelationshipType: LinkRelationship;
  CreatedAt: string;
  CreatedBy: string;
}

export interface UserProfile {
  UserID: string;
  FullName: string;
  Email: string;
  Role: UserRole;
  Avatar: string;
  Status: 'Active' | 'Inactive';
  CreatedAt: string;
}

export interface ProjectMember {
  ProjectMemberID: string;
  ProjectID: string;
  UserID: string;
  ProjectRole: string;
  CreatedAt: string;
}

export interface Comment {
  CommentID: string;
  WorkItemID: string;
  UserID: string;
  CommentText: string;
  CreatedAt: string;
  UpdatedAt: string;
}

export interface SprintScopeLog {
  LogID: string;
  ProjectID: string;
  SprintID: string;
  SprintName: string;
  WorkItemID: string;
  WorkItemType: WorkItemType;
  Summary: string;
  StoryPoints: number;
  Estimation?: TaskEstimation | '';
  PreviousSprintID: string;
  SprintStatusAtAdd: SprintStatus;
  Source: string;
  AddedBy: string;
  AddedAt: string;
}

export interface DatabaseStatus {
  isConnected: boolean;
  isConfigured?: boolean;
  requiresAuth?: boolean;
  authMode?: 'oauth' | 'service_account' | 'none';
  serviceAccountConfigured?: boolean;
  serviceAccountEmail?: string | null;
  spreadsheetId: string | null;
  spreadsheetUrl: string | null;
  folderId: string;
  sheetTitle: string;
  lastChecked: string | null;
  tabsFound: string[];
  missingTabs: string[];
  counts: Record<string, number>;
  error?: string | null;
  message?: string;
}
