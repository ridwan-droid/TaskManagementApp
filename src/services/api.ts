async function fetchWithAuth(url: string, options: RequestInit = {}): Promise<any> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = new Error(data.error || `Request failed with status ${res.status}`);
    if (res.status === 401) {
      (err as any).isAuthError = true;
    }
    throw err;
  }
  return data;
}

export const api = {
  // DB & Health
  getDbHealth: () => fetchWithAuth('/api/db/health'),
  setupDatabase: (folderId?: string, customSpreadsheetId?: string, sheetName: string = 'DB_Project') =>
    fetchWithAuth('/api/db/setup', {
      method: 'POST',
      body: JSON.stringify({ folderId, customSpreadsheetId, sheetName }),
    }),
  reconnectDatabase: (spreadsheetId: string) =>
    fetchWithAuth('/api/db/reconnect', {
      method: 'POST',
      body: JSON.stringify({ spreadsheetId }),
    }),

  // Projects
  getProjects: () => fetchWithAuth('/api/projects'),
  createProject: (data: any) =>
    fetchWithAuth('/api/projects', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateProject: (id: string, data: any) =>
    fetchWithAuth(`/api/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteProject: (id: string) =>
    fetchWithAuth(`/api/projects/${id}`, {
      method: 'DELETE',
    }),

  // Epics
  getEpics: (projectId?: string) =>
    fetchWithAuth(`/api/epics${projectId ? `?projectId=${projectId}` : ''}`),
  createEpic: (data: { ProjectID: string; EpicName: string }) =>
    fetchWithAuth('/api/epics', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateEpic: (id: string, data: { EpicName: string }) =>
    fetchWithAuth(`/api/epics/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteEpic: (id: string) =>
    fetchWithAuth(`/api/epics/${id}`, {
      method: 'DELETE',
    }),

  // Sprints
  getSprints: (projectId?: string) =>
    fetchWithAuth(`/api/sprints${projectId ? `?projectId=${projectId}` : ''}`),
  createSprint: (data: any) =>
    fetchWithAuth('/api/sprints', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateSprint: (id: string, data: any) =>
    fetchWithAuth(`/api/sprints/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  completeSprint: (id: string, unfinishedAction: 'backlog' | 'sprint', targetSprintId?: string) =>
    fetchWithAuth(`/api/sprints/${id}/complete`, {
      method: 'POST',
      body: JSON.stringify({ unfinishedAction, targetSprintId }),
    }),
  getSprintScopeLogs: (projectId?: string, sprintId?: string) => {
    const params = new URLSearchParams();
    if (projectId) params.append('projectId', projectId);
    if (sprintId) params.append('sprintId', sprintId);
    const qs = params.toString();
    return fetchWithAuth(`/api/sprint-scope-logs${qs ? `?${qs}` : ''}`);
  },

  // Work Items
  getWorkItems: (projectId?: string) =>
    fetchWithAuth(`/api/work-items${projectId ? `?projectId=${projectId}` : ''}`),
  createWorkItem: (data: any) =>
    fetchWithAuth('/api/work-items', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateWorkItem: (id: string, data: any, currentUserId?: string) =>
    fetchWithAuth(`/api/work-items/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ ...data, currentUserId }),
    }),
  moveWorkItemSprint: (id: string, targetSprintId: string, currentUserId?: string) =>
    fetchWithAuth(`/api/work-items/${id}/move-sprint`, {
      method: 'POST',
      body: JSON.stringify({ targetSprintId, currentUserId }),
    }),
  deleteWorkItem: (id: string) =>
    fetchWithAuth(`/api/work-items/${id}`, {
      method: 'DELETE',
    }),

  // Sub-tasks
  getSubtasks: (parentTaskId?: string, projectId?: string) => {
    const params = new URLSearchParams();
    if (parentTaskId) params.append('parentTaskId', parentTaskId);
    if (projectId) params.append('projectId', projectId);
    return fetchWithAuth(`/api/subtasks?${params.toString()}`);
  },
  createSubtask: (data: any) =>
    fetchWithAuth('/api/subtasks', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateSubtask: (id: string, data: any, currentUserId?: string) =>
    fetchWithAuth(`/api/subtasks/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ ...data, currentUserId }),
    }),
  deleteSubtask: (id: string) =>
    fetchWithAuth(`/api/subtasks/${id}`, {
      method: 'DELETE',
    }),

  // Linked items
  getLinkedItems: (workItemId?: string) =>
    fetchWithAuth(`/api/linked-items${workItemId ? `?workItemId=${workItemId}` : ''}`),
  createLink: (data: any) =>
    fetchWithAuth('/api/linked-items', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  deleteLink: (id: string) =>
    fetchWithAuth(`/api/linked-items/${id}`, {
      method: 'DELETE',
    }),

  // Comments
  getComments: (workItemId: string) =>
    fetchWithAuth(`/api/comments?workItemId=${workItemId}`),
  addComment: (data: { WorkItemID: string; UserID: string; CommentText: string }) =>
    fetchWithAuth('/api/comments', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Users
  getUsers: () => fetchWithAuth('/api/users'),
  createUser: (data: any) =>
    fetchWithAuth('/api/users', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateUser: (id: string, data: any) =>
    fetchWithAuth(`/api/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteUser: (id: string) =>
    fetchWithAuth(`/api/users/${id}`, {
      method: 'DELETE',
    }),

  // Gmail Daily Job Email (Permanent Server SMTP)
  getGmailStatus: (): Promise<{ configured: boolean; senderEmail: string; mode: string }> =>
    fetchWithAuth('/api/gmail/status'),
  sendDailyJobEmails: (
    payload: SendDailyJobEmailPayload
  ): Promise<SendDailyJobEmailResponse> =>
    fetchWithAuth('/api/gmail/send-daily-jobs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export interface SendDailyJobRecipientPayload {
  assigneeId: string;
  assigneeName: string;
  assigneeEmail: string;
  jobs: Array<{
    id: string;
    kind: string;
    projectInitial?: string;
    projectName?: string;
    name: string;
    status: string;
    priority: string;
    startDate?: string;
    endDate?: string;
    parentTaskName?: string;
  }>;
}

export interface SendDailyJobEmailPayload {
  targetDate: string;
  customNote?: string;
  recipients: SendDailyJobRecipientPayload[];
}

export interface SendDailyJobEmailResult {
  assigneeName: string;
  assigneeEmail: string;
  jobCount: number;
  status: 'sent' | 'failed';
  messageId?: string;
  error?: string;
}

export interface SendDailyJobEmailResponse {
  totalSent: number;
  totalFailed: number;
  results: SendDailyJobEmailResult[];
}
